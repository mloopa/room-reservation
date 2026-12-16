import { DateTime } from "luxon";
import { connection } from "next/server";
import { bookingConfig } from "@/lib/booking-config";
import { cleanupExpired, publicReservations, roomIsActive } from "@/lib/booking";
import { json } from "@/lib/http";
import { messages } from "@/lib/messages";
import { currentViewer } from "@/lib/viewer";

export async function GET(request: Request) {
  await connection();
  const url = new URL(request.url);
  const roomId = url.searchParams.get("roomId") ?? "";
  const from = url.searchParams.get("from") ?? "";
  const to = url.searchParams.get("to") ?? "";
  if (!/^[a-z0-9-]{1,64}$/.test(roomId)) {
    return json({ ok: false, message: messages.loadError }, 400);
  }
  const zone = bookingConfig.timeZone;
  const fromDay = DateTime.fromISO(from, { zone }).startOf("day");
  const toDay = DateTime.fromISO(to, { zone }).startOf("day");
  if (!fromDay.isValid || !toDay.isValid || fromDay.toISODate() !== from || toDay.toISODate() !== to || toDay <= fromDay) {
    return json({ ok: false, message: messages.loadError }, 400);
  }
  if (toDay.diff(fromDay, "days").days > bookingConfig.maxAvailabilityDays) {
    return json({ ok: false, message: messages.loadError }, 400);
  }
  try {
    if (!(await roomIsActive(roomId))) {
      return json({ ok: false, message: messages.loadError }, 404);
    }
    await cleanupExpired();
    const fromIso = fromDay.toUTC().toISO();
    const toIso = toDay.toUTC().toISO();
    if (!fromIso || !toIso) return json({ ok: false, message: messages.loadError }, 400);
    const reservations = await publicReservations(roomId, fromIso, toIso, await currentViewer());
    return json({ roomId, reservations });
  } catch {
    return json({ ok: false, message: messages.loadError }, 500);
  }
}
