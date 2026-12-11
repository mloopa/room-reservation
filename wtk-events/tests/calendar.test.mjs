import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { createAdmin } from "../src/auth.mjs";
import { buildIcs, googleCalendarUrl, outlookCalendarUrl, unfoldIcs } from "../src/calendar.mjs";
import { openDatabase, publicEvents } from "../src/db.mjs";
import { start } from "../src/server.mjs";
import { warsawLocalToUtc } from "../src/time.mjs";
import { parseEventFields } from "../src/validate.mjs";

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

test("czas warszawski: zima, lato i nieistniejąca godzina zmiany czasu", () => {
  assert.equal(warsawLocalToUtc(2027, 1, 15, 14, 0).toISOString(), "2027-01-15T13:00:00.000Z");
  assert.equal(warsawLocalToUtc(2027, 7, 15, 14, 0).toISOString(), "2027-07-15T12:00:00.000Z");
  assert.equal(warsawLocalToUtc(2027, 3, 28, 2, 30), null);
});

test("wydarzenie stacjonarne wymaga lokalizacji, a adres javascript jest odrzucany", () => {
  const categories = [{ id: "space-seminars" }];
  const missing = parseEventFields(
    {
      title: "Seminarium",
      category_id: "space-seminars",
      start_date: "2027-01-15",
      start_time: "14:00",
      end_date: "2027-01-15",
      end_time: "15:00",
      format: "stationary",
      audience: "everyone",
      location: "",
      organizer: "WTK",
      description: "Opis wydarzenia.",
    },
    categories,
  );
  assert.equal(missing.ok, false);
  assert.match(missing.errors.location, /location/i);

  const badUrl = parseEventFields(
    {
      ...{
        title: "Seminarium",
        category_id: "space-seminars",
        start_date: "2027-01-15",
        start_time: "14:00",
        end_date: "2027-01-15",
        end_time: "15:00",
        format: "online",
        audience: "students",
        location: "",
        organizer: "WTK",
        description: "Opis wydarzenia.",
      },
      online_url: "javascript:alert(1)",
    },
    categories,
  );
  assert.equal(badUrl.ok, false);
  assert.ok(badUrl.errors.online_url);
});

test("kalendarze i plik ics mają polskie znaki oraz godzinę zimową i letnią", () => {
  const winter = {
    id: "22222222-2222-4222-8222-222222222222",
    title: "Space Seminar: Space Biotechnology",
    description: "Seminarium o biotechnologii kosmicznej. To nie jest ogłoszenie rzeczywistego wydarzenia.",
    format: "stationary",
    location: "AGH University of Krakow",
    online_url: "",
    registration_url: "",
    event_url: "",
    starts_at: "2027-01-15T13:00:00.000Z",
    ends_at: "2027-01-15T14:00:00.000Z",
  };
  const page = "https://wtk-events.example/wydarzenia/space-seminar-space-biotechnology";
  const ics = unfoldIcs(buildIcs(winter, page));
  assert.match(ics, /DTSTART:20270115T130000Z/);
  assert.match(ics, /DTEND:20270115T140000Z/);
  assert.match(ics, /UID:22222222-2222-4222-8222-222222222222@wtk-events/);
  assert.match(ics, /rzeczywistego/);
  assert.match(ics, /AGH University of Krakow/);
  const google = new URL(googleCalendarUrl(winter, page));
  assert.equal(google.searchParams.get("dates"), "20270115T130000Z/20270115T140000Z");
  assert.match(google.searchParams.get("details"), /rzeczywistego/);
  assert.equal(google.searchParams.get("location"), "AGH University of Krakow");
  const outlook = new URL(outlookCalendarUrl(winter, page));
  assert.equal(outlook.searchParams.get("startdt"), "2027-01-15T13:00:00Z");
  assert.equal(outlook.searchParams.get("enddt"), "2027-01-15T14:00:00Z");
  assert.match(outlook.searchParams.get("body"), /rzeczywistego/);

  const summer = {
    ...winter,
    title: "Warsztat letni — źródło",
    starts_at: "2027-07-15T12:00:00.000Z",
    ends_at: "2027-07-15T13:00:00.000Z",
  };
  const summerIcs = unfoldIcs(buildIcs(summer, page));
  assert.match(summerIcs, /DTSTART:20270715T120000Z/);
  assert.match(summerIcs, /SUMMARY:Warsztat letni — źródło/);
  assert.equal(
    new URL(googleCalendarUrl(summer, page)).searchParams.get("text"),
    "Warsztat letni — źródło",
  );
});

