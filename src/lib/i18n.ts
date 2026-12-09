import { messages } from "@/lib/messages";

export type Locale = "pl" | "en";
export type Copy = { [K in keyof typeof messages]: string };

export function asLocale(value: string | null | undefined): Locale {
  return value === "en" ? "en" : "pl";
}

const en: Copy = {
  emailDomain: "Use an email address in the @agh.edu.pl domain",
  checkMail: "Check your AGH email. The room is booked after you confirm",
  saved: "Booking saved",
  conflict: "That time is already taken. Choose another one.",
  expired: "The link has expired. Choose the time again.",
  used: "This link has already been used. No new booking was created.",
  sendFailed: "The message could not be sent. Try again.",
  phone: "Enter a phone number",
  displayName: "Enter your first and last name.",
  purpose: "Enter a short description, for example a class or a meeting.",
  room: "Choose a room.",
  date: "Enter a date.",
  time: "Enter a time.",
  order: "The end time must be later than the start time.",
  step: "Times must use 30-minute steps.",
  past: "You cannot book a time in the past.",
  rate: "Too many messages. Try again later.",
  rejected: "Request rejected.",
  badRequest: "Invalid data.",
  loadError: "Availability could not be loaded.",
  roomsError: "The room list could not be loaded.",
  emptyWeek: "No bookings this week.",
  loading: "Loading availability…",
  refreshing: "Refreshing availability…",
  confirmFailed: "The booking could not be confirmed. Try again.",
  outsideHours: "Outside hours",
  hours: "The time must be between {start} and {end}.",
  title: "Room booking",
  faculty: "Faculty of Space Technologies, AGH",
  book: "Book a room",
  roomLabel: "Room",
  weekContaining: "Week containing",
  previousWeek: "Previous week",
  today: "Today",
  nextWeek: "Next week",
  range: "Range",
  legend: "Legend",
  freeLegend: "Free — you can book this time",
  busyLegend: "Occupied by: name and reason",
  busyBy: "Occupied by:",
  outsideLegend: "Outside booking hours",
  calendar: "Availability calendar",
  week: "Week",
  adminLink: "Administrator list",
  retry: "Try again",
  free: "Free",
  busy: "Busy",
  before: "Before",
  after: "After",
  weekdays: "Days of the week",
  todayMark: "today",
  dialogTitle: "Book a room",
  dialogHint: "The link from AGH email is valid for 15 minutes. Opening the link does not save the booking.",
  close: "Close",
  from: "From",
  to: "Until",
  choose: "Choose",
  nameLabel: "Full name",
  nameHint: "Shown on the calendar.",
  purposeLabel: "Short description",
  purposeHint: "For example: class, meeting, consultation.",
  emailLabel: "AGH email",
  phoneLabel: "Phone number",
  phoneHint: "Only an administrator sees this number if they need to call. It is not on the calendar.",
  sendLink: "Send confirmation link",
  sending: "Sending…",
  confirmTitle: "Confirm the booking",
  confirmButton: "Confirm booking",
  saving: "Saving…",
  back: "Back to the calendar",
  dateLabel: "Date",
  timeLabel: "Time",
  who: "Booked by",
  why: "Description",
  loadingPage: "Loading…",
  loadingSlot: "Loading the booking…",
  adminTitle: "Reservations for the administrator",
  password: "Password",
  login: "Sign in",
  logout: "Sign out",
  adminUnset: "The administrator password is not set.",
  adminBad: "Incorrect password.",
  adminLimit: "Too many attempts. Try again later.",
  adminFail: "Reservations could not be loaded.",
  adminEmpty: "No reservations from today onward.",
  phoneRow: "Phone",
  emailRow: "Email",
};

export function copy(locale: Locale): Copy {
  return locale === "en" ? en : messages;
}

export function occupiedLabel(locale: Locale, name: string, purpose: string): string {
  const text = copy(locale);
  const who = name.trim();
  const why = purpose.trim();
  if (!who) return text.busy;
  if (!why) return `${text.busyBy} ${who}`;
  return `${text.busyBy} ${who} — ${why}`;
}

export function pathFor(locale: Locale, pathname: string): string {
  const bare = pathname.replace(/^\/en(?=\/|$)/, "") || "/";
  if (locale === "pl") return bare;
  return bare === "/" ? "/en" : `/en${bare}`;
}
