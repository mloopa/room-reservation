"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { BookingDialog, type BookingSeed } from "@/components/booking-dialog";
import { DayAgenda } from "@/components/day-agenda";
import { SiteHeader } from "@/components/site-header";
import { Button } from "@/components/ui/button";
import { WeekCalendar } from "@/components/week-calendar";
import { copy, type Locale } from "@/lib/i18n";
import { addDaysIso, mondayIso, warsawTodayIso, weekDays, weekRangeLabel } from "@/lib/time";

type Room = { id: string; name: string };
type Reservation = { roomId: string; startsAt: string; endsAt: string; displayName: string; purpose: string };

export function ReservationApp({ locale = "pl" }: { locale?: Locale }) {
  const text = copy(locale);
  const search = useSearchParams();
  const requestedRoom = search.get("sala");
  const [rooms, setRooms] = useState<Room[]>([]);
  const [roomId, setRoomId] = useState("");
  const [roomsError, setRoomsError] = useState(false);
  const [weekMonday, setWeekMonday] = useState(() => mondayIso(warsawTodayIso()));
  const [selectedDate, setSelectedDate] = useState(() => warsawTodayIso());
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [refreshing, setRefreshing] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [seed, setSeed] = useState<BookingSeed | null>(null);
  const refreshOnly = useRef(false);
  const dialogOpen = useRef(false);
  const [formSession, setFormSession] = useState(0);

  useEffect(() => {
    dialogOpen.current = seed !== null;
  }, [seed]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const response = await fetch("/api/rooms", { cache: "no-store" });
        if (!response.ok) throw new Error("rooms");
        const body = (await response.json()) as { rooms?: Room[] };
        if (cancelled) return;
        const list = body.rooms ?? [];
        setRooms(list);
        setRoomsError(false);
        setRoomId((current) => {
          if (current && list.some((room) => room.id === current)) return current;
          if (requestedRoom && list.some((room) => room.id === requestedRoom)) return requestedRoom;
          return list[0]?.id ?? "";
        });
      } catch {
        if (!cancelled) setRoomsError(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [requestedRoom, reloadKey]);

  useEffect(() => {
    if (!roomId) return;
    const keepVisible = refreshOnly.current;
    refreshOnly.current = false;
    const controller = new AbortController();
    if (keepVisible) setRefreshing(true);
    else {
      setReservations([]);
      setStatus("loading");
    }
    (async () => {
      try {
        const from = weekMonday;
        const to = addDaysIso(weekMonday, 7);
        const response = await fetch(
          `/api/availability?roomId=${encodeURIComponent(roomId)}&from=${from}&to=${to}`,
          { cache: "no-store", signal: controller.signal },
        );
        if (!response.ok) throw new Error("availability");
        const body = (await response.json()) as { reservations?: Reservation[] };
        setReservations(body.reservations ?? []);
        setStatus("ready");
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
        setStatus("error");
      } finally {
        setRefreshing(false);
      }
    })();
    return () => controller.abort();
  }, [roomId, weekMonday, reloadKey]);

  useEffect(() => {
    function refresh() {
      if (dialogOpen.current) return;
      refreshOnly.current = true;
      setReloadKey((value) => value + 1);
    }
    function onVisibility() {
      if (document.visibilityState === "visible") refresh();
    }
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  const today = warsawTodayIso();
  const days = weekDays(weekMonday, today, locale);
  const selectedInWeek = days.some((day) => day.iso === selectedDate);

  function shiftWeek(delta: number) {
    const nextMonday = addDaysIso(weekMonday, delta * 7);
    setWeekMonday(nextMonday);
    setSelectedDate(addDaysIso(selectedInWeek ? selectedDate : nextMonday, selectedInWeek ? delta * 7 : 0));
  }

  function goToday() {
    const current = warsawTodayIso();
    setWeekMonday(mondayIso(current));
    setSelectedDate(current);
  }

  function openBlank() {
    setFormSession((value) => value + 1);
    setSeed({
      roomId,
      date: selectedInWeek ? selectedDate : today,
      start: "",
      end: "",
    });
  }

  return (
    <div className="min-h-full bg-white">
      <SiteHeader
        locale={locale}
        action={
          <Button type="button" className="h-11 w-full text-base sm:w-auto" onClick={openBlank} disabled={!roomId}>
            {text.book}
          </Button>
        }
      />
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-4">
        <form className="grid gap-3 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_auto] md:items-end" onSubmit={(event) => event.preventDefault()}>
          <label className="flex flex-col gap-1 text-sm">
            {text.roomLabel}
            <select className="field" value={roomId} onChange={(event) => setRoomId(event.target.value)}>
              {rooms.map((room) => (
                <option key={room.id} value={room.id}>{room.name}</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm">
            {text.weekContaining}
            <input
              className="field"
              type="date"
              value={selectedInWeek ? selectedDate : weekMonday}
              onChange={(event) => {
                const value = event.target.value;
                if (!value) return;
                setSelectedDate(value);
                setWeekMonday(mondayIso(value));
              }}
            />
          </label>
          <div className="flex gap-2 overflow-x-auto pb-1">
            <Button type="button" variant="outline" className="h-11 text-base" onClick={() => shiftWeek(-1)}>
              {text.previousWeek}
            </Button>
            <Button type="button" variant="outline" className="h-11 text-base" onClick={goToday}>
              {text.today}
            </Button>
            <Button type="button" variant="outline" className="h-11 text-base" onClick={() => shiftWeek(1)}>
              {text.nextWeek}
            </Button>
          </div>
        </form>
        <p className="text-base">{text.range}: {weekRangeLabel(weekMonday, locale)}</p>
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm" aria-label={text.legend}>
          <li>{text.freeLegend}</li>
          <li>{text.busyLegend}</li>
          <li>{text.outsideLegend}</li>
        </ul>
        <section aria-label={text.calendar} aria-busy={status === "loading" || refreshing}>
          {roomsError ? (
            <StatusMessage message={text.roomsError} retry={text.retry} onRetry={() => setReloadKey((value) => value + 1)} />
          ) : status === "error" ? (
            <StatusMessage message={text.loadError} retry={text.retry} onRetry={() => setReloadKey((value) => value + 1)} />
          ) : status === "loading" && reservations.length === 0 ? (
            <p role="status" className="py-8 text-base">{text.loading}</p>
          ) : (
            <div className="flex flex-col gap-3">
              {refreshing ? <p role="status" className="text-sm">{text.refreshing}</p> : null}
              {status === "ready" && reservations.length === 0 ? (
                <p className="text-base">{text.emptyWeek}</p>
              ) : null}
              <WeekCalendar
                locale={locale}
                monday={weekMonday}
                today={today}
                reservations={reservations}
                onPick={(date, start, end) => {
                  setFormSession((value) => value + 1);
                  setSeed({ roomId, date, start, end });
                }}
              />
              <DayAgenda
                locale={locale}
                monday={weekMonday}
                today={today}
                selectedDate={selectedInWeek ? selectedDate : weekMonday}
                reservations={reservations}
                onSelectDate={setSelectedDate}
                onPick={(date, start, end) => {
                  setSelectedDate(date);
                  setFormSession((value) => value + 1);
                  setSeed({ roomId, date, start, end });
                }}
              />
            </div>
          )}
        </section>
        <p className="pb-2 text-sm text-[var(--quiet)]">
          <Link className="underline" href={locale === "en" ? "/en/admin" : "/admin"}>{text.adminLink}</Link>
        </p>
      </div>
      <BookingDialog
        open={seed !== null}
        session={formSession}
        seed={seed}
        locale={locale}
        rooms={rooms}
        onClose={() => setSeed(null)}
      />
    </div>
  );
}

function StatusMessage({ message, retry, onRetry }: { message: string; retry: string; onRetry: () => void }) {
  return (
    <div className="flex flex-col items-start gap-3 py-8" role="alert">
      <p className="text-base">{message}</p>
      <Button type="button" variant="outline" className="h-11 text-base" onClick={onRetry}>{retry}</Button>
    </div>
  );
}
