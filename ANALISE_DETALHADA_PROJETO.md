# Analise detalhada do projeto CPS Academy

Este documento analisa o que o projeto representa e descreve, arquivo por arquivo, o papel de cada parte do site em `C:\Users\alanb\Downloads\WEB`.

Foram considerados como projeto principal os arquivos de codigo, configuracao, paginas, estilos, scripts, assets e vendor local. Pastas geradas ou operacionais tambem sao comentadas no final, mas nao sao tratadas como codigo-fonte a ser mantido manualmente.

## O que este projeto representa

O projeto representa uma plataforma educacional chamada **CPS Academy**, voltada para cursos de programacao e acompanhamento de aprendizagem. Ele mistura uma experiencia visual de produto digital com funcionalidades reais de LMS: login de aluno/professor, catalogo de cursos, trilhas, aulas, progresso, publicacao de videoaulas, suporte ao aluno e avaliacao.

Em termos de produto, ele aponta para tres publicos:

- **Aluno:** entra, escolhe cursos, acompanha progresso, assiste aulas e envia duvidas.
- **Professor:** publica aulas, responde chamados e avalia estudantes.
- **Instituicao/administracao:** consegue provisionar dados, controlar usuarios e manter cursos pelo backend PHP/MySQL atual.

Em termos tecnico-pedagogicos, o projeto representa uma ponte entre prototipo visual e sistema funcional. O frontend ainda tem alguns dados estaticos e telas desenhadas manualmente, mas agora existe um backend PHP/MySQL real para login, cursos, progresso, aulas e suporte. O backend Django anterior fica como legado tecnico do projeto. Isso deixa o projeto em um estagio intermediario: mais robusto que uma landing page, mas ainda precisando alinhar todas as telas aos dados reais da API.

## Arquitetura geral

- **Frontend estatico:** `index.html`, `html/`, `css/`, `js/`, `assets/`, `videos/`, `vendor/`.
- **Backend principal:** PHP 8 + MySQL em `php/`, respondendo as rotas usadas pelo frontend.
- **Backend legado:** Django REST em `backend/`, mantido como referencia historica e alternativa tecnica, mas nao e mais o fluxo principal de subida local.
- **Execucao local atual:** frontend na porta `5520`; backend PHP/MySQL na porta `8020`.
- **Persistencia local atual:** MySQL no banco `cps_academy`; `php/.env` fica local e ignorado pelo Git.
- **Execucao recomendada:** Docker Compose com containers `mysql`, `backend` e `frontend`.
- **Autenticacao:** token da API, salvo no navegador em `localStorage`.
- **Acessibilidade:** VLibras, tutorial interativo, textos ARIA, reducao de movimento e cuidados de performance.

## Registro de dockerizacao: um comando para frontend, backend e banco

### Objetivo

Foi criada uma estrutura Docker para subir o projeto com um comando so, evitando conflitos de Node, PHP, MySQL, PATH do Windows e ambiente virtual Python. O comando recomendado passa a ser:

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

### Segurança e isolamento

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

1. `APP_ENCRYPTION_KEY` foi adicionada como chave obrigatoria de criptografia.
2. Dados pessoais de usuario passaram a ser criptografados em repouso. O e-mail fica criptografado e pesquisavel por HMAC, sem depender de e-mail puro no banco.
3. Nome, sobrenome e avatar do usuario passaram a ser gravados criptografados.
4. Textos sensiveis de aulas, legendas, suporte e feedback de avaliacao passaram a ser criptografados antes de gravar no MySQL.
5. Videos enviados por upload passaram a ser criptografados com AES-256-GCM.
6. Uploads de video passaram da pasta publica `php/public/uploads/` para `php/storage/private/videos`.
7. Videos protegidos passaram a ser servidos por rota autenticada: `/api/v1/learning/lessons/{id}/video/`.
8. O player do aluno passou a buscar video protegido com token `Authorization` e usar Blob temporario no navegador.
9. URLs externas de video foram desativadas por padrao, porque o backend nao consegue criptografar conteudo hospedado fora do sistema.
10. Tokens de login passaram a ter expiracao configuravel.
11. Login recebeu limite de tentativas por e-mail/IP para reduzir risco de forca bruta.
12. Erros internos deixaram de mostrar detalhe de banco para o usuario.
13. Chamados de suporte passaram a validar se o usuario tem permissao antes de responder.
14. Avaliacoes passaram a validar professor dono do curso e aluno matriculado.
15. `SEGURANCA_AUDITORIA.md` foi criado com nota, riscos e prioridades.
16. `scripts/security-audit.ps1` foi criado como tester automatico de controles de seguranca.

