import { randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { createServer } from "node:http";
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  clearLoginFailures,
  createSession,
  csrfMatches,
  destroySession,
  loginBlocked,
  newLoginCsrf,
  noteLoginFailure,
  readSession,
  verifyAdmin,
} from "./auth.mjs";
import { buildFeed, buildIcs } from "./calendar.mjs";
import {
  anyImage,
  categories,
  deleteEvent,
  eventById,
  insertEvent,
  openDatabase,
  publicEvents,
  publishedBySlug,
  publishedImage,
  setStatus,
  uniqueSlug,
  updateCategory,
  updateEvent,
  adminEvents,
} from "./db.mjs";
import { AUDIENCES, FORMATS } from "./labels.mjs";
import { parseMultipart, parseUrlEncoded } from "./multipart.mjs";
import {
  renderAdminList,
  renderCategories,
  renderDelete,
  renderEventForm,
  renderLogin,
} from "./admin-pages.mjs";
import { renderEvent, renderHome, renderMessage } from "./public-pages.mjs";
import { dayBounds, monthBounds, parseDay, utcToWarsawParts } from "./time.mjs";
import { inspectImage, parseCategoryFields, parseEventFields } from "./validate.mjs";

const FAR_FUTURE = "9999-12-31T00:00:00.000Z";
const BODY_LIMIT = 3 * 1024 * 1024;
const IMAGE_TYPES = { png: "image/png", jpg: "image/jpeg", webp: "image/webp" };
const MARK_PATH = join(dirname(fileURLToPath(import.meta.url)), "../public/mark.png");

function tokensEqual(leftValue, rightValue) {
  const left = Buffer.from(String(leftValue || ""));
  const right = Buffer.from(String(rightValue || ""));
  return left.length > 0 && left.length === right.length && timingSafeEqual(left, right);
}

function readCookies(req) {
  const out = {};
  for (const part of String(req.headers.cookie || "").split(";")) {
    const index = part.indexOf("=");
    if (index === -1) continue;
    try {
      out[part.slice(0, index).trim()] = decodeURIComponent(part.slice(index + 1).trim());
    } catch {
      out[part.slice(0, index).trim()] = "";
    }
  }
  return out;
}

function cookie(name, value, { secure, maxAge, httpOnly = true }) {
  const parts = [`${name}=${encodeURIComponent(value)}`, "Path=/", "SameSite=Lax", `Max-Age=${maxAge}`];
  if (httpOnly) parts.push("HttpOnly");
  if (secure) parts.push("Secure");
  return parts.join("; ");
}

function securityHeaders(extra = {}) {
  return {
    "x-content-type-options": "nosniff",
    "referrer-policy": "strict-origin-when-cross-origin",
    "x-frame-options": "DENY",
    "content-security-policy":
      "default-src 'self'; img-src 'self'; style-src 'self' 'unsafe-inline'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
    "cache-control": "no-store",
    ...extra,
  };
}

function send(res, status, body, headers = {}) {
  const data = Buffer.isBuffer(body) ? body : Buffer.from(body);
  res.writeHead(status, securityHeaders({ "content-type": "text/html; charset=utf-8", "content-length": data.length, ...headers }));
  res.end(data);
}

function redirect(res, location, cookies = []) {
  const headers = securityHeaders({ location });
  if (cookies.length) headers["set-cookie"] = cookies;
  res.writeHead(303, headers);
  res.end();
}

function crossSite(req) {
  const site = req.headers["sec-fetch-site"];
  return Boolean(site && site !== "same-origin" && site !== "none");
}

