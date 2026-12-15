# Mini PC: first-boot checklist (now Monday 14 Dec; was Friday 11 Dec)

Do these in order. Tick each one off; write down the numbers in the Notes column so we can compare later.
Orion's pipeline page (Settings → How Orion hears, thinks and speaks) shows the times of every answer.

## Part 1. Check the machine itself (before installing anything)

| # | Check | How | What we want | Notes |
|---|-------|-----|--------------|-------|
| 1 | Memory is two sticks | Task Manager (Ctrl+Shift+Esc) → Performance → Memory: "Slots used" and "Speed" | **2 of 2** slots, about **5600 MT/s** (one stick halves the AI's speed) | |
| 2 | Total memory | Same page | **32 GB** | |
| 3 | Graphics chip memory (BIOS) | Restart, press **Del** (or F7/F2) at the logo; look for "UMA Frame Buffer" / "iGPU memory" | Start at **8 GB**; try **12-16 GB** if the model doesn't fit on the graphics chip (step 14) || 16 GB set 15 Dec (iGPU Configuration = UMA_Specified); Del did not work, used Advanced startup → UEFI Firmware Settings |
| 4 | Performance mode (BIOS) | Same BIOS screen: "Power mode", "TDP" or "Performance" | The highest (often "Performance" or 54 W) | |
| 5 | Windows power | Settings → System → Power → Power mode | **Best performance** | |
| 6 | Windows up to date, drivers | Settings → Windows Update; AMD Adrenalin for the graphics driver | All updates in; latest AMD driver || Windows up to date 15 Dec; AMD driver not yet checked |
| 7 | Start-up apps | Task Manager → Startup apps | Turn off anything not needed | |
| 8 | Air and heat | Leave space round the box; nothing on top | It never feels hot to touch under load | |

## Part 2. Install Orion

Follow `windows/Install Orion.cmd` (it installs Node.js, Git and Orion, makes the shortcuts, asks before starting with Windows).
Then install Ollama (ollama.com) and, for comparison, LM Studio (lmstudio.ai).

| # | Check | How | What we want | Notes |
|---|-------|-----|--------------|-------|
| 9 | Orion opens | The Orion shortcut | The start-up plays and lands on Orion | |
| 10 | Keep the model loaded | Windows: Settings → System → About → Advanced system settings → Environment Variables → New (user): `OLLAMA_KEEP_ALIVE` = `-1`, `OLLAMA_CONTEXT_LENGTH` = `8192`, `OLLAMA_FLASH_ATTENTION` = `1`; then quit and reopen Ollama | Set before downloading models | |
| 11 | Download the brain | `ollama pull qwen3:14b` | Finishes; about 9 GB | |
| 12 | Tell Orion | In `.env`: `ORION_LOCAL_URL=http://127.0.0.1:11434/v1` and `ORION_PUBLIC_MODEL_LOCAL=qwen3:14b`; restart Orion | Settings → pipeline page lists qwen3:14b under Change | |
| 12a | Let Claude work on the mini PC (the user's wish, 13 Dec) | Install the Claude desktop app (claude.ai/download), sign in; open its Claude Code section on the Orion folder. Or: its Settings → Claude Code → Remote Control, share the Orion folder, so a session in the Claude app can ask to use it (each time asks your OK) | Claude can update and restart Orion itself (no more git pull / Control+C / npm run dev), and test the mic, speakers, Edge and Outlook on the real machine | |

## Part 3. Check each step for speed and quality

### Thinking (the brain): the biggest one

| # | Check | How | What we want | Notes |
|---|-------|-----|--------------|-------|
| 13 | Raw speed | `ollama run qwen3:14b --verbose`, ask "Tell me about the Lake District in three sentences"; read **eval rate** at the end | **10+ tokens/s** is good; under 6 is too slow | |
| 14 | Running on the graphics chip | While it answers, in another window: `ollama ps` → PROCESSOR column | **100% GPU** (a CPU/GPU split means it didn't fit: raise step 3, or a smaller context) | |
| 15 | Ollama or LM Studio? | Same question in LM Studio (Vulkan) with the same model; compare tokens/s | Keep the quicker one | |
| 16 | Thinking off | Ask the same question with and without Qwen's thinking (Claude adds the switch on the day) | Note the first-word time for each | |
| 17 | Quality score | `npm run models:test -- --model qwen3:14b` (and any other candidates) | **26+ of 32**; tools used correctly (timers, notes, weather) | |
| 18 | Real answers | Ask Orion 5 everyday things by voice; read the pipeline page | Brain's first words **under 1.5 s** (aim about 1 s); answers sensible, British spelling | |
| 19 | Stays loaded | Leave it 15 minutes, ask again | No slow first answer (no reload) | |

### Listening (speech to text)

Until Whisper is on the hub, this is the browser's speech service.

| # | Check | How | What we want | Notes |
|---|-------|-----|--------------|-------|
| 20 | Speakerphone is the mic | Plug the EMEET in by **USB** (not Bluetooth); Windows Settings → Sound: it is the input **and** output | Selected both ways; level moves when you talk | |
| 21 | Accuracy | Say 10 test sentences from across the room (include names, places, "set a timer for 25 minutes") | 9 of 10 right | |
| 22 | Pause | Pipeline page: "your pause" | About 2 s (the agreed end pause) | |
| 23 | Whisper (when installed) | Same 10 sentences | As accurate, and words ready within **0.5 s** of stopping | |

### Speaking (the voice)

| # | Check | How | What we want | Notes |
|---|-------|-----|--------------|-------|
| 24 | Computer's voice | Settings → Voice → test; pipeline page "first sound" | First sound **under 0.5 s** after the first words; sounds natural | |
| 25 | Own voice on the hub (first job, 7c) | The local voice trial | First sound under 1 s; sounds like you; names said right | |
| 26 | Loud enough | Volume 6-7 from across the room | Clear without distortion | |

### Waking (wake word, when built)

| # | Check | How | What we want | Notes |
|---|-------|-----|--------------|-------|
| 27 | Hears you | Say "Orion" 10 times from different spots | 9 of 10 | |
| 28 | Doesn't wake by itself | TV or radio on for 15 minutes | No false wakes | |

## Part 4. The whole thing

| # | Check | How | What we want | Notes |
|---|-------|-----|--------------|-------|
| 29 | End to end | 5 spoken questions; pipeline page total | From your last word to Orion's first sound: **about 1-2 s** (aim 1 s) | |
| 30 | Green all the way | Pipeline page after each answer | Every step green: nothing fell back | |
| 31 | Memory headroom | Task Manager → Memory while everything runs | **At least 8 GB free** for your projects | |
| 32 | Orion's drawing | Settings → Look → Performance; try Lighter | Note if the brain gets quicker with Lighter (they share the graphics chip) | |

If a number is off, change one thing at a time (steps 3, 10, 15, 16), check again, and keep what helped.
