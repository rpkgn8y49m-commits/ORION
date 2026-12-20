/* Orion central configuration.
 *
 * Every endpoint, model name, timeout and limit is defined here, once, in SCHEMA.
 * Nothing else in the codebase may hardcode these values.
 *
 * Visibility of each entry:
 *   public (default) : may be sent to the browser; env name starts with ORION_PUBLIC_
 *   server: true     : read only by server-side code (scripts/serve.mjs, later the desktop app)
 *   secret: true     : a key or password; server-side only, never logged, never sent to the browser
 *
 * This file must stay free of browser- and Node-specific globals at import time,
 * so both the page and server-side scripts can import it.
 */

export const SCHEMA = [
  // ---- AI ----
  { path: "ai.backend", env: "ORION_PUBLIC_AI_BACKEND", type: "enum", values: ["preview", "local", "cloud"], default: "preview",
    doc: "Which brain answers. preview = built-in samples; cloud = Claude through the Orion server (set automatically when ANTHROPIC_API_KEY is set); local = a model on this machine" },
  { path: "ai.models.cloud", env: "ORION_PUBLIC_MODEL_CLOUD", type: "string", default: "claude-haiku-5-5", doc: "Claude model for the cloud backend" },
  { path: "ai.models.cloudChoices", env: "ORION_PUBLIC_MODEL_CLOUD_CHOICES", type: "string", default: "claude-haiku-5-5,claude-sonnet-5-5", doc: "Claude models you may pick in the pipeline page (comma-separated); the server refuses any other" },
  { path: "ai.models.local", env: "ORION_PUBLIC_MODEL_LOCAL", type: "string", default: "llama3.1:8b", doc: "Model name for the local backend (Ollama or LM Studio)" },
  { path: "ai.endpoints.cloud", env: "ORION_PUBLIC_ENDPOINT_CLOUD", type: "string", default: "/api/ai", doc: "Orion server route that holds the key and forwards to the model API" },
  { path: "ai.endpoints.local", env: "ORION_PUBLIC_ENDPOINT_LOCAL", type: "string", default: "/api/local", doc: "Orion server route that passes the conversation to the model on this machine (ORION_LOCAL_URL)" },
  { path: "ai.endpoints.models", env: "ORION_PUBLIC_ENDPOINT_MODELS", type: "string", default: "/api/models", doc: "Orion server route that lists the models installed on this machine, with their model-test scores" },
  { path: "ai.hasLocal", env: "ORION_PUBLIC_HAS_LOCAL", type: "bool", default: false, doc: "Set automatically when ORION_LOCAL_URL is set: a model runs on this machine" },
  { path: "ai.endpoints.search", env: "ORION_PUBLIC_ENDPOINT_SEARCH", type: "string", default: "/api/search", doc: "Orion server route for the Hybrid brain's own web search (ORION_SEARCH)" },
  { path: "ai.maxTokens", env: "ORION_PUBLIC_AI_MAX_TOKENS", type: "int", min: 256, default: 16000, doc: "Longest reply in tokens, thinking included" },
  { path: "ai.requestTimeoutMs", env: "ORION_PUBLIC_AI_TIMEOUT_MS", type: "int", min: 1000, default: 120000, doc: "Give up on a model request after this long" },
  { path: "ai.webSearch", env: "ORION_AI_WEB_SEARCH", type: "bool", default: true, server: true, doc: "Let Claude search the web for live answers (news, sport, opening times). Costs about 1p a search on top of the usual; also needs Settings → Privacy → Web search on" },
  { path: "ai.webSearchMaxUses", env: "ORION_AI_WEB_SEARCH_MAX_USES", type: "int", min: 1, max: 10, default: 3, server: true, doc: "Most web searches in one answer" },
  { path: "ai.retryAfterMs", env: "ORION_PUBLIC_AI_RETRY_AFTER_MS", type: "int", min: 0, default: 1500, doc: "When Claude is busy or an answer fails before any words, wait this long and quietly try once more" },
  { path: "ai.maxToolRounds", env: "ORION_PUBLIC_AI_MAX_TOOL_ROUNDS", type: "int", min: 1, max: 20, default: 5, doc: "Most times one answer may use tools before it must finish" },
  { path: "ai.previewPace", env: "ORION_PUBLIC_AI_PREVIEW_PACE", type: "int", min: 0, max: 400, default: 100, doc: "Preview brain speed, in percent of a realistic pace (0 = instant)" },

  // ---- state time limits: any state that overruns falls back to idle ----
  { path: "timeouts.listeningMs", env: "ORION_PUBLIC_TIMEOUT_LISTENING_MS", type: "int", min: 1000, default: 10000, doc: "Listening with no speech" },
  { path: "timeouts.thinkingMs", env: "ORION_PUBLIC_TIMEOUT_THINKING_MS", type: "int", min: 1000, default: 30000, doc: "Thinking with no reply" },
  { path: "timeouts.workingMs", env: "ORION_PUBLIC_TIMEOUT_WORKING_MS", type: "int", min: 1000, default: 120000, doc: "Working on a task" },
  { path: "timeouts.workingHarderMs", env: "ORION_PUBLIC_TIMEOUT_WORKING_HARDER_MS", type: "int", min: 1000, default: 180000, doc: "Working harder on a long task" },
  { path: "timeouts.speakingMs", env: "ORION_PUBLIC_TIMEOUT_SPEAKING_MS", type: "int", min: 1000, default: 120000, doc: "Speaking one reply" },
  { path: "timeouts.confirmMs", env: "ORION_PUBLIC_TIMEOUT_CONFIRM_MS", type: "int", min: 1000, default: 120000, doc: "Waiting for your OK before treating it as Not now" },
  { path: "timeouts.afterSpeakingMs", env: "ORION_PUBLIC_TIMEOUT_AFTER_SPEAKING_MS", type: "int", min: 0, default: 600, doc: "Stay in Speaking this long after a reply ends" },
  { path: "timeouts.launchSoundGraceMs", env: "ORION_PUBLIC_TIMEOUT_LAUNCH_SOUND_GRACE_MS", type: "int", min: 0, default: 8000, doc: "If the browser holds back the launch sound, still play it on a first click this soon after launch" },
  { path: "timeouts.startFadeMs", env: "ORION_PUBLIC_TIMEOUT_START_FADE_MS", type: "int", min: 0, default: 600, doc: "How long the start screen takes to fade after the first click" },
  { path: "timeouts.holdToTalkMs", env: "ORION_PUBLIC_TIMEOUT_HOLD_TO_TALK_MS", type: "int", min: 100, default: 350, doc: "Holding the mic (or the space bar) at least this long means hold to talk: letting go sends" },
  { path: "ui.nightFromHour", env: "ORION_PUBLIC_UI_NIGHT_FROM_HOUR", type: "int", min: 0, max: 23, default: 19, doc: "Weather symbols show the moon from this hour" },
  { path: "ui.nightToHour", env: "ORION_PUBLIC_UI_NIGHT_TO_HOUR", type: "int", min: 0, max: 23, default: 6, doc: "…until this hour" },
  { path: "ui.pointerSettleMs", env: "ORION_PUBLIC_UI_POINTER_SETTLE_MS", type: "int", min: 0, default: 10000, doc: "The inner ring and backdrop lean away from the pointer; once it has been still this long they glide back to the centre (a hub's mouse is rarely moved)" },
  { path: "ui.pageErrors", env: "ORION_PUBLIC_UI_PAGE_ERRORS", type: "string", default: "/api/page-error", doc: "Orion server route that writes a page's errors to its log (one short line each, never what was said); src/boot/page-errors.js uses this default" },
  { path: "ui.locale", env: "ORION_PUBLIC_UI_LOCALE", type: "string", default: "en-GB", doc: "How dates are written (en-GB: day then month). The hub's browser may say en-US, so Orion doesn't ask it" },
  { path: "ui.clockAfterRestMs", env: "ORION_PUBLIC_UI_CLOCK_AFTER_REST_MS", type: "int", min: 0, default: 1000, doc: "The clock in Orion comes back only after Orion has rested this long, so a quick pass through idle does not flash it" },
  { path: "ui.cardsFadeAfterMs", env: "ORION_PUBLIC_UI_CARDS_FADE_AFTER_MS", type: "int", min: 0, max: 60000, default: 4000, doc: "After Orion reads an email or message, how long it rests before the cards fade away" },
  { path: "ui.backdropMaxScale", env: "ORION_PUBLIC_UI_BACKDROP_MAX_SCALE", type: "number", min: 0.5, max: 3, default: 1.25, doc: "Performance: the backdrop is drawn at most this many pixels per screen point (1.25 looks the same as a Retina 2 and costs about half)" },
  { path: "ui.slowFrameMs", env: "ORION_PUBLIC_UI_SLOW_FRAME_MS", type: "int", min: 10, default: 26, doc: "Performance: a frame slower than this on average counts as slow (26 ms is about 38 frames a second)" },
  { path: "ui.slowForSeconds", env: "ORION_PUBLIC_UI_SLOW_FOR_SECONDS", type: "int", min: 1, default: 6, doc: "Performance: on Automatic, draw less once frames have been slow for this many seconds running" },
  { path: "ui.swipePx", env: "ORION_PUBLIC_UI_SWIPE_PX", type: "int", min: 20, default: 60, doc: "How far a swipe must travel on a phone to open or close the conversation" },
  { path: "ui.approvalGoneMs", env: "ORION_PUBLIC_UI_APPROVAL_GONE_MS", type: "int", min: 300, max: 20000, default: 1500, doc: "How long Approved or Declined shows before the card goes" },
  { path: "timeouts.wordmarkHoldMs", env: "ORION_PUBLIC_TIMEOUT_WORDMARK_HOLD_MS", type: "int", min: 0, default: 1400, doc: "How long the wordmark stays inside the O after its last letter at launch, before it fades" },
  { path: "timeouts.orbEaseMs", env: "ORION_PUBLIC_TIMEOUT_ORB_EASE_MS", type: "int", min: 1, default: 750, doc: "When the space for the O changes, it grows or shrinks to its new size over about this long" },
  { path: "timeouts.noticeMs", env: "ORION_PUBLIC_TIMEOUT_NOTICE_MS", type: "int", min: 1000, default: 6000, doc: "How long a short notice under the message box stays (for example, voice typing heard nothing)" },
  { path: "timeouts.errorRecoveryMs", env: "ORION_PUBLIC_TIMEOUT_ERROR_RECOVERY_MS", type: "int", min: 0, default: 4000, doc: "Show an error this long, then return to idle" },

  // ---- Orion's voice: the device's voices, or your own voice made with ElevenLabs (through the Orion server) ----
  { path: "voice.backend", env: "ORION_PUBLIC_VOICE_BACKEND", type: "enum", values: ["device", "cloud"], default: "device",
    doc: "Whose voice speaks. device = the computer's voices; cloud = your voice from ElevenLabs (set automatically when ELEVENLABS_API_KEY and ORION_ELEVENLABS_VOICE_ID are set)" },
  { path: "listen.private", env: "ORION_PUBLIC_LISTEN_PRIVATE", type: "bool", default: false, doc: "Set automatically when ORION_LISTEN_LOCAL_URL is set: what you say is turned into text on this computer (Whisper), so the mic works on Local and nothing goes to Apple or Google" },
  { path: "listen.endpoint", env: "ORION_PUBLIC_LISTEN_ENDPOINT", type: "string", default: "/api/listen", doc: "Orion server route that passes a recording to Whisper on this machine" },
  { path: "listen.maxMs", env: "ORION_PUBLIC_LISTEN_MAX_MS", type: "int", min: 3000, max: 120000, default: 30000, doc: "Private listening: longest you can talk in one go before what you said is sent" },
  { path: "listen.noSpeechMs", env: "ORION_PUBLIC_LISTEN_NO_SPEECH_MS", type: "int", min: 2000, max: 60000, default: 8000, doc: "Private listening: the mic closes if you haven't started talking after this long" },
  { path: "voice.private", env: "ORION_PUBLIC_VOICE_PRIVATE", type: "bool", default: false, doc: "Set automatically when your voice is made on this computer (ORION_VOICE_LOCAL_URL), so it may speak on Local" },
  { path: "voice.endpoint", env: "ORION_PUBLIC_VOICE_ENDPOINT", type: "string", default: "/api/voice", doc: "Orion server route that holds the ElevenLabs key" },
  { path: "voice.chunkChars", env: "ORION_PUBLIC_VOICE_CHUNK_CHARS", type: "int", min: 80, max: 2500, default: 400, doc: "Longest piece of an answer sent to the voice service at once (the first piece is one sentence, so speech starts sooner)" },
  { path: "voice.timeoutMs", env: "ORION_PUBLIC_VOICE_TIMEOUT_MS", type: "int", min: 1000, default: 15000, doc: "Give up on one piece of speech after this long, and use the device voice instead" },

  // ---- interrupt by talking: while Orion speaks, notice you starting to talk ----
  { path: "voice.endPauseMs", env: "ORION_PUBLIC_VOICE_END_PAUSE_MS", type: "int", min: 600, max: 8000, default: 2000, doc: "Voice typing: how long you can pause before what you said is sent (tapping the mic sends it at once)" },
  { path: "voice.earlyStartMs", env: "ORION_PUBLIC_VOICE_EARLY_START_MS", type: "int", min: 0, max: 8000, default: 700, doc: "Voice typing: after this much quiet, the question goes to the brain in the background while the mic waits out the end pause; dropped if you carry on talking (0 turns it off)" },
  { path: "voice.cueAfterMs", env: "ORION_PUBLIC_VOICE_CUE_AFTER_MS", type: "int", min: 0, max: 10000, default: 900, doc: "In a spoken conversation, a short \"One moment.\" when a web search or the inbox has kept you waiting this long with nothing said (0 turns it off)" },
  { path: "voice.keepListeningDelayMs", env: "ORION_PUBLIC_KEEP_LISTENING_DELAY_MS", type: "int", min: 0, default: 350, doc: "Keep listening: pause after Orion finishes speaking before the mic opens again" },
  { path: "voice.bargeInCalibrateMs", env: "ORION_PUBLIC_BARGE_IN_CALIBRATE_MS", type: "int", min: 100, default: 1200, doc: "First this long of each reply, once its voice is playing: learn how loud Orion itself sounds at the microphone" },
  { path: "voice.bargeInMarginDb", env: "ORION_PUBLIC_BARGE_IN_MARGIN_DB", type: "int", min: 1, max: 40, default: 10, doc: "How much louder than Orion's own voice your voice must be, in dB" },
  { path: "voice.bargeInMinDb", env: "ORION_PUBLIC_BARGE_IN_MIN_DB", type: "int", min: -90, max: 0, default: -50, doc: "Quietest sound that can count as you talking, in dB" },
  { path: "voice.bargeInHoldMs", env: "ORION_PUBLIC_BARGE_IN_HOLD_MS", type: "int", min: 50, default: 450, doc: "You must be talking this long before Orion stops" },

  // ---- photos and files added to a message ----
  { path: "files.maxCount", env: "ORION_PUBLIC_FILES_MAX_COUNT", type: "int", min: 1, max: 20, default: 5, doc: "Most photos and files with one message" },
  { path: "files.maxImageBytes", env: "ORION_PUBLIC_FILES_MAX_IMAGE_BYTES", type: "int", min: 100000, default: 30000000, doc: "Largest photo you can add, in bytes (it is made smaller before sending)" },
  { path: "files.maxPdfBytes", env: "ORION_PUBLIC_FILES_MAX_PDF_BYTES", type: "int", min: 100000, default: 10000000, doc: "Largest PDF you can add, in bytes" },
  { path: "files.maxTextBytes", env: "ORION_PUBLIC_FILES_MAX_TEXT_BYTES", type: "int", min: 1000, default: 300000, doc: "Largest text file you can add, in bytes" },
  { path: "files.maxImageEdgePx", env: "ORION_PUBLIC_FILES_MAX_IMAGE_EDGE_PX", type: "int", min: 200, default: 1568, doc: "Photos are sent no larger than this on the long side" },
  { path: "files.thumbPx", env: "ORION_PUBLIC_FILES_THUMB_PX", type: "int", min: 24, default: 96, doc: "Size of the small picture kept in the conversation for a photo" },

  // ---- music: Deezer's public search, through the Orion server (20 Dec) ----
  { path: "music.endpoint", env: "ORION_PUBLIC_MUSIC_ENDPOINT", type: "string", default: "/api/music", doc: "Orion server route that finds songs on Deezer for \"Orion, play …\"" },
  { path: "music.widgetUrl", env: "ORION_PUBLIC_MUSIC_WIDGET_URL", type: "string", default: "https://widget.deezer.com/widget/dark/track/", doc: "Leave as it is: Deezer's own small player (30-second previews only: Deezer allows no more in it)" },
  { path: "music.full", env: "ORION_PUBLIC_MUSIC_FULL", type: "bool", default: true, doc: "Whole songs: open each song in Deezer's own web player in Orion's window (sign in to Deezer there once). false = 30-second previews in Orion's small player" },
  { path: "music.fullUrl", env: "ORION_PUBLIC_MUSIC_FULL_URL", type: "string", default: "https://www.deezer.com/track/", doc: "Leave as it is: Deezer's web player page for one song" },
  { path: "music.deezerUrl", env: "ORION_MUSIC_DEEZER_URL", type: "string", default: "https://api.deezer.com", server: true, doc: "Leave as it is. Tests point this at a stand-in" },
  // ---- weather: the forecast from Open-Meteo (free, no key), through the Orion server ----
  { path: "weather.endpoint", env: "ORION_PUBLIC_WEATHER_ENDPOINT", type: "string", default: "/api/weather", doc: "Orion server route for the forecast and the town search" },
  { path: "weather.refreshMin", env: "ORION_PUBLIC_WEATHER_REFRESH_MIN", type: "int", min: 5, default: 30, doc: "Fetch the forecast again after this many minutes" },

  // ---- Outlook (Hotmail, Outlook.com): email through Microsoft Graph, via the Orion server ----
  { path: "outlook.endpoint", env: "ORION_PUBLIC_OUTLOOK_ENDPOINT", type: "string", default: "/api/outlook", doc: "Orion server route for your Outlook email" },
  { path: "outlook.listSize", env: "ORION_PUBLIC_OUTLOOK_LIST_SIZE", type: "int", min: 1, max: 25, default: 6, doc: "How many of the newest emails Orion looks at when you ask" },

  // ---- tools ----
  { path: "tools.timeoutMs", env: "ORION_PUBLIC_TOOL_TIMEOUT_MS", type: "int", min: 500, default: 20000, doc: "Give up on one tool call after this long" },

  // ---- storage (per device) ----
  { path: "storage.settingsKey", env: "ORION_PUBLIC_STORAGE_SETTINGS_KEY", type: "string", default: "orion.v3", doc: "Where your preferences are saved" },
  { path: "storage.historyKey", env: "ORION_PUBLIC_STORAGE_HISTORY_KEY", type: "string", default: "orion.msgs3", doc: "Where conversation history is saved" },

  // ---- server-side only ----
  { path: "server.host", env: "ORION_HOST", type: "string", default: "127.0.0.1", server: true, doc: "Dev server address. 127.0.0.1 keeps it on this machine" },
  { path: "server.port", env: "ORION_PORT", type: "int", min: 1, max: 65535, default: 5173, server: true, doc: "Dev server port" },
  { path: "server.maxBodyBytes", env: "ORION_MAX_BODY_BYTES", type: "int", min: 1024, default: 60000000, server: true, doc: "Largest conversation the server accepts from the page, in bytes (photos and files included)" },
  { path: "listen.localUrl", env: "ORION_LISTEN_LOCAL_URL", type: "string", default: "", server: true, doc: "Private listening: Whisper on this machine (whisper.cpp's whisper-server, e.g. http://127.0.0.1:8178). Set, the mic works on Local too" },
  { path: "listen.localEngine", env: "ORION_LISTEN_LOCAL_ENGINE", type: "string", default: "whispercpp", server: true, doc: "whispercpp (its /inference route) or openai (an OpenAI-style /audio/transcriptions; ORION_LISTEN_LOCAL_URL then ends in /v1)" },
  { path: "listen.localModel", env: "ORION_LISTEN_LOCAL_MODEL", type: "string", default: "", server: true, doc: "openai engine only: the model name to ask for" },
  { path: "listen.language", env: "ORION_LISTEN_LANGUAGE", type: "string", default: "en", server: true, doc: "The language you speak, for Whisper (empty: it works it out each time, a little slower)" },
  { path: "listen.noSpeech", env: "ORION_LISTEN_NO_SPEECH", type: "number", min: 0, max: 1, default: 0.6, server: true, doc: "Drop what Whisper hears when it is this likely not to be speech (lower hears less)" },
  { path: "listen.minLogprob", env: "ORION_LISTEN_MIN_LOGPROB", type: "number", min: -5, max: 0, default: -1, server: true, doc: "Drop what Whisper hears when it is this unsure of the words (nearer 0 hears less)" },
  { path: "listen.timeoutMs", env: "ORION_LISTEN_TIMEOUT_MS", type: "int", min: 1000, default: 15000, server: true, doc: "Give up on turning one recording into words after this long" },
  { path: "listen.maxBytes", env: "ORION_LISTEN_MAX_BYTES", type: "int", min: 100000, default: 4000000, server: true, doc: "Largest recording the listening route accepts (16 kHz WAV is 32 KB a second)" },
  { path: "listen.server", env: "ORION_LISTEN_SERVER", type: "string", default: "", server: true, doc: "Windows: full path of whisper-server.exe; with ORION_LISTEN_MODEL the Orion shortcut starts it" },
  { path: "listen.model", env: "ORION_LISTEN_MODEL", type: "string", default: "", server: true, doc: "Windows: full path of the Whisper model file (e.g. ggml-base.en.bin) for whisper-server.exe" },
  { path: "voice.localUrl", env: "ORION_VOICE_LOCAL_URL", type: "string", default: "", server: true, doc: "Your voice made on this machine: Pocket TTS (http://127.0.0.1:8000) or Voicebox's OpenAI-style speech (http://127.0.0.1:17493/v1). Set, it is used instead of ElevenLabs and works on Local too" },
  { path: "voice.localEngine", env: "ORION_VOICE_LOCAL_ENGINE", type: "string", default: "pocket", server: true, doc: "Which program makes your voice: pocket (Pocket TTS, started with --default-voice set to your recording) or voicebox" },
  { path: "voice.localSample", env: "ORION_VOICE_LOCAL_SAMPLE", type: "string", default: "", server: true, doc: "Pocket TTS: your recording (a full path, e.g. C:\\Users\\you\\Voice\\you.wav). Set, the Windows Orion shortcut starts Pocket TTS with it" },
  { path: "voice.localVoice", env: "ORION_VOICE_LOCAL_VOICE", type: "string", default: "", server: true, doc: "Voicebox: the name of your voice profile. Pocket TTS: leave empty to use the server's --default-voice" },
  { path: "voice.localModel", env: "ORION_VOICE_LOCAL_MODEL", type: "string", default: "", server: true, doc: "Voicebox engine to use (empty: Voicebox's default)" },
  { path: "voice.elevenlabsVoiceId", env: "ORION_ELEVENLABS_VOICE_ID", type: "string", default: "", server: true, doc: "The Voice ID of your voice in ElevenLabs (My Voices → your voice → copy the ID)" },
  { path: "voice.elevenlabsModel", env: "ORION_ELEVENLABS_MODEL", type: "string", default: "eleven_multilingual_v2", server: true, doc: "ElevenLabs model. eleven_multilingual_v2 sounds best; eleven_flash_v2_5 starts faster" },
  { path: "voice.stability", env: "ORION_ELEVENLABS_STABILITY", type: "int", min: 0, max: 100, default: 50, server: true, doc: "Your voice: lower is more expressive, higher is steadier (percent)" },
  { path: "voice.similarity", env: "ORION_ELEVENLABS_SIMILARITY", type: "int", min: 0, max: 100, default: 80, server: true, doc: "Your voice: how closely to match the recording (percent)" },
  { path: "voice.elevenlabsBaseUrl", env: "ORION_ELEVENLABS_BASE_URL", type: "string", default: "https://api.elevenlabs.io", server: true, doc: "Leave as it is. Tests point this at a stand-in" },
  { path: "weather.forecastUrl", env: "ORION_WEATHER_FORECAST_URL", type: "string", default: "https://api.open-meteo.com/v1/forecast", server: true, doc: "Leave as it is. Tests point this at a stand-in" },
  { path: "weather.geocodeUrl", env: "ORION_WEATHER_GEOCODE_URL", type: "string", default: "https://geocoding-api.open-meteo.com/v1/search", server: true, doc: "Leave as it is. Tests point this at a stand-in" },
  { path: "weather.cacheMin", env: "ORION_WEATHER_CACHE_MIN", type: "int", min: 0, default: 10, server: true, doc: "Reuse a forecast for this many minutes before asking Open-Meteo again" },
  { path: "outlook.clientId", env: "ORION_MS_CLIENT_ID", type: "string", default: "", server: true, doc: "The Application (client) ID of the app you registered for Orion at entra.microsoft.com. Not a secret; with it, Control Centre → Privacy offers Connect Outlook" },
  { path: "outlook.authority", env: "ORION_MS_AUTHORITY", type: "string", default: "https://login.microsoftonline.com/consumers", server: true, doc: "Leave as it is for Hotmail and Outlook.com. Tests point this at a stand-in" },
  { path: "outlook.graphUrl", env: "ORION_MS_GRAPH_URL", type: "string", default: "https://graph.microsoft.com/v1.0", server: true, doc: "Leave as it is. Tests point this at a stand-in" },
  { path: "outlook.tokenFile", env: "ORION_OUTLOOK_TOKEN_FILE", type: "string", default: ".orion-outlook.json", server: true, doc: "Where the Outlook sign-in is kept, beside .env (git-ignored, never served)" },
  { path: "local.url", env: "ORION_LOCAL_URL", type: "string", default: "", server: true, doc: "The model on this machine, OpenAI-style. Ollama: http://127.0.0.1:11434/v1  LM Studio: http://127.0.0.1:1234/v1  Empty: no local model" },
  { path: "local.keepWarmMin", env: "ORION_LOCAL_KEEP_WARM_MIN", type: "int", min: 0, default: 20, server: true, doc: "Wake the local model when Orion starts and every this many minutes, so it is loaded before you ask (0: never)" },
  { path: "local.contextLength", env: "ORION_LOCAL_CONTEXT", type: "int", min: 2048, default: 16384, server: true, doc: "How much conversation the local model holds when Orion loads it in LM Studio (lms load --context-length). 16384 is plenty for Orion and keeps the graphics memory small; LM Studio's own default can be 128000" },
  { path: "local.maxTokens", env: "ORION_LOCAL_MAX_TOKENS", type: "int", min: 64, default: 1024, server: true, doc: "Longest answer the local model may give, in tokens" },
  { path: "search.kind", env: "ORION_SEARCH", type: "enum", values: ["none", "searxng", "brave"], default: "none", server: true, doc: "The Hybrid brain's own web search, tried before Claude. none = go straight to Claude; searxng = your own SearXNG (ORION_SEARCH_URL); brave = Brave Search API (BRAVE_SEARCH_API_KEY)" },
  { path: "search.url", env: "ORION_SEARCH_URL", type: "string", default: "http://127.0.0.1:8888", server: true, doc: "SearXNG address (with JSON output turned on in its settings). Tests point this at a stand-in" },
  { path: "search.braveUrl", env: "ORION_BRAVE_URL", type: "string", default: "https://api.search.brave.com/res/v1/web/search", server: true, doc: "Leave as it is. Tests point this at a stand-in" },
  { path: "search.newsFeed", env: "ORION_NEWS_FEED", type: "string", default: "https://feeds.bbci.co.uk/news/rss.xml", server: true, doc: "Leave as it is: BBC News' own list of top stories, read when you ask for the news headlines (Local and Hybrid). Tests point this at a stand-in" },
  { path: "search.sportFeed", env: "ORION_SPORT_FEED", type: "string", default: "https://feeds.bbci.co.uk/sport/rss.xml", server: true, doc: "Leave as it is: BBC Sport's own list of top stories, read when you ask for the sport headlines. Tests point this at a stand-in" },
  { path: "search.wsl", env: "ORION_SEARCH_WSL", type: "string", default: "", server: true, doc: "Windows only: the WSL Ubuntu that SearXNG lives in (windows\\searxng-setup.sh), e.g. Ubuntu; the Orion shortcut starts it" },
  { path: "search.results", env: "ORION_SEARCH_RESULTS", type: "int", min: 1, max: 10, default: 5, server: true, doc: "How many search results the local model reads" },
  { path: "secrets.braveApiKey", env: "BRAVE_SEARCH_API_KEY", type: "string", default: "", secret: true, doc: "Brave Search API key, only if ORION_SEARCH=brave" },
  { path: "ai.anthropicBaseUrl", env: "ORION_ANTHROPIC_BASE_URL", type: "string", default: "", server: true, doc: "Leave empty. Tests point this at a stand-in for the Claude API" },
  { path: "secrets.elevenlabsApiKey", env: "ELEVENLABS_API_KEY", type: "string", default: "", secret: true, doc: "Your ElevenLabs API key. With ORION_ELEVENLABS_VOICE_ID it makes Orion speak in your voice" },
  { path: "secrets.anthropicApiKey", env: "ANTHROPIC_API_KEY", type: "string", default: "", secret: true, doc: "Your Claude Console API key. Setting it switches Orion to Claude. Leave empty to stay on the free preview" },
];

