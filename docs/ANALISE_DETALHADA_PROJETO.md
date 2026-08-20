# Analise detalhada do projeto CPS Academy

Este documento analisa o que o projeto representa e descreve, arquivo por arquivo, o papel de cada parte do site em `C:\Users\alanb\Downloads\WEB`.

Foram considerados como projeto principal os arquivos de codigo, configuracao, paginas, estilos, scripts, assets e vendor local. Pastas geradas ou operacionais tambem sao comentadas no final, mas nao sao tratadas como codigo-fonte a ser mantido manualmente.

## O que este projeto representa

O projeto representa uma plataforma educacional chamada **CPS Academy**, voltada para cursos de programacao e acompanhamento de aprendizagem. Ele mistura uma experiencia visual de produto digital com funcionalidades reais de LMS: login de aluno/professor, catalogo de cursos, trilhas, aulas, progresso, publicacao de videoaulas, suporte ao aluno e avaliacao.

Em termos de produto, ele aponta para tres publicos:

- **Aluno:** entra, escolhe cursos, acompanha progresso, assiste aulas e envia duvidas.
- **Professor:** publica aulas, responde chamados e avalia estudantes.
- **Instituicao/administracao:** consegue provisionar dados, controlar usuarios e manter cursos pelo backend PHP/MySQL atual.

Em termos tecnico-pedagogicos, o projeto representa uma ponte entre prototipo visual e sistema funcional. O frontend ainda tem alguns dados estaticos e telas desenhadas manualmente, mas agora existe um backend PHP/MySQL real para login, cursos, progresso, aulas e suporte. O backend Django anterior foi removido para evitar duplicidade de estrutura e confusao na hora de subir o sistema. Isso deixa o projeto em um estagio intermediario: mais robusto que uma landing page, mas ainda precisando alinhar todas as telas aos dados reais da API.

## Arquitetura geral

- **Frontend estatico:** `index.html`, `html/`, `css/`, `js/`, `assets/`, `videos/`, `vendor/`.
- **Backend principal:** PHP 8 + MySQL em `php/`, respondendo as rotas usadas pelo frontend.
- **Execucao local atual:** frontend na porta `5520`; backend PHP/MySQL na porta `8020`.
- **Persistencia local atual:** MySQL no banco `cps_academy`; `php/.env` fica local e ignorado pelo Git.
- **Execucao recomendada:** Docker Compose com containers `mysql`, `backend` e `frontend`.
- **Autenticacao:** sessao por cookie `HttpOnly`/`SameSite`, com token mantido fora do JavaScript.
- **Acessibilidade:** VLibras, tutorial interativo, textos ARIA, reducao de movimento e cuidados de performance.

## Registro de revisao externa: seguranca, performance e organizacao

### Motivo

Um engenheiro de software revisou principalmente o backend e apontou pontos positivos e riscos de evolucao: chave criptografica versionada, token em `localStorage`, CSP com `unsafe-inline`, streaming de video usando memoria demais, uso de `php -S` no container, possiveis consultas N+1 e excesso de documentos na raiz.

### O que foi corrigido nesta rodada

1. `docker-compose.yml` deixou de conter `APP_ENCRYPTION_KEY` fixa.
2. `php/.env.example` passou a deixar `APP_ENCRYPTION_KEY` vazia.
3. `php/app.php` passou a gerar uma chave local em `php/storage/app-local.key` quando o ambiente nao e producao. Esse arquivo fica fora do Git e dentro do volume Docker.
4. Em producao, `php/app.php` agora falha se `APP_ENCRYPTION_KEY` estiver ausente, invalida ou parecendo valor de exemplo.
5. Videos novos passaram a ser criptografados em blocos com `sodium_crypto_secretstream_xchacha20poly1305`, evitando manter o arquivo inteiro em memoria durante a criptografia.
6. Videos antigos em `CPSENC1` continuam compativeis para nao quebrar dados ja publicados.
7. A rota `/api/v1/learning/lessons/{id}/video/` passou a descriptografar para arquivo temporario e responder `Accept-Ranges`, `Content-Range` e HTTP 206.
8. O frontend em `js/pagina3.js` deixou de baixar video protegido inteiro como Blob e passou a deixar o elemento `<video>` fazer o streaming com cookie HttpOnly.
9. `scripts/verify-user-flows.js` passou a testar `Range: bytes=0-99` e exigir HTTP 206.
10. Relatorios tecnicos foram movidos para `docs/`, deixando apenas `README.md` como documento principal na raiz.
11. `scripts/security-audit.ps1` foi atualizado para procurar documentos em `docs/` e validar a melhoria de chave/Range.

### Riscos que continuam planejados para producao

- Manter Nginx + PHP-FPM na hospedagem e ajustar workers conforme CPU/RAM da VPS.
- Configurar HTTPS real para o cookie `Secure` funcionar corretamente.
- Instalar/configurar scanner de malware (`clamscan` ou equivalente) quando `MALWARE_SCAN_ENABLED=true`.
- Enviar backups gerados para armazenamento externo fora da VPS.
- Repetir benchmark no servidor final.

## Registro de benchmark e stress da API

### Motivo

Foi solicitado medir quanto a API aguenta simulando uma plateia grande, com foco em 500 usuarios simultaneos acessando cursos, sessao autenticada, suporte e video protegido.

### O que foi feito

1. Foi criado `scripts/benchmark-api.js` para gerar carga controlada sem depender de instalacao externa.
2. Foi adicionado o comando `npm.cmd run benchmark:api` no `package.json`.
3. O benchmark faz healthcheck do frontend, login como professor e aluno, matricula o aluno no curso, publica um video novo como professor e usa esse video no teste.
4. O script mistura requisicoes de cursos, detalhe de curso, `/auth/me/`, suporte e video protegido com HTTP Range.
5. Foi criado `docs/BENCHMARK_API.md` com comandos, resultados e interpretacao.

### Resultado medido antes da otimizacao

- 100 usuarios virtuais: 100.0% de sucesso, p95 de 2810 ms.
- 200 usuarios virtuais: 98.4% de sucesso, p95 de 9003 ms.
- 300 usuarios virtuais: 90.3% de sucesso, p95 de 15006 ms.
- 500 usuarios virtuais: 53.3% de sucesso, p95 de 15155 ms.

### Otimizacoes aplicadas

1. O backend deixou de usar `php -S` e passou a usar Nginx + PHP-FPM.
2. OPcache foi habilitado no container PHP.
3. PHP-FPM recebeu workers concorrentes para lidar com mais requisicoes simultaneas.
4. O MySQL local passou a aceitar mais conexoes.
5. A conexao PDO passou a usar conexoes persistentes.
6. `course_detail` foi otimizado para evitar N+1 na listagem de aulas por modulo.
7. O calculo de progresso do curso passou a usar uma consulta agregada.
8. Videos novos passaram a usar criptografia por blocos `CPSENC3`, permitindo Range sem descriptografar o arquivo inteiro.
9. O benchmark passou a limpar aulas antigas criadas por testes de carga.

### Resultado medido depois da otimizacao

- 500 usuarios virtuais: 100.0% de sucesso, 0 timeouts, 159.13 req/s, p95 de 3238 ms.
- 1000 usuarios virtuais: 100.0% de sucesso, 0 timeouts, 145.19 req/s, p95 de 7195 ms.

### Stress completo de aluno e professor

Depois do benchmark de leitura/video, foi criado `scripts/stress-user-flows.js` e o comando `npm.cmd run stress:flows`. Esse teste simula ao mesmo tempo:

- alunos abrindo paginas do frontend;
- alunos listando cursos e entrando na area do curso;
- alunos assistindo video protegido com HTTP Range;
- alunos salvando progresso;
- alunos criando duvidas;
- professor respondendo duvidas;
- professor avaliando aluno;
- professor publicando videoaulas.

As primeiras rodadas com 1000 usuarios falharam porque o teste concentrava escrita demais nas mesmas linhas do banco e algumas consultas ainda faziam trabalho repetido. Foram vistos timeouts de 20 segundos, `ECONNREFUSED` na ponte Docker/Windows, `pm.max_children` atingido no PHP-FPM e espera de lock no MySQL.