### Nota atual

Depois dessas correcoes, a nota tecnica de seguranca do projeto ficou em **78% / 100%** para uso local/TCC. Ainda nao e producao real, porque faltam HTTPS, segredo de producao fora do repositorio, cookie `HttpOnly`, backup, monitoramento e varredura de malware em uploads.

### Banco visivel para usuario

No Docker Compose, o MySQL nao publica `3306:3306`. Isso significa que o usuario acessa apenas:

- Frontend: `http://127.0.0.1:5520/html/site.html`
- Backend: `http://127.0.0.1:8020/api/docs/`

O banco fica interno na rede Docker e e acessado apenas pelo backend.

### Risco residual importante

A chave `APP_ENCRYPTION_KEY` local existe no exemplo para facilitar o TCC e permitir que o projeto suba com um comando. Em producao, essa chave deve ser trocada e armazenada como segredo do provedor. Se a chave for perdida, dados criptografados e videos nao poderao ser recuperados.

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
8. `rodar-projeto.ps1` passou a abrir o backend PHP/MySQL em vez do backend Django.
9. `.vscode/tasks.json` passou a executar o backend PHP/MySQL na tarefa "Rodar backend".
10. `README.md`, `php/README.md` e `package.json` passaram a documentar comandos manuais para o novo backend.

### Banco e usuarios

O banco principal agora e `cps_academy` no MySQL local. O setup cria as tabelas necessarias, cadastra dados demo e garante os usuarios de teste:

- Aluno: `aluno.cps@etec.sp.gov.br` / `2026`
- Professor: `professor.cps@etec.sp.gov.br` / `etec2026`

Tambem foi corrigido um detalhe importante do MySQL no Windows: dependendo da conexao, o MySQL pode tratar `127.0.0.1` e `localhost` como hosts diferentes. Por isso o setup agora cria/permissona o usuario MySQL tanto para `127.0.0.1` quanto para `localhost`, evitando erro de acesso negado ao banco.

### Validacoes realizadas

- Sintaxe PHP validada em `php/app.php`, `php/public/index.php` e `php/setup-database.php`.
- Sintaxe PowerShell validada em `scripts/setup-php-mysql.ps1`, `scripts/start-php-backend.ps1` e `rodar-projeto.ps1`.
- Setup MySQL executado com sucesso.
- Login do aluno testado com senha `2026`.
- Login do professor testado com senha `etec2026`.
- Endpoint de cursos testado retornando os cursos demo.

### Conclusao da migracao

O projeto agora tem um caminho principal de backend em PHP + MySQL, mais alinhado com a decisao de usar MySQL e futuramente Docker. A pasta Django fica preservada como legado, mas outro membro do grupo deve seguir o README atual e usar os scripts PHP/MySQL para subir o projeto sem depender de Python ou ambiente virtual.

## Raiz do projeto

### `.gitignore`

Define o que nao deve ser versionado: `node_modules/`, `tools/`, `.codex-checks/`, `.codex-run/`, `dados-importantes/`, `.agents/`, `.runtime-logs/`, `backend/media/`, `backend/.venv/`, `backend/db.sqlite3`, `php/.env`, `php/public/uploads/`, `.env`, logs e caches Python. Esta correto para proteger dependencias, banco local, uploads e segredos.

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

### `.vercelignore`