const isPublic = (e) => !e.server && !e.secret;

function setPath(obj, path, value) {
  const keys = path.split(".");
  let o = obj;
  for (const k of keys.slice(0, -1)) o = o[k] ??= {};
  o[keys.at(-1)] = value;
}

export function getPath(obj, path) {
  return path.split(".").reduce((o, k) => (o == null ? undefined : o[k]), obj);
}

/* Turn a raw value (string from .env or JSON value) into the entry's type.
 * Returns undefined when the value is missing or invalid, so the default applies. */
export function coerce(entry, raw) {
  if (raw === undefined || raw === null || raw === "") return undefined;
  switch (entry.type) {
    case "string": return String(raw);
    case "int": {
      const n = typeof raw === "number" ? raw : Number(String(raw).trim());
      if (!Number.isInteger(n)) return undefined;
      if (entry.min !== undefined && n < entry.min) return undefined;
      if (entry.max !== undefined && n > entry.max) return undefined;
      return n;
    }
    case "number": {
      const n = typeof raw === "number" ? raw : Number(String(raw).trim());
      if (!Number.isFinite(n)) return undefined;
      if (entry.min !== undefined && n < entry.min) return undefined;
      if (entry.max !== undefined && n > entry.max) return undefined;
      return n;
    }
    case "bool": {
      const s = String(raw).trim().toLowerCase();
      return s === "true" || s === "1" ? true : s === "false" || s === "0" ? false : undefined;
    }
    case "enum": return entry.values.includes(String(raw)) ? String(raw) : undefined;
    default: return undefined;
  }
}

