import "./setup.ts";
import assert from "node:assert/strict";
import { beforeEach, describe, test } from "node:test";
import { DateTime } from "luxon";
import { bookingConfig } from "../src/lib/booking-config.ts";
import {
  cleanupExpired,
  confirmReservation,
  listAdminReservations,
  publicReservations,
  readPendingSummary,
  requestReservation,
} from "../src/lib/booking.ts";
import { sql } from "../src/lib/db.ts";
import { MailDeliveryError, type AdminNotice, type ConfirmationMessage } from "../src/lib/mailer.ts";
import { messages } from "../src/lib/messages.ts";
import { hashToken } from "../src/lib/tokens.ts";

function futureDate(days = 14): string {
  return DateTime.now().setZone(bookingConfig.timeZone).plus({ days }).toISODate()!;
}

async function countReservations(): Promise<number> {
  const rows = await sql<{ n: number }>("select count(*)::int as n from reservations");
  return Number(rows[0]?.n ?? 0);
}

async function ask(input: Partial<{
  roomId: string;
  date: string;
  start: string;
  end: string;
  email: string;
  phone: string;
  displayName: string;
  purpose: string;
  locale: "pl" | "en";
  ip: string;
  fail: boolean;
}> = {}) {
  const sent: ConfirmationMessage[] = [];
  const result = await requestReservation(
    {
      roomId: input.roomId ?? "2-06",
      date: input.date ?? futureDate(),
      start: input.start ?? "10:00",
      end: input.end ?? "11:00",
      email: input.email ?? "osoba@agh.edu.pl",
      phone: input.phone ?? "600700800",
      displayName: input.displayName ?? "Anna Nowak",
      purpose: input.purpose ?? "zajęcia",
    },
    {
      ip: input.ip ?? "203.0.113.10",
      locale: input.locale,
      sendMail: async (message) => {
        sent.push(message);
        if (input.fail) throw new MailDeliveryError();
      },
    },
  );
  return { result, sent };
}

function tokenFrom(sent: ConfirmationMessage[]): string {
  return sent[0]?.confirmUrl.split("/potwierdz/")[1] ?? "";
}

