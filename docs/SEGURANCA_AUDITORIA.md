# Auditoria de seguranca - CPS Academy

Data da auditoria: 2026-08-10
Ultima atualizacao: 2026-08-19

## Nota atual

**85% / 100%**

Esta nota representa maturidade de seguranca do projeto para uso local/TCC com Docker. O projeto melhorou bastante depois da migracao para PHP/MySQL com Docker, criptografia, validacao dupla de entradas, chave local fora do Git, Nginx + PHP-FPM e streaming de video com suporte a HTTP Range. Ainda nao deve ser tratado como producao real com dados sensiveis sem os ajustes pendentes abaixo.

A nota permanece nessa faixa porque os itens de maior peso para producao real ainda dependem de infraestrutura e decisao de hospedagem: HTTPS, cookie `HttpOnly`, varredura de malware em uploads, rotina de backup e politica de privacidade/LGPD.

## O que foi corrigido

1. O MySQL roda apenas na rede interna do Docker e nao publica porta para o usuario.
2. O backend e o frontend sobem por Docker Compose com separacao de containers.
3. O backend passou a exigir chave de criptografia em producao e gerar uma chave local fora do Git em `php/storage/app-local.key` para Docker/desenvolvimento.
4. Dados pessoais de usuario passaram a ser criptografados em repouso: e-mail fica criptografado e pesquisavel por HMAC, nome, sobrenome e avatar ficam criptografados.
5. Textos sensiveis de aulas, legendas, suporte e feedback de avaliacao passaram a ser criptografados antes de ir para o banco.
6. Uploads de video de professor passaram a ser criptografados. Textos usam AES-256-GCM e videos novos usam criptografia em blocos `CPSENC3`, mantendo compatibilidade com videos antigos em `CPSENC1` e `CPSENC2`.
7. Videos enviados por upload sairam da pasta publica e passaram para `php/storage/private/videos`.
8. Videos protegidos passaram a ser servidos por rota autenticada: `/api/v1/learning/lessons/{id}/video/`.
9. Acesso ao video agora exige aluno matriculado ou professor dono do curso/aula.
10. URLs externas de video ficam desativadas por padrao, porque videos em YouTube/link externo nao podem ser criptografados pelo backend.
11. Tokens de login passaram a ter validade configuravel.
12. Login passou a ter limite de tentativas por e-mail/IP.
13. Erros internos de banco deixaram de ser exibidos ao usuario.
14. Chamados de suporte agora validam se o usuario tem acesso antes de responder.
15. Avaliacoes agora validam professor dono do curso e aluno matriculado.
16. Headers basicos de seguranca foram adicionados ao backend.
17. Foi criada a camada central `js/validation.js` para validar dados no frontend antes de chamar a API.
18. `php/app.php` passou a validar e limpar entradas antes de gravar no MySQL.
19. Foram adicionados limites de tamanho e tipo para e-mail, senha, nome, URL, assunto, mensagem, feedback, legendas, imagem e video.
20. Entradas com marcacoes perigosas como `<script>`, `iframe`, `svg`, `onerror=`, `javascript:` e `data:text/html` passam a ser recusadas.
21. Foi validado na pratica que uma tentativa de criar chamado com `<script>alert(1)</script>` recebe HTTP 400 do backend.
22. `docs/BOAS_PRATICAS_CODIGO.md` foi criado com regras permanentes para validacao dupla, uso seguro de `innerHTML`, prepared statements, criptografia e checklist antes de publicar alteracoes.
23. `docker-compose.yml` deixou de versionar `APP_ENCRYPTION_KEY`.
24. A rota de video passou a aceitar `Range` e responder HTTP 206, permitindo que o player avance/volte sem baixar o arquivo inteiro.
25. O frontend deixou de transformar video protegido em Blob inteiro e passou a usar a URL autenticada diretamente no player.
26. Os documentos tecnicos foram movidos para `docs/`, deixando a raiz do repositorio mais limpa.
27. O backend em Docker deixou de usar `php -S` e passou para Nginx + PHP-FPM com OPcache.

## Riscos ainda existentes

### Alta prioridade

