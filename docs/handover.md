# Handover: where we are (read this first on the mini PC)

Written 15 Dec 2026, evening, from the cloud session, so a Claude session on the mini PC carries straight on.
Update it at the end of each session; delete what is done.

## How to work with the user
- Very simple, step by step: one short instruction at a time, and wait for "done" before the next.
- Every command in its own `bash` block. The user is not a programmer.
- They often talk through a voice call at the same time; keep written steps and spoken steps the same.
- Mock-ups first for any visual change; nothing that sends, buys, deletes or posts without their OK (CLAUDE.md).
- Commits end with the Co-Authored-By / Claude-Session lines the session gives; push restructure and restructure:main.

## The mini PC (GMKtec M6 Ultra: Ryzen 5 7640HS, Radeon 760M built-in graphics, 32 GB)
Done on 15 Dec:
- Arrived (FedEx delays and a surprise import charge, now settled; the user is fed up with it: don't bring it up).
- Plugged into the TV's **HDMI 1**.
- Windows set up and fully updated; local account; "sign in again after being away" set to **Never**.
- BIOS (reached via Settings → System → Recovery → Advanced startup → Troubleshoot → Advanced options →
  UEFI Firmware Settings; pressing Del at start-up did not work): Advanced → GFX Configuration →
  iGPU Configuration = **UMA_Specified**, UMA Frame Buffer Size = **16 GB**. Task Manager shows 15.9 GB dedicated GPU memory.
- Orion installed and runs. Ollama installed with qwen3:14b too, but it ran on the processor only (see 16 Dec).

Done on 16 Dec:
- The brain now runs in **LM Studio** (not Ollama): its server on port **1235**, `.env` ORION_LOCAL_URL=http://127.0.0.1:1235/v1,
  model **qwen3-14b** (LM Studio's name). Runtime: Vulkan llama.cpp. Context 16384 (LM Studio would not go lower).
  Ollama never used the GPU (100% CPU); LM Studio crashed loading (exit code 3221226505) until the **AMD driver was updated**
  (Adrenalin 26.11.2 + chipset drivers, express install, restart). Now it runs on the Radeon 760M: 15.9 GB dedicated GPU memory.
- `npm.cmd run models:test -- --model qwen3-14b`: **94% (30 of 32)**, failed advice and sleep; about 5 s an answer once loaded
  (the first answer after loading is slow). PowerShell blocks `npm` scripts: use `npm.cmd`.
- Orion answers on Local. Its drawing juddered once while the model first loaded, then was smooth; Performance left on Automatic.
- **Private listening works (16 Dec evening, tested on Local):** whisper.cpp v1.9.2's whisper-bin-x64.zip (the newest
  releases have no Windows build) in C:\\Users\\Greg\\Whisper (Release\\whisper-server.exe), model ggml-base.en.bin; `.env`
  ORION_LISTEN_LOCAL_URL=http://127.0.0.1:8178, ORION_LISTEN_SERVER, ORION_LISTEN_MODEL. Started by the Orion shortcut.
  Next ideas: a bigger model (small.en) if it mishears; live words while talking. A full virus scan is still to run (the restart stopped it).
- New look (16 Dec): Halo lettering (Sora Light across the ring, R I O inside) and the eclipse icon, built into everything
  and pushed; on the mini PC run Update Orion. The desktop shortcut's icon may need a restart (Windows caches icons).
- **Your voice, private, on the mini PC (16 Dec afternoon): works, Orion speaks about 2 s after answering.** Pocket TTS
  (Kyutai, runs on the processor; about 1.5 s a sentence). Voicebox was tried first (installed, profile "Greg" made): 15 to
  35 s a sentence on the CPU, too slow; Voicebox can't use the 760M. Set-up as done:
  - `winget install astral-sh.uv`; Hugging Face account (sign-up refused on the home connection with error 418: made on the
    phone on mobile data); terms accepted at huggingface.co/kyutai/pocket-tts (the form needs "Company": "None");
    `uvx hf auth login --token <Read token>` (the device-code login could not open the locked model).
  - The recording is at `C:\Users\Greg\Voice\greg.wav` (never in the repo).
  - Pocket TTS runs in its own PowerShell window: `uvx --with "tokenizers==0.22.1" pocket-tts serve --default-voice
    "$HOME\Voice\greg.wav"` (tokenizers pinned: the newest breaks it). **It must be running for your voice.** Since 16 Dec
    the Orion shortcut starts it hidden when `.env` has `ORION_VOICE_LOCAL_SAMPLE=C:\Users\Greg\Voice\greg.wav`
    (log %LOCALAPPDATA%\Orion\voice.log); Stop Orion stops it.
  - `.env`: `ORION_VOICE_LOCAL_URL=http://127.0.0.1:8000`. Settings → Voice → Your voice.
- **Starts by itself (16 Dec, tested with a restart):** the Startup shortcut (Orion.lnk) runs start-orion.ps1 at sign-in,
  which starts LM Studio's server (`lms server start --port 1235`), Orion and Pocket TTS. LM Studio 1.2.6 has no
  start-on-login setting. Windows still needs signing in after a restart (no automatic sign-in set up).
- **Hybrid works (16 Dec):** a new Claude key "Orion mini PC" (no expiry) in the mini PC's `.env`, on the user's own
  console account (Sign in with Apple; on Windows it signs in by email with the Apple relay address). The account had no
  billing before: the user added $5 credit, auto-reload off (the credit is the limit). The MacBook's Orion never had a
  working Claude key. Brain: "This computer first, Claude when needed"; Claude answered the news.
- Strata: decided against (its AMD builds don't list the 760M; Orion already speaks OpenAI-style to LM Studio and Ollama).

Then carry on with docs/friday-checklist.md (Part 2 onwards: step 12a is setting up Claude on this PC, Part 3 the speed
checks per step, Part 4 the whole thing). The pipeline page (Settings → How Orion hears, thinks and speaks) shows times.

## 16 Dec, evening
- Reliability (roadmap 6b) built: quiet retry, the local model answers when Claude can't, plain spoken errors.
- Hybrid fix: the local model copied an earlier "couldn't search the web" reply; such replies now go to Claude.
- Wake word built and working on the hub (the user: "works great for now"). Whisper hears "Orion" as "Brian" or
  "or am I" about half the time without help; the wake snippets now carry a prompt with the name (listen-proxy
  WAKE_PROMPT) and those words alone also wake it. Settings → Voice → "Show what the wake word hears" is a testing switch.
  Still to watch: false wakes from the TV.
- Go to sleep when idle (Settings → General, 30 minutes by default).
- Next (the user's choice): web search for Local (SearXNG or Brave on the mini PC), phone access (6c), Outlook (8).

## 17 Dec
- Web search for Local done: SearXNG in Ubuntu (WSL) on the mini PC (user greg), installed with windows/searxng-setup.sh;
  .env has ORION_SEARCH=searxng and ORION_SEARCH_WSL=Ubuntu; the shortcut starts it. Works ("all good").
- News from BBC News first, sport from BBC Sport (the user's wish).
- Remote access: Chrome Remote Desktop on the mini PC ("Orion hub"), used from the Mac (remotedesktop.google.com/access).
  The user is away over Christmas and will work through it; voice from afar needs 6c (Tailscale).
- Evening: promo reel (version B, the user's voice), tidy-up of app-legacy.js (8 parts into their own modules), the
  "said it would check the weather, then didn't" fix (local-proxy PROMISE and ACT).
- 23:25 the user reported Orion answering every request with the error tone. The code, tried with a stand-in LM Studio on
  Hybrid and Local (wake word, private listening and voice on), answers normally, so most likely something on the mini PC
  stopped (LM Studio's server, the Orion server, or Claude refusing). Done overnight: the server now restarts LM Studio's
  server itself and logs why the local model failed; a clearer message when the model on this machine errors;
  windows/check-orion.ps1 to find out. Morning: pull, restart Orion, run the check, read Desktop\Orion check.txt.

## 18 Dec
- Morning: the mini PC was off; Orion started compromised, misheard words, the backdrop vanished on every theme (rings
  only) and answers said "something went wrong". In the browser here all of it works (start compromised, pick Nebular,
  backup restore), so the likely cause is the graphics chip resetting: LM Studio, Whisper and the backdrop all use it.
  Done: the backdrop recovers from lost graphics; check-orion.ps1 also lists restarts, sleep and graphics driver resets
  (event 4101) and the sleep setting.
- The check (11:35): every part answers now. The PC froze or lost power with no clean shutdown three times (Thu 01:13,
  Fri 00:21, Fri 10:51; Kernel-Power 41), and Windows Update restarted it at 01:38 Fri (why Orion was off in the morning).
  Sleep is off. No graphics resets logged. Next: the check now adds crash reports, hardware (WHEA) errors, the stop code,
  graphics driver and BIOS versions, temperature, free memory and whether Orion starts with Windows.
- Also 18 Dec: get_weather keeps a place only when the question names it (a model sent London unasked); a promise after
  an apology ("Sorry, I'll check. Give me one moment.") is caught too, only before any tool has run this turn; the system
  prompt tells Claude never to answer only that it will check.

## Later (agreed, not now)
- Errands (booking and buying), docs/ROADMAP.md Details 18: step 1 mock-up seen and fine for now.
- TV mode: the mini PC is on HDMI 1.
- Flight Simulator: the built-in graphics are below its minimum; options discussed (cloud gaming first, then Xbox or an
  external graphics card).
- Second check (11:41, Orion stopped for it): blue screens 0x1A MEMORY_MANAGEMENT (Fri 00:21, Fri 10:51) and 0x3B
  (Thu 01:13, FLTMGR.SYS); graphics driver 32.0.32031.5009 (13 Dec), BIOS 1.06, 15.8 GB visible to Windows, Orion is in
  Startup (but Windows waits at sign-in after an update restart). Suggested: Windows Memory Diagnostic first.
- Half screen: ‹ Close › under the row of cards; "take those away", "clear the cards" close; a local "closed" claim closes.
  Scratchy sound: soft clipper at the end of the audio (audio/safe-out.js).

## 19 Dec
- Memory tests (standard, then extended overnight): no errors. No crash since Fri 10:51. Suggested next: AMD's own drivers
  (Auto-Detect and Install), ask GMKtec about a BIOS newer than 1.06 (stop codes 0x1A x2, 0x3B), any extra antivirus.
- The check found LM Studio up with no model loaded ("400 No models loaded"): the server now loads the model itself
  (reviveLocal what: "load", from a question or the keep-warm ping), and start-orion.ps1 loads it at start.
- Phantom timer: Whisper repeated its wake prompt ("Orion, set a timer.") over noise, so Orion set a timer unasked. The
  prompt is names only now, and a bare "set a timer" after the name only wakes Orion. "Remove the alarm" (and cancel,
  clear, close, get rid of, switch off…) now stops a ringing alarm; before only exact phrases did.
- Models tested (npm run models:test, 32 requests): qwen/qwen3.5-9b 84% ~15 s; huihui-qwen3.5-9b-abliterated 75% ~22 s;
  lfm2.5-8b-a1b (Liquid, MoE 1B active) 66% but ~4 s. qwen3-14b uses 9 GB and left 2.5 GB free with the bigger Whisper.
  Whisper: base.en misheard half; large-v3-turbo too slow on the CPU (10 threads, wake word queues up); small.en-q5_1 is
  now in .env and hears well. The user wants to try fast MoE models; local-repair.mjs added to lift small models' scores.
  Idea agreed in principle: an online open-model brain (uncensored possible) with the PC's model as the offline fallback.
- 19 Dec afternoon: Orion switched to lfm2.5-8b-a1b (91% in the model test, ~4.5 s an answer, with local-repair.mjs) and
  Whisper small.en-q5_1. The user: "much improved, hearing me, much quicker, feels a lot better". Next: delete qwen3-14b
  (and qwen/qwen3.5-9b), then Tailscale (6c).
- Another 0x3B FLTMGR crash Sat 15:26 (idle, the user out). Memory: BIOS had 16 GB reserved for graphics (set earlier for
  qwen3-14b), leaving Windows 15.8 GB with ~13 used and 22.6 GB committed. LFM now loads with a 16384 context
  (ORION_LOCAL_CONTEXT; LM Studio's default 128000 took ~2 GB more graphics memory): ~6.4 GB on the chip. BIOS UMA frame
  buffer lowered to 8 GB (Windows ~24 GB). WSL capped at 2 GB (~/.wslconfig). Only Windows' own antivirus. WhoCrashed and
  AMD's drivers still to do if it crashes again.
- Tailscale done (6c): the mini PC and the iPhone on the user's tailnet; `tailscale serve --bg 5173` gives Orion a private
  https address. The iPhone (iOS 18.7) stayed black after "Tap anywhere to begin": AudioContext.resume() never settled
  there, so startUp never ran. Now raced against 1.2 s (also in listen-private). src/boot/page-errors.js sends page errors
  to the server log; ?debug=1 shows them on screen.
- iPhone fixes (19 Dec evening): runtime-config is fetched on *.ts.net too (it ran as the preview); proxies accept the
  Tailscale serve page (scripts/same-page.mjs); audio session "playback" except while the mic is open
  (platform/audio-session.js: it blocked the mic, "No microphone found"); three audio elements woken on the first tap and
  reused for your voice (iOS refused play() seconds after Enter); Apple's joke voices left out of the curated list;
  Add to Home Screen (manifest.json); Orion a little lower on an upright phone (PHONE_Y .57, the user's pick).

## 20 Dec
- The user wants to try, in llama.cpp's own llama-server (Vulkan build): DSpark speculative decoding for lfm2.5-8b-a1b
  (the LFM2.5-8B-A1B-DSpark draft, Q8_0) and LFM2.5-24B-A2B (reasoning-only, Q4_K_M ~15 GB: tight with 8 GB UMA, see
  19 Dec). `npm.cmd run llm:bench -- --url http://127.0.0.1:8080 --label <name>` measures both fairly. Steps given in the
  chat; results not yet back. Idea: quick voice replies on the 8B, heavy reasoning on the 24B, Claude last.
- PAUSED by the user (20 Dec evening: "too complex now, revisit tomorrow"). Pick it up when they ask, one step at a time.
  The steps given: free memory (`lms unload --all`); llama.cpp Windows Vulkan zip to C:\llama; check `--version`,
  `--list-devices`, `--help | findstr /i "dspark spec-type"` (llama.cpp's docs still say DSpark drafts must be Qwen3-based);
  baseline `llama-server -hf LiquidAI/LFM2.5-8B-A1B-GGUF:Q4_K_M -ngl 99 -fa on -c 8192 --jinja --port 8080`; then add
  `-hfd LiquidAI/LFM2.5-8B-A1B-DSpark-GGUF:Q8_0 --spec-type draft-dspark --spec-draft-n-max 7 -ngld 99` (also n-max 3, 5,
  and without --spec-type for auto-detect); 24B: `-hf LiquidAI/LFM2.5-24B-A2B-GGUF:Q4_K_M -ngl 99 --n-cpu-moe 10 -fa on -c 8192
  -ctk q8_0 -ctv q8_0 --jinja` (BIOS UMA is 8 GB: don't raise it back to 16). Each bench with --max 1024 --out
  test-output\bench.csv. Hugging Face repo names unverified. Liquid's own figure for DSpark on this 8B: only ~1.18x.

## 21 Dec: agreed to plan (after the weekly limit resets, 22 Dec 7pm)
- The user said yes to planning two improvements (from a pasted LocalAI plan; LocalAI itself turned down: Docker on Windows
  can't use the Radeon, so CPU only and slower; WSL capped at 2 GB; most of the rest already exists):
  1. Silero VAD for private listening and the wake word (now loudness only, which lets TV and noise through: phantom words,
     the timer nobody asked for). A new dependency: ask before adding.
  2. Speak sooner: the first spoken piece cut at the first comma (core/live-text.js readyPiece first), since Pocket TTS
     takes ~1.5 s a sentence.
  Plan first, show the user, nothing changed without their OK. Also still paused: the DSpark / 24B tests (20 Dec).
- 21 Dec, model options discussed (nothing changed): the user is on lfm2.5-8b-a1b (8B total, 1B active), already the best fit
  for 8 GB UMA. Within 8 GB: the same model at Q6_K if it's Q4 now (first try), IBM Granite 4.0 H Tiny (7B, 1B active),
  Qwen3-4B-Instruct (slower). A real step up (LFM2.5-24B-A2B, gpt-oss-20b at Low reasoning, Qwen3-30B-A3B-Instruct) is
  over 8 GB, so 2-3x slower; judge any model by `npm.cmd run models:test` against 91% at ~4.5 s. 2B-class dense models
  (LFM3-1.7B etc.) would likely be a step down in knowledge, not up.
- 21 Dec: Azure free trial, about £150 credit left, ends 4 Jan 2027; not upgraded to pay-as-you-go (keep it so unless the
  user chooses; budget alert first). Plan for 22 Dec after 7pm (Claude limit resets): first the online brain test through
  Azure AI Foundry (privacy rule in CLAUDE.md before any conversation goes there), then maybe Azure Speech as the backup
  voice, or a small VM for Hermes. The user hasn't picked between the first two yet; recommended the online brain.

## 22 Dec: agreed next (the user, 11am)
- Silero VAD: the user said yes ("let's try this next option"), to do tonight after the limit resets. It is the new
  dependency the 21 Dec note asked about, now agreed: a speech detector for private listening and the wake word, so TV
  sound and noise stop counting as talk. Plan it small, show the user, test on the TV.
- Calendar and messages working over 23 and 24 Dec. Calendar: Outlook's, through the Microsoft sign-in already built
  (add Calendars.Read, then the briefing's calendar card and "what's on today"); the privacy rule in CLAUDE.md first.
  Messages: iMessage reads only on the Mac; on the Windows hub there is no official way (WhatsApp none either): say so
  plainly and offer the choices.
- Fixed today: Orion spoke in the computer's voice although Your voice was on: since 20 Dec the server passed .env's old
  Voicebox profile (ORION_VOICE_LOCAL_VOICE) to Pocket TTS, which refused it. Also "beep": the chime heard back.
- 22 Dec 11am: the mic stopped answering at all after the day's listening changes; all loudness/Whisper tightening since
  20 Dec rolled back to the 19 Dec listening (text clean-up kept). The user wants this aspect rethought because it isn't
  reliable: tonight's Silero VAD is that rethink. Test each change on the TV with the user before stacking another.
- 22 Dec noon, the real cause of the deaf mic: the EMEET OfficeCore M0 Plus speakerphone (the hub's mic) recorded only a
  screeching tone (peak 1.0, Whisper wrote "[beeping]"), in Sound Recorder too. Fixed by its firmware update in EMEET's
  EMEETLINK app (emeet.com/pages/software-service-downloads; it showed "Device need to be updated"), then Restore
  defaults, gain 0. dev/mic-test.html (pick a mic, record 5 s, play back, see Whisper's raw answer) found it: use it first
  next time the mic misbehaves. The day's listening rollback stays; Silero VAD still planned, tested on the TV.
