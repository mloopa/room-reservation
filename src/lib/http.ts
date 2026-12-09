import { NextResponse } from "next/server";
import { messages } from "@/lib/messages";

export function json(body: unknown, status = 200): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

export function rejectCrossSite(request: Request): NextResponse | null {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") {
    return json({ ok: false, message: messages.rejected }, 403);
  }
  return null;
}

export function secureCookie(request: Request): boolean {
  if (request.headers.get("x-forwarded-proto") === "https") return true;
  try {
    if (new URL(request.url).protocol === "https:") return true;
  } catch {
    // Adres żądania za proxy bywa niekompletny. Wtedy decyduje APP_BASE_URL.
  }
  return (process.env.APP_BASE_URL ?? "").trim().startsWith("https://");
}

export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  const candidate = (forwarded?.split(",")[0] ?? request.headers.get("x-real-ip") ?? "").trim();
  if (/^[0-9a-fA-F:.]{1,64}$/.test(candidate)) return candidate;
  return "unknown";
}

export async function readJson(request: Request): Promise<unknown> {
  const text = await request.text();
  if (text.length > 4000) throw new Error("payload");
  return JSON.parse(text) as unknown;
}

export function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

export function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}
