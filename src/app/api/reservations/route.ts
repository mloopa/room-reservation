import { requestReservation } from "@/lib/booking";
import { asLocale } from "@/lib/i18n";
import { asRecord, asString, clientIp, json, readJson, rejectCrossSite } from "@/lib/http";
import { messages } from "@/lib/messages";

export async function POST(request: Request) {
  const blocked = rejectCrossSite(request);
  if (blocked) return blocked;
  let body: unknown;
  try {
    body = await readJson(request);
  } catch {
    return json({ ok: false, message: messages.badRequest }, 400);
  }
  const record = asRecord(body);
  if (!record) return json({ ok: false, message: messages.badRequest }, 400);
  try {
    const result = await requestReservation(
      {
        roomId: asString(record.roomId),
        date: asString(record.date),
        start: asString(record.start),
        end: asString(record.end),
        displayName: asString(record.displayName),
        purpose: asString(record.purpose),
        email: asString(record.email),
        phone: asString(record.phone),
      },
      { ip: clientIp(request), locale: asLocale(asString(record.locale)) },
    );
    if (!result.ok) {
      return json({ ok: false, field: result.field, message: result.message }, result.status);
    }
    return json({ ok: true, message: result.message });
  } catch {
    return json({ ok: false, message: messages.sendFailed }, 500);
  }
}
