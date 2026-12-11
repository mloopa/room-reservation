import { AUDIENCE_LABELS, FORMAT_LABELS, placeLabel } from "./labels.mjs";
import { chip, esc, layout } from "./html.mjs";
import { feedUrls, googleCalendarUrl, outlookCalendarUrl } from "./calendar.mjs";
import {
  eventCoversDay,
  formatWhen,
  isoDate,
  monthGrid,
  monthLabel,
  shiftMonth,
  utcToWarsawParts,
  WEEKDAYS_SHORT,
} from "./time.mjs";

export function homeQuery(filters, overrides = {}) {
  const data = { ...filters, ...overrides };
  const params = new URLSearchParams();
  const view = overrides.day ? "list" : data.view === "list" ? "list" : "month";
  params.set("view", view);
  if (view === "month" && data.month) params.set("month", data.month);
  if (data.q) params.set("q", data.q);
  for (const category of data.categories || []) params.append("category", category);
  if (data.format) params.set("format", data.format);
  if (data.audience) params.set("audience", data.audience);
  if (overrides.day) {
    params.set("from", overrides.day);
    params.set("to", overrides.day);
  } else {
    if (data.from) params.set("from", data.from);
    if (data.to) params.set("to", data.to);
  }
  const text = params.toString();
  return text ? `/?${text}` : "/";
}

function filtersActive(filters) {
  return Boolean(
    filters.q || filters.categories.length || filters.format || filters.audience || filters.from || filters.to,
  );
}

function filterForm(filters, categories) {
  const checks = categories
    .map(
      (category) => `<label><input type="checkbox" name="category" value="${esc(category.id)}"${
        filters.categories.includes(category.id) ? " checked" : ""
      }> ${chip(category.name, category.color)}</label>`,
    )
    .join("");
  const option = (map, selected) =>
    Object.entries(map)
      .map(([value, label]) => `<option value="${value}"${selected === value ? " selected" : ""}>${esc(label)}</option>`)
      .join("");
  const viewFields =
    filters.view === "list"
      ? `<input type="hidden" name="view" value="list">`
      : `<input type="hidden" name="view" value="month"><input type="hidden" name="month" value="${esc(filters.month)}">`;
  return `<form class="filters" method="get" action="/">
    ${viewFields}
    <label class="search">Search
      <input name="q" value="${esc(filters.q)}" maxlength="120" placeholder="Title or description">
    </label>
    <label>From
      <input type="date" name="from" value="${esc(filters.from)}">
    </label>
    <label>To
      <input type="date" name="to" value="${esc(filters.to)}">
    </label>
    <label>Format
      <select name="format">
        <option value="">All</option>
        ${option(FORMAT_LABELS, filters.format)}
      </select>
    </label>
    <label>Audience
      <select name="audience">
        <option value="">All</option>
        ${option(AUDIENCE_LABELS, filters.audience)}
      </select>
    </label>
    <fieldset class="span-2">
      <legend>Categories</legend>
      <div class="checks">${checks}</div>
    </fieldset>
    <button type="submit">Apply</button>
    <a class="button secondary" href="${esc(homeQuery({ categories: [] }, { view: filters.view, month: filters.month }))}">Clear filters</a>
  </form>`;
}

function eventCard(event, now, origin) {
  const when = formatWhen(event.starts_at, event.ends_at);
  const ongoing = Date.parse(event.starts_at) <= now && Date.parse(event.ends_at) > now;
  return `<li class="event-card">
    <p class="when"><time datetime="${esc(event.starts_at)}">${esc(when.full)}</time>${ongoing ? ' <span class="badge">Now</span>' : ""}</p>
    <h2><a href="/wydarzenia/${esc(event.slug)}">${esc(event.title)}</a></h2>
    <p class="meta">
      ${chip(event.category_name, event.category_color)}
      <span>${esc(FORMAT_LABELS[event.format] || event.format)}</span>
      <span>${esc(placeLabel(event))}</span>
    </p>
    ${eventActions(event, origin)}
  </li>`;
}

export function subscribeBar(origin) {
  const feeds = feedUrls(origin);
  return `<div class="subscribe">
    <span>Add this calendar</span>
    <a href="${esc(feeds.googleUrl)}">Add to Google Calendar</a>
    <a href="${esc(feeds.webcalUrl)}">Add to iCal</a>
    <a href="/calendar.ics">Download .ics</a>
    <p class="when">On a Mac or iPhone, iCal opens Apple Calendar. Other apps can use the .ics file.</p>
  </div>`;
}

