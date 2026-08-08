$ErrorActionPreference = "Stop"

$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$LocalNode = Join-Path $Root "tools\node"
$LocalNodeExe = Join-Path $LocalNode "node.exe"
$BackendDir = Join-Path $Root "backend"

function Get-CurrentProcessPath {
    $ProcessPath = [Environment]::GetEnvironmentVariable("Path", "Process")

    if ([string]::IsNullOrWhiteSpace($ProcessPath)) {
        $ProcessPath = [Environment]::GetEnvironmentVariable("PATH", "Process")
    }

    return $ProcessPath
}

function Set-CleanProcessPath {
    param([string] $Value)

    [Environment]::SetEnvironmentVariable("Path", $null, "Process")
    [Environment]::SetEnvironmentVariable("PATH", $null, "Process")
    [Environment]::SetEnvironmentVariable("Path", $Value, "Process")
}

function Start-CpsConsole {
    param(
        [string] $Title,
        [string] $WorkingDirectory,
        [string] $Command
    )

    $ComSpec = [Environment]::GetEnvironmentVariable("ComSpec", "Process")

    if ([string]::IsNullOrWhiteSpace($ComSpec)) {
        $ComSpec = "cmd.exe"
    }

    $Info = [System.Diagnostics.ProcessStartInfo]::new()
    $Info.FileName = $ComSpec
    $Info.Arguments = "/k `"title $Title && $Command`""
    $Info.WorkingDirectory = $WorkingDirectory
    $Info.UseShellExecute = $true
    $Info.WindowStyle = [System.Diagnostics.ProcessWindowStyle]::Normal

    [System.Diagnostics.Process]::Start($Info) | Out-Null
}

function Test-CommandAvailable {
    param([string] $Command)

    $ComSpec = [Environment]::GetEnvironmentVariable("ComSpec", "Process")

    if ([string]::IsNullOrWhiteSpace($ComSpec)) {
        $ComSpec = "cmd.exe"
    }

    $Info = [System.Diagnostics.ProcessStartInfo]::new()
    $Info.FileName = $ComSpec
    $Info.Arguments = "/c where $Command >nul 2>nul"
    $Info.UseShellExecute = $false
    $Info.CreateNoWindow = $true

    $Process = [System.Diagnostics.Process]::Start($Info)
    $Process.WaitForExit()

    return $Process.ExitCode -eq 0
}

function Test-LocalPortInUse {
    param([int] $Port)

    $Client = [System.Net.Sockets.TcpClient]::new()

    try {
        $Result = $Client.BeginConnect("127.0.0.1", $Port, $null, $null)
        $Connected = $Result.AsyncWaitHandle.WaitOne(250)

        if (-not $Connected) {
            return $false
        }

        $Client.EndConnect($Result)
        return $true
    } catch {
        return $false
    } finally {
        $Client.Close()
    }
}

$PathEntries = @()

if (Test-Path -LiteralPath $LocalNode) {
    $PathEntries += $LocalNode
}

$CurrentPath = Get-CurrentProcessPath

if (-not [string]::IsNullOrWhiteSpace($CurrentPath)) {
    $PathEntries += $CurrentPath
}

Set-CleanProcessPath -Value ($PathEntries -join ";")

$BusyPorts = @(8020, 5520) | Where-Object { Test-LocalPortInUse -Port $_ }

if ($BusyPorts.Count -gt 0) {
    Write-Warning "As portas $($BusyPorts -join ', ') ja estao em uso."
    Write-Host "Feche as janelas antigas do backend/frontend antes de iniciar de novo."
    exit 1
}

$NodeCommand = if (Test-Path -LiteralPath $LocalNodeExe) {
    "tools\node\node.exe"
} elseif (Test-CommandAvailable -Command "node.exe") {
    "node.exe"
} else {
    Write-Error "Node.js nao encontrado. Instale o Node local em tools\node antes de subir o frontend."
    exit 1
}

$FrontendCommand = "$NodeCommand scripts\secure-static-server.js"

Start-CpsConsole -Title "CPS Academy API" -WorkingDirectory $BackendDir -Command ".venv\Scripts\python.exe manage.py runserver 127.0.0.1:8020 --noreload"
Start-CpsConsole -Title "CPS Academy Site" -WorkingDirectory $Root -Command $FrontendCommand

Write-Host "Projeto iniciando..."
Write-Host "Frontend: http://127.0.0.1:5520/html/site.html"
Write-Host "Backend:  http://127.0.0.1:8020/api/v1/"
