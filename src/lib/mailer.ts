import nodemailer from "nodemailer";
import { bookingConfig } from "@/lib/booking-config";
import { logError } from "@/lib/log";

export type ConfirmationMessage = {
  to: string;
  roomName: string;
  dateLabel: string;
  timeLabel: string;
  confirmUrl: string;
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
  const subject = `Potwierdź rezerwację sali — ${roomName}`;
  const text = [
    "Dzień dobry,",
    "",
    "Prośba o rezerwację sali na Wydziale Technologii Kosmicznych AGH:",
    "",
    `Sala: ${roomName}`,
    `Data: ${dateLabel}`,
    `Godziny: ${timeLabel}`,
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

export async function sendConfirmationEmail(message: ConfirmationMessage): Promise<void> {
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
  const from = process.env.SMTP_FROM?.trim() || "rezerwacje@agh.edu.pl";
  const { subject, text } = confirmationBody(message);
  try {
    const transport = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: user ? { user, pass } : undefined,
    });
    await transport.sendMail({
      from,
      to: message.to,
      subject,
      text,
    });
  } catch {
    logError("confirmation email failed");
    throw new MailDeliveryError();
  }
}
