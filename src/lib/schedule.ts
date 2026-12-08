import { DateTime } from "luxon";
import { bookingConfig } from "@/lib/booking-config";
import { formatMinutes } from "@/lib/time";

export type CalendarBlock = {
  kind: "free" | "busy";
  startLabel: string;
  endLabel: string;
  startMinutes: number;
  endMinutes: number;
};

type Span = { startsAt: string; endsAt: string };

export function dayBlocks(iso: string, reservations: Span[]): CalendarBlock[] {
  const zone = bookingConfig.timeZone;
  const busy = reservations
    .map((reservation) => {
      const start = DateTime.fromISO(reservation.startsAt).setZone(zone);
      const end = DateTime.fromISO(reservation.endsAt).setZone(zone);
      if (!start.isValid || !end.isValid || start.toISODate() !== iso) return null;
      const startMinutes = Math.max(
        bookingConfig.dayStartMinutes,
        start.hour * 60 + start.minute,
      );
      const endMinutes = Math.min(bookingConfig.dayEndMinutes, end.hour * 60 + end.minute);
      if (endMinutes <= startMinutes) return null;
      return { startMinutes, endMinutes };
    })
    .filter((item): item is { startMinutes: number; endMinutes: number } => item !== null)
    .sort((a, b) => a.startMinutes - b.startMinutes);

  const merged: { startMinutes: number; endMinutes: number }[] = [];
  for (const item of busy) {
    const last = merged[merged.length - 1];
    if (last && item.startMinutes < last.endMinutes) {
      last.endMinutes = Math.max(last.endMinutes, item.endMinutes);
    } else if (last && item.startMinutes === last.endMinutes) {
      merged.push(item);
    } else {
      merged.push({ ...item });
    }
  }

  const blocks: CalendarBlock[] = [];
  let cursor = bookingConfig.dayStartMinutes;
  const pushFreeUntil = (limit: number) => {
    while (cursor < limit) {
      const next = Math.min(cursor + bookingConfig.slotMinutes, limit);
      blocks.push(block("free", cursor, next));
      cursor = next;
    }
  };

  for (const item of merged) {
    pushFreeUntil(item.startMinutes);
    if (item.endMinutes > cursor) {
      blocks.push(block("busy", cursor, item.endMinutes));
      cursor = item.endMinutes;
    }
  }
  pushFreeUntil(bookingConfig.dayEndMinutes);
  return blocks;
}

function block(kind: "free" | "busy", startMinutes: number, endMinutes: number): CalendarBlock {
  return {
    kind,
    startMinutes,
    endMinutes,
    startLabel: formatMinutes(startMinutes),
    endLabel: formatMinutes(endMinutes),
  };
}
