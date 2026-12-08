import { confirmReservation } from "@/lib/booking";
import { asRecord, asString, json, readJson, rejectCrossSite } from "@/lib/http";
import { messages } from "@/lib/messages";

export async function POST(request: Request) {
  const blocked = rejectCrossSite(request);
  if (blocked) return blocked;
  const contentType = request.headers.get("content-type") ?? "";
  let token = "";
  try {
    if (contentType.includes("application/json")) {
      const record = asRecord(await readJson(request));
      token = asString(record?.token);
    } else {
      const form = await request.formData();
      token = String(form.get("token") ?? "");
      if (token.length > 200) token = "";
    }
  } catch {
    return json({ ok: false, message: messages.badRequest }, 400);
  }

  try {
    const result = await confirmReservation(token);
    if (result.status === "ok") {
      return json({
        ok: true,
        message: messages.saved,
        roomId: result.roomId,
        roomName: result.roomName,
        dateLabel: result.dateLabel,
        timeLabel: result.timeLabel,
      });
    }
    if (result.status === "used") {
      return json(
        {
          ok: false,
          code: "used",
          message: messages.used,
          roomId: result.roomId,
          roomName: result.roomName,
          dateLabel: result.dateLabel,
          timeLabel: result.timeLabel,
        },
        409,
      );
    }
    if (result.status === "conflict") {
      return json({ ok: false, code: "conflict", message: messages.conflict, roomId: result.roomId }, 409);
    }
    if (result.status === "expired") {
      return json({ ok: false, code: "expired", message: messages.expired }, 410);
    }
    return json({ ok: false, code: "invalid", message: result.message, roomId: result.roomId }, 400);
  } catch {
    return json({ ok: false, message: messages.confirmFailed }, 500);
  }
}