function eventActions(event, origin) {
  const pageUrl = `${origin}/wydarzenia/${event.slug}`;
  const google = googleCalendarUrl(event, pageUrl);
  const links = [
    [esc(google), "Add to Google Calendar"],
    [`/wydarzenia/${esc(event.slug)}/ical`, "Add to iCal"],
    [`/wydarzenia/${esc(event.slug)}/wydarzenie.ics`, "Download .ics"],
  ];
  return `<div class="add-cal">${links.map(([href, label]) => `<a href="${href}">${label}</a>`).join("")}</div>`;
}

export function renderHome({ filters, categories, events, now, origin }) {
  const listHref = homeQuery(filters, { view: "list" });
  const monthHref = homeQuery(filters, { view: "month", month: filters.month });
  const [yearText, monthText] = filters.month.split("-");
  const heading =
    filters.view === "month" ? monthLabel(Number(yearText), Number(monthText)) : "Upcoming events";
  const body = `
    <div class="toolbar">
      <h1>${esc(heading)}</h1>
      <div class="switch" role="tablist" aria-label="Calendar view">
        <a role="tab" href="${esc(monthHref)}" ${filters.view === "month" ? 'aria-current="page"' : ""}>Calendar</a>
        <a role="tab" href="${esc(listHref)}" ${filters.view === "list" ? 'aria-current="page"' : ""}>List</a>
      </div>
    </div>
    ${subscribeBar(origin)}
    <div class="board">${filters.view === "month" ? monthView(filters, events, now, origin) : listView(filters, events, now, origin)}</div>
    ${filterForm(filters, categories)}
  `;
  return layout({ title: "Event calendar — Faculty of Space Technologies", body });
}

function listView(filters, events, now, origin) {
  if (events.length === 0) {
    const message = filtersActive(filters) ? "No events match these filters." : "No upcoming events.";
    return `<p class="empty" role="status">${message}</p>`;
  }
  return `<ol class="event-list">${events.map((event) => eventCard(event, now, origin)).join("")}</ol>`;
}

function monthView(filters, events, now, origin) {
  const [yearText, monthText] = filters.month.split("-");
  const year = Number(yearText);
  const month = Number(monthText);
  const previous = shiftMonth(year, month, -1);
  const next = shiftMonth(year, month, 1);
  const today = utcToWarsawParts(now);
  const current = `${today.year}-${String(today.month).padStart(2, "0")}`;
  const prevHref = homeQuery(filters, {
    view: "month",
    month: `${previous.year}-${String(previous.month).padStart(2, "0")}`,
  });
  const nextHref = homeQuery(filters, {
    view: "month",
    month: `${next.year}-${String(next.month).padStart(2, "0")}`,
  });
  const todayHref = homeQuery(filters, { view: "month", month: current });
  const weeks = monthGrid(year, month)
    .map(
      (week) => `<tr>${week
        .map((day, index) => {
          if (!day) return "<td></td>";
          const weekday = WEEKDAYS_SHORT[index];
          const date = isoDate({ year, month, day });
          const covered = events.filter((event) => eventCoversDay(event, year, month, day));
          const shown = covered.slice(0, 3);
          const extra = covered.length - shown.length;
          const links = shown
            .map(
              (event) =>
                `<a class="event" href="/wydarzenia/${esc(event.slug)}" title="${esc(event.title)}">${esc(event.title)}</a>`,
            )
            .join("");
          const more =
            extra > 0
              ? `<a class="more" href="${esc(homeQuery(filters, { day: date }))}">${extra} more</a>`
              : "";
          const todayCell = today.year === year && today.month === month && today.day === day ? "today" : "";
          const mark = links ? `<span class="mark" aria-hidden="true"></span>` : "";
          return `<td class="${todayCell}"><a class="num" href="${esc(homeQuery(filters, { day: date }))}">${day}</a>${mark} <span class="wd">${esc(weekday)}</span>${links}${more}</td>`;
        })
        .join("")}</tr>`,
    )
    .join("");
  const empty =
    events.length === 0
      ? `<p class="empty" role="status">${filtersActive(filters) ? "No events match these filters." : "No events this month."}</p>`
      : "";
  return `<div class="toolbar">
      <div class="actions">
        <a class="button secondary" href="${esc(prevHref)}">Previous month</a>
        <a class="button secondary" href="${esc(todayHref)}">This month</a>
        <a class="button secondary" href="${esc(nextHref)}">Next month</a>
      </div>
    </div>
    <table class="month">
      <caption class="sr-only">${esc(monthLabel(year, month))}</caption>
      <thead><tr>${WEEKDAYS_SHORT.map((day) => `<th scope="col">${day}</th>`).join("")}</tr></thead>
      <tbody>${weeks}</tbody>
    </table>
    ${events.length ? `<ul class="month-agenda">${events
      .map((event) => {
        const when = formatWhen(event.starts_at, event.ends_at);
        return `<li><a href="/wydarzenia/${esc(event.slug)}">${esc(event.title)}</a> <span class="when">${esc(when.full)}</span>${eventActions(event, origin)}</li>`;
      })
      .join("")}</ul>` : ""}
    ${empty}`;
}

