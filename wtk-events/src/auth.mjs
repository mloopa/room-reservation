import { randomBytes, scryptSync, timingSafeEqual, createHash, randomUUID } from "node:crypto";

const KEY_LENGTH = 32;

function hashPassword(password, salt) {
  return scryptSync(password, salt, KEY_LENGTH);
}

export function createAdmin(db, username, password) {
  const name = String(username || "").trim().toLowerCase();
  if (!/^[a-z0-9._-]{3,40}$/.test(name)) {
    throw new Error("Account name must be 3–40 characters: letters, digits, a dot, or a hyphen.");
  }
  if (String(password || "").length < 12) {
    throw new Error("Password must be at least 12 characters.");
  }
  const salt = randomBytes(16);
  const hash = hashPassword(password, salt);
  const existing = db.prepare("select id from admins where username = ?").get(name);
  if (existing) {
    db.prepare("update admins set salt = ?, password_hash = ? where id = ?").run(
      salt.toString("hex"),
      hash.toString("hex"),
      existing.id,
    );
    db.prepare("delete from sessions where admin_id = ?").run(existing.id);
    return existing.id;
  }
  const id = randomUUID();
  db.prepare(
    "insert into admins (id, username, salt, password_hash, created_at) values (?, ?, ?, ?, ?)",
  ).run(id, name, salt.toString("hex"), hash.toString("hex"), new Date().toISOString());
  return id;
}

const DUMMY_SALT = Buffer.alloc(16, 1);
const DUMMY_HASH = hashPassword("invalid-password", DUMMY_SALT);

export function verifyAdmin(db, username, password) {
  const name = String(username || "").trim().toLowerCase();
  const row = db.prepare("select id, salt, password_hash from admins where username = ?").get(name);
  const salt = row ? Buffer.from(row.salt, "hex") : DUMMY_SALT;
  const expected = row ? Buffer.from(row.password_hash, "hex") : DUMMY_HASH;
  const actual = hashPassword(String(password || ""), salt);
  const match = actual.length === expected.length && timingSafeEqual(actual, expected);
  if (!row || !match) return null;
  return row.id;
}

export function tokenHash(token) {
  return createHash("sha256").update(token).digest("hex");
}

export function createSession(db, adminId) {
  const token = randomBytes(32).toString("base64url");
  const csrf = randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + 12 * 60 * 60 * 1000).toISOString();
  db.prepare("insert into sessions (token_hash, admin_id, csrf, expires_at) values (?, ?, ?, ?)").run(
    tokenHash(token),
    adminId,
    csrf,
    expires,
  );
  return { token, csrf, expires };
}

export function readSession(db, token) {
  if (!token) return null;
  const row = db
    .prepare(
      `select s.token_hash, s.csrf, s.expires_at, s.admin_id, a.username
       from sessions s join admins a on a.id = s.admin_id
       where s.token_hash = ?`,
    )
    .get(tokenHash(token));
  if (!row) return null;
  if (Date.parse(row.expires_at) <= Date.now()) {
    db.prepare("delete from sessions where token_hash = ?").run(row.token_hash);
    return null;
  }
  return row;
}

export function destroySession(db, token) {
  if (!token) return;
  db.prepare("delete from sessions where token_hash = ?").run(tokenHash(token));
}

export function csrfMatches(session, supplied) {
  const left = Buffer.from(String(session?.csrf || ""));
  const right = Buffer.from(String(supplied || ""));
  return left.length > 0 && left.length === right.length && timingSafeEqual(left, right);
}

export function loginBlocked(db, ip, limit = 8, now = Date.now()) {
  const since = new Date(now - 15 * 60 * 1000).toISOString();
  const row = db.prepare("select count(*) as count from login_attempts where ip = ? and at > ?").get(ip, since);
  return row.count >= limit;
}

export function noteLoginFailure(db, ip) {
  db.prepare("insert into login_attempts (ip, at) values (?, ?)").run(ip, new Date().toISOString());
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  db.prepare("delete from login_attempts where at < ?").run(since);
}

export function clearLoginFailures(db, ip) {
  db.prepare("delete from login_attempts where ip = ?").run(ip);
}

export function newLoginCsrf() {
  return randomBytes(32).toString("base64url");
}
