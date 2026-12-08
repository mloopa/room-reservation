import { createHash, randomBytes } from "node:crypto";
import { bookingConfig } from "@/lib/booking-config";

export function newToken(): string {
  return randomBytes(bookingConfig.tokenBytes).toString("base64url");
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function isTokenShape(token: string): boolean {
  if (token.length < 43 || token.length > 128) return false;
  return /^[A-Za-z0-9_-]+$/.test(token);
}
