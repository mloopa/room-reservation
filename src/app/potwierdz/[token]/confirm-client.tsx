"use client";

import { useState } from "react";
import { SiteHeader } from "@/components/site-header";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "cn";
import { copy, type Locale } from "@/lib/i18n";

type PendingView =
  | {
      state: "ready" | "used";
      roomId: string;
      roomName: string;
      dateLabel: string;
      timeLabel: string;
      displayName: string;
      purpose: string;
    }
  | { state: "expired" };

type Result =
  | { kind: "saved"; roomName: string; dateLabel: string; timeLabel: string; displayName: string; purpose: string; roomId?: string }
  | { kind: "conflict"; roomId?: string }
  | { kind: "expired" }
  | { kind: "used"; roomName?: string; dateLabel?: string; timeLabel?: string; displayName?: string; purpose?: string; roomId?: string }
  | { kind: "error"; message: string };

export function ConfirmClient({
  token,
  summary,
  locale = "pl",
}: {
  token: string;
  summary: PendingView;
  locale?: Locale;
}) {
  const text = copy(locale);
  const [result, setResult] = useState<Result | null>(null);
  const [sending, setSending] = useState(false);

  async function confirm() {
    if (sending) return;
    setSending(true);
    try {
      const response = await fetch("/api/reservations/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, locale }),
      });
      const body = (await response.json()) as {
        ok?: boolean;
        message?: string;
        code?: string;
        roomId?: string;
        roomName?: string;
        dateLabel?: string;
        timeLabel?: string;
        displayName?: string;
        purpose?: string;
      };
      if (response.ok && body.ok) {
        setResult({
          kind: "saved",
          roomName: body.roomName ?? "",
          dateLabel: body.dateLabel ?? "",
          timeLabel: body.timeLabel ?? "",
          displayName: body.displayName ?? "",
          purpose: body.purpose ?? "",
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
          displayName: body.displayName,
          purpose: body.purpose,
          roomId: body.roomId,
        });
        return;
      }
      setResult({ kind: "error", message: body.message || text.confirmFailed });
    } catch {
      setResult({ kind: "error", message: text.confirmFailed });
    } finally {
      setSending(false);
    }
  }

  const roomId = result && "roomId" in result ? result.roomId : summary.state === "expired" ? undefined : summary.roomId;
  const home = locale === "en" ? "/en" : "/";
  const backHref = roomId ? `${home}?sala=${encodeURIComponent(roomId)}` : home;

  return (
    <div className="min-h-full bg-white">
      <SiteHeader locale={locale} />
      <main className="mx-auto flex w-full max-w-lg flex-col gap-4 px-4 py-6">
        <h2 className="text-xl font-semibold">{text.confirmTitle}</h2>
        {result?.kind === "saved" ? (
          <>
            <p role="status" className="text-base font-medium">{text.saved}</p>
            <Details text={text} roomName={result.roomName} dateLabel={result.dateLabel} timeLabel={result.timeLabel} displayName={result.displayName} purpose={result.purpose} />
          </>
        ) : null}
        {result?.kind === "conflict" ? <p role="alert" className="text-base">{text.conflict}</p> : null}
        {result?.kind === "expired" ? <p role="alert" className="text-base">{text.expired}</p> : null}
        {result?.kind === "used" ? (
          <>
            <p role="status" className="text-base">{text.used}</p>
            {result.roomName && result.dateLabel && result.timeLabel ? (
              <Details text={text} roomName={result.roomName} dateLabel={result.dateLabel} timeLabel={result.timeLabel} displayName={result.displayName ?? ""} purpose={result.purpose ?? ""} />
            ) : null}
          </>
        ) : null}
        {result?.kind === "error" ? <p role="alert" className="text-base">{result.message}</p> : null}
        {!result && summary.state === "expired" ? <p role="status" className="text-base">{text.expired}</p> : null}
        {!result && summary.state === "used" ? (
          <>
            <p role="status" className="text-base">{text.used}</p>
            <Details text={text} roomName={summary.roomName} dateLabel={summary.dateLabel} timeLabel={summary.timeLabel} displayName={summary.displayName} purpose={summary.purpose} />
          </>
        ) : null}
        {!result && summary.state === "ready" ? (
          <>
            <Details text={text} roomName={summary.roomName} dateLabel={summary.dateLabel} timeLabel={summary.timeLabel} displayName={summary.displayName} purpose={summary.purpose} />
            <Button type="button" className="h-11 text-base" disabled={sending} onClick={() => void confirm()}>
              {sending ? text.saving : text.confirmButton}
            </Button>
          </>
        ) : null}
        {result?.kind === "error" && summary.state === "ready" ? (
          <Button type="button" className="h-11 text-base" disabled={sending} onClick={() => void confirm()}>
            {sending ? text.saving : text.confirmButton}
          </Button>
        ) : null}
        <a className={cn(buttonVariants({ variant: "outline" }), "h-11 text-base")} href={backHref}>
          {text.back}
        </a>
      </main>
    </div>
  );
}

function Details({
  text,
  roomName,
  dateLabel,
  timeLabel,
  displayName = "",
  purpose = "",
}: {
  text: ReturnType<typeof copy>;
  roomName: string;
  dateLabel: string;
  timeLabel: string;
  displayName?: string;
  purpose?: string;
}) {
  return (
    <dl className="grid grid-cols-[7rem_1fr] gap-y-2 border border-[var(--line)] p-4 text-base">
      <dt className="text-sm text-[var(--quiet)]">{text.roomLabel}</dt>
      <dd>{roomName}</dd>
      <dt className="text-sm text-[var(--quiet)]">{text.dateLabel}</dt>
      <dd className="capitalize">{dateLabel}</dd>
      <dt className="text-sm text-[var(--quiet)]">{text.timeLabel}</dt>
      <dd>{timeLabel}</dd>
      {displayName ? (
        <>
          <dt className="text-sm text-[var(--quiet)]">{text.who}</dt>
          <dd>{displayName}</dd>
        </>
      ) : null}
      {purpose ? (
        <>
          <dt className="text-sm text-[var(--quiet)]">{text.why}</dt>
          <dd>{purpose}</dd>
        </>
      ) : null}
    </dl>
  );
}
