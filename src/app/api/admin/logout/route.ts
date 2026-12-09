import { NextResponse } from "next/server";
import { adminCookieName } from "@/lib/admin-auth";
import { rejectCrossSite, secureCookie } from "@/lib/http";

export async function POST(request: Request) {
  const blocked = rejectCrossSite(request);
  if (blocked) return blocked;
  const response = new NextResponse(null, {
    status: 303,
    headers: { Location: "/admin", "Cache-Control": "no-store" },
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
