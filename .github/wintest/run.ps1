# The Windows checks (Windows PowerShell 5.1, as on the mini PC). Each check writes PASS or FAIL to wintest-out\summary.md.
$ErrorActionPreference = "Continue"
$root = (Get-Location).Path
$out = Join-Path $root "wintest-out"; New-Item -ItemType Directory -Force $out | Out-Null
$sum = Join-Path $out "summary.md"
"# Windows test`n" | Set-Content $sum
"Windows: $((Get-CimInstance Win32_OperatingSystem).Caption) $((Get-CimInstance Win32_OperatingSystem).Version); PowerShell $($PSVersionTable.PSVersion); Node $(node -v)`n" | Add-Content $sum
$fails = 0
function Check($name, $ok, $detail = "") {
  $mark = if ($ok) { "PASS" } else { "FAIL"; $script:fails++ }
  "- $mark  $name $(if ($detail) { "($detail)" })" | Add-Content $sum
  Write-Host "$mark  $name $detail"
}
function Up { try { (Invoke-WebRequest -Uri "http://127.0.0.1:5173/" -UseBasicParsing -TimeoutSec 3).StatusCode -eq 200 } catch { $false } }
function WaitUp($want, $secs) { for ($i = 0; $i -lt $secs * 2; $i++) { if ((Up) -eq $want) { return $true }; Start-Sleep -Milliseconds 500 }; return $false }

# 1. Every script parses in Windows PowerShell 5.1 and is plain ASCII with Windows line endings
foreach ($f in Get-ChildItem windows\*.ps1, "windows\Install Orion.cmd") {
  $bytes = [IO.File]::ReadAllBytes($f.FullName)
  $ascii = -not ($bytes | Where-Object { $_ -gt 127 } | Select-Object -First 1)
  $text = [IO.File]::ReadAllText($f.FullName)
  $crlf = ($text -split "`n").Count -eq ($text -split "`r`n").Count
  $errs = $null
  if ($f.Extension -eq ".ps1") { [void][Management.Automation.Language.Parser]::ParseFile($f.FullName, [ref]$null, [ref]$errs) }
  Check "$($f.Name): parses, ASCII, CRLF" ($ascii -and $crlf -and -not $errs) "$(if (-not $ascii) {'non-ASCII '})$(if (-not $crlf) {'LF endings '})$($errs | ForEach-Object { $_.Message })"
}

