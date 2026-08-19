# Auditoria pre-hospedagem - CPS Academy

Data: 2026-08-11

Esta auditoria revisa o projeto atual com foco em hospedagem real ainda neste mes. A analise cruzou a estrutura local com recomendacoes de OWASP, MDN, Docker, PHP e provedores populares de banco MySQL gerenciado.

## Resultado rapido

Status atual: bom para TCC/local, ainda nao pronto para producao real.

Atualizacao de preparacao: o projeto recebeu `DB_MANAGED=true`, `docker-compose.prod.yml`, `.env.production.example`, limites PHP de upload em `docker/php/uploads.ini`, guia `docs/DEPLOY_HOSTINGER_TCC.md`, chave local fora do Git e streaming de video com HTTP Range.

Atualizacao de benchmark em 2026-08-19: foi criado `scripts/benchmark-api.js` e o relatorio `docs/BENCHMARK_API.md`. Antes da otimizacao, a API nao sustentava 500 usuarios no Docker local. Depois da troca para Nginx + PHP-FPM, OPcache, PDO persistente, consultas otimizadas e video criptografado por blocos, o teste local passou com 500 e 1000 usuarios virtuais, ambos com 100% de sucesso e sem timeouts.

Pontos positivos:

- Frontend, backend PHP e MySQL sobem pelo Docker Compose.
- MySQL nao fica publicado para o usuario no host.
- Backend usa PDO com prepared statements.
- Senhas sao salvas com `password_hash`.
- Login tem token com expiracao e limite de tentativas.
- Dados sensiveis e videos enviados por upload sao criptografados em repouso.
- Videos enviados por upload ficam em storage privado e sao servidos por rota autenticada com suporte a HTTP Range.
- Backend atual usa Nginx + PHP-FPM no container, com OPcache habilitado.
- `npm audit --omit=dev` retornou 0 vulnerabilidades.
- `npm.cmd run check:js` passou.
- `docker compose exec -T backend php -l /app/php/app.php` passou.
- `scripts/security-audit.ps1` subiu a nota tecnica para 85% depois da retirada da chave fixa e melhoria de streaming.

## Arquivos e areas revisadas

- `php/app.php`
- `php/setup-database.php`
- `php/public/index.php`
- `docker-compose.yml`
- `docker/php/Dockerfile`
- `docker/php/start.sh`
- `docker/frontend/Dockerfile`
- `scripts/secure-static-server.js`
- `scripts/verify-user-flows.js`
- `scripts/security-audit.ps1`
- `js/api.js`
- `js/login.js`
- `js/account.js`
- `js/session.js`
- `js/pagina2.js`
- `js/pagina3.js`
- `js/professor.js`
- `js/validation.js`
- `js/vlibras-accessibility.js`
- Paginas em `html/`
- Estilos em `css/`
- Documentacao em `README.md`, `docs/BOAS_PRATICAS_CODIGO.md`, `docs/SEGURANCA_AUDITORIA.md`, `database/README.md` e `docs/ANALISE_DETALHADA_PROJETO.md`
- Arquivos ignorados locais: `php/.env` e `tools/`

## Prioridade maxima antes de hospedar

### 1. Banco independente/gerenciado

Problema: o setup atual foi feito para Docker local. Ele tenta conectar como root, criar banco, criar usuario e preparar tabelas:

- `docker/php/start.sh` espera MySQL usando `DB_ROOT_USERNAME`.
- `php/setup-database.php` chama `cps_setup_database()`.
- `cps_setup_database()` tenta criar database, usuario e conceder permissoes.

Em banco MySQL gerenciado, normalmente o provedor ja entrega host, porta, usuario, senha e banco. O projeto nao deve tentar criar usuario root nesse cenario.

Correcao recomendada:

- Criar modo `DB_MANAGED=true`. **Iniciado no codigo.**
- Quando `DB_MANAGED=true`, o setup deve:
  - nao conectar com root;
  - nao executar `CREATE DATABASE`;
  - nao executar `CREATE USER`;
  - nao executar `GRANT`;
  - conectar direto no banco informado por `DB_DATABASE`;
  - criar/atualizar apenas tabelas e indices.
- Adicionar suporte a SSL quando o provedor exigir:
  - `DB_SSL_CA`
  - `DB_SSL_VERIFY=true`

### 2. Segredos fora do repositorio

Problema original: `docker-compose.yml` continha senha local e `APP_ENCRYPTION_KEY` de exemplo. A chave fixa ja foi removida do Compose; as senhas locais do MySQL continuam apenas para ambiente local/TCC.

Correcao recomendada:

