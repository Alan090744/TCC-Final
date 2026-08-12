# CPS Academy

Projeto web da CPS Academy com frontend estatico, backend PHP + MySQL, Docker Compose, criptografia de dados sensiveis e validacao dupla de entradas no frontend e no backend.

## Estado atual do projeto

- Frontend estatico servido na porta `5520`.
- Backend PHP/MySQL servido na porta `8020`.
- MySQL local rodando dentro do Docker, sem publicar a porta `3306` para o usuario.
- Backend antigo em Python/Django removido; o projeto agora tem um unico backend principal em PHP.
- Dados sensiveis, textos internos e videos enviados por professores protegidos por criptografia no backend.
- Login com tokens, limite de tentativas e validade configuravel.
- Validacao dupla contra entradas maliciosas: o navegador valida antes de enviar e o PHP valida de novo antes de gravar.
- Documentacao tecnica principal em `ANALISE_DETALHADA_PROJETO.md`.
- Guia de codigo limpo e manutencao em `BOAS_PRATICAS_CODIGO.md`.
- Guia de deploy para apresentacao em `DEPLOY_HOSTINGER_TCC.md`.
- Auditoria pre-hospedagem em `AUDITORIA_PRE_HOSPEDAGEM.md`.
- Padrao de mensagens Git em `docs/CONVENTIONAL_COMMITS.md`.

## Rodar com Docker

Este e o caminho recomendado. Ele sobe frontend, backend PHP, MySQL e a rede interna do Docker com um comando.

Requisitos:

- Docker Desktop instalado e aberto.

### Maquina nova ou outro membro do grupo

Quem baixar o projeto do GitHub **nao precisa** receber `php/.env` nem a pasta `tools/` para rodar com Docker.

Motivo:

- `docker-compose.yml` ja contem as variaveis locais necessarias para o ambiente de TCC/desenvolvimento.
- O backend PHP carrega as configuracoes do Docker por variaveis de ambiente.
- O MySQL sobe em container proprio e cria o banco `cps_academy`.
- A imagem PHP e a imagem Node sao baixadas pelo Docker; por isso a pasta `tools/` nao e necessaria.
- O backend prepara tabelas e usuarios demo automaticamente ao iniciar.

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
DEPLOY_HOSTINGER_TCC.md
```

O projeto agora tem:

- `.env.production.example` para variaveis reais da VPS.
- `docker-compose.prod.yml` para producao.
- `DB_MANAGED=true` para conectar em banco MySQL independente sem tentar criar usuario root.
- `DB_MANAGED=false` com perfil `local-db` para usar MySQL no Docker em uma VPS de apresentacao.
- Limites PHP ajustados para upload de video de demonstracao em `docker/php/uploads.ini`.

## Seguranca e auditoria

O projeto tem um relatorio de seguranca em `SEGURANCA_AUDITORIA.md` e um tester automatico:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts\security-audit.ps1
```

Nota atual da auditoria: **78% / 100%**.

Observacao importante: a chave `APP_ENCRYPTION_KEY` do repositorio e apenas para ambiente local/TCC. Em producao, gere outra chave e configure como segredo fora do GitHub.

### Validacao dupla de entradas

Foi adicionada uma camada central em `js/validation.js` para validar dados no navegador antes de enviar para a API. Ela e usada em login, perfil, duvidas do aluno, respostas de professor, publicacao de aula, legendas, avaliacao, upload de video e avatar.

O backend em `php/app.php` tambem valida tudo novamente antes de gravar no MySQL. Isso e importante porque o frontend ajuda o usuario, mas nao pode ser tratado como barreira unica de seguranca.

Controles atuais:

- Bloqueio de marcacoes perigosas como `<script>`, `iframe`, `svg`, atributos `onerror=`, `javascript:` e `data:text/html`.
- Limites de tamanho em campos de texto, legendas, feedbacks, URLs, senhas e uploads.
- Validacao de e-mail, nome, nota, URL, imagem e video.
- Uso de PDO com prepared statements no backend para proteger contra SQL Injection.
- Dados sensiveis criptografados antes de serem gravados.

Nao foi criado bloqueio simples contra palavras como `SELECT`, `DROP` ou `INSERT`, porque a plataforma ensina tecnologia e alunos podem perguntar sobre SQL. A protecao correta contra SQL Injection fica no backend com prepared statements.

### Teste de fluxos reais do usuario

Com o Docker ligado, rode:

```powershell
npm.cmd run verify:flows
```

Esse teste entra como professor e aluno, publica uma videoaula com upload, confirma que o video fica protegido por rota autenticada, registra progresso do aluno, abre uma duvida, responde como professor, salva nota/feedback e confirma que aluno e professor conseguem consultar os dados gravados no MySQL.

## Boas praticas de programacao

As regras de manutencao e codigo limpo ficam em `BOAS_PRATICAS_CODIGO.md`.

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
npm.cmd run verify:flows
```
