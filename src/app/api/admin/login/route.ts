import { NextResponse } from "next/server";
import {
  adminCookieName,
  adminPasswordConfigured,
  adminSessionSeconds,
  createSessionValue,
  loginBlocked,
  noteLoginFailure,
  passwordMatches,
} from "@/lib/admin-auth";
import { clientIp, rejectCrossSite } from "@/lib/http";

function redirectTo(path: string): NextResponse {
  return new NextResponse(null, { status: 303, headers: { Location: path, "Cache-Control": "no-store" } });
}

function secureCookie(request: Request): boolean {
  return new URL(request.url).protocol === "https:" || request.headers.get("x-forwarded-proto") === "https";
}

export async function POST(request: Request) {
  const blocked = rejectCrossSite(request);
  if (blocked) return blocked;
  if (!adminPasswordConfigured()) return redirectTo("/admin?blad=config");

  const ip = clientIp(request);
  if (loginBlocked(ip)) return redirectTo("/admin?blad=limit");

  let password = "";
  try {
    const form = await request.formData();
    password = String(form.get("password") ?? "");
  } catch {
    return redirectTo("/admin?blad=1");
  }

  if (!passwordMatches(password)) {
    noteLoginFailure(ip);
    return redirectTo("/admin?blad=1");
  }

  const value = createSessionValue();
  if (!value) return redirectTo("/admin?blad=config");
  const response = redirectTo("/admin");
  response.cookies.set(adminCookieName, value, {
    httpOnly: true,
    sameSite: "lax",
    secure: secureCookie(request),
    path: "/",
    maxAge: adminSessionSeconds,
  });
  return response;
}
