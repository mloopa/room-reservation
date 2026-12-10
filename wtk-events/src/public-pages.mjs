import { AUDIENCE_LABELS, FORMAT_LABELS, placeLabel } from "./labels.mjs";
import { chip, esc, layout } from "./html.mjs";
import { googleCalendarUrl, outlookCalendarUrl } from "./calendar.mjs";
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
  if (data.view === "month") {
    params.set("view", "month");
    if (data.month) params.set("month", data.month);
  }
  if (data.q) params.set("q", data.q);
  for (const category of data.categories || []) params.append("category", category);
  if (data.format) params.set("format", data.format);
  if (data.audience) params.set("audience", data.audience);
  if (data.from && !overrides.day) params.set("from", data.from);
  if (data.to && !overrides.day) params.set("to", data.to);
  if (overrides.day) {
    params.set("from", overrides.day);
    params.set("to", overrides.day);
    params.delete("view");
    params.delete("month");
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
  return `<form class="filters" method="get" action="/">
    ${filters.view === "month" ? `<input type="hidden" name="view" value="month"><input type="hidden" name="month" value="${esc(filters.month)}">` : ""}
    <label class="search">Szukaj
      <input name="q" value="${esc(filters.q)}" maxlength="120" placeholder="Tytuł lub opis">
    </label>
    <label>Od
      <input type="date" name="from" value="${esc(filters.from)}">
    </label>
    <label>Do
      <input type="date" name="to" value="${esc(filters.to)}">
    </label>
    <label>Forma
      <select name="format">
        <option value="">Wszystkie</option>
        ${option(FORMAT_LABELS, filters.format)}
      </select>
    </label>
    <label>Grupa
      <select name="audience">
        <option value="">Wszystkie</option>
        ${option(AUDIENCE_LABELS, filters.audience)}
      </select>
    </label>
    <fieldset class="span-2">
      <legend>Kategorie</legend>
      <div class="checks">${checks}</div>
    </fieldset>
    <button type="submit">Filtruj</button>
    <a class="button secondary" href="${esc(homeQuery({ categories: [] }, { view: filters.view, month: filters.month }))}">Wyczyść filtry</a>
  </form>`;
}

function eventCard(event, now) {
  const when = formatWhen(event.starts_at, event.ends_at);
  const ongoing = Date.parse(event.starts_at) <= now && Date.parse(event.ends_at) > now;
  return `<li class="event-card">
    <p class="when"><time datetime="${esc(event.starts_at)}">${esc(when.full)}</time>${ongoing ? ' <span class="badge">Trwa</span>' : ""}</p>
    <h2><a href="/wydarzenia/${esc(event.slug)}">${esc(event.title)}</a></h2>
    <p class="meta">
      ${chip(event.category_name, event.category_color)}
      <span>${esc(FORMAT_LABELS[event.format] || event.format)}</span>
      <span>${esc(placeLabel(event))}</span>
    </p>
  </li>`;
}

export function renderHome({ filters, categories, events, now }) {
  const listHref = homeQuery(filters, { view: "list", month: "" });
  const monthHref = homeQuery(filters, { view: "month", month: filters.month });
  const body = `
    <div class="toolbar">
      <h1>${filters.view === "month" ? "Miesiąc" : "Nadchodzące wydarzenia"}</h1>
      <div class="switch" role="tablist" aria-label="Widok kalendarza">
        <a role="tab" href="${esc(listHref)}" ${filters.view === "list" ? 'aria-current="page"' : ""}>Lista</a>
        <a role="tab" href="${esc(monthHref)}" ${filters.view === "month" ? 'aria-current="page"' : ""}>Miesiąc</a>
      </div>
    </div>
    ${filterForm(filters, categories)}
    ${filters.view === "month" ? monthView(filters, events, now) : listView(filters, events, now)}
  `;
  return layout({ title: "Kalendarz wydarzeń — WTK AGH", body });
}

function listView(filters, events, now) {
  if (events.length === 0) {
    const message = filtersActive(filters)
      ? "Brak wydarzeń spełniających te kryteria."
      : "Nie ma teraz nadchodzących wydarzeń.";
    return `<p class="empty" role="status">${message}</p>`;
  }
  return `<ol class="event-list">${events.map((event) => eventCard(event, now)).join("")}</ol>`;
}

