import { Suspense } from "react";
import type { Metadata } from "next";
import { ConfirmPanel } from "../../../potwierdz/[token]/confirm-panel";

export const metadata: Metadata = {
  title: "Confirm the booking",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function Page({ params }: { params: Promise<{ token: string }> }) {
  return (
    <Suspense fallback={<p className="p-4 text-base">Loading the booking…</p>}>
      <ConfirmPanel params={params} locale="en" />
    </Suspense>
  );
}