Para corrigir, foram feitas estas mudancas:

1. Publicacao de aula passou a usar transacao e lock no curso antes de calcular a proxima posicao da aula.
2. Se a publicacao falhar depois do upload criptografado, o arquivo recem-criado e removido do storage privado.
3. A listagem de suporte passou a usar paginacao por padrao.
4. Chamados e mensagens de suporte passaram a ser carregados em lote, evitando N+1.
5. Foram adicionados indices em `courses`, `course_modules`, `lessons`, `course_enrollments`, `assessments`, `support_tickets` e `support_messages`.
6. A listagem de alunos do professor passou a calcular progresso em lote.
7. A listagem de cursos para aluno logado passou a calcular progresso de todos os cursos em uma unica consulta.
8. O simulador foi ajustado para distribuir melhor progresso/avaliacao e responder cada duvida uma vez.
9. O PHP-FPM ficou em pool dinamico com 192 workers, que teve melhor resultado local que 128 para fluxo completo e melhor que 256, que sobrecarregou a maquina de 2 CPUs.

Resultado final do stress completo aprovado em 19/08/2026:

- 1000 usuarios virtuais.
- 3193 requests.
- 100.0% de sucesso.
- 0 falhas/timeouts.
- 79.96 req/s.
- p95 de 14761 ms.
- p99 de 16496 ms.
- Acoes reais: 359 videos protegidos, 80 duvidas criadas, 61 respostas, 40 avaliacoes, 137 progressos e 3 videoaulas publicadas.

Conclusao tecnica: o projeto passou no stress local controlado de 1000 usuarios virtuais, mas a latencia ainda e alta. Para hospedar de verdade, a VPS precisa ter mais CPU/RAM que esta maquina local e videos de maior duracao devem ser validados no ambiente final. Para muitos acessos simultaneos a video, o caminho profissional continua sendo storage/CDN com acesso seguro, mantendo metadados e permissoes no backend.

### Conclusao

O projeto ja demonstrou uma rodada local forte com 500 e 1000 usuarios virtuais, mas o ajuste posterior de memoria deixou a conclusao mais conservadora: com a configuracao economica atual, 300 usuarios virtuais passaram com 100% de sucesso e 500 usuarios nao estouraram memoria, mas saturaram PHP-FPM/concorrencia. O numero final para apresentacao ou producao deve ser validado novamente na VPS real.

## Registro de dockerizacao: um comando para frontend, backend e banco

### Objetivo

Foi criada uma estrutura Docker para subir o projeto com um comando so, evitando conflitos de Node, PHP, MySQL e PATH do Windows. O comando recomendado passa a ser:

```powershell
docker compose up --build
```

### Como ficou a arquitetura em container

- `mysql`: container com MySQL 8.0 Community, banco `cps_academy` e volume persistente `mysql_data`.
- `backend`: container PHP 8.3 com extensao `pdo_mysql`, executando a API em `0.0.0.0:8020`.
- `frontend`: container Node 20 apenas para servir os arquivos estaticos com `scripts/secure-static-server.js` em `0.0.0.0:5520`.

### Sobre custo do banco

O banco criado pelo Docker e local e gratuito para desenvolvimento. Ele usa MySQL Community dentro da maquina do desenvolvedor. Nao ha cobranca enquanto o projeto roda localmente em Docker. Custo so passa a existir se o grupo decidir contratar uma hospedagem externa de MySQL ou um provedor de aplicacao na nuvem.

### O que foi feito

1. `docker-compose.yml` foi criado para orquestrar MySQL, backend e frontend.
2. `docker/php/Dockerfile` foi criado para montar a imagem do backend PHP com `pdo_mysql`.
3. `docker/php/start.sh` foi criado para aguardar o MySQL, preparar o banco e subir a API.
4. `docker/frontend/Dockerfile` foi criado para montar a imagem do frontend estatico com Node.
5. `subir-docker.ps1` foi criado como atalho Windows para `docker compose up --build`.
6. `parar-docker.ps1` foi criado como atalho para `docker compose down`.
7. `database/README.md` foi criado explicando custo, volume local, reset do banco e usuarios demo.
8. `php/app.php` passou a ler variaveis de ambiente reais do Docker via `getenv()`.
9. `php/app.php` passou a carregar `php/.env.example` antes de `php/.env`, garantindo que o `.env` local sobrescreva o modelo.
10. `php/app.php` passou a criar permissao MySQL tambem para `%`, alem de `localhost` e host configurado, deixando a conexao entre containers mais robusta.

### Seguranca e isolamento

O MySQL nao foi publicado em porta da maquina host no `docker-compose.yml`; ele fica acessivel apenas pela rede interna do Docker. O frontend continua em `5520` e o backend em `8020`, que sao as unicas portas publicadas para uso local no navegador.

### Como resetar o banco Docker

Parar sem apagar dados:

```powershell
docker compose down
```

Apagar o banco e recriar tudo:

```powershell
docker compose down -v
docker compose up --build
```

## Registro de seguranca: criptografia e auditoria

### Motivo

Foi solicitado que os dados e arquivos dos usuarios, incluindo videos publicados por professores, ficassem protegidos, e que o banco de dados nao ficasse acessivel diretamente ao usuario final. Tambem foi solicitado um tester de seguranca com nota de 0% a 100%.

### O que foi implementado

1. A chave de criptografia passou a ser obrigatoria em producao. Em local/Docker, o backend gera `php/storage/app-local.key` automaticamente fora do Git.
2. Dados pessoais de usuario passaram a ser criptografados em repouso. O e-mail fica criptografado e pesquisavel por HMAC, sem depender de e-mail puro no banco.
3. Nome, sobrenome e avatar do usuario passaram a ser gravados criptografados.
4. Textos sensiveis de aulas, legendas, suporte e feedback de avaliacao passaram a ser criptografados antes de gravar no MySQL.
5. Videos enviados por upload passaram a ser criptografados. Videos novos usam criptografia em blocos e videos antigos AES-256-GCM continuam compativeis.
6. Uploads de video passaram da pasta publica `php/public/uploads/` para `php/storage/private/videos`.
7. Videos protegidos passaram a ser servidos por rota autenticada: `/api/v1/learning/lessons/{id}/video/`.
8. O player do aluno passou a carregar video protegido por URL autenticada, permitindo streaming nativo e requisicoes HTTP Range.
9. URLs externas de video foram desativadas por padrao, porque o backend nao consegue criptografar conteudo hospedado fora do sistema.
10. Tokens de login passaram a ter expiracao configuravel.
11. Login recebeu limite de tentativas por e-mail/IP para reduzir risco de forca bruta.
12. Erros internos deixaram de mostrar detalhe de banco para o usuario.
13. Chamados de suporte passaram a validar se o usuario tem permissao antes de responder.
14. Avaliacoes passaram a validar professor dono do curso e aluno matriculado.
15. `docs/SEGURANCA_AUDITORIA.md` foi criado com nota, riscos e prioridades.
16. `scripts/security-audit.ps1` foi criado como tester automatico de controles de seguranca.

### Nota atual

Depois das correcoes finais de seguranca, a auditoria estatica do repositorio ficou em **100% / 100%** nos controles verificados. Ainda assim, producao real depende de HTTPS ativo, segredo real fora do Git, scanner instalado, backup externo e monitoramento.

### Banco visivel para usuario

No Docker Compose, o MySQL nao publica `3306:3306`. Isso significa que o usuario acessa apenas:

- Frontend: `http://127.0.0.1:5520/html/site.html`
- Backend: `http://127.0.0.1:8020/api/docs/`

O banco fica interno na rede Docker e e acessado apenas pelo backend.

### Risco residual importante

A chave local de desenvolvimento fica em `php/storage/app-local.key`, fora do Git. Em producao, `APP_ENCRYPTION_KEY` deve ser configurada como segredo do provedor. Se a chave for perdida, dados criptografados e videos nao poderao ser recuperados.

## Registro de boas praticas: validacao dupla no frontend e backend

### Motivo

