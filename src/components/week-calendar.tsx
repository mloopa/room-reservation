import { bookingConfig } from "@/lib/booking-config";
import { messages } from "@/lib/messages";
import { dayBlocks } from "@/lib/schedule";
import { formatMinutes, weekDays, type WeekDay } from "@/lib/time";

type Reservation = { startsAt: string; endsAt: string };

const SLOT_PX = 40;

export function WeekCalendar({
  monday,
  today,
  reservations,
  onPick,
}: {
  monday: string;
  today: string;
  reservations: Reservation[];
  onPick: (date: string, start: string, end: string) => void;
}) {
  const days = weekDays(monday, today);
  const minutes = bookingConfig.dayEndMinutes - bookingConfig.dayStartMinutes;
  const height = (minutes / bookingConfig.slotMinutes) * SLOT_PX;
  const hours = hourMarks();

  return (
    <div className="hidden md:block">
      <div className="overflow-x-auto">
        <div className="min-w-[760px]" role="grid" aria-label="Tydzień">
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
                {day.isToday ? <div className="text-sm text-[var(--navy)]">dziś</div> : null}
              </div>
            ))}
          </div>
          <OutsideRow days={days} label={`przed ${formatMinutes(bookingConfig.dayStartMinutes)}`} />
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
                reservations={reservations}
                onPick={onPick}
              />
            ))}
          </div>
          <OutsideRow days={days} label={`po ${formatMinutes(bookingConfig.dayEndMinutes)}`} />
        </div>
      </div>
    </div>
  );
}

function OutsideRow({ days, label }: { days: WeekDay[]; label: string }) {
  return (
    <div className="grid grid-cols-[4.75rem_repeat(7,minmax(0,1fr))]">
      <div className="px-1 py-2 text-right text-sm text-[var(--quiet)]">{label}</div>
      {days.map((day) => (
        <div key={day.iso} className="outside-cell border-l border-[var(--line)] px-1 py-2 text-sm">
          {messages.outsideHours}
        </div>
      ))}
    </div>
  );
}

function DayColumn({
  day,
  height,
  reservations,
  onPick,
}: {
  day: WeekDay;
  height: number;
  reservations: Reservation[];
  onPick: (date: string, start: string, end: string) => void;
}) {
  const blocks = dayBlocks(day.iso, reservations);
  return (
    <div
      className={`relative border-l border-[var(--line)] ${day.isToday ? "bg-[var(--today)]" : "bg-white"}`}
      style={{ height }}
    >
      <div className="hour-lines pointer-events-none absolute inset-0" aria-hidden="true" />
      {blocks.map((block) => {
        const top = ((block.startMinutes - bookingConfig.dayStartMinutes) / bookingConfig.slotMinutes) * SLOT_PX;
        const blockHeight = ((block.endMinutes - block.startMinutes) / bookingConfig.slotMinutes) * SLOT_PX;
        const range = `${block.startLabel}–${block.endLabel}`;
        if (block.kind === "busy") {
          return (
            <div
              key={`${block.startLabel}-busy`}
              className="occupied-block absolute inset-x-1 z-[1] flex flex-col justify-center overflow-hidden px-1"
              style={{ top, height: Math.max(blockHeight - 2, 20) }}
            >
              <span className="text-sm font-medium">Zajęta</span>
              {blockHeight >= 56 ? <span className="text-sm">{range}</span> : null}
            </div>
          );
        }
        return (
          <button
            key={`${block.startLabel}-free`}
            type="button"
            className="free-slot absolute inset-x-0 z-[1] text-sm"
            style={{ top, height: blockHeight }}
            aria-label={`Wolna, ${day.long} ${day.num}, ${range}`}
            onClick={() => onPick(day.iso, block.startLabel, block.endLabel)}
          >
            Wolna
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
