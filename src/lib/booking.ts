import { randomUUID } from "node:crypto";
import { appBaseUrl } from "@/lib/app-url";
import { bookingConfig } from "@/lib/booking-config";
import { sql, withTransaction, type QueryFn } from "@/lib/db";
import { parseAghEmail } from "@/lib/email";
import { logError } from "@/lib/log";
import {
  MailDeliveryError,
  sendAdminNotice,
  sendConfirmationEmail,
  type AdminNotice,
  type ConfirmationMessage,
} from "@/lib/mailer";
import { asLocale, copy, type Locale } from "@/lib/i18n";
import { parseDisplayName, parsePurpose } from "@/lib/label";
import { parsePhone } from "@/lib/phone";
import { hashToken, isTokenShape, newToken } from "@/lib/tokens";
import {
  asDate,
  formatWhen,
  revalidateInterval,
  slotInstants,
  validateSlot,
  warsawDateTime,
  warsawNow,
  type FieldName,
} from "@/lib/time";

export type PublicReservation = {
  roomId: string;
  startsAt: string;
  endsAt: string;
  displayName: string;
  purpose: string;
};

export type RoomOption = { id: string; name: string };

export type RequestResult =
  | { ok: true; message: string }
  | { ok: false; status: number; field?: FieldName; message: string };

type PublicLabel = { displayName: string; purpose: string };

export type PendingView =
  | ({ state: "ready" } & PublicLabel & { roomId: string; roomName: string; dateLabel: string; timeLabel: string })
  | ({ state: "used" } & PublicLabel & { roomId: string; roomName: string; dateLabel: string; timeLabel: string })
  | { state: "expired" };

export type ConfirmResult =
  | ({ status: "ok" } & PublicLabel & { roomId: string; roomName: string; dateLabel: string; timeLabel: string })
  | ({ status: "used" } & PublicLabel & { roomId: string; roomName: string; dateLabel: string; timeLabel: string })
  | { status: "conflict"; roomId?: string }
  | { status: "expired" }
  | { status: "invalid"; message: string; roomId?: string };

type SavedOutcome = Extract<ConfirmResult, { status: "ok" }> & { notice: AdminNotice };
type ConfirmOutcome = Exclude<ConfirmResult, { status: "ok" }> | SavedOutcome;

type SendMail = (message: ConfirmationMessage) => Promise<void>;

const ROOM_ID = /^[a-z0-9-]{1,64}$/;

export async function listRooms(): Promise<RoomOption[]> {
  const rows = await sql<{ id: string; name: string }>(
    "select id, name from rooms where active = true order by sort_order, name",
  );
  return rows.map((row) => ({ id: row.id, name: row.name }));
}

export async function publicReservations(
  roomId: string,
  fromIso: string,
  toIso: string,
): Promise<PublicReservation[]> {
  const rows = await sql<{
    room_id: string;
    starts_at: unknown;
    ends_at: unknown;
    display_name: string | null;
    purpose: string | null;
  }>(
    `select room_id, starts_at, ends_at, display_name, purpose
     from reservations
     where room_id = $1 and starts_at < $3 and ends_at > $2
     order by starts_at`,
    [roomId, fromIso, toIso],
  );
  return rows.map((row) => ({
    roomId: row.room_id,
    startsAt: asDate(row.starts_at).toISOString(),
    endsAt: asDate(row.ends_at).toISOString(),
    displayName: row.display_name ?? "",
    purpose: row.purpose ?? "",
  }));
}

export async function roomIsActive(roomId: string): Promise<boolean> {
  const rows = await sql<{ id: string }>(
    "select id from rooms where id = $1 and active = true",
    [roomId],
  );
  return rows.length > 0;
}

export async function cleanupExpired(): Promise<void> {
  await sql("delete from pending_reservations where consumed_at is null and expires_at <= now()");
  await sql(
    "delete from pending_reservations where consumed_at is not null and consumed_at <= now() - interval '24 hours'",
  );
  await sql("delete from email_send_log where created_at <= now() - interval '2 hours'");
}