Foi solicitado revisar a estrutura do projeto com foco em boas praticas, codigo mais limpo e uma checagem dupla para impedir que entradas maliciosas do usuario cheguem ao banco de dados. O risco principal era deixar cada tela validar campos de um jeito diferente, ou confiar apenas no frontend. Frontend melhora a experiencia do usuario, mas nao e barreira de seguranca suficiente, porque qualquer pessoa pode chamar a API diretamente por ferramentas externas.

### Causa tecnica do risco

O banco ja estava protegido contra SQL Injection por usar PDO com prepared statements no backend PHP, ou seja, valores de usuario nao eram concatenados diretamente em SQL. Mesmo assim, ainda havia risco de dados ruins ou perigosos entrarem no sistema, principalmente textos com HTML/JavaScript em duvidas, respostas, nomes, descricoes, legendas e feedbacks. Esse tipo de entrada poderia gerar problemas futuros de XSS, poluir o banco, quebrar telas ou dificultar manutencao.

### O que foi feito no frontend

1. Foi criado `js/validation.js` como camada central de validacao e limpeza de entradas.
2. Essa camada bloqueia tags e padroes perigosos como `<script>`, `iframe`, `svg`, eventos `onerror=`, `javascript:` e `data:text/html`.
3. Textos passam por normalizacao de espacos e remocao de caracteres de controle.
4. Foram criadas funcoes reutilizaveis para e-mail, senha, nome, URL, numero, escolha em select, imagem e video.
5. `js/login.js` passou a validar e-mail e senha antes de enviar login.
6. `js/api.js` passou a validar dados antes de chamar endpoints de progresso, aulas, legendas, suporte e respostas.
7. `js/professor.js` passou a validar publicacao de aula, upload de video, legendas, respostas de suporte, notas e feedbacks.
8. `js/pagina3.js` passou a validar assunto e mensagem da duvida do aluno.
9. `js/account.js` passou a validar nome, sobrenome e avatar do usuario.
10. As paginas HTML passaram a carregar `js/validation.js` antes dos scripts que usam validacao.
11. Campos HTML receberam `maxlength`, `required`, `min`, `max` e tipos mais adequados onde fazia sentido.

### O que foi feito no backend

1. `php/app.php` recebeu funcoes centrais de limpeza e validacao: texto, e-mail, senha, nome, URL e avatar.
2. Login passou a limpar e validar e-mail/senha antes de consultar credenciais.
3. Atualizacao de perfil passou a validar nome, sobrenome e avatar.
4. Chamados de suporte passaram a limitar assunto e mensagem, recusando conteudo perigoso.
5. Respostas de suporte passaram a validar conteudo antes de gravar.
6. Avaliacoes passaram a validar nota numerica entre 0 e 10 e limitar feedback.
7. Publicacao de aulas passou a validar curso, topico, titulo, descricao, legenda e URL.
8. Atualizacao de legendas passou a limitar tamanho e bloquear marcacoes perigosas.
9. O backend continua sendo a validacao obrigatoria. O frontend ajuda o usuario, mas a API e quem decide se grava ou recusa.

### Por que isso segue boas praticas

- A validacao ficou centralizada, reduzindo codigo repetido e regras diferentes entre telas.
- A checagem existe nos dois lados: navegador e servidor.
- O banco permanece protegido por prepared statements.
- Dados sensiveis continuam criptografados antes de gravar.
- O MySQL continua sem porta publica no Docker Compose, acessivel apenas pelo backend.
- As mensagens de erro ficaram mais claras para o usuario sem expor detalhes internos.
- Nao foi bloqueado texto tecnico normal, como palavras SQL em perguntas de alunos, porque o projeto ensina programacao e banco de dados. O bloqueio mira markup executavel e padroes perigosos.

### Validacoes realizadas em 10/08/2026

- `php -l php/app.php` executado sem erro.
- `php -l php/public/index.php` executado sem erro.
- `php -l php/setup-database.php` executado sem erro.
- `npm.cmd run check:js` executado sem erro, incluindo `js/validation.js`.
- `docker compose up --build -d` reconstruiu as imagens e iniciou `mysql`, `backend` e `frontend`.
- Frontend testado em `http://127.0.0.1:5520/html/site.html` com resposta HTTP 200.
- Backend testado em `http://127.0.0.1:8020/api/docs/` com resposta HTTP 200.
- `js/validation.js` testado via servidor frontend com resposta HTTP 200.
- Login do aluno `aluno.cps@etec.sp.gov.br` com senha `2026` testado com sucesso.
- Tentativa de criar chamado com `<script>alert(1)</script>` no assunto foi recusada pelo backend com HTTP 400.

### Resultado

O projeto agora tem uma camada de validacao mais profissional. O usuario recebe aviso antes de enviar dados ruins pelo frontend, e o backend tambem barra entradas perigosas caso alguem tente ignorar a tela e chamar a API diretamente. Isso reduz risco de XSS, sujeira no banco e falhas futuras de manutencao, mantendo o codigo mais organizado para outros programadores do grupo.

## Registro de atualizacao dos documentos

### Objetivo

Foi solicitado manter armazenado nos documentos tudo o que foi feito ate agora, para que outros integrantes do grupo possam baixar o projeto, entender a arquitetura atual e subir frontend, backend e banco sem depender da conversa original.

### Documentos atualizados

1. `README.md` passou a explicar o estado atual do projeto, Docker, portas, comandos, usuarios demo, validacao dupla e checagens antes de enviar ao GitHub.
2. `docs/SEGURANCA_AUDITORIA.md` passou a registrar os controles de seguranca ja aplicados, os testes manuais executados, a validacao dupla e os riscos que ainda impedem considerar o projeto pronto para producao real.
3. `database/README.md` passou a explicar melhor o MySQL em Docker, volume `mysql_data`, isolamento de rede, criptografia, fluxo correto de acesso e cuidados para producao.
4. `php/README.md` passou a documentar que o backend PHP/MySQL e o caminho principal, como subir com Docker/manual, como funciona a validacao dupla e quais checagens devem ser feitas antes de publicar alteracoes.
5. `docs/ANALISE_DETALHADA_PROJETO.md` recebeu o registro completo do motivo, causa tecnica, arquivos alterados, validacoes feitas e resultado da correcao.
6. `docs/BOAS_PRATICAS_CODIGO.md` foi criado para concentrar regras de codigo limpo, manutencao, validacao dupla, uso seguro de `innerHTML`, padroes de backend PHP, frontend JavaScript, CSS, Docker e checklist antes de enviar alteracoes ao GitHub.

### Estado documentado

- Docker Compose sobe `mysql`, `backend`, `frontend` e a rede interna automaticamente.
- Frontend fica em `http://127.0.0.1:5520/html/site.html`.
- Backend fica em `http://127.0.0.1:8020/api/docs/`.
- MySQL nao publica porta para o usuario final.
- Usuario aluno demo: `aluno.cps@etec.sp.gov.br` / `2026`.
- Usuario professor demo: `professor.cps@etec.sp.gov.br` / `etec2026`.
- Validacao dupla foi adicionada no frontend e backend.
- Dados sensiveis e videos de upload continuam criptografados.
- O projeto ainda precisa de HTTPS, cookie `HttpOnly`, backup e varredura de upload antes de producao real.

## Registro de boas praticas: guia de codigo limpo

### Motivo

Foi solicitado avaliar se ainda havia algo a modificar nos documentos de boas praticas de programacao e codigo limpo. A analise mostrou que o projeto ja tinha registros de seguranca e arquitetura, mas ainda nao tinha um guia dedicado para orientar outros programadores do grupo durante novas alteracoes.

### O que foi feito

Foi criado `docs/BOAS_PRATICAS_CODIGO.md` com regras praticas para:

- Manter a arquitetura oficial em frontend HTML/CSS/JS, backend PHP e MySQL.
- Evitar retorno acidental para Python/Django no backend.
- Centralizar validacoes no frontend com `js/validation.js`.
- Manter validacao obrigatoria no backend PHP.
- Usar PDO com prepared statements em qualquer consulta com dados do usuario.
- Evitar XSS ao usar `innerHTML`.
- Definir checklist antes de enviar alteracoes ao GitHub.
- Registrar pontos de refatoracao futura para arquivos grandes.

### Pontos encontrados para refatoracao futura

Os maiores pontos de atencao de codigo limpo sao:

