import { copy, type Locale } from "@/lib/i18n";

const NAME = /^[\p{L}][\p{L}'’.-]{1,39}(?:[ -][\p{L}][\p{L}'’.-]{1,39})+$/u;
const PURPOSE = /^[\p{L}\p{N}][\p{L}\p{N} .,:'’()/+\-]{1,79}$/u;

export function parseDisplayName(raw: string): string | null {
  const value = raw.trim().replace(/\s+/g, " ");
  if (value.length < 3 || value.length > 80) return null;
  if (value.includes("@")) return null;
  if (!NAME.test(value)) return null;
  return value;
}

export function parsePurpose(raw: string): string | null {
  const value = raw.trim().replace(/\s+/g, " ");
  if (value.length < 2 || value.length > 80) return null;
  if (value.includes("@")) return null;
  if (!PURPOSE.test(value)) return null;
  return value;
}

export function displayNameFieldError(raw: string, locale: Locale = "pl"): string | null {
  return parseDisplayName(raw) ? null : copy(locale).displayName;
}

export function purposeFieldError(raw: string, locale: Locale = "pl"): string | null {
  return parsePurpose(raw) ? null : copy(locale).purpose;
}
