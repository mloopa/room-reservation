import nodemailer from "nodemailer";
import { bookingConfig } from "@/lib/booking-config";
import type { Locale } from "@/lib/i18n";
import { logError } from "@/lib/log";

export type ConfirmationMessage = {
  to: string;
  roomName: string;
  dateLabel: string;
  timeLabel: string;
  displayName: string;
  purpose: string;
  locale: Locale;
  confirmUrl: string;
};

export type AdminNotice = {
  roomName: string;
  dateLabel: string;
  timeLabel: string;
  displayName: string;
  purpose: string;
  email: string;
  phone: string;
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

export function confirmationBody(message: ConfirmationMessage): { subject: string; text: string } {
  const roomName = oneLine(message.roomName);
  const dateLabel = oneLine(message.dateLabel);
  const timeLabel = oneLine(message.timeLabel);
  const displayName = oneLine(message.displayName);
  const purpose = oneLine(message.purpose);
  if (message.locale === "en") {
    const subject = `Confirm the room booking — ${roomName}`;
    const text = [
      "Hello,",
      "",
      "Room booking request at the Faculty of Space Technologies, AGH:",
      "",
      `Room: ${roomName}`,
      `Date: ${dateLabel}`,
      `Time: ${timeLabel}`,
      `Name: ${displayName}`,
      `Description: ${purpose}`,
      "",
      `Confirm the booking (one-time link, valid for ${bookingConfig.tokenTtlMinutes} minutes):`,
      message.confirmUrl,
      "",
      "Opening the link does not save the booking. On the page, press “Confirm booking”.",
      "",
      "If you did not ask for this, ignore this message.",
    ].join("\n");
    return { subject, text };
  }
  const subject = `Potwierdź rezerwację sali — ${roomName}`;
  const text = [
    "Dzień dobry,",
    "",
    "Prośba o rezerwację sali na Wydziale Technologii Kosmicznych AGH:",
    "",
    `Sala: ${roomName}`,
    `Data: ${dateLabel}`,
    `Godziny: ${timeLabel}`,
    `Rezerwuje: ${displayName}`,
    `Opis: ${purpose}`,
    "",
    `Potwierdź rezerwację (link jednorazowy, ważny ${bookingConfig.tokenTtlMinutes} minut):`,
    message.confirmUrl,
    "",
    "Samo otwarcie linku nie zapisuje rezerwacji. Na stronie naciśnij „Potwierdź rezerwację”.",
    "",
    "Jeśli to nie Twoja prośba, zignoruj tę wiadomość.",
  ].join("\n");
  return { subject, text };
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
    "",
    "W kalendarzu widać imię, nazwisko i opis. Telefonu i adresu e-mail nie widać.",
  ].join("\n");
  return { subject, text };
}

export async function sendConfirmationEmail(message: ConfirmationMessage): Promise<void> {
  const { subject, text } = confirmationBody(message);
  try {
    await deliver(message.to, subject, text);
  } catch (error) {
    if (!(error instanceof MailDeliveryError)) logError("confirmation email failed");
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