- `php/app.php`, por concentrar muitas responsabilidades do backend.
- `js/pagina3.js`, por misturar player, progresso, legendas, suporte e UI.
- `js/professor.js`, por misturar publicacao de aula, suporte, avaliacao e videochamada.
- CSS grandes como `css/pagina3.css`, `css/site.css`, `css/pagina2.css` e `css/professor.css`.

Esses pontos nao quebram o projeto e nao impedem o Docker de subir. Eles foram documentados como melhorias de manutencao para evitar refatoracoes arriscadas sem necessidade imediata.

## Registro de migracao: backend PHP + MySQL

### Causa da mudanca

O backend Django funcionava, mas dependia de Python, ambiente virtual, migrations e banco local configurado corretamente. Na pratica, isso estava dificultando a subida manual do backend em outras maquinas do grupo. Como o objetivo agora e usar MySQL e preparar o projeto para um fluxo mais proximo de hospedagem/container, foi criada uma API em PHP + MySQL mantendo as mesmas rotas que o frontend ja consumia.

### O que foi feito para resolver

1. Foi criada a pasta `php/` como backend principal.
2. `php/app.php` passou a concentrar a API REST, conexao PDO com MySQL, CORS, autenticacao por token, rotas de cursos, aulas, matriculas, progresso e suporte.
3. `php/public/index.php` foi criado como entrada publica do servidor PHP.
4. `php/setup-database.php` foi criado para preparar o banco automaticamente.
5. `php/.env.example` foi criado com as configuracoes de MySQL e as senhas demo.
6. `scripts/setup-php-mysql.ps1` foi criado para iniciar o MySQL local quando necessario e preparar banco/tabelas.
7. `scripts/start-php-backend.ps1` foi criado para preparar o banco e subir o backend em `127.0.0.1:8020`.
8. `README.md`, `php/README.md` e `package.json` passaram a documentar comandos manuais para o novo backend.

### Banco e usuarios

O banco principal agora e `cps_academy` no MySQL local. O setup cria as tabelas necessarias, cadastra dados demo e garante os usuarios de teste:

- Aluno: `aluno.cps@etec.sp.gov.br` / `2026`
- Professor: `professor.cps@etec.sp.gov.br` / `etec2026`

Tambem foi corrigido um detalhe importante do MySQL no Windows: dependendo da conexao, o MySQL pode tratar `127.0.0.1` e `localhost` como hosts diferentes. Por isso o setup agora cria/permissona o usuario MySQL tanto para `127.0.0.1` quanto para `localhost`, evitando erro de acesso negado ao banco.

### Validacoes realizadas

- Sintaxe PHP validada em `php/app.php`, `php/public/index.php` e `php/setup-database.php`.
- Sintaxe PowerShell validada em `scripts/setup-php-mysql.ps1` e `scripts/start-php-backend.ps1`.
- Setup MySQL executado com sucesso.
- Login do aluno testado com senha `2026`.
- Login do professor testado com senha `etec2026`.
- Endpoint de cursos testado retornando os cursos demo.

### Conclusao da migracao

O projeto agora tem um caminho principal de backend em PHP + MySQL, mais alinhado com a decisao de usar MySQL e Docker. A pasta Django foi removida depois da migracao para evitar que outro membro do grupo tente subir o backend antigo por engano. O README atual e os scripts PHP/MySQL sao a referencia correta para subir o projeto.

## Registro de remocao: backend Python/Django

### Motivo

Foi solicitado apagar a estrutura antiga em Python/Django depois que o backend principal passou a ser PHP + MySQL. A remocao reduz confusao para outros integrantes do grupo, evita manutencao duplicada e elimina arquivos locais pesados como ambiente virtual e banco SQLite antigo.

### O que foi removido

- Pasta `backend/`.
- Arquivos Django versionados como `manage.py`, `config/`, `apps/`, `requirements.txt` e `backend/README.md`.
- Arquivos locais antigos dentro de `backend/`, incluindo `.venv/`, `.env` e `db.sqlite3`.

### Impacto

Nao quebra o fluxo atual do projeto, porque:

- `docker-compose.yml` usa `docker/php/Dockerfile`.
- O backend em execucao fica em `php/app.php`.
- O entrypoint publico fica em `php/public/index.php`.
- O setup do banco fica em `php/setup-database.php`.
- Os scripts atuais usam PHP/MySQL.

O unico impacto e que o backend Django antigo deixa de existir como backup historico. A partir desta limpeza, qualquer nova funcionalidade de backend deve ser implementada no PHP.

## Raiz do projeto

### `.gitignore`

Define o que nao deve ser versionado: `node_modules/`, `tools/`, `.codex-checks/`, `.codex-run/`, `dados-importantes/`, `.agents/`, `.runtime-logs/`, `php/.env`, `php/public/uploads/`, `php/storage/`, `.env` e logs. Esta correto para proteger dependencias, banco local, uploads e segredos.

### `index.html`

Arquivo de entrada minimo. Redireciona imediatamente para `html/site.html` usando `meta refresh` e `window.location.replace`. Serve como ponte para quem abre a raiz do projeto. Nao contem UI propria.

### `package.json`

Declara o projeto Node apenas para servir o frontend e checar sintaxe JS. Scripts principais:

- `backend`: roda `scripts/start-php-backend.ps1` para subir a API PHP/MySQL.
- `setup:db`: roda `scripts/setup-php-mysql.ps1` para preparar MySQL, tabelas e usuarios demo.
- `frontend`: roda `node scripts/secure-static-server.js`.
- `check:js`: roda `node --check` em todos os scripts JS do projeto.

Nao ha build/bundler; e um frontend estatico puro. O servidor atual e proprio do projeto e restringe o acesso a diretorios permitidos, evitando expor arquivos locais como backend, `.env`, caches ou ferramentas.

### `package-lock.json`

Trava as dependencias NPM, basicamente `http-server` e suas dependencias transitivas. Deve ser mantido se o projeto continuar usando NPM para executar o servidor local.

### `.dockerignore`

Arquivo adicionado para builds Docker. Evita copiar para a imagem pastas locais gigantes ou sensiveis, principalmente `tools/`, `php/.env`, `php/public/uploads/`, `php/storage/`, caches e logs.

### `scripts/secure-static-server.js`

Servidor estatico seguro do frontend. Atende somente `html/`, `css/`, `js/`, `assets/`, `videos/`, `vendor/` e `index.html`, com cabecalhos de seguranca e bloqueio de caminhos suspeitos. Substitui o uso direto de `http-server` no script `frontend`.

## Registro de incidente: conflito `Path`/`PATH` no deploy

### Sintoma relatado

Ao tentar subir o projeto, aparecia um conflito relacionado a `path/PATH`. A primeira suspeita era colisao de arquivos ou pastas com nomes iguais diferenciados apenas por maiusculas e minusculas, algo comum quando um projeto sai do Windows e vai para um ambiente Linux/case-sensitive.

### Causa raiz encontrada

A varredura completa nao encontrou arquivos duplicados por case, ou seja, nao havia um arquivo `path` e outro `PATH` no projeto. O problema real estava no ambiente do Windows: o processo tinha as duas variaveis de ambiente `Path` e `PATH` ao mesmo tempo.

No Windows, nomes de variaveis de ambiente nao diferenciam maiusculas/minusculas na pratica, mas algumas ferramentas multiplataforma, principalmente Node, NPM e ferramentas de deploy, enxergam as duas chaves separadas. O Node confirmou o ambiente duplicado ao listar `PATH,Path` em `process.env`. Isso pode causar erro de conflito ao executar scripts, instalar dependencias, empacotar ou enviar o projeto.

Tambem foi identificado um risco paralelo de deploy: a pasta do projeto continha itens locais grandes ou sensiveis, como `tools/`, caches e arquivos gerados. O `.gitignore` ja protegia varios desses itens no Git, mas uploads por pasta/zip ou plataformas especificas podem precisar de ignores proprios.

Apos o teste de login, tambem foi identificado que o banco local estava sem os usuarios demo. Esse problema foi resolvido no fluxo atual pelo setup PHP/MySQL, que recria aluno e professor com as senhas demo conhecidas: aluno `2026` e professor `etec2026`.

