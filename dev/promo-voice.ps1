# Orion promo voice takes (17 Dec): the mini PC reads each promo line in your cloned voice (Pocket TTS), several takes in
# two wordings, and Whisper on this machine writes down what it heard in each take, so the best can be picked.
# Everything stays on this computer until you choose to send the zip. Run from PowerShell:
#   powershell -NoProfile -ExecutionPolicy Bypass -File "$HOME\ORION\dev\promo-voice.ps1"
# Output: Desktop\Orion voice takes\ (WAVs and heard.csv) and Desktop\Orion voice takes.zip
param([int]$Takes = 3, [string]$Round = "1")
$root = Split-Path -Parent $PSScriptRoot
$envFile = Join-Path $root ".env"
function EnvValue($name, $dflt) {
  if (Test-Path $envFile) { $m = Select-String -Path $envFile -Pattern ("^\s*" + $name + "\s*=\s*(\S+)") | Select-Object -Last 1; if ($m) { return $m.Matches[0].Groups[1].Value.Trim() } }
  return $dflt
}
$voice = (EnvValue "ORION_VOICE_LOCAL_URL" "http://127.0.0.1:8000").TrimEnd('/')
$listen = (EnvValue "ORION_LISTEN_LOCAL_URL" "http://127.0.0.1:8178").TrimEnd('/')
$lines = @(
  @{ id = "01-meet";    a = "I'm Orion.";                                     b = "Hello. I'm Orion." },
  @{ id = "02-wake";    a = "Just say my name.";                              b = "Say my name, and I'm listening." },
  @{ id = "03-mail";    a = "I'll read your email.";                          b = "I read your email for you." },
  @{ id = "04-reply";   a = "And reply, when you say so.";                    b = "And I only send it when you say so." },
  @{ id = "05-ask";     a = "Ask me anything.";                               b = "Ask me anything. I'll answer in an instant." },
  @{ id = "06-day";     a = "I'll plan your day.";                            b = "I plan your day, from morning to midnight." },
  @{ id = "07-soon";    a = "Soon, I'll book your table, your flights, and pay your bills."; b = "Next year, I'll book your table, your flights, and take care of your bills." },
  @{ id = "08-ok";      a = "Always with your OK.";                           b = "Always with your say-so." },
  @{ id = "09-end";     a = "Orion. Private. Local. Yours.";                  b = "I'm Orion. And I'm yours." }
)
# round 2 (17 Dec): the long line wobbled, so it is split into three short ones, each for its own caption; more takes
if ($Round -eq "2") {
  $Takes = [Math]::Max($Takes, 4)
  $lines = @(
    @{ id = "07a-table";  a = "Soon, I'll book your table.";  b = "Soon, I'll book you a table." },
    @{ id = "07b-flight"; a = "Your flights.";                b = "And your flights." },
    @{ id = "07c-bills";  a = "And pay your bills.";          b = "And I'll pay your bills." },
    @{ id = "09b-end";    a = "Private, local, and yours.";   b = "Orion. Private, local, and yours." }
  )
}
$out = Join-Path ([Environment]::GetFolderPath("Desktop")) "Orion voice takes"
if (Test-Path $out) { Remove-Item $out -Recurse -Force }
New-Item -ItemType Directory -Force $out | Out-Null
$csv = @("file,line,wording,take,text,heard")
$n = 0; $total = $lines.Count * 2 * $Takes
foreach ($l in $lines) {
  foreach ($w in @("a", "b")) {
    $text = $l[$w]
    for ($t = 1; $t -le $Takes; $t++) {
      $n++
      $file = "r" + $Round + "-" + $l.id + "-" + $w + $t + ".wav"
      $path = Join-Path $out $file
      Write-Host ("[" + $n + "/" + $total + "] " + $text)
      & curl.exe -s -f --form-string ("text=" + $text) ($voice + "/tts") -o $path
      $heard = ""
      if (Test-Path $path) {
        $j = & curl.exe -s -F ("file=@" + $path) -F "response_format=json" -F "temperature=0" -F "language=en" ($listen + "/inference")
        try { $heard = ($j | ConvertFrom-Json).text.Trim() } catch { $heard = "" }
      } else { $heard = "(no audio: is your voice running?)" }
      $csv += ('"' + $file + '","' + $l.id + '","' + $w + '",' + $t + ',"' + $text.Replace('"', "'") + '","' + $heard.Replace('"', "'") + '"')
    }
  }
}
$csv | Set-Content -Path (Join-Path $out "heard.csv") -Encoding UTF8
$zip = $out + ".zip"
if (Test-Path $zip) { Remove-Item $zip -Force }
Compress-Archive -Path (Join-Path $out "*") -DestinationPath $zip
Write-Host ""
Write-Host ("Done: " + $zip)
Write-Host "Attach that zip in the chat with Claude."
