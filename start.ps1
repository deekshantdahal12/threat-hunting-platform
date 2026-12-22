# Sets up the platform on the first run, then starts it on http://localhost:8000
# Usage: powershell -ExecutionPolicy Bypass -File .\start.ps1 [-NoAdmin]

param([switch]$NoAdmin)

$ErrorActionPreference = "Stop"
$backend = Join-Path $PSScriptRoot "backend"
$frontend = Join-Path $PSScriptRoot "frontend"
$python = Join-Path $backend "venv\Scripts\python.exe"

if (-not (Test-Path $python)) {
    Write-Host "Creating the Python environment..."
    python -m venv (Join-Path $backend "venv")
    if ($LASTEXITCODE) { throw "Python could not create the environment." }
}
if (-not (Test-Path (Join-Path $backend "venv\Lib\site-packages\pip"))) {
    & $python -m ensurepip | Out-Null
}
& $python -m pip install --quiet --disable-pip-version-check -r (Join-Path $backend "requirements.txt")
if ($LASTEXITCODE) { throw "The Python packages could not be installed." }

if (-not (Test-Path (Join-Path $frontend "build\index.html"))) {
    Write-Host "Building the dashboard..."
    Push-Location $frontend
    try {
        if (-not (Test-Path "node_modules")) { npm.cmd ci }
        if ($LASTEXITCODE) { throw "The dashboard packages could not be installed." }
        npm.cmd run build
        if ($LASTEXITCODE) { throw "The dashboard could not be built." }
    } finally {
        Pop-Location
    }
}

$options = @{
    FilePath         = $python
    ArgumentList     = "-m uvicorn main:app --port 8000"
    WorkingDirectory = $backend
}
if (-not $NoAdmin) {
    Write-Host "Windows will ask for administrator rights, which the Security log needs."
    $options.FilePath = "powershell.exe"
    $options.ArgumentList = "-NoProfile -Command `"Set-Location -LiteralPath '$($backend -replace "'", "''")'; & '$($python -replace "'", "''")' -m uvicorn main:app --port 8000`""
    $options.Verb = "RunAs"
    $options.Remove("WorkingDirectory")
}
Start-Process @options

for ($i = 0; $i -lt 30; $i++) {
    Start-Sleep -Seconds 1
    try {
        Invoke-RestMethod "http://localhost:8000/health" -TimeoutSec 2 | Out-Null
        Start-Process "http://localhost:8000"
        Write-Host "Running. Close the server window to stop it."
        return
    } catch { }
}
Write-Host "The server did not answer. Check its window for an error."
