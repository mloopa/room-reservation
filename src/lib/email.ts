import { bookingConfig } from "@/lib/booking-config";
import { copy, type Locale } from "@/lib/i18n";

const LOCAL =
  /^[a-z0-9](?:[a-z0-9._%+-]{0,62}[a-z0-9])?$/i;
const DOMAIN_LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i;

export function parseAghEmail(raw: string): string | null {
  const trimmed = raw.trim().toLowerCase();
  if (trimmed.length === 0 || trimmed.length > 254) return null;
  const at = trimmed.indexOf("@");
  if (at <= 0 || at !== trimmed.lastIndexOf("@")) return null;
  const local = trimmed.slice(0, at);
  const domain = trimmed.slice(at + 1);
  if (local.length > 64 || !LOCAL.test(local)) return null;
  if (domain !== bookingConfig.allowedEmailDomain) return null;
  const labels = domain.split(".");
  if (labels.some((label) => !DOMAIN_LABEL.test(label))) return null;
  return `${local}@${domain}`;
}

export function emailFieldError(raw: string, locale: Locale = "pl"): string | null {
  return parseAghEmail(raw) ? null : copy(locale).emailDomain;
}
