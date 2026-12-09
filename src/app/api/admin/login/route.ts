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
import { clientIp, rejectCrossSite, secureCookie } from "@/lib/http";

function redirectTo(path: string): NextResponse {
  return new NextResponse(null, { status: 303, headers: { Location: path, "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const blocked = rejectCrossSite(request);
  if (blocked) return blocked;
  let password = "";
  let home = "/admin";
  try {
    const form = await request.formData();
    password = String(form.get("password") ?? "");
    if (String(form.get("locale") ?? "") === "en") home = "/en/admin";
  } catch {
    return redirectTo("/admin?blad=1");
  }
  if (!adminPasswordConfigured()) return redirectTo(`${home}?blad=config`);

  const ip = clientIp(request);
  if (loginBlocked(ip)) return redirectTo(`${home}?blad=limit`);

  if (!passwordMatches(password)) {
    noteLoginFailure(ip);
    return redirectTo(`${home}?blad=1`);
  }

  const value = createSessionValue();
  if (!value) return redirectTo(`${home}?blad=config`);
  const response = redirectTo(home);
  response.cookies.set(adminCookieName, value, {
    httpOnly: true,
    sameSite: "lax",
    secure: secureCookie(request),
    path: "/",
    maxAge: adminSessionSeconds,
  });
  return response;
}
