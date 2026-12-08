import { connection } from "next/server";
import { readPendingSummary, type PendingView } from "@/lib/booking";
import { ConfirmClient } from "./confirm-client";

export async function ConfirmPanel({ params }: { params: Promise<{ token: string }> }) {
  await connection();
  const { token } = await params;
  let summary: PendingView;
  try {
    summary = await readPendingSummary(token);
  } catch {
    summary = { state: "expired" };
  }
  return <ConfirmClient token={token} summary={summary} />;
}
