# Orion roadmap

Agreed plans and decisions, so any future session (or person) picks up where we left off.
Nothing here is built yet unless it says so. Keys and personal details never go in this file.

## Next: the mini PC (GMKtec M6 Ultra, Windows 11), delayed: now expected Monday 14 December 2026 (was 11, then 12 December)
- Install with the Windows kit (README → "Windows 11: the always-on hub"; windows/ folder).
  The kit is written but untested on real Windows: expect small fixes on the day.
- Check: mic in Edge, sounds and launch sound, your ElevenLabs voice, start at sign-in, full screen.
- Connect Outlook again on the mini PC (Settings → Privacy → Connect; same Application (client) ID).
- Once it runs there: call it version 1.0.
- Evil Orion's own voice (the user's idea, 11 Dec): once the user's voice is cloned with the free voice on the mini PC, make a
  copy for the Compromised theme and change it to suit (lower, flat, colder, with a real filter or echo, which the
  computer's voices can't have). Until then it uses the computer's own standard voice, at normal pitch and speed.
- Phone layout fixes (seen 9 Dec in the iPhone pictures; not urgent): on the emails screen the round conversation button
  bottom left sits over Orion's words; on the briefing and email screens the right-hand card runs off the edge and looks
  cut off rather than scrollable. Mock-ups first.

## Up next (agreed 26 December 2026; the user back from his parents' around the New Year)
Double usage runs until midnight going into 4 January, so build, don't fix, while it lasts. One thing at a time, each
tested on the TV with the user before the next.
0. First, the user's priority (26 Dec): Claude working directly on the mini PC. Install the Claude desktop app there, open
   the chat, + → Add folder → C:\Users\Greg\ORION. Then Claude edits, tests, restarts Orion and reads the logs itself
   (no git pull steps for the user; deletes still need his OK). Set it up together when he is back.
1. Smoother voice, measured first (the user's pick with Clarke Brokwell's suggestion, 26 Dec): the pipeline page shows, for
   each piece of an answer spoken in your voice, how long Pocket TTS took to make it, how long it plays, and any wait for the
   brain's next sentence. One long answer on the TV says which cause the mid-sentence pauses have; then the small fix: shorter
   pieces so each is ready in time, or a slightly later start so there is a buffer. speak.js already fetches the next piece
   while one plays.
2. Shared memory between the phone and the TV: both already reach the same mini PC; notes, tasks, reminders and history
   live in each browser. Moving them to the mini PC changes the agreed privacy rule ("never synced"): the user decides first.
   Alarms and timers still ring only on the device they were set on.
3. Calendar: iCloud, through CalDAV with an Apple app-specific password the user makes and puts in .env himself; read only
   at first ("what's on today", the briefing's calendar card); the privacy rule written in CLAUDE.md first.
4. Messages: iMessage only on the Mac; on the Windows hub there is no official way (WhatsApp none either): set out the choices.
5. Silero VAD, only if listening still needs it now the EMEET's firmware is fixed (new dependency: agreed in principle).
6. TV to HDMI 1 by voice (TCL Fire TV, over ADB on the home network; the user enables ADB debugging; Google's ADB tool is a new
   install: ask first).
Later, the user's wishes: games and other apps, the media centre, Orion growing into its own OS on the TV.
Ideas to make it a daily tool (26 Dec; the user liked them, nothing picked yet; first three suggested): the morning briefing
spoken by itself when the alarm stops; a shopping list that follows you to the phone (with shared memory); TV and Fire TV by
voice (inputs, volume, "open Netflix"); bin day and other repeating jobs; the best dry window to walk the dog; "what should I
watch?"; ambient mode with photos when idle; hands-free cooking (step by step with timers); smart home and routines (what
devices first: Home Assistant or Alexa); send to my phone; train and traffic times; parcel tracking from emails.

## Plan: order of work (agreed 6 December 2026, updated 7 December)
The numbered lists further down hold the details; this is the order to do them in.