### O que foi corrigido

1. O problema foi isolado como duplicidade de variavel de ambiente do Windows, nao como conflito real de arquivo `path`/`PATH` dentro do projeto.
2. A execucao oficial passou para Docker Compose, evitando depender do `PATH` local de Node, PHP e MySQL na maquina de cada integrante.
3. `.dockerignore` foi mantido para impedir que builds Docker copiem dependencias locais, `.env`, uploads, caches e logs.
4. `README.md` passou a documentar o fluxo atual com Docker e PHP/MySQL.

### Arquivos envolvidos na correcao

- `.dockerignore`
- `README.md`

### Validacoes realizadas

- Checagem de duplicidade de caminhos por maiuscula/minuscula: nenhum conflito encontrado.
- Checagem do ambiente antes da correcao: o processo tinha `Path` e `PATH`.
- Checagem da causa raiz: o erro vinha do ambiente local do Windows, nao de arquivos duplicados no repositorio.
- Checagem de sintaxe PowerShell nos scripts mantidos: OK.
- Checagem de sintaxe JavaScript com `node --check`: OK.
- Simulacao de pacote limpo de deploy: cerca de 110 arquivos e 20.7 MB, sem `tools/`, `.venv`, `.env`, banco local e caches.
- Login demo testado na API em `127.0.0.1:8020`: aluno e professor retornaram HTTP 200.

### Conclusao do incidente

O erro nao era uma colisao real de arquivos `path/PATH`. A causa era a duplicidade da variavel de ambiente `Path`/`PATH` no Windows, somada ao risco de empacotamento de arquivos locais que nao deveriam ir para producao. No estado atual, o projeto evita esse problema usando Docker Compose como fluxo recomendado, pois Node, PHP, MySQL e rede interna passam a ser controlados pelos containers.

## Registro de limpeza: arquivos inutilizados removidos

### Motivo

Foi solicitado limpar a pasta do projeto e excluir o que nao fosse mais usado. A limpeza focou em remover instaladores, logs antigos, pagina de teste local, runtime local substituido pelo Docker e assets sem referencia no HTML/CSS/JS.

### O que foi removido

- `.codex-installers/`: instaladores baixados localmente.
- `.runtime-logs/`: logs e PIDs antigos de execucao local.
- `html/mobile-test.html`: pagina utilitaria de teste local, sem uso no fluxo atual.
- `teclado login.jpg`: imagem solta na raiz, sem referencia no projeto.
- `assets/teclado-gamer-cps-academy*.png`
- `assets/teclado-gamer-cps-academy.svg`
- `assets/teclado-gamer-original-extraido.png`
- `assets/teclado-gamer-roxo-azul*.png`
- `usar-node-local.bat` e `scripts/usar-node-local.ps1`, porque o runtime local em `tools/node` foi removido.
- Runtimes locais dentro de `tools/`, como PHP, MySQL, phpMyAdmin, Composer e scripts locais de start/stop MySQL.
- `abrir-vscode.bat`, porque era apenas um atalho operacional para abrir o editor e nao fazia parte do sistema.
- `rodar-projeto.bat` e `rodar-projeto.ps1`, porque eram atalhos do modo manual antigo; o caminho atual recomendado e `docker compose up --build -d`.
- `.vercelignore` e `.netlifyignore`, porque o plano atual de hospedagem e Docker/Hostinger, nao Vercel ou Netlify.
- `.vscode/settings.json` e `.vscode/tasks.json`, porque eram configuracoes pessoais/editoriais e ainda apontavam para o fluxo manual.

### O que foi preservado por seguranca

- `php/.env`: pode conter chave de criptografia necessaria para recuperar dados e videos locais.
- `tools/mysql-data`: pode conter banco MySQL local antigo. Apagar essa pasta pode destruir dados locais.

### Resultado

O projeto fica mais limpo e alinhado ao fluxo atual com Docker. A pasta `assets/` agora mantem apenas o arquivo usado pelo login, e `videos/`/`vendor/` foram preservados porque sao referenciados pelo frontend.

## HTML

### `html/site.html`

Pagina inicial/landing da CPS Academy. Mostra hero com video de fundo, botoes de login/professor, estatisticas, preview de cursos e secao "O que voce vai aprender". Carrega `session.js`, `account.js`, `site.js`, `performance.js` e `vlibras-accessibility.js`. E a vitrine do produto. Usa conteudo estatico de cursos, mas `site.js` transforma links para incluir slugs.

Pontos importantes:

- Le tema escuro do `localStorage` antes de renderizar.
- Usa videos decorativos por `data-src`, carregados depois por `performance.js`.
- Nao exige login para navegar para cursos.

### `html/login.html`

Tela de login com escolha entre aluno e professor. Tem dois formularios alternados por radio CSS. Carrega `session.js`, `login.js`, `performance.js` e VLibras.

Pontos importantes:

- O login real e feito via API em `js/login.js`.
- Os formularios ainda possuem `action="site.html"`, mas o JS intercepta `submit`; isso funciona, mas pode ser confuso como fallback.
- Diferencia perfil esperado: aluno precisa `role=student`, professor precisa `role=teacher`.

### `html/pagina2.html`

Pagina de catalogo/trilhas. Mostra trilha recomendada, abas por area e cards de cursos com progresso.

Ponto critico:

- Carrega `session.js`, `account.js` e `pagina2.js`, mas nao carrega `api.js`. Como `pagina2.js` tenta usar `window.CPSApi`, o progresso real do backend nao e lido nessa tela. A correcao recomendada e incluir `../js/api.js` antes de `pagina2.js`.

### `html/pagina3.html`

Pagina de aula/curso. E uma das telas mais funcionais do frontend. Verifica se ha sessao de aluno; se nao houver, redireciona para `login.html?perfil=aluno&next=...`. Mostra hero do curso, player, lista de aulas e formulario de duvidas.

Pontos importantes:

- Carrega `api.js` e `pagina3.js`.
- Busca curso por slug `?curso=...`.
- Matricula automaticamente o aluno ao abrir o curso, se a API estiver disponivel.
- Permite marcar aula como concluida.
- Permite abrir chamados de suporte.

### `html/professor.html`

Tela principal do professor para publicar e listar videoaulas. Tem abas para videoaulas, avaliacao e suporte. Carrega `api.js` e `professor.js`.

Pontos importantes:

- Formulario permite URL do YouTube ou upload de arquivo de video.
- JS lista aulas reais do backend quando a API esta disponivel.
- Possui cards estaticos iniciais, mas eles sao substituidos pelo carregamento da API.

### `html/professor-avaliar.html`

Tela de avaliacao de alunos. Mostra alunos estaticos com progresso e nota. Possui dialog para registrar nota, feedback e status.

Ponto importante:

- O dialog funciona no frontend, mas ainda nao esta plenamente integrado ao endpoint real de `assessments`. A API existe no backend, mas `professor.js` salva a avaliacao apenas no DOM/card.

### `html/professor-suporte.html`

Tela de suporte ao aluno. Mostra chamados, respostas e botao de videochamada complementar.

Pontos importantes:

- Com API disponivel, `professor.js` substitui/lista tickets reais.
- O modo videochamada e apenas estado visual local; nao cria sala real.
- Formularios estaticos servem como fallback visual.

## JavaScript

### `js/session.js`

Define `window.CPSAccountStore`. Centraliza chaves de sessao e preferencias:

- `cpsUserSession`
- `cpsAccountPreferences`

Salva tema, nome, sobrenome e avatar por e-mail. E simples e util, mas tudo fica em `localStorage`.

### `js/api.js`

Cliente HTTP da API. Define `CPSApi` com base URL:

- Local: `http://127.0.0.1:8020/api/v1`.
- Producao: `${window.location.origin}/api/v1`.

Funcoes principais:

- Cursos: `getCourses`, `getCourseBySlug`, `findCourseByTitle`.
- Matricula/progresso: `enrollCourse`, `listEnrollments`, `updateLessonProgress`.
- Professor: `publishLesson`, `listTeacherLessons`, `deleteLesson`.
- Suporte: `createSupportTicket`, `listSupportTickets`, `replySupportTicket`.

Ponto de seguranca atual:

