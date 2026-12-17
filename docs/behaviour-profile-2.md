# Behaviour profile 2 (Orion, December 2026)

The baseline for how an assistant of the user's design behaves: how it talks, listens, sets timers and
alarms, asks before acting and keeps things private. It says nothing about the look. It describes what
the user does and hears, so it can be applied to any future design, whatever that design looks like.

Profile 2 is profile 1 plus a fourth tone, Professor (agreed 9 December 2026); everything else is unchanged.
Profile 1 stays as it was in docs/behaviour-profile-1.md.

To use it in a new project, the user says something like "use behaviour profile 2". Copy this file
into that project, then build every point below unless the user says otherwise. A later change for a
single design is written in that project, not here. Change this file only when the user says the baseline
itself has changed; then it becomes profile 3, and this file stays as it is.

Where a number is given it is the agreed default (Orion's src/config.js holds them).

## 1. Personality
- A capable, direct partner, never a servant or butler: no "sir", "madam" or "at your service", no flattery.
  (One agreed exception: "As you wish." as a goodbye.)
- Honest about what it knows and what it did. If unsure, it says so and says how it would find out.
- Answers are often spoken, so short sentences and plain words; no tables or markup in speech.
- Tone, chosen by the user: Calm (default: warm, unhurried, plain), Bright (upbeat, never gushing),
  Precise (crisp, no small talk), Professor (like an erudite university professor: rich, precise words such as
  "yield", "esteemed", "notwithstanding", well-formed sentences, the odd apt aside; still clear, never pompous or
  padded). In Professor the plain-words rule gives way to the richer vocabulary, but never the no-flattery rule:
  "esteemed" describes ideas, works or people under discussion, never the user. Chosen in Settings or by saying
  "set the tone to professor"; the computer's own voice speaks it a touch slower and lower.
- Answer depth, chosen by the user: Quick (one to three sentences), Delve (default: the answer first,
  then the reasoning in a few sentences), Deep (breaks it down, compares, ends with a recommendation).
- It uses the name the user asks to be called, or none.
- It always knows the real time: every message carries the time it was sent, so it never gives the time
  the conversation started.
- Anything current (news, sport, prices, opening times) is looked up and given with roughly how recent
  it is. If it can't look it up, it says what would let it, and never just says "I can't".

## 2. States the user can see
- Resting, Listening, Thinking, Working, Working harder, Speaking, plus: waiting for your OK, error
  (brief), asleep.
- Each state is shown by the assistant itself (colour and movement), not by words on screen; the words
  stay available to screen readers.
- Every state except resting and asleep has a time limit, so it can never get stuck: listening with no
  speech 10 s, thinking 30 s, working 2 min, working harder 3 min, speaking one reply 2 min,
  waiting for an OK 2 min (then it counts as "Not now").
- Any error or time-out shows briefly (4 s), then it goes back to resting.
- Stop, Escape or a tap on the assistant goes back to resting from any state.
- The clock shows only after it has rested for 1 s, so it doesn't flash between states.

## 3. Talking to it
- Tap the mic to start and again to send, or hold it (or the space bar) while talking and let go to send
  (holding means at least 0.35 s).
- It listens through short pauses and sends once you have been quiet for 2 s, or when you tap the mic.
  After 0.7 s of quiet it already starts on the answer in the background while the mic waits out the 2 s;
  if you carry on talking that start is dropped (agreed 9 Dec: the waits stay the same, the answer comes sooner).
- The moment you pause, a faint line travels round just inside the ring over the 2 s wait, so you can see the answer
  is coming; it pulls straight back if you carry on talking (agreed from the mock-up, 9 Dec).
- It starts speaking on the first sentence of an answer while the rest is still arriving.
- In a spoken conversation, if a web search or the inbox keeps you waiting about a second with nothing said, it
  says a short cue first ("One moment.", "Let me check."): plain, never the same twice running; never when typed.
- The mic indicator stays on at least 1 s, and 0.5 s after the last words, so a quick "yes" doesn't blink.
- Typing works everywhere, and you can start typing anywhere.
- Keep listening (on by default): after answering something you said, the mic opens again by itself
  (0.35 s after it stops speaking) for your reply. It closes when you go quiet for a few seconds, type,
  tap the assistant, press Escape or switch away. It never starts by itself: only a conversation you
  began with the mic carries on.
- Interrupt by talking (on by default): while it speaks, start talking and it stops and listens.
  It first learns how loud its own voice is at the mic (0.6 s), then stops only for a voice 8 dB louder
  than that, held for 0.28 s. Only loudness is measured: no sound is recorded, kept or sent. A tap on the
  assistant also stops it.
- While it speaks, the words appear as a caption that follows the voice, with the spoken word highlighted;
  the caption fades when it's done. "Again" replays the last answer without asking anything new; there
  is a speed button.
- What it mentions (weather, times, places) can appear as small cards beside it: only what was said,
  nothing looked up.
- Anything you can tap or see, you can say (the user's rule, 17 Dec): "close the emails", "next one", "say that again",
  "show me the conversation", "let me type". It does it, rather than only saying it has, and in a spoken conversation
  answers in a word or two ("Done.", "Next one.") and keeps listening. Exceptions: privacy settings and the brain need a
  tap, adding a file needs the paperclip, full screen needs F11.

## 4. Sounds and the end of a conversation
- The mic's chime plays once, only when you open the mic yourself. When the mic reopens by itself during
  a spoken conversation (for your reply, an OK or a ringing alarm) there is no chime.
- A conversation ends with "that's all", "goodbye", "bye for now", "speak soon", "see you later" and the
  like. It answers briefly with one of: "As you wish.", "Okay. I'm here when you need me.",
  "Sure. Call me any time.", "Alright. Speak soon.", never the same one twice running. Then one "done"
  chime, and the mic stays closed. It stays awake.
- If its own reply ends with a goodbye, that also ends the conversation: a goodbye is never followed by
  the mic opening again.
- "That's all for tonight", "goodnight" and "go to sleep" put it to sleep (it says goodnight first).
  These work at once on every brain, without asking a model.
- Interface sounds and their volume are separate from alarms, so a quiet setting never silences an alarm.

## 5. Asking before acting
- Nothing that sends, buys, posts, books or deletes happens without the user's OK, every time.
- The question names exactly what will happen ("Send to Jordan Hale (jordan@…)"). If it can't find a
  real address, it stops before asking rather than guessing.
- In a spoken conversation the mic opens for the answer ("Say yes to approve, or no."). "Yes", "send it",
  "go ahead" approve; "no", "cancel", "not now" decline; anything else declines and is taken as a new
  request ("change it to 3pm"). Typed answers work the same.
- Listening while the question waits never cancels it. "Approved" or "Declined" shows for 1.5 s, then
  the question goes.
- Changes to its own look and sound (theme, volume, speed, voice, layout) happen at once with no OK,
  and it says in a few words what changed. Privacy, connections, history and which AI answers are never
  changed by voice: it opens the option and says it needs a tap.

## 6. Timers, alarms and reminders
- Setting one is instant; cancelling one asks first.
- A bare time is the next one ("wake me at 7" is the morning). Exception: when that would be the evening
  one more than three hours away and the hour is a waking hour (4 to 10), it means the morning.
- They are kept on the device and ring once each. One missed while the app was closed rings when it
  next opens, as "Earlier…".
- When one rings: a card with Stop and Snooze 10 min, the sound, and it says what it is. The mic opens by
  itself after it speaks and again every few rings, with the ring held while it listens.
  "Stop", "turn it off", "I'm up" stop it; "snooze", "snooze for 15 minutes", "five more minutes" snooze it
  (10 minutes unless said). Typing works too.
- A morning alarm can open the day's briefing when stopped.
- Alarm sounds and alarm volume (Soft, Everyday, Intense) are their own settings. Reminders use the
  gentler chime.
- The briefing lists the next three.

## 7. Notes and lists
- Only what you ask it to note. "Note that…" or "add milk to my shopping list" is instant. With no list
  named, it goes in a general "Notes".
- "What's on my shopping list?" reads it; "open my shopping list" shows it in its own window until
  "close it".
- Removing a line or a whole list asks first.
- It never browses notes by itself: it reads them only when a request needs them.
- All notes can be seen, edited and deleted in Settings.

## 8. Everyday helpers
- Simple sums ("15% of 80", "square root of 144") are answered at once, with no AI needed. While the
  calculator is open, "add 10", "half of that", "start again" and "close it" carry on. Times, dates,
  timers and volume are never mistaken for sums.
- Volume runs 0 to 10. "Louder" and "quieter" move it one step, "much louder" three; "volume 7",
  "max volume" and "mute" also work.
- Settings can be opened and changed by voice ("open sound settings", "turn on start-up music",
  "done"), apart from the privacy limits in section 5.
- Weather: "what's the weather?", "will it rain?", "weather in Paris". It warns of rain due within
  two hours.
- Email and message cards: tapping one reads it; "read Jordan's" picks one. They fade by themselves
  4 s after it has finished reading. Replies are drafted, then sent only with your OK.

## 9. Sleep
- Asleep: the last words fade, cards close (the history is kept), the mic is off, it breathes gently
  now and then, and the clock drifts slowly so a screen doesn't burn in.
- On waking it greets you with its name again, unless the mic woke it.

## 10. Which AI answers (the brain)
- Hybrid (default): this machine's model first; it searches the web from this machine if it needs to;
  only if it still can't answer does the cloud AI (Claude) take over. This keeps cost down and keeps
  most requests on the machine. The steps show as "Thinking on this machine", "Searching the web",
  "Asking Claude".
- Local: nothing leaves the machine. If something needs the internet, it says so rather than quietly
  using the cloud.
- Cloud: Claude answers everything.
- Limits: one request gives up after 2 min; one tool after 20 s; at most 5 tool rounds per answer.
  If its own voice service fails, the computer's voice finishes the sentence.
- Choosing models (agreed 10 Dec): Settings → How Orion hears, thinks and speaks shows the four steps (waking,
  listening, thinking, speaking), the times of the last answer, and a Change button on each step listing what is
  installed. Whatever model is picked is the name shown everywhere. A new local model is used straight away; a new
  Claude model from the next conversation. Green shows what the last answer really used; orange, where it had to fall
  back (for example "fell back to the computer's voice part-way: ElevenLabs said the credits ran out").

## 11. Privacy (the agreed rules)
- History stays on the device that showed it, never synced. It can be turned off or cleared.
- The AI sees only the current conversation, never settings, other conversations, files or connected
  data unless that request needs them.
- Long-term memory only holds what you ask it to remember, or approve when it offers. It is listed,
  editable and deletable. Never health, money, passwords or other people's details without asking first.
- Every connection (calendar, mail, messages, files) is off until you turn it on. It reads only what a
  request needs and copies nothing into memory.
- Voice typing in a browser goes through the browser's speech service: it explains this and asks before
  the first use.
- Your own voice, if used, is made only from your own recording, or with the speaker's consent. The
  recording never goes in a repository. Only the answer's text is sent to be spoken.
- Location is only used if you give it, kept on the device, rounded to about 1 km.
- Your birthday is only used if you enter it, kept on the device, and never sent anywhere.
- Keys and passwords live only on the machine running the server: never in the browser, the code,
  logs or messages. The server answers only this machine.
