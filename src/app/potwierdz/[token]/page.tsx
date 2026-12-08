import { Suspense } from "react";
import type { Metadata } from "next";
import { ConfirmPanel } from "./confirm-panel";

export const metadata: Metadata = {
  title: "Potwierdzenie rezerwacji",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function Page({ params }: PageProps<"/potwierdz/[token]">) {
  return (
    <Suspense fallback={<p className="p-4 text-base">Wczytywanie terminu…</p>}>
      <ConfirmPanel params={params} />
    </Suspense>
  );
}
