# Check Orion: asks each part of Orion whether it is answering, and writes what it found to the Desktop
# ("Orion check.txt") to send to Claude. Nothing you have said is read or sent; no key is ever shown.
# Asking the model on this machine and Claude one word each costs at most a fraction of a penny.
try { [Console]::OutputEncoding = [System.Text.Encoding]::UTF8 } catch { }
$root = Split-Path -Parent $PSScriptRoot
$envFile = Join-Path $root ".env"
$out = New-Object System.Collections.Generic.List[string]
function Say($t) { Write-Host $t; $out.Add($t) }

function EnvValue($name) {
  if (-not (Test-Path $envFile)) { return "" }
  $m = Select-String -Path $envFile -Pattern ("^\s*" + $name + "\s*=\s*(.*)$") | Select-Object -Last 1
  if ($m) { return $m.Matches[0].Groups[1].Value.Trim().Trim('"') } else { return "" }
}
function Answers($u) {
  try { $r = Invoke-WebRequest -Uri $u -UseBasicParsing -TimeoutSec 5; return "answers (" + $r.StatusCode + ")" }
  catch {
    if ($_.Exception.Response) { return "answers (" + [int]$_.Exception.Response.StatusCode + ")" }
    return "NOT answering"
  }
}
function Post($u, $json, $secs) {
  try {
    $r = Invoke-WebRequest -Uri $u -Method Post -ContentType "application/json" -Body $json -UseBasicParsing -TimeoutSec $secs
    if ($r.Content -is [byte[]]) { return [System.Text.Encoding]::UTF8.GetString($r.Content) }
    return $r.Content
  } catch {
    if ($_.Exception.Response) { return "HTTP " + [int]$_.Exception.Response.StatusCode }
    return "no answer (" + $_.Exception.Message + ")"
  }
}

Say ("Orion check, " + (Get-Date -Format "yyyy-MM-dd HH:mm"))
Say ("Folder: " + $root)
try { Push-Location $root; Say ("Version: " + (git log --oneline -1 2>$null)); Pop-Location } catch { }
if (Test-Path $envFile) { Say ".env: found" } else { Say ".env: MISSING" }
Say ("Claude key in .env: " + $(if (EnvValue "ANTHROPIC_API_KEY") { "yes" } else { "no" }))

$port = EnvValue "ORION_PORT"; if (-not $port) { $port = "5173" }
$base = "http://127.0.0.1:" + $port
Say ""
Say ("Orion server: " + (Answers ($base + "/")))

