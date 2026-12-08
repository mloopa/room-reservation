import { Suspense } from "react";
import { ReservationApp } from "@/components/reservation-app";

export default function Page() {
  return (
    <Suspense fallback={<p className="p-4 text-base">Wczytywanie…</p>}>
      <ReservationApp />
    </Suspense>
  );
}