export async function requestReservation(
  input: {
    roomId: string;
    date: string;
    start: string;
    end: string;
    displayName: string;
    purpose: string;
    email: string;
    phone: string;
  },
  options: { ip: string; locale?: Locale; sendMail?: SendMail },
): Promise<RequestResult> {
  const locale = asLocale(options.locale);
  const text = copy(locale);
  if (!ROOM_ID.test(input.roomId)) {
    return { ok: false, status: 400, field: "roomId", message: text.room };
  }
  const email = parseAghEmail(input.email);
  if (!email) return { ok: false, status: 400, field: "email", message: text.emailDomain };
  const phone = parsePhone(input.phone);
  if (!phone) return { ok: false, status: 400, field: "phone", message: text.phone };
  const displayName = parseDisplayName(input.displayName);
  if (!displayName) return { ok: false, status: 400, field: "displayName", message: text.displayName };
  const purpose = parsePurpose(input.purpose);
  if (!purpose) return { ok: false, status: 400, field: "purpose", message: text.purpose };
  const slot = validateSlot(input.date, input.start, input.end, warsawNow(), locale);
  if (!slot.ok) return { ok: false, status: 400, field: slot.field, message: slot.message };

  const rooms = await sql<{ name: string }>(
    "select name from rooms where id = $1 and active = true",
    [input.roomId],
  );
  if (rooms.length === 0) {
    return { ok: false, status: 400, field: "roomId", message: text.room };
  }

  const startIso = slot.start.toUTC().toISO();
  const endIso = slot.end.toUTC().toISO();
  if (!startIso || !endIso) {
    return { ok: false, status: 400, field: "date", message: text.date };
  }
  if (await slotTaken(input.roomId, startIso, endIso)) {
    return { ok: false, status: 409, message: text.conflict };
  }

  let origin: string;
  try {
    origin = appBaseUrl();
  } catch {
    logError("application base url is not configured");
    return { ok: false, status: 503, message: text.sendFailed };
  }
  if (!options.sendMail && !(process.env.SMTP_HOST?.trim())) {
    logError("smtp is not configured");
    return { ok: false, status: 503, message: text.sendFailed };
  }

  await cleanupExpired();
  if (await overRateLimit(email, options.ip)) {
    return { ok: false, status: 429, message: text.rate };
  }

  const token = newToken();
  const pendingId = randomUUID();
  const expiresAt = new Date(Date.now() + bookingConfig.tokenTtlMinutes * 60_000).toISOString();
  await sql(
    `insert into email_send_log (email_normalized, ip) values ($1, $2)`,
    [email, options.ip],
  );
  await sql(
    `insert into pending_reservations
       (id, room_id, starts_at, ends_at, email, phone, display_name, purpose, token_hash, expires_at)
     values ($1::uuid, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [pendingId, input.roomId, startIso, endIso, email, phone, displayName, purpose, hashToken(token), expiresAt],
  );

  const when = formatWhen(slot.start.toJSDate(), slot.end.toJSDate(), locale);
  const deliver = options.sendMail ?? sendConfirmationEmail;
  try {
    await deliver({
      to: email,
      roomName: rooms[0].name,
      dateLabel: when.dateLabel,
      timeLabel: when.timeLabel,
      displayName,
      purpose,
      locale,
      confirmUrl: `${origin}${locale === "en" ? "/en" : ""}/potwierdz/${token}`,
    });
  } catch (error) {
    await sql("delete from pending_reservations where id = $1::uuid", [pendingId]).catch(() => {
      logError("failed to delete unsent request");
    });
    if (!(error instanceof MailDeliveryError)) logError("confirmation email failed");
    return { ok: false, status: 503, message: text.sendFailed };
  }

  return { ok: true, message: text.checkMail };
}

export async function readPendingSummary(token: string, locale: Locale = "pl"): Promise<PendingView> {
  await cleanupExpired();
  if (!isTokenShape(token)) return { state: "expired" };
  const rows = await sql<{
    room_id: string;
    room_name: string;
    starts_at: unknown;
    ends_at: unknown;
    expires_at: unknown;
    consumed_at: unknown;
    display_name: string | null;
    purpose: string | null;
  }>(
    `select p.room_id, r.name as room_name, p.starts_at, p.ends_at, p.expires_at, p.consumed_at,
            p.display_name, p.purpose
     from pending_reservations p
     join rooms r on r.id = p.room_id
     where p.token_hash = $1`,
    [hashToken(token)],
  );
  if (rows.length === 0) return { state: "expired" };
  const row = rows[0];
  const when = formatWhen(asDate(row.starts_at), asDate(row.ends_at), locale);
  const described = {
    roomId: row.room_id,
    roomName: row.room_name,
    displayName: row.display_name ?? "",
    purpose: row.purpose ?? "",
    ...when,
  };
  if (row.consumed_at) return { state: "used", ...described };
  if (asDate(row.expires_at).getTime() <= Date.now()) return { state: "expired" };
  return { state: "ready", ...described };
}

export type AdminReservation = {
  roomName: string;
  dateLabel: string;
  timeLabel: string;
  displayName: string;
  purpose: string;
  email: string;
  phone: string;
};

export async function listAdminReservations(locale: Locale = "pl"): Promise<AdminReservation[]> {
  const from = warsawNow().startOf("day").toUTC().toISO();
  if (!from) return [];
  const rows = await sql<{
    room_name: string;
    starts_at: unknown;
    ends_at: unknown;
    email: string;
    phone: string;
    display_name: string | null;
    purpose: string | null;
  }>(
    `select r.name as room_name, res.starts_at, res.ends_at, res.email, res.phone,
            res.display_name, res.purpose
     from reservations res
     join rooms r on r.id = res.room_id
     where res.ends_at > $1
     order by res.starts_at`,
    [from],
  );
  return rows.map((row) => ({
    ...formatWhen(asDate(row.starts_at), asDate(row.ends_at), locale),
    roomName: row.room_name,
    displayName: row.display_name ?? "",
    purpose: row.purpose ?? "",
    email: row.email,
    phone: row.phone,
  }));
}

export async function confirmReservation(
  token: string,
  options: { notify?: (notice: AdminNotice) => Promise<void>; locale?: Locale } = {},
): Promise<ConfirmResult> {
  const locale = asLocale(options.locale);
  if (!isTokenShape(token)) return { status: "expired" };
  const tokenHash = hashToken(token);
  await cleanupExpired();
  try {
    const outcome: ConfirmOutcome = await withTransaction(async (query) => {
      const rows = await query<{
        id: string;
        room_id: string;
        starts_at: unknown;
        ends_at: unknown;
        expires_at: unknown;
        consumed_at: unknown;
        display_name: string | null;
        purpose: string | null;
      }>(
        `select id, room_id, starts_at, ends_at, expires_at, consumed_at, display_name, purpose
         from pending_reservations
         where token_hash = $1
         for update`,
        [tokenHash],
      );
      if (rows.length === 0) return { status: "expired" };
      const pending = rows[0];
      const start = asDate(pending.starts_at);
      const end = asDate(pending.ends_at);
      const names = await query<{ name: string }>("select name from rooms where id = $1", [pending.room_id]);
      const when = formatWhen(start, end, locale);
      const noticeWhen = formatWhen(start, end, "pl");
      const described = {
        roomId: pending.room_id,
        roomName: names[0]?.name ?? "Sala",
        displayName: pending.display_name ?? "",
        purpose: pending.purpose ?? "",
        ...when,
      };
      if (pending.consumed_at) return { status: "used", ...described };
      if (asDate(pending.expires_at).getTime() <= Date.now()) {
        await query("delete from pending_reservations where id = $1::uuid", [pending.id]);
        return { status: "expired" };
      }
      const invalid = revalidateInterval(start, end, warsawNow(), locale);
      if (invalid) return { status: "invalid", message: invalid.message, roomId: pending.room_id };

      await query("select pg_advisory_xact_lock(hashtext($1)::bigint)", [pending.room_id]);
      const startIso = start.toISOString();
      const endIso = end.toISOString();
      if (await slotTaken(pending.room_id, startIso, endIso, query)) {
        return { status: "conflict", roomId: pending.room_id };
      }

      const reservationId = randomUUID();
      const inserted = await query<{ id: string }>(
        `insert into reservations (id, room_id, starts_at, ends_at, email, phone, display_name, purpose)
         select $1::uuid, room_id, starts_at, ends_at, email, phone, display_name, purpose
         from pending_reservations
         where id = $2::uuid and consumed_at is null and email is not null and phone is not null
         returning id`,
        [reservationId, pending.id],
      );
      if (inserted.length === 0) return { status: "used", ...described };

      const slots = slotInstants(warsawDateTime(start), warsawDateTime(end));
      for (const slot of slots) {
        const slotIso = slot.toUTC().toISO();
        if (!slotIso) throw new Error("slot");
        await query(
          `insert into reservation_slots (room_id, slot_start, reservation_id) values ($1, $2, $3::uuid)`,
          [pending.room_id, slotIso, reservationId],
        );
      }
      await query(
        `update pending_reservations
         set consumed_at = now(), email = null, phone = null
         where id = $1::uuid`,
        [pending.id],
      );
      const contact = await query<{
        email: string;
        phone: string;
        display_name: string | null;
        purpose: string | null;
      }>(
        "select email, phone, display_name, purpose from reservations where id = $1::uuid",
        [reservationId],
      );
      const label = {
        displayName: contact[0]?.display_name ?? "",
        purpose: contact[0]?.purpose ?? "",
      };
      const notice: AdminNotice = {
        roomName: described.roomName,
        dateLabel: noticeWhen.dateLabel,
        timeLabel: noticeWhen.timeLabel,
        ...label,
        email: contact[0]?.email ?? "",
        phone: contact[0]?.phone ?? "",
      };
      return { status: "ok" as const, ...described, ...label, notice };
    });
    if (outcome.status === "ok") {
      if (outcome.notice.email && outcome.notice.phone) {
        try {
          await (options.notify ?? sendAdminNotice)(outcome.notice);
        } catch {
          logError("admin notice failed");
        }
      }
      return {
        status: "ok",
        roomId: outcome.roomId,
        roomName: outcome.roomName,
        dateLabel: outcome.dateLabel,
        timeLabel: outcome.timeLabel,
        displayName: outcome.displayName,
        purpose: outcome.purpose,
      };
    }
    return outcome;
  } catch (error) {
    if (isUniqueViolation(error)) return { status: "conflict" };
    logError("reservation confirm failed");
    throw error;
  }
}

async function overRateLimit(email: string, ip: string): Promise<boolean> {
  const window = bookingConfig.rateLimitWindowMinutes;
  const byEmail = await sql<{ n: number }>(
    `select count(*)::int as n from email_send_log
     where email_normalized = $1 and created_at > now() - ($2::int * interval '1 minute')`,
    [email, window],
  );
  const byIp = await sql<{ n: number }>(
    `select count(*)::int as n from email_send_log
     where ip = $1 and created_at > now() - ($2::int * interval '1 minute')`,
    [ip, window],
  );
  return Number(byEmail[0]?.n ?? 0) >= bookingConfig.rateLimitPerEmail
    || Number(byIp[0]?.n ?? 0) >= bookingConfig.rateLimitPerIp;
}

async function slotTaken(roomId: string, startIso: string, endIso: string, query: QueryFn = sql): Promise<boolean> {
  const rows = await query(
    `select 1 as hit from reservation_slots
     where room_id = $1 and slot_start >= $2 and slot_start < $3
     limit 1`,
    [roomId, startIso, endIso],
  );
  return rows.length > 0;
}

function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && (error as { code?: string }).code === "23505";
}