**Phase 1: quick wins before the mini PC (now to 10 December)**: no new software or sign-ins.
1. ~~Email cards fade away after reading.~~ Done 6 Dec, with the new card layout (tilted orbit, main card bottom left and 10% larger, five briefing cards).
2. ~~Sleep tidy-up: Orion's last words fade when it sleeps, the irregular sleeping pulse, clock drift.~~ Done 6 Dec.
3. ~~Control Orion by voice (sleep, themes, simple settings) together with the voice settings page
   (the voice switch is one of the voice commands).~~ Done 6 Dec (the wake word itself is still phase 2).
4. ~~Live answers from the web (Claude web search).~~ Done 6 Dec.
5. ~~Reminders, timers and alarms.~~ Done 6 Dec (the Reminders card in the briefing is real now).
5b. ~~Tasks that work.~~ Done 8 Dec: add, read, tick off and delete by voice or typing, kept on this machine; the
   briefing's Tasks card is real and a tap ticks one off; Settings → General → Tasks. Microsoft To Do joins it in 9.

**Phase 2: onto the hub (11 December)**
6. Install on the mini PC; make it recover by itself; check Claude and ElevenLabs spend limits.
6b. **Reliability when things go wrong** (built 16 Dec, see CLAUDE.md Reliability) (added 7 Dec, goes with 6): no internet, a slow or failed
   answer, a misheard word: Orion says plainly what happened and what it will do (retry, wait, or use
   the Local brain), never freezes or goes silent. Details: Jarvis 16.
6c. **Reach Orion from anywhere: phone, work, holiday** (asked 9 Dec): the mini PC stays the one Orion (your history,
   notes, tasks, Outlook sign-in and keys stay on it); the phone and other computers open it over a private network.
   Plan: Tailscale (free for personal use; an app on the mini PC, the iPhone and the MacBook), with `tailscale serve`
   giving Orion an https address only your own devices can reach, forwarded to 127.0.0.1, so Orion is never on the
   public internet and the server still listens on this machine only. https matters: phones only allow the microphone
   on secure pages. Needs: CLAUDE.md privacy rules amended first (who may connect and how); the server's "other sites"
   check to allow that one address; a sign-in step on Orion as a second lock; the phone layout fixes (above); alarms and
   reminders still ring on the hub, and the phone shows them only while Orion is open there. Not a public web address,
   not port forwarding on the router.
6d. **Phone offline view** (asked 9 Dec, after 6c): when the phone can't reach the mini PC (no signal, no Wi-Fi, or the
   home internet down), it shows your tasks, notes and reminders as they were at the last connection, clearly marked
   as not up to date, and catches up when it's back online. The copy stays on the phone only; privacy rules first.
6e. **Phone as a proper app** (part of 6c): Add to Home Screen gives Orion its own icon (the cut O) and name, opening
   full screen with no browser bars. Mock-up of the icon and the phone's opening screen first.
6f. **Orion's own sign-in** (part of 6c): a passcode on Orion itself, remembered on each of your devices, as a second
   lock on top of the private network (a lost phone, or someone else using your laptop). Mock-up and privacy rules first.
6g. **Alarms and reminders as phone notifications** (after 6c): when something goes off on the hub, the phone gets a
   notification even when Orion isn't open there. Mock-up first.
6h. **Private listening from the phone** (after 6c and 7c): instead of Apple's speech service, the phone sends your
   voice over the private connection to the mini PC, whose own speech-to-text turns it into text. Privacy rules first.
7. "Orion" wake word: built 16 Dec (voice/wake.js, through Whisper on the mini PC; Settings → Voice). To tune in the real room
   (false wakes from the TV, missed wakes).
