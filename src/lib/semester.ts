import { DateTime } from "luxon";
import { bookingConfig } from "@/lib/booking-config";

/**
 * Domyślny koniec rezerwacji stałej. Semestr zimowy trwa do końca stycznia,
 * letni do końca czerwca. Latem podpowiadamy koniec najbliższego semestru zimowego.
 */
export function semesterEndIso(fromIso: string): string {
  const day = DateTime.fromISO(fromIso, { zone: bookingConfig.timeZone });
  const { winterEnd, summerEnd } = bookingConfig.semester;
  const at = (year: number, monthDay: string) => DateTime.fromISO(`${year}-${monthDay}`, { zone: bookingConfig.timeZone });
  if (day.month >= 10) return at(day.year + 1, winterEnd).toISODate()!;
  const winter = at(day.year, winterEnd);
  if (day <= winter) return winter.toISODate()!;
  const summer = at(day.year, summerEnd);
  if (day <= summer) return summer.toISODate()!;
  return at(day.year + 1, winterEnd).toISODate()!;
}

/** Ten sam dzień tygodnia co tydzień, od `startIso` do `untilIso` włącznie. */
export function weeklyDates(startIso: string, untilIso: string): string[] {
  const zone = bookingConfig.timeZone;
  const start = DateTime.fromISO(startIso, { zone });
  const until = DateTime.fromISO(untilIso, { zone });
  if (!start.isValid || !until.isValid || until < start) return [startIso];
  const dates: string[] = [];
  for (let cursor = start; cursor <= until && dates.length < bookingConfig.maxSeriesWeeks; cursor = cursor.plus({ weeks: 1 })) {
    dates.push(cursor.toISODate()!);
  }
  return dates;
}
