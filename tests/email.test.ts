import assert from "node:assert/strict";
import test from "node:test";
import { parseAghEmail } from "../src/lib/email.ts";
import { messages } from "../src/lib/messages.ts";
import { emailFieldError } from "../src/lib/email.ts";

test("przyjmuje dokładną domenę agh.edu.pl niezależnie od wielkości liter", () => {
  assert.equal(parseAghEmail("  Jan.Kowalski@AGH.EDU.PL  "), "jan.kowalski@agh.edu.pl");
  assert.equal(parseAghEmail("a@agh.edu.pl"), "a@agh.edu.pl");
});

test("odrzuca subdomeny i adresy tylko podobne do AGH", () => {
  for (const email of [
    "osoba@agh.edu.pl.example.org",
    "osoba@student.agh.edu.pl",
    "osoba@agh.edu.pl.com",
    "osoba@agh.edu.pl.",
    "osoba@gmail.com",
    "osoba@@agh.edu.pl",
    "osoba@agh.edu.pl@agh.edu.pl",
    "not-an-email",
    "",
  ]) {
    assert.equal(parseAghEmail(email), null, email);
    assert.equal(emailFieldError(email), messages.emailDomain);
  }
});
