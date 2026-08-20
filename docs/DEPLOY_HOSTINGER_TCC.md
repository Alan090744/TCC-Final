# Deploy Hostinger TCC - CPS Academy

Este guia prepara o projeto para subir na internet sem quebrar frontend, backend e banco.

## Arquitetura recomendada para apresentacao

```text
Dominio com HTTPS
  -> VPS Hostinger com Docker
      -> frontend
      -> backend PHP com Nginx + PHP-FPM
      -> MySQL no Docker ou banco MySQL gerenciado
      -> volume privado dos videos criptografados
```

Para TCC com varias pessoas acessando no celular, use pelo menos uma VPS com folga de RAM/CPU. O banco pode ficar no Docker para apresentacao, mas banco gerenciado fica melhor se o site for continuar online depois.

## Videos de 15 minutos

Para evitar travamento:

- Suba os videos principais antes da apresentacao.
- Use 720p.
- Comprima os arquivos.
- Evite arquivo acima de 160 MB.
- Durante a apresentacao, demonstre upload com um video curto.
- O backend ja suporta `Range`/HTTP 206 para o player avancar e voltar sem baixar tudo de uma vez.
- Videos novos usam criptografia por blocos para responder Range sem descriptografar o arquivo inteiro.
- Se muita gente for assistir ao mesmo tempo, considere Cloudflare R2/Stream no futuro.

O container PHP foi ajustado para:

```text
upload_max_filesize=160M
post_max_size=180M
memory_limit=256M
max_execution_time=300
max_input_time=300
```

## Arquivos de producao

- `.env.production.example`: modelo de variaveis da VPS.
- `.env.production`: arquivo real da VPS, nao deve ir ao GitHub.
- `docker-compose.prod.yml`: Compose de producao.
- `docker/php/uploads.ini`: limites PHP para upload.
- `php/storage/app-local.key`: chave local gerada automaticamente apenas para Docker/desenvolvimento; nao substitui a chave de producao.

## Subir em producao com banco gerenciado

Na VPS:

```bash
git clone https://github.com/Alan090744/TCC-Final.git
cd TCC-Final
cp .env.production.example .env.production
nano .env.production
docker compose --env-file .env.production -f docker-compose.prod.yml up --build -d
docker compose --env-file .env.production -f docker-compose.prod.yml ps
```

No `.env.production`, configure:

```text
DB_MANAGED=true
DB_HOST=host-do-banco
DB_PORT=3306
DB_DATABASE=nome-do-banco
DB_USERNAME=usuario-do-banco
DB_PASSWORD=senha-do-banco
SEED_DEMO_USERS=false
APP_ENCRYPTION_KEY=base64:chave-nova
FRONTEND_ORIGINS=https://seudominio.com.br
BACKEND_PUBLIC_URL=https://api.seudominio.com.br
```

## Subir em producao simples com MySQL no Docker

Para apresentacao, se quiser manter MySQL no proprio Docker:

1. Copie `.env.production.example` para `.env.production`.
2. Use `DB_MANAGED=false`.
3. Use `DB_HOST=mysql`.
4. Configure senhas fortes.
5. Rode com o perfil `local-db`:

```bash
docker compose --env-file .env.production -f docker-compose.prod.yml --profile local-db up --build -d
```

Nesse modo, o MySQL fica em container e nao deve publicar porta 3306 para a internet.

## Gerar chave de criptografia

No PowerShell:

```powershell
[Convert]::ToBase64String((1..32 | ForEach-Object { Get-Random -Max 256 }))
```

Coloque no `.env.production` assim:

```text
APP_ENCRYPTION_KEY=base64:VALOR_GERADO
```

Guarde essa chave fora do GitHub. Se perder, os dados e videos criptografados nao poderao ser recuperados. Em producao, o backend nao deve depender da chave local gerada automaticamente em desenvolvimento.

## Backup antes da apresentacao

Banco com MySQL no Docker:

```bash
docker compose --env-file .env.production -f docker-compose.prod.yml exec mysql mysqldump -u root -p cps_academy > backup-cps.sql
```

Storage privado dos videos:

```bash
docker run --rm -v tcc-final_php_private_storage:/data -v "$PWD":/backup alpine tar czf /backup/videos-storage-backup.tar.gz -C /data .
```

## Checklist de validacao

Na VPS:

```bash
docker compose --env-file .env.production -f docker-compose.prod.yml ps
docker compose --env-file .env.production -f docker-compose.prod.yml logs --tail=100 backend
```

No computador local, apontando para a API/Frontend reais:

```powershell
$env:CPS_API_BASE="https://api.seudominio.com.br/api/v1"
$env:CPS_FRONTEND_URL="https://seudominio.com.br/html/site.html"
npm.cmd run verify:flows
npm.cmd run benchmark:api -- --users 1000 --duration 20 --ramp 8
```

## Pontos que ainda merecem evolucao

- Usar Nginx/Traefik com HTTPS na VPS.
- Configurar Cloudflare no dominio.
- Usar object storage para videos se muitos usuarios assistirem simultaneamente.
- Enviar os backups gerados por `scripts/backup-mysql.ps1` ou `scripts/backup-mysql.sh` para storage externo.
- Instalar/configurar `clamscan` ou outro scanner se `MALWARE_SCAN_ENABLED=true`.
