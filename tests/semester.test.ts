import assert from "node:assert/strict";
import test from "node:test";
import { semesterEndIso, weeklyDates } from "../src/lib/semester.ts";

test("koniec semestru: zimowy do końca stycznia, letni do końca czerwca", () => {
  assert.equal(semesterEndIso("2026-12-16"), "2027-01-31");
  assert.equal(semesterEndIso("2027-01-20"), "2027-01-31");
  assert.equal(semesterEndIso("2027-03-01"), "2027-06-30");
  assert.equal(semesterEndIso("2027-08-10"), "2028-01-31");
});

test("rezerwacja stała to ten sam dzień tygodnia co tydzień, także przez zmianę czasu", () => {
  assert.deepEqual(weeklyDates("2027-03-17", "2027-04-07"), ["2027-03-17", "2027-03-24", "2027-03-31", "2027-04-07"]);
  assert.deepEqual(weeklyDates("2027-03-17", "2027-03-23"), ["2027-03-17"]);
});
