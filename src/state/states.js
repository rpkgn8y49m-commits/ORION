/* Orion's states: what each one means, how it looks, how long it may last and where it may lead.
 * Only state/machine.js changes the current state; everything else reads these definitions. */

export const PRIMARY = ["idle", "listening", "thinking", "working", "working_harder", "speaking"];
export const AUXILIARY = ["confirm", "error", "sleeping"];

/* label: short name; colour: RGB used by the orb, glow and status text; spin: ring speed;
 * energy: how lively the backdrop gets; timeout: config.timeouts key (none = may last forever);
 * onTimeout: where an overrun goes; next: states it may move to (idle, error and sleeping are always allowed). */
export const STATES = {
  idle: { label: "Idle", colour: [239, 229, 207], // white gold; the Metal setting replaces it (ui/metal.js)
    spin: 0.15, energy: 0,
    next: ["listening", "thinking", "speaking", "confirm"] },
  listening: { label: "Listening", colour: [255, 246, 226], spin: 0.4, energy: 0.3,
    timeout: "listeningMs", onTimeout: "idle", next: ["thinking", "speaking", "confirm"] }, // confirm: back to the card after hearing your answer
  thinking: { label: "Thinking", colour: [170, 146, 255], spin: 1.4, energy: 0.8,
    timeout: "thinkingMs", onTimeout: "error", next: ["working", "working_harder", "speaking", "confirm"] },
  working: { label: "Working", colour: [96, 214, 214], spin: 1.8, energy: 1,
    timeout: "workingMs", onTimeout: "error", next: ["working_harder", "speaking", "confirm", "thinking"] },
  working_harder: { label: "Working harder", colour: [255, 150, 80], spin: 3.2, energy: 1.5,
    timeout: "workingHarderMs", onTimeout: "error", next: ["working", "speaking", "confirm", "thinking"] },
  speaking: { label: "Speaking", colour: [120, 182, 255], spin: 0.5, energy: 0.5,
    timeout: "speakingMs", onTimeout: "idle", next: ["thinking", "listening"] },
  confirm: { label: "Needs your OK", colour: [255, 204, 92], spin: 0.3, energy: 0.4,
    timeout: "confirmMs", onTimeout: "idle", next: ["thinking", "working", "working_harder", "speaking", "listening"] }, // listening: for a spoken yes or no
  error: { label: "Error", colour: [255, 98, 98], spin: 0.08, energy: 0.2,
    timeout: "errorRecoveryMs", onTimeout: "idle", next: ["thinking", "listening"] },
  sleeping: { label: "Sleeping", colour: [130, 140, 170], spin: 0.05, energy: 0, next: [] },
};

export const ALWAYS_ALLOWED = ["idle", "error", "sleeping"];

/* Older names still accepted from outside (test hook, saved data). */
export const ALIASES = { talking: "speaking", harder: "working_harder", "working harder": "working_harder", asleep: "sleeping" };

export const canonical = (name) => (STATES[name] ? name : ALIASES[name] && STATES[ALIASES[name]] ? ALIASES[name] : null);

/* What the status line says. ctx: { wake: wake word, wakeOn: whether it is really being listened for
 * (not yet: it comes with the desktop app), reason: why the state was entered } */
const ERROR_TEXT = {
  offline: "Can't reach the model",
  timeout: "That took too long",
  default: "Something went wrong",
};
export function statusText(name, { wake = "Orion", wakeOn = false, reason } = {}) {
  switch (name) {
    case "idle": return wakeOn ? `Say “${wake || "Orion"}” to wake me` : "Type, or tap the mic to talk";
    case "listening": return "Listening…";
    case "thinking": return "Thinking…";
    case "working": return "Working…";
    case "working_harder": return "Working harder…";
    case "speaking": return "Speaking";
    case "confirm": return "Needs your OK";
    case "error": return ERROR_TEXT[reason] || ERROR_TEXT.default;
    case "sleeping": return "Sleeping. Microphone off";
    default: return "";
  }
}
