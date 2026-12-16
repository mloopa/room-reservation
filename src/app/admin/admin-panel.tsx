import Link from "next/link";
import { connection } from "next/server";
import { cookies } from "next/headers";
import { DocumentLang, LanguageLink } from "@/components/language-link";
import { ThemeToggle } from "@/components/theme-toggle";
import { adminCookieName, adminPasswordConfigured, sessionValid } from "@/lib/admin-auth";
import { listBookingUsers } from "@/lib/access";
import { listAdminReservations, recentLog } from "@/lib/booking";
import { copy, type Locale } from "@/lib/i18n";

export async function AdminPanel({
  searchParams,
  locale = "pl",
}: {
  searchParams: Promise<{ blad?: string; ok?: string }>;
  locale?: Locale;
}) {
  await connection();
  const text = copy(locale);
  const params = await searchParams;
  const configured = adminPasswordConfigured();
  const jar = await cookies();
  const signedIn = sessionValid(jar.get(adminCookieName)?.value);

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-col gap-4 px-4 py-6">
      <DocumentLang locale={locale} />
      <header className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[var(--ink)]">{text.adminTitle}</h1>
          <p className="mt-1 text-sm text-[var(--quiet)]">{text.faculty}</p>
        </div>
        <div className="flex items-center gap-2">
          <LanguageLink locale={locale} />
          <ThemeToggle locale={locale} />
        </div>
      </header>
      {signedIn ? (
        <Dashboard locale={locale} ok={params.ok} error={params.blad} />
      ) : (
        <LoginPanel locale={locale} configured={configured} error={params.blad} />
      )}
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
      <button className="h-11 rounded-md bg-[var(--primary)] px-4 text-base text-[var(--primary-foreground)]" type="submit" disabled={!configured}>
        {text.login}
      </button>
    </form>
  );
}

