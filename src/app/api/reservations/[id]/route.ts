import { cancelReservation, updateReservation } from "@/lib/booking";
import { asLocale } from "@/lib/i18n";
import { asRecord, asString, json, readJson, rejectCrossSite } from "@/lib/http";
import { messages } from "@/lib/messages";
import { currentViewer } from "@/lib/viewer";

export async function PATCH(request: Request, ctx: RouteContext<"/api/reservations/[id]">) {
  const blocked = rejectCrossSite(request);
  if (blocked) return blocked;
  const { id } = await ctx.params;
  let record: Record<string, unknown> | null;
  try {
    record = asRecord(await readJson(request));
  } catch {
    return json({ ok: false, message: messages.badRequest }, 400);
  }
  if (!record) return json({ ok: false, message: messages.badRequest }, 400);
  try {
    const result = await updateReservation(
      id,
      {
        date: asString(record.date),
        start: asString(record.start),
        end: asString(record.end),
        displayName: asString(record.displayName),
        purpose: asString(record.purpose),
      },
      await currentViewer(),
      { locale: asLocale(asString(record.locale)) },
    );
    return json(result, result.ok ? 200 : result.status);
  } catch {
    return json({ ok: false, message: messages.sendFailed }, 500);
  }
}

export async function DELETE(request: Request, ctx: RouteContext<"/api/reservations/[id]">) {
  const blocked = rejectCrossSite(request);
  if (blocked) return blocked;
  const { id } = await ctx.params;
  const url = new URL(request.url);
  const scope = url.searchParams.get("scope") === "following" ? "following" : "one";
  try {
    const result = await cancelReservation(id, scope, await currentViewer(), {
      locale: asLocale(url.searchParams.get("locale")),
    });
    return json(result, result.ok ? 200 : result.status);
  } catch {
    return json({ ok: false, message: messages.sendFailed }, 500);
  }
}
