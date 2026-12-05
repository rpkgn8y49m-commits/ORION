# Orion installer for Windows 11 (the always-on hub).
# Run it by double-clicking "Install Orion.cmd". Safe to run again: it only adds what is missing.
# It installs Node.js (and Git, if missing) with winget, sets up Orion in this folder's parent,
# makes Start menu and desktop shortcuts, and asks before changing any Windows setting.
# Your keys go in .env, which this never fills in, prints or uploads.
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

function Say($text) { Write-Host ""; Write-Host $text -ForegroundColor Cyan }
function Ask($question) {
  $a = Read-Host "$question (Y/N)"
  return ($a -match '^(y|yes)$')
}
function Refresh-Path {
  $env:Path = [Environment]::GetEnvironmentVariable("Path", "Machine") + ";" + [Environment]::GetEnvironmentVariable("Path", "User")
}
function Have($cmd) { return [bool](Get-Command $cmd -ErrorAction SilentlyContinue) }

Write-Host "Orion setup" -ForegroundColor White
Write-Host "Folder: $root"

if (-not (Test-Path (Join-Path $root "scripts\serve.mjs"))) {
  Write-Host "This file should be inside the ORION folder (ORION\windows). Get Orion with git clone first." -ForegroundColor Red
  exit 1
}

# 1. Node.js and Git
if (-not (Have "winget")) {
  Write-Host "winget (App Installer) is missing. Install 'App Installer' from the Microsoft Store, then run this again." -ForegroundColor Red
  exit 1
}
if (-not (Have "node")) {
  Say "Installing Node.js (the engine Orion runs on)..."
  winget install --id OpenJS.NodeJS.LTS -e --accept-package-agreements --accept-source-agreements
  Refresh-Path
}
if (-not (Have "git")) {
  Say "Installing Git (used to fetch Orion's updates)..."
  winget install --id Git.Git -e --accept-package-agreements --accept-source-agreements
  Refresh-Path
}
if (-not (Have "node")) { Write-Host "Node.js did not install. Restart the PC and run this again." -ForegroundColor Red; exit 1 }
$major = [int]((node -v).TrimStart("v").Split(".")[0])
if ($major -lt 20) { Write-Host "Node.js 20 or newer is needed (found $(node -v)). Run: winget upgrade OpenJS.NodeJS.LTS" -ForegroundColor Red; exit 1 }

# 2. Orion's one package
Say "Setting up Orion..."
npm install --omit=dev --no-audit --no-fund
if ($LASTEXITCODE -ne 0) { Write-Host "npm install failed. Check the internet connection and run this again." -ForegroundColor Red; exit 1 }

# 3. Settings and keys: .env (never overwritten)
$envFile = Join-Path $root ".env"
if (-not (Test-Path $envFile)) {
  Copy-Item (Join-Path $root ".env.example") $envFile
  Say "Your settings file (.env) is opening in Notepad."
  Write-Host "Find these lines and type each value straight after the '=' (or copy them from the .env on your Mac):"
  Write-Host "  ANTHROPIC_API_KEY=...        (Claude)"
  Write-Host "  ELEVENLABS_API_KEY=...       (your voice, if you use it)"
  Write-Host "  ORION_ELEVENLABS_VOICE_ID=... (your voice's ID, with the key above)"
  Write-Host "  ORION_MS_CLIENT_ID=...       (Outlook: the Application (client) ID)"
  Write-Host "Save with Ctrl+S, close Notepad, then come back here."
  Start-Process notepad.exe $envFile -Wait
} else {
  Say "Keeping your existing .env."
}

# 4. Shortcuts: Start menu and desktop (Orion, Stop Orion, Update Orion)
$shell = New-Object -ComObject WScript.Shell
$ps = Join-Path $env:WINDIR "System32\WindowsPowerShell\v1.0\powershell.exe"
$icon = Join-Path $root "windows\orion.ico"
function Make-Link($path, $script, $description) {
  $l = $shell.CreateShortcut($path)
  $l.TargetPath = $ps
  $l.Arguments = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$(Join-Path $root "windows\$script")`""
  $l.WorkingDirectory = $root
  $l.Description = $description
  if (Test-Path $icon) { $l.IconLocation = $icon }
  $l.Save()
}
$startMenu = Join-Path ([Environment]::GetFolderPath("Programs")) "Orion"
New-Item -ItemType Directory -Force $startMenu | Out-Null
Make-Link (Join-Path $startMenu "Orion.lnk") "start-orion.ps1" "Start Orion"
Make-Link (Join-Path $startMenu "Stop Orion.lnk") "stop-orion.ps1" "Stop Orion"
$u = $shell.CreateShortcut((Join-Path $startMenu "Update Orion.lnk"))
$u.TargetPath = $ps; $u.Arguments = "-NoProfile -ExecutionPolicy Bypass -File `"$(Join-Path $root "windows\update-orion.ps1")`""; $u.WorkingDirectory = $root; $u.Save()
Make-Link (Join-Path ([Environment]::GetFolderPath("Desktop")) "Orion.lnk") "start-orion.ps1" "Start Orion"
Say "Added Orion to the Start menu and the desktop."

# 5. The always-on hub: ask before changing Windows
$startup = Join-Path ([Environment]::GetFolderPath("Startup")) "Orion.lnk"
if (Ask "Start Orion full screen every time you sign in to Windows?") {
  Make-Link $startup "start-orion.ps1" "Start Orion"
  Write-Host "Done. (To undo: delete 'Orion' from the Startup folder, Win+R then shell:startup)"
} elseif (Test-Path $startup) { Remove-Item $startup; Write-Host "Orion will no longer start at sign-in." }

if (Ask "Keep the screen on and the PC awake while it is plugged in? (a hub should not go to sleep)") {
  powercfg /change monitor-timeout-ac 0
  powercfg /change standby-timeout-ac 0
  Write-Host "Done. (To undo: Settings, System, Power, Screen and sleep)"
}

# 6. Start it
Say "Starting Orion. Press F11 to leave full screen, Alt+F4 to close the window."
Write-Host "The first time you tap the mic, allow the microphone."
& (Join-Path $root "windows\start-orion.ps1")
Read-Host "All set. Press Enter to close this window"
