import { Suspense } from "react";
import type { Metadata } from "next";
import { LoginPanel } from "./login-panel";

export const metadata: Metadata = {
  title: "Logowanie do rezerwacji",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function Page({ params, searchParams }: PageProps<"/zaloguj/[token]">) {
  return (
    <Suspense fallback={<p className="p-4 text-base">Wczytywanie…</p>}>
      <LoginPanel params={params} searchParams={searchParams as Promise<{ blad?: string }>} />
    </Suspense>
  );
}
