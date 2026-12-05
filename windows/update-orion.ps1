# Update Orion: stop it, fetch the newest version, start it again. Your .env and Outlook sign-in stay.
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root
Write-Host "Updating Orion..." -ForegroundColor Cyan
& (Join-Path $PSScriptRoot "stop-orion.ps1")
git pull
if ($LASTEXITCODE -ne 0) { Read-Host "The update could not be fetched (see above). Press Enter to close"; exit 1 }
npm install --omit=dev --no-audit --no-fund
& (Join-Path $PSScriptRoot "start-orion.ps1")
Write-Host "Orion is up to date." -ForegroundColor Green
Start-Sleep -Seconds 3
