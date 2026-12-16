import { bookingConfig } from "@/lib/booking-config";
import { copy, occupiedLabel, type Locale } from "@/lib/i18n";
import type { PublicReservation } from "@/lib/booking";
import { dayBlocks, type BusyBlock } from "@/lib/schedule";
import { formatMinutes, weekDays, type WeekDay } from "@/lib/time";

type Reservation = PublicReservation;

const SLOT_PX = 52;

export function WeekCalendar({
  locale = "pl",
  monday,
  today,
  reservations,
  canBook,
  onPick,
  onOpen,
}: {
  locale?: Locale;
  monday: string;
  today: string;
  reservations: Reservation[];
  canBook: boolean;
  onPick: (date: string, start: string, end: string) => void;
  onOpen: (block: BusyBlock<Reservation>) => void;
}) {
  const text = copy(locale);
  const days = weekDays(monday, today, locale);
  const minutes = bookingConfig.dayEndMinutes - bookingConfig.dayStartMinutes;
  const height = (minutes / bookingConfig.slotMinutes) * SLOT_PX;
  const hours = hourMarks();

  return (
    <div className="hidden md:block">
      <div className="overflow-x-auto">
        <div className="min-w-[760px]" role="grid" aria-label={text.week}>
          <div className="grid grid-cols-[4.75rem_repeat(7,minmax(0,1fr))] border-b border-[var(--line)]">
            <div />
            {days.map((day) => (
              <div
                key={day.iso}
                role="columnheader"
                aria-current={day.isToday ? "date" : undefined}
                className={`border-l border-[var(--line)] px-1 py-2 text-center ${day.isToday ? "bg-[var(--today)]" : ""}`}
              >
                <div className="text-sm text-[var(--quiet)]">{day.short}</div>
                <div className="text-base font-semibold">{day.num}</div>
                {day.isToday ? <div className="text-sm text-[var(--navy)]">{text.todayMark}</div> : null}
              </div>
            ))}
          </div>
          <OutsideRow days={days} label={`${text.before.toLowerCase()} ${formatMinutes(bookingConfig.dayStartMinutes)}`} outside={text.outsideHours} />
          <div className="grid grid-cols-[4.75rem_repeat(7,minmax(0,1fr))]">
            <div className="relative" style={{ height }}>
              {hours.map((hour) => (
                <div
                  key={hour}
                  className={`absolute right-2 text-sm text-[var(--quiet)] ${hour === formatMinutes(bookingConfig.dayStartMinutes) ? "top-0" : "-translate-y-1/2"}`}
                  style={{ top: ((hourToMinutes(hour) - bookingConfig.dayStartMinutes) / bookingConfig.slotMinutes) * SLOT_PX }}
                >
                  {hour}
                </div>
              ))}
            </div>
            {days.map((day) => (
              <DayColumn
                key={day.iso}
                day={day}
                height={height}
                locale={locale}
                reservations={reservations}
                canBook={canBook}
                onPick={onPick}
                onOpen={onOpen}
              />
            ))}
          </div>
          <OutsideRow days={days} label={`${text.after.toLowerCase()} ${formatMinutes(bookingConfig.dayEndMinutes)}`} outside={text.outsideHours} />
        </div>
      </div>
    </div>
  );
}

function OutsideRow({ days, label, outside }: { days: WeekDay[]; label: string; outside: string }) {
  return (
    <div className="grid grid-cols-[4.75rem_repeat(7,minmax(0,1fr))]">
      <div className="px-1 py-2 text-right text-sm text-[var(--quiet)]">{label}</div>
      {days.map((day) => (
        <div key={day.iso} className="outside-cell border-l border-[var(--line)] px-1 py-2 text-sm">
          {outside}
        </div>
      ))}
    </div>
  );
}

function DayColumn({
  locale,
  day,
  height,
  reservations,
  canBook,
  onPick,
  onOpen,
}: {
  locale: Locale;
  day: WeekDay;
  height: number;
  reservations: Reservation[];
  canBook: boolean;
  onPick: (date: string, start: string, end: string) => void;
  onOpen: (block: BusyBlock<Reservation>) => void;
}) {
  const text = copy(locale);
  const blocks = dayBlocks(day.iso, reservations);
  return (
    <div
      className={`relative border-l border-[var(--line)] ${day.isToday ? "bg-[var(--today)]" : "bg-[var(--surface)]"}`}
      style={{ height }}
    >
      <div className="hour-lines pointer-events-none absolute inset-0" aria-hidden="true" />
      {blocks.map((block) => {
        const top = ((block.startMinutes - bookingConfig.dayStartMinutes) / bookingConfig.slotMinutes) * SLOT_PX;
        const blockHeight = ((block.endMinutes - block.startMinutes) / bookingConfig.slotMinutes) * SLOT_PX;
        const range = `${block.startLabel}–${block.endLabel}`;
        if (block.kind === "busy") {
          const label = occupiedLabel(locale, block.displayName, block.purpose);
          const flags = [block.conflict ? text.conflictMark : "", block.priority ? text.priorityMark : ""].filter(Boolean).join(", ");
          return (
            <button
              key={`${block.startLabel}-busy`}
              type="button"
              aria-label={`${flags ? `${flags}. ` : ""}${label}, ${day.long} ${day.num}, ${range}`}
              title={`${block.conflict ? "! " : ""}${label} · ${range}`}
              className={`occupied-block absolute inset-x-1 z-[1] flex flex-col justify-center gap-0.5 overflow-hidden px-1 ${block.priority ? "priority" : ""}`}
              style={{ top, height: Math.max(blockHeight - 2, 20) }}
              onClick={() => onOpen(block)}
            >
              <span className="flex items-start gap-1 text-[11px] font-medium leading-[13px]">
                {block.conflict ? <span className="alert-mark" aria-hidden="true">!</span> : null}
                <span>{label}</span>
              </span>
              {blockHeight >= 140 ? <span className="text-[11px] leading-[13px]">{range}</span> : null}
            </button>
          );
        }
        if (!canBook) {
          return (
            <div
              key={`${block.startLabel}-free`}
              className="free-slot absolute inset-x-0 z-[1] flex items-center justify-center text-sm"
              style={{ top, height: blockHeight }}
            >
              <span className="sr-only">{`${text.free}, ${day.long} ${day.num}, ${range}`}</span>
              <span aria-hidden="true">{text.free}</span>
            </div>
          );
        }
        return (
          <button
            key={`${block.startLabel}-free`}
            type="button"
            className="free-slot absolute inset-x-0 z-[1] text-sm"
            style={{ top, height: blockHeight }}
            aria-label={`${text.free}, ${day.long} ${day.num}, ${range}`}
            onClick={() => onPick(day.iso, block.startLabel, block.endLabel)}
          >
            {text.free}
          </button>
        );
      })}
    </div>
  );
}

function hourMarks(): string[] {
  const marks: string[] = [];
  for (let minute = bookingConfig.dayStartMinutes; minute <= bookingConfig.dayEndMinutes; minute += 60) {
    marks.push(formatMinutes(minute));
  }
  return marks;
}

function hourToMinutes(value: string): number {
  const [hours, minutes] = value.split(":");
  return Number(hours) * 60 + Number(minutes);
}
