import { randomUUID } from "node:crypto";
import { DateTime } from "luxon";
import { cleanupAccess, type Viewer } from "@/lib/access";
import { bookingConfig } from "@/lib/booking-config";
import { sql, withTransaction, type QueryFn } from "@/lib/db";
import { asLocale, copy, type Locale } from "@/lib/i18n";
import { parseDisplayName, parsePurpose } from "@/lib/label";
import { logError } from "@/lib/log";
import { sendAdminNotice, sendDisplacedNotice, type AdminNotice, type DisplacedNotice } from "@/lib/mailer";
import { parsePhone } from "@/lib/phone";
import { weeklyDates } from "@/lib/semester";
import {
  asDate,
  formatWhen,
  slotInstants,
  validateSlot,
  warsawDateTime,
  warsawNow,
  type FieldName,
} from "@/lib/time";

export type PublicReservation = {
  id: string;
  roomId: string;
  startsAt: string;
  endsAt: string;
  displayName: string;
  purpose: string;
  priority: boolean;
  conflict: boolean;
  seriesId: string | null;
  canEdit: boolean;
  lockedReason: "deadline" | null;
};

export type RoomOption = { id: string; name: string };

export type ActionResult =
  | { ok: true; message: string; created?: number; skipped?: string[]; displaced?: number }
  | { ok: false; status: number; field?: FieldName; message: string; conflicts?: string[] };

type Notify = {
  admin?: (notice: AdminNotice) => Promise<void>;
  displaced?: (notice: DisplacedNotice) => Promise<void>;
};

type ReservationRow = {
  id: string;
  room_id: string;
  starts_at: unknown;
  ends_at: unknown;
  email: string;
  phone: string;
  display_name: string | null;
  purpose: string | null;
  priority: boolean;
  displaced_by: string | null;
  series_id: string | null;
};

const ROOM_ID = /^[a-z0-9-]{1,64}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const COLUMNS = "id, room_id, starts_at, ends_at, email, phone, display_name, purpose, priority, displaced_by, series_id";

export async function listRooms(): Promise<RoomOption[]> {
  const rows = await sql<{ id: string; name: string }>(
    "select id, name from rooms where active = true order by sort_order, name",
  );
  return rows.map((row) => ({ id: row.id, name: row.name }));
}

export async function roomIsActive(roomId: string): Promise<boolean> {
  const rows = await sql<{ id: string }>("select id from rooms where id = $1 and active = true", [roomId]);
  return rows.length > 0;
}

export async function cleanupExpired(): Promise<void> {
  await sql("delete from pending_reservations where expires_at <= now() - interval '1 day'");
  await sql("delete from email_send_log where created_at <= now() - interval '2 hours'");
  await cleanupAccess();
}

/**
 * Osoba z listy zmienia lub odwołuje swoją rezerwację najpóźniej dzień przed terminem.
 * Władze Wydziału i administrator mogą zawsze. Rezerwację ustąpioną można przenieść zawsze.
 */
export function changeAllowed(
  viewer: Viewer | null,
  row: { email: string; starts_at: unknown; displaced_by: string | null },
  now: DateTime = warsawNow(),
): "ok" | "forbidden" | "deadline" {
  if (!viewer) return "forbidden";
  if (viewer.admin || viewer.priority) return "ok";
  if (row.email !== viewer.email) return "forbidden";
  if (row.displaced_by) return "ok";
  const eventDay = warsawDateTime(asDate(row.starts_at)).startOf("day");
  return now < eventDay ? "ok" : "deadline";
}

export async function publicReservations(
  roomId: string,
  fromIso: string,
  toIso: string,
  viewer: Viewer | null = null,
): Promise<PublicReservation[]> {
  const rows = await sql<ReservationRow>(
    `select ${COLUMNS} from reservations
     where room_id = $1 and starts_at < $3 and ends_at > $2
     order by starts_at, priority desc`,
    [roomId, fromIso, toIso],
  );
  const now = warsawNow();
  return rows.map((row) => {
    const allowed = changeAllowed(viewer, row, now);
    const own = viewer !== null && (viewer.admin || viewer.priority || row.email === viewer.email);
    return {
      id: row.id,
      roomId: row.room_id,
      startsAt: asDate(row.starts_at).toISOString(),
      endsAt: asDate(row.ends_at).toISOString(),
      displayName: row.display_name ?? "",
      purpose: row.purpose ?? "",
      priority: row.priority,
      conflict: row.displaced_by !== null,
      seriesId: row.series_id,
      canEdit: allowed === "ok",
      lockedReason: own && allowed === "deadline" ? "deadline" : null,
    };
  });
}

