/* The tools Orion has today. Add a tool: write its file, then list it here. */
import { createToolRegistry } from "./registry.js";
import { sendMessage } from "./send-message.js";
import { showBriefing } from "./briefing.js";
import { getWeather } from "./weather.js";
import { checkEmail, readEmail, checkMessages, readMessage } from "./mail.js";
import { CONTROL_TOOLS } from "./control.js";

export const DEFAULT_TOOLS = [sendMessage, showBriefing, getWeather, checkEmail, readEmail, checkMessages, readMessage, ...CONTROL_TOOLS];

export function createDefaultTools({ config }) {
  const r = createToolRegistry({ config });
  DEFAULT_TOOLS.forEach((t) => r.register(t));
  return r;
}
