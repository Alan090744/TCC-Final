# CPS Academy

Projeto web da CPS Academy com frontend estatico, backend PHP + MySQL, Docker Compose, criptografia de dados sensiveis e validacao dupla de entradas no frontend e no backend.

## Estado atual do projeto

- Frontend estatico servido na porta `5520`.
- Backend PHP/MySQL com Nginx + PHP-FPM servido na porta `8020`.
- MySQL local rodando dentro do Docker, sem publicar a porta `3306` para o usuario.
- Backend antigo em Python/Django removido; o projeto agora tem um unico backend principal em PHP.
- Dados sensiveis, textos internos e videos enviados por professores protegidos por criptografia no backend.
- Login com tokens, limite de tentativas e validade configuravel.
- Validacao dupla contra entradas maliciosas: o navegador valida antes de enviar e o PHP valida de novo antes de gravar.
- Documentacao tecnica principal em `docs/ANALISE_DETALHADA_PROJETO.md`.
- Guia de codigo limpo e manutencao em `docs/BOAS_PRATICAS_CODIGO.md`.
- Guia de deploy para apresentacao em `docs/DEPLOY_HOSTINGER_TCC.md`.
- Auditoria pre-hospedagem em `docs/AUDITORIA_PRE_HOSPEDAGEM.md`.
- Relatorio de seguranca em `docs/SEGURANCA_AUDITORIA.md`.
- Benchmark e stress da API em `docs/BENCHMARK_API.md`.
- Padrao de mensagens Git em `docs/CONVENTIONAL_COMMITS.md`.
- Referencias oficiais e boas praticas em `docs/REFERENCIAS_OFICIAIS.md`.

## Rodar com Docker

Este e o caminho recomendado. Ele sobe frontend, backend PHP, MySQL e a rede interna do Docker com um comando.

Requisitos:

- Docker Desktop instalado e aberto.

### Maquina nova ou outro membro do grupo

Quem baixar o projeto do GitHub **nao precisa** receber `php/.env` nem a pasta `tools/` para rodar com Docker.

Motivo:

- `docker-compose.yml` ja contem as variaveis locais nao sensiveis para o ambiente de TCC/desenvolvimento.
- A chave local de criptografia e gerada automaticamente em `php/storage/app-local.key`, dentro do volume Docker, e nao vai para o GitHub.
- O backend PHP carrega as configuracoes do Docker por variaveis de ambiente.
- O backend roda com Nginx, PHP-FPM, OPcache e conexoes PDO persistentes no container.
- O MySQL sobe em container proprio e cria o banco `cps_academy`.
- A imagem PHP e a imagem Node sao baixadas pelo Docker; por isso a pasta `tools/` nao e necessaria.
- O backend prepara tabelas e usuarios demo automaticamente ao iniciar.

Se a maquina ja tinha dados criptografados de uma versao antiga, preserve a mesma `APP_ENCRYPTION_KEY` em um arquivo `.env` local antes de subir. Em maquina nova, deixe sem `.env`: o backend gera uma chave local automaticamente.

Em uma maquina nova, o passo a passo e:

```powershell
git clone https://github.com/Alan090744/TCC-Final.git
cd TCC-Final
docker compose up --build -d
```

Na raiz do projeto:

```powershell
docker compose up --build
```

Para rodar em segundo plano:

```powershell
docker compose up --build -d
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

## Hospedagem para TCC

Para subir na internet sem quebrar frontend, backend e banco, use o guia:

```text
docs/DEPLOY_HOSTINGER_TCC.md
```

O projeto agora tem:

- `.env.production.example` para variaveis reais da VPS.
- `docker-compose.prod.yml` para producao.
- `DB_MANAGED=true` para conectar em banco MySQL independente sem tentar criar usuario root.
- `DB_MANAGED=false` com perfil `local-db` para usar MySQL no Docker em uma VPS de apresentacao.
- `VIDEO_STORAGE_DRIVER=s3` para guardar videos criptografados em Cloudflare R2 ou AWS S3.
- `docs/STORAGE_BANCO_INDEPENDENTE.md` com a arquitetura recomendada para MySQL independente + storage de videos.
- Limites PHP ajustados para upload de video de demonstracao em `docker/php/uploads.ini`.
- HTTPS obrigatorio em producao para proteger login, token e dados em transito.

## Seguranca e auditoria

O projeto tem um relatorio de seguranca em `docs/SEGURANCA_AUDITORIA.md` e um tester automatico:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts\security-audit.ps1
```

Nota atual da auditoria estatica: **100% / 100%** nos controles do repositorio.

Observacao importante: a chave `APP_ENCRYPTION_KEY` nao deve ser enviada ao GitHub. Em local/Docker, o backend gera uma chave em `php/storage/app-local.key`. Em producao, gere outra chave e configure como segredo fora do repositorio.

### Validacao dupla de entradas

Foi adicionada uma camada central em `js/validation.js` para validar dados no navegador antes de enviar para a API. Ela e usada em login, perfil, duvidas do aluno, respostas de professor, publicacao de aula, legendas, avaliacao, upload de video e avatar.

O backend em `php/app.php` tambem valida tudo novamente antes de gravar no MySQL. Isso e importante porque o frontend ajuda o usuario, mas nao pode ser tratado como barreira unica de seguranca.

Controles atuais:

