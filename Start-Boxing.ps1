$ErrorActionPreference = 'Stop'
$projectDirectory = $PSScriptRoot
$appUrl = 'http://127.0.0.1:5183/'
$viteScript = Join-Path $projectDirectory 'node_modules\vite\bin\vite.js'
if (-not (Test-Path -LiteralPath (Join-Path $projectDirectory 'dist\index.html'))) { throw 'Build missing. Run npm install, npm run assets, npm run datasets, then npm run build in this directory.' }
if (-not (Test-Path -LiteralPath $viteScript)) { throw 'Dependencies missing. Run npm install in this directory.' }
$existingResponse = $null
try { $existingResponse = Invoke-WebRequest -UseBasicParsing -Uri $appUrl -TimeoutSec 2 } catch {}
if ($existingResponse -and $existingResponse.Content -notmatch 'DORM / BOX') { throw 'Port 5183 is occupied by another app.' }
if (-not $existingResponse) {
  $logDirectory = Join-Path $projectDirectory '.tmp'
  New-Item -ItemType Directory -Path $logDirectory -Force | Out-Null
  $nodePath = (Get-Command node -ErrorAction Stop).Source
  $arguments = @(('"' + $viteScript + '"'), 'preview', '--host', '127.0.0.1', '--port', '5183', '--strictPort')
  $serverProcess = Start-Process -FilePath $nodePath -ArgumentList $arguments -WorkingDirectory $projectDirectory -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $logDirectory 'server.log') -RedirectStandardError (Join-Path $logDirectory 'server-error.log')
  Set-Content -LiteralPath (Join-Path $logDirectory 'server.pid') -Value $serverProcess.Id
  $appReady = $false
  for ($attempt = 0; $attempt -lt 30; $attempt++) {
    try { $readyResponse = Invoke-WebRequest -UseBasicParsing -Uri $appUrl -TimeoutSec 1; if ($readyResponse.StatusCode -eq 200) { $appReady = $true; break } } catch {}
    Start-Sleep -Milliseconds 200
  }
  if ($serverProcess.HasExited) { throw 'Server failed. See .tmp/server-error.log.' }
  if (-not $appReady) { throw 'Server did not become ready. See .tmp/server-error.log.' }
}
Start-Process -FilePath $appUrl
Write-Output 'DORM / BOX opened at http://127.0.0.1:5183/ . Camera permission is requested by the browser.'
