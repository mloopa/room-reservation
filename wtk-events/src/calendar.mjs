import { toUtcStamp } from "./time.mjs";

export function calendarFields(event, pageUrl) {
  let location = "";
  if (event.format === "online") location = event.online_url || "Online meeting";
  else if (event.format === "hybrid") {
    location = [event.location, event.online_url || "hybrid meeting"].filter(Boolean).join(" · ");
  } else location = event.location || "";

  const lines = [event.description.trim(), "", `Event page: ${pageUrl}`];
  if (event.registration_url) lines.push(`Registration: ${event.registration_url}`);
  if (event.event_url) lines.push(`Website: ${event.event_url}`);
  if (event.online_url && event.format !== "stationary") lines.push(`Online meeting: ${event.online_url}`);
  return { location, details: lines.join("\n") };
}

export function feedUrls(origin) {
  const httpsUrl = `${origin}/calendar.ics`;
  const webcalUrl = httpsUrl.replace(/^https?:/, "webcal:");
  return {
    httpsUrl,
    webcalUrl,
    googleUrl: `https://calendar.google.com/calendar/render?cid=${encodeURIComponent(webcalUrl)}`,
  };
}

export function googleCalendarUrl(event, pageUrl) {
  const { location, details } = calendarFields(event, pageUrl);
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: event.title,
    dates: `${toUtcStamp(event.starts_at)}/${toUtcStamp(event.ends_at)}`,
    details,
    location,
    ctz: "Europe/Warsaw",
  });
  return `https://calendar.google.com/calendar/render?${params}`;
}

export function outlookCalendarUrl(event, pageUrl) {
  const { location, details } = calendarFields(event, pageUrl);
  const params = new URLSearchParams({
    path: "/calendar/action/compose",
    rru: "addevent",
    subject: event.title,
    startdt: new Date(event.starts_at).toISOString().replace(".000Z", "Z"),
    enddt: new Date(event.ends_at).toISOString().replace(".000Z", "Z"),
    body: details,
    location,
  });
  return `https://outlook.office.com/calendar/0/deeplink/compose?${params}`;
}

function escapeText(value) {
  return String(value).replace(/\\/g, "\\\\").replace(/\r\n|\n|\r/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;");
}

export function foldLine(line) {
  const bytes = Buffer.from(line, "utf8");
  if (bytes.length <= 75) return line;
  const parts = [];
  let start = 0;
  let width = 75;
  while (start < bytes.length) {
    let end = Math.min(start + width, bytes.length);
    while (end > start && end < bytes.length && (bytes[end] & 0xc0) === 0x80) end -= 1;
    if (end === start) end = Math.min(start + width, bytes.length);
    parts.push(bytes.subarray(start, end).toString("utf8"));
    start = end;
    width = 74;
  }
  return parts.map((part, index) => (index === 0 ? part : ` ${part}`)).join("\r\n");
}

export function unfoldIcs(text) {
  return text.replace(/\r\n[ \t]/g, "");
}

export function buildIcs(event, pageUrl) {
  const { location, details } = calendarFields(event, pageUrl);
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Faculty of Space Technologies AGH//Event calendar//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${event.id}@wtk-events`,
    `DTSTAMP:${toUtcStamp(new Date().toISOString())}`,
    `DTSTART:${toUtcStamp(event.starts_at)}`,
    `DTEND:${toUtcStamp(event.ends_at)}`,
    `SUMMARY:${escapeText(event.title)}`,
    `DESCRIPTION:${escapeText(details)}`,
    `LOCATION:${escapeText(location)}`,
    `URL:${escapeText(pageUrl)}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return `${lines.map(foldLine).join("\r\n")}\r\n`;
}

export function buildFeed(events, origin) {
  const blocks = events.map((event) => {
    const ics = buildIcs(event, `${origin}/wydarzenia/${event.slug}`);
    return ics.match(/BEGIN:VEVENT[\s\S]*?END:VEVENT/)[0];
  });
  const header = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Faculty of Space Technologies AGH//Event calendar//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:Faculty of Space Technologies",
    "X-WR-TIMEZONE:Europe/Warsaw",
  ]
    .map(foldLine)
    .join("\r\n");
  return `${[header, ...blocks, "END:VCALENDAR"].join("\r\n")}\r\n`;
}
