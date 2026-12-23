# Installs, uses, upgrades and uninstalls build\installer\TaxDocs-Setup.exe for real. For clean CI machines: it changes the current user's setup.
$ErrorActionPreference = 'Stop'
if (-not $env:CI) { throw 'This installs and removes Tax Docs and its saved key for the current user. It only runs in CI.' }
$setup = Join-Path (Split-Path -Parent $PSScriptRoot) 'build\installer\TaxDocs-Setup.exe'
$app   = "$env:LOCALAPPDATA\Programs\TaxDocs"
$data  = "$env:LOCALAPPDATA\TaxDocs"
$url   = 'http://127.0.0.1:34170'
$unins = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*'
$failed = 0
function Check($name, $ok) { if ($ok) { "PASS $name" } else { "FAIL $name"; $script:failed++ } }
function WaitFor([scriptblock]$test, $seconds = 40) { for ($i = 0; $i -lt $seconds * 2; $i++) { try { if (& $test) { return $true } } catch { }; Start-Sleep -Milliseconds 500 }; return $false }
function Api($path, $method = 'Get', $body) {
    $a = @{ Uri = "$url/api/$path"; Method = $method; TimeoutSec = 20 }
    if ($body) { $a.Body = $body | ConvertTo-Json; $a.ContentType = 'application/json' }
    Invoke-RestMethod @a
}
# Not Start-Process -Wait: that also waits for child processes.
function RunExe($file, $arguments, $ms = 120000) {
    $p = [Diagnostics.Process]::Start($file, $arguments)
    if (-not $p.WaitForExit($ms)) { $p.Kill(); return 'timed out' }
    $p.ExitCode
}
function Install { RunExe $setup '/VERYSILENT /SUPPRESSMSGBOXES /NORESTART' }
function Launch($arguments = '--no-window') { [Diagnostics.Process]::Start("$app\TaxDocs.exe", $arguments) }
function Healthy { WaitFor { (Api 'health').status -eq 'ok' } }
function Ours { @(Get-Process TaxDocs, mongod -ErrorAction SilentlyContinue | Where-Object { $_.Path -like "$app\*" }) }
function SavedKey { [bool](cmdkey /list | Select-String 'openrouter-api-key') }
function Entry { Get-ItemProperty $unins -ErrorAction SilentlyContinue | Where-Object DisplayName -like 'Tax Docs*' }

Check 'install exits 0' ((Install) -eq 0)
Check 'Start menu shortcut' (Test-Path "$env:APPDATA\Microsoft\Windows\Start Menu\Programs\Tax Docs.lnk")
Check 'listed in installed apps' ([bool](Entry))

$p = Launch
Check 'app starts' (Healthy)
# This machine has the C++ runtime installed; a new PC does not, so the bundled copy must be the one in use.
$runtime = @((Get-Process mongod | Where-Object { $_.Path -like "$app\*" }).Modules | Where-Object ModuleName -in 'msvcp140.dll', 'vcruntime140.dll', 'vcruntime140_1.dll')
Check 'database uses the bundled C++ runtime' ($runtime.Count -eq 3 -and -not ($runtime | Where-Object FileName -notlike "$app\*"))
Check 'client page is served' ((Invoke-WebRequest $url -UseBasicParsing).Content -like '*<title>*')
$docs = @((Api 'documents?group=all').documents)
Check 'demo documents are ready' ($docs.Count -ge 6)
Check 'a stored PDF opens' ((Invoke-WebRequest "$url/api/documents/$($docs[0].id)/file" -UseBasicParsing).RawContentLength -gt 1000)
Check 'only reachable from this PC' (-not (Get-NetTCPConnection -State Listen | Where-Object { $_.OwningProcess -in (Ours).Id -and $_.LocalAddress -ne '127.0.0.1' }))
Check 'no key at first' ((Api 'settings/ai').keySource -eq 'none' -and -not (SavedKey))
$saved = Api 'settings/ai' 'Post' @{ apiKey = 'sk-or-ci-not-a-real-key' }
Check 'key is saved in Windows Credential Manager' ($saved.keySource -eq 'saved' -and (SavedKey))
Check 'key is never returned' (($saved | ConvertTo-Json) -notlike '*not-a-real*')
Check 'key can be removed' ((Api 'settings/ai' 'Delete').keySource -eq 'none' -and -not (SavedKey))
Api 'settings/ai' 'Post' @{ apiKey = 'sk-or-ci-not-a-real-key' } | Out-Null
Api 'records' 'Post' @{ title = 'keep-me' } | Out-Null
Check 'second launch does not start a second copy' ((RunExe "$app\TaxDocs.exe" '--no-window' 20000) -eq 0)

Check 'upgrade over a running copy exits 0' ((Install) -eq 0)
$p = Launch
Check 'app starts after the upgrade' (Healthy)
Check 'data survives the upgrade' ((Api 'records').records.title -contains 'keep-me')
Check 'key survives the upgrade' ((Api 'settings/ai').keySource -eq 'saved')
$p.Kill(); Start-Sleep 1

$p = Launch ''
Check 'app opens its own window' (WaitFor { Get-Process msedge, chrome -ErrorAction SilentlyContinue | Where-Object MainWindowTitle -like '*Tax Docs*' })
Start-Sleep 3
Get-Process msedge, chrome -ErrorAction SilentlyContinue | Where-Object MainWindowTitle -like '*Tax Docs*' | ForEach-Object { [void]$_.CloseMainWindow() }
Check 'closing the window closes the app' ($p.WaitForExit(40000) -and $p.ExitCode -eq 0)
Check 'closing the app closes its database' (WaitFor { (Ours).Count -eq 0 } 10)

$p = Launch; [void](Healthy)
Check 'uninstall exits 0' ((RunExe "$app\unins000.exe" '/VERYSILENT /SUPPRESSMSGBOXES /NORESTART') -eq 0)
Check 'uninstall removes the program' (WaitFor { -not (Test-Path $app) })
Check 'uninstall stops the app and database' ((Ours).Count -eq 0)
Check 'uninstall removes the saved key' (-not (SavedKey))
Check 'uninstall keeps your documents' (Test-Path "$data\database")
Check 'removed from installed apps' (-not (Entry))
if ($failed) { if (Test-Path "$data\logs\app.log") { Get-Content "$data\logs\app.log" -Tail 30 }; throw "$failed check(s) failed" }
'All install checks passed'
exit 0
