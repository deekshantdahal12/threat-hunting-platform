# Turns on the Sysmon that is included in Windows 11 and starts it with sysmon.xml.
# Usage: powershell -ExecutionPolicy Bypass -File .\setup-sysmon.ps1

$ErrorActionPreference = "Stop"
$admin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $admin) {
    Write-Host "Windows will ask for administrator rights. The setup continues in a new window."
    Start-Process powershell.exe -Verb RunAs -ArgumentList "-NoProfile -NoExit -ExecutionPolicy Bypass -File `"$PSCommandPath`""
    return
}

function Find-Sysmon {
    $command = Get-Command sysmon.exe -ErrorAction SilentlyContinue
    if ($command) { return $command.Source }
    Get-ChildItem "$env:windir\System32\sysmon.exe", "$env:windir\System32\Sysmon\sysmon.exe" -ErrorAction SilentlyContinue |
        Select-Object -First 1 -ExpandProperty FullName
}

Start-Transcript (Join-Path $PSScriptRoot "setup-sysmon.log") | Out-Null
try {
    if (Get-Service "sysmon*" -ErrorAction SilentlyContinue | Where-Object Status -eq "Running") {
        Write-Host "Sysmon is already installed and running."
        return
    }

    $feature = Get-WindowsOptionalFeature -Online -FeatureName Sysmon
    if (-not $feature) { throw "This Windows version does not include Sysmon." }
    if ($feature.State -ne "Enabled") {
        Write-Host "Turning on Sysmon in Windows. This can take a few minutes..."
        $result = Enable-WindowsOptionalFeature -Online -FeatureName Sysmon -All -NoRestart
        if ($result.RestartNeeded) {
            Write-Host "Restart the computer, then run this script again."
            return
        }
    }

    $sysmon = Find-Sysmon
    if (-not $sysmon) { throw "Sysmon is turned on, but sysmon.exe was not found. Restart the computer and run this script again." }
    Write-Host "Starting $sysmon"
    & $sysmon -i (Join-Path $PSScriptRoot "sysmon.xml") | Out-Host
    Write-Host "Sysmon finished with code $LASTEXITCODE."

    Start-Sleep -Seconds 3
    $log = Get-WinEvent -ListLog "Microsoft-Windows-Sysmon/Operational" -ErrorAction SilentlyContinue
    if ((Get-Service "sysmon*" -ErrorAction SilentlyContinue | Where-Object Status -eq "Running") -and $log) {
        Write-Host "Done. Sysmon is running. Close the platform's server window and run start.ps1 again."
    } else {
        throw "Sysmon did not start. The messages above say why."
    }
} catch {
    Write-Host "Setup failed: $($_.Exception.Message)" -ForegroundColor Red
} finally {
    Stop-Transcript | Out-Null
}