test("filtr daty obejmuje wydarzenie, które zaczęło się wcześniej", () => {
  const dir = mkdtempSync(join(tmpdir(), "wtk-events-"));
  const db = openDatabase(dir);
  db.prepare("update events set status = 'published' where slug = ?").run("space-seminar-space-biotechnology");
  const during = publicEvents(db, {
    rangeStart: "2027-01-15T13:30:00.000Z",
    rangeEnd: "2027-01-15T16:00:00.000Z",
    categories: [],
    format: "",
    audience: "",
    q: "",
  });
  assert.equal(during.length, 1);
  const after = publicEvents(db, {
    rangeStart: "2027-01-15T14:30:00.000Z",
    rangeEnd: "2027-01-15T16:00:00.000Z",
    categories: [],
    format: "",
    audience: "",
    q: "biotechnologii",
  });
  assert.equal(after.length, 0);
  db.close();
});

test("szkic jest niewidoczny, a opublikowane wydarzenie da się dodać do kalendarza i wycofać", async () => {
  const dir = mkdtempSync(join(tmpdir(), "wtk-events-"));
  const app = await start({ dataDir: dir, host: "127.0.0.1", port: 0, secure: false, baseUrl: "http://events.test" });
  const base = `http://127.0.0.1:${app.port}`;
  const jar = {};
  try {
    createAdmin(app.db, "komunikacja", "haslo-testowe-12");
    const hidden = await fetch(`${base}/`);
    const hiddenHtml = await hidden.text();
    assert.equal(hiddenHtml.includes("Space Biotechnology"), false);
    assert.match(hiddenHtml, /Add to Google Calendar/);
    assert.match(hiddenHtml, /Add to iCal/);
    assert.match(hiddenHtml, /webcal:\/\/events\.test\/calendar\.ics/);
    assert.equal((await fetch(`${base}/wydarzenia/space-seminar-space-biotechnology`)).status, 404);
    assert.equal((await fetch(`${base}/wydarzenia/space-seminar-space-biotechnology/wydarzenie.ics`)).status, 404);
    assert.equal((await fetch(`${base}/wydarzenia/space-seminar-space-biotechnology/ical`)).status, 404);
    assert.equal((await (await fetch(`${base}/calendar.ics`)).text()).includes("11111111-1111-4111-8111-111111111111"), false);

    const anonymous = await fetch(`${base}/admin/wydarzenia`, { method: "POST", redirect: "manual" });
    assert.equal(anonymous.status, 303);
    assert.equal(new URL(anonymous.headers.get("location"), base).pathname, "/admin");

    const loginPage = await fetch(`${base}/admin`);
    takeCookies(loginPage, jar);
    const csrf = /name="csrf" value="([^"]+)"/.exec(await loginPage.text())[1];
    const login = await fetch(`${base}/admin/login`, {
      method: "POST",
      redirect: "manual",
      headers: { "content-type": "application/x-www-form-urlencoded", cookie: cookieHeader(jar) },
      body: new URLSearchParams({ csrf, username: "komunikacja", password: "haslo-testowe-12" }),
    });
    assert.equal(login.status, 303);
    takeCookies(login, jar);

    const formPage = await fetch(`${base}/admin/wydarzenia/nowe`, { headers: { cookie: cookieHeader(jar) } });
    const formHtml = await formPage.text();
    const formCsrf = /name="csrf" value="([^"]+)"/.exec(formHtml)[1];
    const form = new FormData();
    form.set("csrf", formCsrf);
    form.set("title", "Pokaz dla szkół");
    form.set("category_id", "popularyzacja");
    form.set("start_date", "2027-05-10");
    form.set("start_time", "10:00");
    form.set("end_date", "2027-05-11");
    form.set("end_time", "12:00");
    form.set("format", "hybrid");
    form.set("audience", "everyone");
    form.set("location", "AGH, budynek B5");
    form.set("online_url", "https://example.edu/spotkanie");
    form.set("organizer", "Wydział Technologii Kosmicznych AGH");
    form.set("description", "Warsztat popularyzujący naukę, dzień otwarty.");
    form.set("image", new Blob([PNG], { type: "image/png" }), "dot.png");
    const created = await fetch(`${base}/admin/wydarzenia`, {
      method: "POST",
      redirect: "manual",
      headers: { cookie: cookieHeader(jar) },
      body: form,
    });
    assert.equal(created.status, 303);
    const createdUrl = new URL(created.headers.get("location"), base);
    assert.match(createdUrl.search, /info=zapisano/);
    const edit = await fetch(createdUrl, { headers: { cookie: cookieHeader(jar) } });
    const editHtml = await edit.text();
    assert.match(editHtml, /Event saved/);
    const image = /\/admin\/grafiki\/([a-f0-9]{32}\.png)/.exec(editHtml)[1];
    assert.equal((await fetch(`${base}/grafiki/${image}`)).status, 404);

    const id = createdUrl.pathname.split("/").pop();
    const publishCsrf = /action="\/admin\/wydarzenia\/[^"]+\/publikuj"[\s\S]*?name="csrf" value="([^"]+)"/.exec(editHtml)[1];
    const published = await fetch(`${base}/admin/wydarzenia/${id}/publikuj`, {
      method: "POST",
      redirect: "manual",
      headers: { "content-type": "application/x-www-form-urlencoded", cookie: cookieHeader(jar) },
      body: new URLSearchParams({ csrf: publishCsrf }),
    });
    assert.equal(published.status, 303);
    const publicPage = await fetch(`${base}/wydarzenia/pokaz-dla-szkol`);
    const publicHtml = await publicPage.text();
    assert.equal(publicPage.status, 200);
    assert.match(publicHtml, /Pokaz dla szkół/);
    assert.match(publicHtml, /10 May 2027, 10:00/);
    assert.match(publicHtml, /11 May 2027, 12:00/);
    assert.equal((await fetch(`${base}/grafiki/${image}`)).status, 200);

    const seminar = await fetch(`${base}/admin/wydarzenia/11111111-1111-4111-8111-111111111111`, {
      headers: { cookie: cookieHeader(jar) },
    });
    const seminarHtml = await seminar.text();
    const seminarCsrf = /action="\/admin\/wydarzenia\/11111111-1111-4111-8111-111111111111\/publikuj"[\s\S]*?name="csrf" value="([^"]+)"/.exec(
      seminarHtml,
    )[1];
    await fetch(`${base}/admin/wydarzenia/11111111-1111-4111-8111-111111111111/publikuj`, {
      method: "POST",
      redirect: "manual",
      headers: { "content-type": "application/x-www-form-urlencoded", cookie: cookieHeader(jar) },
      body: new URLSearchParams({ csrf: seminarCsrf }),
    });
    const seminarPage = await fetch(`${base}/wydarzenia/space-seminar-space-biotechnology`);
    const seminarHtmlPublic = await seminarPage.text();
    assert.match(seminarHtmlPublic, /Space Seminar: Space Biotechnology/);
    assert.match(seminarHtmlPublic, /15 January 2027/);
    assert.match(seminarHtmlPublic, /14:00–15:00/);
    const google = new URL(/https:\/\/calendar\.google\.com\/calendar\/render\?[^"]+/.exec(seminarHtmlPublic)[0].replaceAll("&amp;", "&"));
    assert.equal(google.searchParams.get("text"), "Space Seminar: Space Biotechnology");
    assert.equal(google.searchParams.get("dates"), "20270115T130000Z/20270115T140000Z");
    assert.equal(google.searchParams.get("location"), "AGH University of Krakow");
    assert.match(google.searchParams.get("details"), /not an announcement/);
    const outlook = new URL(
      /https:\/\/outlook\.office\.com\/calendar\/0\/deeplink\/compose\?[^"]+/.exec(seminarHtmlPublic)[0].replaceAll("&amp;", "&"),
    );
    assert.equal(outlook.searchParams.get("startdt"), "2027-01-15T13:00:00Z");
    assert.equal(outlook.searchParams.get("enddt"), "2027-01-15T14:00:00Z");
    const icsResponse = await fetch(`${base}/wydarzenia/space-seminar-space-biotechnology/wydarzenie.ics`);
    const ics = unfoldIcs(await icsResponse.text());
    const icalResponse = await fetch(`${base}/wydarzenia/space-seminar-space-biotechnology/ical`);
    assert.match(icalResponse.headers.get("content-type"), /text\/calendar/);
    assert.match(icalResponse.headers.get("content-disposition"), /inline/);
    const feed = unfoldIcs(await (await fetch(`${base}/calendar.ics`)).text());
    assert.match(feed, /UID:11111111-1111-4111-8111-111111111111@wtk-events/);
    assert.match(feed, /DTSTART:20270115T130000Z/);
    assert.match(ics, /DTSTART:20270115T130000Z/);
    assert.match(ics, /LOCATION:AGH University of Krakow/);
    assert.match(ics, /not an announcement/);

    const withdrawCsrf = /action="\/admin\/wydarzenia\/11111111-1111-4111-8111-111111111111\/wycofaj"[\s\S]*?name="csrf" value="([^"]+)"/.exec(
      await (await fetch(`${base}/admin/wydarzenia/11111111-1111-4111-8111-111111111111`, { headers: { cookie: cookieHeader(jar) } })).text(),
    )[1];
    await fetch(`${base}/admin/wydarzenia/11111111-1111-4111-8111-111111111111/wycofaj`, {
      method: "POST",
      redirect: "manual",
      headers: { "content-type": "application/x-www-form-urlencoded", cookie: cookieHeader(jar) },
      body: new URLSearchParams({ csrf: withdrawCsrf }),
    });
    assert.equal((await fetch(`${base}/wydarzenia/space-seminar-space-biotechnology`)).status, 404);
    assert.equal((await fetch(`${base}/wydarzenia/space-seminar-space-biotechnology/wydarzenie.ics`)).status, 404);
    assert.equal((await fetch(`${base}/wydarzenia/space-seminar-space-biotechnology/ical`)).status, 404);
    assert.equal((await (await fetch(`${base}/calendar.ics`)).text()).includes("11111111-1111-4111-8111-111111111111"), false);

    const deletePage = await fetch(`${base}/admin/wydarzenia/${id}/usun`, { headers: { cookie: cookieHeader(jar) } });
    const deleteCsrf = /name="csrf" value="([^"]+)"/.exec(await deletePage.text())[1];
    const removed = await fetch(`${base}/admin/wydarzenia/${id}/usun`, {
      method: "POST",
      redirect: "manual",
      headers: { "content-type": "application/x-www-form-urlencoded", cookie: cookieHeader(jar) },
      body: new URLSearchParams({ csrf: deleteCsrf }),
    });
    assert.equal(removed.status, 303);
    assert.equal((await fetch(`${base}/wydarzenia/pokaz-dla-szkol`)).status, 404);

    const root = await fetch(`${base}/`);
    assert.match(await root.text(), /aria-current="page">Calendar/);
    const month = await fetch(`${base}/?view=month&month=2027-01`);
    assert.match(await month.text(), /January 2027/);
    const search = await fetch(`${base}/?q=biotechnologii`);
    assert.match(await search.text(), /No events/);
  } finally {
    app.close();
  }
});

function takeCookies(response, jar) {
  for (const line of response.headers.getSetCookie()) {
    const pair = line.split(";")[0];
    const index = pair.indexOf("=");
    jar[pair.slice(0, index)] = decodeURIComponent(pair.slice(index + 1));
  }
}

function cookieHeader(jar) {
  return Object.entries(jar)
    .map(([key, value]) => `${key}=${encodeURIComponent(value)}`)
    .join("; ");
}
