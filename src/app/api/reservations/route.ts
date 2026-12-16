import { createReservation } from "@/lib/booking";
import { asLocale } from "@/lib/i18n";
import { asRecord, asString, json, readJson, rejectCrossSite } from "@/lib/http";
import { messages } from "@/lib/messages";
import { currentViewer } from "@/lib/viewer";

export async function POST(request: Request) {
  const blocked = rejectCrossSite(request);
  if (blocked) return blocked;
  let record: Record<string, unknown> | null;
  try {
    record = asRecord(await readJson(request));
  } catch {
    return json({ ok: false, message: messages.badRequest }, 400);
  }
  if (!record) return json({ ok: false, message: messages.badRequest }, 400);
  try {
    const result = await createReservation(
      {
        roomId: asString(record.roomId),
        date: asString(record.date),
        start: asString(record.start),
        end: asString(record.end),
        displayName: asString(record.displayName),
        purpose: asString(record.purpose),
        phone: asString(record.phone),
        repeatUntil: asString(record.repeatUntil) || undefined,
        priority: record.priority === true,
        skipConflicts: record.skipConflicts === true,
      },
      await currentViewer(),
      { locale: asLocale(asString(record.locale)) },
    );
    return json(result, result.ok ? 200 : result.status);
  } catch {
    return json({ ok: false, message: messages.sendFailed }, 500);
  }
}