function monthView(filters, events, now) {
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
              ? `<a class="more" href="${esc(homeQuery(filters, { day: date }))}">Jeszcze ${extra}</a>`
              : "";
          const todayCell = today.year === year && today.month === month && today.day === day ? "today" : "";
          const mark = links ? `<span class="mark" aria-hidden="true"></span>` : "";
          return `<td class="${todayCell}"><a class="num" href="${esc(homeQuery(filters, { day: date }))}">${day}</a>${mark} <span class="wd">${esc(weekday)}</span>${links}${more}</td>`;
        })
        .join("")}</tr>`,
    )
    .join("");
  const empty = events.length === 0 ? `<p class="empty" role="status">Brak wydarzeń spełniających te kryteria.</p>` : "";
  return `<div class="toolbar">
      <h2>${esc(monthLabel(year, month))}</h2>
      <div class="actions">
        <a class="button secondary" href="${esc(prevHref)}">Poprzedni miesiąc</a>
        <a class="button secondary" href="${esc(todayHref)}">Bieżący miesiąc</a>
        <a class="button secondary" href="${esc(nextHref)}">Następny miesiąc</a>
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
        return `<li><a href="/wydarzenia/${esc(event.slug)}">${esc(event.title)}</a> <span class="when">${esc(when.full)}</span></li>`;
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
    ? `<dt>Spotkanie online</dt><dd><a href="${esc(event.online_url)}">${esc(event.online_url)}</a></dd>`
    : "";
  const registration = event.registration_url
    ? `<dt>Rejestracja</dt><dd><a href="${esc(event.registration_url)}">Strona rejestracji</a></dd>`
    : "";
  const site = event.event_url
    ? `<dt>Strona wydarzenia</dt><dd><a href="${esc(event.event_url)}">Otwórz stronę</a></dd>`
    : "";
  const location =
    event.format === "online"
      ? ""
      : `<dt>Lokalizacja</dt><dd>${esc(event.location)}</dd>`;
  const body = `
    <p><a href="/">Wróć do kalendarza</a></p>
    ${image}
    <p class="meta">${chip(event.category_name, event.category_color)}${ongoing ? ' <span class="badge">Trwa</span>' : ""}</p>
    <h1>${esc(event.title)}</h1>
    <dl class="facts">
      ${when.sameDay
        ? `<dt>Data</dt><dd>${esc(when.date)}</dd><dt>Godziny</dt><dd>${esc(when.time)} <span class="when">czas warszawski</span></dd>`
        : `<dt>Rozpoczęcie</dt><dd>${esc(when.date)} <span class="when">czas warszawski</span></dd><dt>Zakończenie</dt><dd>${esc(when.time)} <span class="when">czas warszawski</span></dd>`}
      <dt>Forma</dt><dd>${esc(FORMAT_LABELS[event.format])}</dd>
      <dt>Dla kogo</dt><dd>${esc(AUDIENCE_LABELS[event.audience])}</dd>
      <dt>Organizator</dt><dd>${esc(event.organizer)}</dd>
      ${location}
      ${online}
      ${registration}
      ${site}
    </dl>
    <div class="prose">${esc(event.description)}</div>
    <h2>Dodaj do kalendarza</h2>
    <div class="actions">
      <a class="button primary" href="${esc(google)}">Dodaj do Google Calendar</a>
      <a class="button primary" href="${esc(outlook)}">Dodaj do Outlook / Teams</a>
      <a class="button secondary" href="/wydarzenia/${esc(event.slug)}/wydarzenie.ics">Pobierz plik .ics</a>
    </div>
    <p class="when">Outlook otwiera formularz kalendarza Microsoft 365. Teams korzysta z tego samego kalendarza. Plik .ics działa w innych programach.</p>
  `;
  return layout({ title: `${event.title} — Kalendarz wydarzeń WTK`, body });
}

export function renderMessage(title, message) {
  return layout({ title, body: `<h1>${esc(title)}</h1><p>${esc(message)}</p><p><a href="/">Wróć do kalendarza</a></p>` });
}
