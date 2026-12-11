import { AUDIENCES, FORMATS } from "./labels.mjs";
import { parseDay, warsawLocalToUtc } from "./time.mjs";

const COLOR = /^#[0-9a-fA-F]{6}$/;

function clean(value, max) {
  return String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
}

function cleanText(value, max) {
  return String(value ?? "").replace(/\r\n/g, "\n").trim().slice(0, max);
}

export function parseHttpUrl(raw) {
  const value = String(raw ?? "").trim();
  if (!value) return "";
  if (value.length > 500) return null;
  let url;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (url.username || url.password) return null;
  return url.toString();
}

function parseMoment(dateValue, timeValue) {
  const day = parseDay(dateValue);
  const time = /^(\d{2}):(\d{2})$/.exec(timeValue || "");
  if (!day || !time) return null;
  const hour = Number(time[1]);
  const minute = Number(time[2]);
  if (hour > 23 || minute > 59) return null;
  return warsawLocalToUtc(day.year, day.month, day.day, hour, minute);
}

export function parseEventFields(fields, categories) {
  const errors = {};
  const title = clean(fields.title, 160);
  const organizer = clean(fields.organizer, 160);
  const description = cleanText(fields.description, 8000);
  const location = clean(fields.location, 200);
  const format = FORMATS.includes(fields.format) ? fields.format : "";
  const audience = AUDIENCES.includes(fields.audience) ? fields.audience : "";
  const categoryId = categories.some((category) => category.id === fields.category_id)
    ? fields.category_id
    : "";
  const onlineUrl = parseHttpUrl(fields.online_url);
  const registrationUrl = parseHttpUrl(fields.registration_url);
  const eventUrl = parseHttpUrl(fields.event_url);
  const starts = parseMoment(fields.start_date, fields.start_time);
  const ends = parseMoment(fields.end_date, fields.end_time);

  if (title.length < 2) errors.title = "Enter a title.";
  if (!categoryId) errors.category_id = "Choose a category.";
  if (!fields.start_date || !fields.start_time || !starts) {
    errors.start = "Enter a valid start date and time (Warsaw time).";
  }
  if (!fields.end_date || !fields.end_time || !ends) {
    errors.end = "Enter a valid end date and time (Warsaw time).";
  }
  if (starts && ends && ends.getTime() <= starts.getTime()) {
    errors.end = "The end must be after the start.";
  }
  if (starts && ends && ends.getTime() - starts.getTime() > 366 * 24 * 3_600_000) {
    errors.end = "An event cannot last longer than a year.";
  }
  if (!format) errors.format = "Choose how the event takes place.";
  if (!audience) errors.audience = "Choose an audience.";
  if ((format === "stationary" || format === "hybrid") && location.length < 2) {
    errors.location = "Enter a location for an in-person or hybrid event.";
  }
  if (!organizer || organizer.length < 2) errors.organizer = "Enter an organiser.";
  if (description.length < 2) errors.description = "Enter a description.";
  if (onlineUrl === null) errors.online_url = "A meeting link must start with http:// or https://.";
  if (registrationUrl === null) {
    errors.registration_url = "A registration link must start with http:// or https://.";
  }
  if (eventUrl === null) errors.event_url = "A website link must start with http:// or https://.";

  return {
    ok: Object.keys(errors).length === 0,
    errors,
    value: {
      title,
      categoryId,
      startsAt: starts ? starts.toISOString() : "",
      endsAt: ends ? ends.toISOString() : "",
      format,
      audience,
      location,
      onlineUrl: onlineUrl || "",
      registrationUrl: registrationUrl || "",
      eventUrl: eventUrl || "",
      organizer,
      description,
      publish: fields.publish === "1",
    },
  };
}

export function parseCategoryFields(fields) {
  const errors = {};
  const name = clean(fields.name, 80);
  const color = String(fields.color ?? "").trim();
  if (name.length < 2) errors.name = "Enter a category name.";
  if (!COLOR.test(color)) errors.color = "Enter a colour as #RRGGBB.";
  return { ok: Object.keys(errors).length === 0, errors, value: { name, color: color.toLowerCase() } };
}

const PNG = [0x89, 0x50, 0x4e, 0x47];
const JPEG = [0xff, 0xd8, 0xff];

export function inspectImage(file) {
  if (!file || !file.filename) return { ok: true, image: null };
  if (file.data.length > 2 * 1024 * 1024) {
    return { ok: false, error: "An image can be at most 2 MB." };
  }
  const bytes = file.data;
  let ext = "";
  if (PNG.every((byte, index) => bytes[index] === byte)) ext = "png";
  else if (JPEG.every((byte, index) => bytes[index] === byte)) ext = "jpg";
  else if (
    bytes.length > 12 &&
    bytes.subarray(0, 4).toString("ascii") === "RIFF" &&
    bytes.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    ext = "webp";
  }
  if (!ext) return { ok: false, error: "The image must be a JPG, PNG, or WEBP file." };
  return { ok: true, image: { ext, data: bytes } };
}
