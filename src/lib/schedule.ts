import { DateTime } from "luxon";
import { bookingConfig } from "@/lib/booking-config";
import { formatMinutes } from "@/lib/time";

type BlockTime = {
  startLabel: string;
  endLabel: string;
  startMinutes: number;
  endMinutes: number;
};

export type Span = {
  startsAt: string;
  endsAt: string;
  displayName?: string;
  purpose?: string;
  conflict?: boolean;
  priority?: boolean;
};

export type BusyBlock<T extends Span = Span> = BlockTime & {
  kind: "busy";
  displayName: string;
  purpose: string;
  priority: boolean;
  conflict: boolean;
  items: T[];
};

export type CalendarBlock<T extends Span = Span> = (BlockTime & { kind: "free" }) | BusyBlock<T>;

type Busy<T> = { startMinutes: number; endMinutes: number; items: T[] };

/**
 * Bloki jednego dnia. Nakładające się rezerwacje (rezerwacja priorytetowa i ta, która jej ustąpiła)
 * tworzą jeden blok z konfliktem. Rezerwacje stykające się końcami zostają osobnymi blokami.
 */
export function dayBlocks<T extends Span>(iso: string, reservations: T[]): CalendarBlock<T>[] {
  const zone = bookingConfig.timeZone;
  const busy = reservations
    .map((reservation) => {
      const start = DateTime.fromISO(reservation.startsAt).setZone(zone);
      const end = DateTime.fromISO(reservation.endsAt).setZone(zone);
      if (!start.isValid || !end.isValid || start.toISODate() !== iso) return null;
      const startMinutes = Math.max(bookingConfig.dayStartMinutes, start.hour * 60 + start.minute);
      const endMinutes = Math.min(bookingConfig.dayEndMinutes, end.hour * 60 + end.minute);
      if (endMinutes <= startMinutes) return null;
      return { startMinutes, endMinutes, items: [reservation] };
    })
    .filter((item): item is Busy<T> => item !== null)
    .sort((a, b) => a.startMinutes - b.startMinutes);

  const merged: Busy<T>[] = [];
  for (const item of busy) {
    const last = merged[merged.length - 1];
    if (last && item.startMinutes < last.endMinutes) {
      last.endMinutes = Math.max(last.endMinutes, item.endMinutes);
      last.items.push(...item.items);
    } else {
      merged.push({ ...item, items: [...item.items] });
    }
  }

  const blocks: CalendarBlock<T>[] = [];
  let cursor = bookingConfig.dayStartMinutes;
  const pushFreeUntil = (limit: number) => {
    while (cursor < limit) {
      const next = Math.min(cursor + bookingConfig.slotMinutes, limit);
      blocks.push({ kind: "free", ...times(cursor, next) });
      cursor = next;
    }
  };

  for (const item of merged) {
    pushFreeUntil(item.startMinutes);
    if (item.endMinutes > cursor) {
      const holders = item.items.filter((entry) => !entry.conflict);
      const lead = holders[0] ?? item.items[0];
      blocks.push({
        kind: "busy",
        ...times(cursor, item.endMinutes),
        displayName: lead.displayName?.trim() ?? "",
        purpose: lead.purpose?.trim() ?? "",
        priority: item.items.some((entry) => entry.priority),
        conflict: item.items.some((entry) => entry.conflict),
        items: item.items,
      });
      cursor = item.endMinutes;
    }
  }
  pushFreeUntil(bookingConfig.dayEndMinutes);
  return blocks;
}

function times(startMinutes: number, endMinutes: number): BlockTime {
  return {
    startMinutes,
    endMinutes,
    startLabel: formatMinutes(startMinutes),
    endLabel: formatMinutes(endMinutes),
  };
}
