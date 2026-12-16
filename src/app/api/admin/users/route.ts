import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { addBookingUser, removeBookingUser, setUserPriority } from "@/lib/access";
import { adminCookieName, sessionValid } from "@/lib/admin-auth";
import { rejectCrossSite } from "@/lib/http";

function redirectTo(path: string): NextResponse {
  return new NextResponse(null, { status: 303, headers: { Location: path, "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const blocked = rejectCrossSite(request);
  if (blocked) return blocked;
  const jar = await cookies();
  let home = "/admin";
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return redirectTo(`${home}?blad=dane`);
  }
  if (String(form.get("locale") ?? "") === "en") home = "/en/admin";
  if (!sessionValid(jar.get(adminCookieName)?.value)) return redirectTo(home);

  const action = String(form.get("action") ?? "");
  const email = String(form.get("email") ?? "").slice(0, 254);
  if (action === "add") {
    const saved = await addBookingUser(email, form.get("priority") === "on");
    return redirectTo(saved ? `${home}?ok=lista#osoby` : `${home}?blad=email#osoby`);
  }
  if (action === "priority" || action === "unpriority") {
    await setUserPriority(email, action === "priority");
  } else if (action === "remove") {
    await removeBookingUser(email);
  } else {
    return redirectTo(`${home}?blad=dane`);
  }
  return redirectTo(`${home}?ok=lista#osoby`);
}
