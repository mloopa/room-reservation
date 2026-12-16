import { cookies } from "next/headers";
import { endSession, userCookieName } from "@/lib/access";
import { json, rejectCrossSite, secureCookie } from "@/lib/http";

export async function POST(request: Request) {
  const blocked = rejectCrossSite(request);
  if (blocked) return blocked;
  const jar = await cookies();
  await endSession(jar.get(userCookieName)?.value).catch(() => undefined);
  const response = json({ ok: true });
  response.cookies.set(userCookieName, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: secureCookie(request),
    path: "/",
    maxAge: 0,
  });
  return response;
}
