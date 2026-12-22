# Orion

Personal AI assistant with its own interface. It is not Jarvis-like and never butler-toned.
Targets: browser, then desktop apps for Windows 11 (GMKtec M6 Ultra mini PC, the always-on hub)
and macOS (MacBook; Apple Personal Voice there only). Keep src/ platform-neutral.

## Status
Where we left off (the mini PC set-up, what to do next, how to work with the user): docs/handover.md: read it first.
Plans, decisions and the agreed to-do order: docs/ROADMAP.md (read it at the start of a session).
How Orion behaves, apart from its look: docs/behaviour-profile-2.md (profile 1 plus the Professor tone, 9 Dec), the user's
current baseline for future designs ("use behaviour profile 2"; profile 1 stays as it was). Keep it in step when agreed
behaviour changes; a change to the baseline itself becomes profile 3.
The restructure is in progress on branch `restructure`.
Done: styles in styles/, state machine in src/state/, backdrop in src/ui/backdrop/
(themes.js is the one theme list, renderer.js the WebGL renderer, shaders/ the GLSL; all shared
with dev/theme-gallery.html), AI client and prompts in src/ai/ (backends: preview, and cloud =
Claude Haiku 5.5 through the server proxy scripts/ai-proxy.mjs; local comes with the mini PC),
tools in src/tools/, the conversation logic in src/core/assistant.js, the wordmark in
src/ui/wordmark.js (Halo lettering), the launch sound in src/audio/launch.js and voice typing in src/voice/listen.js
(browser speech recognition; the wake word: voice/wake.js, through Whisper on this machine).
Also moved: settings (src/settings.js), the chimes and interface sounds (src/audio/sounds.js), the
computer's voices (src/voice/device-voice.js), drawing the O (src/ui/orb.js), the waveform
(src/ui/waveform.js), the Settings menu (src/ui/settings-menu.js) and small helpers (ui/dom.js, ui/draw.js).
Tidied out of app-legacy.js as factories given what they need (December): tasks and notes on screen
(ui/tasks-view.js, ui/notes-view.js), the weather card and its settings (ui/weather-view.js), the Outlook panel
(ui/outlook-panel.js), the note window and the calculator (ui/list-window.js, ui/calculator-window.js), Settings'
choice lists and voice list (ui/settings-choices.js, ui/voice-choices.js), the developer drawer (ui/dev-drawer.js),
the floating O (ui/floating-o.js) and the photos and files tray (ui/attach-tray.js).
Moved out of app-legacy.js on 17 Dec (the user's request: tidy, nothing cut, no change in behaviour; each step checked with
npm test and the page in a browser): special days (ui/day-touches.js), the Compromised theme's commands (ui/compromised.js),
the email and message cards (ui/mail-cards.js), alarms, timers and reminders ringing (ui/reminder-ring.js), Settings by
voice carried out (ui/settings-actions.js), what each Settings control does (ui/settings-controls.js), the wake word's
wiring (voice/wake-word.js) and sleep when idle (ui/sleep-when-idle.js). app-legacy.js went from 1015 to about 830 lines.
Pattern: a factory given what it needs; state that the rest still reads (setOpen, ringing) is kept in step by a callback.
Still to move: src/app-legacy.js holds the rest (the conversation on screen, settings sync and controls, views,
mail cards, reminders ringing, start-up and boot, the frame loop, mic and keys), now mostly wiring; its `ui` object is the adapter core/assistant.js talks to.
Each step moves one part into its target module below; when it is empty, delete it.
Keep the app looking and behaving the same until the restructure is reviewed.

## Architecture (target)
- index.html: markup only. Styles in styles/, code in src/ as native ES modules (no bundler).
- src/main.js wires modules together; no logic of its own.
- Flow: ui → core/assistant → state/machine + ai/client + tools/registry → ui (via events).
- ui/ renders only. It never calls ai/, tools/, platform/ or storage directly.
- ai/client.js is the only way to reach a model. Backends in ai/backends/
  (preview, local, cloud) share one interface:
  ask({messages, system, tools, depth, signal}) → async stream of
  {type: "progress"|"text"|"tool_call"|"done"|"error"}. The client enforces
  config.ai.requestTimeoutMs and always ends with one done or error.
- cloud: the page posts to config.ai.endpoints.cloud; scripts/ai-proxy.mjs holds the key and calls
  Claude with the official SDK, streaming the same events back as NDJSON.
- local (ai/backends/local.js page side, scripts/local-proxy.mjs server side): the model on this machine, OpenAI-style
  (Ollama or LM Studio at ORION_LOCAL_URL; ORION_PUBLIC_MODEL_LOCAL names it, e.g. qwen3:14b). Setting ORION_LOCAL_URL tells
  the page (ai.hasLocal); with no Claude key the local model alone answers. Qwen's <think> text is never shown or spoken.
  The Orion server wakes the model when it starts and every local.keepWarmMin (20) minutes with a one-word request
  (local-proxy keepWarm), so after a restart the first question doesn't wait a minute while LM Studio loads it.
- Hybrid = local first, Claude only when needed (the user's rule: it keeps Claude use and cost down and is quicker, since
  most requests never leave the machine). Each turn: 1. the local model answers or uses Orion's tools; 2. if it says it
  can't (it replies ESCALATE: <search words>, or "I can't access real-time…"), Orion searches the web from this machine
  (ORION_SEARCH: searxng on the mini PC, or brave; none skips this) and the local model tries again with the results; 3. if it
  still can't (or replied ESCALATE: none: too hard, a long document), or nothing answers on this machine, Claude answers
  the same conversation, with its own web search. Photos and files go straight to Claude. Offline, Orion says Claude needs the
  internet. The steps show as "Thinking on this machine", "Searching the web", "Asking Claude". Local never hands on.
  Local with web search (P.localWeb; ai/backends/local.js web: true, local-proxy LOCAL_NOTE.web, webOnly): steps 1 and 2
  only; if the search can't help, Orion says so plainly (LOCAL_WEB_MESSAGES), never Claude.
- Tones (ai/prompts.js TONES; Settings → General → Tone, or "set the tone to …"): Calm (default), Bright, Precise and
  Professor (agreed 9 Dec: an erudite university professor's vocabulary, still clear; richWords swaps the core
  "plain words" line for SPOKEN_RICH, and settingsNote says which rule wins when the tone changes mid-conversation;
  "esteemed" never aimed at the user, so the no-flattery rule holds). The device voice speaks it a touch slower and lower.
