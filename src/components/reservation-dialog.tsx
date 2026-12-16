"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { PublicReservation } from "@/lib/booking";
import { copy, type Locale } from "@/lib/i18n";
import { formatWhen } from "@/lib/time";

export function ReservationDialog({
  locale = "pl",
  items,
  onClose,
  onEdit,
  onChanged,
}: {
  locale?: Locale;
  items: PublicReservation[] | null;
  onClose: () => void;
  onEdit: (item: PublicReservation) => void;
  onChanged: () => void;
}) {
  const text = copy(locale);
  return (
    <Dialog
      open={items !== null}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DialogContent className="sm:max-w-md" closeLabel={text.close}>
        <DialogHeader>
          <DialogTitle className="text-xl">{text.detailsTitle}</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          {(items ?? []).map((item) => (
            <ReservationCard key={item.id} locale={locale} item={item} onEdit={onEdit} onChanged={onChanged} />
          ))}
          <Button type="button" variant="outline" className="h-11 text-base" onClick={onClose}>
            {text.close}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ReservationCard({
  locale,
  item,
  onEdit,
  onChanged,
}: {
  locale: Locale;
  item: PublicReservation;
  onEdit: (item: PublicReservation) => void;
  onChanged: () => void;
}) {
  const text = copy(locale);
  const when = formatWhen(new Date(item.startsAt), new Date(item.endsAt), locale);
  const [asking, setAsking] = useState<"one" | "following" | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);

  async function cancel(scope: "one" | "following") {
    if (busy) return;
    setBusy(true);
    try {
      const response = await fetch(`/api/reservations/${item.id}?scope=${scope}&locale=${locale}`, { method: "DELETE" });
      const body = (await response.json()) as { ok?: boolean; message?: string };
      setResult({ ok: Boolean(response.ok && body.ok), message: body.message ?? text.sendFailed });
      if (response.ok && body.ok) onChanged();
    } catch {
      setResult({ ok: false, message: text.sendFailed });
    } finally {
      setBusy(false);
      setAsking(null);
    }
  }

  return (
    <section className="flex flex-col gap-3 rounded-md border border-[var(--line)] p-3">
      {item.conflict ? (
        <p className="flex items-start gap-2 text-sm font-medium">
          <span className="alert-mark mt-0.5" aria-hidden="true">!</span>
          <span>
            {text.conflictMark}. {text.conflictHint}
          </span>
        </p>
      ) : null}
      <dl className="grid grid-cols-[7rem_1fr] gap-y-1 text-base">
        <dt className="text-sm text-[var(--quiet)]">{text.dateLabel}</dt>
        <dd className="first-letter:uppercase">{when.dateLabel}</dd>
        <dt className="text-sm text-[var(--quiet)]">{text.timeLabel}</dt>
        <dd>{when.timeLabel}</dd>
        <dt className="text-sm text-[var(--quiet)]">{text.who}</dt>
        <dd>{item.displayName || text.busy}</dd>
        {item.purpose ? (
          <>
            <dt className="text-sm text-[var(--quiet)]">{text.why}</dt>
            <dd>{item.purpose}</dd>
          </>
        ) : null}
      </dl>
      {item.priority || item.seriesId ? (
        <ul className="flex flex-wrap gap-2 text-sm">
          {item.priority ? <li className="rounded border border-[var(--priority-line)] px-2 py-0.5">{text.priorityMark}</li> : null}
          {item.seriesId ? <li className="rounded border border-[var(--line)] px-2 py-0.5">{text.seriesMark}</li> : null}
        </ul>
      ) : null}
      {result ? (
        <p role={result.ok ? "status" : "alert"} className={`text-sm ${result.ok ? "" : "text-[var(--danger)]"}`}>
          {result.message}
        </p>
      ) : null}
      {item.lockedReason === "deadline" ? <p className="text-sm text-[var(--quiet)]">{text.lockedHint}</p> : null}
      {item.canEdit && !result?.ok ? (
        <div className="flex flex-col gap-2">
          {asking ? (
            <>
              <Button type="button" variant="destructive" className="h-11 text-base" disabled={busy} onClick={() => void cancel(asking)}>
                {busy ? text.saving : text.confirmCancel}
              </Button>
              <Button type="button" variant="outline" className="h-11 text-base" onClick={() => setAsking(null)}>
                {text.close}
              </Button>
            </>
          ) : (
            <>
              <Button type="button" className="h-11 text-base" onClick={() => onEdit(item)}>
                {text.edit}
              </Button>
              <Button type="button" variant="outline" className="h-11 text-base" onClick={() => setAsking("one")}>
                {text.cancelOne}
              </Button>
              {item.seriesId ? (
                <Button type="button" variant="outline" className="h-11 text-base" onClick={() => setAsking("following")}>
                  {text.cancelFollowing}
                </Button>
              ) : null}
            </>
          )}
        </div>
      ) : null}
    </section>
  );
}
