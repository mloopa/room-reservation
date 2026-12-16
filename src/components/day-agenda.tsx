import { bookingConfig } from "@/lib/booking-config";
import { copy, occupiedLabel, type Locale } from "@/lib/i18n";
import type { PublicReservation } from "@/lib/booking";
import { dayBlocks, type BusyBlock } from "@/lib/schedule";
import { formatMinutes, weekDays } from "@/lib/time";

type Reservation = PublicReservation;

export function DayAgenda({
  locale = "pl",
  monday,
  today,
  selectedDate,
  reservations,
  canBook,
  onSelectDate,
  onPick,
  onOpen,
}: {
  locale?: Locale;
  monday: string;
  today: string;
  selectedDate: string;
  reservations: Reservation[];
  canBook: boolean;
  onSelectDate: (iso: string) => void;
  onPick: (date: string, start: string, end: string) => void;
  onOpen: (block: BusyBlock<Reservation>) => void;
}) {
  const text = copy(locale);
  const days = weekDays(monday, today, locale);
  const selected = days.find((day) => day.iso === selectedDate) ?? days[0];
  const blocks = selected ? dayBlocks(selected.iso, reservations) : [];

  return (
    <div className="md:hidden">
      <div className="day-strip sticky top-0 z-20 -mx-4 mb-3 flex gap-2 overflow-x-auto bg-[var(--surface)] px-4 py-2" role="tablist" aria-label={text.weekdays}>
        {days.map((day) => {
          const selectedDay = day.iso === selected?.iso;
          return (
            <button
              key={day.iso}
              type="button"
              role="tab"
              aria-selected={selectedDay}
              className={`day-tab min-w-[4.5rem] ${selectedDay ? "day-tab-selected" : ""} ${day.isToday ? "day-tab-today" : ""}`}
              onClick={() => onSelectDate(day.iso)}
            >
              <span className="text-sm">{day.short}</span>
              <span className="text-base font-semibold">{day.num}</span>
              {day.isToday ? <span className="text-sm text-[var(--navy)]">{text.todayMark}</span> : null}
            </button>
          );
        })}
      </div>
      {selected ? (
        <div>
          <h2 className="mb-2 text-base font-semibold capitalize">{selected.long}</h2>
          <ul className="flex flex-col gap-2">
            <li className="outside-cell rounded-md px-3 py-3 text-sm">
              {text.before} {formatMinutes(bookingConfig.dayStartMinutes)} · {text.outsideHours}
            </li>
            {blocks.map((block) => {
              const range = `${block.startLabel}–${block.endLabel}`;
              if (block.kind === "busy") {
                const label = occupiedLabel(locale, block.displayName, block.purpose);
                return (
                  <li key={`${block.startLabel}-busy`}>
                    <button
                      type="button"
                      className={`occupied-block flex w-full flex-col gap-0.5 rounded-md px-3 py-3 ${block.priority ? "priority" : ""}`}
                      onClick={() => onOpen(block)}
                    >
                      <span className="flex w-full items-baseline justify-between gap-3">
                        <span className="flex items-start gap-2 text-base font-medium">
                          {block.conflict ? (
                            <span className="alert-mark mt-0.5" role="img" aria-label={text.conflictMark}>!</span>
                          ) : null}
                          <span>{label}</span>
                        </span>
                        <span className="shrink-0 text-sm">{range}</span>
                      </span>
                      {block.priority ? <span className="text-sm">{text.priorityMark}</span> : null}
                    </button>
                  </li>
                );
              }
              if (!canBook) {
                return (
                  <li key={`${block.startLabel}-free`} className="free-slot flex items-center justify-between rounded-md px-3 py-3">
                    <span className="text-base">{range}</span>
                    <span className="text-sm font-medium">{text.free}</span>
                  </li>
                );
              }
              return (
                <li key={`${block.startLabel}-free`}>
                  <button
                    type="button"
                    className="free-slot flex w-full items-center justify-between rounded-md px-3 py-3 text-left"
                    onClick={() => onPick(selected.iso, block.startLabel, block.endLabel)}
                  >
                    <span className="text-base">{range}</span>
                    <span className="text-sm font-medium">{text.free}</span>
                  </button>
                </li>
              );
            })}
            <li className="outside-cell rounded-md px-3 py-3 text-sm">
              {text.after} {formatMinutes(bookingConfig.dayEndMinutes)} · {text.outsideHours}
            </li>
          </ul>
        </div>
      ) : null}
    </div>
  );
}
