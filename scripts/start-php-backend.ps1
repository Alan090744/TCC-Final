$ErrorActionPreference = "Stop"

$Root = Split-Path -Parent $PSScriptRoot
$PhpDir = Join-Path $Root "php"
$PhpEnv = Join-Path $PhpDir ".env"
$PhpEnvExample = Join-Path $PhpDir ".env.example"
$PhpExe = Join-Path $Root "tools\php-8.3.33\php.exe"

if (-not (Test-Path -LiteralPath $PhpExe)) {
    $PhpExe = "php.exe"
}

if (-not (Test-Path -LiteralPath $PhpEnv) -and (Test-Path -LiteralPath $PhpEnvExample)) {
    Copy-Item -LiteralPath $PhpEnvExample -Destination $PhpEnv
}

$SetupScript = Join-Path $PSScriptRoot "setup-php-mysql.ps1"
$PublicDir = Join-Path $PhpDir "public"
$Router = Join-Path $PublicDir "index.php"

Write-Host "Preparando banco MySQL do CPS Academy..."
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File $SetupScript

Write-Host ""
Write-Host "Backend PHP/MySQL rodando em:"
Write-Host "http://127.0.0.1:8020/api/docs/"
Write-Host ""
Write-Host "Para parar o backend, pressione CTRL + C nesta janela."

& $PhpExe -S 127.0.0.1:8020 -t $PublicDir $Router
