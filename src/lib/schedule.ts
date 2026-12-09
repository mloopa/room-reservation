import { DateTime } from "luxon";
import { bookingConfig } from "@/lib/booking-config";
import { formatMinutes } from "@/lib/time";

type BlockTime = {
  startLabel: string;
  endLabel: string;
  startMinutes: number;
  endMinutes: number;
};

export type CalendarBlock =
  | (BlockTime & { kind: "free" })
  | (BlockTime & { kind: "busy"; displayName: string; purpose: string });

type Span = { startsAt: string; endsAt: string; displayName?: string; purpose?: string };

type BusySpan = { startMinutes: number; endMinutes: number; displayName: string; purpose: string };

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
      return {
        startMinutes,
        endMinutes,
        displayName: reservation.displayName?.trim() ?? "",
        purpose: reservation.purpose?.trim() ?? "",
      };
    })
    .filter((item): item is BusySpan => item !== null)
    .sort((a, b) => a.startMinutes - b.startMinutes);

  const merged: BusySpan[] = [];
  for (const item of busy) {
    const last = merged[merged.length - 1];
    if (last && item.startMinutes < last.endMinutes) {
      last.endMinutes = Math.max(last.endMinutes, item.endMinutes);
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
      blocks.push(block("busy", cursor, item.endMinutes, item.displayName, item.purpose));
      cursor = item.endMinutes;
    }
  }
  pushFreeUntil(bookingConfig.dayEndMinutes);
  return blocks;
}

function block(
  kind: "free" | "busy",
  startMinutes: number,
  endMinutes: number,
  displayName = "",
  purpose = "",
): CalendarBlock {
  const time = {
    startMinutes,
    endMinutes,
    startLabel: formatMinutes(startMinutes),
    endLabel: formatMinutes(endMinutes),
  };
  if (kind === "busy") return { kind, ...time, displayName, purpose };
  return { kind, ...time };
}
