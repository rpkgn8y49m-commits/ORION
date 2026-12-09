import test from "node:test";
import assert from "node:assert/strict";
import { evaluate, createCalculator, format } from "../../src/core/calculator.js";

test("sums in words or symbols", () => {
  const v = (t) => evaluate(t).value;
  assert.equal(v("12 x 7"), 84);
  assert.equal(v("what's 12 times 7?"), 84);
  assert.equal(v("two hundred and fifty plus 17"), 267);
  assert.equal(v("10 divided by 4"), 2.5);
  assert.equal(v("(3 + 4) * 2"), 14);
  assert.equal(v("2 + 3 * 4"), 14, "times before plus");
  assert.equal(v("2 to the power of 10"), 1024);
  assert.equal(v("square root of 144"), 12);
  assert.equal(v("15% of 80"), 12);
  assert.equal(format(v("100 + 10%")), "110", "like a pocket calculator");
  assert.equal(v("7 minus -3"), 10);
  assert.equal(v("3.5 x 2"), 7);
  assert.equal(v("1,250 + 750"), 2000);
  assert.equal(evaluate("15% of 80").shown, "15% of 80");
  assert.equal(evaluate("12 times 7").shown, "12 × 7");
});

test("nothing runs as code, and bad sums say why", () => {
  assert.equal(evaluate("1/0").error, "divide-by-zero");
  assert.equal(evaluate("hello there").error, "not-a-sum");
  assert.ok(evaluate("alert(1)").error);
  assert.ok(evaluate("2 + constructor").error);
  assert.equal(evaluate("square root of -4").error, "negative-root");
});

test("carrying on from the last answer, and starting again", () => {
  const c = createCalculator();
  assert.equal(c.run("12 times 7").result, "84");
  assert.equal(c.run("add 10").result, "94");
  assert.equal(c.run("divide that by 2").result, "47");
  assert.equal(c.run("times 3").result, "141");
  assert.equal(c.run("half of that").result, "70.5");
  assert.equal(c.run("add 10%").result, "77.55");
  assert.equal(c.run("20% of that").result, "15.51");
  assert.equal(c.run("squared").result, "240.5601");
  assert.equal(c.tape.length, 8);
  c.clear();
  assert.equal(c.value, null);
  assert.equal(c.run("add 10").error, "not-a-sum", "after starting again there is nothing to add to");
});

test("numbers shown as people read them", () => {
  assert.equal(format(1250000), "1,250,000");
  assert.equal(format(0.1 + 0.2), "0.3");
  assert.equal(format(-42), "−42");
  assert.equal(format(Math.PI), "3.14159265");
});

test("what counts as a sum for the calculator, and what doesn't", async () => {
  const { calcIntent, spokenSum } = await import("../../src/core/calculator.js");
  const d = (t, o) => calcIntent(t, o)?.do ?? null;
  assert.equal(d("what's 12 times 7"), "sum");
  assert.equal(d("15% of 80"), "sum");
  assert.equal(d("square root of 144"), "sum");
  assert.equal(d("12 x 7"), "sum");
  assert.equal(d("what's 250 divided by 4?"), "sum");
  /* with the calculator open, a task is still a task */
  assert.equal(d("add call the dentist to my tasks", { open: true, value: 7 }), null);
  assert.equal(d("add 2 things to my to-do list", { open: true, value: 7 }), null);
  assert.equal(d("add 3", { open: true, value: 7 }), "sum");
  for (const t of ["set a timer for 5 minutes", "5-minute timer", "remind me at 6 to call Mum", "volume 7", "what's the weather", "what's on my shopping list", "set an alarm for 9:21", "what time is it", "tell me a joke", "2026-12-24"]) assert.equal(d(t), null, t);
  assert.equal(d("add 10"), null, "nothing to carry on from");
  assert.equal(d("add 10", { open: true, value: 84 }), "sum");
  assert.equal(d("start again", { open: true, value: 84 }), "clear");
  assert.equal(d("start again"), null, "only while it's open");
  assert.equal(d("close it", { open: true }), "close");
  assert.equal(d("close the calculator"), "close");
  assert.equal(d("open the calculator"), "open");
  assert.equal(spokenSum("12 × 7"), "12 times 7");
  assert.equal(spokenSum("84 + 10"), "84 plus 10");
  assert.equal(spokenSum("√144"), "the square root of 144");
  assert.equal(spokenSum("70.5^2"), "70.5 squared");
});
