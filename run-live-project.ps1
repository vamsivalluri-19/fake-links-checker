$ErrorActionPreference = "Stop"

$scriptPath = Join-Path $PSScriptRoot "scam-checker\run-live-project.ps1"
if (!(Test-Path $scriptPath)) {
  throw "Launcher not found at $scriptPath"
}

& $scriptPath
