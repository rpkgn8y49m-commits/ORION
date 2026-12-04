import { test } from "node:test";
import assert from "node:assert/strict";
import { createStateMachine } from "../../src/state/machine.js";
import { STATES, PRIMARY, AUXILIARY, canonical, statusText } from "../../src/state/states.js";
import { DEFAULTS, buildConfig } from "../../src/config.js";

/* A clock the test controls. */
function fakeTimers() {
  let now = 0, id = 0;
  const due = new Map();
  return {
    setTimeout: (f, ms) => { due.set(++id, { at: now + ms, f }); return id; },
    clearTimeout: (h) => due.delete(h),
    advance(ms) {
      const end = now + ms;
      for (;;) {
        const next = [...due.entries()].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
        if (!next) break;
        due.delete(next[0]); now = next[1].at; next[1].f();
      }
      now = end;
    },
    pending: () => due.size,
  };
}
function setup(overrides) {
  const timers = fakeTimers(), reports = [], changes = [];
  const config = overrides ? buildConfig(overrides) : DEFAULTS;
  const m = createStateMachine({ config, timers, report: (r) => reports.push(r) });
  m.on((c) => changes.push(c));
  return { m, timers, reports, changes, config };
}

test("the six primary states and three auxiliary states exist, with the agreed names", () => {
  assert.deepEqual(PRIMARY, ["idle", "listening", "thinking", "working", "working_harder", "speaking"]);
  assert.deepEqual(AUXILIARY, ["confirm", "error", "sleeping"]);
  assert.deepEqual(Object.keys(STATES).sort(), [...PRIMARY, ...AUXILIARY].sort());
  assert.equal(STATES.speaking.label, "Speaking");
  assert.equal(STATES.working_harder.label, "Working harder");
});

test("every time limit names a real config value, and every next state exists", () => {
  for (const [name, s] of Object.entries(STATES)) {
    if (s.timeout) {
      assert.equal(typeof DEFAULTS.timeouts[s.timeout], "number", `${name}: ${s.timeout}`);
      assert.ok(STATES[s.onTimeout], `${name}: onTimeout`);
    }
    for (const n of s.next) assert.ok(STATES[n], `${name} → ${n}`);
  }
  for (const name of ["idle", "sleeping"]) assert.equal(STATES[name].timeout, undefined, `${name} must not time out`);
  for (const name of Object.keys(STATES).filter((n) => !["idle", "sleeping"].includes(n)))
    assert.ok(STATES[name].timeout, `${name} needs a time limit`);
});

test("old names are still understood", () => {
  assert.equal(canonical("talking"), "speaking");
  assert.equal(canonical("harder"), "working_harder");
  assert.equal(canonical("working harder"), "working_harder");
  assert.equal(canonical("nonsense"), null);
});

test("a normal answer: idle → thinking → working → working_harder → speaking → idle", () => {
  const { m, changes, reports } = setup();
  for (const s of ["thinking", "working", "working_harder", "speaking", "idle"]) assert.equal(m.go(s), true, s);
  assert.deepEqual(changes.map((c) => c.to), ["thinking", "working", "working_harder", "speaking", "idle"]);
  assert.deepEqual(reports, []);
});

test("transitions not in the map are refused and reported, and the state stays put", () => {
  const { m, reports } = setup();
  m.go("thinking");
  m.go("sleeping"); // always allowed
  assert.equal(m.go("speaking"), false); // sleeping can only wake to idle
  assert.equal(m.state, "sleeping");
  assert.match(reports[0], /cannot move/);
  assert.equal(m.go("banana"), false);
  assert.match(reports[1], /unknown state/);
});

test("idle, error and sleeping can be reached from every state", () => {
  for (const from of Object.keys(STATES)) for (const to of ["idle", "error", "sleeping"]) {
    const { m, reports } = setup();
    m.force(from);
    m.go(to);
    assert.equal(m.state, to, `${from} → ${to}`);
    assert.deepEqual(reports, []);
  }
});

