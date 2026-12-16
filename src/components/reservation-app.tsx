"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { BookingDialog, type BookingContext, type BookingSeed } from "@/components/booking-dialog";
import { DayAgenda } from "@/components/day-agenda";
import { LoginDialog } from "@/components/login-dialog";
import { ReservationDialog } from "@/components/reservation-dialog";
import { SiteHeader } from "@/components/site-header";
import { Button } from "@/components/ui/button";
import { WeekCalendar } from "@/components/week-calendar";
import type { Viewer } from "@/lib/access";
import type { PublicReservation } from "@/lib/booking";
import { copy, type Locale } from "@/lib/i18n";
import { semesterEndIso } from "@/lib/semester";
import { addDaysIso, mondayIso, warsawTodayIso, weekDays, weekRangeLabel } from "@/lib/time";

type Room = { id: string; name: string };
type Reservation = PublicReservation;
type Me = { viewer: Viewer | null; contact?: { displayName: string; phone: string }; semesterEnd: string };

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
  const [opened, setOpened] = useState<Reservation[] | null>(null);
  const [loginOpen, setLoginOpen] = useState(false);
  const [me, setMe] = useState<Me | null>(null);
  const refreshOnly = useRef(false);
  const dialogOpen = useRef(false);
  const [formSession, setFormSession] = useState(0);
  const viewer = me?.viewer ?? null;

  useEffect(() => {
    dialogOpen.current = seed !== null || opened !== null || loginOpen;
  }, [seed, opened, loginOpen]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const response = await fetch("/api/me", { cache: "no-store" });
        if (!response.ok) throw new Error("me");
        const body = (await response.json()) as Me;
        if (!cancelled) setMe(body);
      } catch {
        if (!cancelled) setMe({ viewer: null, semesterEnd: semesterEndIso(warsawTodayIso()) });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const latest = new Map(reservations.map((item) => [item.id, item]));
  const openedItems = opened ? opened.map((item) => latest.get(item.id) ?? item) : null;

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
    if (!viewer) {
      setLoginOpen(true);
      return;
    }
    setFormSession((value) => value + 1);
    setSeed({
      mode: "create",
      roomId,
      date: selectedInWeek ? selectedDate : today,
      start: "",
      end: "",
    });
  }

  function pick(date: string, start: string, end: string) {
    if (!viewer) return;
    setFormSession((value) => value + 1);
    setSeed({ mode: "create", roomId, date, start, end });
  }

  function edit(item: Reservation) {
    const start = new Date(item.startsAt);
    const end = new Date(item.endsAt);
    const clock = (value: Date) =>
      value.toLocaleTimeString("pl-PL", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Europe/Warsaw" });
    const date = start.toLocaleDateString("sv-SE", { timeZone: "Europe/Warsaw" });
    setOpened(null);
    setFormSession((value) => value + 1);
    setSeed({
      mode: "edit",
      id: item.id,
      roomId: item.roomId,
      date,
      start: clock(start),
      end: clock(end),
      displayName: item.displayName,
      purpose: item.purpose,
    });
  }

  function reload() {
    refreshOnly.current = true;
    setReloadKey((value) => value + 1);
  }

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => undefined);
    setMe((current) => (current ? { ...current, viewer: null, contact: undefined } : current));
    reload();
  }

  const context: BookingContext = {
    priority: Boolean(viewer?.priority),
    semesterEnd: me?.semesterEnd ?? semesterEndIso(today),
    displayName: me?.contact?.displayName || storedContact().displayName,
    phone: me?.contact?.phone || storedContact().phone,
  };

  return (
    <div className="min-h-full">
      <SiteHeader
        locale={locale}
        action={
          viewer ? (
            <>
              <Button type="button" variant="outline" className="h-11 text-base" onClick={() => void logout()}>
                {text.logout}
              </Button>
              <Button type="button" className="h-11 text-base" onClick={openBlank} disabled={!roomId}>
                {text.book}
              </Button>
            </>
          ) : me ? (
            <Button type="button" className="h-11 text-base" onClick={() => setLoginOpen(true)}>
              {text.signIn}
            </Button>
          ) : null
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
        <p className="text-sm text-[var(--quiet)]">
          {viewer ? (
            <>
              {text.signedInAs} <span className="font-medium text-[var(--ink)]">{viewer.admin && viewer.email === "administrator" ? text.adminSession : viewer.email}</span>
              {viewer.priority ? ` · ${text.priorityMark}` : ""} · {text.deadlineHint}
            </>
          ) : (
            text.viewOnly
          )}
        </p>
        <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm" aria-label={text.legend}>
          <li className="flex items-center gap-2"><span className="swatch free-slot" aria-hidden="true" />{text.freeLegend}</li>
          <li className="flex items-center gap-2"><span className="swatch occupied-block" aria-hidden="true" />{text.busyLegend}</li>
          <li className="flex items-center gap-2"><span className="alert-mark" aria-hidden="true">!</span>{text.conflictLegend}</li>
          <li className="flex items-center gap-2"><span className="swatch occupied-block priority" aria-hidden="true" />{text.priorityLegend}</li>
          <li className="flex items-center gap-2"><span className="swatch outside-cell border border-[var(--line)]" aria-hidden="true" />{text.outsideLegend}</li>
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
                canBook={Boolean(viewer)}
                onPick={pick}
                onOpen={(block) => setOpened(block.items)}
              />
              <DayAgenda
                locale={locale}
                monday={weekMonday}
                today={today}
                selectedDate={selectedInWeek ? selectedDate : weekMonday}
                reservations={reservations}
                canBook={Boolean(viewer)}
                onSelectDate={setSelectedDate}
                onPick={(date, start, end) => {
                  setSelectedDate(date);
                  pick(date, start, end);
                }}
                onOpen={(block) => setOpened(block.items)}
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
        context={context}
        onClose={() => setSeed(null)}
        onSaved={reload}
      />
      <ReservationDialog
        locale={locale}
        items={openedItems}
        onClose={() => setOpened(null)}
        onEdit={edit}
        onChanged={reload}
      />
      <LoginDialog locale={locale} open={loginOpen} onClose={() => setLoginOpen(false)} />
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

function storedContact(): { displayName: string; phone: string } {
  if (typeof window === "undefined") return { displayName: "", phone: "" };
  try {
    const saved = JSON.parse(localStorage.getItem("booking-contact") ?? "{}") as { displayName?: unknown; phone?: unknown };
    return {
      displayName: typeof saved.displayName === "string" ? saved.displayName : "",
      phone: typeof saved.phone === "string" ? saved.phone : "",
    };
  } catch {
    return { displayName: "", phone: "" };
  }
}
