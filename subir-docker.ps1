$ErrorActionPreference = "Stop"

$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $Root

if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
    throw "Docker nao encontrado. Instale/abra o Docker Desktop antes de rodar este comando."
}

Write-Host "Subindo CPS Academy com Docker..."
Write-Host ""
Write-Host "Frontend: http://127.0.0.1:5520/html/site.html"
Write-Host "Backend:  http://127.0.0.1:8020/api/docs/"
Write-Host ""
Write-Host "Para parar, pressione CTRL + C e depois rode: docker compose down"
Write-Host ""

& docker compose up --build
