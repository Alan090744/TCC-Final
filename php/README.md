# Backend PHP + MySQL

Este backend responde as rotas usadas pelo frontend em `http://127.0.0.1:8020/api/v1`.

Ele e o backend principal atual do projeto. O backend antigo em Python/Django foi removido para evitar duplicidade de estruturas e confusao na hora de subir o sistema. O caminho recomendado para o grupo e PHP + MySQL, principalmente quando o projeto for rodado com Docker.

## Subir com Docker

Na raiz do projeto:

```powershell
docker compose up --build
```

O Docker sobe MySQL e backend juntos. O backend usa `DB_HOST=mysql` dentro da rede interna dos containers e roda com Nginx + PHP-FPM na porta externa `8020`.

Para rodar em segundo plano:

```powershell
docker compose up --build -d
```

## Seguranca

- `APP_ENCRYPTION_KEY` e obrigatoria em producao. Em local/Docker, o backend gera `php/storage/app-local.key` automaticamente fora do Git.
- Videos de upload ficam em `php/storage/private/videos` e sao servidos por rota autenticada com suporte a HTTP Range.
- URLs externas de video ficam desativadas por padrao porque nao podem ser criptografadas pelo backend.
- O backend usa PDO com prepared statements para proteger consultas contra SQL Injection.
- O backend valida e limpa entradas antes de gravar no banco, mesmo quando o frontend ja validou.
- Campos de texto bloqueiam marcacoes perigosas como `<script>`, `iframe`, `svg`, `onerror=`, `javascript:` e `data:text/html`.
- Notas, URLs, e-mails, nomes, senhas, legendas, feedbacks, chamados e respostas possuem limites de formato/tamanho.
- Para producao, troque a chave local por um segredo real do provedor.
- Nao apague `php/storage/app-local.key` se quiser manter dados locais ja criptografados.

## Validacao dupla

O frontend usa `js/validation.js` para bloquear dados ruins antes do envio. Mesmo assim, todas as regras importantes tambem ficam no PHP, porque qualquer pessoa poderia chamar a API sem passar pelo navegador.

Regra de manutencao:

- Validacao de experiencia do usuario fica no JavaScript.
- Validacao obrigatoria e protecao real ficam no PHP.
- Gravacao no banco deve continuar usando prepared statements.
- Dados sensiveis devem continuar passando pela camada de criptografia antes de gravar.

## Preparar banco

```powershell
Copy-Item php\.env.example php\.env
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts\setup-php-mysql.ps1
```

## Subir API

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts\start-php-backend.ps1
```

Depois acesse:

```text
http://127.0.0.1:8020/api/docs/
```

## Checagens recomendadas

Antes de enviar alteracoes para o GitHub:

```powershell
php -l php\app.php
php -l php\public\index.php
php -l php\setup-database.php
npm.cmd run check:js
docker compose up --build -d
```

## Usuarios demo

| Perfil | E-mail | Senha |
| --- | --- | --- |
| Aluno | `aluno.cps@etec.sp.gov.br` | `2026` |
| Professor | `professor.cps@etec.sp.gov.br` | `etec2026` |
