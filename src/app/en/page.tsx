import { Suspense } from "react";
import type { Metadata } from "next";
import { ReservationApp } from "@/components/reservation-app";

export const metadata: Metadata = {
  title: "Room booking",
  description: "Room booking for the Faculty of Space Technologies, AGH",
};

export default function Page() {
  return (
    <Suspense fallback={<p className="p-4 text-base">Loading…</p>}>
      <ReservationApp locale="en" />
    </Suspense>
  );
}
