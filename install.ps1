# Install Node.js to C:\nodejs to avoid issues with spaces in user profile path (e.g. PM2 not finding Node).
# Ensure we run from the script's directory (critical when "Run with PowerShell" from Explorer)
Set-Location $PSScriptRoot

# Space-free paths: avoids PM2/node resolution failures when user profile contains spaces (e.g. RSUD Sidoarjo)
$NodeInstallDir = "C:\nodejs"
$NpmGlobalDir = "C:\nodejs\npm-global"
$Pm2HomeDir = "C:\pm2home"

# Require Administrator for Node install and PATH/PM2_HOME changes
$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $isAdmin) {
    Write-Error "This script must be run as Administrator. Right-click and select 'Run as administrator'."
    exit 1
}

# Define the Node.js LTS version
$nodeVersion = "20.14.0"
$nodeLtsUrl64 = "https://nodejs.org/dist/v$nodeVersion/node-v$nodeVersion-x64.msi"
$nodeLtsUrl32 = "https://nodejs.org/dist/v$nodeVersion/node-v$nodeVersion-x86.msi"

# Determine if the system is 64-bit or 32-bit
$is64Bit = [Environment]::Is64BitOperatingSystem
$nodeLtsUrl = if ($is64Bit) { $nodeLtsUrl64 } else { $nodeLtsUrl32 }

# Refresh env variables in the current session (merge User and Machine PATH)
function Refresh-Env-Vars {
    $machinePath = [System.Environment]::GetEnvironmentVariable("PATH", [System.EnvironmentVariableTarget]::Machine)
    $userPath = [System.Environment]::GetEnvironmentVariable("PATH", [System.EnvironmentVariableTarget]::User)
    $env:PATH = "$machinePath;$userPath"
    $env:PM2_HOME = [System.Environment]::GetEnvironmentVariable("PM2_HOME", [System.EnvironmentVariableTarget]::Machine)
    if (-not $env:PM2_HOME) { $env:PM2_HOME = $Pm2HomeDir }
}