export type CreateInput = {
  roomId: string;
  date: string;
  start: string;
  end: string;
  displayName: string;
  purpose: string;
  phone: string;
  repeatUntil?: string;
  priority?: boolean;
  skipConflicts?: boolean;
};

type Occurrence = { date: string; startIso: string; endIso: string; start: DateTime; end: DateTime };

export async function createReservation(
  input: CreateInput,
  viewer: Viewer | null,
  options: { locale?: Locale; notify?: Notify } = {},
): Promise<ActionResult> {
  const locale = asLocale(options.locale);
  const text = copy(locale);
  if (!viewer) return { ok: false, status: 401, message: text.signInRequired };
  if (!ROOM_ID.test(input.roomId) || !(await roomIsActive(input.roomId))) {
    return { ok: false, status: 400, field: "roomId", message: text.room };
  }
  const displayName = parseDisplayName(input.displayName);
  if (!displayName) return { ok: false, status: 400, field: "displayName", message: text.displayName };
  const purpose = parsePurpose(input.purpose);
  if (!purpose) return { ok: false, status: 400, field: "purpose", message: text.purpose };
  const phone = parsePhone(input.phone);
  if (!phone) return { ok: false, status: 400, field: "phone", message: text.phone };
  if (input.priority && !viewer.priority) return { ok: false, status: 403, message: text.priorityOnly };

  const first = validateSlot(input.date, input.start, input.end, warsawNow(), locale);
  if (!first.ok) return { ok: false, status: 400, field: first.field, message: first.message };

  let dates = [input.date];
  if (input.repeatUntil) {
    const until = DateTime.fromISO(input.repeatUntil, { zone: bookingConfig.timeZone });
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.repeatUntil) || !until.isValid || input.repeatUntil < input.date) {
      return { ok: false, status: 400, field: "repeatUntil", message: text.repeatUntil };
    }
    if (until.diff(first.start.startOf("day"), "weeks").weeks >= bookingConfig.maxSeriesWeeks) {
      return { ok: false, status: 400, field: "repeatUntil", message: text.repeatTooLong };
    }
    dates = weeklyDates(input.date, input.repeatUntil);
  }

  const occurrences: Occurrence[] = [];
  for (const date of dates) {
    const slot = validateSlot(date, input.start, input.end, warsawNow(), locale);
    if (!slot.ok) return { ok: false, status: 400, field: slot.field, message: slot.message };
    occurrences.push({
      date,
      start: slot.start,
      end: slot.end,
      startIso: slot.start.toUTC().toISO()!,
      endIso: slot.end.toUTC().toISO()!,
    });
  }

  const priority = Boolean(input.priority);
  const seriesId = occurrences.length > 1 ? randomUUID() : null;
  const displacedRows: ReservationRow[] = [];
  const skipped: string[] = [];
  let created = 0;

  try {
    const outcome = await withTransaction(async (query): Promise<ActionResult | null> => {
      await query("select pg_advisory_xact_lock(hashtext($1)::bigint)", [input.roomId]);
      const clashes = new Map<string, ReservationRow[]>();
      for (const occurrence of occurrences) {
        const holders = await slotHolders(query, input.roomId, occurrence.startIso, occurrence.endIso);
        if (holders.length) clashes.set(occurrence.date, holders);
      }
      if (clashes.size && !priority && !input.skipConflicts) {
        const conflicts = occurrences
          .filter((occurrence) => clashes.has(occurrence.date))
          .map((occurrence) => describe(occurrence.start, occurrence.end, locale));
        const message = occurrences.length > 1 ? text.seriesConflict : text.conflict;
        return { ok: false, status: 409, message, conflicts };
      }

      for (const occurrence of occurrences) {
        const holders = clashes.get(occurrence.date) ?? [];
        if (holders.length && !priority) {
          skipped.push(describe(occurrence.start, occurrence.end, locale));
          continue;
        }
        const id = randomUUID();
        for (const holder of holders) {
          await query("delete from reservation_slots where reservation_id = $1::uuid", [holder.id]);
          await query("update reservations set displaced_by = $2::uuid, updated_at = now() where id = $1::uuid", [
            holder.id,
            id,
          ]);
          await log(query, holder.id, viewer.email, "displaced", `${summary(holder)} → ${id}`);
          displacedRows.push(holder);
        }
        await query(
          `insert into reservations (id, room_id, starts_at, ends_at, email, phone, display_name, purpose, priority, series_id)
           values ($1::uuid, $2, $3, $4, $5, $6, $7, $8, $9, $10::uuid)`,
          [id, input.roomId, occurrence.startIso, occurrence.endIso, viewer.email, phone, displayName, purpose, priority, seriesId],
        );
        await claimSlots(query, input.roomId, id, occurrence.start, occurrence.end);
        await log(
          query,
          id,
          viewer.email,
          "created",
          `${input.roomId} ${occurrence.date} ${input.start}–${input.end} · ${displayName} · ${purpose}${priority ? " · priorytet" : ""}`,
        );
        created += 1;
      }
      if (created === 0) {
        return { ok: false, status: 409, message: text.seriesConflict, conflicts: skipped };
      }
      return null;
    });
    if (outcome) return outcome;
  } catch (error) {
    if (isUniqueViolation(error)) return { ok: false, status: 409, message: text.conflict };
    logError("reservation create failed");
    throw error;
  }

  const rooms = await sql<{ name: string }>("select name from rooms where id = $1", [input.roomId]);
  const roomName = rooms[0]?.name ?? input.roomId;
  const firstWhen = formatWhen(occurrences[0].start.toJSDate(), occurrences[0].end.toJSDate(), "pl");
  await deliverSafely(options.notify?.admin ?? sendAdminNotice, {
    roomName,
    dateLabel: firstWhen.dateLabel,
    timeLabel: firstWhen.timeLabel,
    displayName,
    purpose,
    email: viewer.email,
    phone,
    repeatUntil: seriesId ? occurrences[occurrences.length - 1].date : undefined,
    count: created,
    priority,
  });
  for (const holder of displacedRows) {
    const when = formatWhen(asDate(holder.starts_at), asDate(holder.ends_at), "pl");
    await deliverSafely(options.notify?.displaced ?? sendDisplacedNotice, {
      to: holder.email,
      roomName,
      dateLabel: when.dateLabel,
      timeLabel: when.timeLabel,
      displayName: holder.display_name ?? "",
      purpose: holder.purpose ?? "",
      byName: displayName,
      byPurpose: purpose,
    });
  }

  const message = created > 1 ? text.savedSeries.replace("{n}", String(created)) : text.saved;
  return { ok: true, message, created, skipped, displaced: displacedRows.length };
}