test("going to the same state changes nothing and does not restart its time limit", () => {
  const { m, timers, changes, config } = setup();
  m.go("thinking");
  timers.advance(config.timeouts.thinkingMs - 10);
  assert.equal(m.go("thinking"), false);
  timers.advance(20);
  assert.equal(m.state, "error");
  assert.equal(changes.length, 2);
});

test("every state with a time limit leaves it; error always comes back to idle", () => {
  for (const [name, s] of Object.entries(STATES)) {
    if (!s.timeout) continue;
    const { m, timers, config } = setup();
    m.force(name);
    timers.advance(config.timeouts[s.timeout] - 1);
    assert.equal(m.state, name, `${name} left too early`);
    timers.advance(1);
    assert.equal(m.state, s.onTimeout, `${name} should go to ${s.onTimeout}`);
    timers.advance(config.timeouts.errorRecoveryMs);
    assert.equal(m.state, "idle", `${name} should end in idle`);
    assert.equal(timers.pending(), 0, `${name} left a timer running`);
  }
});

test("a stuck thinking state times out to error with reason, then idle", () => {
  const { m, timers, changes } = setup({ "timeouts.thinkingMs": "5000", "timeouts.errorRecoveryMs": "1000" });
  m.go("thinking");
  timers.advance(5000);
  assert.deepEqual(changes.at(-1), { from: "thinking", to: "error", reason: "timeout" });
  assert.equal(statusText("error", { reason: m.reason }), "That took too long");
  timers.advance(1000);
  assert.equal(m.state, "idle");
});

test("leaving a state cancels its time limit", () => {
  const { m, timers, config } = setup();
  m.go("thinking");
  m.go("speaking");
  timers.advance(config.timeouts.thinkingMs + 1);
  assert.equal(m.state, "speaking");
});

test("guard: an exception or a rejected promise goes to error, then idle", async () => {
  const { m, timers, config, reports } = setup();
  m.go("thinking");
  m.guard(() => { throw new Error("boom"); })();
  assert.equal(m.state, "error");
  timers.advance(config.timeouts.errorRecoveryMs);
  assert.equal(m.state, "idle");

  m.go("thinking");
  await m.guard(async () => { throw new Error("async boom"); })();
  assert.equal(m.state, "error");
  assert.equal(reports.length, 2);
  assert.equal(m.guard((a, b) => a + b)(2, 3), 5, "guard passes results through");
});

test("a listener that throws does not stop the change or other listeners", () => {
  const { m, reports } = setup();
  let seen = 0;
  m.on(() => { throw new Error("bad listener"); });
  m.on(() => seen++);
  m.go("thinking");
  assert.equal(m.state, "thinking");
  assert.equal(seen, 1);
  assert.match(reports[0], /listener failed/);
});

test("fail while already in error does not restart recovery", () => {
  const { m, timers, config } = setup();
  m.fail("offline");
  timers.advance(config.timeouts.errorRecoveryMs - 1);
  assert.equal(m.fail("offline"), false);
  timers.advance(1);
  assert.equal(m.state, "idle");
});

test("status text uses the wake word and the error reason", () => {
  assert.equal(statusText("idle", { wake: "Nova", wakeOn: true }), "Say “Nova” to wake me");
  assert.equal(statusText("idle", { wake: "", wakeOn: true }), "Say “Orion” to wake me");
  assert.equal(statusText("idle", { wake: "Nova" }), "Type, or tap the mic to talk", "no wake-word promise until it is really listening");
  assert.equal(statusText("error", { reason: "offline" }), "Can't reach the model");
  assert.equal(statusText("error", {}), "Something went wrong");
  for (const s of Object.keys(STATES)) assert.ok(statusText(s), s);
});

test("extend restarts the current state's time limit (still hearing speech)", () => {
  const { m, timers } = setup({ "timeouts.listeningMs": "1000" });
  m.go("listening");
  timers.advance(800);
  assert.equal(m.extend(), true);
  timers.advance(800);
  assert.equal(m.state, "listening", "the limit started again");
  timers.advance(300);
  assert.equal(m.state, "idle");
  assert.equal(m.extend(), false, "idle has no limit to extend");
});
