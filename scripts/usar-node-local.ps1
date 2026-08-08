$ErrorActionPreference = "Stop"

$ScriptsDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$Root = Split-Path -Parent $ScriptsDir
$LocalNode = Join-Path $Root "tools\node"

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

$PathEntries = @()

if (Test-Path -LiteralPath $LocalNode) {
    $PathEntries += $LocalNode
}

$CurrentPath = Get-CurrentProcessPath

if (-not [string]::IsNullOrWhiteSpace($CurrentPath)) {
    $PathEntries += $CurrentPath
}

Set-CleanProcessPath -Value ($PathEntries -join ";")

$ComSpec = [Environment]::GetEnvironmentVariable("ComSpec", "Process")

if ([string]::IsNullOrWhiteSpace($ComSpec)) {
    $ComSpec = "cmd.exe"
}

& $ComSpec /k "echo Node local ativo: & node -v & echo npm local ativo: & npm -v"