export type UpdateInput = {
  date: string;
  start: string;
  end: string;
  displayName: string;
  purpose: string;
};

export async function updateReservation(
  id: string,
  input: UpdateInput,
  viewer: Viewer | null,
  options: { locale?: Locale } = {},
): Promise<ActionResult> {
  const locale = asLocale(options.locale);
  const text = copy(locale);
  if (!viewer) return { ok: false, status: 401, message: text.signInRequired };
  if (!UUID.test(id)) return { ok: false, status: 404, message: text.notFound };
  const displayName = parseDisplayName(input.displayName);
  if (!displayName) return { ok: false, status: 400, field: "displayName", message: text.displayName };
  const purpose = parsePurpose(input.purpose);
  if (!purpose) return { ok: false, status: 400, field: "purpose", message: text.purpose };
  const slot = validateSlot(input.date, input.start, input.end, warsawNow(), locale);
  if (!slot.ok) return { ok: false, status: 400, field: slot.field, message: slot.message };
  const startIso = slot.start.toUTC().toISO()!;
  const endIso = slot.end.toUTC().toISO()!;

  try {
    return await withTransaction(async (query): Promise<ActionResult> => {
      const rows = await query<ReservationRow>(`select ${COLUMNS} from reservations where id = $1::uuid for update`, [id]);
      const row = rows[0];
      if (!row) return { ok: false, status: 404, message: text.notFound };
      const allowed = changeAllowed(viewer, row);
      if (allowed === "forbidden") return { ok: false, status: 403, message: text.forbidden };
      if (allowed === "deadline") return { ok: false, status: 403, message: text.deadline };
      await query("select pg_advisory_xact_lock(hashtext($1)::bigint)", [row.room_id]);
      await query("delete from reservation_slots where reservation_id = $1::uuid", [id]);
      const holders = await slotHolders(query, row.room_id, startIso, endIso);
      if (holders.length) {
        throw new ConflictSignal(describe(slot.start, slot.end, locale));
      }
      await claimSlots(query, row.room_id, id, slot.start, slot.end);
      await query(
        `update reservations
         set starts_at = $2, ends_at = $3, display_name = $4, purpose = $5, displaced_by = null, updated_at = now()
         where id = $1::uuid`,
        [id, startIso, endIso, displayName, purpose],
      );
      await log(
        query,
        id,
        viewer.email,
        "updated",
        `${summary(row)} → ${input.date} ${input.start}–${input.end} · ${displayName} · ${purpose}`,
      );
      await restoreDisplaced(query, id, viewer.email);
      return { ok: true, message: text.updated };
    });
  } catch (error) {
    if (error instanceof ConflictSignal) {
      return { ok: false, status: 409, message: text.conflict, conflicts: [error.label] };
    }
    if (isUniqueViolation(error)) return { ok: false, status: 409, message: text.conflict };
    logError("reservation update failed");
    throw error;
  }
}