- As chamadas autenticadas usam cookie `HttpOnly` enviado com `credentials: "include"`. O arquivo remove tokens antigos que tenham ficado salvos em sessoes locais anteriores.

### `js/login.js`

Controla login de aluno/professor. Valida credenciais via `/auth/login/`, confere o papel retornado pela API e salva sessao.

Ponto critico:

- O `catch` transforma qualquer falha em mensagem de servidor indisponivel, inclusive senha errada. Melhor preservar a mensagem "E-mail ou senha invalidos" quando o backend responde 400.

### `js/account.js`

Cria o widget de conta em paginas autenticadas. Cuida de:

- Avatar com iniciais/foto.
- Menu de conta.
- Tema claro/escuro.
- Edicao de nome/sobrenome.
- Crop local de imagem do perfil em canvas.
- Logout com chamada para `/auth/logout/`.

Pontos fortes:

- Widget e completo e reutilizavel.
- Salva preferencias por e-mail.

Pontos de atencao:

- Usa bastante `innerHTML`, ainda que com conteudo controlado na maior parte.
- Nao persiste edicoes de perfil no endpoint `/auth/me/`; salva apenas localmente.

### `js/site.js`

Controla filtros da pagina inicial. Filtra cards por texto e altera links `pagina3.html` para `pagina3.html?curso=slug`.

Ponto forte:

- Simples e efetivo para uma landing estatica.

Ponto de atencao:

- Os cursos da landing ainda sao dados estaticos, nao API.

### `js/pagina2.js`

Controla trilhas e progresso do catalogo. Ordena cursos por menor progresso, atualiza badges e muda timeline conforme aba.

Ponto critico:

- Depende de `window.CPSApi`, mas `pagina2.html` nao carrega `api.js`; por isso cai no fallback e zera progresso.

### `js/pagina3.js`

Controla a pagina de aula. Possui fallback local de cursos e tenta carregar curso real pela API. Funcoes principais:

- Atualizar hero do curso.
- Achatar modulos em lista de aulas.
- Renderizar player YouTube ou video HTML5.
- Marcar aula como concluida.
- Criar duvidas/suporte.
- Listar chamados do aluno.

Pontos fortes:

- E o script mais completo do aluno.
- Tem escape de HTML em conteudos dinamicos sensiveis.
- Player HTML customizado tem controles, velocidade, progresso e fullscreen.

Pontos de atencao:

- Faz matricula automatica ao abrir curso.
- Se a API falhar, mostra "Aulas indisponiveis" em vez de usar as aulas estaticas antigas.

### `js/professor.js`

Controla as tres paginas do professor. Funcoes principais:

- Publicar aula.
- Alternar URL/upload.
- Buscar cursos/topicos.
- Listar aulas do professor.
- Excluir aulas.
- Responder suporte.
- Simular videochamada.
- Abrir dialog de avaliacao.

Pontos fortes:

- Integra publicacao e suporte com API real.
- Tem fallback DOM quando API nao esta disponivel.

Pontos de atencao:

- Avaliacao ainda e local, nao chama `/teaching/assessments/`.
- Videochamada e simulacao visual.
- Publicacao por upload depende da robustez do backend PHP, da criptografia e do armazenamento privado.

### `js/performance.js`

Gerencia performance visual:

- Detecta `prefers-reduced-motion`.
- Detecta economia de dados.
- Detecta viewport mobile.
- Evita carregar videos decorativos em condicoes ruins.
- Usa `IntersectionObserver` e `requestIdleCallback`.

E um bom arquivo de suporte; reduz custo visual em mobile e dispositivos mais fracos.

### `js/vlibras-accessibility.js`

Arquivo grande de acessibilidade e onboarding. Faz duas coisas:

- Injeta/carrega VLibras.
- Cria tutorial interativo por pagina.

Pontos fortes:

- Cobre site, login, catalogo, aula e professor.
- Usa destaque visual, dialog, live region, teclado e traducao para VLibras.
- Carrega o script oficial do VLibras e tem fallback para o CDN `jsdelivr.net`,
  usado pelo proprio redirecionamento do servico.

Pontos de atencao:

- Muito conteudo textual hardcoded dentro do JS.
- Depende de servico externo do VLibras; se `vlibras.gov.br` ou o CDN ficarem
  indisponiveis, o botao pode marcar o recurso como indisponivel.

## CSS

### `css/login.css`

Estilo exclusivo da tela de login. Usa imagem de fundo, layout com hero copy e painel de login lateral. E responsivo e tem bom acabamento visual.

Ponto de atencao:

- Paleta vinho/rose e diferente do restante atual azul/violeta; pode ser intencional, mas visualmente parece uma fase anterior da identidade.

### `css/site.css`

Estilo da landing. E um dos arquivos maiores. Contem:

- Hero com video de fundo.
- Cards de curso.
- Accordion.
- Footer.
- Tema escuro.
- Tema claro final.
- Ajustes de escala e contraste.

Ponto de atencao:

- Tem varias camadas historicas: `:root` inicial, escala maior, video, tema escuro, contraste aprimorado e tema claro final. Funciona por ordem de cascata, mas dificulta manutencao.

### `css/pagina2.css`

Estilo do catalogo/trilhas. Define timeline, cards, progresso circular, abas e responsividade.

Pontos fortes:

- UI clara para trilhas.
- Progresso circular bem resolvido.

Ponto de atencao:

- Tambem tem varias camadas finais de tema/contraste e redefinicoes de `:root`.

### `css/pagina3.css`

Estilo da pagina de aula. Contem hero, player, sidebar, suporte do aluno, player customizado e temas.

Pontos fortes:

- Layout de aula bem mais completo.
- Player customizado visualmente estavel.
- Suporte do aluno esta integrado ao layout.

Pontos de atencao:

- Ha blocos duplicados para "Player customizado da aula" em regioes diferentes.
- O arquivo tem muitas camadas finais, o que aumenta risco de conflito.

### `css/professor.css`

Estilo das telas do professor. Cobre:

- Abas.
- Lista de aulas.
- Formulario de publicacao.
- Lista de alunos.
- Dialog de avaliacao.
- Suporte.
- Videochamada visual.
- Tema claro/escuro.

Ponto forte:

- Visual do professor e mais consistente com identidade azul/violeta atual.

Ponto de atencao:

- Parte de avaliacao visual esta desconectada da API real.

### `css/account.css`

Estilo do widget de conta. Cobre avatar, painel, tema, perfil, editor/crop de foto e tema escuro.

Pontos fortes:

- Widget bem completo para um site estatico.
- Crop de foto e um recurso avancado para o escopo.

Ponto de atencao:

- Variaveis sao redefinidas no final para paleta azul/violeta; isso indica mudanca de identidade acumulada.

### `css/accessibility.css`

Estilo do tutorial interativo e integracao VLibras. Define overlay, destaque, painel, botao flutuante, dark mode e mobile.

Ponto forte:

- Boa separacao: a acessibilidade visual nao fica espalhada nos CSS das paginas.

### `css/performance.css`

CSS auxiliar para reduzir custo visual:

- Desativa animacoes em low power/reduced motion.
- Oculta videos em mobile/economia de dados.
- Usa `content-visibility` em secoes.

Ponto forte:

- Boa camada transversal de performance.

### `css/transitions.css`

Define View Transitions entre paginas, com fallback minimo para reduced motion.

Ponto de atencao:

- View Transitions ainda nao tem suporte perfeito em todos os navegadores; como melhoria progressiva, esta ok.

## Assets e videos

### `assets/login-keyboard-unsplash.jpg`

Imagem real usada no fundo do login. Arquivo grande, cerca de 2,5 MB. Funciona visualmente, mas poderia ser otimizado para web.

As outras variacoes de teclado foram removidas porque nao tinham referencia no HTML/CSS/JS atual.

### `videos/hero-tech-poster.png`

Poster do video da hero na landing. Usado em `site.html` e CSS. Tamanho razoavel para hero ampla.

### `videos/hero-tech-web.mp4`

Video decorativo da hero. Carregado preguiÃ§osamente por `performance.js`. Tamanho por volta de 1 MB, bom para video de fundo.

### `videos/lua-1-poster.jpg`

