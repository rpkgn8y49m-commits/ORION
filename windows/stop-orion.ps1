# Stop Orion: closes the Orion server (whatever is listening on Orion's port) and its window.
$root = Split-Path -Parent $PSScriptRoot
$port = 5173
$envFile = Join-Path $root ".env"
if (Test-Path $envFile) {
  $m = Select-String -Path $envFile -Pattern '^\s*ORION_PORT\s*=\s*(\d+)' | Select-Object -First 1
  if ($m) { $port = [int]$m.Matches[0].Groups[1].Value }
}
# your voice (Pocket TTS), if Orion started it: whatever listens on ORION_VOICE_LOCAL_URL's port
$voicePort = 0
if (Test-Path $envFile) {
  $v = Select-String -Path $envFile -Pattern '^\s*ORION_VOICE_LOCAL_URL\s*=\s*http://(127\.0\.0\.1|localhost):(\d+)' | Select-Object -Last 1
  if ($v) { $voicePort = [int]$v.Matches[0].Groups[2].Value }
}
# private listening (whisper-server), if Orion started it
if (Test-Path $envFile) {
  $w = Select-String -Path $envFile -Pattern '^\s*ORION_LISTEN_LOCAL_URL\s*=\s*http://(127\.0\.0\.1|localhost):(\d+)' | Select-Object -Last 1
  if ($w) { Get-NetTCPConnection -LocalPort ([int]$w.Matches[0].Groups[2].Value) -State Listen -ErrorAction SilentlyContinue |
    ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue } }
}
# Orion's web search (SearXNG in Ubuntu on WSL), if .env names it
if (Test-Path $envFile) {
  $sw = Select-String -Path $envFile -Pattern '^\s*ORION_SEARCH_WSL\s*=\s*(\S+)' | Select-Object -Last 1
  if ($sw) { & wsl.exe -d $sw.Matches[0].Groups[1].Value -- pkill -f searx.webapp 2>$null | Out-Null }
}
if ($voicePort) {
  Get-NetTCPConnection -LocalPort $voicePort -State Listen -ErrorAction SilentlyContinue |
    ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }
}
Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue |
  ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }
$profileDir = Join-Path $env:LOCALAPPDATA "Orion\browser"
Get-CimInstance Win32_Process -Filter "Name='msedge.exe' OR Name='chrome.exe'" -ErrorAction SilentlyContinue |
  Where-Object { $_.CommandLine -and $_.CommandLine.Contains($profileDir) } |
  ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
