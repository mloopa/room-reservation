import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminPanel } from "../../admin/admin-panel";

export const metadata: Metadata = {
  title: "Reservations for the administrator",
  robots: { index: false, follow: false },
};

export default function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ blad?: string; ok?: string }>;
}) {
  return (
    <Suspense fallback={<p className="px-4 py-6 text-base">Loading…</p>}>
      <AdminPanel searchParams={searchParams} locale="en" />
    </Suspense>
  );
}
