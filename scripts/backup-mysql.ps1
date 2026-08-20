$ErrorActionPreference = "Stop"

$Root = Split-Path -Parent $PSScriptRoot
$BackupDir = Join-Path $Root "backups"
$Stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$BackupFile = Join-Path $BackupDir "cps-academy-$Stamp.sql"

New-Item -ItemType Directory -Force -Path $BackupDir | Out-Null

$dump = & docker compose exec -T mysql sh -c 'mysqldump --single-transaction --quick --routines --events -uroot -p"$MYSQL_ROOT_PASSWORD" "$MYSQL_DATABASE"'

if ($LASTEXITCODE -ne 0) {
    throw "Falha ao gerar backup do MySQL pelo Docker Compose."
}

[System.IO.File]::WriteAllText($BackupFile, ($dump -join [Environment]::NewLine), [System.Text.UTF8Encoding]::new($false))
Write-Host "Backup criado em $BackupFile"