7b. Connect Orion's Local brain to the local AI you install yourself on the mini PC (built 7 Dec: put
   ORION_LOCAL_URL=http://127.0.0.1:11434/v1 and ORION_PUBLIC_MODEL_LOCAL in .env). Hybrid now means local first,
   then a web search from the mini PC, then Claude only if needed. On the day: `npm run models:test -- --model a,b,c`
   to compare the Qwen sizes, then pick the search (SearXNG on the mini PC, or Brave). Check the model can use
   tools, so weather, email and voice commands work on Local too. First try (agreed 10 Dec): Qwen3 14B at
   4-bit (about 10-11 GB), so the whole pipeline fits with about 10 GB of the 32 GB left over for other apps
   (the user's choice). Rough memory for the pipeline: Windows + Orion in Edge + server 5-6 GB, wake word under
   0.1 GB, Whisper 1-2 GB, 14B brain 10-11 GB, cloned voice (Qwen3-TTS 1.7B) 5-6 GB, SearXNG about 0.5 GB:
   about 22-24 GB. The graphics chip shares the same 32 GB. A 27B or 30B-A3B brain with the full voice comes to
   31-33 GB (too tight); only if 14B's answers are too weak, try 30B-A3B with a lighter voice (0.6B) and small
   Whisper (about 28 GB). Measure real use on the day (Task Manager). Keep the instructions Orion sends to Local short; measure speed
   on the mini PC. Claude stays the everyday brain, Local the private mode.
   First-boot checklist (agreed 10 Dec): docs/friday-checklist.md: check the machine's settings first (two memory sticks,
   graphics memory and performance mode in the BIOS, Windows power), then each step of the pipeline for speed and quality.
   Friday's brain plan (agreed 10 Dec, after weighing a six-model "specialist" plan from Gemini): one local model, not a
   router plus specialists (every hand-over adds delay, swapping models in from the drive takes seconds on the 760M, the
   memory is needed for the wake word, Whisper and the voice, and Orion's own code already sorts sums, settings, timers and
   when to ask Claude). On the day: (1) put Qwen3 14B on, kept loaded (OLLAMA_KEEP_ALIVE=-1, so it never reloads
   mid-conversation) and try it with Qwen's thinking off for everyday answers (quicker first words); (2) run
   `npm run models:test` on the 14B and one or two of Gemini's picks if they really exist in Ollama (e.g. a 3-4B and a
   9B); the scores show in the pipeline page's Change list; (3) ask a few spoken questions and read the times on the
   pipeline page; (4) add a second model only if the numbers show a gap. Kept in reserve: a small fast model (3-4B) for
   quick replies if the 14B takes over about 1.5 s to start speaking on simple chat.
