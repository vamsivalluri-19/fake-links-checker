$ErrorActionPreference = "Continue"

function Resolve-ProjectRoot {
  $scriptDir = $PSScriptRoot

  if ((Test-Path (Join-Path $scriptDir "backend")) -and
      (Test-Path (Join-Path $scriptDir "frontend")) -and
      (Test-Path (Join-Path $scriptDir "scraper-service"))) {
    return $scriptDir
  }

  $nested = Join-Path $scriptDir "scam-checker"
  if ((Test-Path (Join-Path $nested "backend")) -and
      (Test-Path (Join-Path $nested "frontend")) -and
      (Test-Path (Join-Path $nested "scraper-service"))) {
    return $nested
  }

  throw "Could not locate project root. Run this script from the repository folder."
}

$root = Resolve-ProjectRoot
$backendPath = Join-Path $root "backend"
$frontendPath = Join-Path $root "frontend"
$scraperPath = Join-Path $root "scraper-service"
$scraperPort = 8010

function Wait-Port {
  param(
    [int]$Port,
    [int]$TimeoutSeconds = 25
  )

  $deadline = (Get-Date).AddSeconds($TimeoutSeconds)
  while ((Get-Date) -lt $deadline) {
    $conn = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($conn) { return $true }
    Start-Sleep -Milliseconds 500
  }
  return $false
}

Write-Host "Stopping existing backend on port 5000 if running..." -ForegroundColor Yellow
$conn = Get-NetTCPConnection -LocalPort 5000 -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
if ($conn) {
  Stop-Process -Id $conn.OwningProcess -Force -ErrorAction SilentlyContinue
}

Write-Host "Stopping existing scraper on ports 8000/8010 if running..." -ForegroundColor Yellow
$scraperConns = Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue |
  Where-Object { $_.LocalPort -in 8000, 8010 } |
  Select-Object -ExpandProperty OwningProcess -Unique
foreach ($procId in $scraperConns) {
  Stop-Process -Id $procId -Force -ErrorAction SilentlyContinue
}

Write-Host "Starting backend..." -ForegroundColor Green
Start-Process powershell -ArgumentList "-NoExit", "-ExecutionPolicy", "Bypass", "-Command", "Set-Location '$backendPath'; if (!(Test-Path 'node_modules')) { npm install }; npm run dev"

Start-Sleep -Seconds 2

Write-Host "Starting frontend (opens browser)..." -ForegroundColor Green
Start-Process powershell -ArgumentList "-NoExit", "-ExecutionPolicy", "Bypass", "-Command", "Set-Location '$frontendPath'; if (!(Test-Path 'node_modules')) { npm install }; npm run dev -- --open"

Start-Sleep -Seconds 2

Write-Host "Starting scraper service..." -ForegroundColor Green
Start-Process powershell -ArgumentList "-NoExit", "-ExecutionPolicy", "Bypass", "-Command", "Set-Location '$scraperPath'; if (!(Test-Path '.venv')) { python -m venv .venv }; & .\.venv\Scripts\python.exe -m pip install -r requirements.txt; & .\.venv\Scripts\python.exe -m uvicorn main:app --reload --port $scraperPort"

$backendUp = Wait-Port -Port 5000 -TimeoutSeconds 25
$frontendUp = Wait-Port -Port 5173 -TimeoutSeconds 25
$scraperUp = Wait-Port -Port $scraperPort -TimeoutSeconds 25

Write-Host "All services launched." -ForegroundColor Cyan
Write-Host "Project root: $root" -ForegroundColor Cyan
Write-Host "Backend(5000): $backendUp" -ForegroundColor Cyan
Write-Host "Frontend(5173): $frontendUp" -ForegroundColor Cyan
Write-Host "Scraper($scraperPort): $scraperUp" -ForegroundColor Cyan

if (-not ($backendUp -and $frontendUp -and $scraperUp)) {
  Write-Host "One or more services did not start in time. Check the opened terminal windows for errors." -ForegroundColor Red
}
