# Boas praticas de programacao - CPS Academy

Data da criacao: 2026-08-10

Este documento define as regras de manutencao do codigo do CPS Academy. Ele existe para que qualquer integrante do grupo consiga alterar o projeto sem quebrar o backend, o frontend, o banco ou a seguranca ja aplicada.

As referencias oficiais usadas para justificar decisoes tecnicas ficam em `docs/REFERENCIAS_OFICIAIS.md`. Antes de mudar seguranca, Docker, PHP, MySQL, headers HTTP ou padrao de commit, confira esse arquivo.

## Arquitetura oficial

A estrutura atual do projeto deve ser mantida assim:

```text
Frontend: HTML, CSS e JavaScript em html/, css/ e js/
Backend: PHP em php/
Banco: MySQL via Docker
Execucao: Docker Compose
Servidor backend Docker: Nginx + PHP-FPM
```

O backend antigo em Python/Django foi removido. Novas funcionalidades de servidor devem ser feitas em PHP, principalmente em `php/app.php` ou em novos arquivos PHP dentro de `php/` se o codigo crescer demais.

## Regras gerais de codigo limpo

1. Use nomes claros para funcoes, variaveis, campos e rotas.
2. Evite duplicar regras. Se a mesma validacao aparece em mais de um lugar, crie ou reutilize uma funcao central.
3. Nao misture regra de negocio com apresentacao visual quando for possivel separar.
4. Mantenha funcoes pequenas quando a mudanca for nova. Arquivos antigos grandes podem ser refatorados aos poucos.
5. Nao crie codigo morto, comentado ou arquivos de teste soltos no projeto.
6. Antes de adicionar dependencia nova, confirme se ela realmente resolve um problema que o projeto ja tem.
7. Nao grave senhas, tokens, chaves ou dados privados diretamente no codigo.
8. Toda mudanca que altera login, permissoes, upload, banco ou video precisa de teste manual no Docker.

## Backend PHP

### Padrao obrigatorio

- Todas as entradas recebidas por request devem passar por validacao no PHP.
- Toda consulta SQL com dados do usuario deve usar PDO com prepared statements.
- Dados sensiveis devem continuar passando pela camada de criptografia antes de gravar.
- Erros internos nao devem mostrar detalhes de banco ou stack trace ao usuario.
- Permissoes devem ser verificadas no backend, nunca apenas no frontend.
- Nao versionar `APP_ENCRYPTION_KEY`; em local/Docker a chave deve ser gerada no storage, e em producao deve vir de segredo do provedor.

### Validacao

Use as funcoes centrais ja criadas em `php/app.php`, como:

- `cps_clean_text`
- `cps_clean_email`
- `cps_clean_person_name`
- `cps_clean_password`
- `cps_clean_url`
- `cps_clean_avatar_url`

Quando criar um endpoint novo, defina:

- Quais campos sao obrigatorios.
- Tamanho maximo de cada campo.
- Tipo esperado.
- Quem pode executar a acao.
- O que deve ser criptografado.

### Banco de dados

- O MySQL nao deve ser exposto ao usuario final.
- O fluxo correto e sempre `Frontend -> Backend PHP -> MySQL`.
- Evite criar tabela ou coluna sem documentar o motivo.
- Se mudar estrutura de tabela em `php/app.php`, atualize tambem a documentacao.
- Nao confie em validacao do navegador para proteger o banco.
- O arquivo `php/storage/app-local.key` nao deve ser apagado se existirem dados locais criptografados que precisam ser mantidos.

### Videos protegidos

- Novos uploads devem continuar usando criptografia em blocos.
- A rota de video deve manter suporte a `Range`/HTTP 206 para permitir avancar e voltar no player.
- O frontend nao deve voltar a baixar videos protegidos como Blob inteiro.
- Antes de alterar upload, player ou rota de video, rode `npm.cmd run verify:flows`.
- Para producao real, mantenha Nginx + PHP-FPM, ajuste workers conforme a VPS e avalie cookie HttpOnly ou URL assinada curta para acesso ao video.

### Performance e consultas

- Evite consultas dentro de loops em rotas usadas por telas principais.
- Quando uma tela precisa de progresso, mensagens ou relacoes de varios registros, busque em lote com `JOIN`, `GROUP BY` ou `IN`.
- Rotas de listagem devem ter limite/paginacao para nao devolver historico infinito.
- Ao criar nova tabela ou filtro frequente, confira se existe indice para as colunas usadas em `WHERE`, `JOIN` e `ORDER BY`.
- Escritas concorrentes que calculam posicao, ordem ou sequencia devem usar transacao e lock adequado.
- Antes de prometer escala, rode `npm.cmd run benchmark:api` e `npm.cmd run stress:flows` no ambiente real ou na VPS final.

## Frontend JavaScript

### Padrao obrigatorio

- Valide dados do usuario com `js/validation.js` antes de chamar a API.
- Use `window.CPSApi` para chamadas de API quando a funcao ja existir.
- Nao espalhe `fetch` duplicado se a chamada puder virar funcao em `js/api.js`.
- Mantenha mensagens de erro claras para aluno/professor.
- Nao deixe `console.log` de debug em codigo final.
- Telas de fluxo real nao devem depender de cards ou dados fixos quando ja existe backend para a informacao.
- Acoes de professor, como publicar aula, responder suporte e avaliar aluno, devem gravar pela API antes de atualizar a interface.

