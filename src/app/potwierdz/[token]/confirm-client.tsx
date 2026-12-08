"use client";

import { useState } from "react";
import { SiteHeader } from "@/components/site-header";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "cn";
import { messages } from "@/lib/messages";

type PendingView =
  | { state: "ready" | "used"; roomId: string; roomName: string; dateLabel: string; timeLabel: string }
  | { state: "expired" };

type Result =
  | { kind: "saved"; roomName: string; dateLabel: string; timeLabel: string; roomId?: string }
  | { kind: "conflict"; roomId?: string }
  | { kind: "expired" }
  | { kind: "used"; roomName?: string; dateLabel?: string; timeLabel?: string; roomId?: string }
  | { kind: "error"; message: string };

export function ConfirmClient({ token, summary }: { token: string; summary: PendingView }) {
  const [result, setResult] = useState<Result | null>(null);
  const [sending, setSending] = useState(false);

  async function confirm() {
    if (sending) return;
    setSending(true);
    try {
      const response = await fetch("/api/reservations/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      const body = (await response.json()) as {
        message?: string;
        code?: string;
        roomId?: string;
        roomName?: string;
        dateLabel?: string;
        timeLabel?: string;
      };
      if (response.ok && body.message === messages.saved) {
        setResult({
          kind: "saved",
          roomName: body.roomName ?? "",
          dateLabel: body.dateLabel ?? "",
          timeLabel: body.timeLabel ?? "",
          roomId: body.roomId,
        });
        return;
      }
      if (body.code === "conflict") {
        setResult({ kind: "conflict", roomId: body.roomId });
        return;
      }
      if (body.code === "expired") {
        setResult({ kind: "expired" });
        return;
      }
      if (body.code === "used") {
        setResult({
          kind: "used",
          roomName: body.roomName,
          dateLabel: body.dateLabel,
          timeLabel: body.timeLabel,
          roomId: body.roomId,
        });
        return;
      }
      setResult({ kind: "error", message: body.message || messages.confirmFailed });
    } catch {
      setResult({ kind: "error", message: messages.confirmFailed });
    } finally {
      setSending(false);
    }
  }

  const roomId = result && "roomId" in result ? result.roomId : summary.state === "expired" ? undefined : summary.roomId;
  const backHref = roomId ? `/?sala=${encodeURIComponent(roomId)}` : "/";

  return (
    <div className="min-h-full bg-white">
      <SiteHeader />
      <main className="mx-auto flex w-full max-w-lg flex-col gap-4 px-4 py-6">
        <h2 className="text-xl font-semibold">Potwierdzenie rezerwacji</h2>
        {result?.kind === "saved" ? (
          <>
            <p role="status" className="text-base font-medium">{messages.saved}</p>
            <Details roomName={result.roomName} dateLabel={result.dateLabel} timeLabel={result.timeLabel} />
          </>
        ) : null}
        {result?.kind === "conflict" ? <p role="alert" className="text-base">{messages.conflict}</p> : null}
        {result?.kind === "expired" ? <p role="alert" className="text-base">{messages.expired}</p> : null}
        {result?.kind === "used" ? (
          <>
            <p role="status" className="text-base">{messages.used}</p>
            {result.roomName && result.dateLabel && result.timeLabel ? (
              <Details roomName={result.roomName} dateLabel={result.dateLabel} timeLabel={result.timeLabel} />
            ) : null}
          </>
        ) : null}
        {result?.kind === "error" ? <p role="alert" className="text-base">{result.message}</p> : null}
        {!result && summary.state === "expired" ? <p role="status" className="text-base">{messages.expired}</p> : null}
        {!result && summary.state === "used" ? (
          <>
            <p role="status" className="text-base">{messages.used}</p>
            <Details roomName={summary.roomName} dateLabel={summary.dateLabel} timeLabel={summary.timeLabel} />
          </>
        ) : null}
        {!result && summary.state === "ready" ? (
          <>
            <Details roomName={summary.roomName} dateLabel={summary.dateLabel} timeLabel={summary.timeLabel} />
            <Button type="button" className="h-11 text-base" disabled={sending} onClick={() => void confirm()}>
              {sending ? "Zapisywanie…" : "Potwierdź rezerwację"}
            </Button>
          </>
        ) : null}
        {result?.kind === "error" && summary.state === "ready" ? (
          <Button type="button" className="h-11 text-base" disabled={sending} onClick={() => void confirm()}>
            {sending ? "Zapisywanie…" : "Potwierdź rezerwację"}
          </Button>
        ) : null}
        <a className={cn(buttonVariants({ variant: "outline" }), "h-11 text-base")} href={backHref}>
          Wróć do kalendarza
        </a>
      </main>
    </div>
  );
}

function Details({ roomName, dateLabel, timeLabel }: { roomName: string; dateLabel: string; timeLabel: string }) {
  return (
    <dl className="grid grid-cols-[7rem_1fr] gap-y-2 border border-[var(--line)] p-4 text-base">
      <dt className="text-sm text-[var(--quiet)]">Sala</dt>
      <dd>{roomName}</dd>
      <dt className="text-sm text-[var(--quiet)]">Data</dt>
      <dd className="capitalize">{dateLabel}</dd>
      <dt className="text-sm text-[var(--quiet)]">Godziny</dt>
      <dd>{timeLabel}</dd>
    </dl>
  );
}
