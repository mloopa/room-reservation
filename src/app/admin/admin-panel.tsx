import Link from "next/link";
import { connection } from "next/server";
import { cookies } from "next/headers";
import { DocumentLang, LanguageLink } from "@/components/language-link";
import { adminCookieName, adminPasswordConfigured, sessionValid } from "@/lib/admin-auth";
import { listAdminReservations } from "@/lib/booking";
import { copy, type Locale } from "@/lib/i18n";

export async function AdminPanel({
  searchParams,
  locale = "pl",
}: {
  searchParams: Promise<{ blad?: string }>;
  locale?: Locale;
}) {
  await connection();
  const text = copy(locale);
  const params = await searchParams;
  const configured = adminPasswordConfigured();
  const jar = await cookies();
  const signedIn = sessionValid(jar.get(adminCookieName)?.value);

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-6">
      <DocumentLang locale={locale} />
      <header className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[var(--ink)]">{text.adminTitle}</h1>
          <p className="mt-1 text-sm text-[var(--quiet)]">{text.faculty}</p>
        </div>
        <LanguageLink locale={locale} />
      </header>
      {signedIn ? <ReservationList locale={locale} /> : <LoginPanel locale={locale} configured={configured} error={params.blad} />}
      <p className="text-sm">
        <Link className="underline" href={locale === "en" ? "/en" : "/"}>{text.back}</Link>
      </p>
    </main>
  );
}

function LoginPanel({ locale, configured, error }: { locale: Locale; configured: boolean; error?: string }) {
  const text = copy(locale);
  const message = !configured
    ? text.adminUnset
    : error === "limit"
      ? text.adminLimit
      : error === "1"
        ? text.adminBad
        : "";
  return (
    <form className="flex max-w-sm flex-col gap-3" method="post" action="/api/admin/login">
      <input type="hidden" name="locale" value={locale} />
      <input className="sr-only" name="username" autoComplete="username" value="administrator" readOnly tabIndex={-1} aria-hidden="true" />
      <label className="flex flex-col gap-1 text-sm" htmlFor="admin-password">
        {text.password}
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
        {text.login}
      </button>
    </form>
  );
}

async function ReservationList({ locale }: { locale: Locale }) {
  const text = copy(locale);
  let rows: Awaited<ReturnType<typeof listAdminReservations>> = [];
  let failed = false;
  try {
    rows = await listAdminReservations(locale);
  } catch {
    failed = true;
  }
  return (
    <section className="flex flex-col gap-3">
      <form method="post" action="/api/admin/logout">
        <input type="hidden" name="locale" value={locale} />
        <button className="h-11 rounded-md border border-[var(--line)] bg-white px-4 text-base" type="submit">
          {text.logout}
        </button>
      </form>
      {failed ? <p role="alert">{text.adminFail}</p> : null}
      {!failed && rows.length === 0 ? <p>{text.adminEmpty}</p> : null}
      <ul className="flex flex-col gap-3">
        {rows.map((row) => (
          <li key={`${row.roomName}-${row.dateLabel}-${row.timeLabel}-${row.phone}`} className="rounded-md border border-[var(--line)] p-3">
            <p className="font-semibold">{row.roomName}</p>
            <p>{row.dateLabel}</p>
            <p>{row.timeLabel}</p>
            {row.displayName ? <p>{row.displayName}</p> : null}
            {row.purpose ? <p>{row.purpose}</p> : null}
            <p>
              {text.phoneRow}: <a className="underline" href={`tel:${row.phone}`}>{row.phone}</a>
            </p>
            <p>{text.emailRow}: {row.email}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
