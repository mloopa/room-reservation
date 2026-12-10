import { AUDIENCE_LABELS, FORMAT_LABELS, STATUS_LABELS } from "./labels.mjs";
import { chip, esc, layout } from "./html.mjs";
import { clock, formatWhen, isoDate, utcToWarsawParts } from "./time.mjs";

const INFO = {
  zapisano: "Zapisano wydarzenie.",
  opublikowano: "Wydarzenie jest widoczne w kalendarzu.",
  wycofano: "Wydarzenie zostało wycofane z kalendarza.",
  usunieto: "Wydarzenie zostało usunięte.",
  kategoria: "Zapisano kategorię.",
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
  const body = `<h1>Logowanie</h1>
    <p>Panel jest przeznaczony dla osób prowadzących komunikację Wydziału.</p>
    ${alert}
    <form class="panel grid" method="post" action="/admin/login">
      <input type="hidden" name="csrf" value="${esc(csrf)}">
      <label class="span-2">Nazwa konta
        <input name="username" autocomplete="username" required maxlength="40">
      </label>
      <label class="span-2">Hasło
        <input name="password" type="password" autocomplete="current-password" required>
      </label>
      <button type="submit">Zaloguj</button>
    </form>`;
  return layout({ title: "Logowanie — kalendarz WTK", body, admin: true });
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
  const empty = events.length ? "" : `<p class="empty" role="status">Brak wydarzeń dla tych kryteriów.</p>`;
  const body = `<div class="toolbar">
      <h1>Wydarzenia</h1>
      <a class="button primary" href="/admin/wydarzenia/nowe">Nowe wydarzenie</a>
    </div>
    ${notice(info)}
    <form class="filters" method="get" action="/admin">
      <label class="search">Szukaj
        <input name="q" value="${esc(filters.q)}" maxlength="120">
      </label>
      <label>Status
        <select name="status">
          <option value="">Wszystkie</option>
          ${Object.entries(STATUS_LABELS)
            .map(
              ([value, label]) =>
                `<option value="${value}"${filters.status === value ? " selected" : ""}>${esc(label)}</option>`,
            )
            .join("")}
        </select>
      </label>
      <button type="submit">Filtruj</button>
      <a class="button secondary" href="/admin">Wyczyść</a>
      <a class="button secondary" href="/admin/kategorie">Kategorie</a>
    </form>
    <form method="post" action="/admin/logout">${logoutFields(filters.csrf)}<button class="button secondary" type="submit">Wyloguj</button></form>
    ${empty}
    <table class="admin-table">
      <thead><tr><th>Wydarzenie</th><th>Termin</th><th>Status</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>`;
  return layout({ title: "Wydarzenia — panel WTK", body, admin: true });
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
    organizer: event?.organizer || "Wydział Technologii Kosmicznych AGH",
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
    ? `<p>Obecna grafika: <img src="/admin/grafiki/${esc(event.image_name)}" alt="" style="max-width:240px;display:block"></p>
       <label><input type="checkbox" name="clear_image" value="1"> Usuń grafikę</label>`
    : "";
  const status = event ? `<p>Status: ${esc(STATUS_LABELS[event.status] || event.status)}</p>` : "";
  const action = event ? `/admin/wydarzenia/${esc(event.id)}` : "/admin/wydarzenia";
  const publish = event?.status === "published"
    ? ""
    : `<label><input type="checkbox" name="publish" value="1"> Opublikuj od razu</label>`;
  const extra = event
    ? `<div class="admin-actions">
        ${event.status === "published"
          ? `<form method="post" action="/admin/wydarzenia/${esc(event.id)}/wycofaj"><input type="hidden" name="csrf" value="${esc(csrf)}"><button class="button secondary" type="submit">Wycofaj z publikacji</button></form>`
          : `<form method="post" action="/admin/wydarzenia/${esc(event.id)}/publikuj"><input type="hidden" name="csrf" value="${esc(csrf)}"><button type="submit">Publikuj</button></form>`}
        <a class="button danger" href="/admin/wydarzenia/${esc(event.id)}/usun">Usuń</a>
        ${event.status === "published" ? `<a class="button secondary" href="/wydarzenia/${esc(event.slug)}">Podgląd publiczny</a>` : ""}
      </div>`
    : "";
  const body = `<h1>${event ? "Edycja wydarzenia" : "Nowe wydarzenie"}</h1>
    <p><a href="/admin">Wróć do listy</a></p>
    ${notice(info)}
    ${status}
    <form class="panel grid" method="post" action="${action}" enctype="multipart/form-data">
      <input type="hidden" name="csrf" value="${esc(csrf)}">
      <label class="span-2">Tytuł
        <input name="title" required maxlength="160" value="${esc(source.title)}"${described("title")}>
        ${fieldError(errors, "title")}
      </label>
      <label>Kategoria
        <select name="category_id" required${described("category_id")}>
          <option value="">Wybierz</option>
          ${categoryOptions}
        </select>
        ${fieldError(errors, "category_id")}
      </label>
      <label>Forma
        <select name="format" required${described("format")}>${options(FORMAT_LABELS, source.format)}</select>
        ${fieldError(errors, "format")}
      </label>
      <label>Data rozpoczęcia
        <input type="date" name="start_date" required value="${esc(source.start_date)}"${described("start")}>
        ${fieldError(errors, "start")}
      </label>
      <label>Godzina rozpoczęcia
        <input type="time" name="start_time" required value="${esc(source.start_time)}">
      </label>
      <label>Data zakończenia
        <input type="date" name="end_date" required value="${esc(source.end_date)}"${described("end")}>
        ${fieldError(errors, "end")}
      </label>
      <label>Godzina zakończenia
        <input type="time" name="end_time" required value="${esc(source.end_time)}">
      </label>
      <label>Grupa docelowa
        <select name="audience" required${described("audience")}>${options(AUDIENCE_LABELS, source.audience)}</select>
        ${fieldError(errors, "audience")}
      </label>
      <label>Organizator
        <input name="organizer" required maxlength="160" value="${esc(source.organizer)}"${described("organizer")}>
        ${fieldError(errors, "organizer")}
      </label>
      <label class="span-2">Lokalizacja
        <input name="location" maxlength="200" value="${esc(source.location)}"${described("location")}>
        ${fieldError(errors, "location")}
      </label>
      <label class="span-2">Link do spotkania online
        <input name="online_url" maxlength="500" value="${esc(source.online_url)}"${described("online_url")}>
        ${fieldError(errors, "online_url")}
      </label>
      <label>Link do rejestracji
        <input name="registration_url" maxlength="500" value="${esc(source.registration_url)}"${described("registration_url")}>
        ${fieldError(errors, "registration_url")}
      </label>
      <label>Strona wydarzenia
        <input name="event_url" maxlength="500" value="${esc(source.event_url)}"${described("event_url")}>
        ${fieldError(errors, "event_url")}
      </label>
      <label class="span-2">Opis
        <textarea name="description" required maxlength="8000"${described("description")}>${esc(source.description)}</textarea>
        ${fieldError(errors, "description")}
      </label>
      <label class="span-2">Grafika promocyjna (JPG, PNG lub WEBP, do 2 MB)
        <input type="file" name="image" accept="image/jpeg,image/png,image/webp">
        ${fieldError(errors, "image")}
      </label>
      ${image}
      ${publish}
      <button type="submit">Zapisz</button>
    </form>
    ${extra}`;
  return layout({ title: event ? "Edycja wydarzenia" : "Nowe wydarzenie", body, admin: true });
}