Poster usado na secao de aprendizado em tema escuro. Arquivo leve.

### `videos/lua-1-web.mp4`

Video decorativo da secao "O que voce vai aprender" em tema escuro. Carregado por `data-src`.

## Vendor local

### `vendor/fontawesome/css/all.min.css`

CSS minificado do Font Awesome. Fornece icones usados em todo o frontend. Como e vendor, nao deve ser editado manualmente.

### `vendor/fontawesome/webfonts/fa-brands-400.woff2`

Fonte de marcas do Font Awesome. Necessaria se icones de marcas forem usados.

### `vendor/fontawesome/webfonts/fa-regular-400.woff2`

Fonte regular do Font Awesome. Usada por icones `fa-regular`.

### `vendor/fontawesome/webfonts/fa-solid-900.woff2`

Fonte solid do Font Awesome. Usada intensamente no projeto.

## Backend PHP/MySQL: arquivos principais

### `php/.env.example`

Modelo de configuracao do backend PHP. Define ambiente local, origens CORS do frontend, host/porta do MySQL, banco `cps_academy`, usuario da aplicacao, credenciais root locais usadas no setup e senhas demo.

Ponto importante:

- `php/.env` deve ser criado a partir deste modelo, mas fica ignorado no Git para nao publicar senha local.

### `php/app.php`

Arquivo principal da API PHP. Ele carrega variaveis de ambiente, conecta no MySQL com PDO, aplica CORS, responde JSON, autentica tokens e roteia as chamadas do frontend.

Responsabilidades principais:

- Criar/preparar schema MySQL quando chamado pelo setup.
- Criar usuarios demo com hash seguro de senha.
- Fazer login de aluno e professor.
- Responder catalogo de categorias, cursos, modulos e aulas.
- Controlar matricula e progresso de aulas.
- Permitir professor publicar/listar/excluir aulas.
- Criar e responder chamados de suporte.
- Manter rotas compativeis com `js/api.js`.

Ponto importante:

- O setup cria permissoes MySQL para `127.0.0.1` e `localhost`, evitando erro de acesso negado em maquinas Windows onde o host pode variar.

### `php/public/index.php`

Entrada publica do backend PHP. Ele importa `php/app.php` e chama o roteador da aplicacao. No Docker atual, o Nginx aponta para esta pasta e encaminha as requisicoes ao PHP-FPM, deixando somente `php/public/` exposto como raiz publica.

### `php/setup-database.php`

Script CLI de preparacao do banco. Deve ser executado pelo PowerShell via `scripts/setup-php-mysql.ps1`. Ele cria o banco, tabelas, usuarios MySQL da aplicacao, dados demo e contas de teste.

### `php/README.md`

Documento rapido especifico do backend PHP/MySQL. Mostra comandos de setup, comando de subida da API e usuarios demo.

### `scripts/setup-php-mysql.ps1`

Script Windows para preparar o MySQL local. Ele:

- Cria `php/.env` a partir de `php/.env.example`, se ainda nao existir.
- Verifica a porta `3306` por conexao TCP.
- Exige MySQL local ativo quando o fluxo manual sem Docker for usado.
- Executa `php/setup-database.php`.

### `scripts/start-php-backend.ps1`

Script Windows para subir a API. Ele prepara o banco chamando `scripts/setup-php-mysql.ps1` e depois sobe o servidor PHP em `http://127.0.0.1:8020/api/docs/`.

Ponto importante:

- A janela fica ocupada enquanto o backend estiver ligado. Para parar, use `CTRL + C`.

## Backend Python/Django removido da estrutura atual

A antiga pasta `backend/` foi removida depois que o backend principal passou a ser PHP + MySQL. Essa remocao inclui o projeto Django, o ambiente virtual local, o banco SQLite antigo e a documentacao especifica do backend legado.

O codigo atual de backend fica em `php/`. O Docker, os scripts manuais e a documentacao principal devem apontar apenas para PHP/MySQL.

## Banco e midia local

### Volume Docker `mysql_data`

Banco MySQL local usado pelo fluxo atual do projeto. Ele guarda o banco `cps_academy` e fica persistido em volume Docker. Parar os containers com `docker compose down` nao apaga os dados.

Para recriar o banco do zero:

```powershell
docker compose down -v
docker compose up --build
```

### Volume Docker `php_private_storage`

Volume usado pelo backend PHP para arquivos privados, principalmente videos enviados por professores. Os videos ficam criptografados e sao servidos por rota autenticada, nao como arquivo publico direto.

### `php/.env`

Arquivo local de ambiente do backend PHP. Deve continuar ignorado pelo Git porque pode conter credenciais, chave de criptografia e configuracoes especificas da maquina.

## Pastas geradas ou operacionais

### `node_modules/`

Dependencias NPM instaladas. Nao deve ser analisada como codigo do projeto nem versionada.

### `.npm-cache/`

Cache local do NPM. Nao e codigo do projeto.

### `.codex-checks/`

Artefatos de verificacoes/execucoes anteriores, incluindo perfis e screenshots de navegador. Nao e codigo do projeto.

### `.codex-run/`

Logs operacionais vazios ou temporarios. Nao e codigo do projeto.

### `.agents/`

Pasta operacional/local. Esta no `.gitignore`; nao e parte funcional do site.

### `.git/`

Repositorio Git do projeto. Deve conter apenas codigo-fonte, configuracoes e documentos do projeto, deixando dependencias, uploads, segredos e volumes locais fora do versionamento.

## Principais lacunas por prioridade

1. Configurar HTTPS obrigatorio antes de producao real.
2. Garantir `APP_ENCRYPTION_KEY`, banco e senhas reais como segredos do provedor.
3. Instalar/configurar scanner de malware quando `MALWARE_SCAN_ENABLED=true`.
4. Enviar backups para armazenamento externo e testar restauracao.
5. Consolidar CSS, removendo camadas duplicadas e redefinicoes acumuladas.
6. Otimizar/remover assets de teclado nao usados.
7. Criar testes end-to-end cobrindo cliques reais, permissoes, suporte, aulas e validacao maliciosa.

## Registro de correcao: videoaulas, avaliacao e fluxos reais

### Problema identificado

Foi apontado que, depois da migracao do backend para PHP, havia risco de o professor nao conseguir publicar video e de outras funcoes do usuario nao estarem realmente persistindo no banco. A verificacao mostrou dois pontos diferentes:

1. A base de video no backend PHP estava presente: `php/app.php` ja recebia upload de video, criptografava o arquivo e salvava em `php/storage/private/videos/*.enc` dentro do volume privado do backend.
2. A tela `html/professor-avaliar.html` ainda tinha alunos fixos no HTML, e `js/professor.js` apenas alterava a nota visualmente na tela. Ou seja, a avaliacao nao era salva no MySQL.

### Causa tecnica

A portabilidade para PHP manteve endpoints importantes, mas a tela de avaliacao do professor ficou com dados de demonstracao e sem integracao real com `/api/v1/teaching/assessments/`. Isso criava a impressao de que a funcao existia, mas outro membro do grupo nao teria nota persistida ao reiniciar o site ou abrir em outra maquina.

### O que foi feito

1. `php/app.php` recebeu a rota `GET /api/v1/teaching/students/` para professores listarem alunos matriculados nos cursos que eles possuem.
2. `php/app.php` passou a devolver a avaliacao recarregada do banco depois do `POST /api/v1/teaching/assessments/`.
3. `js/api.js` recebeu `listTeacherStudents`, `listAssessments` e `saveAssessment`.
4. `js/professor.js` passou a carregar alunos reais do MySQL na tela de avaliacao e salvar nota/feedback pela API antes de atualizar a interface.
5. `html/professor-avaliar.html` deixou de ter alunos falsos fixos e passou a usar uma lista preenchida pela API.
6. `css/professor.css` recebeu ajuste para mensagens de lista vazia/erro na tela de avaliacao.
7. `scripts/verify-user-flows.js` foi criado para testar os fluxos principais com backend, frontend e MySQL rodando em Docker.
8. `package.json` recebeu o comando `npm.cmd run verify:flows`.

### Validacoes executadas

Com Docker ligado, foram executados:

