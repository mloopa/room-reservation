import { connection } from "next/server";
import { buttonVariants } from "@/components/ui/button";
import { SiteHeader } from "@/components/site-header";
import { readLoginToken, type LoginTokenState } from "@/lib/access";
import { copy, type Locale } from "@/lib/i18n";
import { cn } from "cn";

export async function LoginPanel({
  params,
  searchParams,
  locale = "pl",
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ blad?: string }>;
  locale?: Locale;
}) {
  await connection();
  const text = copy(locale);
  const { token } = await params;
  const { blad } = await searchParams;
  let state: LoginTokenState;
  try {
    state = blad ? { state: "expired" } : await readLoginToken(token);
  } catch {
    state = { state: "expired" };
  }
  const home = locale === "en" ? "/en" : "/";
  return (
    <div className="min-h-full">
      <SiteHeader locale={locale} />
      <main className="mx-auto flex w-full max-w-lg flex-col gap-4 px-4 py-6">
        <h2 className="text-xl font-semibold">{text.loginPageTitle}</h2>
        {state.state === "ready" ? (
          <form method="post" action="/api/auth/confirm" className="flex flex-col gap-4">
            <input type="hidden" name="token" value={token} />
            <input type="hidden" name="locale" value={locale} />
            <p className="text-base">{text.loginPageHint.replace("{email}", state.email)}</p>
            <button type="submit" className={cn(buttonVariants(), "h-11 text-base")}>
              {text.login}
            </button>
          </form>
        ) : (
          <p role="alert" className="text-base">{text.loginExpired}</p>
        )}
        <a className={cn(buttonVariants({ variant: "outline" }), "h-11 text-base")} href={home}>
          {text.back}
        </a>
      </main>
    </div>
  );
}
