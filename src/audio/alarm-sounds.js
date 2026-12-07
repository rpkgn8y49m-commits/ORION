/* Alarm sounds (Settings → Sounds → Alarms), synthesised (no files), in Orion's warm, bell-like style.
 * Alarms and timers ring with the one chosen; reminders keep the soft chime.
 *
 * ALARM_SOUNDS: { key: { name, desc } }   (the default is "horizon")
 * playAlarm(ctx, out, key, { volume }) → seconds until the phrase should repeat, or 0 if nothing played.
 *   One phrase each call; the window repeats it until you stop or snooze, at the volume alarmSwell(n, level) gives. */
export const ALARM_SOUNDS = {
  horizon: { name: "Horizon", desc: "Bells rising in the key of the launch, like the ring waking" },
  starlight: { name: "Starlight", desc: "A twinkling music box, high and light" },
  orbit: { name: "Orbit", desc: "Two soft pulses, then two higher: steady and hard to sleep through" },
  daybreak: { name: "Daybreak", desc: "A warm glow that swells slowly, with a glint at the top" },
  comet: { name: "Comet", desc: "Bright bell strikes, quick and clear: the most awake" },
};
export const ALARM_DEFAULT = "horizon";

/* Alarm volume (Settings → Sounds → Alarms), on its own, so a quiet Volume setting never silences an alarm:
 * soft stays gentle; everyday starts softly and is full after about a minute; intense is loud from the first ring. */
export const ALARM_VOLUMES = {
  soft: { name: "Soft", desc: "Gentle, and it stays gentle", from: 0.18, to: 0.32 },
  everyday: { name: "Everyday", desc: "Starts softly, full after about a minute", from: 0.3, to: 0.75 },
  intense: { name: "Intense", desc: "Loud from the first ring, for heavy sleepers", from: 0.9, to: 1 },
};
export const ALARM_VOLUME_DEFAULT = "everyday";
/* how loud the nth phrase plays (0 is the first) */
export const alarmSwell = (n, level = ALARM_VOLUME_DEFAULT) => { const v = ALARM_VOLUMES[level] || ALARM_VOLUMES[ALARM_VOLUME_DEFAULT]; return v.from + (v.to - v.from) * Math.min(1, n / 18); };

const LEVEL = { horizon: 1.6, starlight: 2.15, orbit: 4.1, daybreak: 3.6, comet: 1.6 };
let VERB = null;
function verb(ctx, out) {
  if (VERB && VERB.context === ctx) return VERB;
  const SR = ctx.sampleRate, ir = ctx.createBuffer(2, SR * 2.8, SR);
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3); }
  VERB = ctx.createConvolver(); VERB.buffer = ir; const g = ctx.createGain(); g.gain.value = 0.3; VERB.connect(g).connect(out);
  return VERB;
}

export function playAlarm(ctx, out, key, { volume = 1 } = {}) {
  if (!ctx || !out || ctx.state !== "running" || volume <= 0) return 0;
  const rv = verb(ctx, out), t = ctx.currentTime + 0.03;
  volume *= LEVEL[key] || 1; // the five evened out (measured), and a little louder than the chimes: it's an alarm
  const hz = (m) => 440 * 2 ** ((m - 69) / 12);
  const bus = (pan = 0, wet = 0.4) => { const g = ctx.createGain(); g.gain.value = volume; const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(out); const s = ctx.createGain(); s.gain.value = wet; p.connect(s).connect(rv); return g; };
  const env = (g, at, a, peak, d) => { g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(peak, at + a); g.gain.exponentialRampToValueAtTime(0.0001, at + a + d); };
  const tone = (dest, f, at, a, peak, d, type = "sine") => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.value = f; env(g, at, a, peak, d); o.connect(g).connect(dest); o.start(at); o.stop(at + a + d + 0.05); };
  const bell = (m, at, v, pan = 0, len = 2.2) => { const dest = bus(pan, 0.5); for (const [r, k, d] of [[1, 1, 1], [2, 0.42, 0.65], [2.76, 0.26, 0.45], [5.4, 0.1, 0.22]]) tone(dest, hz(m) * r, at, 0.004, v * k, len * d); };

  if (key === "horizon") { // A major, rising: A, C#, E, A, then the high E
    [[57, 0], [61, 0.28], [64, 0.56], [69, 0.84], [76, 1.2]].forEach(([m, d], i) => bell(m, t + d, i === 4 ? 0.11 : 0.15, (i - 2) * 0.2, 2.4));
    return 3.2;
  }
  if (key === "starlight") { // a music box: quick arpeggio up and back
    const dest = bus(0, 0.55);
    [88, 92, 95, 100, 95, 92, 97, 100].forEach((m, i) => { const at = t + i * 0.16; tone(dest, hz(m), at, 0.003, 0.09, 0.9); tone(dest, hz(m) * 3, at, 0.002, 0.015, 0.25); });
    return 2.4;
  }
  if (key === "orbit") { // two soft pulses, two higher; rounded, not a buzzer
    const dest = bus(0, 0.25);
    [[76, 0], [76, 0.22], [81, 0.62], [81, 0.84]].forEach(([m, d]) => { tone(dest, hz(m), t + d, 0.012, 0.2, 0.16); tone(dest, hz(m) * 2, t + d, 0.01, 0.03, 0.1); });
    return 1.8;
  }
  if (key === "daybreak") { // a warm chord swelling, then a glint
    const dest = bus(0, 0.6), lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.setValueAtTime(400, t); lp.frequency.exponentialRampToValueAtTime(2400, t + 1.8); lp.frequency.exponentialRampToValueAtTime(700, t + 3.4); lp.connect(dest);
    for (const m of [57, 64, 69, 73]) for (const det of [-7, 7]) { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = "sawtooth"; o.frequency.value = hz(m); o.detune.value = det;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.03, t + 1.7); g.gain.exponentialRampToValueAtTime(0.0001, t + 3.4); o.connect(g).connect(lp); o.start(t); o.stop(t + 3.5); }
    bell(88, t + 1.6, 0.06, 0.3, 1.6); bell(93, t + 1.85, 0.045, -0.3, 1.4);
    return 3.8;
  }
  if (key === "comet") { // three bright strikes, the last one higher
    [[84, 0], [84, 0.2], [91, 0.4]].forEach(([m, d], i) => bell(m, t + d, 0.16, (i - 1) * 0.25, 1.1));
    return 1.5;
  }
  return 0;
}
