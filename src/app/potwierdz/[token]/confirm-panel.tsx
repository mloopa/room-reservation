import { connection } from "next/server";
import { readPendingSummary, type PendingView } from "@/lib/booking";
import type { Locale } from "@/lib/i18n";
import { ConfirmClient } from "./confirm-client";

export async function ConfirmPanel({
  params,
  locale = "pl",
}: {
  params: Promise<{ token: string }>;
  locale?: Locale;
}) {
  await connection();
  const { token } = await params;
  let summary: PendingView;
  try {
    summary = await readPendingSummary(token, locale);
  } catch {
    summary = { state: "expired" };
  }
  return <ConfirmClient token={token} summary={summary} locale={locale} />;
}