7c. **Voice pipeline on the hub** (agreed 9 Dec): Orion stays a pipeline of separate AIs, each picked for its one
   job, rather than one voice-to-voice AI (those are mostly cloud, cost more, and make tools, privacy rules and "needs
   your OK" harder). The pieces: (1) wake word, a tiny model listening only for "Orion", on the machine; (2) listening,
   speech-to-text on the machine (e.g. Whisper), replacing the browser's (Google in Chrome), so your voice stays at
   home; (3) thinking, the Local brain first and Claude when needed (7b); (4) speaking, your ElevenLabs voice first,
   later a private voice model on the machine. Each piece can be swapped on its own when a better one comes out.
   Built 10 Dec: the pipeline page (Settings → How Orion hears, thinks and speaks) picks the local and Claude models and
   the voice, and shows what each answer really used. Each new piece (wake word, Whisper, private voice) joins its step there.
   Speed is the catch: every hand-over adds a little delay, so the steps overlap (listening streams, the brain
   streams, Orion speaks the first sentence while the rest is still coming). Target: Orion starts answering within
   about a second of you finishing. On the day: try two or three listening models and two or three voices with the
   real mic in the real room, measure accuracy and delay, keep the fastest good combination. Privacy rules in
   CLAUDE.md get updated before private listening replaces the browser's.
   **Private voice candidates** (looked at 9 Dec; for after Friday's setup, not on the day): Voicebox
   (jamiepine/voicebox, MIT) first: it uses any graphics card on Windows (DirectML), so the mini PC's AMD chip
   helps (no Nvidia there); several voice models in one app (Qwen3-TTS, Chatterbox Turbo, Kokoro…), a local REST
   API for Orion, and Whisper listening too (piece 2). Plan: clone the user's own recording with Qwen3-TTS (it takes
   delivery instructions, good for the Professor tone), time how long before Orion starts speaking; too slow, try
   Chatterbox Turbo; still too slow, ElevenLabs stays and Kokoro (fast, no cloning) is the private stand-in.
   Alternatives: VoiceStudio (debpalash/VoiceStudio, AGPL, beta, Nvidia-leaning), XTTS v2 (non-commercial licence),
   F5-TTS (slow without Nvidia), Piper (fastest, no cloning from a short clip).
   Your own voice on the hub (agreed 9 Dec, first job once the mini PC is set up on Friday 11 Dec): the ElevenLabs
   Starter allowance ran out on 9 Dec, so the computer's voice (the user likes it) is used for testing until it refills
   next month. On the mini PC, try two or three voice models that run on the machine, made from the user's own
   recording (kept on the mini PC only, never in the repo or online): one that copies the voice from a sample, and one
   trained once on longer recordings (slower to set up, much faster to speak on a machine without a big graphics card).
   The user listens and picks the closest; Settings offers it beside the computer's voice, which stays as the fallback.
   Then ElevenLabs is no longer needed.
7d. **Local with web search** (asked 9 Dec): a specific setting, a switch under Brain = Local, "Let Local search the
   web", off by default. The local model answers everything; when it needs current information it sends only a few
   search words (never names or personal details) to the search service (SearXNG on the mini PC, the private choice,
   or Brave), reads the results and answers. The conversation never leaves the machine and nothing goes to Claude.
   Uses Hybrid's existing search step without the Claude step. Amend the Local rule in CLAUDE.md (Memory and privacy)
   first; mock-up of the switch first; test with the real local model on the mini PC.
7e. **Sport from BBC Sport first** (asked 9 Dec): for sports results and fixtures, Orion looks on BBC Sport first and
   says so ("According to BBC Sport..."); if it isn't there (a smaller league), other sites, and it says which. Cloud
   and Hybrid: an instruction in Orion's system prompt for Claude's web search; Hybrid's and Local's own search (7d):
   BBC Sport searched first. Small; can be done before the mini PC.
7f. **Phone calls** (asked 9 Dec; after 7 and 7c, since it needs the wake word and the voice pipeline). Talk it
   through again before building. Two parts:
   (1) **Orion rings people for you**: "Orion, call Mum and Dad" / "call Mum mobile". Easy version: Orion finds the
   contact and has the iPhone place the call (through the Mac, or Alexa calling); Orion doesn't join the call.
   Full version: Orion places the call itself through a phone service (below) and can speak on it. Calling asks first
   unless agreed otherwise (it counts as "sends").
   (2) **A phone number people can ring and Orion answers**, 24 hours a day while the hub is on. No truly free
   permanent UK number exists (free ones are trials, test-only or limited). Likely choice: a Twilio UK mobile number,
   about $2.50 a month plus about $0.01 a minute to receive calls (prices checked 9 Dec); callers pay their normal
   rate to a mobile. The call's audio streams to the mini PC: speech-to-text, the brain, then the voice back down
   the line. Expect a short pause before each reply on the local model. Needs first: privacy rules in CLAUDE.md
   (who may ring, what Orion may say or do for a caller who isn't you: nothing private, no tools that read your
   data or send anything), telling callers they are talking to an AI, and a way for the call service to reach the
   hub without putting Orion on the public internet (the server listens on 127.0.0.1 only). A Twilio trial number
   to test with before paying.

**Phase 3: your real day (the Microsoft bundle)**: highest priority after the hub (agreed 7 Dec).
One extra permission approval for all of it; built together because each part uses the same data.
8. Real calendar (Outlook calendar, same sign-in). 8b. **Spoken briefing, morning and evening**
   (new 7 Dec, Jarvis 13): about 30 seconds on weather, today's meetings, important email and
   reminders; needs 8. Mock-up first. 8c. **Chained requests, tested and polished** (new 7 Dec,
   Jarvis 14): "summarise today's important emails and remind me to reply tonight". Mostly works
   already with Claude; test it on purpose with the real data. 9. To-do lists (Microsoft To Do).
10. Full email window with Reply / Forward. 11. Writing help.

**Phase 4: the Jarvis brain**: needs phase 3's real data.
12. Memory: people and preferences ("which Jordan", your usual sign-off), with a page in Settings to
see, edit and delete everything (rules in CLAUDE.md first). 14. Speaking up first (proactive):
smart nudges such as an important email or a clash in the calendar; quiet hours. 14b. **Working in
the background** (new 7 Dec, Jarvis 15): longer jobs (research, a long draft, tidying notes) carry on
while you talk; a soft chime when ready. 13. Commute and traffic.

**Phase 5: around the home**: shared setup (Home Assistant on the mini PC).
15. Smart home. 16. Music and TV. 17. Who's at the door.

**Phase 6: beyond the hub**: connecting other devices securely.
18. Orion on the iPhone (and Siri hand-off). 19. Messages (the Mac relays texts).

**Phase 7: your computer**
21. Your computer: files and "what's on my screen?". (Item 20, installing a local AI, is yours:
you install it; Orion connects to it in 7b.)

**Whenever**: 22. ~~Refilm the promo.~~ Done 7 Dec (promo v7). Later: film it on the mini PC with one
real Claude answer and Orion speaking in your voice; a test mailbox if real email is shown.

**Already in place** (from the 7 Dec review, so they are not built twice): Approve before anything is
sent or deleted, harmless things at once; interrupting by talking or a tap; Local brain = nothing
leaves the machine, Hybrid uses Claude only when needed; notes and reminders kept on this machine;
one request can use up to five tool steps with Claude.

## Details: core to-do (numbers are references, not the order)
1. **Email cards fade away** once Orion has finished reading an email (no closing by hand). **Done.**
2. **Real calendar and briefing**: Outlook calendar through the same Microsoft sign-in
   (adds the Calendars.Read permission, approved once). The briefing becomes your real day:
   calendar, weather, important email.
3. **Wake word "Orion"**: always listening for its name on the hub, on the machine itself
   (nothing leaves the PC until it hears "Orion"). Preferred engine: Picovoice Porcupine (custom
   wake word, runs in Orion's window, free personal plan: check its terms first; the access key
   goes in .env). Alternative: openWakeWord (open source, needs Python). Ask before adding either.
   Settings: Wake word "Orion" (default) / "Hey Orion" (if it wakes by mistake) / Off, plus a
   small sign when it is listening for its name. Tune sensitivity in the real room.
3b. **Done.** **Control Orion by voice** (right after the wake word): new tools so any brain that uses
   tools can do it. "Go to sleep" / "goodnight" (sleep mode; "Orion" or a tap wakes it),
   themes ("switch to Nebular", "use a light theme"), simple settings ("speak a bit faster",
   "launch sound off", "stop listening after answers", "hide the clock"), and the voice switch
   from item 5. Look-and-feel changes happen at once and Orion says what it changed. Privacy and
   connections never change by a misheard word: disconnecting Outlook, deleting history and
   switching to or from the Local brain ask first or stay in Settings only.
4. **Full email window**: tapping an email card opens a larger window with the whole email and
   Reply / Forward (both still ask for Approve before anything is sent).
5. **Done.** **Voice settings page, redone**: "Voice of Orion: your voice (default)", then a small set of
   4-5 good alternative voices (not the long list of computer voices), and a switch "Change by
   asking" so the AI in use can switch voice when asked ("try a different voice", "back to my
   voice"; a set_voice tool, no approval needed). Show which AI is answering (e.g. Claude Haiku
   5.5, Local).
