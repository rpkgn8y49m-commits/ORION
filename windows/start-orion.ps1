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

if (-not (Up)) {
  $node = (Get-Command node -ErrorAction SilentlyContinue).Source
  if (-not $node) { $node = Join-Path $env:ProgramFiles "nodejs\node.exe" }
  $log = Join-Path $data "orion.log"
  Start-Process -FilePath "cmd.exe" -ArgumentList "/c `"`"$node`" scripts\serve.mjs > `"$log`" 2>&1`"" -WorkingDirectory $root -WindowStyle Hidden
  for ($i = 0; $i -lt 40 -and -not (Up); $i++) { Start-Sleep -Milliseconds 500 }
}

# Orion in its own window: Edge (always on Windows 11), or Chrome. Its own profile keeps the mic
# permission and Orion's settings, and lets the launch sound play without a click.
$browser = @(
  (Join-Path ${env:ProgramFiles(x86)} "Microsoft\Edge\Application\msedge.exe"),
  (Join-Path $env:ProgramFiles "Microsoft\Edge\Application\msedge.exe"),
  (Join-Path $env:ProgramFiles "Google\Chrome\Application\chrome.exe")
) | Where-Object { Test-Path $_ } | Select-Object -First 1
$flags = @("--app=$url", "--start-fullscreen", "--user-data-dir=`"$(Join-Path $data 'browser')`"",
  "--no-first-run", "--no-default-browser-check", "--autoplay-policy=no-user-gesture-required", "--disable-features=Translate")
if ($browser) { Start-Process -FilePath $browser -ArgumentList $flags } else { Start-Process $url }
