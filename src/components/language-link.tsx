"use client";

import { useEffect } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { pathFor, type Locale } from "@/lib/i18n";

export function DocumentLang({ locale }: { locale: Locale }) {
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);
  return null;
}

export function LanguageLink({ locale }: { locale: Locale }) {
  const pathname = usePathname() || "/";
  const search = useSearchParams();
  const target: Locale = locale === "en" ? "pl" : "en";
  const query = search.toString();
  const href = `${pathFor(target, pathname)}${query ? `?${query}` : ""}`;
  return (
    <Link href={href} hrefLang={target} className="inline-flex h-11 items-center px-2 text-base underline">
      {target === "en" ? "EN" : "PL"}
    </Link>
  );
}
