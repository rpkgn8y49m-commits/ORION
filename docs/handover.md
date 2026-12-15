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
- Orion installed and runs; Ollama installed with **qwen3:14b** (already 4-bit, about 10 GB; context 8192, keep-alive set).

In progress when the session ended:
- `ollama ps` showed **100% CPU**: Ollama is not using the Radeon 760M, so answers are very slow and Orion gave up with a
  red error (its request timeout).
- Fix being tried: in PowerShell `setx OLLAMA_VULKAN 1` and `setx OLLAMA_IGPU_ENABLE 1`, quit Ollama from the tray icon,
  close PowerShell, reopen Ollama, then `ollama run qwen3:14b "hello"` and `ollama ps`. Want: 100% GPU (or mostly GPU).
- If still CPU: update the AMD graphics driver (AMD Adrenalin), restart, check again; Ollama's server log should show
  the GPU with library=Vulkan. Ollama's own docs: docs.ollama.com/gpu.
- If it loads on the GPU but spills over: a smaller model (qwen3:8b), or a smaller context.
- The user also mentioned setting up "Strata" (their idea for running a model across GPU and RAM); ask them what they
  mean before acting on it.

Then carry on with docs/friday-checklist.md (Part 2 onwards: step 12a is setting up Claude on this PC, Part 3 the speed
checks per step, Part 4 the whole thing). The pipeline page (Settings → How Orion hears, thinks and speaks) shows times.

## Later (agreed, not now)
- Errands (booking and buying), docs/ROADMAP.md Details 18: step 1 mock-up seen and fine for now.
- TV mode: the mini PC is on HDMI 1.
- Flight Simulator: the built-in graphics are below its minimum; options discussed (cloud gaming first, then Xbox or an
  external graphics card).