1. **HTTPS ainda nao esta configurado para producao.** Em hospedagem real, todo acesso precisa usar HTTPS para proteger token, login e dados em transito.
2. **Token ainda fica no `localStorage`.** Isso funciona no prototipo, mas se houver XSS o token pode ser roubado. Em producao, prefira cookie `HttpOnly`, `Secure` e `SameSite`.
3. **Video protegido usa `access_token` na URL para permitir streaming nativo.** Isso resolve o uso do elemento `<video>` com Range, mas em producao o ideal e trocar para cookie HttpOnly ou URLs assinadas de curta duracao.
4. **Nao ha antivirus/varredura de malware para upload de video.** O backend valida extensao/MIME e criptografa, mas nao analisa malware.
5. **Nao ha backup/rotina de recuperacao do MySQL documentada para producao.** O volume Docker protege dados localmente, mas nao substitui backup.
6. **Capacidade precisa ser revalidada na hospedagem final.** O teste local passou com 1000 usuarios virtuais, mas producao depende da VPS, HTTPS, banco e rede reais.

### Media prioridade

7. **CSP do frontend ainda permite `unsafe-inline`.** Isso facilita manter o prototipo funcionando, mas reduz protecao contra XSS.
8. **Credenciais demo existem por padrao.** Em producao, remova aluno/professor demo ou troque as senhas por segredos fortes.
9. **Docker Compose usa senhas locais fixas para MySQL local.** Correto para ambiente local, inadequado para producao.
10. **Nao ha painel administrativo seguro separado.** Professores usam o fluxo atual; administracao real exigiria trilha propria com permissoes mais finas.
11. **Validacao do frontend nao substitui validacao do backend.** Esse ponto foi mitigado porque o PHP agora valida de novo, mas deve continuar sendo regra permanente do projeto.

### Baixa prioridade

12. **Nao ha log estruturado/auditoria de acoes.** Seria ideal registrar login, upload, exclusao de aula e respostas de suporte.
13. **Nao ha testes automatizados completos de permissoes.** Existem validacoes manuais e script de auditoria, mas faltam testes end-to-end.
14. **Nao ha politica LGPD/documento de privacidade.** Para usuarios reais, precisa informar coleta, finalidade, retencao e exclusao de dados.

## Como rodar o tester de seguranca

Na raiz do projeto:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts\security-audit.ps1
```

O script verifica controles estaticos do repositorio e retorna uma nota de 0 a 100.

## Como rodar o teste de fluxos reais

Com o Docker ligado, execute:

```powershell
npm.cmd run verify:flows
```

Esse teste valida login de professor/aluno, publicacao de video, video protegido por rota autenticada, progresso de aula, duvida respondida e avaliacao gravada no MySQL. Ele tambem ajuda a confirmar que a midia publicada nao fica exposta como arquivo publico do frontend.

## Guia de boas praticas

As regras de codigo limpo e manutencao segura estao documentadas em `docs/BOAS_PRATICAS_CODIGO.md`. Esse guia deve ser lido antes de alterar login, permissao, upload, video, suporte, avaliacao, validacao ou banco de dados.

## Validacoes manuais realizadas

Em 11/08/2026 foram executadas as seguintes validacoes de fluxo:

- `npm.cmd run check:js`
- `docker compose exec -T backend php -l /app/php/app.php`
- `docker compose exec -T backend php -l /app/php/public/index.php`
- `npm.cmd run verify:flows`
- Confirmacao no container backend de arquivo privado em `/app/php/storage/private/videos/*.mp4.enc`.

Em 10/08/2026 foram executadas as seguintes validacoes:

- `php -l php/app.php`
- `php -l php/public/index.php`
- `php -l php/setup-database.php`
- `npm.cmd run check:js`
- `docker compose up --build -d`
- Acesso ao frontend em `http://127.0.0.1:5520/html/site.html` com HTTP 200.
- Acesso ao backend em `http://127.0.0.1:8020/api/docs/` com HTTP 200.
- Login do aluno `aluno.cps@etec.sp.gov.br` com senha `2026`.
- Bloqueio de payload malicioso com `<script>` em chamado de suporte, retornando HTTP 400.

## Interpretacao da nota

- **0% a 40%:** prototipo inseguro.
- **41% a 65%:** prototipo funcional, mas com riscos relevantes.
- **66% a 80%:** bom para TCC/local, ainda precisa hardening para producao.
- **81% a 90%:** quase pronto para beta fechado.
- **91% a 100%:** maturidade alta, exigindo tambem infraestrutura real, monitoramento, backup e testes externos.

## Conclusao

O projeto agora esta bem mais protegido para desenvolvimento local e demonstracao. O usuario comum acessa somente frontend e backend; o banco fica interno no Docker. Dados sensiveis e videos enviados por upload passam a ficar criptografados em repouso. Entradas do usuario agora passam por validacao no frontend e no backend antes de gravar no MySQL. Para producao real, os pontos mais importantes continuam sendo HTTPS, segredo de criptografia fora do repositorio, cookie seguro no lugar de `localStorage`, backup do banco e varredura de uploads.