Arquivo adicionado para deploy na Vercel. Impede envio de `node_modules/`, `tools/`, `backend/.venv/`, banco local, `.env`, `backend/media/`, `php/.env`, `php/public/uploads/`, caches, logs e artefatos operacionais. Isto evita publicar dependencias locais, segredos e arquivos muito pesados.

### `.netlifyignore`

Arquivo adicionado para deploy na Netlify. Usa a mesma lista de exclusao do deploy limpo: dependencias locais, runtime local, caches Python, banco SQLite, `.env`, `php/.env`, uploads e logs.

### `.dockerignore`

Arquivo adicionado para builds Docker. Evita copiar para a imagem pastas locais gigantes ou sensiveis, principalmente `tools/`, `backend/.venv/`, `backend/.env`, `backend/db.sqlite3`, `backend/media/`, `php/.env`, `php/public/uploads/`, caches e logs.

### `scripts/secure-static-server.js`

Servidor estatico seguro do frontend. Atende somente `html/`, `css/`, `js/`, `assets/`, `videos/`, `vendor/` e `index.html`, com cabecalhos de seguranca e bloqueio de caminhos suspeitos. Substitui o uso direto de `http-server` no script `frontend`.

### `rodar-projeto.bat`

Atalho Windows para abrir duas janelas: backend PHP/MySQL em `127.0.0.1:8020` e frontend em `127.0.0.1:5520`. E util para usuario final/local e nao depende mais de `backend/.venv`.

### `rodar-projeto.ps1`

Script principal chamado pelo `rodar-projeto.bat`. Ele normaliza a variavel de ambiente `Path` do processo antes de iniciar backend e frontend, removendo a duplicidade `Path`/`PATH` que pode aparecer no Windows. Apos a correcao, o frontend passou a ser iniciado pelo `node.exe` diretamente (`node scripts/secure-static-server.js`), evitando passar por `npm` com ambiente duplicado.

### `abrir-vscode.bat`

Atalho para abrir a pasta no VS Code. Tenta usar `code` no PATH e, se nao encontrar, tenta `Code.exe` em `%LOCALAPPDATA%`. E puramente operacional.

### `usar-node-local.bat`

Atalho para abrir um terminal com Node local. Antes ele alterava `PATH` diretamente no Batch, o que podia manter ou agravar a duplicidade `Path`/`PATH`. Agora ele delega para `scripts/usar-node-local.ps1`, que limpa as duas variaveis do processo e recria apenas `Path`.

### `scripts/usar-node-local.ps1`

Script adicionado para preparar o Node local com seguranca no Windows. Ele monta o PATH do processo com `tools\node` e o valor atual, remove `Path` e `PATH`, e recria somente `Path`. Depois abre `cmd` mostrando as versoes de Node e NPM.

## Registro de incidente: conflito `Path`/`PATH` no deploy

### Sintoma relatado

Ao tentar subir o projeto, aparecia um conflito relacionado a `path/PATH`. A primeira suspeita era colisao de arquivos ou pastas com nomes iguais diferenciados apenas por maiusculas e minusculas, algo comum quando um projeto sai do Windows e vai para um ambiente Linux/case-sensitive.

### Causa raiz encontrada

A varredura completa nao encontrou arquivos duplicados por case, ou seja, nao havia um arquivo `path` e outro `PATH` no projeto. O problema real estava no ambiente do Windows: o processo tinha as duas variaveis de ambiente `Path` e `PATH` ao mesmo tempo.

No Windows, nomes de variaveis de ambiente nao diferenciam maiusculas/minusculas na pratica, mas algumas ferramentas multiplataforma, principalmente Node, NPM e ferramentas de deploy, enxergam as duas chaves separadas. O Node confirmou o ambiente duplicado ao listar `PATH,Path` em `process.env`. Isso pode causar erro de conflito ao executar scripts, instalar dependencias, empacotar ou enviar o projeto.

