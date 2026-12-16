import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { adminActor } from "@/lib/access";
import { adminCookieName, sessionValid } from "@/lib/admin-auth";
import { cancelReservation } from "@/lib/booking";
import { rejectCrossSite } from "@/lib/http";

function redirectTo(path: string): NextResponse {
  return new NextResponse(null, { status: 303, headers: { Location: path, "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const blocked = rejectCrossSite(request);
  if (blocked) return blocked;
  const jar = await cookies();
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return redirectTo("/admin?blad=dane");
  }
  const locale = String(form.get("locale") ?? "") === "en" ? "en" : "pl";
  const home = locale === "en" ? "/en/admin" : "/admin";
  if (!sessionValid(jar.get(adminCookieName)?.value)) return redirectTo(home);
  const id = String(form.get("id") ?? "");
  const result = await cancelReservation(id, "one", { email: adminActor, priority: true, admin: true }, { locale });
  return redirectTo(`${home}?${result.ok ? "ok=usunieto" : "blad=dane"}#rezerwacje`);
}
