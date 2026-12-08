import { NextResponse } from "next/server";
import { adminCookieName } from "@/lib/admin-auth";
import { rejectCrossSite } from "@/lib/http";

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
    secure: new URL(request.url).protocol === "https:" || request.headers.get("x-forwarded-proto") === "https",
    path: "/",
    maxAge: 0,
  });
  return response;
}