- Usar variaveis/segredos do provedor:
  - `APP_ENCRYPTION_KEY`
  - `DB_HOST`
  - `DB_PORT`
  - `DB_DATABASE`
  - `DB_USERNAME`
  - `DB_PASSWORD`
  - `SEED_STUDENT_PASSWORD`
  - `SEED_TEACHER_PASSWORD`
- Gerar nova `APP_ENCRYPTION_KEY` para producao e guardar fora do GitHub.
- Nunca perder essa chave: se ela for perdida, dados e videos criptografados nao podem ser recuperados.

### 3. Usuarios demo em producao

Problema: o backend cria/atualiza aluno e professor demo com senhas conhecidas:

- aluno: `2026`
- professor: `etec2026`

Correcao recomendada:

- Criar `SEED_DEMO_USERS=false` para producao.
- Se precisar criar usuario professor inicial, fazer por script administrativo separado.
- Nunca subir em producao com as senhas demo.

### 4. Upload de video maior que 2 MB

Problema tecnico encontrado no container:

```text
upload_max_filesize => 2M
post_max_size => 8M
memory_limit => 128M
```

Mas o projeto configura:

```text
MAX_VIDEO_UPLOAD_BYTES=209715200
```

Ou seja: o app diz aceitar 200 MB, mas o PHP do container so aceita upload de 2 MB e ainda tem memoria de 128 MB.

Outro problema: `cps_encrypt_file()` usa `file_get_contents()` e carrega o video inteiro na memoria antes de criptografar. Para videos grandes, isso pode quebrar mesmo se `upload_max_filesize` for aumentado.

Correcao recomendada:

- Criar `docker/php/uploads.ini` com limites coerentes. **Iniciado no codigo.**
- Aumentar `upload_max_filesize`, `post_max_size` e `memory_limit`, ou reduzir `MAX_VIDEO_UPLOAD_BYTES`.
- Melhor caminho: trocar criptografia de video para streaming, evitando carregar o arquivo inteiro em memoria.
- Para producao real, considerar object storage para videos:
  - Amazon S3
  - Cloudflare R2
  - DigitalOcean Spaces
  - outro storage compativel com S3

### 5. Token no `localStorage`

Problema: o token fica em `localStorage`. Funciona no prototipo, mas em caso de XSS o token pode ser lido por JavaScript.

Correcao recomendada:

- Migrar autenticacao para cookie `HttpOnly`, `Secure` e `SameSite`.
- Depois da mudanca para cookie, adicionar protecao CSRF para requests que alteram estado.
- Manter expiracao de token/sessao curta e logout no backend.

### 6. HTTPS, dominio e CORS

Problema: o projeto esta configurado para:

- `http://127.0.0.1:5520`
- `http://127.0.0.1:8020`

Correcao recomendada:

- Definir dominio real do frontend.
- Definir dominio real da API.
- Atualizar `FRONTEND_ORIGINS`.
- Atualizar `BACKEND_PUBLIC_URL`.
- Exigir HTTPS.
- Adicionar HSTS quando o dominio definitivo estiver pronto.

## Prioridade alta

### 7. CSP e VLibras

Problema: `scripts/secure-static-server.js` define CSP com:

```text
script-src 'self' 'unsafe-inline'
```

Mas `js/vlibras-accessibility.js` injeta:

```text
https://vlibras.gov.br/app/vlibras-plugin.js
```

Isso pode ser bloqueado em ambiente com CSP ativo.

Correcao recomendada:

- Adicionar `https://vlibras.gov.br` em `script-src` se o VLibras continuar.
- Remover gradualmente scripts inline das paginas HTML.
- Depois trocar `'unsafe-inline'` por nonce/hash.

### 8. `innerHTML` no frontend

Problema: existem varios usos de `innerHTML`. Alguns usam `escapeHTML` e estao controlados, mas a regra para producao deve ser reduzir ao maximo.

Arquivos com mais atencao:

- `js/pagina3.js`
- `js/professor.js`
- `js/account.js`
- `js/vlibras-accessibility.js`

Correcao recomendada:

- Para texto vindo de usuario/API, usar `textContent`.
- Para blocos fixos, usar `createElement` quando possivel.
- Manter `escapeHTML` somente onde for inevitavel montar template.

### 9. Cards estaticos no suporte do professor

Problema: `html/professor-suporte.html` ainda possui duvidas falsas fixas no HTML. O JS substitui quando a API responde, mas isso pode mascarar falhas de backend.

Correcao recomendada:

- Remover cards falsos.
- Deixar a lista vazia com `data-support-list`.
- Carregar tudo via API, como foi feito na tela de avaliacao.

### 10. Backups e restauracao

