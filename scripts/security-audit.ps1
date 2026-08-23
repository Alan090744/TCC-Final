$ErrorActionPreference = "Stop"

$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

function Read-ProjectFile($Path) {
    if (-not (Test-Path -LiteralPath $Path)) {
        return ""
    }

    return Get-Content -LiteralPath $Path -Raw
}

$Checks = @(
    @{
        Name = "MySQL nao exposto para o host"
        Weight = 10
        Passed = (Read-ProjectFile "docker-compose.yml") -notmatch "3306\s*:\s*3306"
    },
    @{
        Name = "Chave de criptografia fora do docker-compose.yml"
        Weight = 10
        Passed = (Read-ProjectFile "docker-compose.yml") -notmatch "APP_ENCRYPTION_KEY:\s*base64:" -and (Read-ProjectFile "php\app.php") -match "cps_local_crypto_key"
    },
    @{
        Name = "Criptografia AES-256-GCM no backend"
        Weight = 12
        Passed = (Read-ProjectFile "php\app.php") -match "aes-256-gcm"
    },
    @{
        Name = "Videos em armazenamento privado"
        Weight = 10
        Passed = (Read-ProjectFile "php\app.php") -match "storage/private/videos|private/videos"
    },
    @{
        Name = "Rota autenticada de video"
        Weight = 10
        Passed = (Read-ProjectFile "php\app.php") -match "cps_stream_lesson_video" -and (Read-ProjectFile "php\app.php") -match "cps_require_user" -and (Read-ProjectFile "js\pagina3.js") -match "use-credentials" -and (Read-ProjectFile "js\pagina3.js") -notmatch "access_token"
    },
    @{
        Name = "Streaming de video com HTTP Range"
        Weight = 8
        Passed = (Read-ProjectFile "php\app.php") -match "HTTP_RANGE" -and (Read-ProjectFile "php\app.php") -match "Content-Range" -and (Read-ProjectFile "scripts\verify-user-flows.js") -match "Range"
    },
    @{
        Name = "Tokens com expiracao"
        Weight = 8
        Passed = (Read-ProjectFile "php\app.php") -match "expires_at > NOW"
    },
    @{
        Name = "Rate limit de login"
        Weight = 8
        Passed = (Read-ProjectFile "php\app.php") -match "login_attempts" -and (Read-ProjectFile "php\app.php") -match "Muitas tentativas"
    },
    @{
        Name = "Erros internos nao vazam detalhe ao usuario"
        Weight = 8
        Passed = (Read-ProjectFile "php\app.php") -match "cps_internal_error" -and (Read-ProjectFile "php\app.php") -notmatch "Erro de banco de dados: "
    },
    @{
        Name = "Uploads locais ignorados no Git"
        Weight = 6
        Passed = (Read-ProjectFile ".gitignore") -match "php/storage/" -and (Read-ProjectFile ".gitignore") -match "php/.env"
    },
    @{
        Name = "URLs externas de video desativadas por padrao"
        Weight = 6
        Passed = (Read-ProjectFile "php\.env.example") -match "ALLOW_EXTERNAL_VIDEO_URLS=false"
    },
    @{
        Name = "CSP presente no frontend sem script inline"
        Weight = 6
        Passed = (Read-ProjectFile "scripts\secure-static-server.js") -match "Content-Security-Policy" -and (Read-ProjectFile "scripts\secure-static-server.js") -notmatch "script-src[^`r`n]*unsafe-inline"
    },
    @{
        Name = "VLibras isolado das otimizacoes globais de movimento"
        Weight = 4
        Passed = (Read-ProjectFile "css\performance.css") -match "\[vw\]" -and (Read-ProjectFile "css\accessibility.css") -match "\[vw\]"
    },
    @{
        Name = "Relatorio de auditoria documentado"
        Weight = 6
        Passed = Test-Path -LiteralPath "docs\SEGURANCA_AUDITORIA.md"
    },
    @{
        Name = "HTTPS obrigatorio configurado para producao"
        Weight = 7
        Passed = (Read-ProjectFile "README.md") -match "HTTPS obrigatorio"
    },
    @{
        Name = "Token em cookie HttpOnly"
        Weight = 7
        Passed = (Read-ProjectFile "php\app.php") -match "httponly.+true" -and (Read-ProjectFile "php\app.php") -match "samesite" -and (Read-ProjectFile "js\login.js") -notmatch "apiToken" -and (Read-ProjectFile "js\api.js") -notmatch "Authorization"
    },
    @{
        Name = "Varredura de malware em upload"
        Weight = 7
        Passed = (Read-ProjectFile "php\app.php") -match "cps_scan_uploaded_file" -and (Read-ProjectFile "php\app.php") -match "MALWARE_SCAN_ENABLED" -and (Read-ProjectFile ".env.production.example") -match "MALWARE_SCAN_ENABLED=true"
    },
    @{
        Name = "Backup automatizado do banco"
        Weight = 7
        Passed = (Test-Path -LiteralPath "scripts\backup-mysql.ps1") -and (Test-Path -LiteralPath "scripts\backup-mysql.sh")
    }
)

$Total = 0
$Score = 0

foreach ($Check in $Checks) {
    $Total += [int]$Check.Weight
}

Write-Host "Auditoria de seguranca CPS Academy"
Write-Host ""

foreach ($Check in $Checks) {
    if ($Check.Passed) {
        $Score += $Check.Weight
        Write-Host "[OK]   $($Check.Name)"
    } else {
        Write-Host "[RISCO] $($Check.Name)"
    }
}

$Percent = [Math]::Round(($Score / $Total) * 100)

Write-Host ""
Write-Host "Nota tecnica de seguranca: $Percent%"

if ($Percent -lt 66) {
    Write-Host "Status: ainda inseguro para dados reais."
} elseif ($Percent -lt 81) {
    Write-Host "Status: bom para TCC/local, precisa hardening para producao."
} elseif ($Percent -lt 91) {
    Write-Host "Status: perto de beta fechado, ainda precisa infraestrutura segura."
} else {
    Write-Host "Status: maturidade alta."
}
