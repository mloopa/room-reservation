"use client";

import { cloneElement, isValidElement, useId, useState, type FormEvent, type ReactElement, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { copy, type Locale } from "@/lib/i18n";
import { displayNameFieldError, purposeFieldError } from "@/lib/label";
import { phoneFieldError } from "@/lib/phone";
import { endOptions, startOptions, validateSlot, warsawNow, warsawTodayIso } from "@/lib/time";

export type BookingSeed = {
  mode: "create" | "edit";
  id?: string;
  roomId: string;
  date: string;
  start: string;
  end: string;
  displayName?: string;
  purpose?: string;
};

export type BookingContext = {
  priority: boolean;
  semesterEnd: string;
  displayName: string;
  phone: string;
};

type Room = { id: string; name: string };
type FieldKey = "roomId" | "date" | "start" | "end" | "displayName" | "purpose" | "phone" | "repeatUntil";
type Answer = {
  ok?: boolean;
  field?: FieldKey;
  message?: string;
  conflicts?: string[];
  skipped?: string[];
  displaced?: number;
};

export function BookingDialog({
  locale = "pl",
  open,
  session,
  seed,
  rooms,
  context,
  onClose,
  onSaved,
}: {
  locale?: Locale;
  open: boolean;
  session: number;
  seed: BookingSeed | null;
  rooms: Room[];
  context: BookingContext;
  onClose: () => void;
  onSaved: () => void;
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DialogContent className="booking-dialog sm:max-w-md" closeLabel={copy(locale).close}>
        {open && seed ? (
          <BookingForm
            key={session}
            locale={locale}
            seed={seed}
            rooms={rooms}
            context={context}
            onClose={onClose}
            onSaved={onSaved}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function BookingForm({
  locale,
  seed,
  rooms,
  context,
  onClose,
  onSaved,
}: {
  locale: Locale;
  seed: BookingSeed;
  rooms: Room[];
  context: BookingContext;
  onClose: () => void;
  onSaved: () => void;
}) {
  const text = copy(locale);
  const formId = useId();
  const editing = seed.mode === "edit";
  const [roomId, setRoomId] = useState(seed.roomId);
  const [date, setDate] = useState(seed.date);
  const [start, setStart] = useState(seed.start);
  const [end, setEnd] = useState(seed.end);
  const [displayName, setDisplayName] = useState(seed.displayName ?? context.displayName);
  const [purpose, setPurpose] = useState(seed.purpose ?? "");
  const [phone, setPhone] = useState(context.phone);
  const [repeat, setRepeat] = useState(false);
  const [repeatUntil, setRepeatUntil] = useState(context.semesterEnd);
  const [priority, setPriority] = useState(false);
  const [skipConflicts, setSkipConflicts] = useState(false);
  const [conflicts, setConflicts] = useState<string[]>([]);
  const [errors, setErrors] = useState<Partial<Record<FieldKey, string>>>({});
  const [formError, setFormError] = useState("");
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState<{ message: string; skipped: string[]; displaced: number } | null>(null);
  const ends = endOptions().filter((value) => !start || value > start);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (sending) return;
    const next: Partial<Record<FieldKey, string>> = {};
    if (!roomId) next.roomId = text.room;
    if (!date) next.date = text.date;
    if (!start) next.start = text.time;
    if (!end) next.end = text.time;
    const nameError = displayNameFieldError(displayName, locale);
    if (nameError) next.displayName = nameError;
    const purposeError = purposeFieldError(purpose, locale);
    if (purposeError) next.purpose = purposeError;
    if (!editing) {
      const phoneError = phoneFieldError(phone, locale);
      if (phoneError) next.phone = phoneError;
      if (repeat && (!repeatUntil || repeatUntil < date)) next.repeatUntil = text.repeatUntil;
    }
    if (date && start && end && !next.start && !next.end) {
      const slot = validateSlot(date, start, end, warsawNow(), locale);
      if (!slot.ok && slot.field in fieldOrder) next[slot.field as FieldKey] = slot.message;
    }
    setErrors(next);
    setFormError("");
    const firstInvalid = (Object.keys(fieldOrder) as FieldKey[]).find((key) => next[key]);
    if (firstInvalid) {
      document.getElementById(fieldId(formId, firstInvalid))?.focus();
      return;
    }

    setSending(true);
    try {
      const response = editing
        ? await fetch(`/api/reservations/${seed.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ date, start, end, displayName, purpose, locale }),
          })
        : await fetch("/api/reservations", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              roomId,
              date,
              start,
              end,
              displayName,
              purpose,
              phone,
              locale,
              repeatUntil: repeat ? repeatUntil : "",
              priority,
              skipConflicts,
            }),
          });
      const body = (await response.json()) as Answer;
      if (!response.ok || !body.ok) {
        setConflicts(body.conflicts ?? []);
        if (body.field && body.message) {
          setErrors({ [body.field]: body.message });
          document.getElementById(fieldId(formId, body.field))?.focus();
        } else {
          setFormError(body.message || text.sendFailed);
        }
        return;
      }
      try {
        localStorage.setItem("booking-contact", JSON.stringify({ displayName, phone }));
      } catch {
        // Bez localStorage formularz po prostu nie podpowie danych następnym razem.
      }
      setDone({ message: body.message ?? text.saved, skipped: body.skipped ?? [], displaced: body.displaced ?? 0 });
      onSaved();
    } catch {
      setFormError(text.sendFailed);
    } finally {
      setSending(false);
    }
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle className="text-xl">{editing ? text.editTitle : text.dialogTitle}</DialogTitle>
        <DialogDescription className="text-sm text-[var(--quiet)]">{text.deadlineHint}</DialogDescription>
      </DialogHeader>
      {done ? (
        <div className="flex flex-col gap-4">
          <p role="status" className="text-base font-medium">{done.message}</p>
          {done.displaced > 0 ? <p className="text-sm">{text.displacedCount.replace("{n}", String(done.displaced))}</p> : null}
          {done.skipped.length ? <DateList title={text.skippedLabel} dates={done.skipped} /> : null}
          <Button type="button" className="h-11 text-base" onClick={onClose}>{text.close}</Button>
        </div>
      ) : (
        <form id={formId} className="flex flex-col gap-3" noValidate onSubmit={onSubmit}>
          {formError ? (
            <div role="alert" className="flex flex-col gap-2 text-sm text-[var(--danger)]">
              <p>{formError}</p>
              {conflicts.length ? <DateList dates={conflicts} /> : null}
            </div>
          ) : null}
          {!editing ? (
            <Field label={text.roomLabel} id={`${formId}-room`} error={errors.roomId}>
              <select
                id={`${formId}-room`}
                className="field"
                value={roomId}
                aria-invalid={Boolean(errors.roomId)}
                onChange={(event) => setRoomId(event.target.value)}
              >
                <option value="">{text.choose}</option>
                {rooms.map((room) => (
                  <option key={room.id} value={room.id}>{room.name}</option>
                ))}
              </select>
            </Field>
          ) : null}
          <Field label={text.dateLabel} id={`${formId}-date`} error={errors.date}>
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
            <Field label={text.from} id={`${formId}-start`} error={errors.start}>
              <select
                id={`${formId}-start`}
                className="field"
                value={start}
                autoFocus={!seed.start}
                aria-invalid={Boolean(errors.start)}
                onChange={(event) => {
                  const value = event.target.value;
                  setStart(value);
                  if (end && value && end <= value) setEnd("");
                }}
              >
                <option value="">{text.choose}</option>
                {startOptions().map((value) => (
                  <option key={value} value={value}>{value}</option>
                ))}
              </select>
            </Field>
            <Field label={text.to} id={`${formId}-end`} error={errors.end}>
              <select
                id={`${formId}-end`}
                className="field"
                value={end}
                aria-invalid={Boolean(errors.end)}
                onChange={(event) => setEnd(event.target.value)}
              >
                <option value="">{text.choose}</option>
                {ends.map((value) => (
                  <option key={value} value={value}>{value}</option>
                ))}
              </select>
            </Field>
          </div>
          <Field label={text.nameLabel} id={`${formId}-displayName`} error={errors.displayName} hint={text.nameHint}>
            <Input
              id={`${formId}-displayName`}
              className="field"
              autoComplete="name"
              maxLength={80}
              value={displayName}
              autoFocus={Boolean(seed.start) && !displayName}
              aria-invalid={Boolean(errors.displayName)}
              onChange={(event) => setDisplayName(event.target.value)}
            />
          </Field>
          <Field label={text.purposeLabel} id={`${formId}-purpose`} error={errors.purpose} hint={text.purposeHint}>
            <Input
              id={`${formId}-purpose`}
              className="field"
              maxLength={80}
              value={purpose}
              autoFocus={Boolean(seed.start) && Boolean(displayName)}
              aria-invalid={Boolean(errors.purpose)}
              onChange={(event) => setPurpose(event.target.value)}
            />
          </Field>
          {!editing ? (
            <>
              <Field label={text.phoneLabel} id={`${formId}-phone`} error={errors.phone} hint={text.phoneHint}>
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
              <Check id={`${formId}-repeat`} checked={repeat} onChange={setRepeat} label={text.repeatLabel} />
              {repeat ? (
                <Field label={text.repeatUntilLabel} id={`${formId}-repeatUntil`} error={errors.repeatUntil}>
                  <Input
                    id={`${formId}-repeatUntil`}
                    className="field"
                    type="date"
                    value={repeatUntil}
                    min={date || warsawTodayIso()}
                    aria-invalid={Boolean(errors.repeatUntil)}
                    onChange={(event) => setRepeatUntil(event.target.value)}
                  />
                </Field>
              ) : null}
              {context.priority ? (
                <Check
                  id={`${formId}-priority`}
                  checked={priority}
                  onChange={setPriority}
                  label={text.priorityLabel}
                  hint={text.priorityHint}
                />
              ) : null}
              {conflicts.length && !priority ? (
                <Check id={`${formId}-skip`} checked={skipConflicts} onChange={setSkipConflicts} label={text.skipConflicts} />
              ) : null}
            </>
          ) : null}
          <Button type="submit" className="mt-1 h-11 text-base" disabled={sending}>
            {sending ? text.saving : editing ? text.saveChanges : text.save}
          </Button>
        </form>
      )}
    </>
  );
}

const fieldOrder: Record<FieldKey, true> = {
  roomId: true,
  date: true,
  start: true,
  end: true,
  displayName: true,
  purpose: true,
  phone: true,
  repeatUntil: true,
};

function DateList({ title, dates }: { title?: string; dates: string[] }) {
  return (
    <div className="flex flex-col gap-1">
      {title ? <p className="text-sm">{title}</p> : null}
      <ul className="flex max-h-40 flex-col gap-1 overflow-y-auto text-sm">
        {dates.map((value) => (
          <li key={value} className="flex items-center gap-2">
            <span className="alert-mark" aria-hidden="true">!</span>
            <span className="first-letter:uppercase">{value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Check({
  id,
  checked,
  onChange,
  label,
  hint,
}: {
  id: string;
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
  hint?: string;
}) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="flex min-h-11 items-center gap-3 text-base">
        <input
          id={id}
          type="checkbox"
          className="size-5 shrink-0 accent-[var(--navy)]"
          checked={checked}
          onChange={(event) => onChange(event.target.checked)}
        />
        {label}
      </label>
      {hint ? <p className="pl-8 text-sm text-[var(--quiet)]">{hint}</p> : null}
    </div>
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