export async function cancelReservation(
  id: string,
  scope: "one" | "following",
  viewer: Viewer | null,
  options: { locale?: Locale } = {},
): Promise<ActionResult> {
  const text = copy(asLocale(options.locale));
  if (!viewer) return { ok: false, status: 401, message: text.signInRequired };
  if (!UUID.test(id)) return { ok: false, status: 404, message: text.notFound };
  return withTransaction(async (query): Promise<ActionResult> => {
    const rows = await query<ReservationRow>(`select ${COLUMNS} from reservations where id = $1::uuid for update`, [id]);
    const row = rows[0];
    if (!row) return { ok: false, status: 404, message: text.notFound };
    const allowed = changeAllowed(viewer, row);
    if (allowed === "forbidden") return { ok: false, status: 403, message: text.forbidden };
    if (allowed === "deadline") return { ok: false, status: 403, message: text.deadline };
    await query("select pg_advisory_xact_lock(hashtext($1)::bigint)", [row.room_id]);
    let targets = [row];
    if (scope === "following" && row.series_id) {
      targets = await query<ReservationRow>(
        `select ${COLUMNS} from reservations
         where series_id = $1::uuid and starts_at >= $2
         order by starts_at for update`,
        [row.series_id, asDate(row.starts_at).toISOString()],
      );
      targets = targets.filter((target) => changeAllowed(viewer, target) === "ok");
    }
    for (const target of targets) {
      await query("delete from reservations where id = $1::uuid", [target.id]);
      await log(query, target.id, viewer.email, "cancelled", summary(target));
      await restoreDisplaced(query, target.id, viewer.email);
    }
    const message = targets.length > 1 ? text.cancelledSeries.replace("{n}", String(targets.length)) : text.cancelled;
    return { ok: true, message };
  });
}

export type AdminReservation = {
  id: string;
  roomName: string;
  dateLabel: string;
  timeLabel: string;
  displayName: string;
  purpose: string;
  email: string;
  phone: string;
  priority: boolean;
  conflict: boolean;
  series: boolean;
};

export async function listAdminReservations(locale: Locale = "pl"): Promise<AdminReservation[]> {
  const from = warsawNow().startOf("day").toUTC().toISO();
  if (!from) return [];
  const rows = await sql<ReservationRow & { room_name: string }>(
    `select r.name as room_name, res.id, res.room_id, res.starts_at, res.ends_at, res.email, res.phone,
            res.display_name, res.purpose, res.priority, res.displaced_by, res.series_id
     from reservations res
     join rooms r on r.id = res.room_id
     where res.ends_at > $1
     order by res.starts_at, res.priority desc`,
    [from],
  );
  return rows.map((row) => ({
    ...formatWhen(asDate(row.starts_at), asDate(row.ends_at), locale),
    id: row.id,
    roomName: row.room_name,
    displayName: row.display_name ?? "",
    purpose: row.purpose ?? "",
    email: row.email,
    phone: row.phone,
    priority: row.priority,
    conflict: row.displaced_by !== null,
    series: row.series_id !== null,
  }));
}

