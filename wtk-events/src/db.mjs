import { mkdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { CATEGORY_PREVIOUS, CATEGORY_SEED, slugify } from "./labels.mjs";
import { warsawLocalToUtc } from "./time.mjs";

const FAR_FUTURE = "9999-12-31T00:00:00.000Z";
const FAR_PAST = "1970-01-01T00:00:00.000Z";

export function openDatabase(dataDir) {
  mkdirSync(dataDir, { recursive: true });
  const db = new DatabaseSync(`${dataDir}/events.db`);
  db.exec("pragma journal_mode = WAL");
  db.exec("pragma foreign_keys = ON");
  db.exec("pragma busy_timeout = 5000");
  migrate(db);
  alignCatalog(db);
  return db;
}

function migrate(db) {
  db.exec("create table if not exists schema_version (version integer not null)");
  const row = db.prepare("select version from schema_version").get();
  if (row) return;
  db.exec("begin");
  try {
    db.exec(`
      create table categories (
        id text primary key,
        name text not null,
        color text not null,
        sort_order integer not null
      );
      create table events (
        id text primary key,
        slug text not null unique,
        title text not null,
        description text not null,
        category_id text not null references categories(id),
        starts_at text not null,
        ends_at text not null,
        format text not null check (format in ('stationary', 'online', 'hybrid')),
        audience text not null check (audience in ('students', 'doctoral', 'everyone')),
        location text not null default '',
        online_url text not null default '',
        registration_url text not null default '',
        event_url text not null default '',
        organizer text not null,
        image_name text not null default '',
        status text not null check (status in ('draft', 'published', 'withdrawn')),
        created_at text not null,
        updated_at text not null
      );
      create index events_window on events (status, starts_at, ends_at);
      create table admins (
        id text primary key,
        username text not null unique,
        salt text not null,
        password_hash text not null,
        created_at text not null
      );
      create table sessions (
        token_hash text primary key,
        admin_id text not null references admins(id),
        csrf text not null,
        expires_at text not null
      );
      create table login_attempts (
        id integer primary key autoincrement,
        ip text not null,
        at text not null
      );
    `);
    const insertCategory = db.prepare(
      "insert into categories (id, name, color, sort_order) values (?, ?, ?, ?)",
    );
    for (const category of CATEGORY_SEED) insertCategory.run(...category);
    seedExample(db);
    db.prepare("insert into schema_version (version) values (1)").run();
    db.exec("commit");
  } catch (error) {
    db.exec("rollback");
    throw error;
  }
}

function seedExample(db) {
  const start = warsawLocalToUtc(2027, 1, 15, 14, 0);
  const end = warsawLocalToUtc(2027, 1, 15, 15, 0);
  const now = new Date().toISOString();
  db.prepare(
    `insert into events (
      id, slug, title, description, category_id, starts_at, ends_at, format, audience,
      location, online_url, registration_url, event_url, organizer, image_name, status,
      created_at, updated_at
    ) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', '', '', ?, '', 'draft', ?, ?)`,
  ).run(
    "11111111-1111-4111-8111-111111111111",
    "space-seminar-space-biotechnology",
    "Space Seminar: Space Biotechnology",
    "A seminar on space biotechnology. Test example — this is not an announcement of a real Faculty event.",
    "space-seminars",
    start.toISOString(),
    end.toISOString(),
    "stationary",
    "everyone",
    "AGH University of Krakow",
    "Faculty of Space Technologies, AGH University of Krakow",
    now,
    now,
  );
}

const EXAMPLE_ID = "11111111-1111-4111-8111-111111111111";
const OLD_EXAMPLE_DESCRIPTION =
  "Seminarium o biotechnologii kosmicznej. Przykład testowy — to nie jest ogłoszenie rzeczywistego wydarzenia Wydziału.";
const NEW_EXAMPLE_DESCRIPTION =
  "A seminar on space biotechnology. Test example — this is not an announcement of a real Faculty event.";
const OLD_ORGANIZER = "Wydział Technologii Kosmicznych AGH";
const NEW_ORGANIZER = "Faculty of Space Technologies, AGH University of Krakow";

function alignCatalog(db) {
  const read = db.prepare("select name, color from categories where id = ?");
  const write = db.prepare("update categories set name = ?, color = ? where id = ?");
  for (const [id, name, color] of CATEGORY_SEED) {
    const row = read.get(id);
    const previous = CATEGORY_PREVIOUS[id];
    if (!row || !previous) continue;
    const nextName = previous.names.includes(row.name) ? name : row.name;
    const nextColor = row.color.toLowerCase() === previous.color.toLowerCase() ? color : row.color;
    if (nextName !== row.name || nextColor.toLowerCase() !== row.color.toLowerCase()) write.run(nextName, nextColor, id);
  }
  db.prepare("update events set description = ? where id = ? and description = ?").run(
    NEW_EXAMPLE_DESCRIPTION,
    EXAMPLE_ID,
    OLD_EXAMPLE_DESCRIPTION,
  );
  db.prepare("update events set organizer = ? where id = ? and organizer = ?").run(NEW_ORGANIZER, EXAMPLE_ID, OLD_ORGANIZER);
}

const EVENT_COLUMNS = `e.id, e.slug, e.title, e.description, e.category_id, e.starts_at, e.ends_at,
  e.format, e.audience, e.location, e.online_url, e.registration_url, e.event_url,
  e.organizer, e.image_name, e.status, e.created_at, e.updated_at,
  c.name as category_name, c.color as category_color`;

export function categories(db) {
  return db.prepare("select id, name, color, sort_order from categories order by sort_order, name").all();
}

export function categoryById(db, id) {
  return db.prepare("select id, name, color from categories where id = ?").get(id);
}

export function updateCategory(db, id, name, color) {
  return db.prepare("update categories set name = ?, color = ? where id = ?").run(name, color, id);
}

function matchesQuery(event, query) {
  if (!query) return true;
  const haystack = `${event.title}\n${event.description}`.toLocaleLowerCase("pl");
  return haystack.includes(query.toLocaleLowerCase("pl"));
}

export function publicEvents(db, filter) {
  const rows = db
    .prepare(
      `select ${EVENT_COLUMNS}
       from events e join categories c on c.id = e.category_id
       where e.status = 'published' and e.starts_at < ? and e.ends_at > ?
       order by e.starts_at asc`,
    )
    .all(filter.rangeEnd || FAR_FUTURE, filter.rangeStart || FAR_PAST);
  return rows.filter((event) => {
    if (filter.categories?.length && !filter.categories.includes(event.category_id)) return false;
    if (filter.format && event.format !== filter.format) return false;
    if (filter.audience && event.audience !== filter.audience) return false;
    return matchesQuery(event, filter.q);
  });
}

export function publishedBySlug(db, slug) {
  return db
    .prepare(
      `select ${EVENT_COLUMNS}
       from events e join categories c on c.id = e.category_id
       where e.slug = ? and e.status = 'published'`,
    )
    .get(slug);
}

export function eventById(db, id) {
  return db
    .prepare(
      `select ${EVENT_COLUMNS}
       from events e join categories c on c.id = e.category_id
       where e.id = ?`,
    )
    .get(id);
}

export function adminEvents(db, filter) {
  const params = [];
  let sql = `select ${EVENT_COLUMNS} from events e join categories c on c.id = e.category_id where 1 = 1`;
  if (filter.status) {
    sql += " and e.status = ?";
    params.push(filter.status);
  }
  sql += " order by e.starts_at desc";
  return db
    .prepare(sql)
    .all(...params)
    .filter((event) => matchesQuery(event, filter.q));
}

export function uniqueSlug(db, title, ignoreId = "") {
  const base = slugify(title);
  let slug = base;
  let suffix = 2;
  while (true) {
    const row = db.prepare("select id from events where slug = ?").get(slug);
    if (!row || row.id === ignoreId) return slug;
    slug = `${base}-${suffix}`;
    suffix += 1;
  }
}

export function insertEvent(db, event) {
  db.prepare(
    `insert into events (
      id, slug, title, description, category_id, starts_at, ends_at, format, audience,
      location, online_url, registration_url, event_url, organizer, image_name, status,
      created_at, updated_at
    ) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    event.id,
    event.slug,
    event.title,
    event.description,
    event.categoryId,
    event.startsAt,
    event.endsAt,
    event.format,
    event.audience,
    event.location,
    event.onlineUrl,
    event.registrationUrl,
    event.eventUrl,
    event.organizer,
    event.imageName,
    event.status,
    event.now,
    event.now,
  );
}

export function updateEvent(db, event) {
  db.prepare(
    `update events set
      title = ?, description = ?, category_id = ?, starts_at = ?, ends_at = ?, format = ?,
      audience = ?, location = ?, online_url = ?, registration_url = ?, event_url = ?,
      organizer = ?, image_name = ?, updated_at = ?
     where id = ?`,
  ).run(
    event.title,
    event.description,
    event.categoryId,
    event.startsAt,
    event.endsAt,
    event.format,
    event.audience,
    event.location,
    event.onlineUrl,
    event.registrationUrl,
    event.eventUrl,
    event.organizer,
    event.imageName,
    event.now,
    event.id,
  );
}

export function setStatus(db, id, status) {
  return db
    .prepare("update events set status = ?, updated_at = ? where id = ?")
    .run(status, new Date().toISOString(), id);
}

export function deleteEvent(db, id) {
  return db.prepare("delete from events where id = ?").run(id);
}

export function publishedImage(db, name) {
  return db.prepare("select 1 as ok from events where image_name = ? and status = 'published'").get(name);
}

export function anyImage(db, name) {
  return db.prepare("select 1 as ok from events where image_name = ?").get(name);
}
