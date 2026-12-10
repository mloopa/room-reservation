const MONTHS_GENITIVE = [
  "stycznia",
  "lutego",
  "marca",
  "kwietnia",
  "maja",
  "czerwca",
  "lipca",
  "sierpnia",
  "września",
  "października",
  "listopada",
  "grudnia",
];

const MONTHS_NOMINATIVE = [
  "styczeń",
  "luty",
  "marzec",
  "kwiecień",
  "maj",
  "czerwiec",
  "lipiec",
  "sierpień",
  "wrzesień",
  "październik",
  "listopad",
  "grudzień",
];

export const WEEKDAYS_SHORT = ["Pn", "Wt", "Śr", "Cz", "Pt", "So", "Nd"];

function pad(value) {
  return String(value).padStart(2, "0");
}

function lastSunday(year, monthIndex) {
  const last = new Date(Date.UTC(year, monthIndex + 1, 0));
  last.setUTCDate(last.getUTCDate() - last.getUTCDay());
  return last;
}

function dstBound(year, monthIndex) {
  const sunday = lastSunday(year, monthIndex);
  return Date.UTC(sunday.getUTCFullYear(), sunday.getUTCMonth(), sunday.getUTCDate(), 1, 0, 0);
}

export function warsawOffsetHours(utcMs) {
  const year = new Date(utcMs).getUTCFullYear();
  return utcMs >= dstBound(year, 2) && utcMs < dstBound(year, 9) ? 2 : 1;
}

export function utcToWarsawParts(utcMs) {
  const offset = warsawOffsetHours(utcMs);
  const local = new Date(utcMs + offset * 3_600_000);
  return {
    year: local.getUTCFullYear(),
    month: local.getUTCMonth() + 1,
    day: local.getUTCDate(),
    hour: local.getUTCHours(),
    minute: local.getUTCMinutes(),
  };
}

export function warsawLocalToUtc(year, month, day, hour, minute) {
  const guess = Date.UTC(year, month - 1, day, hour - 1, minute);
  const offset = warsawOffsetHours(guess);
  const utc = Date.UTC(year, month - 1, day, hour - offset, minute);
  const back = utcToWarsawParts(utc);
  if (
    back.year !== year ||
    back.month !== month ||
    back.day !== day ||
    back.hour !== hour ||
    back.minute !== minute
  ) {
    return null;
  }
  return new Date(utc);
}

export function addCalendarDays(year, month, day, amount) {
  const next = new Date(Date.UTC(year, month - 1, day + amount));
  return {
    year: next.getUTCFullYear(),
    month: next.getUTCMonth() + 1,
    day: next.getUTCDate(),
  };
}

export function shiftMonth(year, month, amount) {
  const next = new Date(Date.UTC(year, month - 1 + amount, 1));
  return { year: next.getUTCFullYear(), month: next.getUTCMonth() + 1 };
}

export function isoDate(parts) {
  return `${parts.year}-${pad(parts.month)}-${pad(parts.day)}`;
}

export function clock(parts) {
  return `${pad(parts.hour)}:${pad(parts.minute)}`;
}

export function longDate(parts) {
  return `${parts.day} ${MONTHS_GENITIVE[parts.month - 1]} ${parts.year}`;
}

export function monthLabel(year, month) {
  return `${MONTHS_NOMINATIVE[month - 1]} ${year}`;
}

export function formatWhen(startIso, endIso) {
  const start = utcToWarsawParts(Date.parse(startIso));
  const end = utcToWarsawParts(Date.parse(endIso));
  const sameDay = start.year === end.year && start.month === end.month && start.day === end.day;
  if (sameDay) {
    return {
      sameDay,
      date: longDate(start),
      time: `${clock(start)}–${clock(end)}`,
      full: `${longDate(start)}, ${clock(start)}–${clock(end)}`,
    };
  }
  return {
    sameDay,
    date: `${longDate(start)}, ${clock(start)}`,
    time: `${longDate(end)}, ${clock(end)}`,
    full: `${longDate(start)}, ${clock(start)} – ${longDate(end)}, ${clock(end)}`,
  };
}

export function warsawToday(now = Date.now()) {
  return utcToWarsawParts(now);
}

export function parseDay(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || "");
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

export function dayBounds(value) {
  const day = parseDay(value);
  if (!day) return null;
  const start = warsawLocalToUtc(day.year, day.month, day.day, 0, 0);
  const next = addCalendarDays(day.year, day.month, day.day, 1);
  const end = warsawLocalToUtc(next.year, next.month, next.day, 0, 0);
  if (!start || !end) return null;
  return { start: start.toISOString(), end: end.toISOString() };
}

export function monthBounds(year, month) {
  const start = warsawLocalToUtc(year, month, 1, 0, 0);
  const next = shiftMonth(year, month, 1);
  const end = warsawLocalToUtc(next.year, next.month, 1, 0, 0);
  if (!start || !end) return null;
  return { start: start.toISOString(), end: end.toISOString() };
}

export function monthGrid(year, month) {
  const first = new Date(Date.UTC(year, month - 1, 1));
  const offset = (first.getUTCDay() + 6) % 7;
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const cells = [];
  for (let index = 0; index < offset; index += 1) cells.push(null);
  for (let day = 1; day <= days; day += 1) cells.push(day);
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks = [];
  for (let index = 0; index < cells.length; index += 7) weeks.push(cells.slice(index, index + 7));
  return weeks;
}

export function toUtcStamp(iso) {
  return new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
}

export function eventCoversDay(event, year, month, day) {
  const bounds = dayBounds(isoDate({ year, month, day }));
  if (!bounds) return false;
  return Date.parse(event.starts_at) < Date.parse(bounds.end) && Date.parse(event.ends_at) > Date.parse(bounds.start);
}