Problema: nao ha rotina real de backup/restauracao do MySQL e do storage privado.

Correcao recomendada:

- Em banco gerenciado, ativar backup automatico do provedor.
- Documentar restauracao.
- Se os videos ficarem em volume Docker, criar backup do volume.
- Se os videos forem para object storage, configurar versionamento/retencao.

### 11. Varredura de uploads

Problema: o upload valida extensao e MIME, mas nao faz varredura de malware.

Correcao recomendada:

- Integrar ClamAV ou servico de antivirus para arquivos enviados.
- Manter videos fora do diretorio publico.
- Manter limite de tamanho e extensoes permitidas.

## Prioridade media

### 12. Capacidade em hospedagem real

Problema: o Docker local ja foi otimizado, mas o resultado de capacidade depende da VPS, CPU, RAM, disco, rede, HTTPS e banco final. O teste de 1000 usuarios passou localmente, mas precisa ser repetido no ambiente de hospedagem antes de prometer carga real.

Correcao recomendada:

- Manter PHP-FPM + Nginx.
- Ajustar `pm.max_children` conforme a RAM da VPS.
- Repetir `npm.cmd run benchmark:api -- --users 1000 --duration 20 --ramp 8` contra o dominio real.
- Manter headers de seguranca no servidor final.

### 13. Logs e auditoria

Problema: nao ha log estruturado de eventos importantes.

Correcao recomendada:

- Registrar login, logout, upload, exclusao de aula, resposta de suporte e avaliacao.
- Nunca registrar senha, token ou chave.
- Em producao, enviar logs para ferramenta do provedor ou Sentry/Logtail/etc.

### 14. LGPD e privacidade

Problema: o sistema guarda dados pessoais, feedbacks, duvidas e arquivos. Falta politica clara para usuario real.

Correcao recomendada:

- Documento de privacidade.
- Informar finalidade dos dados.
- Informar retencao.
- Criar caminho para exclusao/correcao de dados.

## Banco independente: recomendacao inicial

Para este projeto, que usa MySQL, foreign keys, transacoes, upload e Docker, o caminho mais seguro e um banco MySQL gerenciado tradicional.

Opcoes recomendadas:

1. **DigitalOcean Managed MySQL**
   - Boa opcao se o deploy tambem for em DigitalOcean App Platform ou Droplet.
   - Tem backup gerenciado e operacao simples.
   - Normalmente e pago, mas e mais previsivel para producao.

2. **Aiven for MySQL**
   - Banco gerenciado robusto.
   - Bom para separar banco da hospedagem da aplicacao.
   - Pode ter trial/credit, mas producao tende a ser paga.

3. **Railway MySQL**
   - Simples para prototipo e deploy rapido.
   - Bom se voce hospedar app e banco no Railway.
   - Verificar backup, volume e custo antes de usar como producao real.

4. **PlanetScale**
   - MySQL compativel e popular.
   - Precisa testar com cuidado porque o projeto usa foreign keys e setup SQL tradicional.
   - Nao e minha primeira recomendacao para este projeto sem uma prova de compatibilidade.

Minha recomendacao pratica: usar **DigitalOcean Managed MySQL** ou **Aiven for MySQL** se a prioridade for estabilidade; usar **Railway** se a prioridade for subir rapido e barato para demonstracao.

## Mudancas tecnicas necessarias para banco gerenciado

Antes de conectar em banco independente:

1. Alterar `cps_setup_database()` para aceitar `DB_MANAGED=true`.
2. Alterar `docker/php/start.sh` para esperar o banco usando `DB_USERNAME`, nao root, quando `DB_MANAGED=true`.
3. Separar:
   - criacao de database/usuario para Docker local;
   - criacao/atualizacao de tabelas para qualquer ambiente.
4. Adicionar variaveis de SSL.
5. Desativar seed demo em producao.
6. Atualizar README com passo a passo do provedor escolhido.

## Fontes consultadas

- OWASP File Upload Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html
- OWASP Session Management Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html
- OWASP SQL Injection Prevention Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html
- OWASP Cross Site Scripting Prevention Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html
- OWASP Authentication Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html
- MDN Content Security Policy: https://developer.mozilla.org/en-US/docs/Web/HTTP/CSP
- Docker Compose secrets: https://docs.docker.com/compose/how-tos/use-secrets/
- PHP upload pitfalls: https://www.php.net/manual/en/features.file-upload.common-pitfalls.php
- PlanetScale pricing: https://planetscale.com/pricing
- DigitalOcean Managed Databases: https://www.digitalocean.com/pricing/managed-databases
- Aiven for MySQL pricing: https://aiven.io/pricing/mysql
- Railway pricing: https://railway.com/pricing
