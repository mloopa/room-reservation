import assert from "node:assert/strict";
import test from "node:test";
import { occupiedLabel, pathFor } from "../src/lib/i18n.ts";

test("przełącznik języka zachowuje podstronę", () => {
  assert.equal(pathFor("en", "/"), "/en");
  assert.equal(pathFor("en", "/admin"), "/en/admin");
  assert.equal(pathFor("en", "/potwierdz/abc"), "/en/potwierdz/abc");
  assert.equal(pathFor("pl", "/en"), "/");
  assert.equal(pathFor("pl", "/en/admin"), "/admin");
  assert.equal(pathFor("pl", "/en/potwierdz/abc"), "/potwierdz/abc");
});

test("zajęty termin mówi, kto i po co", () => {
  assert.equal(occupiedLabel("pl", "Michał Lupa", "test"), "Zajęta przez: Michał Lupa — test");
  assert.equal(occupiedLabel("pl", "Anna Nowak", ""), "Zajęta przez: Anna Nowak");
  assert.equal(occupiedLabel("pl", "", ""), "Zajęta");
  assert.equal(occupiedLabel("en", "Michał Lupa", "test"), "Occupied by: Michał Lupa — test");
});
