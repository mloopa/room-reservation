import "./setup.ts";
import assert from "node:assert/strict";
import { beforeEach, describe, test } from "node:test";
import { DateTime } from "luxon";
import {
  addBookingUser,
  consumeLoginToken,
  readLoginToken,
  removeBookingUser,
  viewerFrom,
  type Viewer,
} from "../src/lib/access.ts";
import { bookingConfig } from "../src/lib/booking-config.ts";
import {
  cancelReservation,
  changeAllowed,
  createReservation,
  listAdminReservations,
  publicReservations,
  recentLog,
  updateReservation,
  type CreateInput,
} from "../src/lib/booking.ts";
import { sql } from "../src/lib/db.ts";
import { requestLogin } from "../src/lib/login.ts";
import type { AdminNotice, DisplacedNotice, LoginMessage } from "../src/lib/mailer.ts";
import { messages } from "../src/lib/messages.ts";

const zone = bookingConfig.timeZone;
const anna: Viewer = { email: "tuhl@agh.edu.pl", priority: false, admin: false };
const jan: Viewer = { email: "asw@agh.edu.pl", priority: false, admin: false };
const dean: Viewer = { email: "kdp@agh.edu.pl", priority: true, admin: false };

function futureDate(days = 14): string {
  return DateTime.now().setZone(zone).plus({ days }).toISODate()!;
}

function silent() {
  const admin: AdminNotice[] = [];
  const displaced: DisplacedNotice[] = [];
  return {
    admin,
    displaced,
    notify: {
      admin: async (notice: AdminNotice) => void admin.push(notice),
      displaced: async (notice: DisplacedNotice) => void displaced.push(notice),
    },
  };
}

async function book(viewer: Viewer | null, input: Partial<CreateInput> = {}, sink = silent()) {
  return createReservation(
    {
      roomId: "2-06",
      date: futureDate(),
      start: "10:00",
      end: "11:00",
      displayName: "Anna Nowak",
      purpose: "zajęcia",
      phone: "600700800",
      ...input,
    },
    viewer,
    { notify: sink.notify },
  );
}

async function week(date: string) {
  const from = DateTime.fromISO(date, { zone }).startOf("day");
  return publicReservations("2-06", from.toUTC().toISO()!, from.plus({ days: 1 }).toUTC().toISO()!, null);
}

