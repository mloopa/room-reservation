/**
 * Jedno miejsce na godziny rezerwacji, krok siatki, ważność linku i limity wysyłki.
 * Strefa jest zawsze Europe/Warsaw, format godzin 24-godzinny.
 */
export const bookingConfig = {
  timeZone: "Europe/Warsaw",
  slotMinutes: 30,
  dayStartMinutes: 8 * 60,
  dayEndMinutes: 20 * 60,
  tokenTtlMinutes: 15,
  tokenBytes: 32,
  rateLimitWindowMinutes: 60,
  rateLimitPerEmail: 5,
  rateLimitPerIp: 20,
  allowedEmailDomain: "agh.edu.pl",
  maxAvailabilityDays: 31,
  maxSeriesWeeks: 30,
  semester: { winterEnd: "01-31", summerEnd: "06-30" },
} as const;