6. **Local brain (private mode)** on the mini PC: an on-device model that can use tools.
   Email already works on Local, and nothing goes to Claude there.
7. **Messages (texts)**: iMessage exists only on Apple devices. On the Mac: read the Messages
   history (needs Full Disk Access for Terminal), send through Messages after Approve. For the
   Windows hub: the Mac would relay texts. Decide which. Until then texts are samples.
8. **Runs unattended**: comes back by itself after a crash or restart, and says when something
   needs attention (e.g. "Outlook needs signing in again").
9. Check the Claude and ElevenLabs spend limits (an always-on hub talks more).
10. **Done.** **Sleep mode clears Orion's last words**: when Orion goes to sleep, the text of what Orion
   last said stays on screen. It should fade away when Orion sleeps (the conversation history
   itself is kept; only what is shown goes). Clear it when Orion falls asleep, not the moment the
   answer ends; waking and asking, or Again, brings it back.
   With it, **a sleeping pulse**: in sleep the ring's glow brightens and fades very slightly at
   irregular, slow intervals (about 6-15 seconds, now and then a deeper one, like breathing in
   sleep), calmer than awake; nearly still with reduce motion. Also a tiny slow drift of the
   clock's position, so a hub screen showing the same thing for hours does not ghost.
11. **Done.** Refilm the promo (v7, 7 Dec).

