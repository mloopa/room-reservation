import assert from "node:assert/strict";
import test from "node:test";
import { DateTime } from "luxon";
import { bookingConfig } from "../src/lib/booking-config.ts";
import { dayBlocks } from "../src/lib/schedule.ts";

function at(isoDate: string, time: string): string {
  return DateTime.fromISO(`${isoDate}T${time}`, { zone: bookingConfig.timeZone }).toUTC().toISO()!;
}

test("sąsiednie rezerwacje zostają osobnymi blokami, a styk nie jest wolnym terminem", () => {
  const day = "2026-12-15";
  const blocks = dayBlocks(day, [
    { startsAt: at(day, "10:00"), endsAt: at(day, "11:00"), displayName: "Anna Nowak", purpose: "zajęcia" },
    { startsAt: at(day, "11:00"), endsAt: at(day, "12:00"), displayName: "Jan Kowalski", purpose: "spotkanie" },
  ]);
  const busy = blocks.filter((block) => block.kind === "busy");
  assert.equal(busy[0]?.displayName, "Anna Nowak");
  assert.equal(busy[0]?.purpose, "zajęcia");
  assert.equal(busy[1]?.displayName, "Jan Kowalski");
  assert.equal(busy[1]?.purpose, "spotkanie");
  assert.deepEqual(
    busy.map((block) => `${block.startLabel}-${block.endLabel}`),
    ["10:00-11:00", "11:00-12:00"],
  );
  assert.equal(blocks.some((block) => block.kind === "free" && block.startLabel === "11:00"), false);
  assert.equal(blocks[0]?.startLabel, "08:00");
  assert.equal(blocks.at(-1)?.endLabel, "20:00");
});
