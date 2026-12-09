import { confirmReservation } from "@/lib/booking";
import { asLocale, copy } from "@/lib/i18n";
import { asRecord, asString, json, readJson, rejectCrossSite } from "@/lib/http";
import { messages } from "@/lib/messages";

export async function POST(request: Request) {
  const blocked = rejectCrossSite(request);
  if (blocked) return blocked;
  const contentType = request.headers.get("content-type") ?? "";
  let token = "";
  let locale = asLocale(null);
  try {
    if (contentType.includes("application/json")) {
      const record = asRecord(await readJson(request));
      token = asString(record?.token);
      locale = asLocale(asString(record?.locale));
    } else {
      const form = await request.formData();
      token = String(form.get("token") ?? "");
      if (token.length > 200) token = "";
      locale = asLocale(String(form.get("locale") ?? ""));
    }
  } catch {
    return json({ ok: false, message: messages.badRequest }, 400);
  }

  const text = copy(locale);
  try {
    const result = await confirmReservation(token, { locale });
    if (result.status === "ok") {
      return json({
        ok: true,
        message: text.saved,
        roomId: result.roomId,
        roomName: result.roomName,
        dateLabel: result.dateLabel,
        timeLabel: result.timeLabel,
        displayName: result.displayName,
        purpose: result.purpose,
      });
    }
    if (result.status === "used") {
      return json(
        {
          ok: false,
          code: "used",
          message: text.used,
          roomId: result.roomId,
          roomName: result.roomName,
          dateLabel: result.dateLabel,
          timeLabel: result.timeLabel,
          displayName: result.displayName,
          purpose: result.purpose,
        },
        409,
      );
    }
    if (result.status === "conflict") {
      return json({ ok: false, code: "conflict", message: text.conflict, roomId: result.roomId }, 409);
    }
    if (result.status === "expired") {
      return json({ ok: false, code: "expired", message: text.expired }, 410);
    }
    return json({ ok: false, code: "invalid", message: result.message, roomId: result.roomId }, 400);
  } catch {
    return json({ ok: false, message: text.confirmFailed }, 500);
  }
}