## Details: Jarvis-level abilities (numbers are references, not the order)
Capable like Jarvis, but Orion's own voice: direct, never butler-toned (see CLAUDE.md).
Anything that sends, buys, books, posts or deletes still asks for Approve.
1. **Speaks up first (proactive)**: heads-ups without being asked ("rain in 20 minutes",
   "your 3pm moved to 4", "parcel arriving 2-4", "Jordan has emailed twice"). Quiet hours and
   a setting for how chatty it may be.
2. **Memory**: remembers what you tell it ("Priya's my sister", "MOT is in March") and uses it.
   "Forget that" works; a page to see and delete everything remembered. Rules go in CLAUDE.md first.
3. **Done.** **Reminders, timers and alarms**: "remind me at 6 to call Mum", "10-minute timer",
   "wake me at 7 with the briefing".
4. **Done.** **Live answers from the web**: news, sport, opening times, "what's that film with...".
   Claude's web search.
5. **Orion on your phone**: from the iPhone, at home or away, securely connected to the hub
   (no open ports); Siri hand-off ("Hey Siri, ask Orion...").
6. **Smart home**: lights, heating, plugs, "goodnight" turns everything off. Depends on the
   devices you have (ask); likely through Home Assistant on the mini PC.
7. **Music and TV**: "play something chilled", pause, next. Spotify (needs Premium).
8. **Who's at the door**: a camera doorbell's picture on the hub when someone rings (depends
   on the doorbell).
9. **To-do lists**: Microsoft To Do through the same Outlook sign-in (adds a permission,
   approved once).
10. **Commute and traffic**: "how long to work right now?", and a heads-up in the briefing.
11. **Writing help**: drafts emails in your style, sums up long emails and documents,
    "what do I need to reply to today?".
12. **Your computer**: find and open files, "what's on my screen?" (Settings → Abilities already
    lists Files and Screen reading as switches; not built yet).

13. **Spoken briefing, morning and evening** (phase 3): the first time Orion wakes in the morning
    (or at a time you choose, and in the evening) it speaks about 30 seconds: weather, today's
    meetings, important email, reminders due today; the cards show the same. Off, morning only, or
    both in Settings. Never reads private details aloud while you choose "quiet". Mock-up first.
14. **Chained requests** (phase 3): one request across tools: mail, notes, reminders, weather, web.
    "Check today's emails, sum up anything important and remind me to reply tonight"; "if it's
    raining tomorrow morning, move my first reminder earlier". Write a set of test requests and fix
    what trips up. Anything that sends or deletes still asks.
15. **Working in the background** (phase 4): a job that takes a while runs on while you keep
    talking; the ring shows it is busy, a soft chime and a card when it is ready. One job at a time
    at first.
16. **Reliability when things go wrong** (phase 2): offline, slow answers, failed sign-ins, misheard
    words: a short spoken explanation and the next step; retries quietly once; offers Local when
    Claude cannot be reached; never leaves the ring stuck thinking.