async function Dashboard({ locale, ok, error }: { locale: Locale; ok?: string; error?: string }) {
  const text = copy(locale);
  const home = locale === "en" ? "/en" : "/";
  let failed = false;
  let users: Awaited<ReturnType<typeof listBookingUsers>> = [];
  let rows: Awaited<ReturnType<typeof listAdminReservations>> = [];
  let history: Awaited<ReturnType<typeof recentLog>> = [];
  try {
    [users, rows, history] = await Promise.all([listBookingUsers(), listAdminReservations(locale), recentLog(100)]);
  } catch {
    failed = true;
  }
  const notice = ok === "lista" ? text.userAdded : ok === "usunieto" ? text.cancelled : "";
  const problem = error === "email" ? text.emailDomain : error ? text.badRequest : "";

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap gap-2">
        <Link className="inline-flex h-11 items-center rounded-md bg-[var(--primary)] px-4 text-base text-[var(--primary-foreground)]" href={home}>
          {text.openCalendar}
        </Link>
        <form method="post" action="/api/admin/logout">
          <input type="hidden" name="locale" value={locale} />
          <button className="h-11 rounded-md border border-[var(--line)] bg-[var(--surface)] px-4 text-base" type="submit">
            {text.logout}
          </button>
        </form>
      </div>
      {notice ? <p role="status" className="rounded-md border border-[var(--free-line)] bg-[var(--free-bg)] px-3 py-2 text-[var(--free-ink)]">{notice}</p> : null}
      {problem ? <p role="alert" className="text-[var(--danger)]">{problem}</p> : null}
      {failed ? <p role="alert">{text.adminFail}</p> : null}

      <section id="osoby" className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">{text.usersTitle}</h2>
        <p className="text-sm text-[var(--quiet)]">{text.usersHint}</p>
        <ul className="flex flex-col divide-y divide-[var(--line)] rounded-md border border-[var(--line)] bg-[var(--surface)]">
          {users.map((user) => (
            <li key={user.email} className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between">
              <span className="break-all">
                {user.email}
                {user.priority ? <span className="ml-2 rounded border border-[var(--priority-line)] px-2 py-0.5 text-sm">{text.priorityColumn}</span> : null}
              </span>
              <span className="flex flex-wrap gap-2">
                <UserAction locale={locale} email={user.email} action={user.priority ? "unpriority" : "priority"} label={user.priority ? text.removePriority : text.makePriority} />
                <UserAction locale={locale} email={user.email} action="remove" label={text.removeUser} />
              </span>
            </li>
          ))}
        </ul>
        <form method="post" action="/api/admin/users" className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="action" value="add" />
          <label className="flex flex-1 flex-col gap-1 text-sm" htmlFor="new-user">
            {text.emailLabel}
            <input id="new-user" className="field" name="email" type="email" required autoComplete="off" placeholder="nazwisko@agh.edu.pl" />
          </label>
          <label className="flex min-h-11 items-center gap-2 text-base">
            <input type="checkbox" name="priority" className="size-5 accent-[var(--navy)]" />
            {text.priorityColumn}
          </label>
          <button className="h-11 rounded-md bg-[var(--primary)] px-4 text-base text-[var(--primary-foreground)]" type="submit">
            {text.addUser}
          </button>
        </form>
      </section>

      <section id="rezerwacje" className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">{text.reservationsTitle}</h2>
        <p className="text-sm text-[var(--quiet)]">{text.reservationsHint}</p>
        {!failed && rows.length === 0 ? <p>{text.adminEmpty}</p> : null}
        <ul className="flex flex-col gap-3">
          {rows.map((row) => (
            <li key={row.id} className="flex flex-col gap-1 rounded-md border border-[var(--line)] bg-[var(--surface)] p-3">
              <p className="flex items-center gap-2 font-semibold">
                {row.conflict ? <span className="alert-mark" role="img" aria-label={text.conflictMark}>!</span> : null}
                <span className="first-letter:uppercase">{row.dateLabel}</span>, {row.timeLabel}
              </p>
              <p>{row.roomName} · {row.displayName} · {row.purpose}</p>
              <p className="flex flex-wrap gap-2 text-sm">
                {row.priority ? <span className="rounded border border-[var(--priority-line)] px-2 py-0.5">{text.priorityMark}</span> : null}
                {row.series ? <span className="rounded border border-[var(--line)] px-2 py-0.5">{text.seriesMark}</span> : null}
                {row.conflict ? <span className="rounded border border-[var(--alert-bg)] px-2 py-0.5">{text.conflictMark}</span> : null}
              </p>
              <p>
                {text.phoneRow}: <a className="underline" href={`tel:${row.phone}`}>{row.phone}</a> · {text.emailRow}: {row.email}
              </p>
              <form method="post" action="/api/admin/reservations">
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="id" value={row.id} />
                <button className="mt-1 h-11 rounded-md border border-[var(--line)] bg-[var(--surface)] px-4 text-base text-[var(--danger)]" type="submit">
                  {text.deleteReservation}
                </button>
              </form>
            </li>
          ))}
        </ul>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">{text.historyTitle}</h2>
        {history.length === 0 ? <p>{text.historyEmpty}</p> : null}
        <ol className="flex flex-col divide-y divide-[var(--line)] rounded-md border border-[var(--line)] bg-[var(--surface)] text-sm">
          {history.map((entry, index) => (
            <li key={`${entry.when}-${index}`} className="flex flex-col gap-0.5 p-3">
              <span className="text-[var(--quiet)]">{entry.when} · {entry.actor} · {actionLabel(entry.action, locale)}</span>
              <span className="break-words">{entry.details}</span>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}

function UserAction({ locale, email, action, label }: { locale: Locale; email: string; action: string; label: string }) {
  return (
    <form method="post" action="/api/admin/users">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="email" value={email} />
      <input type="hidden" name="action" value={action} />
      <button className={`h-11 rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 text-sm ${action === "remove" ? "text-[var(--danger)]" : ""}`} type="submit">
        {label}
      </button>
    </form>
  );
}

function actionLabel(action: string, locale: Locale): string {
  const labels: Record<string, [string, string]> = {
    created: ["utworzono", "created"],
    updated: ["zmieniono", "changed"],
    cancelled: ["odwołano", "cancelled"],
    displaced: ["ustąpiła priorytetowi", "gave way to priority"],
    restored: ["przywrócono", "restored"],
  };
  const pair = labels[action];
  return pair ? pair[locale === "en" ? 1 : 0] : action;
}