Tambem foi identificado um risco paralelo de deploy: a pasta do projeto continha itens locais grandes ou sensiveis, como `tools/`, `backend/.venv/`, `backend/.env`, `backend/db.sqlite3`, caches e arquivos gerados. O `.gitignore` ja protegia varios desses itens no Git, mas uploads por pasta/zip ou plataformas especificas podem precisar de ignores proprios.

Apos o teste de login, tambem foi identificado que o banco local estava sem os usuarios demo. O comando `seed_demo_data` foi executado para recriar aluno e professor com as senhas definidas no ambiente. Para o grupo baixar o projeto com menos atrito, `backend/.env.example` passou a trazer SQLite como banco local padrao e senhas demo conhecidas: aluno `2026` e professor `etec2026`.

### O que foi corrigido

1. `rodar-projeto.ps1` passou a limpar o ambiente do processo removendo `Path` e `PATH` e recriando apenas `Path`.
2. `rodar-projeto.ps1` passou a iniciar o frontend pelo `node.exe` diretamente, usando `node scripts/secure-static-server.js`, reduzindo a chance de o `npm` herdar o ambiente duplicado.
3. `usar-node-local.bat` deixou de modificar `PATH` diretamente.
4. `scripts/usar-node-local.ps1` foi criado para preparar o terminal com Node local e normalizar `Path`/`PATH`.
5. `.vercelignore`, `.netlifyignore` e `.dockerignore` foram adicionados para impedir que deploys enviem dependencias locais, ambiente virtual, banco local, `.env`, uploads, caches e logs.
6. `backend/.env.example` foi ajustado para usar SQLite por padrao em desenvolvimento local, evitando depender de MySQL para o primeiro teste.
7. `README.md` e `backend/README.md` passaram a documentar como criar `.env`, instalar dependencias, rodar migrations, criar dados demo e subir backend/frontend.

### Arquivos envolvidos na correcao

- `rodar-projeto.ps1`
- `usar-node-local.bat`
- `scripts/usar-node-local.ps1`
- `.vercelignore`
- `.netlifyignore`
- `.dockerignore`
- `backend/.env.example`
- `README.md`
- `backend/README.md`

### Validacoes realizadas

- Checagem de duplicidade de caminhos por maiuscula/minuscula: nenhum conflito encontrado.
- Checagem do ambiente antes da correcao: o processo tinha `Path` e `PATH`.
- Checagem do ambiente apos a rotina de limpeza: restou apenas `Path`.
- Checagem de sintaxe PowerShell: OK.
- Checagem de sintaxe JavaScript com `node --check`: OK.
- Checagem Django com `manage.py check`: OK, sem issues.
- Simulacao de pacote limpo de deploy: cerca de 110 arquivos e 20.7 MB, sem `tools/`, `.venv`, `.env`, banco local e caches.
- Login demo testado na API em `127.0.0.1:8020`: aluno e professor retornaram HTTP 200.

### Conclusao do incidente

O erro nao era uma colisao real de arquivos `path/PATH`. A causa era a duplicidade da variavel de ambiente `Path`/`PATH` no Windows, somada ao risco de empacotamento de arquivos locais que nao deveriam ir para producao. A correcao normaliza o ambiente antes de executar Node/NPM, documenta ignores especificos para deploy e deixa o projeto mais previsivel para outro integrante baixar, instalar dependencias e subir backend/frontend.

### `teclado login.jpg`

Imagem grande de teclado na raiz, com cerca de 1,3 MB. Nao encontrei referencia direta a ela no HTML/CSS/JS atual. Parece asset antigo ou versao de trabalho. Pode ser movida para `assets/arquivo-morto/` ou removida se nao for necessaria.

## Configuracao do VS Code

### `.vscode/settings.json`

Define UTF-8 e configura o Live Server na raiz e porta `5520`. A injecao manual de `tools\node` no PATH foi removida para evitar duplicidade `Path`/`PATH` no terminal integrado do Windows.

### `.vscode/tasks.json`

Cria duas tarefas:

- `Rodar frontend`: executa `npm.cmd run frontend`.
- `Rodar backend`: executa `scripts\start-php-backend.ps1`, preparando o MySQL e subindo a API PHP em `127.0.0.1:8020`.

