import { DateTime } from "luxon";
import { bookingConfig } from "@/lib/booking-config";
import { copy, type Locale } from "@/lib/i18n";

const ZONE = bookingConfig.timeZone;

const WEEKDAYS = {
  pl: {
    short: ["Pn", "Wt", "Śr", "Cz", "Pt", "So", "Nd"],
    long: ["poniedziałek", "wtorek", "środa", "czwartek", "piątek", "sobota", "niedziela"],
  },
  en: {
    short: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
    long: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"],
  },
} as const;

export type FieldName =
  | "roomId"
  | "date"
  | "start"
  | "end"
  | "displayName"
  | "purpose"
  | "email"
  | "phone"
  | "repeatUntil"
  | "form";

export type SlotError = { ok: false; field: FieldName; message: string };
export type SlotOk = { ok: true; start: DateTime; end: DateTime };
export type SlotResult = SlotOk | SlotError;

export function formatMinutes(total: number): string {
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

export function hoursMessage(locale: Locale = "pl"): string {
  return copy(locale).hours
    .replace("{start}", formatMinutes(bookingConfig.dayStartMinutes))
    .replace("{end}", formatMinutes(bookingConfig.dayEndMinutes));
}

export function warsawNow(): DateTime {
  return DateTime.now().setZone(ZONE);
}

export function warsawTodayIso(): string {
  return warsawNow().toISODate()!;
}

export function mondayIso(isoDate: string): string {
  const day = DateTime.fromISO(isoDate, { zone: ZONE });
  if (!day.isValid) return warsawTodayIso();
  return day.minus({ days: day.weekday - 1 }).toISODate()!;
}

export function addDaysIso(isoDate: string, days: number): string {
  const day = DateTime.fromISO(isoDate, { zone: ZONE });
  return day.plus({ days }).toISODate()!;
}

export function weekRangeLabel(monday: string, locale: Locale = "pl"): string {
  const start = DateTime.fromISO(monday, { zone: ZONE }).setLocale(locale);
  const end = start.plus({ days: 6 });
  if (start.month === end.month && start.year === end.year) {
    return `${start.toFormat("d")}–${end.toFormat("d MMMM yyyy")}`;
  }
  if (start.year === end.year) {
    return `${start.toFormat("d MMMM")} – ${end.toFormat("d MMMM yyyy")}`;
  }
  return `${start.toFormat("d MMMM yyyy")} – ${end.toFormat("d MMMM yyyy")}`;
}

export type WeekDay = {
  iso: string;
  short: string;
  long: string;
  num: string;
  isToday: boolean;
};

export function weekDays(monday: string, today: string, locale: Locale = "pl"): WeekDay[] {
  const names = WEEKDAYS[locale];
  const start = DateTime.fromISO(monday, { zone: ZONE });
  return Array.from({ length: 7 }, (_, index) => {
    const day = start.plus({ days: index });
    const iso = day.toISODate()!;
    return {
      iso,
      short: names.short[index] ?? "",
      long: names.long[index] ?? "",
      num: day.toFormat("d"),
      isToday: iso === today,
    };
  });
}

export function startOptions(): string[] {
  const options: string[] = [];
  for (
    let minute = bookingConfig.dayStartMinutes;
    minute < bookingConfig.dayEndMinutes;
    minute += bookingConfig.slotMinutes
  ) {
    options.push(formatMinutes(minute));
  }
  return options;
}

export function endOptions(): string[] {
  const options: string[] = [];
  for (
    let minute = bookingConfig.dayStartMinutes + bookingConfig.slotMinutes;
    minute <= bookingConfig.dayEndMinutes;
    minute += bookingConfig.slotMinutes
  ) {
    options.push(formatMinutes(minute));
  }
  return options;
}

function parseClock(value: string): number | null {
  const match = /^(\d{2}):(\d{2})$/.exec(value);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return hours * 60 + minutes;
}

export function validateSlot(
  date: string,
  startValue: string,
  endValue: string,
  now = warsawNow(),
  locale: Locale = "pl",
): SlotResult {
  const text = copy(locale);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return { ok: false, field: "date", message: text.date };
  }
  const day = DateTime.fromISO(date, { zone: ZONE });
  if (!day.isValid || day.toISODate() !== date) {
    return { ok: false, field: "date", message: text.date };
  }
  const startMinutes = parseClock(startValue);
  const endMinutes = parseClock(endValue);
  if (startMinutes === null) return { ok: false, field: "start", message: text.time };
  if (endMinutes === null) return { ok: false, field: "end", message: text.time };
  if (endMinutes <= startMinutes) {
    return { ok: false, field: "end", message: text.order };
  }
  const aligned =
    startMinutes % bookingConfig.slotMinutes === 0 &&
    endMinutes % bookingConfig.slotMinutes === 0;
  if (!aligned) return { ok: false, field: "start", message: text.step };
  const inside =
    startMinutes >= bookingConfig.dayStartMinutes &&
    startMinutes < bookingConfig.dayEndMinutes &&
    endMinutes > bookingConfig.dayStartMinutes &&
    endMinutes <= bookingConfig.dayEndMinutes;
  if (!inside) return { ok: false, field: "start", message: hoursMessage(locale) };

  const start = day.startOf("day").plus({ minutes: startMinutes });
  const end = day.startOf("day").plus({ minutes: endMinutes });
  if (!start.isValid || !end.isValid || start.toISODate() !== date || end.toISODate() !== date) {
    return { ok: false, field: "date", message: text.date };
  }
  if (start <= now.setZone(ZONE)) {
    return { ok: false, field: "start", message: text.past };
  }
  return { ok: true, start, end };
}

export function slotInstants(start: DateTime, end: DateTime): DateTime[] {
  const slots: DateTime[] = [];
  let cursor = start;
  while (cursor < end) {
    slots.push(cursor);
    cursor = cursor.plus({ minutes: bookingConfig.slotMinutes });
    if (slots.length > 48) {
      throw new Error("too many slots");
    }
  }
  if (cursor.toMillis() !== end.toMillis()) {
    throw new Error("range is not aligned");
  }
  return slots;
}

export function asDate(value: unknown): Date {
  if (value instanceof Date) return value;
  if (typeof value === "string" || typeof value === "number") {
    const date = new Date(value);
    if (!Number.isNaN(date.getTime())) return date;
  }
  throw new Error("bad timestamp");
}

export function warsawDateTime(value: Date): DateTime {
  return DateTime.fromJSDate(value).setZone(ZONE);
}

export function formatWhen(start: Date, end: Date, locale: Locale = "pl"): { dateLabel: string; timeLabel: string } {
  const from = warsawDateTime(start).setLocale(locale);
  const to = warsawDateTime(end);
  return {
    dateLabel: from.toFormat("cccc, d MMMM yyyy"),
    timeLabel: `${from.toFormat("HH:mm")}–${to.toFormat("HH:mm")}`,
  };
}

export function revalidateInterval(start: Date, end: Date, now = warsawNow(), locale: Locale = "pl"): SlotError | null {
  const text = copy(locale);
  const from = warsawDateTime(start);
  const to = warsawDateTime(end);
  if (!from.isValid || !to.isValid) return { ok: false, field: "date", message: text.date };
  if (to <= from) return { ok: false, field: "end", message: text.order };
  if (from.toISODate() !== to.toISODate()) return { ok: false, field: "start", message: hoursMessage(locale) };
  const result = validateSlot(from.toISODate()!, from.toFormat("HH:mm"), to.toFormat("HH:mm"), now, locale);
  return result.ok ? null : result;
}