**Phase 9: Orion as the whole computer (the user's idea, 16 Dec)**: not a new operating system underneath (drivers,
memory, disks stay Windows' job, or a slim Linux later), but the only thing you see and use, as ChromeOS and the Steam
Deck do: the hardware's system hidden, one app on the whole screen. Orion is already shaped that way. In order:
24. **Start straight into Orion**: the mini PC signs in and opens Orion as its whole shell (Windows' single-app shell),
    the desktop never shows; a safe way out for maintenance (a key combination or "Orion, show the desktop", agreed first).
25. **Opening other things and coming back**: "put on Netflix", YouTube, music, a game, a file; Orion launches it full
    screen and returns when it closes. The media hub idea (streaming apps, a film library, YouTube on the TV) becomes
    this part of Orion rather than a separate app. Mock-ups first.
26. **Files and photos** in Orion's own look (ties to 21).
27. **Looks after itself**: updates, a restart that recovers, backups of notes, tasks and settings, all without
    PowerShell; Orion says plainly what it did.
28. **Then decide** whether Windows underneath is still worth it, or a slim Linux that boots into Orion (faster, quieter,
    but LM Studio, Pocket TTS and Whisper would need checking there first).
Why it matters beyond the hub: an assistant-first "OS" running every day on a real machine is the user's strongest
design showcase.

**Phase 8: errands (the user's request, 13 Dec; after the mini PC is set up)**: 23. Orion books and buys for you
(flights, restaurants, shopping), in three steps; see Details 18. Step 1 mock-up shown 13 Dec (flight cards on the desktop, restaurant
tables on the phone, each with Open on site; nothing booked) and fine for now; it will use Orion's own ring and orbiting cards.
Then 24. hand bigger jobs to Hermes Agent (Details 19).

Not now: knowing when you're in the room (privacy first), banking (no).
17. **TV mode** (the user's request, 7 Dec; after the mini PC is set up): a TV mode switch, and Orion controls the TV
   by voice: switch inputs ("HDMI 2", "the PlayStation", apps), volume up, down and mute, and picture settings
   (brightness, picture mode such as Movie or Game). How depends on the TV's make: most smart TVs can be controlled over
   the home network (Samsung, LG, Sony, Android/Google TV), or from the mini PC over HDMI. Needs the TV's make and model
   first; mock-ups first for how TV mode looks.
   The mini PC is on the TV's HDMI 1 (15 Dec).
18. **Errands: booking and buying** (the user's request, 13 Dec; after the mini PC is set up; mock-up of step 1 first):
   "find me flights to Malaga in March under £150", "book a table for two on Saturday at 7", "order the usual shopping".
   A helper that uses websites as you would (Claude's computer use, in a browser on the mini PC kept signed in to your
   accounts), only on sites you have approved (a list in Settings), so a dodgy page cannot steer it elsewhere.
   - Step 1, find and compare: a short list of choices as cards with prices and links; nothing is booked.
   - Step 2, fill in, you press Pay: it fills the forms and stops on the final page; you tap the last button yourself.
   - Step 3, pay by saying yes: only on trusted sites, under a spending limit you set (e.g. £50 an order); every payment
     still asks ("Pay £42.50 to Tesco?") and needs your yes.
   Orion never sees or keeps card numbers: payment uses what the site or browser already holds (saved card, PayPal).
   Costs a few pence to a few tens of pence of Claude per errand; websites change, so sometimes it hands back to you.
   Memory and privacy rules for it are agreed and written in CLAUDE.md before it is built.
19. **Hand jobs to Hermes Agent** (the user's request, 21 Dec; Nous Research's open-source agent, installed by the user on the
   mini PC that day): "Orion, get Hermes to …" passes a bigger job (research, a script, a file job) to Hermes, which works in
   the background; when it's done Orion chimes and tells you (fills Phase 4's "background jobs with a chime"). Orion stays
   the face and voice; Hermes is the worker behind it. Later Hermes could be the hands for errands (Details 18), with
   Orion's approval card before anything is booked or paid. The user's aim: Orion's own experience stays as good as
   possible; Hermes is a helpful extra, never a reason for Orion to feel slower or less reliable. First: the user tries
   Hermes on its own; then plan how Orion talks to it. Before wiring: agree and write in CLAUDE.md what Hermes may see and
   do (e.g. never the email), and keep its model off the local one while Orion is using it (memory).

## Only if Orion is ever published
- The plain name "Orion" is crowded in software and AI (Kagi's Orion browser has filed ORION in
  Classes 9 and 42; Orion Advisor Solutions has "Orion" AI assistants; several "Orion AI" apps on
  Google Play). "OrionO" is too close, and "OORION" (voice read-aloud software) is already filed.
  Fine for personal and family use.
- Ideas (unchecked): a product name from Orion's own stars, keeping "Orion" as the assistant's
  name: Mintaka, Meissa, Alnilam, Saiph; or a made-up word (Orvana, Lumeo, Aurin, Halora).
  Register the ring logo as well as the name.
- Also needed: UK trade mark (and an attorney's clearance check), privacy policy (UK GDPR),
  Microsoft publisher verification for other people's Outlook, signed installers, a cost model
  (own keys or subscription), support. Path: family and friends, then a small invite-only test,
  then public.

## Rough progress (December 2026)
Personal everyday hub: about 65%. Public product: about 25-30%.