Ajuda a padronizar execucao local no VS Code.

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

### `html/mobile-test.html`

Pagina utilitaria de teste local. Se estiver em `localhost`, injeta uma sessao fake de aluno no `localStorage` e redireciona para `site.html`; se nao estiver em host local, redireciona para login.

Ponto de atencao:

- Deve permanecer restrita a desenvolvimento. Ela e segura o bastante por checar host local, mas nao deveria ser publicada como rota publica em producao.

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

Ponto de atencao:

- Exige token de `localStorage`. Se o token expira, remove `apiToken` e `apiUser`.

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
- Publicacao por upload depende da robustez do backend/transcode.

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

Pontos de atencao:

- Muito conteudo textual hardcoded dentro do JS.
- Depende de script externo `https://vlibras.gov.br/app/vlibras-plugin.js`.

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

### `assets/teclado-gamer-cps-academy.png`

Imagem de teclado nao referenciada no site atual. Provavel asset de design/experimento.

### `assets/teclado-gamer-cps-academy.svg`

SVG grande, cerca de 1,6 MB, nao referenciado. Para SVG, e pesado. Deve ser mantido apenas se for fonte visual editavel necessaria.

### `assets/teclado-gamer-cps-academy-fundo-v2.png`

Imagem nao usada atualmente. Parece variacao com fundo.

### `assets/teclado-gamer-cps-academy-site-colors-v3.png`

Imagem nao usada atualmente. Parece tentativa de adequar a paleta do site.

### `assets/teclado-gamer-cps-academy-wine-rose-v4.png`

Imagem nao usada atualmente. Parece versao da identidade vinho/rose.

### `assets/teclado-gamer-original-extraido.png`

Imagem nao usada atualmente. Provavel extracao original do teclado.

### `assets/teclado-gamer-roxo-azul-claro-v6.png`

Imagem nao usada atualmente. Provavel variacao azul/roxo.

### `assets/teclado-gamer-roxo-azul-v5.png`

Imagem nao usada atualmente. Provavel variacao azul/roxo mais escura.

### `videos/hero-tech-poster.png`

Poster do video da hero na landing. Usado em `site.html` e CSS. Tamanho razoavel para hero ampla.

### `videos/hero-tech-web.mp4`

Video decorativo da hero. Carregado preguiçosamente por `performance.js`. Tamanho por volta de 1 MB, bom para video de fundo.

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

Entrada publica do backend PHP. Ele importa `php/app.php` e chama o roteador da aplicacao. O servidor embutido do PHP aponta para esta pasta, deixando somente `php/public/` exposto como raiz publica.

### `php/setup-database.php`

Script CLI de preparacao do banco. Deve ser executado pelo PowerShell via `scripts/setup-php-mysql.ps1`. Ele cria o banco, tabelas, usuarios MySQL da aplicacao, dados demo e contas de teste.

### `php/README.md`

Documento rapido especifico do backend PHP/MySQL. Mostra comandos de setup, comando de subida da API e usuarios demo.

### `scripts/setup-php-mysql.ps1`

Script Windows para preparar o MySQL local. Ele:

- Cria `php/.env` a partir de `php/.env.example`, se ainda nao existir.
- Verifica a porta `3306` por conexao TCP.
- Inicia `tools/start-mysql.ps1` se o MySQL local ainda nao estiver ativo.
- Executa `php/setup-database.php`.

### `scripts/start-php-backend.ps1`

Script Windows para subir a API. Ele prepara o banco chamando `scripts/setup-php-mysql.ps1` e depois sobe o servidor PHP em `http://127.0.0.1:8020/api/docs/`.

Ponto importante:

- A janela fica ocupada enquanto o backend estiver ligado. Para parar, use `CTRL + C`.

## Backend legado Django: arquivos principais

### `backend/.gitignore`

Ignora `.env`, `.venv/`, `db.sqlite3`, caches Python e relatorios de cobertura. Correto para backend Django local.

### `backend/.env.example`