export function renderDelete(event, csrf) {
  const body = `<h1>Usunąć wydarzenie?</h1>
    <p>„${esc(event.title)}” zostanie trwale usunięte. Tej operacji nie można cofnąć.</p>
    <form method="post" action="/admin/wydarzenia/${esc(event.id)}/usun">
      <input type="hidden" name="csrf" value="${esc(csrf)}">
      <div class="actions">
        <button class="button danger" type="submit">Usuń wydarzenie</button>
        <a class="button secondary" href="/admin/wydarzenia/${esc(event.id)}">Anuluj</a>
      </div>
    </form>`;
  return layout({ title: "Usuwanie wydarzenia", body, admin: true });
}

export function renderCategories(categories, info, errors = {}, csrf) {
  const rows = categories
    .map(
      (category) => `<form method="post" action="/admin/kategorie/${esc(category.id)}" class="panel grid">
        <input type="hidden" name="csrf" value="${esc(csrf)}">
        <label>Nazwa
          <input name="name" required maxlength="80" value="${esc(category.name)}">
        </label>
        <label>Kolor
          <input name="color" type="color" value="${esc(category.color)}">
        </label>
        <button type="submit">Zapisz kategorię</button>
        <p class="meta">${chip(category.name, category.color)}</p>
      </form>`,
    )
    .join("");
  const alert = errors.form ? `<p class="alert" role="alert">${esc(errors.form)}</p>` : "";
  const body = `<h1>Kategorie</h1><p><a href="/admin">Wróć do listy</a></p>${notice(info)}${alert}${rows}`;
  return layout({ title: "Kategorie — panel WTK", body, admin: true });
}