### Uso de `innerHTML`

`innerHTML` deve ser usado com cuidado, porque pode abrir risco de XSS se receber texto do usuario.

Regra:

- Para texto vindo do usuario, prefira `textContent`.
- Se precisar montar HTML, escape o texto antes.
- No projeto, use helpers como `escapeHtml` quando existirem.
- Nunca coloque diretamente em `innerHTML` valores de campos digitados pelo usuario, respostas da API, nomes, assuntos, mensagens, feedbacks ou legendas.

Uso aceitavel:

- Inserir icones conhecidos.
- Montar blocos fixos controlados pelo proprio codigo.
- Usar templates onde todo valor variavel foi escapado antes.

## Frontend HTML

- Campos de formulario devem ter `required`, `maxlength`, `min`, `max` e `type` quando fizer sentido.
- Scripts devem ser carregados na ordem correta.
- `js/validation.js` deve vir antes dos scripts que usam `window.CPSValidation`.
- Evite duplicar formularios ou modais com a mesma responsabilidade.
- Textos visiveis devem ser claros para aluno e professor.

## CSS

- Evite criar varias regras para o mesmo componente em pontos diferentes do arquivo.
- Prefira classes reaproveitaveis para botoes, estados, alertas e paineis.
- Nao crie paletas ou estilos novos sem necessidade.
- Ao mexer em tela grande, confira tambem mobile.
- Se um CSS ficar muito grande, separe por responsabilidade em uma refatoracao futura.

## Docker e ambiente

- O comando recomendado continua sendo:

```powershell
docker compose up --build -d
npm.cmd run verify:flows
```

- Nao publique `php/.env`, uploads, storage privado, caches, logs ou dependencias locais.
- O MySQL deve continuar sem mapeamento `3306:3306`.
- O frontend deve continuar em `5520` e o backend em `8020`, salvo decisao documentada.
- Nao recrie runtime local dentro de `tools/` sem necessidade; o caminho padrao do projeto e Docker.
- Nao apague `php/.env` ou `tools/mysql-data` sem confirmar que a chave de criptografia e o banco local antigo nao serao mais necessarios.

## Checklist antes de enviar alteracoes ao GitHub

Execute na raiz do projeto:

```powershell
npm.cmd run check:js
npm.cmd run commit:lint -- "feat(escopo): descreva a mudanca"
docker compose up --build -d
docker compose exec -T backend php -l /app/php/app.php
docker compose exec -T backend php -l /app/php/public/index.php
npm.cmd run verify:connectivity
npm.cmd run verify:flows
npm.cmd run benchmark:api -- --users 1000 --duration 20 --ramp 8 --timeout 20000 --think 250
npm.cmd run stress:flows -- --users 1000 --duration 20 --ramp 8 --timeout 20000 --think 250
```

Depois teste manualmente:

- Abrir `http://127.0.0.1:5520/html/site.html`.
- Abrir `http://127.0.0.1:8020/api/docs/`.
- Fazer login como aluno.
- Fazer login como professor.
- Testar pelo menos uma acao que grave dados.
- Testar conexao frontend/backend/MySQL com `npm.cmd run verify:connectivity`.
- Testar publicacao de video, resposta de duvida e avaliacao com `npm.cmd run verify:flows`.
- Testar uma entrada maliciosa simples, como `<script>alert(1)</script>`, e confirmar que foi bloqueada.

## Padrao de commits

Use Conventional Commits em todos os proximos commits:

```text
tipo(escopo opcional): descricao curta
```

Exemplos:

```text
feat(deploy): add production compose setup
fix(teacher): persist student assessment feedback
docs(docker): document local startup commands
```

O guia completo fica em `docs/CONVENTIONAL_COMMITS.md`.

## Pontos que ainda merecem refatoracao futura

Estes pontos nao impedem o projeto de funcionar, mas melhorariam manutencao:

1. Dividir `php/app.php` em arquivos menores por dominio: autenticacao, cursos, aulas, suporte, seguranca e banco.
2. Dividir `js/pagina3.js` em modulos menores: player, progresso, legendas, suporte e UI.
3. Dividir `js/professor.js` em modulos menores: publicacao de aula, suporte, avaliacao e videochamada.
4. Reduzir duplicacao nos arquivos CSS grandes, principalmente `css/pagina3.css`, `css/site.css`, `css/pagina2.css` e `css/professor.css`.
5. Transformar `scripts/verify-user-flows.js` em teste de navegador completo com clique real nas telas.
6. Manter tokens fora do `localStorage`; novas telas devem usar a sessao por cookie `HttpOnly`, `Secure` e `SameSite`.

## Regra final

Se uma mudanca facilitar para o usuario, mas enfraquecer a seguranca ou deixar o codigo mais confuso, ela precisa ser repensada. O objetivo do projeto e ser simples de subir, claro para programadores do grupo e seguro o suficiente para evoluir sem retrabalho.