Modelo de variaveis de ambiente. Agora usa SQLite como padrao local para facilitar a primeira execucao por outros integrantes do grupo. Tambem documenta debug, secret key, hosts, CORS, senhas demo de seed, producao, MySQL opcional, throttle e limites de upload.

Ponto forte:

- Tem orientacao clara para producao.

### `backend/README.md`

Documenta a API CPS Academy: estrutura, execucao local, autenticacao, endpoints e seguranca. E util, mas alguns acentos podem aparecer estranhos em terminais mal configurados; o arquivo em si esta em UTF-8.

### `backend/requirements.txt`

Dependencias Python: Django 6, DRF, CORS headers, drf-spectacular e imageio-ffmpeg. E enxuto e coerente.

### `backend/manage.py`

Entrypoint padrao do Django. Define `DJANGO_SETTINGS_MODULE=config.settings`.

### `backend/config/settings.py`

Configuracao central do Django. Define apps, middleware, banco, auth user customizado, DRF token auth, throttling, CORS, media, static, upload de video e hardening basico para producao.

Pontos fortes:

- Usa variaveis de ambiente.
- Tem `DEBUG=false` com cookies seguros, HSTS e SSL redirect.
- CORS local esta alinhado com frontend.

Ponto de atencao:

- `SECRET_KEY` tem fallback inseguro para desenvolvimento; correto localmente, mas producao exige `.env`.

### `backend/config/urls.py`

Rotas globais:

- Admin.
- Auth.
- Learning.
- Teaching.
- OpenAPI schema.
- Swagger docs.
- Media em DEBUG.

### `backend/config/asgi.py`

Entrypoint ASGI padrao.

### `backend/config/wsgi.py`

Entrypoint WSGI padrao.

### `backend/config/__init__.py`

Marca `config` como pacote Python. Sem logica.

## Backend legado Django: app `accounts`

### `backend/apps/accounts/models.py`

Define usuario customizado com email como login e papel `student`/`teacher`. Remove `username`, usa `UserManager`, define `full_name`, `is_teacher` e `is_student`.

Ponto forte:

- Modelo simples e alinhado ao dominio.

### `backend/apps/accounts/serializers.py`

Serializers de usuario, usuario publico, registro, login e resposta auth. Valida senha com validadores Django. O cadastro publico deixa `role` read-only, impedindo auto-criacao de professor.

### `backend/apps/accounts/views.py`

Endpoints:

- Register.
- Login.
- Logout.
- Me.

Ponto forte:

- `auth_payload` apaga tokens antigos e cria token novo, reduzindo sessoes antigas.

### `backend/apps/accounts/urls.py`

Mapeia `register/`, `login/`, `logout/`, `me/`.

### `backend/apps/accounts/admin.py`

Configura admin do usuario customizado. Lista email, nome, papel e staff. Permite criar usuarios com email e papel.

### `backend/apps/accounts/apps.py`

Config do app `apps.accounts`, nome "Contas".

### `backend/apps/accounts/tests.py`

Testa registro seguro, login invalido, rotacao de token e logout. Boa cobertura para o fluxo principal de autenticacao.

### `backend/apps/accounts/__init__.py`

Marcador de pacote. Sem logica.

### `backend/apps/accounts/migrations/0001_initial.py`

Migration inicial do usuario customizado.

### `backend/apps/accounts/migrations/__init__.py`

Marcador de pacote de migrations.

## Backend legado Django: app `learning`

### `backend/apps/learning/models.py`

Modela a parte central do LMS:

- `Category`
- `Course`
- `CourseModule`
- `Lesson`
- `CourseEnrollment`
- `LessonProgress`

Pontos fortes:

- Constraints para posicao unica de modulo/aula.
- Separacao clara entre curso, modulo e aula.
- Progresso associado a matricula.

### `backend/apps/learning/serializers.py`

Serializa categorias, aulas, cursos, modulos, progresso e matriculas. Tambem valida upload de video e cria aulas.

Pontos fortes:

