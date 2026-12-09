import { NextResponse } from "next/server";
import { adminCookieName } from "@/lib/admin-auth";
import { rejectCrossSite, secureCookie } from "@/lib/http";

export async function POST(request: Request) {
  const blocked = rejectCrossSite(request);
  if (blocked) return blocked;
  let home = "/admin";
  try {
    const form = await request.formData();
    if (String(form.get("locale") ?? "") === "en") home = "/en/admin";
  } catch {
    home = "/admin";
  }
  const response = new NextResponse(null, {
    status: 303,
    headers: { Location: home, "Cache-Control": "no-store" },
  });
  response.cookies.set(adminCookieName, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: secureCookie(request),
    path: "/",
    maxAge: 0,
  });
  return response;
}
