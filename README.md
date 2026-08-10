# CPS Academy

Projeto web da CPS Academy com frontend estatico e backend PHP + MySQL.

## Rodar com Docker

Este e o caminho recomendado. Ele sobe frontend, backend PHP e MySQL com um comando.

Requisitos:

- Docker Desktop instalado e aberto.

Na raiz do projeto:

```powershell
docker compose up --build
```

Ou pelo atalho PowerShell:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File subir-docker.ps1
```

Depois acesse:

```text
Frontend: http://127.0.0.1:5520/html/site.html
Backend:  http://127.0.0.1:8020/api/docs/
```

Para parar:

```powershell
docker compose down
```

O banco MySQL local fica salvo no volume Docker `mysql_data`. Isso e gratuito para desenvolvimento local. Voce so precisara pagar algo se depois escolher uma hospedagem externa para o banco.

## Seguranca e auditoria

O projeto tem um relatorio de seguranca em `SEGURANCA_AUDITORIA.md` e um tester automatico:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts\security-audit.ps1
```

Nota atual da auditoria: **78% / 100%**.

Observacao importante: a chave `APP_ENCRYPTION_KEY` do repositorio e apenas para ambiente local/TCC. Em producao, gere outra chave e configure como segredo fora do GitHub.

Para apagar o banco local e recriar do zero:

```powershell
docker compose down -v
docker compose up --build
```

## Rodar manualmente sem Docker

Use dois terminais PowerShell.

### 1. Preparar o backend PHP + MySQL

Na primeira execucao, a partir da raiz do projeto:

```powershell
Copy-Item php\.env.example php\.env
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts\setup-php-mysql.ps1
```

Depois, para subir o backend:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts\start-php-backend.ps1
```

Backend:

```text
http://127.0.0.1:8020/api/docs/
```

### 2. Subir o frontend

Em outro PowerShell, a partir da raiz do projeto:

```powershell
node scripts\secure-static-server.js
```

Frontend:

```text
http://127.0.0.1:5520/html/site.html
```

## Usuarios demo

Depois de rodar `scripts\setup-php-mysql.ps1`, use:

| Perfil | E-mail | Senha |
| --- | --- | --- |
| Aluno | `aluno.cps@etec.sp.gov.br` | `2026` |
| Professor | `professor.cps@etec.sp.gov.br` | `etec2026` |

## Observacao sobre deploy e Git

Arquivos locais como `php\.env`, `backend\.env`, `backend\.venv`, `backend\db.sqlite3`, `tools`, uploads, caches e logs nao devem ser enviados ao GitHub. Eles ficam ignorados para evitar vazamento de configuracao, uploads pesados e conflitos como `Path`/`PATH` em ambientes Windows.