export function renderEvent(event, pageUrl, now) {
  const when = formatWhen(event.starts_at, event.ends_at);
  const ongoing = Date.parse(event.starts_at) <= now && Date.parse(event.ends_at) > now;
  const google = googleCalendarUrl(event, pageUrl);
  const outlook = outlookCalendarUrl(event, pageUrl);
  const image = event.image_name
    ? `<img class="hero-image" src="/grafiki/${esc(event.image_name)}" alt="${esc(event.title)}">`
    : "";
  const online = event.online_url
    ? `<dt>Online meeting</dt><dd><a href="${esc(event.online_url)}">${esc(event.online_url)}</a></dd>`
    : "";
  const registration = event.registration_url
    ? `<dt>Registration</dt><dd><a href="${esc(event.registration_url)}">Registration page</a></dd>`
    : "";
  const site = event.event_url
    ? `<dt>Website</dt><dd><a href="${esc(event.event_url)}">Open website</a></dd>`
    : "";
  const location =
    event.format === "online"
      ? ""
      : `<dt>Location</dt><dd>${esc(event.location)}</dd>`;
  const body = `
    <p><a href="/">Back to the calendar</a></p>
    ${image}
    <p class="meta">${chip(event.category_name, event.category_color)}${ongoing ? ' <span class="badge">Now</span>' : ""}</p>
    <h1>${esc(event.title)}</h1>
    <dl class="facts">
      ${when.sameDay
        ? `<dt>Date</dt><dd>${esc(when.date)}</dd><dt>Time</dt><dd>${esc(when.time)} <span class="when">Warsaw time</span></dd>`
        : `<dt>Starts</dt><dd>${esc(when.date)} <span class="when">Warsaw time</span></dd><dt>Ends</dt><dd>${esc(when.time)} <span class="when">Warsaw time</span></dd>`}
      <dt>Format</dt><dd>${esc(FORMAT_LABELS[event.format])}</dd>
      <dt>Audience</dt><dd>${esc(AUDIENCE_LABELS[event.audience])}</dd>
      <dt>Organiser</dt><dd>${esc(event.organizer)}</dd>
      ${location}
      ${online}
      ${registration}
      ${site}
    </dl>
    <div class="prose">${esc(event.description)}</div>
    <h2>Add to your calendar</h2>
    <div class="actions">
      <a class="button primary" href="${esc(google)}">Add to Google Calendar</a>
      <a class="button primary" href="/wydarzenia/${esc(event.slug)}/ical">Add to iCal</a>
      <a class="button primary" href="${esc(outlook)}">Add to Outlook</a>
      <a class="button secondary" href="/wydarzenia/${esc(event.slug)}/wydarzenie.ics">Download .ics</a>
    </div>
    <p class="when">Google and Outlook open a filled-in event form. iCal opens the event in Apple Calendar. The .ics file works in other calendar apps.</p>
  `;
  return layout({ title: `${event.title} — Event calendar`, body });
}

export function renderMessage(title, message) {
  return layout({ title, body: `<h1>${esc(title)}</h1><p>${esc(message)}</p><p><a href="/">Back to the calendar</a></p>` });
}
