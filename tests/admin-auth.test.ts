import "./setup.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import { createSessionValue, passwordMatches, sessionValid } from "../src/lib/admin-auth.ts";
import { adminNoticeBody } from "../src/lib/mailer.ts";

test("hasło administratora i sesja", () => {
  process.env.ADMIN_PASSWORD = "tajne-haslo";
  assert.equal(passwordMatches("inne"), false);
  assert.equal(passwordMatches("tajne-haslo"), true);
  const value = createSessionValue();
  assert.equal(sessionValid(value ?? undefined), true);
  assert.equal(sessionValid("1.zle"), false);
  delete process.env.ADMIN_PASSWORD;
  assert.equal(sessionValid(value ?? undefined), false);
});

test("informacja dla srslab zawiera telefon i nie zawiera linku", () => {
  const { subject, text } = adminNoticeBody({
    roomName: "Sala 2.06",
    dateLabel: "poniedziałek, 21 grudnia 2026",
    timeLabel: "10:00–11:00",
    displayName: "Anna Nowak",
    purpose: "zajęcia",
    email: "osoba@agh.edu.pl",
    phone: "600700800",
  });
  assert.match(subject, /Sala 2\.06/);
  assert.match(text, /Anna Nowak/);
  assert.match(text, /zajęcia/);
  assert.match(text, /600700800/);
  assert.match(text, /osoba@agh\.edu\.pl/);
  assert.equal(text.includes("/potwierdz/"), false);
});
