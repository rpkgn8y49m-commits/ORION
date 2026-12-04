/* Orion's state machine: the only place the current state changes.
 *
 * Guarantees:
 *  - only transitions listed in states.js happen (idle, error and sleeping are reachable from anywhere)
 *  - every state with a time limit leaves it when the limit runs out (config.timeouts)
 *  - error always returns to idle after config.timeouts.errorRecoveryMs
 *  - work wrapped in guard() that throws or rejects sends the machine to error, and so back to idle
 *
 * Pure logic: no DOM. Timers are injectable so tests can drive time.
 */
import { STATES, ALWAYS_ALLOWED, canonical } from "./states.js";

export function createStateMachine({
  config,
  timers = { setTimeout: (f, ms) => setTimeout(f, ms), clearTimeout: (h) => clearTimeout(h) },
  report = (msg) => console.error(msg),
  initial = "idle",
} = {}) {
  if (!config?.timeouts) throw new Error("createStateMachine needs the config");
  let state = canonical(initial) || "idle", reason = null, timer = null, seq = 0;
  const listeners = new Set();

  const allowed = (from, to) => from === to || ALWAYS_ALLOWED.includes(to) || STATES[from].next.includes(to);

  function arm() {
    if (timer !== null) timers.clearTimeout(timer);
    timer = null;
    const def = STATES[state];
    if (!def.timeout) return;
    const ms = config.timeouts[def.timeout];
    const mine = seq;
    timer = timers.setTimeout(() => {
      if (mine !== seq) return; // a later change already moved on
      timer = null;
      enter(def.onTimeout, def.onTimeout === "error" ? "timeout" : `${state}-timeout`);
    }, ms);
  }

  function enter(to, why) {
    const from = state;
    state = to; reason = why ?? null; seq++;
    arm();
    const change = { from, to, reason };
    for (const fn of [...listeners]) {
      try { fn(change); } catch (e) { report(`Orion state listener failed: ${e?.message || e}`); }
    }
    return true;
  }

  /* Move to another state. Same state: no change, timers keep running. Returns whether it moved. */
  function go(name, why) {
    const to = canonical(name);
    if (!to) { report(`Orion state: unknown state "${name}"`); return false; }
    if (to === state) return false;
    if (!allowed(state, to)) { report(`Orion state: "${state}" cannot move to "${to}"`); return false; }
    return enter(to, why);
  }

  /* Developer drawer and test hook only: jump to any state, still with its time limit. */
  function force(name, why = "forced") {
    const to = canonical(name);
    if (!to) { report(`Orion state: unknown state "${name}"`); return false; }
    return to === state ? false : enter(to, why);
  }

  /* Something failed: show the error, then return to idle. */
  const fail = (why = "default") => (state === "error" ? false : enter("error", why));

  /* Run work so that any exception or rejection ends in error → idle instead of a stuck state. */
  function guard(fn, why = "default") {
    return (...args) => {
      try {
        const r = fn(...args);
        return r && typeof r.then === "function" ? r.catch((e) => { report(`Orion: ${e?.message || e}`); fail(why); }) : r;
      } catch (e) {
        report(`Orion: ${e?.message || e}`);
        fail(why);
      }
    };
  }

  return {
    get state() { return state; },
    get reason() { return reason; },
    go, force, fail, guard,
    /* Still active (for example, still hearing speech): restart the current state's time limit. */
    extend: () => { if (!STATES[state].timeout) return false; seq++; arm(); return true; },
    reset: (why = "reset") => (state === "idle" ? false : enter("idle", why)),
    on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    dispose() { if (timer !== null) timers.clearTimeout(timer); timer = null; listeners.clear(); },
  };
}
