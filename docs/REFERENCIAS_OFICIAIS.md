# Referencias oficiais e boas praticas

Data de registro: 2026-08-20

Este arquivo guarda os links oficiais e fontes tecnicas confiaveis que devem ser usados quando o projeto precisar justificar decisoes de seguranca, deploy, banco, Docker, commits e manutencao.

## Seguranca web

- OWASP File Upload Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html
- OWASP Session Management Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html
- OWASP SQL Injection Prevention Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html
- OWASP Cross Site Scripting Prevention Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html
- OWASP Authentication Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html
- OWASP Cryptographic Storage Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Cryptographic_Storage_Cheat_Sheet.html
- OWASP Secrets Management Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html

## Navegador, cookies e headers

- MDN Set-Cookie: https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/Set-Cookie
- MDN Content Security Policy: https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CSP
- MDN CORS: https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS
- MDN Range requests: https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Range_requests

## PHP e backend

- PHP PDO prepared statements: https://www.php.net/manual/en/pdo.prepared-statements.php
- PHP file upload pitfalls: https://www.php.net/manual/en/features.file-upload.common-pitfalls.php
- PHP-FPM configuration: https://www.php.net/manual/en/install.fpm.configuration.php
- PHP OPcache: https://www.php.net/manual/en/book.opcache.php

## MySQL e backup

- MySQL mysqldump: https://dev.mysql.com/doc/refman/8.4/en/mysqldump.html
- MySQL security guidelines: https://dev.mysql.com/doc/refman/8.4/en/security-guidelines.html
- MySQL InnoDB storage engine: https://dev.mysql.com/doc/refman/8.4/en/innodb-storage-engine.html

## Docker e deploy

- Docker Compose overview: https://docs.docker.com/compose/
- Docker Compose production: https://docs.docker.com/compose/how-tos/production/
- Docker Compose environment variables: https://docs.docker.com/compose/how-tos/environment-variables/
- Docker Compose secrets: https://docs.docker.com/compose/how-tos/use-secrets/
- Docker Desktop Windows install: https://docs.docker.com/desktop/setup/install/windows-install/

## Servidor web

- Nginx FastCGI module: https://nginx.org/en/docs/http/ngx_http_fastcgi_module.html
- Nginx serving static content: https://docs.nginx.com/nginx/admin-guide/web-server/serving-static-content/

## Qualidade, testes e versionamento

- Conventional Commits 1.0.0: https://www.conventionalcommits.org/en/v1.0.0/
- Lighthouse: https://developer.chrome.com/docs/lighthouse/
- web.dev performance: https://web.dev/learn/performance/

## Como usar estas referencias

1. Quando surgir uma duvida de seguranca, confira primeiro OWASP e MDN.
2. Quando a duvida for sobre banco, backup ou permissao do MySQL, confira a documentacao oficial do MySQL.
3. Quando a duvida for sobre ambiente, deploy ou segredo em container, confira Docker e Nginx.
4. Quando fizer commit, siga `docs/CONVENTIONAL_COMMITS.md` e a especificacao oficial do Conventional Commits.
5. Se alguma fonte oficial mudar uma recomendacao, atualize este arquivo e registre a mudanca no commit.