export type LogEntry = { when: string; actor: string; action: string; details: string };

export async function recentLog(limit = 100): Promise<LogEntry[]> {
  const rows = await sql<{ created_at: unknown; actor: string; action: string; details: string }>(
    "select created_at, actor, action, details from reservation_log order by created_at desc, id desc limit $1",
    [limit],
  );
  return rows.map((row) => ({
    when: warsawDateTime(asDate(row.created_at)).toFormat("yyyy-MM-dd HH:mm"),
    actor: row.actor,
    action: row.action,
    details: row.details,
  }));
}

export async function lastContact(email: string): Promise<{ displayName: string; phone: string }> {
  const rows = await sql<{ display_name: string | null; phone: string }>(
    "select display_name, phone from reservations where email = $1 order by created_at desc limit 1",
    [email],
  );
  return { displayName: rows[0]?.display_name ?? "", phone: rows[0]?.phone ?? "" };
}

class ConflictSignal extends Error {
  constructor(readonly label: string) {
    super("conflict");
  }
}

async function slotHolders(query: QueryFn, roomId: string, startIso: string, endIso: string): Promise<ReservationRow[]> {
  return query<ReservationRow>(
    `select ${COLUMNS.split(", ").map((column) => `r.${column}`).join(", ")}
     from reservations r
     where r.id in (
       select reservation_id from reservation_slots
       where room_id = $1 and slot_start >= $2 and slot_start < $3
     )
     order by r.starts_at`,
    [roomId, startIso, endIso],
  );
}

async function claimSlots(query: QueryFn, roomId: string, id: string, start: DateTime, end: DateTime): Promise<void> {
  for (const slot of slotInstants(start, end)) {
    await query("insert into reservation_slots (room_id, slot_start, reservation_id) values ($1, $2, $3::uuid)", [
      roomId,
      slot.toUTC().toISO(),
      id,
    ]);
  }
}

/** Gdy rezerwacja priorytetowa znika lub się przesuwa, ustąpione rezerwacje wracają, jeśli termin jest wolny. */
async function restoreDisplaced(query: QueryFn, byId: string, actor: string): Promise<void> {
  const rows = await query<ReservationRow>(`select ${COLUMNS} from reservations where displaced_by = $1::uuid`, [byId]);
  for (const row of rows) {
    const start = asDate(row.starts_at);
    const end = asDate(row.ends_at);
    const holders = await slotHolders(query, row.room_id, start.toISOString(), end.toISOString());
    if (holders.length) {
      await query("update reservations set displaced_by = $2::uuid where id = $1::uuid", [row.id, holders[0].id]);
      continue;
    }
    await claimSlots(query, row.room_id, row.id, warsawDateTime(start), warsawDateTime(end));
    await query("update reservations set displaced_by = null, updated_at = now() where id = $1::uuid", [row.id]);
    await log(query, row.id, actor, "restored", summary(row));
  }
}

async function log(query: QueryFn, id: string, actor: string, action: string, details: string): Promise<void> {
  await query("insert into reservation_log (reservation_id, actor, action, details) values ($1::uuid, $2, $3, $4)", [
    id,
    actor,
    action,
    details.slice(0, 500),
  ]);
}

function summary(row: ReservationRow): string {
  const start = warsawDateTime(asDate(row.starts_at));
  const end = warsawDateTime(asDate(row.ends_at));
  return `${row.room_id} ${start.toFormat("yyyy-MM-dd HH:mm")}–${end.toFormat("HH:mm")} · ${row.display_name ?? ""} · ${row.purpose ?? ""} (${row.email})`;
}

function describe(start: DateTime, end: DateTime, locale: Locale): string {
  const when = formatWhen(start.toJSDate(), end.toJSDate(), locale);
  return `${when.dateLabel}, ${when.timeLabel}`;
}

async function deliverSafely<T>(send: (value: T) => Promise<void>, value: T): Promise<void> {
  try {
    await send(value);
  } catch {
    logError("notification failed");
  }
}

function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && (error as { code?: string }).code === "23505";
}
