import { DateTime } from "luxon";

const base = process.env.APP_BASE_URL ?? "http://127.0.0.1:3847";
const mailpit = process.env.MAILPIT_URL ?? "http://127.0.0.1:8025";
const zone = "Europe/Warsaw";
const failures = [];

function day(offset) {
  return DateTime.now().setZone(zone).plus({ days: offset }).toISODate();
}

function check(name, condition) {
  if (!condition) {
    failures.push(name);
    console.error(`FAIL ${name}`);
  } else {
    console.log(`ok   ${name}`);
  }
}

async function api(path, options = {}) {
  const response = await fetch(`${base}${path}`, options);
  const text = await response.text();
  let body = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  return { status: response.status, body, text };
}

async function mailCount() {
  const response = await fetch(`${mailpit}/api/v1/messages`);
  const body = await response.json();
  return body.messages_count ?? body.messages?.length ?? 0;
}

async function latestMessage() {
  const response = await fetch(`${mailpit}/api/v1/messages`);
  const body = await response.json();
  const first = body.messages?.[0];
  if (!first) return null;
  const full = await fetch(`${mailpit}/api/v1/message/${first.ID}`);
  return full.json();
}

function tokenFrom(message) {
  const text = `${message?.Text ?? ""}\n${message?.HTML ?? ""}`;
  const match = text.match(/\/potwierdz\/([A-Za-z0-9_-]+)/);
  return match?.[1] ?? "";
}

async function book({ roomId, date, start, end, email, phone }) {
  return api("/api/reservations", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ roomId, date, start, end, email, phone }),
  });
}

async function availability(roomId, date) {
  const from = date;
  const to = DateTime.fromISO(date, { zone }).plus({ days: 1 }).toISODate();
  return api(`/api/availability?roomId=${roomId}&from=${from}&to=${to}`);
}

async function confirm(token) {
  return api("/api/reservations/confirm", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token }),
  });
}

await fetch(`${mailpit}/api/v1/messages`, { method: "DELETE" });

const home = await api("/");
check("strona ma nagłówek i przycisk", home.text.includes("Rezerwacja sal") && home.text.includes("Wydział Technologii Kosmicznych AGH") && home.text.includes("Zarezerwuj salę"));

const rooms = await api("/api/rooms");
check(
  "jedyna sala to Sala 2.06",
  Array.isArray(rooms.body?.rooms) &&
    rooms.body.rooms.length === 1 &&
    rooms.body.rooms[0]?.id === "2-06" &&
    rooms.body.rooms[0]?.name === "Sala 2.06",
);

const beforeBad = await mailCount();
for (const email of ["osoba@gmail.com", "osoba@agh.edu.pl.example.org", "osoba@student.agh.edu.pl"]) {
  const rejected = await book({
    roomId: "2-06",
    date: day(12),
    start: "10:00",
    end: "11:00",
    email,
    phone: "600700800",
  });
  check(`odrzucony adres ${email.split("@")[1]}`, rejected.status === 400 && rejected.body?.message === "Podaj adres e-mail w domenie @agh.edu.pl");
}
check("błędna domena nie wysyła poczty", (await mailCount()) === beforeBad);

const date = day(13);
const created = await book({
  roomId: "2-06",
  date,
  start: "10:00",
  end: "11:00",
  email: "anna.weryfikacja@agh.edu.pl",
  phone: "600700800",
});
check("wysłano link", created.status === 200 && created.body?.message === "Sprawdź pocztę AGH. Termin zostanie zarezerwowany po potwierdzeniu");

const pendingView = await availability("2-06", date);
check("oczekujące zgłoszenie nie blokuje kalendarza", (pendingView.body?.reservations ?? []).length === 0);
check("publiczne API nie zawiera kontaktu", !JSON.stringify(pendingView.body).includes("anna.weryfikacja") && !JSON.stringify(pendingView.body).includes("600700800"));

const message = await latestMessage();
const token = tokenFrom(message);
check("wiadomość ma salę, datę i link", Boolean(token) && (message.Text ?? "").includes("Sala 2.06") && (message.Text ?? "").includes("10:00"));

