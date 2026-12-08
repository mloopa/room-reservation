import Link from "next/link";
import { connection } from "next/server";
import { cookies } from "next/headers";
import { adminCookieName, adminPasswordConfigured, sessionValid } from "@/lib/admin-auth";
import { listAdminReservations } from "@/lib/booking";

export async function AdminPanel({
  searchParams,
}: {
  searchParams: Promise<{ blad?: string }>;
}) {
  await connection();
  const params = await searchParams;
  const configured = adminPasswordConfigured();
  const jar = await cookies();
  const signedIn = sessionValid(jar.get(adminCookieName)?.value);

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-6">
      <header>
        <h1 className="text-xl font-semibold text-[var(--ink)]">Rezerwacje dla administratora</h1>
        <p className="mt-1 text-sm text-[var(--quiet)]">Wydział Technologii Kosmicznych AGH</p>
      </header>
      {signedIn ? <ReservationList /> : <LoginPanel configured={configured} error={params.blad} />}
      <p className="text-sm">
        <Link className="underline" href="/">Wróć do kalendarza</Link>
      </p>
    </main>
  );
}

function LoginPanel({ configured, error }: { configured: boolean; error?: string }) {
  const message = !configured
    ? "Hasło administratora nie jest ustawione."
    : error === "limit"
      ? "Zbyt wiele prób. Spróbuj ponownie później."
      : error === "1"
        ? "Nieprawidłowe hasło."
        : "";
  return (
    <form className="flex max-w-sm flex-col gap-3" method="post" action="/api/admin/login">
      <input className="sr-only" name="username" autoComplete="username" value="administrator" readOnly tabIndex={-1} aria-hidden="true" />
      <label className="flex flex-col gap-1 text-sm" htmlFor="admin-password">
        Hasło
        <input
          id="admin-password"
          className="field"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          disabled={!configured}
        />
      </label>
      {message ? <p className="text-sm text-[var(--danger)]" role="alert">{message}</p> : null}
      <button className="h-11 rounded-md bg-[var(--navy)] px-4 text-base text-white" type="submit" disabled={!configured}>
        Zaloguj
      </button>
    </form>
  );
}

async function ReservationList() {
  let rows: Awaited<ReturnType<typeof listAdminReservations>> = [];
  let failed = false;
  try {
    rows = await listAdminReservations();
  } catch {
    failed = true;
  }
  return (
    <section className="flex flex-col gap-3">
      <form method="post" action="/api/admin/logout">
        <button className="h-11 rounded-md border border-[var(--line)] bg-white px-4 text-base" type="submit">
          Wyloguj
        </button>
      </form>
      {failed ? <p role="alert">Nie udało się pobrać rezerwacji.</p> : null}
      {!failed && rows.length === 0 ? <p>Brak rezerwacji od dzisiaj.</p> : null}
      <ul className="flex flex-col gap-3">
        {rows.map((row) => (
          <li key={`${row.roomName}-${row.dateLabel}-${row.timeLabel}-${row.phone}`} className="rounded-md border border-[var(--line)] p-3">
            <p className="font-semibold">{row.roomName}</p>
            <p>{row.dateLabel}</p>
            <p>{row.timeLabel}</p>
            <p>
              Telefon: <a className="underline" href={`tel:${row.phone}`}>{row.phone}</a>
            </p>
            <p>E-mail: {row.email}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
