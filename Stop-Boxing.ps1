$ErrorActionPreference = 'Stop'
$pidFile = Join-Path $PSScriptRoot '.tmp\server.pid'
if (-not (Test-Path -LiteralPath $pidFile)) { Write-Output 'No server started by this launcher. Stop a manually started server with Ctrl+C in its terminal.'; exit 0 }
$boxingProcessId = [int](Get-Content -LiteralPath $pidFile -Raw)
$boxingProcess = Get-CimInstance Win32_Process -Filter "ProcessId = $boxingProcessId"
if (-not $boxingProcess) { Write-Output 'Server is already stopped.'; exit 0 }
$expectedScript = Join-Path $PSScriptRoot 'node_modules\vite\bin\vite.js'
if ($boxingProcess.CommandLine -notlike ('*' + $expectedScript + '*') -or $boxingProcess.CommandLine -notlike '*5183*' -or $boxingProcess.Name -ne 'node.exe') { throw 'Saved process no longer matches this app. Nothing was stopped.' }
Stop-Process -Id $boxingProcessId
Write-Output 'DORM / BOX local server stopped.'
