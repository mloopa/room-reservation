import assert from "node:assert/strict";
import test from "node:test";
import { pathFor } from "../src/lib/i18n.ts";

test("przełącznik języka zachowuje podstronę", () => {
  assert.equal(pathFor("en", "/"), "/en");
  assert.equal(pathFor("en", "/admin"), "/en/admin");
  assert.equal(pathFor("en", "/potwierdz/abc"), "/en/potwierdz/abc");
  assert.equal(pathFor("pl", "/en"), "/");
  assert.equal(pathFor("pl", "/en/admin"), "/admin");
  assert.equal(pathFor("pl", "/en/potwierdz/abc"), "/potwierdz/abc");
});