- Sport and news: the system prompt tells Claude to look on BBC Sport first for sport (agreed 9 Dec) and BBC News first for
  news (17 Dec), and say so (another reliable site if it isn't there); the local model puts BBC Sport or BBC News in its
  search words, and local.js searchWords keeps BBC Sport to sport questions and adds BBC News to news ones. Asked for the news or sport in general (local-proxy feedFor, 19 Dec: a web search gave page headings, which
  the local model read out), the Orion server reads BBC's own top stories instead (search.newsFeed, search.sportFeed: RSS) and the
  local model gives the first five as headlines; anything in particular still searches.
- Testing models: `npm run models:test -- --model qwen3:8b,qwen3:14b` asks each model 32 everyday Orion requests with the
  real system prompt and tools (scripts/model-test.mjs CASES) and scores them: the right tool with sensible details, a plain
  answer, or handing on what needs current information instead of making it up. Results in test-output/model-tests/.
- Speed of a model server (20 Dec, the user's DSpark and LFM2.5-24B-A2B tests): `npm run llm:bench -- --url
  http://127.0.0.1:8080 --label baseline` (scripts/llm-bench.mjs) streams four everyday requests and gives medians of the
  first token, the first answer word, the first whole sentence (when Orion could start speaking), tokens a second and, on
  llama-server with speculative decoding, the draft tokens accepted; --out adds rows to a CSV.
- History is append-only (Claude checks that earlier turns, thinking included, are unchanged):
  the system prompt is fixed for a conversation; a settings change rides on the next user message
  as a note (prompts.settingsNote); every message also carries the time it was sent (prompts.timeNote), so the time
  Orion gives is never the time the conversation started; Claude's replies are kept as `raw` and sent back exactly.
- core/assistant.js runs a turn: it moves the state machine, loops tool results back to the model
  (up to config.ai.maxToolRounds) and drives the screen through a small ui adapter.
- tools/: one file per capability: {name, description, input schema, needsApproval,
  run(input, ctx) → data}. registry.run always returns {ok: true, data} or {ok: false, error}. Registered in tools/registry.js, which validates
  input, applies config.tools.timeoutMs and requests approval before anything that sends,
  buys or deletes.
- platform/: adapters for everything the host provides (Claude page abilities: ask Claude,
  dictation, voice, connectors, saved data, desktop install; browser APIs; later desktop
  apps). Backends and tools reach the outside world only through platform/.
- Themes: one list in ui/backdrop/themes.js. Bright themes set `light: "warm"|"cool"`, which switches
  the interface to light mode (styles/light.css). Automatic (on by default, 09:00 to 17:00) picks a
  daytime and an evening theme; choosing a theme by hand turns it off.
- Launch: the wordmark's letters grow in turn while the launch sound (audio/launch.js: Choir,
  Crystal or Horizon) sings the name, one note per letter; both use the version's timing.
  Studio engine (audio/launch-studio.js, 16 Dec, for the user to compare: an ensemble of voice-like waves, five
  resonances, a real room, master EQ and glue; studioGain matches the classic loudness): scheduleLaunch(..., { engine:
  "studio" }). DEFAULT_LAUNCH_ENGINE is "studio" (the user liked the samples, 16 Dec); "classic" stays available. Chimes gained four studio styles played
  through a better room (sounds.js hall: Singing bowl, Celesta, Felt piano, Glass harmonica); the default stays Soft chimes.
  Start-up (Settings → Sounds → Start-up screen, on by default; launch D6, agreed from mock-ups; ui/cine-launch.js): every
  start, full screen over everything, near black with stars and a very fine faint grain, while the start-up music plays
  (audio/boot-music.js, the "Cinematic" cue: a low hum, heartbeats, a rising tone, a big hit; Start-up music turns it off).
  Close on where the first O will be: nothing of the name is there at the start (16 Dec, the user's wish: the close-up is
  only the light in the dark); a point of light appears on Orion's ring, just above the name (RING_START), on the
  first heartbeat (never before) and pulses with each beat; on the hit it blooms (no sparks) and the ring shines into
  existence there, drawing itself round (20 Dec, the user's wish: no close-up and no pull back, everything starts where it
  ends; cine-launch.js ZOOM, ?launch=zoom shows the old camera); then the name appears from nothing letter by letter, each
  fading up and rising on its note as Orion sings its name, the first O first (the launch sound, when the music has finished); then a white bar crosses the letters on a slight diagonal, seen only on the letters, in
  silence (the crystal-glass tap, audio/glass-tap.js, was dropped 16 Dec: the user hated the ding); then the picture fades onto Orion's own ring and name, whose normal launch started silently underneath. A
  faint "Tap to skip": a tap or any key goes to Orion's own launch at once (sung, unless the name is already being sung).
  Agreed since (mock-ups): the start screen is the opening's own black with a small breathing ring and "CLICK ANYWHERE
  TO BEGIN", Orion unseen behind it; the click fades only those. At the end the name stays and becomes Orion's own; the
  picture's ring goes and Orion's own ring draws itself on again, flashes and all; then the name fades out quickly and the
  clock fades in. ?handoff=fade shows the old crossfade.
  Reduced motion skips it. At every launch (and waking) each letter appears from nothing on its note, grows a little past its
  size and settles (components.css wl-pop, 16 Dec: nothing of the name shows before its note); the wordmark's svg draws
  past its box (overflow visible) so the grown letter is never cut off. The letters' shadows were dropped (16 Dec).
  Waking from sleep sings the name again at its usual speed (Sing when waking), but not when the mic woke it.
  Without the start-up screen the sound plays on the first launch of the day by default (Play the launch sound).
  Browsers hold sound back until a click or key press, so while sound is held back and will play, a start screen
  ("Click anywhere to begin") takes that click first; on the hub, Edge may play sound at once and skips it.
- No top bar. Top left: the logo (the ORION wordmark with Orion's ring, in the state colour, running through the
  gaps beside R I O, so the first O and the N sit outside it).
- Lettering: Halo only (agreed from the mock-ups, 16 Dec): Sora Light (200), widely spaced, self-hosted in assets/fonts
  (OFL; Sora 600 for the takeover's ERROR), laid across Orion's ring like an eclipse: R, I and O inside the ring, the first
  O and the N outside, the ring through the gaps either side with the same clear gap (wordmark.js LETTERS and RING, worked
  out from the font's metrics; tests/unit/launch.test.js checks the gaps). The big name is WIDTH_PER_R (3.385) times the
  ring's radius wide (layouts.css; on a narrow phone it may shrink to 96% of the width), and the inner ring fades while
  the name shows (cur.name). Orion's ring is half its old weight in every state (orb.js RING_WEIGHT, the user's wish,
  16 Dec), matching the letters' line; the start-up picture's ring too. While the name shows (dark themes), the ring is an
  eclipse like the icon (orb.js eclipse()): a darker moon inside, a faint night-blue glow round it and a warm flare with one
  fine ray at the top right, fading with the name. In the metal (dark themes), a deeper metal (Ivory) or deep ink (cool bright themes). It
  replaced Frontier Blade (Tomorrow ExtraBold Italic with cut O's), which replaced Russo One / Audiowide (too like a film
  studio's mark): bring none of them back.
  The app icon is the eclipse (agreed from the mock-ups, 16 Dec): a fine white-gold ring round a dark moon with a faint
  cool rim, a soft corona and a warm flare at the top right, on a faint night-blue glow. Sources assets/icon.svg,
  icon-small.svg (taskbar and tab sizes: bolder ring, no ray) and icon-square.svg (full bleed: 180, 512); the PNGs and
  windows/orion.ico are rendered from them in headless Chrome.
- Metal (Settings → Look → Ring colour; ui/metal.js): White gold (default, the brand), Champagne, Platinum or Yellow gold.
  It changes only Orion's ring at rest (and the clock, which follows the ring); the lettering, --acc and --mt always stay
  White gold's, and the lettering always follows the theme (the Lettering choice is hidden): the user's decision.
  It is Orion's resting colour on themes without their own (Clear Sky and Fresh Paper keep blue), the
  lettering's gradients (#wgB, #wgD), --acc and --mt, the travelling light and the theme thumbnails. The small logo
  has its own paler gradient (#wgL: warm silver for White gold, which looked too golden at that size).
- Launch: the ring draws on in 1.1 s with round ends, a clean flash where it starts and where it joins
  (no electric sparks: they looked cheap); the name lies across the ring (see Lettering).
  The travelling light is a soft pulse (chosen from mock-ups over the angled bar, whose jumps showed at low frame
  rates): it fades in, drifts about 50 degrees and fades out every 4.6 s, somewhere new each time.
  On every theme the glint is kept on the ring itself (clipped to its band: no fuzzy ball past its edges, the user's choice).
  Dark themes have the same deeper turning shading as the light ones, its darker bands in the ring's own colour (option A).
  Light themes have no travelling light (it could only show as a dark smudge on a pale ring): instead the ring's slowly
  turning shading is deeper, with near-white highlights (LIGHT_TONES peak, peak2; option 3, chosen from mock-ups).
  The ring starts on itself just above the name, beside the first O (wordmark.js RING_START), and draws round to meet itself.
- Moons (orb.js moons()): three tiny rings replace the old dots, each at its own speed. Per state: drift round
  the top at rest; gather at the top and swell with your words while listening; calmer while thinking
  or working; pulse with the voice while speaking; hold still at the top for your OK; gather aside and dim asleep.
- Mic in the O: stays on at least 1 s after listening starts, and 0.5 s after the last words arrive
  (voice typing's interim results), so a quick "yes" does not blink it.
- Weather (platform/weather.js page side, scripts/weather-proxy.mjs server side, tools/weather.js): Settings →
  General → Weather takes a town (Find, then pick if several match) or "Use my location"; kept as
  P.wx = { name, lat, lon }, rounded to 2 decimal places. The Weather card shows "Weather · Town", the
  live temperature, condition, wind, tonight's low and "Rain in about N minutes" when the next two hours
  bring it; refreshed every config weather.refreshMin. get_weather answers "what's the weather?",
  "will it rain?", "weather in Paris". No server (the online preview) or no place: the sample card stays.
- Email and messages (connectors/mail.js, tools/mail.js: check_email, read_email, check_messages,
  read_message; replies through send_message with to and via): the cards orbit Orion like the briefing,
  in a second set (#mailp; one set at a time; Escape or the briefing button closes it; after Orion has read
  one and rested ui.cardsFadeAfterMs, the set fades away by itself; talking again keeps it). Tapping a card
  reads it. "Read Jordan's" brings that card round and marks it. Until Outlook (Microsoft sign-in) and
  the Mac's Messages are connected the source is a sample inbox, each card marked Sample.
- Windows (windows/): "Install Orion.cmd" runs install.ps1 (winget Node.js LTS and Git, npm install,
  .env from .env.example opened in Notepad and never filled in, Start menu and desktop shortcuts, and
  asks before the Startup shortcut and powercfg). start-orion.ps1 starts serve.mjs hidden through cmd
  (log in %LOCALAPPDATA%\Orion) unless Orion already answers, then Edge (else Chrome) with --app,
  --start-fullscreen and its own profile (%LOCALAPPDATA%\Orion\browser) so the mic permission sticks
  and the launch sound may autoplay. With ORION_VOICE_LOCAL_URL and ORION_VOICE_LOCAL_SAMPLE in .env it also starts Pocket TTS
  hidden (uvx, tokenizers pinned to 0.22.1; log voice.log) unless its /health answers; stop-orion.ps1 stops it by that port.
  Before the Orion server it starts the brain: if ORION_LOCAL_URL is on this machine and its /models does not answer, it runs
  LM Studio's `lms server start --port <that port>` hidden (%USERPROFILE%\.lmstudio\bin\lms.exe; LM Studio 1.2 has no
  start-on-login setting) and waits up to 30 s; the model loads when first asked (just-in-time loading, on).
  Web search for Local and Hybrid (17 Dec, the user's choice: free and self-hosted): SearXNG inside Ubuntu on WSL, installed
  by windows/searxng-setup.sh (run once in Ubuntu: ~/searxng, settings.yml with JSON on, 127.0.0.1:8888, run.sh); with
  ORION_SEARCH=searxng and ORION_SEARCH_WSL=Ubuntu in .env the shortcut starts it hidden (log search.log) unless it answers,
  and stop-orion.ps1 stops it. .sh files are LF (.gitattributes).
  If LM Studio's server stops while Orion runs, the Orion server starts it again itself (local-proxy reviveLocal: Windows
  only, at most every 2 minutes, when a question or the keep-warm ping finds nothing answering; 17 Dec), loads Orion's model
  with `lms load <model> -y` when LM Studio answers "No models loaded" (19 Dec; start-orion.ps1 does the same at start), and logs why the
  local model didn't answer (never the conversation). windows/check-orion.ps1 checks every part (server, LM Studio and a
  one-word question, Claude, Whisper, Pocket TTS, SearXNG, sound devices, the log's last lines) into Desktop\Orion check.txt.
  stop-orion.ps1 and update-orion.ps1 too. .ps1/.cmd are CRLF
  (.gitattributes) and ASCII only (Windows PowerShell 5.1). serve.mjs explains EADDRINUSE plainly.
  Tested on a cloud Windows machine (12 Dec): branch `wintest` runs .github/wintest/run.ps1 on GitHub Actions (install,
  shortcuts, start/stop/update, safety, npm test, Edge); results land on branch `wintest-results` (latest/summary.md). 31 checks pass.
- Outlook (scripts/outlook-proxy.mjs server side, connectors/outlook.js page side): Microsoft's device
  code sign-in (Settings → Privacy → Connections → Connect shows a code for microsoft.com/link), on the
  consumers authority with offline_access User.Read Mail.Read Mail.Send. Needs ORION_MS_CLIENT_ID in .env
  (an app registered at entra.microsoft.com for personal accounts, public client flows on; not a
  secret). The sign-in lives in .orion-outlook.json beside .env (mode 600, git-ignored; serve.mjs serves
  no hidden files); the page never sees a token. Once connected, check_email/read_email use the real
  inbox (on every brain; on Local nothing goes to Claude). send_message has a prepare step (registry: prepare runs before the
  approval question): ui.prepareSend finds the real address from past mail (or the email being
  answered, reply_to), so the question reads "Send to Jordan Hale (jordan@…)" or "Reply to …"; no
  address found means it stops before asking. ui.sendMail sends only after Approve. Texts stay preview.
  tests/unit/outlook.test.js runs it all against a stand-in Microsoft.
- Reliability (roadmap 6b, 16 Dec; core/assistant.js): an answer that fails before any words (Claude busy, or something
  went wrong) is quietly tried once more (config ai.retryAfterMs) with the step "Trying again"; if Claude still can't (offline,
  busy, no key, refused for credit), on Hybrid and Cloud the model on this machine answers the rest of the turn and says first
  FALLBACK_NOTE ("I can't reach Claude right now, so this answer is from the model on this machine."); Local never goes to
  Claude. Both down: one plain message ("both-down"). Errors are spoken in a spoken conversation (tell), and a stuck answer
  (the state's time limit) says "That was taking too long, so I stopped". Private listening tells Whisper not answering
  ("private-down") from the server down. Going offline or back online shows a short notice. In Hybrid, a local reply that only
  says it couldn't search or look something up goes to Claude (local-proxy CANT), and such earlier replies are left out of
  what the local model sees (it copied them). A local reply that only promises to act ("I'll check the weather", no tool
  used; local-proxy PROMISE, 17 Dec) is sent back once to do it now; still only a promise, Hybrid hands it to Claude. Every
  local note also tells the model to use the tool at once (ACT). A local reply that says it closed something (CLAIMS_CLOSED)
  with no tool really calls close_screen. A local call to an email or message tool is dropped unless
  the question (or the conversation just before it) is about email or messages (local-proxy mailWanted, 18 Dec: "news
  headlines" listed emails from BBC News); the question then searches or goes to Claude as usual.
  scripts/local-repair.mjs (19 Dec) mends the usual small-model slips from the user's own words before anything runs: tool
  names that don't exist (read_messages → check_messages; an "escalate" or "web_search" call → hand on), read_email with
  nobody named → check_email, the note's name from "my shopping list", "take eggs off…" → remove_from_note, a news / sport /
  price / opening-times question answered with an unrelated tool → hand on, "I'm not able to … in real time" or "Sorry, I
  can't …" → hand on (Hybrid). Small talk ("how are you today?", SMALL_TALK, 20 Dec: it answered about not knowing where
  the user is, after a weather question) keeps the model's own short reply, or else a friendly line (SMALL_TALK_REPLIES),
  never a tool or a hand-on; the system prompt says conversations wander and a message is tied to the last topic only
  when it clearly refers back.
- Sleep when idle (16 Dec, the user's wish; Settings → General → Go to sleep when idle: 10, 20 or 30 minutes (default) or
  Never, P.sleepAfter): resting on the assistant page with no touch, key or state change for that long, Orion sleeps quietly
  (no chime). Say "Orion" (wake word) or tap to wake.
- Waiting (16 Dec, option C chosen from the samples page; orb.js RING_WAIT = "moons"): while you pause and while Orion
  thinks or works, the ring stays whole and still and nothing turns (the inner dashed rings stand still, no working arcs);
  only the three moons move, spreading a third of the way round from each other and circling together (faster working,
  faster still working harder). The pause line and the split ring below are kept behind RING_WAIT = "split", off.
- Pause line (orb.js, agreed from the mock-up 9 Dec; off since 16 Dec, see Waiting): while listening, the moment you pause (after 0.25 s) a faint line
  travels round just inside the ring, from the top, over the end pause (app-legacy cur.pz); it pulls straight back when
  you carry on, completes and fades as Orion starts thinking; the moons' sway calms as it goes. Same colours as the ring
  (deep ink on light themes).
- Pipeline page (ui/pipeline-view.js, styles/pipeline.css, #v-pipe; agreed from the mock-up 10 Dec): Settings → How Orion
  hears, thinks and speaks (at the foot of Settings; Escape closes the list, then goes back). The four steps (waking,
  listening, thinking, speaking) in a strip with the last answer's times (core/timings.js) and the aim of about 1 s, then a
  card per step: pick one way (the same settings as Settings: brain, your voice or the computer's), and Change on each step
  lists what is installed: the local models (scripts/models-proxy.mjs: Ollama's /api/tags, or /v1/models, with each one's
  latest `npm run models:test` score), the Claude models in ORION_PUBLIC_MODEL_CLOUD_CHOICES, the computer's voices (▶ to
  hear one). The pick shows everywhere (P.localModel, P.cloudModel; empty = the .env default); the page sends it as `model`
  and the server checks it (models-proxy SAFE_MODEL; ai-proxy cloudModel: only the list). A new local model is used at once;
  a new Claude model from the next conversation (Claude checks earlier turns are unchanged). Green: what the last answer
  really used (assistant ui.answered: local, Claude or both; the voice that spoke); orange: where it fell back (your voice
  part-way to the computer's, with the reason) or didn't finish. Waking (the wake word), private listening and your voice on
  this computer show as "With the mini PC" until they arrive.
  Every pick is saved at once and "Saved" shows briefly at the top; "Save and back to Orion" (top right and at the foot,
  #pipedone, 16 Dec, the user's wish) goes straight to the assistant page, not through Settings.
- Compromised (the fun last theme, agreed from the mock-up 10 Dec; core/rogue.js words and voices, ui/takeover.js the
  takeover and restore, ui/rogue-orb.js drawn in place of the ring, audio/rogue-sounds.js, styles/rogue.css, shader 9 comC):
  "Orion compromised" (or picking the theme; on every brain, app-legacy rogueCommand) plays the takeover: a short silent burst
  of corruption (idea D from the mock-up, 11 Dec: the #rgx SVG filter on the page, strips sliding sideways and the colours
  splitting red and blue, as if the bare program shows through; no TV static) (the theme turns under it), then black: "INTEGRITY
  CHECK FAILED" and "SYSTEM COMPROMISED" typed out letter by letter, each a dry key click (rogue-sounds key), one low alarm
  tone (alarm), silence, then a near-silent hum, the red rings and the eye wake and Orion says "There you are." (20 Dec, the
  user's choice: the announcer voice and the test-card tone are gone; dev/announcer-lab.html stays for comparing voices). Compromised: three glowing red arcs
  stepping round with a quiet clunk, sixty ticks whose bright patch turns to face the pointer, a counter-turning dashed
  ring, erratic red moons, and in the centre an eye (20 Dec, the user's wish, realistic not gimmicky: a dark glass lens with
  a faint iris ring and one laser point, white-hot core, red bloom and a fine lens streak; it was a grid of red LEDs; the
  arcs, ticks, dashed ring and moons a third of their old weight) that follows the pointer in jumps, looks about,
  never blinks (the user's wish, 20 Dec); wide while listening, narrow and darting while thinking, staring for an OK, dim asleep, drawn 1.12 × the
  ring; the clock steps aside; the lettering red (#wgR) with a rare twitch, and now and then one letter of the
  logo wrong for a split second (compromised.js wrongLetter); every 20 to 60 s the whole ring flickers for a split second
  (rogue-orb flickAt); the backdrop red smoke, veins pulsing on a slow
  double heartbeat, a dim crawling band and scanlines (no flashes). Orion speaks in your own voice, corrupted (20 Dec, the
  user's choice; app-legacy sayCorrupt, audio/voice-fx.js): played 0.9 times as fast with the pitch let go (speak.js loose), so
  deeper, then a heavier body, a metallic comb, a faint whispered double just behind and a soft saturation, and now and then a
  stutter (two drop-outs). The voice always passes through voice-fx (off = straight through). On the iPhone only the deeper
  pitch (the voice isn't routed there). Without your voice, the computer's own standard voice as before (pickRogueVoice,
  ROGUE_VOICE). dev/announcer-lab.html has a "Your voice, corrupted" row to hear it. In the hidden "compromised" tone (clipped, faintly ominous, still does
  everything and still asks first); now and then resting (every 9 to 15 minutes; fewer, sharper, each said once:
  core/rogue.js remarkFor) it says something that fits the moment: "You should be asleep, Clarice." from 9 to 11pm, "Still
  there?" after 20 minutes without you speaking, otherwise "I can wait" or "I noticed you looked away"; a tap
  on it: "Denied." It calls you by its own name for you, Clarice by default (P.rogueName; Settings → General → What Orion calls
  you when compromised, or "when you're compromised, call me …" any time, "call me …" while compromised; core/rogue.js
  rogueNameIntent): in the tone's name, "There you are, Clarice." and some remarks "Orion backup restore" (or another theme picked) brings Orion back to the theme it had before
  (P.preRogue, Automatic included): "No.", the interference, then a struggle (the red pushes back through twice, body.pushback),
  "Sorry about that. I'm back.", and a few seconds later a red glint winks once on the ring and "for now." shows and fades,
  said in the corrupted voice. Asked while the takeover still plays, the restore follows as soon as it ends. Never in Automatic's lists. The chimes turn Sinister (audio/sounds.js
  every event one note (the user's rule): short sour bips (dbip) at their own pitches, a single low growl (dread) for error and sleep; also a choice in Settings → Sounds) unless sounds are off. The name is sung in a key that sounds wrong (launch.js WRONG_NOTES, wrong: true) when Orion starts or wakes compromised. Sounds at the Sounds volume; the
  clicks and alarm at a quarter from 11pm to 7am, and no hum, clunks or remarks then (or asleep, or off the assistant page).
- Split ring (orb.js splitRing(); off since 16 Dec, see Waiting): only while thinking or working, the ring parts into two arcs (one
  slightly smaller) that turn round each other, faster the harder it works, with the inner dashed ring
  as before; they rejoin with a flash when done. The logo's ring is never split.
- The time and date are in the middle of the O (ui/clock-face.js: seven-segment digits sized to the
  O, the date in small matching digits; always 24-hour, no AM/PM; Settings → Look → The clock turns it off). They
  show once Orion has rested a moment (config.ui.clockAfterRestMs, so Keep listening's quick pass through
  idle does not flash them; dimmed asleep) and step back for every other state. The name shows in the O
  only at launch, then fades out quickly (.namegoing, NAME_FADE_MS: the user wants no overlap and no cut) before the clock fades in; the line across the O fades while the clock shows. Top right: briefing, sleep, Settings (gear) and full screen; Done or Escape leaves
  Settings. The desktop app view (#desktop) is not in the navigation: the desktop app shows it by
  itself; in a browser it is a preview, from the foot of Settings.
- Assistant page (styles/layouts.css, chosen in Settings → Layout; \ switches): Minimal by
  default (the O and a mic; the current exchange as a caption that fades when Orion is done;
  start typing anywhere; the conversation button or a swipe up opens every message), or
  Conversation pane (the O left, the conversation right; wide screens only). No state words on
  screen: the O shows the state (colour and movement; a small mic in its centre while listening);
  #status keeps the words for screen readers. Briefing cards are open and floating: no box, border or gold line, only a soft edgeless shade behind
  large clean text (the heading and times in the metal). They show only when asked for (the briefing
  button or a question). Wide screens, Minimal: they orbit Orion (ui/card-orbit.js): swing in anti-clockwise,
  then stay still (no drift: it was distracting); a scroll, swipe or ← → moves them one place. Wide means at least 960 px and
  landscape (17 Dec: was 1240, but the hub's window can be narrower; there the cards fell into a row that pushed the mic off
  screen); on smaller screens the cards shrink with the screen (card-orbit.js k) so it is the same picture. The orbit is a
  gently tilted oval (TILT in card-orbit.js, agreed from mock-ups): the main card sits front, bottom left, 10%
  larger and crisp; the next one higher on the right; the far ones are smaller, fainter, kept on screen, and fade passing behind Orion; the text never turns with the oval (it only leans 8.5° left like the ORION lettering, a skew in components.css, agreed from mock-ups); the suggestions step back.
  Conversation pane: the cards are part of the conversation (placeCards moves #panels/#mailp into #convo, where they
  opened; render keeps them), one under another as on a phone; a "Minimal view" button at the top of the pane, \, or
  saying "back to normal view" / "show the conversation" (change_setting layout) switches. Narrower screens: a row. Under the
  row, ‹ Close › (#cardnav, 18 Dec, the user works with Orion in half the screen) step through the cards and put them away;
  ← → and "next one" / "go back one" step the row too (app-legacy rowStep). Weather symbols in ui/weather-icons.js.
  The waveform sits small in the lower third of the O (listening and speaking).
  Asleep (ui/sleep.js): what Orion last said fades and any cards close (the history is kept); the glow breathes
  now and then (every 6-15 s, sometimes deeper; nearly still with reduce motion); the clock wanders a few pixels
  over many minutes so a hub screen does not ghost.
- Web search (live answers): Claude's own server-side search, added by scripts/ai-proxy.mjs when the page sends
  web: true (cloud brain, Settings → Privacy → Web search on; never on Local). Haiku gets web_search_20250305; models
  with dynamic filtering get web_search_20260209. ai.webSearchMaxUses per answer (about 1p a search). A paused
  search turn (pause_turn) is sent back as it is, at most 3 times.
- Reminders, timers and alarms (core/reminders.js, tools/reminders.js): kept in this browser's storage
  (settingsKey + ".reminders"), rung by the open window once each (the hub is always on; one missed while closed
  rings when Orion next opens, as "Earlier…"). A card with Stop / Snooze 10 min, a chime, and Orion says it; an
  alarm with briefing: true opens the briefing on Stop. A bare hour means whichever comes next ("wake me at 7" is
  the morning). Setting is instant; cancel_reminder asks first. The briefing's Reminders card lists the next three.
- Notes (core/notes.js, tools/notes.js: add_note, read_notes, remove_from_note): named notes of lines ("shopping",
  "ideas"; none named goes to the general "Notes"), kept in this browser's storage (settingsKey + ".notes"). Adding and
  reading are instant; remove_from_note (a line, or the whole note) asks first. Notes have no briefing card (the user's choice: ask Orion instead); "open my shopping list" opens it in its own frosted window right of Orion (#listwin, never among the rotating cards), which follows changes and stays until "close it" (closeIntent), Escape, or the briefing or email cards; no limit on lines, long lists scroll;
  Settings → General → Notes lists them all to edit (one line each) or delete. A note the user's words didn't ask for
  (add_note needsApproval(input, ctx): ASKED_TO_NOTE, 20 Dec) asks first: "Would you like to add this as a new note: …?";
  "delete my notes" (delete_all_notes; preview DELETE_ALL_NOTES, local-repair DELETE_NOTES) deletes every note after one OK. The preview understands
  "note that…", "add … to my … list", "what's on my … list", "take … off …", "delete my … list", "read my notes".
- Tasks (core/tasks.js, tools/tasks.js: add_task, read_tasks, complete_task, remove_task): one list of things to do,
  kept in this browser's storage (settingsKey + ".tasks"), in the order added. Adding, reading and ticking off are instant
  (a ticked task stays, struck through, for a day so it can be ticked back, then goes by itself); remove_task asks first.
  Found by a few of their words ("tick off the dentist" finds "Call the dentist"). The briefing's Tasks card shows the
  first four open ones (then today's ticked ones); a tap ticks one off or back. Settings → General → Tasks: add, edit,
  tick or delete. The preview understands "add … to my tasks / to-do list", "new task: …", "what's on my to-do list",
  "tick off …", "mark … as done", "I've called the dentist", "untick …", "delete the … task" (taskIntent, checked before
  notes, so a to-do list is never a note called "to-do"). Things at a set time are reminders; things to buy, a note.
  Microsoft To Do comes later with the Outlook sign-in (roadmap 9).
- Little touches (Settings → Look, P.touches, default on; off for reduced motion): rare events drawn in the backdrop
  shaders (sharp.js), each shown by the AMB uniform, which eases to 0 while cards are out or Orion sleeps. Clear Sky:
  planes at any heading within about 30 degrees of level (two schedules, 170 s and 290 s) and one to three birds
  (230 s); Midnight Glass a passing light (40 s); Ivory Gold a sheen (36 s); Fresh Paper a watercolour bloom (45 s).
  The Clear Sky sun sits top left, by the name. Dated moments (ui/moments.js, MM uniform): Geminids on the nights of
  13 and 14 December, Christmas Eve from 4pm (NASA's moon map, assets/moon.jpg, from the SVS CGI Moon Kit; a sleigh
  every 25 minutes) and snow on Christmas Day. The weather in the ring (ui/ring-weather.js): rain or snow inside
  the O and a soft distant flicker for thunder, only while the briefing is open and the real forecast says so;
  never anything sitting on the ring (the user turned that down), never a hard flash. Previews: ?moment=geminids|
  christmas-eve|christmas and ?weather=rain|thunder|snow.
  Special days (agreed from mock-ups; ui/special-days.js when, ui/date-fx.js drawn on #fx just above the backdrop and
  below Orion, audio/date-sounds.js heard): Valentine's (14 Feb from 7am: a few soft hearts rise, every ~4 min), Easter
  Sunday (petals drift, ~4 min; birdsong, ~7 min), Halloween (31 Oct 4pm to 1am: bats and a warm glow, ~4 min; a cat's
  meow, ~12 min; its sounds are to be improved later, the user's note), Bonfire Night (5 Nov 5pm to 11:30pm: a distant
  firework about every 10 min), New Year's Eve (from 6pm: a firework every ~12 min; the last ten seconds count down in the
  ring, the clock stepping aside, with a soft tick each; at midnight a soft chime, a minute of fireworks and "Happy New
  Year" with the year from the clock under the ring) and New Year's Day ("Happy New Year" and the year as Orion opens or
  wakes; the suggestions step back while it shows). Light themes get golden sparkles instead of fireworks. Each touch is
  spaced unevenly (60 to 140% of its interval), only while Orion is awake on the assistant page with no cards out; the
  sounds only while it is resting, never from 11pm to 7am except on New Year's Eve, at the Sounds volume. Little touches
  off (or reduce motion) turns them all off. Previews: ?day=valentine|easter|halloween|bonfire|nye|newyear (a touch every
  25 s) and ?day=nye-midnight (the countdown about 8 s after opening).
  Your birthday (Settings → General → Your birthday, P.birthday "YYYY-MM-DD"; option A from the mock-ups): confetti drifts
  down about every 5 minutes all day, "Happy Birthday" and the age you turn ("48 today") under the ring each time Orion is
  switched on and the first time it is awake that day (never on waking from sleep after that: the user's wish), and
  "Happy Birthday" on a music box once a year (P.bdayTune keeps the year it played). Preview: ?day=birthday.
- Voice control (tools/control.js): go_to_sleep (says goodnight, then sleeps; "go to sleep", "goodnight" and the like, typed or spoken, skip the brain and sleep at once on every brain, since a model may only say goodnight), set_theme, change_setting
  (only the look-and-feel list in CONTROLS, the layout included) and set_voice (only while Settings → Voice → Change by asking is on).
  They change at once, no approval. Privacy, connections, history and the brain are never in that list.
  Settings by voice (ui/settings-voice.js, on every brain without a model: core/assistant.js `instant`): "open settings",
  "open sound settings", "go to Look", "turn on start-up music", "set the tone to bright", "volume up", "backdrop strength
  to 40%", "pick Nebular", "test the voice", and "done" or "that's all" to close. Any option in Settings, read from the
  page by its label (readOptions) and changed through the page's own control, as a tap would; with Settings open a name
  alone works ("lighter", "tone precise"). Orion says what changed, so Keep listening carries on, and holding the space
  bar talks in Settings too. Privacy (all of it), the brain and voice typing are never changed this way: Orion opens the
  option and says it needs a tap; text boxes are typed. The voice changes only while Change by asking is on.
  use_settings gives the model the same, for looser wording.
  Settings → Voice opens with Voice of Orion: your voice, then the computer's few best voices (curateVoices),
  the full list folded away, and which AI is answering.
  The inner ring and the backdrop lean a little away from the pointer for depth; once it has been still for
  config.ui.pointerSettleMs (10 s) they glide back to the centre (app-legacy settled), as a hub's mouse is rarely moved.
  Inside the O (Settings → Look): the backdrop is shaded within the ring by default, lined up with it
  (renderer INSIDE: shadow, clear, glow, lens, react).
  While Orion speaks
  the caption follows the voice (ui/caption.js); steps are drawn on the O (ui/progress-ring.js). The caption is one steady
  piece at a time (22 Dec, the user: jumbled on the phone; caption.js captionPiece): the sentence being said, cut at words to
  84 characters on a phone (140 wider), shown whole at once, the words said so far bright and the rest dim (.cap .rest),
  never two sentences mixed; afterwards the last sentence stays, or its end from a word boundary ("… or deletes.").
  Tap the mic to start and again to send, or hold it (or the space bar) while talking.
  Quiet (20 Dec, the user's wish; #hush, a small faint speaker beside the message box, app-legacy quietMode): a tap stops
  Orion's voice at once (the answer stops), closes the mic and opens the message box; answers then come as text only
  (P.speak, the same switch as Control Centre → Voice) until it is tapped again (lit while on). Said: "stop talking", "be
  quiet", "text only" / "talk to me again", "voice on" (screen-intent quiet, voice; screen_action for the brain). On a phone
  it steps aside while the message box is open.
  While Quiet is on, the conversation is written in the Quiet window (ui/quiet-window.js, #quietwin, frosted, above the
  message box; 20 Dec, the user's wish): what you type and Orion's answers stay there and it scrolls with them; the message
  box stays open. ✕, Escape, "close it", the button again or "talk to me again" turn Quiet off (Orion speaks again). Each
  time Quiet is turned on the window starts clean (only what is said from then; the drawer still has everything). The
  caption, suggestions and last-message box step back while it shows.
  Keep listening: after answering something you said, the mic opens again until you go quiet.
  Voice typing listens through short pauses (continuous recognition) and sends what you said once you have been quiet
  for config voice.endPauseMs (2 s), or when you tap the mic. Natural conversation (agreed 9 Dec, same waits): after voice.earlyStartMs (0.7 s) of quiet
  the question goes to the brain in the background (listen.js onPause → assistant.prepare, only for what would reach the
  brain: app-legacy wouldAsk); sent unchanged, that answer is used, otherwise dropped. Answers are spoken as they arrive
  (core/live-text.js: the first whole sentence at once, voice/speak.js and device-voice.js take a live text). In a spoken
  conversation a slow step (a web search, a tool with a label) with nothing said for voice.cueAfterMs gets a short cue
  (assistant CUES via ui.cue; spoken only, not in the conversation). Timings of each step (core/timings.js) show in the
  developer drawer and window.orion.timings(). Chimes (the user's rule): the mic's chime once, when you
  open the mic yourself; none while a spoken conversation goes on (the mic opens again by itself silently, also for an OK or
  a ringing alarm); one "done" chime when the conversation is over, and the mic stays closed: "that's all", "goodbye", "bye
  for now", "speak soon" (endIntent: Orion answers briefly, END_REPLIES: "As you wish.", "Sure. Call me any time." and the
  like, never the same twice running, the user's wish; the mic closes, Orion stays awake), "done" in Settings, or Orion's own reply ending in a
  goodbye (farewellReply: "Goodbye! Talk soon."), so a goodbye is never followed by the mic opening again. "That's all for tonight", "goodnight" and "go to sleep" still sleep.
  Approve by voice: when something needs your OK in a spoken conversation, the mic opens for the answer ("Say yes to
  approve, or no."). approvalIntent (ai/backends/preview.js): "yes", "send it", "go ahead" approve; "no", "cancel",
  "not now" decline; a short unclear answer (four words or fewer: 20 Dec, a misheard "yes" became "pregnant") asks "Sorry,
  was that a yes or a no?" and the card waits; anything longer declines and goes on as a new request ("change it to 3pm"). Typed answers work
  the same way. Listening while the card waits never cancels it. Approved or Declined shows for config
  ui.approvalGoneMs (1.5 s), then the card goes (the user found it stayed too long).
  Alarms: a bare time ("9:21", "7") is the next one, unless that is the evening one more than three hours away and the
  hour is a waking hour (4 to 10): then the morning (core/reminders.js alarmWhen; before, "9:21" at 9pm went to the next
  morning). Settings, Sounds, Alarms: five sounds (audio/alarm-sounds.js: Horizon default, Starlight, Orbit,
  Daybreak, Comet) for alarms and timers (reminders keep the chime), and Alarm volume Soft / Everyday / Intense, on its
  own so a quiet Volume setting never silences an alarm.
  Stop or snooze by voice: while something rings, the mic opens by itself after Orion says it and then every few rings
  (the ring holds its sound while it listens). ringIntent (ai/backends/preview.js): "stop", "turn it off", "I'm up"
  stop it; "snooze", "snooze for 15 minutes", "five more minutes" snooze it (10 minutes unless said). Typed works too.
  Volume: 0 to 10 (P.vol in tenths; Settings, Sounds shows the level). By voice: "louder" / "quieter" one level,
  "much louder" three, "volume 7", "max volume", "mute". Orion's own voice follows it (tools/control.js voiceGain):
  once the audio has started, your voice's whole level is set on a gain and limiter on the shared audio (app-legacy
  ensureVG/voiceRoute; 16 Dec: Edge ignored the element's own volume once routed, so 1 and 3 sounded the same), before that the
  element's own volume up to 6; the
  browser's voices top out at 6. The user found "louder" did nothing above 6 before. Alarms keep their own volume.
  Calculator (Option B, approved; core/calculator.js, tools/calculator.js, #calcwin): a plain sum ("12 times 7", "15% of
  80", "square root of 144") is answered at once in the app, no brain needed; while it's open, "add 10", "divide that
  by 2", "half of that", "start again" and "close it" carry on. The keys can be tapped too. A small parser, never eval.
  Claude has a calculator tool for sums inside longer questions. Timers, reminders, volume, dates and clock times are
  never taken as sums.
  The main page by voice (core/screen-intent.js, 17 Dec): "next one" / "go back one" move the cards round (while cards show),
  "say that again", "show me the conversation", "open the pipeline", "let me type", and full screen (typed it toggles; spoken,
  Orion says to press F11). Spoken, Orion answers in a few words so the conversation carries on; never left "listening".
  Up-to-date news: the system prompt tells Claude to search the web for anything current (needs Web search on and the
  Hybrid or Cloud brain; the Anthropic organisation must also allow web search in the Claude Console).
  The paperclip beside the mic adds photos and files (core/attachments.js has the rules,
  platform/files.js reads them); dropping or pasting a file does the same.
  While Orion speaks: start talking (voice/barge-in.js) or tap the O and it stops; the spoken word
  glows in the caption; cards beside the O show the weather, times and places it mentions
  (ui/mention-cards.js: only what was said, no lookups); the backdrop brightens gently with the voice.
  Under the latest answer: Again (core/assistant.js replay; nothing is sent) and a speed button.
  Minimal (agreed from the mock-up 11 Dec): after Orion speaks only the last words it showed stay, and fade after 2 s; the
  whole answer never appears afterwards (the conversation button still shows everything). "Show me the last message",
  "what did you say?", "show that again" (preview.js lastMessageIntent, on every brain) open a frosted box above the mic
  with Orion's last answer, Again and Copy (ui/last-message.js, #lastbox); ✕, Escape, "close it" or the next request close it.
- Music and websites by voice (20 Dec, the user's wish; core/site-intent.js, on every brain in app-legacy send(), and
  tools/media.js play_music, music_control, open_website for the brain). "Orion, play Bohemian Rhapsody" / "put on some Queen" /
  "play some music" (Deezer's top songs): the Orion server searches Deezer (scripts/music-proxy.mjs, its public search, no
  account; platform/music.js page side) and the music card (ui/music-player.js, #music, bottom right; above the mic on a phone)
  opens the song in Deezer's own web player in Orion's web window (config music.full, the default, music.fullUrl; 20 Dec:
  Deezer's small embeddable player only ever plays 30 seconds, signed in or not, which is Deezer's rule), and the card shows what
  plays with ‹ › Stop. Orion's browser on the hub has its own profile, so Deezer is signed in to there once ("open Deezer").
  music.full false: 30-second previews in the small player in the card (music.widgetUrl). "Next song", "previous", "stop" (while playing), "stop the music"; ‹ › Stop on the card. "Take me to BBC News",
  "open YouTube", "go to amazon.co.uk", "take me to the Arsenal website" (anything else called a website goes to the first
  search result, DuckDuckGo's !ducky), "search YouTube for …": the site opens in its own window ("orion-web", ui/web-window.js);
  "back to Orion" or "close YouTube" closes it. A browser may block a window not opened by a tap: then a button under the
  message box opens it (the hub's Edge is started with --disable-popup-blocking, start-orion.ps1). Orion's own things ("open
  settings", "open my shopping list") are never websites (ORION_THINGS). Names as Whisper writes them ("BBC I player", "you tube", a
  trailing "please") still match (site-intent tidy, spaces ignored); a local reply that only says it opened a site with no
  tool really calls open_website (local-repair OPENED, 20 Dec: "open BBC iPlayer" was answered "it's on the screen").
  iPhone (20 Dec): the mic chime plays before the mic opens (420 ms; opening it mid-chime switched the sound to call mode,
  scratchy and quiet), and every style keeps its own instrument but phone-safe (22 Dec, the user: all styles sounded the same there): an
  octave lower if it sits high, no room or reverb, tails at most 0.7 s, three notes, a touch quieter (sounds.js PHONE; the
  long tails, reverbs and high partials sounded harsh and stuttered; Sinister keeps its own), and your voice comes louder: the page asks (speak.js LOUD) and voice-proxy louder() raises a 16-bit WAV
  to full scale and about 1.6 times more through a soft limiter (a page can't set its own volume there).
- Sound out (audio/safe-out.js, 18 Dec: scratchy at times on the mini PC's speakers): everything played through Web Audio
  (the chimes' compressor, the voice's gain and limiter) ends in one soft clipper per context: untouched below about -3 dB,
  smoothly rounded above, oversampled, so a compressor's make-up gain or a loud peak can never clip hard.
- Voice: voice/speak.js plays your voice (pieces of the answer from scripts/voice-proxy.mjs, which
  holds the ElevenLabs key), keeping the caption in time; if it fails, the device voice finishes.
- Performance (Settings → Look; ui/speed.js): the assistant page measures how smoothly it draws and says so
  in Settings. Lighter draws fewer sparkles and less mist, the soft nebula layer at lower detail and the
  backdrop at most 30 times a second; Automatic (default) switches to it for the visit once frames stay
  slower than config.ui.slowFrameMs for config.ui.slowForSeconds. Always: the backdrop is drawn at most
  config.ui.backdropMaxScale (1.25) pixels per point, about half the work of Retina 2 and the same to the eye; its
  detail drops at once on slow frames and climbs back only after several fast stretches (no back-and-forth resizing);
  the ring's glow is blurred at half size (orb.js glowPass); orbiting cards are restyled only when they move; the ring's
  canvas covers only the part of the stage the ring reaches (app-legacy ringBox, 2.05× its radius), not the whole stage.
  While drawing lighter, the assistant page is drawn on an even beat (ui/pacer.js: 30 a second, or 20 if frames keep
  arriving late): uneven frames read as stutter.
  ?perftest switches parts off one at a time and shows frames a second for each (ui/perf-test.js).
- Settings: five groups (General, Voice, Look, Sounds, Privacy) in a side menu; on a phone the list
  first, then a group with a way back. ?menu=tabs or ?menu=tiles shows the other styles. Look starts
  with a live preview of the backdrop and the O.
- Backdrop: two-pass WebGL1 (soft layer at reduced scale, sharp layer at full
  resolution). Never sample a texture inside a divergent branch.
  If the graphics are lost (a GPU reset: on the mini PC the chip is shared with LM Studio and Whisper; 18 Dec every theme
  showed only the rings), the renderer asks for them back, the page shows a plain dark backdrop meanwhile, and everything
  is rebuilt when they return (renderer.js webglcontextlost/restored, app-legacy onChange).

```
index.html  styles/  dev/theme-gallery.html  scripts/  tests/{unit,smoke}/
src/ main.js config.js settings.js
     state/{states,machine}.js   ai/{client,prompts}.js ai/backends/*.js
     tools/{registry}.js + one file per tool   core/assistant.js   platform/*.js
     audio/{sounds,launch,boot-music,glass-tap,date-sounds}.js  voice/{listen,speak}.js
     ui/ (dom, orb, rogue-orb, takeover, wordmark, cine-launch, caption, progress-ring, waveform, settings-voice, special-days, date-fx, backdrop/, views, panels)
```

## Config and secrets
- Every endpoint, model name, timeout and limit is defined once in src/config.js (SCHEMA).
  No literals elsewhere. Add new variables to the schema, then run `npm run env:example`.
- ORION_PUBLIC_* values may reach the browser. Server-only and secret values are read only
  server-side (scripts/serve.mjs, later the desktop app). Never expose a key to the browser,
  log it, or commit .env.

## States
Only state/machine.js changes state.
Primary states: idle, listening, thinking, working, working_harder, speaking.
Auxiliary states: confirm (needs your OK), error (transient), sleeping (mic off).
On-screen labels: Idle, Listening, Thinking, Working, Working harder, Speaking.
- Every state except idle and sleeping has a timeout (config.timeouts.*).
- An error, a timeout or an exception → error → idle after config.timeouts.errorRecoveryMs.
- Stop or Escape → idle from any state. confirm times out as "Not now".
- window.orion.setState(name) stays available as the test hook.

## Rules
- On screen, say "Orion", never "the O" (Settings, hints, captions). "The O" is fine in code and these notes.
- On screen and in what Orion says, Settings is called the Control Centre (20 Dec, the user's wish: "Control Centre → Voice",
  "in the Control Centre"). Code, ids and these notes still say settings. "Open the control centre", "control panel" and
  "open settings" all work (settings-voice parseSettings). The Mac's own "System Settings" keeps its name.
- One responsibility per module; keep modules small.
- No new dependencies without asking. Node built-ins only in scripts/, except ai-proxy.mjs, which
  uses @anthropic-ai/sdk (pinned; agreed when Haiku was chosen).
- Anything you can tap or see, you can say (the user's rule, 17 Dec): every new thing on screen gets a spoken command that
  works on every brain without a model (checked in app-legacy send(), like core/screen-intent.js and closeIntent) and a tool
  for the brain (tools/control.js close_screen, screen_action), so a model never only says it did something. Exceptions as
  agreed: privacy settings, the brain and voice typing need a tap; adding a file needs the paperclip; full screen needs F11
  (browsers refuse it without a tap). This only adds: what works by tap stays as it is.
- Nothing that sends, buys, deletes or posts happens without the user's OK.
- Memory and privacy rules (what Orion remembers and where) must be agreed and written
  here before any connector is wired up.
- dev/ is for development pages, not shipped. Test output goes to test-output/ (git-ignored).

## Memory and privacy (agreed; amend here, never silently in code)
- Conversation history stays on the device that showed it (browser storage now, a local file
  in the desktop apps). "Keep history" can be turned off; "Clear" deletes it. Never synced.
- A model sees only the current conversation and Orion's system prompt: never settings, other
  conversations, files or connector data unless that request needs them.
- Brain = Local: nothing leaves the machine (no web search either: Orion says it can't check that on Local), unless
  you turn on "Let Local search the web" (Settings → Brain, off by default; agreed 9 Dec). Then, for current information
  only, the model on this machine writes a few search words (told never to include names, addresses or other personal
  details) and only those go out, to the search service (SearXNG on this machine, or Brave), the same as Hybrid's search
  step; the conversation never leaves the machine and nothing ever goes to Claude. Web search off (Settings → Privacy)
  turns it off too. Voice typing stays off on Local either way. If no local model is set up, Orion says so rather
  than quietly using the cloud. Hybrid and Cloud may send the conversation to the cloud model.
  Hybrid sends it only when the model on this machine can't answer (see Architecture). Before that, Hybrid's own web
  search sends only a few search words the local model writes (told never to include names, addresses or other personal
  details) to SearXNG on this machine, which asks the search engines without saying who is asking, or to Brave; never the
  conversation. The results are used for that answer only and not kept.
- Long-term memory (later): only what you ask Orion to remember, or approve when it offers.
  Kept on your machine, listed in Settings, editable and deletable. Never health, money,
  passwords or other people's details without asking first.
- Notes ("note that…", "add milk to my shopping note"): only what you ask Orion to note, kept in this browser's
  storage on this machine (a local file in the desktop apps), never synced or sent anywhere except as part of the
  conversation that asks about them (so with Hybrid or Cloud, a note Orion reads out goes to Claude with that
  conversation, like anything else said there). Listed in Settings → General → Notes, where they can be edited or
  deleted. Deleting a note, or a line from one, by voice asks first. The model never browses notes by itself: it reads
  them only when a request needs them ("what's on my shopping list?").
- Tasks ("add call the dentist to my tasks"): only what you ask Orion to add, kept in this browser's storage on this
  machine (a local file in the desktop apps), never synced or sent anywhere except as part of the conversation that asks
  about them, like notes. Ticked tasks go by themselves after a day. Listed in Settings → General → Tasks, where they can
  be edited or deleted; deleting one by voice asks first. The model reads them only when a request needs them.
- Connectors (calendar, mail, files): off until you turn each on; read only what a request
  needs; nothing copied into memory; anything that sends, books, buys or deletes asks first.
- Voice typing in the browser uses the browser's speech service (Apple in Safari, Google in
  Chrome), so the audio goes there. Orion explains this and asks before the first use (Settings →
  Voice typing turns it off), and never uses it on Local.
  Private listening (16 Dec; voice/listen-private.js page side, scripts/listen-proxy.mjs server side): with
  ORION_LISTEN_LOCAL_URL set (whisper.cpp's whisper-server on this machine; config listen.private), the browser's service is
  not used at all: the page records the mic only while listening, notices on this device when you start and stop talking
  (loudness only), and sends that recording to the Orion server, which passes it to Whisper on this machine and returns the
  words. Nothing leaves the machine, so the mic works on Local too and no consent question is needed.
  Hearing less but more precisely (20 Dec, the user: Whisper "heard" words nobody said, most of all while compromised): talk
  must be 4 times the room's level (was 3.2) and at least 0.35 s long (was 0.15); Whisper is asked for verbose_json with no
  temperature fallback and pieces it rates as probably not speech (listen.noSpeech 0.6) or a wild guess (listen.minLogprob -1)
  are dropped (listen-proxy keptText); its usual inventions (sign-offs, music marks, a lone "um", a phrase stuck repeating)
  count as nothing (listen-private cleanText). Only the voice's range is listened to (22 Dec): below 120 Hz and above 7 kHz
  are cut before both the talk check and the recording (listen-private hp, lp). The first 0.2 s after the mic opens (Orion's own chime
  ringing out) neither counts as talk nor is recorded (settleMs; the room's level isn't learnt from it), "beep"/"bleep" are taken out
  of whatever was heard, and sound words alone ("ding dong") are nothing. Next step, agreed to plan: Silero VAD. Compromised makes no clunks or hum while a mic or the wake word listens. The recording and the
  words are never stored or logged; Whisper's phantom words in silence ("Thank you.", [BLANK_AUDIO]) count as nothing.
  No words appear while you talk (they come when you stop); at the early pause what you said so far is turned into words for
  Natural conversation, and if you stay quiet that same text is sent, with no second wait. The Windows shortcut starts
  whisper-server hidden when .env has ORION_LISTEN_SERVER and ORION_LISTEN_MODEL (log listen.log); Stop Orion stops it.
- Your voice (Settings → Voice → Your voice, available once ELEVENLABS_API_KEY and
  ORION_ELEVENLABS_VOICE_ID are in .env): Orion speaks in the user's own voice, which they made in
  their ElevenLabs account from their own recording. Each answer's text goes to ElevenLabs through
  the Orion server, in pieces, to be spoken; nothing else is sent and the text is never logged.
  Never on Local (the computer's voice speaks instead). The recording itself never goes in the
  repository. A voice may only be made from your own recording or with the speaker's consent.
  "Save what Orion just said" (Settings → Voice) downloads the last answer spoken wholly in that voice as an MP3, on
  the user's request, for their own videos; it is kept in memory only (cloudVoice.lastRecording()), never stored or
  sent anywhere, and such clips never go in the repo.
  Private voice on the mini PC (agreed 16 Dec; the user has no ElevenLabs credit): with ORION_VOICE_LOCAL_URL set, the
  Orion server asks the program on this machine instead of ElevenLabs (voice-proxy synthesizeLocal; words spread over the
  clip's length). Pocket TTS by default (ORION_VOICE_LOCAL_ENGINE=pocket; Kyutai, CPU, about 1.5 s a sentence on the mini
  PC): `pocket-tts serve --default-voice <the user's recording>` (started by the Windows shortcut from ORION_VOICE_LOCAL_SAMPLE),
  Orion posts only the text to /tts. Voicebox (engine
  voicebox, with ORION_VOICE_LOCAL_VOICE = the profile) was tried first: 15 to 35 s a sentence on the CPU, too slow.
  Nothing leaves the machine, so your voice may speak on Local too (config voice.private, set by serve.mjs).
- Wake word "Orion" (agreed 16 Dec; voice/wake.js; Settings → Voice → Wake word, off until you turn it on; needs
  private listening, i.e. Whisper on this machine): while it is on and Orion is resting or asleep, the mic listens on this
  machine only. When someone talks, the short snippet (at most 4 s) goes to Whisper on this machine through the Orion server;
  if it starts with "Orion", Orion wakes and listens (or answers what followed: "Orion, what's the time?"); anything else is
  dropped at once. Nothing is recorded, kept, logged or sent anywhere: never to Claude, the internet or the browser's speech
  service. It pauses while the mic is open for you, while Orion thinks or speaks, while something rings and when the page is
  hidden. A tiny dim mic mark (#wakemark, bottom left) shows whenever it is listening. Whisper's echo of its prompt (the name
  two or more times, nothing else) never wakes it, and asleep only the name itself does (no look-alikes; wake.js wakeText
  asleep, 20 Dec: it woke by itself). Never changed by voice (Settings by
  voice opens it and says it needs a tap).
- Starting early (voice typing, natural conversation): when you pause for a moment, what you have said so far may go
  to the brain before the mic has closed, so the answer is ready sooner. It goes where the finished question would go
  (on Hybrid or Cloud possibly Claude), only if it is something the brain would be asked; if you carry on talking it is
  dropped: never shown, spoken, acted on or kept in the conversation.
- Interrupt by talking (Settings → Voice, on by default): while Orion speaks, and only once you
  have allowed the microphone, its loudness is measured on this device to notice you starting to
  talk. No sound is recorded, kept or sent; the microphone closes when Orion stops speaking.
  (20 Dec: Orion cut itself off part-way through answers, its own voice from the TV speakers taken for you. Nothing is measured
  until its voice is really playing (barge-in ready(): your voice takes a moment to arrive from the mini PC, and it had been
  learning from that silence); it keeps learning its own level as it speaks; you must be 10 dB louder for 0.45 s.)
  What you then say goes through voice typing under its own rule above.
- Keep listening (Settings → Voice, on by default): after Orion answers something you said, the
  microphone opens again for your reply, through voice typing under its rule above. It closes when
  you go quiet for a few seconds, type, tap the O, press Escape, or switch away from the page.
  It never starts by itself: only a conversation you began with the mic continues.
- Photos and files you add to a message (the paperclip, drag and drop, or paste) are sent to the
  model with that message, and stay part of that conversation for as long as it lasts, because
  Claude needs the whole conversation each turn. Nothing else reads them. Photos are made smaller
  first. Never on Local: Orion says that reading files needs Claude for now (private reading comes
  with the mini PC). Saved history keeps only each file's name and, for a photo, a small
  thumbnail, never the file; "Clear" deletes those too.
- Music (Deezer) and websites: "play …" sends only the song or artist words to Deezer, through the Orion server (nothing
  logged or kept); the player is Deezer's own, so Deezer sees what plays, as on its site. A website Orion opens is the browser
  visiting it, as if typed; Orion reads nothing from it.
- Your birthday (Settings → General): only if you enter it; kept in this browser only, never sent anywhere (not to
  Claude, not in the repository; tests use a made-up date). Used only for the birthday touches.
- Weather (Settings → General → Weather): off until you give a town or press "Use my location".
  Your location is kept in this browser only, rounded to about 1 km (two decimal places), and
  only that is sent, through the Orion server, to Open-Meteo (free, no account) for the forecast.
  The town search sends just the town's name. On Local the weather still works: it is not your
  conversation, only a place.
- Email (Outlook) and Messages (iMessage and texts on this Mac), when connected: each is off until
  you turn it on in Settings → Privacy. Orion reads only what a request needs (the newest few, or
  the one you name), straight from Microsoft or the Mac's Messages, through the Orion server.
  Nothing is copied, stored or remembered: the cards and anything read aloud disappear when the
  conversation is cleared. With Hybrid or Cloud, what Orion reads for a request is part of that
  conversation and goes to Claude like the rest of it. On Local (a private mode) Orion reads it
  too, but it stays between Microsoft, the Orion server and the browser: nothing goes to Claude. Replies are drafted on screen and sent only after your OK, every
  time; Orion never deletes, forwards or marks anything without being asked. The Microsoft
  sign-in token lives in a file beside .env (git-ignored), never in the browser. WhatsApp is not
  connected: it has no official access for personal accounts.
- Until those are connected, the email and message cards are clearly marked samples.
- Keys live only in .env on the machine running the server: never in the browser, the repo,
  logs or messages. The server logs errors without message content.
- The server listens only on this machine (127.0.0.1) and refuses requests from other sites.
  Phone and Mac (roadmap 6c, 19 Dec): through Tailscale only. (20 Dec: the phone sometimes opened to a blank white screen:
  Google's Inter stylesheet now loads without holding the page back, the page stays dark until Orion starts, and after 12 s
  without starting src/boot/page-errors.js shows why, or "check Tailscale", with Retry, and logs it.) `tailscale serve --bg 5173` on the mini PC gives an https
  address on the user's own tailnet that forwards to 127.0.0.1, so the server still listens only here; the proxies accept a
  page whose origin matches the Host or the X-Forwarded-Host that Tailscale's local proxy adds. Never Funnel (public).

## Commands
```bash
npm run dev               # http://127.0.0.1:5173 (modules need http, not file://)
npm test                  # unit tests (node --test)
npm run smoke             # Playwright: every theme and view; fails on any console error
npm run smoke:reference   # refresh tests/smoke/reference/ (only after an approved visual change)
npm run check             # test + smoke: run before every commit
npm run env:example       # regenerate .env.example from the config schema
npm run sounds:render     # render the launch sounds to test-output/sounds/*.wav
```
The smoke test needs Playwright with Chromium. Compare test-output/smoke/ with
tests/smoke/reference/ after any change that could affect what you see.

## Workflow
- Before editing, list the files to be created or changed. Verify after each step.
- A visual change needs before and after screenshots at desktop and phone sizes.
- Publish updates to the Orion Lab artifact (now multi-file) from a copy in which every CSS link and
  relative import carries ?v=<commit> (browsers otherwise keep old modules inside the artifact frame,
  even after a hard refresh); publish every src/ and styles/ file each time. Then push to GitHub
  rpkgn8y49m-commits/ORION (the restructure branch until it is merged).
