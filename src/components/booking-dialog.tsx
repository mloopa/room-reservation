"use client";

import { cloneElement, isValidElement, useId, useState, type FormEvent, type ReactElement, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { emailFieldError } from "@/lib/email";
import { messages } from "@/lib/messages";
import { phoneFieldError } from "@/lib/phone";
import { endOptions, startOptions, validateSlot, warsawTodayIso } from "@/lib/time";

export type BookingSeed = {
  roomId: string;
  date: string;
  start: string;
  end: string;
};

type Room = { id: string; name: string };
type FieldKey = "roomId" | "date" | "start" | "end" | "email" | "phone";

export function BookingDialog({
  open,
  session,
  seed,
  rooms,
  onClose,
}: {
  open: boolean;
  session: number;
  seed: BookingSeed | null;
  rooms: Room[];
  onClose: () => void;
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DialogContent className="booking-dialog sm:max-w-md">
        {open && seed ? (
          <BookingForm key={session} seed={seed} rooms={rooms} onClose={onClose} />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function BookingForm({
  seed,
  rooms,
  onClose,
}: {
  seed: BookingSeed;
  rooms: Room[];
  onClose: () => void;
}) {
  const formId = useId();
  const [roomId, setRoomId] = useState(seed.roomId);
  const [date, setDate] = useState(seed.date);
  const [start, setStart] = useState(seed.start);
  const [end, setEnd] = useState(seed.end);
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [errors, setErrors] = useState<Partial<Record<FieldKey, string>>>({});
  const [formError, setFormError] = useState("");
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(false);
  const ends = endOptions().filter((value) => !start || value > start);
  const focusEmail = Boolean(seed.start);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (sending) return;
    const next: Partial<Record<FieldKey, string>> = {};
    if (!roomId) next.roomId = messages.room;
    if (!date) next.date = messages.date;
    if (!start) next.start = messages.time;
    if (!end) next.end = messages.time;
    const emailError = emailFieldError(email);
    if (emailError) next.email = emailError;
    const phoneError = phoneFieldError(phone);
    if (phoneError) next.phone = phoneError;
    if (date && start && end && !next.start && !next.end) {
      const slot = validateSlot(date, start, end);
      if (!slot.ok && slot.field !== "email" && slot.field !== "phone" && slot.field !== "form") {
        next[slot.field] = slot.message;
      }
    }
    setErrors(next);
    setFormError("");
    const firstInvalid = (["roomId", "date", "start", "end", "email", "phone"] as const).find((key) => next[key]);
    if (firstInvalid) {
      document.getElementById(fieldId(formId, firstInvalid))?.focus();
      return;
    }

    setSending(true);
    try {
      const response = await fetch("/api/reservations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ roomId, date, start, end, email, phone }),
      });
      const body = (await response.json()) as { ok?: boolean; field?: FieldKey; message?: string };
      if (!response.ok || !body.ok) {
        if (body.field && body.message) {
          setErrors({ [body.field]: body.message });
          document.getElementById(fieldId(formId, body.field))?.focus();
        } else {
          setFormError(body.message || messages.sendFailed);
        }
        return;
      }
      setDone(true);
    } catch {
      setFormError(messages.sendFailed);
    } finally {
      setSending(false);
    }
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle className="text-xl">Rezerwacja sali</DialogTitle>
        <DialogDescription className="text-sm text-[var(--quiet)]">
          Link z poczty AGH jest ważny 15 minut. Samo otwarcie linku nie zapisuje rezerwacji.
        </DialogDescription>
      </DialogHeader>
      {done ? (
          <div className="flex flex-col gap-4">
            <p role="status" className="text-base">{messages.checkMail}</p>
            <Button type="button" className="h-11 text-base" onClick={onClose}>Zamknij</Button>
          </div>
        ) : (
          <form id={formId} className="flex flex-col gap-3" noValidate onSubmit={onSubmit}>
            {formError ? <p role="alert" className="text-sm text-[var(--danger)]">{formError}</p> : null}
            <Field label="Sala" id={`${formId}-room`} error={errors.roomId}>
              <select
                id={`${formId}-room`}
                className="field"
                value={roomId}
                aria-invalid={Boolean(errors.roomId)}
                onChange={(event) => setRoomId(event.target.value)}
              >
                <option value="">Wybierz</option>
                {rooms.map((room) => (
                  <option key={room.id} value={room.id}>{room.name}</option>
                ))}
              </select>
            </Field>
            <Field label="Data" id={`${formId}-date`} error={errors.date}>
              <Input
                id={`${formId}-date`}
                className="field"
                type="date"
                value={date}
                min={warsawTodayIso()}
                aria-invalid={Boolean(errors.date)}
                onChange={(event) => setDate(event.target.value)}
              />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Godzina od" id={`${formId}-start`} error={errors.start}>
                <select
                  id={`${formId}-start`}
                  className="field"
                  value={start}
                  autoFocus={!focusEmail}
                  aria-invalid={Boolean(errors.start)}
                  onChange={(event) => {
                    const value = event.target.value;
                    setStart(value);
                    if (end && value && end <= value) setEnd("");
                  }}
                >
                  <option value="">Wybierz</option>
                  {startOptions().map((value) => (
                    <option key={value} value={value}>{value}</option>
                  ))}
                </select>
              </Field>
              <Field label="Godzina do" id={`${formId}-end`} error={errors.end}>
                <select
                  id={`${formId}-end`}
                  className="field"
                  value={end}
                  aria-invalid={Boolean(errors.end)}
                  onChange={(event) => setEnd(event.target.value)}
                >
                  <option value="">Wybierz</option>
                  {ends.map((value) => (
                    <option key={value} value={value}>{value}</option>
                  ))}
                </select>
              </Field>
            </div>
            <Field label="E-mail AGH" id={`${formId}-email`} error={errors.email}>
              <Input
                id={`${formId}-email`}
                className="field"
                type="email"
                inputMode="email"
                autoComplete="email"
                autoCapitalize="none"
                spellCheck={false}
                autoFocus={focusEmail}
                value={email}
                aria-invalid={Boolean(errors.email)}
                onChange={(event) => setEmail(event.target.value)}
              />
            </Field>
            <Field
              label="Numer telefonu"
              id={`${formId}-phone`}
              error={errors.phone}
              hint="Numer zobaczy tylko administrator, gdy trzeba będzie zadzwonić. W kalendarzu go nie ma."
            >
              <Input
                id={`${formId}-phone`}
                className="field"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                value={phone}
                aria-invalid={Boolean(errors.phone)}
                onChange={(event) => setPhone(event.target.value)}
              />
            </Field>
            <Button type="submit" className="mt-1 h-11 text-base" disabled={sending}>
              {sending ? "Wysyłanie…" : "Wyślij link potwierdzający"}
            </Button>
          </form>
      )}
    </>
  );
}

function fieldId(formId: string, field: FieldKey): string {
  if (field === "roomId") return `${formId}-room`;
  return `${formId}-${field}`;
}

function Field({
  label,
  id,
  error,
  hint,
  children,
}: {
  label: string;
  id: string;
  error?: string;
  hint?: string;
  children: ReactNode;
}) {
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  const describedBy = [hint ? hintId : "", error ? errorId : ""].filter(Boolean).join(" ") || undefined;
  const control = isValidElement(children)
    ? cloneElement(children as ReactElement<{ "aria-describedby"?: string }>, {
        "aria-describedby": describedBy,
      })
    : children;
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={id} className="text-sm">{label}</Label>
      {control}
      {hint ? <p id={hintId} className="text-sm text-[var(--quiet)]">{hint}</p> : null}
      {error ? <p id={errorId} role="alert" className="text-sm text-[var(--danger)]">{error}</p> : null}
    </div>
  );
}
