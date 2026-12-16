import type { ReactNode } from "react";
import { DocumentLang, LanguageLink } from "@/components/language-link";
import { ThemeToggle } from "@/components/theme-toggle";
import { copy, type Locale } from "@/lib/i18n";

export function SiteHeader({ action, locale = "pl" }: { action?: ReactNode; locale?: Locale }) {
  const text = copy(locale);
  return (
    <header className="border-b border-[var(--line)] bg-[var(--surface)]">
      <DocumentLang locale={locale} />
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold leading-tight text-[var(--ink)]">{text.title}</h1>
          <p className="mt-1 text-sm text-[var(--quiet)]">{text.faculty}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <LanguageLink locale={locale} />
          <ThemeToggle locale={locale} />
          {action}
        </div>
      </div>
    </header>
  );
}