# Clean PATH of space-containing profile entries and ensure Node paths are present
function Update-NodePath {
    $machinePath = [System.Environment]::GetEnvironmentVariable("PATH", [System.EnvironmentVariableTarget]::Machine)
    if (-not $machinePath) { $machinePath = "" }
    $machineEntries = $machinePath -split ";" | Where-Object { $_.Trim() } | Where-Object { $_ -notmatch "RSUD Sidoarjo" }
    $required = @($NodeInstallDir, "$NodeInstallDir\node_modules\npm\bin", $NpmGlobalDir)
    $unique = [System.Collections.ArrayList]::new()
    foreach ($p in ($required + $machineEntries)) {
        $normalized = $p.Trim().TrimEnd("\")
        if ($normalized -and $unique -notcontains $normalized) {
            [void]$unique.Add($normalized)
        }
    }
    [System.Environment]::SetEnvironmentVariable("PATH", ($unique -join ";").TrimEnd(";"), [System.EnvironmentVariableTarget]::Machine)

    $userPath = [System.Environment]::GetEnvironmentVariable("PATH", [System.EnvironmentVariableTarget]::User)
    if ($userPath) {
        $userEntries = $userPath -split ";" | Where-Object { $_.Trim() } | Where-Object { $_ -notmatch "RSUD Sidoarjo" }
        [System.Environment]::SetEnvironmentVariable("PATH", ($userEntries -join ";").TrimEnd(";"), [System.EnvironmentVariableTarget]::User)
    }
}

# Function to check if Node.js is installed (and in our space-free path)
function Check-Nodejs {
    try {
        $nodeExe = Get-Command node -ErrorAction SilentlyContinue
        if ($nodeExe -and $nodeExe.Source -like "$NodeInstallDir\*") {
            node -v | Out-Null
            return $true
        }
        return $false
    } catch {
        return $false
    }
}

# Function to get the current Node.js version (from our path)
function Get-NodejsVersion {
    $nodeExe = Get-Command node -ErrorAction SilentlyContinue
    if (-not $nodeExe -or $nodeExe.Source -notlike "$NodeInstallDir\*") { return $null }
    $version = node -v 2>$null
    if ($version) { return $version.TrimStart("v") }
    return $null
}

# Function to install Node.js to C:\nodejs
function Install-Nodejs {
    $arch = if ($is64Bit) { 'x64' } else { 'x86' }
    $installerPath = "$env:TEMP\node-v$nodeVersion-$arch.msi"
    if (-Not (Test-Path $installerPath)) {
        Invoke-WebRequest -Uri $nodeLtsUrl -OutFile $installerPath
    }
    $installArgs = @("/i", $installerPath, "/passive", "/norestart", "INSTALLDIR=$NodeInstallDir")
    Start-Process msiexec.exe -ArgumentList $installArgs -Wait
    Update-NodePath
    Refresh-Env-Vars
}

# Function to uninstall Node.js using ProductCode from registry
function Uninstall-Nodejs {
    $uninstallPaths = @(
        "HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*",
        "HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*"
    )
    foreach ($path in $uninstallPaths) {
        Get-ChildItem $path -ErrorAction SilentlyContinue | ForEach-Object {
            $prop = Get-ItemProperty $_.PSPath -ErrorAction SilentlyContinue
            if ($prop -and $prop.DisplayName -like "Node.js*") {
                $productCode = $prop.PSChildName
                if ($productCode -match '^\{[0-9A-Fa-f-]+\}$') {
                    Start-Process msiexec.exe -ArgumentList "/x", $productCode, "/passive", "/norestart" -Wait
                    return
                }
            }
        }
    }
}

# Check if Node.js is installed (at our path) and install/upgrade as needed
if (Check-Nodejs) {
    $currentVersion = Get-NodejsVersion
    if ($currentVersion -lt $nodeVersion) {
        Write-Output "Current Node.js version is $currentVersion. Upgrading to $nodeVersion."
        Uninstall-Nodejs
        Install-Nodejs
    } else {
        Write-Output "Node.js is already at version $currentVersion at $NodeInstallDir."
        Update-NodePath
        Refresh-Env-Vars
    }
} else {
    Write-Output "Node.js is not installed at $NodeInstallDir. Installing version $nodeVersion."
    Uninstall-Nodejs
    Install-Nodejs
}

# Set npm global prefix and PM2_HOME before global install
[System.Environment]::SetEnvironmentVariable("PM2_HOME", $Pm2HomeDir, [System.EnvironmentVariableTarget]::Machine)
$env:PM2_HOME = $Pm2HomeDir
& "$NodeInstallDir\npm.cmd" config set prefix $NpmGlobalDir
Update-NodePath
Refresh-Env-Vars

# Install dependencies (including dev for tsx so PM2 can run TypeScript)
npm install

# Install pm2 globally (to C:\nodejs\npm-global)
npm install pm2@latest -g

Refresh-Env-Vars

if (-not (Test-Path -Path .env)) {
    Move-Item -Path .env.example -Destination .env
}

# Run pm2 command (use absolute path for --env-file so PM2 child resolves it correctly)
$envFile = Join-Path $PSScriptRoot ".env"
$pm2Cmd = Join-Path $NpmGlobalDir "pm2.cmd"
$tsxPath = Join-Path $PSScriptRoot "node_modules\.bin\tsx.cmd"
& $pm2Cmd start (Join-Path $PSScriptRoot "index.ts") --name siregi-bot --interpreter $tsxPath --node-args="--env-file=$envFile"

# Save process list
& $pm2Cmd save --force

# Create pm2-startup.bat file using explicit PM2 path (avoids PATH/space issues at login)
$batFilePath = "$env:TEMP\pm2-startup.bat"
$pm2Path = "$NpmGlobalDir\pm2.cmd"
$batFileContent = "@echo off`r`n`"$pm2Path`" resurrect`r`nexit"
$batFileContent | Set-Content -Path $batFilePath

# Move the batch file to the Startup folder
$startupFolder = [System.Environment]::GetFolderPath('Startup')
Move-Item -Path $batFilePath -Destination $startupFolder -Force

Write-Output "Setup completed."
Read-Host -Prompt "Press Enter to close this window"
