import test from "node:test";
import assert from "node:assert/strict";
import { specialDay, easterSunday, countdown, afterMidnight, nextAt, quietHour, DAY_TOUCHES } from "../../src/ui/special-days.js";

const at = (y, mo, d, h = 12, mi = 0, s = 0, ms = 0) => new Date(y, mo - 1, d, h, mi, s, ms);

test("Easter Sunday moves each year", () => {
  for (const [y, m, d] of [[2026, 4, 5], [2027, 3, 28], [2028, 4, 16], [2029, 4, 1], [2030, 4, 21], [2038, 4, 25]]) {
    const e = easterSunday(y);
    assert.deepEqual([e.getMonth() + 1, e.getDate()], [m, d], String(y));
  }
});

test("which special day it is, and when it starts and stops", () => {
  assert.equal(specialDay(at(2027, 2, 14, 20)), "valentine");
  assert.equal(specialDay(at(2027, 2, 14, 6)), "");
  assert.equal(specialDay(at(2027, 3, 28, 10)), "easter");
  assert.equal(specialDay(at(2028, 4, 16, 10)), "easter");
  assert.equal(specialDay(at(2027, 3, 28, 22)), "");
  assert.equal(specialDay(at(2027, 10, 31, 15)), "");
  assert.equal(specialDay(at(2027, 10, 31, 21)), "halloween");
  assert.equal(specialDay(at(2027, 11, 1, 0, 30)), "halloween");
  assert.equal(specialDay(at(2027, 11, 5, 20)), "bonfire");
  assert.equal(specialDay(at(2027, 11, 5, 23, 40)), "");
  assert.equal(specialDay(at(2026, 12, 31, 17)), "");
  assert.equal(specialDay(at(2026, 12, 31, 23, 59)), "nye");
  assert.equal(specialDay(at(2027, 1, 1, 0, 30)), "nye");
  assert.equal(specialDay(at(2027, 1, 1, 9)), "newyear");
  assert.equal(specialDay(at(2027, 7, 1)), "");
});

test("the countdown: the last ten seconds of the year, then the time since midnight", () => {
  assert.equal(countdown(at(2026, 12, 31, 23, 59, 49, 900)), 0);
  assert.equal(countdown(at(2026, 12, 31, 23, 59, 50)), 10);
  assert.equal(countdown(at(2026, 12, 31, 23, 59, 55, 500)), 5);
  assert.equal(countdown(at(2026, 12, 31, 23, 59, 59, 900)), 1);
  assert.equal(countdown(at(2027, 1, 1, 0, 0, 0)), 0);
  assert.equal(countdown(at(2027, 6, 30, 23, 59, 55)), 0);
  assert.equal(afterMidnight(at(2027, 1, 1, 0, 0, 3)), 3);
  assert.equal(afterMidnight(at(2027, 1, 1, 1, 0, 3)), -1);
  assert.equal(afterMidnight(at(2026, 12, 31, 23, 59, 59)), -1);
});

test("touches come unevenly, and their sounds keep quiet at night (except on New Year's Eve)", () => {
  assert.equal(nextAt(0, 10, () => 0), 360000);
  assert.equal(nextAt(0, 10, () => 1), 840000);
  assert.equal(DAY_TOUCHES.bonfire[0].every, 10, "Bonfire Night: a firework about every ten minutes");
  assert.equal(quietHour(at(2027, 10, 31, 23, 30)), true);
  assert.equal(quietHour(at(2027, 10, 31, 21, 30)), false);
  assert.equal(quietHour(at(2026, 12, 31, 23, 59)), false);
  assert.equal(quietHour(at(2027, 1, 1, 0, 30)), false);
});

test("your birthday: all day, every year, with the age you turn", async () => {
  const { ageOn, parseBirthday } = await import("../../src/ui/special-days.js");
  const B = "1980-03-12"; // a made-up date: the real one lives only in the browser
  assert.equal(specialDay(at(2027, 3, 12, 0, 5), B), "birthday");
  assert.equal(specialDay(at(2031, 3, 12, 23, 50), B), "birthday");
  assert.equal(specialDay(at(2027, 3, 13, 9), B), "");
  assert.equal(specialDay(at(2027, 3, 12, 9)), "", "no birthday set");
  assert.equal(ageOn(at(2027, 3, 12), B), 47);
  assert.equal(ageOn(at(2027, 3, 12), "garbage"), 0);
  assert.equal(parseBirthday(""), null);
  assert.equal(specialDay(at(2027, 2, 28), "2000-02-29"), "birthday", "29 February counts on the 28th in other years");
  assert.equal(specialDay(at(2028, 2, 29), "2000-02-29"), "birthday");
  assert.equal(specialDay(at(2027, 10, 31, 21), "1990-10-31"), "birthday", "a birthday comes before Halloween");
});
