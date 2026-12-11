import { AUDIENCE_LABELS, FORMAT_LABELS, STATUS_LABELS } from "./labels.mjs";
import { chip, esc, layout } from "./html.mjs";
import { clock, formatWhen, isoDate, utcToWarsawParts } from "./time.mjs";

const INFO = {
  zapisano: "Event saved.",
  opublikowano: "The event is on the public calendar.",
  wycofano: "The event was withdrawn.",
  usunieto: "The event was deleted.",
  kategoria: "Category saved.",
};

function notice(code) {
  const text = INFO[code];
  return text ? `<p class="ok" role="status">${esc(text)}</p>` : "";
}

function fieldError(errors, name) {
  return errors?.[name] ? `<span class="error-text" id="${esc(name)}-error">${esc(errors[name])}</span>` : "";
}

export function renderLogin({ error = "", csrf }) {
  const alert = error ? `<p class="alert" role="alert">${esc(error)}</p>` : "";
  const body = `<h1>Sign in</h1>
    <p>This desk is for people who publish Faculty events.</p>
    ${alert}
    <form class="panel grid" method="post" action="/admin/login">
      <input type="hidden" name="csrf" value="${esc(csrf)}">
      <label class="span-2">Account
        <input name="username" autocomplete="username" required maxlength="40">
      </label>
      <label class="span-2">Password
        <input name="password" type="password" autocomplete="current-password" required>
      </label>
      <button type="submit">Sign in</button>
    </form>`;
  return layout({ title: "Sign in — event calendar", body, admin: true });
}

export function renderAdminList({ events, filters, info }) {
  const rows = events
    .map((event) => {
      const when = formatWhen(event.starts_at, event.ends_at);
      return `<tr>
        <td><a href="/admin/wydarzenia/${esc(event.id)}">${esc(event.title)}</a><br>${chip(event.category_name, event.category_color)}</td>
        <td>${esc(when.full)}</td>
        <td>${esc(STATUS_LABELS[event.status] || event.status)}</td>
      </tr>`;
    })
    .join("");
  const empty = events.length ? "" : `<p class="empty" role="status">No events match these filters.</p>`;
  const body = `<div class="toolbar">
      <h1>Events</h1>
      <a class="button primary" href="/admin/wydarzenia/nowe">New event</a>
    </div>
    ${notice(info)}
    <form class="filters" method="get" action="/admin">
      <label class="search">Search
        <input name="q" value="${esc(filters.q)}" maxlength="120">
      </label>
      <label>Status
        <select name="status">
          <option value="">All</option>
          ${Object.entries(STATUS_LABELS)
            .map(
              ([value, label]) =>
                `<option value="${value}"${filters.status === value ? " selected" : ""}>${esc(label)}</option>`,
            )
            .join("")}
        </select>
      </label>
      <button type="submit">Apply</button>
      <a class="button secondary" href="/admin">Clear</a>
      <a class="button secondary" href="/admin/kategorie">Categories</a>
    </form>
    <form method="post" action="/admin/logout">${logoutFields(filters.csrf)}<button class="button secondary" type="submit">Sign out</button></form>
    ${empty}
    <table class="admin-table">
      <thead><tr><th>Event</th><th>When</th><th>Status</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>`;
  return layout({ title: "Events — calendar desk", body, admin: true });
}

function logoutFields(csrf) {
  return `<input type="hidden" name="csrf" value="${esc(csrf)}">`;
}

function momentFields(iso) {
  if (!iso) return { date: "", time: "" };
  const parts = utcToWarsawParts(Date.parse(iso));
  return { date: isoDate(parts), time: clock(parts) };
}

