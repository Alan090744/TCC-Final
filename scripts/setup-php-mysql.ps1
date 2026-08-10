$ErrorActionPreference = "Stop"

$Root = Split-Path -Parent $PSScriptRoot
$PhpDir = Join-Path $Root "php"
$PhpEnv = Join-Path $PhpDir ".env"
$PhpEnvExample = Join-Path $PhpDir ".env.example"
$PhpExe = "php.exe"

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

if (-not (Test-MySqlPort)) {
    throw "MySQL nao esta ouvindo na porta 3306. Use Docker ou inicie um MySQL local antes de rodar este setup."
}

Write-Host "Preparando banco, tabelas e usuarios demo..."
& $PhpExe (Join-Path $PhpDir "setup-database.php")