```powershell
npm.cmd run check:js
docker compose exec -T backend php -l /app/php/app.php
docker compose exec -T backend php -l /app/php/public/index.php
npm.cmd run verify:flows
```

Resultado do tester de fluxo:

- Frontend respondeu em `http://127.0.0.1:5520/html/site.html`.
- Login de professor e aluno funcionou com as contas demo.
- Professor publicou videoaula por upload.
- O video foi salvo como arquivo protegido e criptografado.
- Aluno matriculado encontrou a videoaula na area do curso.
- Aluno acessou o video pela rota autenticada `/api/v1/learning/lessons/{id}/video/`.
- Progresso da aula foi salvo.
- Aluno abriu duvida e professor respondeu.
- Aluno viu a duvida respondida.
- Professor salvou nota/feedback no MySQL.
- Aluno e professor conseguiram consultar a avaliacao salva.

Tambem foi conferido dentro do container que existe arquivo em:

```text
/app/php/storage/private/videos/*.mp4.enc
```

### Resultado

As funcoes principais do fluxo aluno/professor voltaram a ficar conectadas ao backend PHP/MySQL:

- Publicar videoaula.
- Armazenar video em area privada criptografada.
- Exibir video para aluno matriculado na area do curso.
- Registrar progresso do aluno.
- Abrir duvida como aluno.
- Responder duvida como professor.
- Avaliar aluno com nota e feedback persistidos no MySQL.

O ponto pendente para evolucao futura e transformar `scripts/verify-user-flows.js` em um teste de navegador completo com cliques reais na interface. O teste atual ja valida as rotas, permissoes e persistencia de dados no backend.

## Registro de correcao: stress, upload sincronico e concorrencia

### Problema identificado

O stress massivo mostrou que o backend degradava quando muitos alunos navegavam/assistiam videos ao mesmo tempo em que o professor publicava aula. Antes da correcao, o fluxo completo com 1000 usuarios virtuais teve apenas 31.1% de sucesso, muitos timeouts, erros `ECONNREFUSED` e falha na publicacao de aula/video.

### Restricao decidida

Nao foi criada fila de upload. A publicacao continua sincronica: o professor envia o video e recebe a aula publicada na propria requisicao depois de validacao, criptografia e gravacao no MySQL.

### Causa tecnica

A criacao de aula usava `FOR UPDATE` no curso e no modulo. Isso era seguro para evitar conflito de posicao, mas em carga alta aumentava a fila de transacoes. Alem disso, algumas escritas concorrentes nao tinham retry para deadlock/lock wait temporario. O Nginx tambem podia bufferizar respostas de video, adicionando custo extra em streaming.

### O que foi feito

1. `php/app.php` recebeu helpers de retry para erros transientes de banco.
2. A criacao de modulo passou a usar lock curto por curso/topico com `GET_LOCK`.
3. A insercao de aula passou a tentar novamente quando existe conflito temporario de posicao.
4. Suporte, resposta de suporte, avaliacao e progresso passaram a usar retry controlado.
5. O progresso do aluno passou a localizar matricula por JOIN em uma consulta.
6. O streaming de video passou a enviar `X-Accel-Buffering: no`.
7. `docker/php/nginx.conf` desativou `fastcgi_buffering` para evitar buffering de video em arquivo temporario.
8. `docker/php/php-fpm.conf` passou a iniciar mais workers aquecidos.
9. `docker-compose.yml` passou a configurar `innodb-lock-wait-timeout=10` no MySQL e variaveis de retry no backend.
10. `php/.env.example` recebeu as variaveis `DB_RETRY_ATTEMPTS`, `DB_RETRY_BASE_USLEEP` e `DB_NAMED_LOCK_TIMEOUT_SECONDS`.

### Validacoes depois da correcao

Foram executados:

```powershell
docker compose up --build -d
docker compose exec -T backend php -l /app/php/app.php
docker compose exec -T backend php -l /app/php/public/index.php
npm.cmd run verify:flows
npm.cmd run stress:flows -- --users 500 --duration 12 --ramp 10 --timeout 30000 --think 250 --publish-limit 3 --support-limit 90 --reply-limit 90 --assessment-limit 45 --progress-limit 150 --seed-tickets 30
npm.cmd run stress:flows -- --users 1000 --duration 10 --ramp 10 --timeout 30000 --think 250 --publish-limit 3 --support-limit 90 --reply-limit 90 --assessment-limit 45 --progress-limit 150 --seed-tickets 30
```

Resultados:

- 500 usuarios virtuais: 1320 requests, 100% de sucesso, 0 falhas, p95 de 13860 ms e 3/3 aulas publicadas.
- 1000 usuarios virtuais: 1846 requests, 99.9% de sucesso, 1 timeout, p95 de 22738 ms e 2/3 aulas publicadas.

### Resultado

A correcao melhorou muito a estabilidade sem mudar o modelo de publicacao do professor. O sistema agora sustenta melhor 500 usuarios virtuais no Docker local. Para 1000 usuarios virtuais, a taxa de sucesso ficou alta, mas a latencia ainda e grande e o PHP-FPM ainda atinge `pm.max_children`; portanto, 1000 usuarios deve ser tratado como stress tecnico, nao como promessa confortavel de producao.

## Registro de ajuste: memoria do backend

### Problema identificado

Depois dos testes de stress, parecia tentador aumentar apenas `pm.max_children` para aceitar mais requisicoes simultaneas. Foi testado subir o PHP-FPM de 192 para 224 workers, mas o resultado piorou: em 1000 usuarios virtuais a taxa de sucesso caiu para 30.9%. O container nao foi encerrado por falta de memoria (`OOMKilled=false`) e usou cerca de 385 MiB de um limite de 2 GiB.

### Causa tecnica

O gargalo nao era memoria bruta do container. O problema era excesso de concorrencia chegando ao PHP/MySQL ao mesmo tempo. Aumentar workers sem aumentar CPU, banco e rede pode piorar fila, locks e timeouts.

### O que foi feito

1. O backend ganhou limite explicito no Docker: `BACKEND_MEMORY_LIMIT=1g`.
2. O backend ganhou reserva de memoria: `BACKEND_MEMORY_RESERVATION=384m`.
3. Foi definido `pids_limit=384` para manter margem para Nginx, PHP-FPM e processos auxiliares.
4. O PHP ficou com `memory_limit=256M`, evitando que uma requisicao isolada consuma memoria demais.
5. O upload continuou limitado a `160M`, alinhado com `MAX_VIDEO_UPLOAD_BYTES=167772160`.
6. O PHP-FPM voltou para o perfil mais estavel: `pm.max_children=192`.
7. Videos novos em `CPSENC3` passaram a usar blocos de 256 KB em vez de 1 MB, reduzindo memoria temporaria por streaming/range.
8. O streaming limpa buffers antes de enviar video e interrompe trabalho se a conexao do player cair.
9. Migracoes de usuarios, conteudos e videos antigos passaram a processar dados em lotes (`DB_BATCH_SIZE=200`) em vez de carregar tabelas inteiras.

### Resultado

O backend agora tem memoria previsivel no Docker sem abrir concorrencia demais. Com 300 usuarios virtuais, o fluxo completo passou com 100% de sucesso e o backend usou cerca de 228.9 MiB de 1 GiB. Com 500 usuarios virtuais, o backend usou cerca de 292.2 MiB de 1 GiB e nao sofreu OOM kill, mas gerou HTTP 502 por saturacao do PHP-FPM. Portanto, para VPS maior, o ajuste correto nao e apenas aumentar memoria: e repetir stress medindo CPU, RAM, conexoes MySQL, locks e latencia.

## Conclusao

O CPS Academy e um projeto com identidade clara: uma plataforma educacional para cursos de tecnologia com separacao entre aluno e professor. A base backend esta consistente, testada e com bons limites de permissao. O frontend tem boa ambicao visual e recursos acima do basico, principalmente na pagina de aula, widget de conta, tutorial e acessibilidade.

O principal desafio agora nao e "criar do zero", e sim alinhar as partes: conectar todas as telas aos endpoints existentes, reduzir duplicacao visual, limpar assets antigos e endurecer seguranca/erros para um uso mais proximo de producao.
