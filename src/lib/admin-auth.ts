import { createHmac, createHash, timingSafeEqual } from "node:crypto";

export const adminCookieName = "admin_session";
export const adminSessionSeconds = 12 * 60 * 60;

const failures = new Map<string, number[]>();
const windowMs = 15 * 60 * 1000;
const maxFailures = 8;

function password(): string {
  return process.env.ADMIN_PASSWORD ?? "";
}

export function adminPasswordConfigured(): boolean {
  return password().length > 0;
}

export function passwordMatches(input: string): boolean {
  const expected = password();
  if (!expected || input.length > 200) return false;
  const actualHash = createHash("sha256").update(input).digest();
  const expectedHash = createHash("sha256").update(expected).digest();
  return timingSafeEqual(actualHash, expectedHash);
}

export function loginBlocked(ip: string, now = Date.now()): boolean {
  const recent = (failures.get(ip) ?? []).filter((time) => now - time < windowMs);
  failures.set(ip, recent);
  return recent.length >= maxFailures;
}

export function noteLoginFailure(ip: string, now = Date.now()): void {
  const recent = (failures.get(ip) ?? []).filter((time) => now - time < windowMs);
  recent.push(now);
  failures.set(ip, recent);
}

export function createSessionValue(now = Date.now()): string | null {
  const secret = password();
  if (!secret) return null;
  const exp = Math.floor(now / 1000) + adminSessionSeconds;
  const mac = createHmac("sha256", secret).update(String(exp)).digest("base64url");
  return `${exp}.${mac}`;
}

export function sessionValid(value: string | undefined, now = Date.now()): boolean {
  const secret = password();
  if (!secret || !value) return false;
  const dot = value.indexOf(".");
  if (dot <= 0) return false;
  const expText = value.slice(0, dot);
  const mac = value.slice(dot + 1);
  if (!/^\d{1,12}$/.test(expText)) return false;
  if (Number(expText) * 1000 <= now) return false;
  const expected = createHmac("sha256", secret).update(expText).digest("base64url");
  const actual = Buffer.from(mac);
  const wanted = Buffer.from(expected);
  if (actual.length !== wanted.length) return false;
  return timingSafeEqual(actual, wanted);
}
