import { copy, type Locale } from "@/lib/i18n";

export function parsePhone(raw: string): string | null {
  const trimmed = raw.trim();
  if (trimmed.length < 7 || trimmed.length > 20) return null;
  if (!/^\+?[0-9][0-9 ()-]{5,18}$/.test(trimmed)) return null;
  const digits = trimmed.replace(/\D/g, "");
  if (digits.length < 9 || digits.length > 15) return null;
  return trimmed;
}

export function phoneFieldError(raw: string, locale: Locale = "pl"): string | null {
  return parsePhone(raw) ? null : copy(locale).phone;
}
