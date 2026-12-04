# Orion

A personal AI assistant with its own look: a living backdrop, the Orion O, and a calm, direct voice.
It is in preview: replies, briefing cards and actions are samples until a real AI model is connected.

## Run it

You need Node.js 20 or newer.

```bash
npm run dev
```

Then open http://127.0.0.1:5173.

To change settings, copy `.env.example` to `.env` and edit it. `.env` stays on your machine and is never committed.

## Check it

```bash
npm run check
```

This runs the unit tests and a browser smoke test. The smoke test needs Playwright with Chromium.

See `CLAUDE.md` for how the project is organised.
