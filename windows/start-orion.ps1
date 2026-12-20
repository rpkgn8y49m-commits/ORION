# Start Orion: the Orion server (hidden, if it is not already running), then Orion full screen.
# Used by the Orion shortcuts and at sign-in. Logs go to %LOCALAPPDATA%\Orion (never what you say).
$root = Split-Path -Parent $PSScriptRoot
$data = Join-Path $env:LOCALAPPDATA "Orion"
New-Item -ItemType Directory -Force $data | Out-Null

# the address from .env, if it was changed there
$port = 5173
$envFile = Join-Path $root ".env"
if (Test-Path $envFile) {
  $m = Select-String -Path $envFile -Pattern '^\s*ORION_PORT\s*=\s*(\d+)' | Select-Object -First 1
  if ($m) { $port = [int]$m.Matches[0].Groups[1].Value }
}
$url = "http://127.0.0.1:$port/"

function Up {
  try { $r = Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 2; return ($r.StatusCode -eq 200) } catch { return $false }
}

# The brain (LM Studio) first, if .env points at it on this machine and it isn't answering: its "lms" command starts
# LM Studio's server in the background (its window stays closed). Models load when Orion first asks (just in time).
$brainUrl = ""
if (Test-Path $envFile) {
  $b = Select-String -Path $envFile -Pattern '^\s*ORION_LOCAL_URL\s*=\s*(http://(127\.0\.0\.1|localhost):(\d+)\S*)' | Select-Object -Last 1
  if ($b) { $brainUrl = $b.Matches[0].Groups[1].Value.Trim(); $brainPort = [int]$b.Matches[0].Groups[3].Value }
}
$lms = Join-Path $env:USERPROFILE ".lmstudio\bin\lms.exe"
if ($brainUrl -and (Test-Path $lms)) {
  function BrainUp { try { $r = Invoke-WebRequest -Uri ($brainUrl.TrimEnd('/') + "/models") -UseBasicParsing -TimeoutSec 2; return ($r.StatusCode -eq 200) } catch { return $false } }
  if (-not (BrainUp)) {
    Start-Process -FilePath $lms -ArgumentList "server start --port $brainPort" -WindowStyle Hidden
    for ($i = 0; $i -lt 60 -and -not (BrainUp); $i++) { Start-Sleep -Milliseconds 500 }
  }
  # 19 Dec: the server can be up with no model loaded (just-in-time loading off): load Orion's model, hidden, with no
  # time limit, so the first question finds it ready. The Orion server also does this if it is ever unloaded later.
  $m = Select-String -Path $envFile -Pattern '^\s*ORION_PUBLIC_MODEL_LOCAL\s*=\s*(\S+)' | Select-Object -Last 1
  if ($m -and (BrainUp)) {
    $model = $m.Matches[0].Groups[1].Value.Trim().Trim('"')
    $loaded = (cmd /c "`"$lms`" ps 2>&1" | Out-String)
    $ctx = "16384"
    $c = Select-String -Path $envFile -Pattern '^\s*ORION_LOCAL_CONTEXT\s*=\s*(\d+)' | Select-Object -Last 1
    if ($c) { $ctx = $c.Matches[0].Groups[1].Value }
    if ($loaded -match "No models") { Start-Process -FilePath $lms -ArgumentList "load $model --context-length $ctx -y" -WindowStyle Hidden }
  }
}

if (-not (Up)) {
  $node = (Get-Command node -ErrorAction SilentlyContinue).Source
  if (-not $node) { $node = Join-Path $env:ProgramFiles "nodejs\node.exe" }
  $log = Join-Path $data "orion.log"
  Start-Process -FilePath "cmd.exe" -ArgumentList "/c `"`"$node`" scripts\serve.mjs > `"$log`" 2>&1`"" -WorkingDirectory $root -WindowStyle Hidden
  for ($i = 0; $i -lt 40 -and -not (Up); $i++) { Start-Sleep -Milliseconds 500 }
}

# Your voice made on this computer (Pocket TTS): start it hidden too, if .env says where it is and it is not running.
# .env: ORION_VOICE_LOCAL_URL=http://127.0.0.1:8000 and ORION_VOICE_LOCAL_SAMPLE=C:\Users\you\Voice\you.wav
function EnvValue($name) {
  if (-not (Test-Path $envFile)) { return "" }
  $m = Select-String -Path $envFile -Pattern ('^\s*' + $name + '\s*=\s*(.*)$') | Select-Object -Last 1
  if (-not $m) { return "" }
  return $m.Matches[0].Groups[1].Value.Trim().Trim('"').Trim("'")
}
$voiceUrl = EnvValue "ORION_VOICE_LOCAL_URL"
$voiceEngine = EnvValue "ORION_VOICE_LOCAL_ENGINE"
$sample = [Environment]::ExpandEnvironmentVariables((EnvValue "ORION_VOICE_LOCAL_SAMPLE"))
if ($voiceUrl -and $sample -and $voiceEngine -ne "voicebox" -and (Test-Path $sample)) {
  $voiceUp = $false
  try { $r = Invoke-WebRequest -Uri ($voiceUrl.TrimEnd('/') + "/health") -UseBasicParsing -TimeoutSec 2; $voiceUp = ($r.StatusCode -eq 200) } catch { }
  $uvx = (Get-Command uvx -ErrorAction SilentlyContinue).Source
  if (-not $uvx) { $uvx = Join-Path $env:USERPROFILE ".local\bin\uvx.exe" }
  if (-not $voiceUp -and (Test-Path $uvx)) {
    $voicePort = 8000
    try { $voicePort = ([Uri]$voiceUrl).Port } catch { }
    $voiceLog = Join-Path $data "voice.log"
    $voiceArgs = "--with tokenizers==0.22.1 pocket-tts serve --port $voicePort --default-voice `"$sample`""
    Start-Process -FilePath "cmd.exe" -ArgumentList "/c `"`"$uvx`" $voiceArgs > `"$voiceLog`" 2>&1`"" -WorkingDirectory $data -WindowStyle Hidden
  }
}

# Private listening (Whisper on this machine): start whisper-server hidden too, if .env says where it and its model are.
# .env: ORION_LISTEN_LOCAL_URL=http://127.0.0.1:8178, ORION_LISTEN_SERVER=C:\...\whisper-server.exe, ORION_LISTEN_MODEL=C:\...\ggml-base.en.bin
$listenUrl = EnvValue "ORION_LISTEN_LOCAL_URL"
$whisper = [Environment]::ExpandEnvironmentVariables((EnvValue "ORION_LISTEN_SERVER"))
$whisperModel = [Environment]::ExpandEnvironmentVariables((EnvValue "ORION_LISTEN_MODEL"))
if ($listenUrl -and $whisper -and $whisperModel -and (Test-Path $whisper) -and (Test-Path $whisperModel)) {
  $listenUp = $false
  try { $r = Invoke-WebRequest -Uri $listenUrl -UseBasicParsing -TimeoutSec 2; $listenUp = ($r.StatusCode -lt 500) } catch { }
  if (-not $listenUp) {
    $listenPort = 8178
    try { $listenPort = ([Uri]$listenUrl).Port } catch { }
    $threads = [Math]::Max(2, [Environment]::ProcessorCount - 2)
    $listenLog = Join-Path $data "listen.log"
    Start-Process -FilePath "cmd.exe" -ArgumentList "/c `"`"$whisper`" -m `"$whisperModel`" --host 127.0.0.1 --port $listenPort -t $threads > `"$listenLog`" 2>&1`"" -WorkingDirectory (Split-Path -Parent $whisper) -WindowStyle Hidden
  }
}

# Web search for Local and Hybrid (SearXNG inside Ubuntu on WSL, set up by windows\searxng-setup.sh): start it hidden
# if .env says ORION_SEARCH=searxng and ORION_SEARCH_WSL names the Ubuntu, and it isn't answering. Log: search.log
$searchWsl = EnvValue "ORION_SEARCH_WSL"
if ((EnvValue "ORION_SEARCH") -eq "searxng" -and $searchWsl) {
  $searchUrl = EnvValue "ORION_SEARCH_URL"
  if (-not $searchUrl) { $searchUrl = "http://127.0.0.1:8888" }
  $searchUp = $false
  try { $r = Invoke-WebRequest -Uri $searchUrl -UseBasicParsing -TimeoutSec 2; $searchUp = ($r.StatusCode -lt 500) } catch { }
  if (-not $searchUp) {
    $searchLog = Join-Path $data "search.log"
    Start-Process -FilePath "cmd.exe" -ArgumentList "/c wsl.exe -d $searchWsl -- bash -lc ~/searxng/run.sh > `"$searchLog`" 2>&1" -WindowStyle Hidden
  }
}

# Orion in its own window: Edge (always on Windows 11), or Chrome. Its own profile keeps the mic
# permission and Orion's settings, and lets the launch sound play without a click.
$browser = @(
  (Join-Path ${env:ProgramFiles(x86)} "Microsoft\Edge\Application\msedge.exe"),
  (Join-Path $env:ProgramFiles "Microsoft\Edge\Application\msedge.exe"),
  (Join-Path $env:ProgramFiles "Google\Chrome\Application\chrome.exe")
) | Where-Object { Test-Path $_ } | Select-Object -First 1
$flags = @("--app=$url", "--start-fullscreen", "--user-data-dir=`"$(Join-Path $data 'browser')`"",
  "--no-first-run", "--no-default-browser-check", "--autoplay-policy=no-user-gesture-required", "--disable-features=Translate",
  "--disable-popup-blocking") # 20 Dec: "take me to BBC News" opens the site in its own window without a tap
if ($browser) { Start-Process -FilePath $browser -ArgumentList $flags } else { Start-Process $url }