function deepFreeze(o) {
  for (const v of Object.values(o)) if (v && typeof v === "object") deepFreeze(v);
  return Object.freeze(o);
}

/* Build a config object.
 *   overrides: flat { "ai.backend": "cloud", ... } keyed by path
 *   scope: "public" (browser) or "server" (includes server-only and secret entries)
 * Invalid overrides are ignored and reported through onInvalid. */
export function buildConfig(overrides = {}, { scope = "public", onInvalid = () => {} } = {}) {
  const out = {};
  for (const e of SCHEMA) {
    if (scope === "public" && !isPublic(e)) continue;
    let v = e.default;
    if (Object.hasOwn(overrides, e.path)) {
      const c = coerce(e, overrides[e.path]);
      if (c === undefined) onInvalid(e.path, e.secret ? "(hidden)" : overrides[e.path]);
      else v = c;
    }
    setPath(out, e.path, v);
  }
  return deepFreeze(out);
}

/* Read overrides from environment variables (server side). */
export function overridesFromEnv(env, { scope = "public" } = {}) {
  const o = {};
  for (const e of SCHEMA) {
    if (scope === "public" && !isPublic(e)) continue;
    if (env[e.env] !== undefined && env[e.env] !== "") o[e.path] = env[e.env];
  }
  return o;
}

/* Browser: defaults, plus overrides from the dev server's /runtime-config.json when present.
 * Pass url: null where there is no server (the hosted Orion page): it then runs on the defaults. */
export async function loadConfig({ url = "./runtime-config.json", fetchImpl = globalThis.fetch, waitMs = 1500 } = {}) {
  let overrides = {};
  if (fetchImpl && url) {
    try {
      const ctl = typeof AbortController !== "undefined" ? new AbortController() : null;
      const t = ctl && setTimeout(() => ctl.abort(), waitMs);
      const r = await fetchImpl(url, { cache: "no-store", signal: ctl?.signal });
      if (t) clearTimeout(t);
      if (r.ok) overrides = await r.json();
    } catch { /* no server: defaults apply */ }
  }
  return buildConfig(overrides, { scope: "public", onInvalid: (p, v) => console.warn(`Orion config: ignored invalid ${p} = ${v}`) });
}

/* Defaults only, synchronously. */
export const DEFAULTS = buildConfig();