- Bloqueio de marcacoes perigosas como `<script>`, `iframe`, `svg`, atributos `onerror=`, `javascript:` e `data:text/html`.
- Limites de tamanho em campos de texto, legendas, feedbacks, URLs, senhas e uploads.
- Validacao de e-mail, nome, nota, URL, imagem e video.
- Uso de PDO com prepared statements no backend para proteger contra SQL Injection.
- Dados sensiveis criptografados antes de serem gravados.
- Sessao por cookie `HttpOnly`/`SameSite`, sem token salvo no `localStorage`.
- Backup MySQL disponivel em `scripts/backup-mysql.ps1` e `scripts/backup-mysql.sh`.

Nao foi criado bloqueio simples contra palavras como `SELECT`, `DROP` ou `INSERT`, porque a plataforma ensina tecnologia e alunos podem perguntar sobre SQL. A protecao correta contra SQL Injection fica no backend com prepared statements.

### Teste de conectividade geral

Com o Docker ligado, rode:

```powershell
npm.cmd run verify:connectivity
```

Esse teste confirma se as paginas principais do frontend respondem, se os arquivos locais de CSS/JS/assets carregam, se o CORS permite a origem do frontend, se o login gera cookie `HttpOnly` sem expor token no JSON e se o backend consegue ler cursos vindos do MySQL.

### Teste de fluxos reais do usuario

Com o Docker ligado, rode:

```powershell
npm.cmd run verify:flows
```

Esse teste entra como professor e aluno, publica uma videoaula com upload, confirma que o video fica protegido por rota autenticada, valida suporte a HTTP Range, registra progresso do aluno, abre uma duvida, responde como professor, salva nota/feedback e confirma que aluno e professor conseguem consultar os dados gravados no MySQL.

### Benchmark e stress da API

Com o Docker ligado, rode:

```powershell
npm.cmd run benchmark:api
```

Por padrao, o script simula 500 usuarios virtuais por 20 segundos, com entrada gradual de 8 segundos. Ele mede cursos, detalhe de curso, sessao autenticada, suporte e video protegido com HTTP Range.

Para um teste mais leve:

```powershell
npm.cmd run benchmark:api -- --users 100 --duration 15
```

Para stress de folga com 1000 usuarios:

```powershell
npm.cmd run benchmark:api -- --users 1000 --duration 20 --ramp 8
```

Para stress completo de apresentacao com aluno/professor usando tudo ao mesmo tempo:

```powershell
npm.cmd run stress:flows -- --users 1000 --duration 20 --ramp 8 --timeout 20000 --think 250
```

No teste local de 19/08/2026, o stress completo passou com 1000 usuarios virtuais, 3193 requests, 100% de sucesso, 0 timeouts e p95 de 14761 ms. Esse resultado deve ser repetido na VPS/hospedagem final antes da apresentacao.

Os resultados do teste local de 500 e 1000 usuarios virtuais ficam documentados em:

```text
docs/BENCHMARK_API.md
```

## Boas praticas de programacao

As regras de manutencao e codigo limpo ficam em `docs/BOAS_PRATICAS_CODIGO.md`.

Resumo das regras principais:

- Backend novo deve ser feito em PHP.
- Toda entrada do usuario deve ser validada no frontend e no backend.
- Toda consulta ao banco com dados do usuario deve usar prepared statements.
- Textos vindos do usuario nao devem entrar direto em `innerHTML`.
- Dados sensiveis devem continuar criptografados.
- Mudancas em login, permissao, upload, video ou banco precisam ser testadas no Docker.

Para apagar o banco local e recriar do zero:

```powershell
docker compose down -v
docker compose up --build
```

## Rodar manualmente sem Docker

Use dois terminais PowerShell.

Requisitos para o modo manual:

- PHP disponivel no `PATH`.
- Node.js disponivel no `PATH`.
- MySQL local ja iniciado na porta `3306`.

O runtime local antigo em `tools/` foi removido da estrutura ativa do projeto. Para evitar conflito de ambiente, prefira Docker quando possivel.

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

Depois de rodar Docker ou `scripts\setup-php-mysql.ps1`, use:

| Perfil | E-mail | Senha |
| --- | --- | --- |
| Aluno | `aluno.cps@etec.sp.gov.br` | `2026` |
| Professor | `professor.cps@etec.sp.gov.br` | `etec2026` |

## Observacao sobre deploy e Git

Arquivos locais como `php\.env`, `tools`, uploads, caches e logs nao devem ser enviados ao GitHub. Eles ficam ignorados para evitar vazamento de configuracao, uploads pesados e conflitos como `Path`/`PATH` em ambientes Windows.

Durante a limpeza do projeto foram removidos instaladores, logs antigos, assets sem uso, pagina de teste local e runtimes locais substituidos pelo Docker. `php\.env` e `tools\mysql-data` foram preservados por seguranca, porque podem conter chave de criptografia e banco local antigo.

Antes de enviar alteracoes ao GitHub, recomenda-se validar:

```powershell
npm.cmd run check:js
npm.cmd run commit:lint -- "feat(escopo): descreva a mudanca"
docker compose up --build -d
docker compose exec -T backend php -l /app/php/app.php
docker compose exec -T backend php -l /app/php/public/index.php
npm.cmd run verify:connectivity
npm.cmd run verify:flows
```