describe("rezerwacje", { concurrency: false }, () => {
  beforeEach(async () => {
    await sql("delete from reservations");
    await sql("delete from reservation_log");
    await sql("delete from email_send_log");
    await sql("delete from login_tokens");
    await sql("delete from user_sessions");
  });

  test("lista uprawnionych zawiera sześć adresów z wymagań", async () => {
    const rows = await sql<{ email: string }>("select email from booking_users order by email");
    for (const email of ["tuhl", "asw", "topolska", "molek", "kdp", "jilnicki"]) {
      assert.ok(rows.some((row) => row.email === `${email}@agh.edu.pl`), email);
    }
  });

  test("link do logowania dostaje tylko osoba z listy, a link działa raz", async () => {
    const sent: LoginMessage[] = [];
    const sendMail = async (message: LoginMessage) => void sent.push(message);
    const outsider = await requestLogin("ktos@agh.edu.pl", { ip: "203.0.113.1", sendMail });
    assert.equal(outsider.ok, false);
    if (!outsider.ok) assert.equal(outsider.message, messages.notOnList);
    assert.equal(sent.length, 0);

    const allowed = await requestLogin(" TUHL@agh.edu.pl ", { ip: "203.0.113.1", sendMail });
    assert.equal(allowed.ok, true);
    const token = sent[0]?.loginUrl.split("/zaloguj/")[1] ?? "";
    assert.deepEqual(await readLoginToken(token), { state: "ready", email: "tuhl@agh.edu.pl" });
    const session = await consumeLoginToken(token);
    assert.ok(session);
    assert.equal(await consumeLoginToken(token), null);
    const viewer = await viewerFrom({ session: session ?? undefined });
    assert.deepEqual(viewer, { email: "tuhl@agh.edu.pl", priority: false, admin: false });

    await addBookingUser("gosc@agh.edu.pl", false);
    await removeBookingUser("tuhl@agh.edu.pl");
    assert.equal(await viewerFrom({ session: session ?? undefined }), null);
    await addBookingUser("tuhl@agh.edu.pl", false);
    await removeBookingUser("gosc@agh.edu.pl");
  });

  test("bez logowania nie da się rezerwować, a podgląd jest dla wszystkich", async () => {
    const anonymous = await book(null);
    assert.equal(anonymous.ok, false);
    if (!anonymous.ok) assert.equal(anonymous.status, 401);
    assert.equal((await book(anna)).ok, true);
    const visible = await week(futureDate());
    assert.equal(visible.length, 1);
    assert.equal(visible[0]?.displayName, "Anna Nowak");
    assert.equal(visible[0]?.canEdit, false);
  });

  test("nakładający się termin zwraca konflikt, sąsiedni jest dozwolony", async () => {
    assert.equal((await book(anna)).ok, true);
    const clash = await book(jan, { start: "10:30", end: "11:30" });
    assert.equal(clash.ok, false);
    if (!clash.ok) assert.equal(clash.status, 409);
    assert.equal((await book(jan, { start: "11:00", end: "12:00" })).ok, true);
  });

  test("rezerwacja stała zapisuje co tydzień i pokazuje zajęte terminy", async () => {
    const date = futureDate(7);
    const until = DateTime.fromISO(date, { zone }).plus({ weeks: 3 }).toISODate()!;
    const taken = DateTime.fromISO(date, { zone }).plus({ weeks: 2 }).toISODate()!;
    assert.equal((await book(jan, { date: taken })).ok, true);

    const refused = await book(anna, { date, repeatUntil: until });
    assert.equal(refused.ok, false);
    if (!refused.ok) {
      assert.equal(refused.status, 409);
      assert.equal(refused.conflicts?.length, 1);
    }

    const saved = await book(anna, { date, repeatUntil: until, skipConflicts: true });
    assert.equal(saved.ok, true);
    if (saved.ok) {
      assert.equal(saved.created, 3);
      assert.equal(saved.skipped?.length, 1);
    }
    const series = await sql<{ n: number }>(
      "select count(distinct series_id)::int as n from reservations where email = $1",
      [anna.email],
    );
    assert.equal(series[0]?.n, 1);
  });

  test("zmiana i odwołanie najpóźniej dzień przed terminem", () => {
    const row = {
      email: anna.email,
      starts_at: DateTime.fromISO("2027-03-10T10:00", { zone }).toJSDate(),
      displaced_by: null,
    };
    const dayBefore = DateTime.fromISO("2027-03-09T23:59", { zone });
    const sameDay = DateTime.fromISO("2027-03-10T07:00", { zone });
    assert.equal(changeAllowed(anna, row, dayBefore), "ok");
    assert.equal(changeAllowed(anna, row, sameDay), "deadline");
    assert.equal(changeAllowed(jan, row, dayBefore), "forbidden");
    assert.equal(changeAllowed(null, row, dayBefore), "forbidden");
    assert.equal(changeAllowed(dean, row, sameDay), "ok");
    assert.equal(changeAllowed({ email: "administrator", priority: true, admin: true }, row, sameDay), "ok");
    assert.equal(changeAllowed(anna, { ...row, displaced_by: "x" }, sameDay), "ok");
  });

  test("autor przenosi rezerwację, inna osoba z listy nie może jej zmienić", async () => {
    assert.equal((await book(anna)).ok, true);
    const [row] = await week(futureDate());
    const moved = await updateReservation(
      row.id,
      { date: futureDate(), start: "12:00", end: "13:00", displayName: "Anna Nowak", purpose: "seminarium" },
      anna,
    );
    assert.equal(moved.ok, true);
    assert.equal((await book(jan, { start: "10:00", end: "11:00" })).ok, true);
    const foreign = await cancelReservation(row.id, "one", jan);
    assert.equal(foreign.ok, false);
    if (!foreign.ok) assert.equal(foreign.status, 403);
    assert.equal((await cancelReservation(row.id, "one", anna)).ok, true);
    const actions = (await recentLog()).map((entry) => entry.action);
    assert.deepEqual(actions.slice(0, 3), ["cancelled", "created", "updated"]);
  });

  test("rezerwacja priorytetowa wypiera inną, a po jej odwołaniu tamta wraca", async () => {
    assert.equal((await book(anna)).ok, true);
    const notRight = await book(jan, { start: "10:00", end: "11:00", priority: true });
    assert.equal(notRight.ok, false);
    if (!notRight.ok) assert.equal(notRight.status, 403);

    const sink = silent();
    const urgent = await book(dean, { start: "09:30", end: "10:30", displayName: "Jan Dziekan", purpose: "posiedzenie", priority: true }, sink);
    assert.equal(urgent.ok, true);
    if (urgent.ok) assert.equal(urgent.displaced, 1);
    assert.equal(sink.displaced[0]?.to, anna.email);
    assert.equal(sink.admin[0]?.priority, true);

    const day = await week(futureDate());
    const displaced = day.find((item) => item.displayName === "Anna Nowak");
    const priority = day.find((item) => item.priority);
    assert.equal(displaced?.conflict, true);
    assert.equal(priority?.conflict, false);
    const admin = await listAdminReservations();
    assert.equal(admin.filter((item) => item.conflict).length, 1);

    assert.equal((await cancelReservation(priority!.id, "one", dean)).ok, true);
    const after = await week(futureDate());
    assert.equal(after.length, 1);
    assert.equal(after[0]?.conflict, false);
    assert.equal((await book(jan, { start: "10:00", end: "11:00" })).ok, false);
  });

  test("odwołanie serii usuwa ten i kolejne terminy", async () => {
    const date = futureDate(7);
    const until = DateTime.fromISO(date, { zone }).plus({ weeks: 2 }).toISODate()!;
    assert.equal((await book(anna, { date, repeatUntil: until })).ok, true);
    const second = DateTime.fromISO(date, { zone }).plus({ weeks: 1 }).toISODate()!;
    const [row] = await week(second);
    const result = await cancelReservation(row.id, "following", anna);
    assert.equal(result.ok, true);
    const left = await sql<{ n: number }>("select count(*)::int as n from reservations");
    assert.equal(left[0]?.n, 1);
  });

  test("odrzuca przeszłość, równe godziny i czas poza konfiguracją", async () => {
    const past = DateTime.now().setZone(zone).minus({ days: 1 }).toISODate()!;
    for (const input of [
      { date: past },
      { start: "10:00", end: "10:00" },
      { start: "07:00", end: "08:00" },
      { start: "10:15", end: "11:00" },
    ]) {
      const result = await book(anna, input);
      assert.equal(result.ok, false, JSON.stringify(input));
    }
  });
});