describe("rezerwacje", { concurrency: false }, () => {
  beforeEach(async () => {
    await sql("delete from reservations");
    await sql("delete from pending_reservations");
    await sql("delete from email_send_log");
  });

  test("angielskie zgłoszenie wraca po angielsku i link prowadzi do /en", async () => {
    const rejected = await ask({ email: "osoba@gmail.com", locale: "en" });
    assert.equal(rejected.result.ok, false);
    if (!rejected.result.ok) assert.equal(rejected.result.message, "Use an email address in the @agh.edu.pl domain");
    const { result, sent } = await ask({ locale: "en", email: "en@agh.edu.pl" });
    assert.equal(result.ok, true);
    assert.match(sent[0]?.confirmUrl ?? "", /\/en\/potwierdz\//);
    assert.equal(sent[0]?.locale, "en");
  });

  test("błędna domena nie uruchamia wysyłki", async () => {
    for (const email of ["osoba@gmail.com", "osoba@agh.edu.pl.example.org", "osoba@student.agh.edu.pl"]) {
      const { result, sent } = await ask({ email });
      assert.equal(result.ok, false);
      if (!result.ok) assert.equal(result.message, messages.emailDomain);
      assert.equal(sent.length, 0);
    }
  });

  test("oczekujące zgłoszenie nie blokuje kalendarza, a otwarcie linku nie zapisuje rezerwacji", async () => {
    const date = futureDate();
    const { result, sent } = await ask({ date, email: "anna.nowak@agh.edu.pl", phone: "600700800" });
    assert.equal(result.ok, true);
    if (result.ok) assert.equal(result.message, messages.checkMail);
    const token = tokenFrom(sent);
    assert.equal(Buffer.from(token, "base64url").length, bookingConfig.tokenBytes);
    const stored = await sql<{ token_hash: string; email: string; phone: string }>(
      "select token_hash, email, phone from pending_reservations",
    );
    assert.equal(stored[0]?.token_hash, hashToken(token));
    assert.equal(JSON.stringify(stored).includes(token), false);

    const from = DateTime.fromISO(date, { zone: bookingConfig.timeZone }).startOf("day").toUTC().toISO()!;
    const to = DateTime.fromISO(date, { zone: bookingConfig.timeZone }).plus({ days: 1 }).startOf("day").toUTC().toISO()!;
    const before = await publicReservations("2-06", from, to);
    assert.equal(before.length, 0);
    assert.equal(await countReservations(), 0);

    const summary = await readPendingSummary(token);
    assert.equal(summary.state, "ready");
    assert.equal(await countReservations(), 0);
    if (summary.state === "ready") {
      assert.equal(JSON.stringify(summary).includes("anna.nowak@agh.edu.pl"), false);
      assert.equal(JSON.stringify(summary).includes("600700800"), false);
    }
  });

  test("potwierdzenie zapisuje rezerwację, a ponowne użycie tokena nie tworzy drugiej", async () => {
    const date = futureDate();
    const notices: AdminNotice[] = [];
    const { sent } = await ask({ date, start: "10:00", end: "11:00", email: "jan@agh.edu.pl" });
    const token = tokenFrom(sent);
    const saved = await confirmReservation(token, { notify: async (notice) => { notices.push(notice); } });
    assert.equal(notices.length, 1);
    assert.equal(notices[0]?.email, "jan@agh.edu.pl");
    assert.equal(notices[0]?.phone, "600700800");
    assert.equal(JSON.stringify(notices[0]).includes("/potwierdz/"), false);
    assert.equal(JSON.stringify(saved).includes("600700800"), false);
    const listed = await listAdminReservations();
    assert.equal(listed.some((row) => row.phone === "600700800" && row.email === "jan@agh.edu.pl"), true);
    assert.equal(saved.status, "ok");
    if (saved.status === "ok") assert.equal(saved.roomName, "Sala 2.06");
    const again = await confirmReservation(token);
    assert.equal(again.status, "used");
    assert.equal(await countReservations(), 1);

    const from = DateTime.fromISO(date, { zone: bookingConfig.timeZone }).startOf("day").toUTC().toISO()!;
    const to = DateTime.fromISO(date, { zone: bookingConfig.timeZone }).plus({ days: 1 }).startOf("day").toUTC().toISO()!;
    const visible = await publicReservations("2-06", from, to);
    assert.equal(visible.length, 1);
    assert.equal(visible[0]?.displayName, "Anna Nowak");
    assert.equal(visible[0]?.purpose, "zajęcia");
    assert.deepEqual(Object.keys(visible[0] ?? {}).sort(), ["displayName", "endsAt", "purpose", "roomId", "startsAt"]);
    const blob = JSON.stringify(visible);
    assert.equal(blob.includes("agh.edu.pl"), false);
    assert.equal(blob.includes("600700800"), false);
    const shown = DateTime.fromISO(visible[0]!.startsAt).setZone(bookingConfig.timeZone);
    const shownEnd = DateTime.fromISO(visible[0]!.endsAt).setZone(bookingConfig.timeZone);
    assert.equal(shown.toFormat("HH:mm"), "10:00");
    assert.equal(shownEnd.toFormat("HH:mm"), "11:00");
  });

  test("nieudana informacja dla administratora nie cofa rezerwacji", async () => {
    const { sent } = await ask({ email: "zostaje@agh.edu.pl", phone: "600700811" });
    const saved = await confirmReservation(tokenFrom(sent), {
      notify: async () => {
        throw new MailDeliveryError();
      },
    });
    assert.equal(saved.status, "ok");
    assert.equal(await countReservations(), 1);
    assert.equal(JSON.stringify(saved).includes("600700811"), false);
  });

  test("wygasły link nie tworzy rezerwacji i usuwa dane kontaktowe", async () => {
    const { sent } = await ask({ email: "wygasa@agh.edu.pl" });
    await sql("update pending_reservations set expires_at = now() - interval '1 minute'");
    const result = await confirmReservation(tokenFrom(sent));
    assert.equal(result.status, "expired");
    assert.equal(await countReservations(), 0);
    const left = await sql<{ n: number }>("select count(*)::int as n from pending_reservations");
    assert.equal(Number(left[0]?.n ?? 0), 0);
  });

  test("sąsiednie terminy i ta sama godzina w innej sali są dozwolone", async () => {
    const date = futureDate(16);
    const first = await ask({ date, start: "10:00", end: "11:00", email: "a@agh.edu.pl" });
    const second = await ask({ date, start: "11:00", end: "12:00", email: "b@agh.edu.pl" });
    await sql(
      `insert into rooms (id, name, sort_order, is_demo, active)
       values ('sala-test', 'Sala testowa', 9, true, true)
       on conflict (id) do update set active = true`,
    );
    const other = await ask({ date, roomId: "sala-test", start: "10:00", end: "11:00", email: "c@agh.edu.pl" });
    assert.equal((await confirmReservation(tokenFrom(first.sent))).status, "ok");
    assert.equal((await confirmReservation(tokenFrom(second.sent))).status, "ok");
    assert.equal((await confirmReservation(tokenFrom(other.sent))).status, "ok");
    assert.equal(await countReservations(), 3);
  });

  test("nakładający się termin zwraca konflikt", async () => {
    const date = futureDate(18);
    const first = await ask({ date, start: "10:00", end: "11:30", email: "d@agh.edu.pl" });
    const second = await ask({ date, start: "11:00", end: "12:00", email: "e@agh.edu.pl" });
    assert.equal((await confirmReservation(tokenFrom(first.sent))).status, "ok");
    assert.equal((await confirmReservation(tokenFrom(second.sent))).status, "conflict");
    assert.equal(await countReservations(), 1);
  });

  test("dwa równoczesne potwierdzenia tego samego terminu zapisują jedną rezerwację", async () => {
    const date = futureDate(20);
    const first = await ask({ date, email: "f1@agh.edu.pl", ip: "203.0.113.21" });
    const second = await ask({ date, email: "f2@agh.edu.pl", ip: "203.0.113.22" });
    const [left, right] = await Promise.all([
      confirmReservation(tokenFrom(first.sent)),
      confirmReservation(tokenFrom(second.sent)),
    ]);
    const statuses = [left.status, right.status].sort();
    assert.deepEqual(statuses, ["conflict", "ok"]);
    assert.equal(await countReservations(), 1);
  });

  test("odrzuca przeszłość, równe godziny i czas poza konfiguracją", async () => {
    const yesterday = DateTime.now().setZone(bookingConfig.timeZone).minus({ days: 1 }).toISODate()!;
    const past = await ask({ date: yesterday });
    assert.equal(past.result.ok, false);
    assert.equal(past.sent.length, 0);
    const equal = await ask({ start: "10:00", end: "10:00", email: "g@agh.edu.pl" });
    assert.equal(equal.result.ok, false);
    if (!equal.result.ok) assert.equal(equal.result.message, messages.order);
    const early = await ask({ start: "07:00", end: "08:00", email: "h@agh.edu.pl" });
    assert.equal(early.result.ok, false);
    assert.equal(early.sent.length, 0);
  });

  test("nieudana wysyłka nie zostawia zgłoszenia", async () => {
    const { result } = await ask({ fail: true, email: "blad@agh.edu.pl" });
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.message, messages.sendFailed);
    const left = await sql<{ n: number }>("select count(*)::int as n from pending_reservations");
    assert.equal(Number(left[0]?.n ?? 0), 0);
    assert.equal(await countReservations(), 0);
  });

  test("limit wysyłki na adres e-mail", async () => {
    for (let index = 0; index < bookingConfig.rateLimitPerEmail; index += 1) {
      const outcome = await ask({
        email: "limit@agh.edu.pl",
        start: index % 2 === 0 ? "12:00" : "14:00",
        end: index % 2 === 0 ? "12:30" : "14:30",
        date: futureDate(21 + index),
        ip: `203.0.113.${30 + index}`,
      });
      assert.equal(outcome.result.ok, true);
    }
    const blocked = await ask({
      email: "limit@agh.edu.pl",
      date: futureDate(30),
      start: "15:00",
      end: "15:30",
      ip: "203.0.113.90",
    });
    assert.equal(blocked.result.ok, false);
    if (!blocked.result.ok) assert.equal(blocked.result.message, messages.rate);
    assert.equal(blocked.sent.length, 0);
  });

  test("sprzątanie usuwa wygasłe dane kontaktowe", async () => {
    await ask({ email: "sprzatanie@agh.edu.pl", phone: "501502503" });
    await sql("update pending_reservations set expires_at = now() - interval '1 minute'");
    await cleanupExpired();
    const left = await sql("select email, phone from pending_reservations");
    assert.equal(left.length, 0);
  });
});
