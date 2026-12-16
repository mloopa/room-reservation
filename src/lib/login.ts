import { createLoginToken, findBookingUser } from "@/lib/access";
import { appBaseUrl } from "@/lib/app-url";
import { bookingConfig } from "@/lib/booking-config";
import { cleanupExpired } from "@/lib/booking";
import { sql } from "@/lib/db";
import { parseAghEmail } from "@/lib/email";
import { asLocale, copy, type Locale } from "@/lib/i18n";
import { logError } from "@/lib/log";
import { sendLoginEmail, type LoginMessage } from "@/lib/mailer";

export type LoginRequestResult =
  | { ok: true; message: string }
  | { ok: false; status: number; message: string };

export async function requestLogin(
  rawEmail: string,
  options: { ip: string; locale?: Locale; sendMail?: (message: LoginMessage) => Promise<void> },
): Promise<LoginRequestResult> {
  const locale = asLocale(options.locale);
  const text = copy(locale);
  const email = parseAghEmail(rawEmail);
  if (!email) return { ok: false, status: 400, message: text.emailDomain };
  if (!(await findBookingUser(email))) return { ok: false, status: 403, message: text.notOnList };

  let origin: string;
  try {
    origin = appBaseUrl();
  } catch {
    logError("application base url is not configured");
    return { ok: false, status: 503, message: text.sendFailed };
  }
  if (!options.sendMail && !process.env.SMTP_HOST?.trim()) {
    logError("smtp is not configured");
    return { ok: false, status: 503, message: text.sendFailed };
  }

  await cleanupExpired();
  if (await overRateLimit(email, options.ip)) return { ok: false, status: 429, message: text.rate };
  await sql("insert into email_send_log (email_normalized, ip) values ($1, $2)", [email, options.ip]);

  const token = await createLoginToken(email);
  try {
    await (options.sendMail ?? sendLoginEmail)({
      to: email,
      locale,
      loginUrl: `${origin}${locale === "en" ? "/en" : ""}/zaloguj/${token}`,
    });
  } catch {
    logError("login email failed");
    return { ok: false, status: 503, message: text.sendFailed };
  }
  return { ok: true, message: text.checkMailLogin };
}

async function overRateLimit(email: string, ip: string): Promise<boolean> {
  const window = bookingConfig.rateLimitWindowMinutes;
  const byEmail = await sql<{ n: number }>(
    `select count(*)::int as n from email_send_log
     where email_normalized = $1 and created_at > now() - ($2::int * interval '1 minute')`,
    [email, window],
  );
  const byIp = await sql<{ n: number }>(
    `select count(*)::int as n from email_send_log
     where ip = $1 and created_at > now() - ($2::int * interval '1 minute')`,
    [ip, window],
  );
  return (
    Number(byEmail[0]?.n ?? 0) >= bookingConfig.rateLimitPerEmail ||
    Number(byIp[0]?.n ?? 0) >= bookingConfig.rateLimitPerIp
  );
}
