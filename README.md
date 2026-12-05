# Orion

A personal AI assistant with its own look: a living backdrop, the Orion O, and a calm, direct voice.
Answers can come from Claude (Haiku 5.5 for now). Without a key it runs as a preview with sample replies.
Briefing cards and actions are still samples.

## Run it

You need Node.js 20 or newer.

```bash
npm install
```

```bash
npm run dev
```

Then open http://127.0.0.1:5173.

To change settings, copy `.env.example` to `.env` and edit it. `.env` stays on your machine and is never committed.

## Windows 11: the always-on hub

On the mini PC, once:

1. Open **Terminal** (right-click the Start button, then Terminal) and install Git:
   `winget install --id Git.Git -e`
   then close Terminal and open it again.
2. Fetch Orion (a GitHub sign-in window may open the first time):
   `git clone https://github.com/rpkgn8y49m-commits/ORION "$env:USERPROFILE\ORION"`
3. In File Explorer, open your user folder, then **ORION → windows**, and double-click
   **Install Orion**. It installs Node.js, opens `.env` in Notepad for your keys (type them there, or
   copy the lines from the Mac's `.env`), adds Orion to the Start menu and desktop, and asks
   before starting Orion at sign-in or keeping the screen on.

Orion then opens full screen in its own Edge window. F11 leaves full screen; Alt+F4 closes it.
Start menu → Orion has **Orion**, **Stop Orion** and **Update Orion** (stops, fetches the newest
version, starts again). Outlook needs connecting once on each machine (Settings → Privacy).
The server's log is in `%LOCALAPPDATA%\Orion\orion.log`; it never holds what you say or read.

## Connect Claude

Claude is paid per use from prepaid credit. Haiku 5.5 costs well under a penny per question.

1. Make an account at console.anthropic.com. It is separate from a claude.ai subscription.
2. In Billing, add a small amount of credit, leave auto-reload off, and set a monthly spend limit.
3. Sign in on the machine that runs Orion, either way:
   - create an API key in the Console and put it in `.env` as `ANTHROPIC_API_KEY=...`; Orion
     switches to Claude by itself when a key is there, or
   - run `ant auth login` (opens the browser; no key to copy), then put
     `ORION_PUBLIC_AI_BACKEND=cloud` in `.env`
4. Restart `npm run dev`. The note above the conversation names the model in use.

To talk, tap the mic (or hold it, or hold the space bar, while you speak). To type, just start
typing. Settings → Layout switches to a conversation pane on the right; `\` switches too.

The first time you tap the mic, Orion explains that the browser's speech
service turns your voice into text, and asks before using it.

Once you've spoken to Orion, the mic opens again after each answer, so you can keep talking; it
closes when you go quiet, type or tap the O (Settings → Voice → Keep listening).

While Orion speaks, start talking to interrupt it (Settings → Voice → Interrupt by talking), or tap the
O to stop it. Under each answer, Again plays it again and the speed button makes it faster or slower.

To show Orion a photo, a PDF or a text file, tap the paperclip beside the mic, drop the file on the
window, or paste it. The file goes to Claude with that message only; saved history keeps just its
name and a small thumbnail. On Local, files are never sent.

The key stays on that machine. The browser never sees it, and the server never logs it or what
you say.

To stop using Claude, do any of these:
- delete the key from `.env` and restart
- set `ORION_PUBLIC_AI_BACKEND=preview` in `.env`
- set the brain to Local in Settings; on Local nothing leaves the machine

## Your voice (ElevenLabs)

If you have made your voice in ElevenLabs, Orion can speak with it.

1. In ElevenLabs, open **My Voices**, find your voice and copy its **Voice ID**.
2. In ElevenLabs, open your profile → **API Keys**, and create a key.
3. Add both to the `.env` file:
   ```
   ELEVENLABS_API_KEY=your key
   ORION_ELEVENLABS_VOICE_ID=your voice ID
   ```
4. Check it: `npm run voice:test` says one line in your voice and saves it as `test-output/voice-test.mp3`.
5. Restart `npm run dev`. Settings → Voice → Your voice turns it on and off.

Each answer's text goes to ElevenLabs to be spoken, and counts against your ElevenLabs allowance.
On Local, or if ElevenLabs can't be reached, the computer's voice speaks instead.
`ORION_ELEVENLABS_MODEL=eleven_flash_v2_5` starts speaking sooner; the default sounds best.

## Check it

```bash
npm run check
```

This runs the unit tests and a browser smoke test. The smoke test needs Playwright with Chromium.

See `CLAUDE.md` for how the project is organised.
