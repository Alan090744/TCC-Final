# Deploy de teste no Railway

Este roteiro e para publicar o projeto temporariamente no Railway com URL publica, sem usar `localhost`.

## Estrutura recomendada

Crie um projeto no Railway com tres servicos:

- `mysql`: banco MySQL criado pelo template oficial do Railway.
- `backend`: servico Docker usando `docker/php/Dockerfile`.
- `frontend`: servico Docker usando `docker/frontend/Dockerfile`.

O `docker compose` continua sendo usado para desenvolvimento local. No Railway, os servicos precisam ficar separados.

## Backend

Configure o servico `backend` com:

- Source: repositorio do GitHub.
- Dockerfile path: `docker/php/Dockerfile`.
- Public Networking: gerar dominio publico.
- Volume: montar em `/app/php/storage` para manter videos enviados.

Variaveis do backend:

```env
APP_ENV=production
APP_ENCRYPTION_KEY=gere_uma_chave_forte_fora_do_git
FRONTEND_ORIGINS=https://URL_PUBLICA_DO_FRONTEND
BACKEND_PUBLIC_URL=https://URL_PUBLICA_DO_BACKEND
DB_MANAGED=true
DB_HOST=${{ mysql.MYSQLHOST }}
DB_PORT=${{ mysql.MYSQLPORT }}
DB_DATABASE=${{ mysql.MYSQLDATABASE }}
DB_USERNAME=${{ mysql.MYSQLUSER }}
DB_PASSWORD=${{ mysql.MYSQLPASSWORD }}
DB_PERSISTENT_CONNECTIONS=true
SEED_DEMO_USERS=true
SEED_STUDENT_PASSWORD=2026
SEED_TEACHER_PASSWORD=etec2026
AUTH_TOKEN_TTL_SECONDS=28800
LOGIN_RATE_LIMIT_MAX_ATTEMPTS=5
LOGIN_RATE_LIMIT_WINDOW_SECONDS=900
MAX_VIDEO_UPLOAD_BYTES=167772160
MALWARE_SCAN_ENABLED=false
REQUIRE_VIDEO_DIMENSION_CHECK=true
VIDEO_ASPECT_RATIO_MIN=1.3
VIDEO_ASPECT_RATIO_MAX=2.4
ALLOW_EXTERNAL_VIDEO_URLS=false
```

## Frontend

Configure o servico `frontend` com:

- Source: mesmo repositorio do GitHub.
- Dockerfile path: `docker/frontend/Dockerfile`.
- Public Networking: gerar dominio publico.

Variaveis do frontend:

```env
FRONTEND_HOST=0.0.0.0
CPS_API_BASE=https://URL_PUBLICA_DO_BACKEND/api/v1
```

## Ordem correta

1. Criar o MySQL.
2. Criar o backend e ligar as variaveis do MySQL.
3. Gerar a URL publica do backend.
4. Criar o frontend.
5. Colocar `CPS_API_BASE` no frontend apontando para o backend.
6. Atualizar `FRONTEND_ORIGINS` no backend apontando para a URL publica do frontend.
7. Fazer redeploy dos dois servicos.

## Teste rapido

Depois do deploy, abra:

```text
https://URL_PUBLICA_DO_FRONTEND/html/site.html
```

Contas de demonstracao:

- Aluno: `aluno.cps@etec.sp.gov.br` / `2026`
- Professor: `professor.cps@etec.sp.gov.br` / `etec2026`

## Observacoes

- O banco e os videos ficam no Railway, nao no navegador do usuario.
- Videos enviados precisam de volume persistente no backend.
- Para tirar do ar depois do teste, pause ou delete os servicos no Railway.
