import { sessionValid } from "@/lib/admin-auth";
import { bookingConfig } from "@/lib/booking-config";
import { sql } from "@/lib/db";
import { parseAghEmail } from "@/lib/email";
import { hashToken, isTokenShape, newToken } from "@/lib/tokens";

export const userCookieName = "user_session";
export const userSessionSeconds = 30 * 24 * 60 * 60;
export const adminActor = "administrator";

export type Viewer = {
  email: string;
  priority: boolean;
  admin: boolean;
};

export type BookingUser = { email: string; priority: boolean };

export async function listBookingUsers(): Promise<BookingUser[]> {
  const rows = await sql<{ email: string; is_priority: boolean }>(
    "select email, is_priority from booking_users order by email",
  );
  return rows.map((row) => ({ email: row.email, priority: row.is_priority }));
}

export async function findBookingUser(rawEmail: string): Promise<BookingUser | null> {
  const email = parseAghEmail(rawEmail);
  if (!email) return null;
  const rows = await sql<{ email: string; is_priority: boolean }>(
    "select email, is_priority from booking_users where email = $1",
    [email],
  );
  return rows[0] ? { email: rows[0].email, priority: rows[0].is_priority } : null;
}

export async function addBookingUser(rawEmail: string, priority: boolean): Promise<string | null> {
  const email = parseAghEmail(rawEmail);
  if (!email) return null;
  await sql(
    `insert into booking_users (email, is_priority) values ($1, $2)
     on conflict (email) do update set is_priority = excluded.is_priority`,
    [email, priority],
  );
  return email;
}

export async function setUserPriority(rawEmail: string, priority: boolean): Promise<void> {
  const email = parseAghEmail(rawEmail);
  if (!email) return;
  await sql("update booking_users set is_priority = $2 where email = $1", [email, priority]);
}

export async function removeBookingUser(rawEmail: string): Promise<void> {
  const email = parseAghEmail(rawEmail);
  if (!email) return;
  await sql("delete from booking_users where email = $1", [email]);
  await sql("delete from user_sessions where email = $1", [email]);
  await sql("delete from login_tokens where email = $1", [email]);
}

export async function createLoginToken(email: string): Promise<string> {
  const token = newToken();
  const expiresAt = new Date(Date.now() + bookingConfig.tokenTtlMinutes * 60_000).toISOString();
  await sql("insert into login_tokens (token_hash, email, expires_at) values ($1, $2, $3)", [
    hashToken(token),
    email,
    expiresAt,
  ]);
  return token;
}

export type LoginTokenState = { state: "ready"; email: string } | { state: "expired" };

export async function readLoginToken(token: string): Promise<LoginTokenState> {
  if (!isTokenShape(token)) return { state: "expired" };
  const rows = await sql<{ email: string; expires_at: Date | string; consumed_at: unknown }>(
    "select email, expires_at, consumed_at from login_tokens where token_hash = $1",
    [hashToken(token)],
  );
  const row = rows[0];
  if (!row || row.consumed_at || new Date(row.expires_at).getTime() <= Date.now()) return { state: "expired" };
  return { state: "ready", email: row.email };
}

/** Zużywa link i zwraca surową wartość ciasteczka sesji albo null. */
export async function consumeLoginToken(token: string): Promise<string | null> {
  if (!isTokenShape(token)) return null;
  const rows = await sql<{ email: string }>(
    `update login_tokens set consumed_at = now()
     where token_hash = $1 and consumed_at is null and expires_at > now()
     returning email`,
    [hashToken(token)],
  );
  const email = rows[0]?.email;
  if (!email || !(await findBookingUser(email))) return null;
  const session = newToken();
  const expiresAt = new Date(Date.now() + userSessionSeconds * 1000).toISOString();
  await sql("insert into user_sessions (token_hash, email, expires_at) values ($1, $2, $3)", [
    hashToken(session),
    email,
    expiresAt,
  ]);
  return session;
}

export async function endSession(session: string | undefined): Promise<void> {
  if (!session || !isTokenShape(session)) return;
  await sql("delete from user_sessions where token_hash = $1", [hashToken(session)]);
}

export async function cleanupAccess(): Promise<void> {
  await sql("delete from login_tokens where expires_at <= now() - interval '1 day'");
  await sql("delete from user_sessions where expires_at <= now()");
}

export async function viewerFrom(cookies: { session?: string; admin?: string }): Promise<Viewer | null> {
  const admin = sessionValid(cookies.admin);
  let user: BookingUser | null = null;
  if (cookies.session && isTokenShape(cookies.session)) {
    const rows = await sql<{ email: string; is_priority: boolean }>(
      `select u.email, u.is_priority
       from user_sessions s
       join booking_users u on u.email = s.email
       where s.token_hash = $1 and s.expires_at > now()`,
      [hashToken(cookies.session)],
    );
    if (rows[0]) user = { email: rows[0].email, priority: rows[0].is_priority };
  }
  if (!user && !admin) return null;
  return {
    email: user?.email ?? adminActor,
    priority: admin || Boolean(user?.priority),
    admin,
  };
}
