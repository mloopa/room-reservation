import { bookingConfig } from "@/lib/booking-config";
import { messages } from "@/lib/messages";
import { dayBlocks } from "@/lib/schedule";
import { formatMinutes, weekDays } from "@/lib/time";

type Reservation = { startsAt: string; endsAt: string };

export function DayAgenda({
  monday,
  today,
  selectedDate,
  reservations,
  onSelectDate,
  onPick,
}: {
  monday: string;
  today: string;
  selectedDate: string;
  reservations: Reservation[];
  onSelectDate: (iso: string) => void;
  onPick: (date: string, start: string, end: string) => void;
}) {
  const days = weekDays(monday, today);
  const selected = days.find((day) => day.iso === selectedDate) ?? days[0];
  const blocks = selected ? dayBlocks(selected.iso, reservations) : [];

  return (
    <div className="md:hidden">
      <div className="day-strip sticky top-0 z-20 -mx-4 mb-3 flex gap-2 overflow-x-auto bg-white px-4 py-2" role="tablist" aria-label="Dni tygodnia">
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
              {day.isToday ? <span className="text-sm text-[var(--navy)]">dziś</span> : null}
            </button>
          );
        })}
      </div>
      {selected ? (
        <div>
          <h2 className="mb-2 text-base font-semibold capitalize">{selected.long}</h2>
          <ul className="flex flex-col gap-2">
            <li className="outside-cell rounded-md px-3 py-3 text-sm">
              Przed {formatMinutes(bookingConfig.dayStartMinutes)} · {messages.outsideHours}
            </li>
            {blocks.map((block) => {
              const range = `${block.startLabel}–${block.endLabel}`;
              if (block.kind === "busy") {
                return (
                  <li key={`${block.startLabel}-busy`} className="occupied-block flex items-center justify-between rounded-md px-3 py-3">
                    <span className="text-base">{range}</span>
                    <span className="text-sm font-medium">Zajęta</span>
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
                    <span className="text-sm font-medium">Wolna</span>
                  </button>
                </li>
              );
            })}
            <li className="outside-cell rounded-md px-3 py-3 text-sm">
              Po {formatMinutes(bookingConfig.dayEndMinutes)} · {messages.outsideHours}
            </li>
          </ul>
        </div>
      ) : null}
    </div>
  );
}
