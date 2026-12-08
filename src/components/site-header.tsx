import type { ReactNode } from "react";

export function SiteHeader({ action }: { action?: ReactNode }) {
  return (
    <header className="border-b border-[var(--line)] bg-white">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold leading-tight text-[var(--ink)]">Rezerwacja sal</h1>
          <p className="mt-1 text-sm text-[var(--quiet)]">Wydział Technologii Kosmicznych AGH</p>
        </div>
        {action}
      </div>
    </header>
  );
}
