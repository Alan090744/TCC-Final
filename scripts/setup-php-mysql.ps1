$ErrorActionPreference = "Stop"

$Root = Split-Path -Parent $PSScriptRoot
$PhpDir = Join-Path $Root "php"
$PhpEnv = Join-Path $PhpDir ".env"
$PhpEnvExample = Join-Path $PhpDir ".env.example"
$PhpExe = Join-Path $Root "tools\php-8.3.33\php.exe"
$StartMySql = Join-Path $Root "tools\start-mysql.ps1"

if (-not (Test-Path -LiteralPath $PhpExe)) {
    $PhpExe = "php.exe"
}

function Test-MySqlPort {
    $Client = [System.Net.Sockets.TcpClient]::new()

    try {
        $Result = $Client.BeginConnect("127.0.0.1", 3306, $null, $null)
        $Connected = $Result.AsyncWaitHandle.WaitOne(750)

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

if (-not (Test-Path -LiteralPath $PhpEnv) -and (Test-Path -LiteralPath $PhpEnvExample)) {
    Copy-Item -LiteralPath $PhpEnvExample -Destination $PhpEnv
}

if (Test-Path -LiteralPath $StartMySql) {
    if (-not (Test-MySqlPort)) {
        Write-Host "MySQL nao esta ativo. Iniciando MySQL local..."
        & powershell.exe -NoProfile -ExecutionPolicy Bypass -File $StartMySql
    } else {
        Write-Host "MySQL ja esta ativo em 127.0.0.1:3306."
    }
} elseif (-not (Test-MySqlPort)) {
    throw "MySQL nao esta ouvindo na porta 3306. Inicie o MySQL local antes de rodar este setup."
}

Write-Host "Preparando banco, tabelas e usuarios demo..."
& $PhpExe (Join-Path $PhpDir "setup-database.php")