# 2. Install, as a double-click would, answering Yes, Yes, Enter. GitHub's Windows has no winget (Windows 11 does):
#    a stand-in answers, since Node and Git are already there and it is never called.
$shim = Join-Path $env:TEMP "shim"; New-Item -ItemType Directory -Force $shim | Out-Null
"@echo winget stand-in" | Set-Content (Join-Path $shim "winget.cmd")
$env:Path = "$shim;$env:Path"
$envMade = -not (Test-Path .env)
if ($envMade) { Copy-Item .env.example .env }  # Notepad would wait for a person; the first-run path is checked below
"y`r`ny`r`n`r`n" | Set-Content (Join-Path $env:TEMP "answers.txt") -Encoding ascii
# (Start-Process -Wait would also wait for Orion's server, which Install starts and which keeps running: wait for the installer only)
$p = Start-Process cmd.exe -ArgumentList "/c `"`"windows\Install Orion.cmd`" < `"$env:TEMP\answers.txt`" > `"$out\install.log`" 2>&1`"" -PassThru -NoNewWindow
$null = $p.Handle  # without this, Windows PowerShell 5.1 forgets the exit code
$done = $p.WaitForExit(300000)
Check "Install Orion.cmd finishes" ($done -and $p.ExitCode -eq 0) "$(if (-not $done) { 'still waiting after 5 minutes' } else { "exit $($p.ExitCode)" })"
if (-not $done) { Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue }
Check "node_modules installed" (Test-Path node_modules\@anthropic-ai\sdk)
$progs = Join-Path ([Environment]::GetFolderPath("Programs")) "Orion"
foreach ($n in "Orion.lnk", "Stop Orion.lnk", "Update Orion.lnk") { Check "Start menu: $n" (Test-Path (Join-Path $progs $n)) }
Check "Desktop shortcut" (Test-Path (Join-Path ([Environment]::GetFolderPath("Desktop")) "Orion.lnk"))
Check "Startup shortcut (answered Yes)" (Test-Path (Join-Path ([Environment]::GetFolderPath("Startup")) "Orion.lnk"))
$sh = New-Object -ComObject WScript.Shell; $l = $sh.CreateShortcut((Join-Path $progs "Orion.lnk"))
Check "Shortcut points at start-orion.ps1" ($l.Arguments -like "*start-orion.ps1*" -and (Test-Path $l.TargetPath)) $l.Arguments
Check "Orion answers on 127.0.0.1:5173 after install" (WaitUp $true 20)

# 3. The page and its modules are served; the server only listens on this machine
foreach ($u in "/", "/src/main.js", "/src/app-legacy.js", "/styles/base.css") {
  $ok = try { (Invoke-WebRequest -Uri "http://127.0.0.1:5173$u" -UseBasicParsing -TimeoutSec 5).StatusCode -eq 200 } catch { $false }
  Check "Serves $u" $ok
}
$listen = Get-NetTCPConnection -LocalPort 5173 -State Listen -ErrorAction SilentlyContinue
Check "Listens only on 127.0.0.1" ($listen -and -not ($listen | Where-Object { $_.LocalAddress -notin "127.0.0.1" })) (($listen | ForEach-Object LocalAddress) -join ", ")
$hidden = try { (Invoke-WebRequest -Uri "http://127.0.0.1:5173/.env" -UseBasicParsing -TimeoutSec 5).StatusCode } catch { $_.Exception.Response.StatusCode.value__ }
Check "Never serves .env" ($hidden -ne 200) "status $hidden"
$logf = Join-Path $env:LOCALAPPDATA "Orion\orion.log"
Check "Server log written to %LOCALAPPDATA%\Orion" (Test-Path $logf)
if (Test-Path $logf) { Copy-Item $logf (Join-Path $out "orion.log") }
$browserUp = Get-CimInstance Win32_Process -Filter "Name='msedge.exe'" | Where-Object { $_.CommandLine -like "*--app=http://127.0.0.1:5173*" }
Check "Edge opened Orion as an app, full screen" ([bool]$browserUp)

# 4. Stop, start again, a second start doesn't start a second server
& .\windows\stop-orion.ps1
Check "Stop Orion stops the server" (WaitUp $false 10)
Check "Stop Orion closes Orion's Edge window" (-not (Get-CimInstance Win32_Process -Filter "Name='msedge.exe'" | Where-Object { $_.CommandLine -like "*Orion\browser*" }))
& .\windows\start-orion.ps1
Check "Start Orion starts it again" (WaitUp $true 20)
& .\windows\start-orion.ps1; Start-Sleep 3
$nodes = @(Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object { $_.CommandLine -like "*serve.mjs*" }).Count
Check "Starting twice keeps one server" ($nodes -eq 1) "$nodes running"

# 5. Update Orion (fetches, reinstalls, restarts)
git checkout -q -B wintest origin/wintest; git branch -q --set-upstream-to=origin/wintest wintest
$p = Start-Process powershell.exe -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File windows\update-orion.ps1" -PassThru -NoNewWindow -RedirectStandardOutput "$out\update.log" -RedirectStandardError "$out\update-err.log"
$null = $p.Handle  # without this, Windows PowerShell 5.1 forgets the exit code
$done = $p.WaitForExit(300000)
Check "Update Orion finishes" ($done -and $p.ExitCode -eq 0) "$(if (-not $done) { 'still waiting after 5 minutes' } else { "exit $($p.ExitCode)" })"
if (-not $done) { Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue }
Check "Orion is running after the update" (WaitUp $true 20)

# 6. A port already in use is explained plainly
& .\windows\stop-orion.ps1; WaitUp $false 10 | Out-Null
$l2 = [Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback, 5173); $l2.Start()
$msg = (node scripts/serve.mjs 2>&1 | Out-String); $l2.Stop()
$msg | Set-Content (Join-Path $out "port-in-use.log")
Check "Port in use: a plain message" ($msg -match "5173") ($msg.Trim() -split "`n" | Select-Object -First 1)

# 7. The unit tests on Windows (paths, line endings)
npm install --no-audit --no-fund *> $null
npm test *> (Join-Path $out "npm-test.log")
$t = Get-Content (Join-Path $out "npm-test.log") -Raw
$pass = [regex]::Match($t, "# pass (\d+)").Groups[1].Value; $fail = [regex]::Match($t, "# fail (\d+)").Groups[1].Value
Check "Unit tests on Windows" ($fail -eq "0") "pass $pass, fail $fail"

# 8. The page itself in Edge: opens with no errors (Playwright only for this check, not added to Orion)
& .\windows\start-orion.ps1; WaitUp $true 20 | Out-Null
npm install --no-save --no-audit --no-fund playwright *> $null
$pg = Start-Process node -ArgumentList ".github\wintest\page.mjs" -PassThru -NoNewWindow -RedirectStandardOutput (Join-Path $out "page.log") -RedirectStandardError (Join-Path $out "page-err.log"); $null = $pg.Handle; if (-not $pg.WaitForExit(180000)) { Stop-Process -Id $pg.Id -Force }; $global:LASTEXITCODE = $pg.ExitCode
Check "Orion opens in Edge with no errors" ($LASTEXITCODE -eq 0) ((Get-Content (Join-Path $out "page.log") | Select-Object -Last 1))
& .\windows\stop-orion.ps1

"`n$fails failed." | Add-Content $sum
Get-Content $sum
exit 0