function readBody(req) {
  return new Promise((resolvePromise, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > BODY_LIMIT) {
        reject(Object.assign(new Error("too big"), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolvePromise(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

function clientKeys(req) {
  const socket = req.socket.remoteAddress || "unknown";
  const header = req.headers["x-forwarded-for"];
  let forwarded = "";
  if (typeof header === "string") {
    const first = header.split(",")[0].trim();
    if (/^[0-9a-fA-F:.]{3,64}$/.test(first)) forwarded = first;
  }
  return { socket: `sock:${socket}`, forwarded: forwarded ? `xff:${forwarded}` : "" };
}

function filtersFrom(url, categoryRows, now) {
  const today = utcToWarsawParts(now);
  const defaultMonth = `${today.year}-${String(today.month).padStart(2, "0")}`;
  const monthValue = url.searchParams.get("month") || "";
  const monthMatch = /^(\d{4})-(\d{2})$/.exec(monthValue);
  const monthNumber = monthMatch ? Number(monthMatch[2]) : 0;
  const month = monthMatch && monthNumber >= 1 && monthNumber <= 12 ? monthValue : defaultMonth;
  const [year, monthIndex] = month.split("-").map(Number);
  const view = url.searchParams.get("view") === "list" ? "list" : "month";
  const fromValue = url.searchParams.get("from") || "";
  const toValue = url.searchParams.get("to") || "";
  const from = parseDay(fromValue) ? fromValue : "";
  const to = parseDay(toValue) ? toValue : "";
  const known = new Set(categoryRows.map((category) => category.id));
  const selected = [...new Set(url.searchParams.getAll("category").filter((id) => known.has(id)))];
  const formatValue = url.searchParams.get("format") || "";
  const audienceValue = url.searchParams.get("audience") || "";
  const format = FORMATS.includes(formatValue) ? formatValue : "";
  const audience = AUDIENCES.includes(audienceValue) ? audienceValue : "";
  const q = (url.searchParams.get("q") || "").trim().slice(0, 120);
  let rangeStart = "";
  let rangeEnd = "";
  if (view === "month") {
    const bounds = monthBounds(year, monthIndex);
    rangeStart = bounds.start;
    rangeEnd = bounds.end;
  }
  if (from) {
    const start = dayBounds(from).start;
    if (!rangeStart || start > rangeStart) rangeStart = start;
  }
  if (to) {
    const end = dayBounds(to).end;
    if (!rangeEnd || end < rangeEnd) rangeEnd = end;
  }
  if (view === "list" && !from && !to) {
    rangeStart = new Date(now).toISOString();
    rangeEnd = FAR_FUTURE;
  }
  if (!rangeStart) rangeStart = "1970-01-01T00:00:00.000Z";
  if (!rangeEnd) rangeEnd = FAR_FUTURE;
  return { view, month, q, categories: selected, format, audience, from, to, rangeStart, rangeEnd };
}

function safeUpload(uploads, name) {
  if (!/^[a-f0-9]{32}\.(png|jpg|webp)$/.test(name)) return null;
  const path = resolve(uploads, name);
  if (!path.startsWith(resolve(uploads))) return null;
  return path;
}

export async function start(options = {}) {
  const dataDir = options.dataDir || process.env.DATA_DIR || "./data";
  const uploads = join(dataDir, "uploads");
  mkdirSync(uploads, { recursive: true });
  const db = openDatabase(dataDir);
  const secure = options.secure ?? process.env.COOKIE_SECURE === "1";
  const baseUrl = String(options.baseUrl || process.env.APP_BASE_URL || "").replace(/\/$/, "");
  const host = options.host || process.env.HOST || "::";
  const port = options.port ?? Number(process.env.PORT || 3851);

  async function handle(req, res) {
    const url = new URL(req.url || "/", "http://localhost");
    const path = decodeURIComponent(url.pathname);
    if (path !== "/" && path.endsWith("/")) {
      redirect(res, path.slice(0, -1) + url.search);
      return;
    }
    const cookies = readCookies(req);
    const session = readSession(db, cookies.wtk_session || "");
    const method = req.method || "GET";
    if (method === "GET" && path === "/mark.png") {
      send(res, 200, readFileSync(MARK_PATH), { "content-type": "image/png", "cache-control": "public, max-age=86400" });
      return;
    }
    if (method === "POST" && crossSite(req)) {
      send(res, 403, renderMessage("Request rejected", "Refresh the page and try again."));
      return;
    }

    if (method === "GET" && path === "/") {
      const now = Date.now();
      const categoryRows = categories(db);
      const filters = filtersFrom(url, categoryRows, now);
      const events = publicEvents(db, filters);
      const origin = baseUrl || `${secure ? "https" : "http"}://${req.headers.host}`;
      send(res, 200, renderHome({ filters, categories: categoryRows, events, now, origin }));
      return;
    }

    const eventPage = /^\/wydarzenia\/([a-z0-9-]{1,100})$/.exec(path);
    if (method === "GET" && eventPage) {
      const event = publishedBySlug(db, eventPage[1]);
      if (!event) {
        send(res, 404, renderMessage("Event not found", "This event is not published."));
        return;
      }
      const origin = baseUrl || `${secure ? "https" : "http"}://${req.headers.host}`;
      send(res, 200, renderEvent(event, `${origin}/wydarzenia/${event.slug}`, Date.now()));
      return;
    }

    if (method === "GET" && path === "/calendar.ics") {
      const origin = baseUrl || `${secure ? "https" : "http"}://${req.headers.host}`;
      const feedEvents = publicEvents(db, {
        rangeStart: new Date().toISOString(),
        rangeEnd: FAR_FUTURE,
        categories: [],
      });
      send(res, 200, buildFeed(feedEvents, origin), {
        "content-type": "text/calendar; charset=utf-8",
        "content-disposition": 'attachment; filename="wtk-events.ics"',
      });
      return;
    }

    const icalPage = /^\/wydarzenia\/([a-z0-9-]{1,100})\/ical$/.exec(path);
    if (method === "GET" && icalPage) {
      const event = publishedBySlug(db, icalPage[1]);
      if (!event) {
        send(res, 404, "Event not found.\n", { "content-type": "text/plain; charset=utf-8" });
        return;
      }
      const origin = baseUrl || `${secure ? "https" : "http"}://${req.headers.host}`;
      send(res, 200, buildIcs(event, `${origin}/wydarzenia/${event.slug}`), {
        "content-type": "text/calendar; charset=utf-8",
        "content-disposition": `inline; filename="${event.slug}.ics"`,
      });
      return;
    }

    const icsPage = /^\/wydarzenia\/([a-z0-9-]{1,100})\/wydarzenie\.ics$/.exec(path);
    if (method === "GET" && icsPage) {
      const event = publishedBySlug(db, icsPage[1]);
      if (!event) {
        send(res, 404, "Event not found.\n", { "content-type": "text/plain; charset=utf-8" });
        return;
      }
      const origin = baseUrl || `${secure ? "https" : "http"}://${req.headers.host}`;
      const body = buildIcs(event, `${origin}/wydarzenia/${event.slug}`);
      send(res, 200, body, {
        "content-type": "text/calendar; charset=utf-8",
        "content-disposition": `attachment; filename="${event.slug}.ics"`,
      });
      return;
    }

    const imagePage = /^\/grafiki\/([a-f0-9]{32}\.(?:png|jpg|webp))$/.exec(path);
    if (method === "GET" && imagePage) {
      if (!publishedImage(db, imagePage[1])) {
        send(res, 404, renderMessage("Image not found", "This image is not public."));
        return;
      }
      sendFile(res, uploads, imagePage[1]);
      return;
    }

    if (path === "/admin" && method === "GET") {
      if (!session) {
        const csrf = newLoginCsrf();
        send(res, 200, renderLogin({ csrf }), {
          "set-cookie": cookie("wtk_login", csrf, { secure, maxAge: 3600 }),
        });
        return;
      }
      const status = ["draft", "published", "withdrawn"].includes(url.searchParams.get("status"))
        ? url.searchParams.get("status")
        : "";
      const q = (url.searchParams.get("q") || "").trim().slice(0, 120);
      send(
        res,
        200,
        renderAdminList({
          events: adminEvents(db, { status, q }),
          filters: { status, q, csrf: session.csrf },
          info: url.searchParams.get("info") || "",
        }),
      );
      return;
    }

    if (path === "/admin/login" && method === "POST") {
      const fields = parseUrlEncoded(await readBody(req));
      if (!tokensEqual(cookies.wtk_login, fields.csrf)) {
        const csrf = newLoginCsrf();
        send(res, 403, renderLogin({ error: "Refresh the page and sign in again.", csrf }), {
          "set-cookie": cookie("wtk_login", csrf, { secure, maxAge: 3600 }),
        });
        return;
      }
      const keys = clientKeys(req);
      const blocked =
        loginBlocked(db, keys.socket, keys.forwarded ? 40 : 8) ||
        (keys.forwarded && loginBlocked(db, keys.forwarded, 8));
      if (blocked) {
        send(res, 429, renderLogin({ error: "Too many attempts. Try again later.", csrf: cookies.wtk_login }));
        return;
      }
      const adminId = verifyAdmin(db, fields.username, fields.password);
      if (!adminId) {
        noteLoginFailure(db, keys.socket);
        if (keys.forwarded) noteLoginFailure(db, keys.forwarded);
        send(res, 401, renderLogin({ error: "Unknown account or password.", csrf: cookies.wtk_login }));
        return;
      }
      clearLoginFailures(db, keys.socket);
      if (keys.forwarded) clearLoginFailures(db, keys.forwarded);
      const created = createSession(db, adminId);
      redirect(res, "/admin", [
        cookie("wtk_session", created.token, { secure, maxAge: 12 * 60 * 60 }),
        cookie("wtk_login", "", { secure, maxAge: 0 }),
      ]);
      return;
    }

    if (path === "/admin/logout" && method === "POST") {
      if (!session || !csrfMatches(session, parseUrlEncoded(await readBody(req)).csrf)) {
        send(res, 403, renderMessage("Request rejected", "Refresh the page and try again."));
        return;
      }
      destroySession(db, cookies.wtk_session);
      redirect(res, "/admin", [cookie("wtk_session", "", { secure, maxAge: 0 })]);
      return;
    }

    if (path.startsWith("/admin") && !session) {
      redirect(res, "/admin");
      return;
    }

    if (path === "/admin/wydarzenia/nowe" && method === "GET") {
      send(res, 200, renderEventForm({ categories: categories(db), csrf: session.csrf }));
      return;
    }

    if (path === "/admin/wydarzenia" && method === "POST") {
      await saveEvent(req, res, null, session);
      return;
    }

    const adminEvent = /^\/admin\/wydarzenia\/([0-9a-f-]{36})$/.exec(path);
    if (adminEvent && method === "GET") {
      const event = eventById(db, adminEvent[1]);
      if (!event) {
        send(res, 404, renderMessage("Event not found", "This event does not exist."));
        return;
      }
      send(
        res,
        200,
        renderEventForm({
          categories: categories(db),
          event,
          csrf: session.csrf,
          info: url.searchParams.get("info") || "",
        }),
      );
      return;
    }
    if (adminEvent && method === "POST") {
      const event = eventById(db, adminEvent[1]);
      if (!event) {
        send(res, 404, renderMessage("Event not found", "This event does not exist."));
        return;
      }
      await saveEvent(req, res, event, session);
      return;
    }

    const publish = /^\/admin\/wydarzenia\/([0-9a-f-]{36})\/publikuj$/.exec(path);
    const withdraw = /^\/admin\/wydarzenia\/([0-9a-f-]{36})\/wycofaj$/.exec(path);
    if ((publish || withdraw) && method === "POST") {
      const id = (publish || withdraw)[1];
      const fields = parseUrlEncoded(await readBody(req));
      if (!csrfMatches(session, fields.csrf)) {
        send(res, 403, renderMessage("Request rejected", "Refresh the page and try again."));
        return;
      }
      const event = eventById(db, id);
      if (!event) {
        send(res, 404, renderMessage("Event not found", "This event does not exist."));
        return;
      }
      setStatus(db, id, publish ? "published" : "withdrawn");
      redirect(res, `/admin/wydarzenia/${id}?info=${publish ? "opublikowano" : "wycofano"}`);
      return;
    }

    const remove = /^\/admin\/wydarzenia\/([0-9a-f-]{36})\/usun$/.exec(path);
    if (remove && method === "GET") {
      const event = eventById(db, remove[1]);
      if (!event) {
        send(res, 404, renderMessage("Event not found", "This event does not exist."));
        return;
      }
      send(res, 200, renderDelete(event, session.csrf));
      return;
    }
    if (remove && method === "POST") {
      const fields = parseUrlEncoded(await readBody(req));
      if (!csrfMatches(session, fields.csrf)) {
        send(res, 403, renderMessage("Request rejected", "Refresh the page and try again."));
        return;
      }
      const event = eventById(db, remove[1]);
      if (!event) {
        send(res, 404, renderMessage("Event not found", "This event does not exist."));
        return;
      }
      deleteEvent(db, event.id);
      if (event.image_name) removeFile(uploads, event.image_name);
      redirect(res, "/admin?info=usunieto");
      return;
    }

    const categoryPost = /^\/admin\/kategorie\/([a-z0-9-]{1,40})$/.exec(path);
    if (path === "/admin/kategorie" && method === "GET") {
      send(
        res,
        200,
        renderCategories(categories(db), url.searchParams.get("info") || "", {}, session.csrf),
      );
      return;
    }
    if (categoryPost && method === "POST") {
      const fields = parseUrlEncoded(await readBody(req));
      if (!csrfMatches(session, fields.csrf)) {
        send(res, 403, renderMessage("Request rejected", "Refresh the page and try again."));
        return;
      }
      const parsed = parseCategoryFields(fields);
      if (!parsed.ok || !updateCategory(db, categoryPost[1], parsed.value.name, parsed.value.color).changes) {
        send(
          res,
          400,
          renderCategories(categories(db), "", { form: "Could not save the category." }, session.csrf),
        );
        return;
      }
      redirect(res, "/admin/kategorie?info=kategoria");
      return;
    }

    const adminImage = /^\/admin\/grafiki\/([a-f0-9]{32}\.(?:png|jpg|webp))$/.exec(path);
    if (adminImage && method === "GET") {
      if (!anyImage(db, adminImage[1])) {
        send(res, 404, renderMessage("Image not found", "This image does not exist."));
        return;
      }
      sendFile(res, uploads, adminImage[1]);
      return;
    }

    send(res, 404, renderMessage("Page not found", "This address does not exist."));
  }

  async function saveEvent(req, res, existing, session) {
    let body;
    try {
      body = await readBody(req);
    } catch (error) {
      if (error.status === 413) {
        send(res, 413, renderMessage("File is too large", "An image can be at most 2 MB."));
        return;
      }
      throw error;
    }
    const parsed = parseMultipart(body, req.headers["content-type"] || "");
    if (!parsed || !csrfMatches(session, parsed.fields.csrf)) {
      send(res, 403, renderMessage("Request rejected", "Refresh the page and try again."));
      return;
    }
    const categoryRows = categories(db);
    const result = parseEventFields(parsed.fields, categoryRows);
    const image = inspectImage(parsed.files.image);
    if (!image.ok) result.errors.image = image.error;
    else if (image.image && !result.ok) {
      result.errors.image = "The image was not saved because the form has errors. Choose the file again.";
    }
    if (!result.ok || !image.ok) {
      send(
        res,
        400,
        renderEventForm({
          categories: categoryRows,
          event: existing,
          values: parsed.fields,
          errors: result.errors,
          csrf: session.csrf,
        }),
      );
      return;
    }
    let imageName = existing?.image_name || "";
    const previous = imageName;
    if (parsed.fields.clear_image === "1") imageName = "";
    let written = "";
    if (image.image) {
      written = `${randomBytes(16).toString("hex")}.${image.image.ext}`;
      writeFileSync(join(uploads, written), image.image.data);
      imageName = written;
    }
    const now = new Date().toISOString();
    const status = result.value.publish ? "published" : existing?.status || "draft";
    const id = existing?.id || randomUUID();
    try {
      if (!existing) {
        insertEvent(db, {
          ...result.value,
          id,
          slug: uniqueSlug(db, result.value.title),
          imageName,
          status,
          now,
        });
      } else {
        updateEvent(db, { ...result.value, id, imageName, now });
        if (status !== existing.status) setStatus(db, existing.id, status);
      }
    } catch (error) {
      if (written) removeFile(uploads, written);
      throw error;
    }
    if (previous && previous !== imageName) removeFile(uploads, previous);
    redirect(res, `/admin/wydarzenia/${id}?info=${result.value.publish ? "opublikowano" : "zapisano"}`);
  }

  function sendFile(res, directory, name) {
    const path = safeUpload(directory, name);
    if (!path || !existsSync(path)) {
      send(res, 404, renderMessage("Image not found", "This image does not exist."));
      return;
    }
    const ext = name.slice(name.lastIndexOf(".") + 1);
    const data = readFileSync(path);
    send(res, 200, data, {
      "content-type": IMAGE_TYPES[ext] || "application/octet-stream",
      "cache-control": "public, max-age=86400",
    });
  }

  const server = createServer((req, res) => {
    handle(req, res).catch((error) => {
      console.error(error instanceof Error ? error.message : "request failed");
      if (!res.headersSent) {
        send(res, 500, renderMessage("Server error", "Try again in a moment."));
      }
    });
  });

  await new Promise((resolvePromise, reject) => {
    server.once("error", reject);
    server.listen({ port, host, ipv6Only: false }, resolvePromise);
  });
  return {
    server,
    db,
    port: server.address().port,
    close() {
      server.close();
      db.close();
    },
  };
}

function removeFile(directory, name) {
  const path = safeUpload(directory, name);
  if (path && existsSync(path)) unlinkSync(path);
}

const invoked = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (invoked) {
  start()
    .then((app) => {
      console.log(`Event calendar listening on port ${app.port}`);
    })
    .catch((error) => {
      console.error(error instanceof Error ? error.message : "start failed");
      process.exit(1);
    });
}