$local = EnvValue "ORION_LOCAL_URL"
if ($local) {
  Say ("LM Studio (" + $local + "): " + (Answers ($local.TrimEnd('/') + "/models")))
  $lms = Join-Path $env:USERPROFILE ".lmstudio\bin\lms.exe"
  if (Test-Path $lms) {
    $ps = (cmd /c "`"$lms`" ps 2>&1" | Out-String).Trim()
    Say "Models loaded in LM Studio:"; Say $ps
  }
  $q = '{"system":"Reply with one word.","messages":[{"role":"user","content":"Say OK"}]}'
  Say ("The model on this machine, through Orion (may take a minute): " + (Post ($base + "/api/local") $q 120))
} else { Say "LM Studio: not set in .env (ORION_LOCAL_URL)" }

$q = '{"system":"Reply with one word.","messages":[{"role":"user","content":"Say OK"}]}'
$c = Post ($base + "/api/ai") $q 60
if ($c.Length -gt 600) { $c = $c.Substring(0, 600) }
Say ("Claude, through Orion: " + $c)

$listen = EnvValue "ORION_LISTEN_LOCAL_URL"
if ($listen) { Say ("Whisper (" + $listen + "): " + (Answers $listen)) }
$voice = EnvValue "ORION_VOICE_LOCAL_URL"
if ($voice) { Say ("Pocket TTS (" + $voice + "): " + (Answers ($voice.TrimEnd('/') + "/health"))) }
if ((EnvValue "ORION_SEARCH") -eq "searxng") {
  $s = EnvValue "ORION_SEARCH_URL"; if (-not $s) { $s = "http://127.0.0.1:8888" }
  Say ("SearXNG (" + $s + "): " + (Answers $s))
}

Say ""
try { Say ("Windows started: " + (Get-CimInstance Win32_OperatingSystem).LastBootUpTime) } catch { }
Say "Restarts, sleep and graphics resets in the last 2 days (newest first):"
try {
  $since = (Get-Date).AddDays(-2)
  $ev = Get-WinEvent -FilterHashtable @{ LogName = "System"; Id = 41, 42, 1074, 6006, 6008, 4101, 1; StartTime = $since } -ErrorAction Stop |
    Where-Object { $_.Id -ne 1 -or $_.ProviderName -eq "Microsoft-Windows-Power-Troubleshooter" } | Select-Object -First 25
  foreach ($e in $ev) {
    $what = switch ($e.Id) { 41 { "lost power or crashed" } 42 { "went to sleep" } 1 { "woke up" } 1074 { "restart or shut down asked for" } 6006 { "shut down" } 6008 { "the shutdown before was unexpected" } 4101 { "GRAPHICS DRIVER RESET" } }
    $msg = ($e.Message -split "`n")[0]; if ($msg.Length -gt 140) { $msg = $msg.Substring(0, 140) }
    Say ("  " + $e.TimeCreated.ToString("ddd HH:mm") + "  " + $what + "  (" + $msg.Trim() + ")")
  }
  if (-not $ev) { Say "  none" }
} catch { Say "  none found" }
Say "Crash reports and hardware errors in the last 7 days (newest first):"
try {
  $since7 = (Get-Date).AddDays(-7)
  $bc = Get-WinEvent -FilterHashtable @{ LogName = "System"; ProviderName = "Microsoft-Windows-WER-SystemErrorReporting"; StartTime = $since7 } -ErrorAction SilentlyContinue | Select-Object -First 5
  foreach ($e in $bc) { $msg = ($e.Message -replace "\s+", " "); if ($msg.Length -gt 200) { $msg = $msg.Substring(0, 200) }; Say ("  " + $e.TimeCreated.ToString("ddd HH:mm") + "  CRASH  " + $msg) }
  $wh = Get-WinEvent -FilterHashtable @{ LogName = "System"; ProviderName = "Microsoft-Windows-WHEA-Logger"; StartTime = $since7 } -ErrorAction SilentlyContinue | Select-Object -First 5
  foreach ($e in $wh) { $msg = ($e.Message -split "`n")[0]; if ($msg.Length -gt 160) { $msg = $msg.Substring(0, 160) }; Say ("  " + $e.TimeCreated.ToString("ddd HH:mm") + "  HARDWARE  " + $msg.Trim()) }
  $k41 = Get-WinEvent -FilterHashtable @{ LogName = "System"; Id = 41; StartTime = $since7 } -ErrorAction SilentlyContinue | Select-Object -First 5
  foreach ($e in $k41) { $code = ($e.Properties | Select-Object -First 1).Value; Say ("  " + $e.TimeCreated.ToString("ddd HH:mm") + "  power loss/freeze, stop code " + $code + " (0 means it froze or lost power with no blue screen)") }
  if (-not $bc -and -not $wh) { Say "  no crash reports or hardware errors" }
} catch { Say "  (could not read)" }
try {
  Get-CimInstance Win32_VideoController | ForEach-Object { Say ("Graphics: " + $_.Name + ", driver " + $_.DriverVersion + " (" + $_.DriverDate.ToString("yyyy-MM-dd") + ")") }
} catch { }
try { $b = Get-CimInstance Win32_BIOS; Say ("BIOS: " + $b.SMBIOSBIOSVersion + " (" + $b.ReleaseDate.ToString("yyyy-MM-dd") + ")") } catch { }
try { $t = Get-CimInstance -Namespace root/wmi -ClassName MSAcpi_ThermalZoneTemperature -ErrorAction Stop | Select-Object -First 1; Say ("Temperature now: " + [math]::Round($t.CurrentTemperature / 10 - 273.15) + " C") } catch { }
try { $os = Get-CimInstance Win32_OperatingSystem; Say ("Memory free: " + [math]::Round($os.FreePhysicalMemory / 1MB, 1) + " GB of " + [math]::Round($os.TotalVisibleMemorySize / 1MB, 1) + " GB") } catch { }
try { $st = Join-Path ([Environment]::GetFolderPath("Startup")) "Orion.lnk"; Say ("Orion starts when Windows starts: " + $(if (Test-Path $st) { "yes" } else { "no" })) } catch { }
$sleepMin = (powercfg /query SCHEME_CURRENT SUB_SLEEP STANDBYIDLE 2>$null | Select-String "Current AC Power Setting Index" | Select-Object -First 1)
if ($sleepMin) { Say ("Sleep after (plugged in, seconds, 0 = never): " + [Convert]::ToInt32(($sleepMin.ToString() -split ":")[-1].Trim(), 16)) }

Say ""
Say "Sound devices (Chrome Remote Desktop can change these):"
try { Get-CimInstance Win32_SoundDevice | ForEach-Object { Say ("  " + $_.Name + " - " + $_.Status) } } catch { Say "  (could not list)" }

$log = Join-Path $env:LOCALAPPDATA "Orion\orion.log"
if (Test-Path $log) {
  Say ""
  Say "Last lines of the Orion server log (it never holds what you say):"
  Get-Content $log -Tail 25 | ForEach-Object { Say ("  " + $_) }
}

$file = Join-Path ([Environment]::GetFolderPath("Desktop")) "Orion check.txt"
$out | Set-Content -Path $file -Encoding UTF8
Write-Host ""
Write-Host ("Saved to " + $file + " - attach it in the chat with Claude.")