- `PublicUserSerializer` evita expor email do instrutor em dados publicos.
- Valida extensao, content-type e tamanho de video.
- Calcula progresso por aulas publicadas com video.

Ponto de atencao:

- Transcode acontece no `create`; se falhar, precisa tratamento transacional/limpeza.

### `backend/apps/learning/views.py`

ViewSets de categoria, curso, matricula e aula. Define permissoes por acao.

Pontos fortes:

- Catalogo publico apenas mostra cursos publicados.
- Professor so gerencia seus cursos/aulas.
- Aluno precisa se matricular para registrar progresso.

### `backend/apps/learning/permissions.py`

Permissoes `IsStudent` e `IsTeacher`. Simples, claras e reutilizadas tambem em `teaching`.

### `backend/apps/learning/video_processing.py`

Helper para detectar necessidade de transcode e converter video para MP4 H.264/AAC com `imageio-ffmpeg`.

Pontos fortes:

- Gera arquivo mais compativel com navegador.
- Usa `+faststart`.

Pontos de atencao:

- Chamada e sincrona; uploads grandes podem travar requisicao.
- Erros viram `RuntimeError`.

### `backend/apps/learning/urls.py`

Registra rotas via `DefaultRouter`: categorias, cursos, matriculas e aulas.

### `backend/apps/learning/admin.py`

Admin para categorias, cursos, aulas, matriculas e progresso. Inclui inline de modulos em cursos.

### `backend/apps/learning/apps.py`

Config do app `apps.learning`, nome "Aprendizagem".

### `backend/apps/learning/tests.py`

Testes de matricula, progresso, ordenacao por progresso, permissao de curso, publicacao de aula, privacidade de email, upload invalido, listagem de aulas do professor e exclusao.

Ponto forte:

- E a melhor cobertura de testes do projeto.

### `backend/apps/learning/management/commands/seed_demo_data.py`

Popula dados de desenvolvimento: professor, aluno, categorias, 9 cursos, modulos e matriculas. Exige senhas por variavel de ambiente e so roda com `DEBUG=true`.

Ponto de atencao:

- As aulas base sao criadas com `published=False`; uma instalacao nova pode parecer sem aulas publicadas.

### `backend/apps/learning/management/commands/transcode_lesson_videos.py`

Comando para transcodificar videos ja enviados. Aceita `--force`.

### `backend/apps/learning/__init__.py`

Marcador de pacote.

### `backend/apps/learning/management/__init__.py`

Marcador de pacote para comandos Django.

### `backend/apps/learning/management/commands/__init__.py`

Marcador de pacote para comandos.

### `backend/apps/learning/migrations/0001_initial.py`

Migration inicial de categorias, cursos, modulos, aulas, matriculas e progresso.

### `backend/apps/learning/migrations/0002_lesson_video_file.py`

Adiciona campo `video_file` em `Lesson`.

### `backend/apps/learning/migrations/0003_lesson_created_by.py`

Adiciona `created_by` na aula, permitindo saber qual professor publicou.

### `backend/apps/learning/migrations/__init__.py`

Marcador de pacote de migrations.

## Backend legado Django: app `teaching`

### `backend/apps/teaching/models.py`

Modela fluxo pedagogico:

- `Assessment`: nota e feedback por aluno/curso/professor.
- `SupportTicket`: chamado do aluno.
- `SupportMessage`: mensagens no chamado.

Pontos fortes:

- Assessment tem score limitado de 0 a 10.
- Ticket tem status claro.

### `backend/apps/teaching/serializers.py`

Serializers de avaliacao, ticket e mensagem. Usa `UserSerializer` completo para aluno/professor em algumas respostas.

Ponto de atencao:

- Em tickets/assessments autenticados, expor email pode ser aceitavel internamente, mas vale revisar se aluno deve ver dados completos de professor/aluno.

### `backend/apps/teaching/views.py`

ViewSets de avaliacao e suporte. Regras:

