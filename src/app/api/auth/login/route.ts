import { asLocale } from "@/lib/i18n";
import { asRecord, asString, clientIp, json, readJson, rejectCrossSite } from "@/lib/http";
import { requestLogin } from "@/lib/login";
import { messages } from "@/lib/messages";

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
    const result = await requestLogin(asString(record.email), {
      ip: clientIp(request),
      locale: asLocale(asString(record.locale)),
    });
    return json(result.ok ? result : { ok: false, message: result.message }, result.ok ? 200 : result.status);
  } catch {
    return json({ ok: false, message: messages.sendFailed }, 500);
  }
}