export function renderEventForm({ categories, event = null, values = null, errors = {}, csrf, info = "" }) {
  const source = values || {
    title: event?.title || "",
    category_id: event?.category_id || "",
    start_date: momentFields(event?.starts_at).date,
    start_time: momentFields(event?.starts_at).time,
    end_date: momentFields(event?.ends_at).date,
    end_time: momentFields(event?.ends_at).time,
    format: event?.format || "stationary",
    audience: event?.audience || "everyone",
    location: event?.location || "",
    online_url: event?.online_url || "",
    registration_url: event?.registration_url || "",
    event_url: event?.event_url || "",
    organizer: event?.organizer || "Faculty of Space Technologies, AGH University of Krakow",
    description: event?.description || "",
  };
  const options = (map, selected) =>
    Object.entries(map)
      .map(([value, label]) => `<option value="${value}"${selected === value ? " selected" : ""}>${esc(label)}</option>`)
      .join("");
  const categoryOptions = categories
    .map(
      (category) =>
        `<option value="${esc(category.id)}"${source.category_id === category.id ? " selected" : ""}>${esc(category.name)}</option>`,
    )
    .join("");
  const described = (name) => (errors[name] ? ` aria-invalid="true" aria-describedby="${name}-error"` : "");
  const image = event?.image_name
    ? `<p>Current image: <img src="/admin/grafiki/${esc(event.image_name)}" alt="" style="max-width:240px;display:block"></p>
       <label><input type="checkbox" name="clear_image" value="1"> Remove image</label>`
    : "";
  const status = event ? `<p>Status: ${esc(STATUS_LABELS[event.status] || event.status)}</p>` : "";
  const action = event ? `/admin/wydarzenia/${esc(event.id)}` : "/admin/wydarzenia";
  const publish = event?.status === "published"
    ? ""
    : `<label><input type="checkbox" name="publish" value="1"> Publish now</label>`;
  const extra = event
    ? `<div class="admin-actions">
        ${event.status === "published"
          ? `<form method="post" action="/admin/wydarzenia/${esc(event.id)}/wycofaj"><input type="hidden" name="csrf" value="${esc(csrf)}"><button class="button secondary" type="submit">Withdraw</button></form>`
          : `<form method="post" action="/admin/wydarzenia/${esc(event.id)}/publikuj"><input type="hidden" name="csrf" value="${esc(csrf)}"><button type="submit">Publish</button></form>`}
        <a class="button danger" href="/admin/wydarzenia/${esc(event.id)}/usun">Delete</a>
        ${event.status === "published" ? `<a class="button secondary" href="/wydarzenia/${esc(event.slug)}">Public page</a>` : ""}
      </div>`
    : "";
  const body = `<h1>${event ? "Edit event" : "New event"}</h1>
    <p><a href="/admin">Back to the list</a></p>
    ${notice(info)}
    ${status}
    <form class="panel grid" method="post" action="${action}" enctype="multipart/form-data">
      <input type="hidden" name="csrf" value="${esc(csrf)}">
      <label class="span-2">Title
        <input name="title" required maxlength="160" value="${esc(source.title)}"${described("title")}>
        ${fieldError(errors, "title")}
      </label>
      <label>Category
        <select name="category_id" required${described("category_id")}>
          <option value="">Choose</option>
          ${categoryOptions}
        </select>
        ${fieldError(errors, "category_id")}
      </label>
      <label>Format
        <select name="format" required${described("format")}>${options(FORMAT_LABELS, source.format)}</select>
        ${fieldError(errors, "format")}
      </label>
      <label>Start date
        <input type="date" name="start_date" required value="${esc(source.start_date)}"${described("start")}>
        ${fieldError(errors, "start")}
      </label>
      <label>Start time
        <input type="time" name="start_time" required value="${esc(source.start_time)}">
      </label>
      <label>End date
        <input type="date" name="end_date" required value="${esc(source.end_date)}"${described("end")}>
        ${fieldError(errors, "end")}
      </label>
      <label>End time
        <input type="time" name="end_time" required value="${esc(source.end_time)}">
      </label>
      <label>Audience
        <select name="audience" required${described("audience")}>${options(AUDIENCE_LABELS, source.audience)}</select>
        ${fieldError(errors, "audience")}
      </label>
      <label>Organiser
        <input name="organizer" required maxlength="160" value="${esc(source.organizer)}"${described("organizer")}>
        ${fieldError(errors, "organizer")}
      </label>
      <label class="span-2">Location
        <input name="location" maxlength="200" value="${esc(source.location)}"${described("location")}>
        ${fieldError(errors, "location")}
      </label>
      <label class="span-2">Online meeting link
        <input name="online_url" maxlength="500" value="${esc(source.online_url)}"${described("online_url")}>
        ${fieldError(errors, "online_url")}
      </label>
      <label>Registration link
        <input name="registration_url" maxlength="500" value="${esc(source.registration_url)}"${described("registration_url")}>
        ${fieldError(errors, "registration_url")}
      </label>
      <label>Event website
        <input name="event_url" maxlength="500" value="${esc(source.event_url)}"${described("event_url")}>
        ${fieldError(errors, "event_url")}
      </label>
      <label class="span-2">Description
        <textarea name="description" required maxlength="8000"${described("description")}>${esc(source.description)}</textarea>
        ${fieldError(errors, "description")}
      </label>
      <label class="span-2">Promotional image (JPG, PNG, or WEBP, up to 2 MB)
        <input type="file" name="image" accept="image/jpeg,image/png,image/webp">
        ${fieldError(errors, "image")}
      </label>
      ${image}
      ${publish}
      <button type="submit">Save</button>
    </form>
    ${extra}`;
  return layout({ title: event ? "Edit event" : "New event", body, admin: true });
}

export function renderDelete(event, csrf) {
  const body = `<h1>Delete this event?</h1>
    <p>“${esc(event.title)}” will be removed permanently.</p>
    <form method="post" action="/admin/wydarzenia/${esc(event.id)}/usun">
      <input type="hidden" name="csrf" value="${esc(csrf)}">
      <div class="actions">
        <button class="button danger" type="submit">Delete event</button>
        <a class="button secondary" href="/admin/wydarzenia/${esc(event.id)}">Cancel</a>
      </div>
    </form>`;
  return layout({ title: "Delete event", body, admin: true });
}

export function renderCategories(categories, info, errors = {}, csrf) {
  const rows = categories
    .map(
      (category) => `<form method="post" action="/admin/kategorie/${esc(category.id)}" class="panel grid">
        <input type="hidden" name="csrf" value="${esc(csrf)}">
        <label>Name
          <input name="name" required maxlength="80" value="${esc(category.name)}">
        </label>
        <label>Colour
          <input name="color" type="color" value="${esc(category.color)}">
        </label>
        <button type="submit">Save category</button>
        <p class="meta">${chip(category.name, category.color)}</p>
      </form>`,
    )
    .join("");
  const alert = errors.form ? `<p class="alert" role="alert">${esc(errors.form)}</p>` : "";
  const body = `<h1>Categories</h1><p><a href="/admin">Back to the list</a></p>${notice(info)}${alert}${rows}`;
  return layout({ title: "Categories — calendar desk", body, admin: true });
}