const opened = await fetch(`${base}/potwierdz/${token}`);
const html = await opened.text();
check("otwarcie linku nie zapisuje rezerwacji", opened.status === 200 && html.includes("Potwierdź rezerwację") && (await availability("2-06", date)).body.reservations.length === 0);
check("strona potwierdzenia nie pokazuje e-maila ani telefonu", !html.includes("anna.weryfikacja@agh.edu.pl") && !html.includes("600700800"));

const saved = await confirm(token);
check("potwierdzenie zapisuje rezerwację", saved.status === 200 && saved.body?.message === "Rezerwacja zapisana");
const after = await availability("2-06", date);
check("rezerwacja jest w kalendarzu", after.body.reservations.length === 1);
const again = await availability("2-06", date);
check("drugie pobranie widzi tę samą rezerwację", again.body.reservations.length === 1);
const keys = Object.keys(after.body.reservations[0] ?? {}).sort();
check("publiczny rekord ma tylko salę i godziny", JSON.stringify(keys) === JSON.stringify(["endsAt", "roomId", "startsAt"]));
check("odpowiedź nie zawiera kontaktu", !JSON.stringify(after.body).includes("@") && !JSON.stringify(after.body).includes("600700800"));

const reused = await confirm(token);
check("użyty link nie tworzy drugiej rezerwacji", reused.status === 409 && (await availability("2-06", date)).body.reservations.length === 1);

const adjacent = await book({
  roomId: "2-06",
  date,
  start: "11:00",
  end: "12:00",
  email: "bartek.weryfikacja@agh.edu.pl",
  phone: "600700801",
});
const adjacentToken = tokenFrom(await latestMessage());
const adjacentSaved = await confirm(adjacentToken);
check("sąsiedni termin przechodzi", adjacent.status === 200 && adjacentSaved.status === 200 && (await availability("2-06", date)).body.reservations.length === 2);

const mailBeforeUnknown = await mailCount();
const other = await book({
  roomId: "demo-b",
  date,
  start: "10:00",
  end: "11:00",
  email: "cela.weryfikacja@agh.edu.pl",
  phone: "600700802",
});
check("wyłączona sala jest odrzucona", other.status === 400 && other.body?.message === "Wybierz salę.");
check("odrzucona sala nie wysyła poczty", (await mailCount()) === mailBeforeUnknown);

const raceDate = day(14);
const left = await book({ roomId: "2-06", date: raceDate, start: "15:00", end: "16:00", email: "lewa.weryfikacja@agh.edu.pl", phone: "600700803" });
const right = await book({ roomId: "2-06", date: raceDate, start: "15:00", end: "16:00", email: "prawa.weryfikacja@agh.edu.pl", phone: "600700804" });
const messages = await (await fetch(`${mailpit}/api/v1/messages`)).json();
const tokens = [];
for (const item of messages.messages ?? []) {
  const full = await (await fetch(`${mailpit}/api/v1/message/${item.ID}`)).json();
  const found = tokenFrom(full);
  if ((full.Text ?? "").includes("15:00") && found) tokens.push(found);
}
check("dwa zgłoszenia na ten sam termin", left.status === 200 && right.status === 200 && tokens.length >= 2);
const raced = await Promise.all(tokens.slice(0, 2).map((value) => confirm(value)));
const codes = raced.map((item) => item.status).sort();
check("równoczesne potwierdzenia: jedno 200 i jedno 409", JSON.stringify(codes) === JSON.stringify([200, 409]));
check("zapisana jest jedna rezerwacja", (await availability("2-06", raceDate)).body.reservations.length === 1);

const unconfirmed = await book({
  roomId: "2-06",
  date: day(15),
  start: "16:00",
  end: "17:00",
  email: "czekaj.weryfikacja@agh.edu.pl",
  phone: "600700805",
});
check("niewysłane potwierdzenie nie zajmuje terminu", unconfirmed.status === 200 && (await availability("2-06", day(15))).body.reservations.length === 0);

if (failures.length > 0) {
  console.error(`nie powiodło się: ${failures.length}`);
  process.exit(1);
}
console.log("weryfikacja HTTP zakończona");
