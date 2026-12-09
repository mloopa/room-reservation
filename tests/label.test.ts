import assert from "node:assert/strict";
import test from "node:test";
import { parseDisplayName, parsePurpose } from "../src/lib/label.ts";

test("przyjmuje imię i nazwisko oraz krótki opis", () => {
  assert.equal(parseDisplayName("  jan   kowalski "), "jan kowalski");
  assert.equal(parseDisplayName("Anna Maria Kowalska"), "Anna Maria Kowalska");
  assert.equal(parseDisplayName("Maria Skłodowska-Curie"), "Maria Skłodowska-Curie");
  assert.equal(parsePurpose("  zajęcia  "), "zajęcia");
  assert.equal(parsePurpose("spotkanie zespołu"), "spotkanie zespołu");
});

test("odrzuca samo imię, adres i zbyt długi opis", () => {
  assert.equal(parseDisplayName("Anna"), null);
  assert.equal(parseDisplayName("anna@agh.edu.pl"), null);
  assert.equal(parsePurpose("a"), null);
  assert.equal(parsePurpose("anna@agh.edu.pl"), null);
  assert.equal(parsePurpose("x".repeat(81)), null);
});