- Professor cria/edita avaliacoes.
- Aluno ve suas avaliacoes.
- Professor ve tickets do seu curso, tickets atribuidos ou tickets sem curso.
- Aluno cria tickets e ve os seus.
- Professor responde e assume ticket.

Ponto forte:

- Regras de acesso sao bem pensadas para multi-perfil.

### `backend/apps/teaching/urls.py`

Registra rotas de `assessments` e `support-tickets`.

### `backend/apps/teaching/admin.py`

Admin para avaliacoes e tickets, com mensagens inline.

### `backend/apps/teaching/apps.py`

Config do app `apps.teaching`, nome "Gestao pedagogica".

### `backend/apps/teaching/tests.py`

Testa professor assumindo/respondendo ticket e isolamento de ticket de outro curso. Boa cobertura do risco principal.

### `backend/apps/teaching/__init__.py`

Marcador de pacote.

### `backend/apps/teaching/migrations/0001_initial.py`

Migration inicial de assessments, support tickets e messages.

### `backend/apps/teaching/migrations/__init__.py`

Marcador de pacote de migrations.

## Backend legado Django: pacote `apps`

### `backend/apps/__init__.py`

Marcador do pacote raiz `apps`. Sem logica.

## Banco e midia local

### `backend/db.sqlite3`

Banco local de desenvolvimento, ignorado pelo Git. No estado analisado havia:

- 2 usuarios.
- 3 categorias.
- 9 cursos publicados.
- 40 modulos.
- 16 aulas.
- 1 aula publicada com video.
- 9 matriculas.
- 1 chamado de suporte.

Nao deve ser publicado.

### `backend/media/`

Uploads locais. No estado analisado havia um video em `backend/media/lessons/videos/`. Deve ser tratado como dado runtime, nao codigo-fonte.

## Pastas geradas ou operacionais

### `node_modules/`

Dependencias NPM instaladas. Nao deve ser analisada como codigo do projeto nem versionada.

### `backend/.venv/`

Ambiente virtual Python. Nao deve ser versionado. Necessario para rodar localmente se os scripts apontam para ele.

### `.npm-cache/`

Cache local do NPM. Nao e codigo do projeto.

### `.codex-checks/`

Artefatos de verificacoes/execucoes anteriores, incluindo perfis e screenshots de navegador. Nao e codigo do projeto.

### `.codex-run/`

Logs operacionais vazios ou temporarios. Nao e codigo do projeto.

### `.agents/`

Pasta operacional/local. Esta no `.gitignore`; nao e parte funcional do site.

### `.git/`

Existe como pasta, mas `git status` indicou que a raiz nao e um repositorio Git valido. Parece pasta incompleta/vazia. Se quiser controle de versao, vale reinicializar corretamente ou corrigir essa estrutura.

## Principais lacunas por prioridade

1. Corrigir `pagina2.html` para carregar `api.js` antes de `pagina2.js`.
2. Ajustar `login.js` para diferenciar credencial invalida de servidor indisponivel.
3. Integrar `professor-avaliar.html`/`professor.js` ao endpoint real de `assessments`.
4. Melhorar fluxo de upload/transcode com transacao, tratamento de erro e limpeza de arquivo.
5. Consolidar CSS, removendo camadas duplicadas e redefinicoes acumuladas.
6. Otimizar/remover assets de teclado nao usados.
7. Considerar estrategia mais segura que `localStorage` para token em producao.
8. Ajustar `seed_demo_data.py` para publicar ao menos algumas aulas demo com video/URL, se o objetivo for demonstracao completa.

## Conclusao

O CPS Academy e um projeto com identidade clara: uma plataforma educacional para cursos de tecnologia com separacao entre aluno e professor. A base backend esta consistente, testada e com bons limites de permissao. O frontend tem boa ambicao visual e recursos acima do basico, principalmente na pagina de aula, widget de conta, tutorial e acessibilidade.

O principal desafio agora nao e "criar do zero", e sim alinhar as partes: conectar todas as telas aos endpoints existentes, reduzir duplicacao visual, limpar assets antigos e endurecer seguranca/erros para um uso mais proximo de producao.
