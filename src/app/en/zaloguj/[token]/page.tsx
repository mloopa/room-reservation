import { Suspense } from "react";
import type { Metadata } from "next";
import { LoginPanel } from "../../../zaloguj/[token]/login-panel";

export const metadata: Metadata = {
  title: "Sign in to room booking",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function Page({ params, searchParams }: PageProps<"/en/zaloguj/[token]">) {
  return (
    <Suspense fallback={<p className="p-4 text-base">Loading…</p>}>
      <LoginPanel params={params} searchParams={searchParams as Promise<{ blad?: string }>} locale="en" />
    </Suspense>
  );
}
