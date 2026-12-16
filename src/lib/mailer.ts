import nodemailer from "nodemailer";
import { bookingConfig } from "@/lib/booking-config";
import type { Locale } from "@/lib/i18n";
import { logError } from "@/lib/log";

export type LoginMessage = {
  to: string;
  locale: Locale;
  loginUrl: string;
};

export type AdminNotice = {
  roomName: string;
  dateLabel: string;
  timeLabel: string;
  displayName: string;
  purpose: string;
  email: string;
  phone: string;
  repeatUntil?: string;
  count?: number;
  priority?: boolean;
};

export type DisplacedNotice = {
  to: string;
  roomName: string;
  dateLabel: string;
  timeLabel: string;
  displayName: string;
  purpose: string;
  byName: string;
  byPurpose: string;
};

export class MailDeliveryError extends Error {
  constructor() {
    super("mail");
    this.name = "MailDeliveryError";
  }
}

function oneLine(value: string): string {
  return value.replace(/[\r\n]+/g, " ").slice(0, 200);
}

export function loginBody(message: LoginMessage): { subject: string; text: string } {
  if (message.locale === "en") {
    return {
      subject: "Sign in to room booking — Faculty of Space Technologies",
      text: [
        "Hello,",
        "",
        `Sign in to room booking (one-time link, valid for ${bookingConfig.tokenTtlMinutes} minutes):`,
        message.loginUrl,
        "",
        "Opening the link does not sign you in. On the page, press “Sign in”.",
        "",
        "If you did not ask for this, ignore this message.",
      ].join("\n"),
    };
  }
  return {
    subject: "Logowanie do rezerwacji sali — Wydział Technologii Kosmicznych",
    text: [
      "Dzień dobry,",
      "",
      `Zaloguj się do rezerwacji sali (link jednorazowy, ważny ${bookingConfig.tokenTtlMinutes} minut):`,
      message.loginUrl,
      "",
      "Samo otwarcie linku nie loguje. Na stronie naciśnij „Zaloguj”.",
      "",
      "Jeśli to nie Twoja prośba, zignoruj tę wiadomość.",
    ].join("\n"),
  };
}

export function displacedBody(notice: DisplacedNotice): { subject: string; text: string } {
  const roomName = oneLine(notice.roomName);
  return {
    subject: `Twoja rezerwacja ustąpiła rezerwacji priorytetowej — ${roomName}`,
    text: [
      "Dzień dobry,",
      "",
      "Władze Wydziału zarezerwowały salę w trybie priorytetowym. Twoja rezerwacja nie zajmuje już tego terminu:",
      "",
      `Sala: ${roomName}`,
      `Data: ${oneLine(notice.dateLabel)}`,
      `Godziny: ${oneLine(notice.timeLabel)}`,
      `Twoja rezerwacja: ${oneLine(notice.displayName)} — ${oneLine(notice.purpose)}`,
      `Rezerwacja priorytetowa: ${oneLine(notice.byName)} — ${oneLine(notice.byPurpose)}`,
      "",
      "W kalendarzu jest oznaczona wykrzyknikiem. Zaloguj się i przenieś ją na wolny termin albo ją odwołaj.",
      "Jeśli rezerwacja priorytetowa zostanie odwołana, Twoja wróci automatycznie.",
    ].join("\n"),
  };
}

export function adminNoticeAddress(): string {
  return process.env.ADMIN_NOTIFY_EMAIL?.trim() ?? "";
}

export function adminNoticeBody(notice: AdminNotice): { subject: string; text: string } {
  const roomName = oneLine(notice.roomName);
  const subject = `Rezerwacja sali — ${roomName}`;
  const text = [
    "Zapisano rezerwację sali na Wydziale Technologii Kosmicznych AGH.",
    "",
    `Sala: ${roomName}`,
    `Data: ${oneLine(notice.dateLabel)}`,
    `Godziny: ${oneLine(notice.timeLabel)}`,
    `Rezerwuje: ${oneLine(notice.displayName)}`,
    `Opis: ${oneLine(notice.purpose)}`,
    `E-mail: ${oneLine(notice.email)}`,
    `Telefon: ${oneLine(notice.phone)}`,
    ...(notice.priority ? ["Tryb: priorytetowy (Władze Wydziału)"] : []),
    ...(notice.repeatUntil ? [`Rezerwacja stała: co tydzień do ${oneLine(notice.repeatUntil)}, terminów: ${notice.count ?? 0}`] : []),
    "",
    "W kalendarzu widać imię, nazwisko i opis. Telefonu i adresu e-mail nie widać.",
  ].join("\n");
  return { subject, text };
}

export async function sendLoginEmail(message: LoginMessage): Promise<void> {
  const { subject, text } = loginBody(message);
  await deliverOrThrow(message.to, subject, text);
}

export async function sendDisplacedNotice(notice: DisplacedNotice): Promise<void> {
  const { subject, text } = displacedBody(notice);
  await deliverOrThrow(notice.to, subject, text);
  const admin = adminNoticeAddress();
  if (admin && admin !== notice.to) await deliverOrThrow(admin, subject, text);
}

async function deliverOrThrow(to: string, subject: string, text: string): Promise<void> {
  try {
    await deliver(to, subject, text);
  } catch (error) {
    throw error instanceof MailDeliveryError ? error : new MailDeliveryError();
  }
}

export async function sendAdminNotice(notice: AdminNotice): Promise<void> {
  const to = adminNoticeAddress();
  if (!to) return;
  const { subject, text } = adminNoticeBody(notice);
  try {
    await deliver(to, subject, text);
  } catch (error) {
    if (!(error instanceof MailDeliveryError)) logError("admin notice failed");
    throw error instanceof MailDeliveryError ? error : new MailDeliveryError();
  }
}

async function deliver(to: string, subject: string, text: string): Promise<void> {
  const host = process.env.SMTP_HOST?.trim() ?? "";
  if (!host) {
    logError("smtp is not configured");
    throw new MailDeliveryError();
  }
  const port = Number(process.env.SMTP_PORT ?? "587");
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    logError("smtp port is invalid");
    throw new MailDeliveryError();
  }
  const user = process.env.SMTP_USER?.trim() ?? "";
  const pass = process.env.SMTP_PASSWORD ?? "";
  const from = process.env.SMTP_FROM?.trim() || "srslab@agh.edu.pl";
  try {
    const transport = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: user ? { user, pass } : undefined,
    });
    await transport.sendMail({ from, to, subject, text });
  } catch (error) {
    if (error instanceof MailDeliveryError) throw error;
    logError("email delivery failed");
    throw new MailDeliveryError();
  }
}
