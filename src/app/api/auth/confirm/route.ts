import { NextResponse } from "next/server";
import { consumeLoginToken, userCookieName, userSessionSeconds } from "@/lib/access";
import { rejectCrossSite, secureCookie } from "@/lib/http";

function redirectTo(path: string): NextResponse {
  return new NextResponse(null, { status: 303, headers: { Location: path, "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const blocked = rejectCrossSite(request);
  if (blocked) return blocked;
  let token = "";
  let home = "/";
  try {
    const form = await request.formData();
    token = String(form.get("token") ?? "").slice(0, 200);
    if (String(form.get("locale") ?? "") === "en") home = "/en";
  } catch {
    return redirectTo(home);
  }
  const session = await consumeLoginToken(token);
  if (!session) {
    return redirectTo(`${home === "/" ? "" : home}/zaloguj/${encodeURIComponent(token)}?blad=1`);
  }
  const response = redirectTo(home);
  response.cookies.set(userCookieName, session, {
    httpOnly: true,
    sameSite: "lax",
    secure: secureCookie(request),
    path: "/",
    maxAge: userSessionSeconds,
  });
  return response;
}
