# Banco de dados MySQL

No fluxo recomendado, o banco roda dentro do Docker pelo servico `mysql` do `docker-compose.yml`.

O container MySQL nao publica a porta `3306` para a maquina host. O usuario acessa apenas frontend e backend; o banco fica isolado na rede interna do Docker.

## Arquitetura atual

- Banco: `cps_academy`.
- Servico Docker: `mysql`.
- Imagem: MySQL 8.0 Community.
- Usuario da aplicacao: `cps_academy`.
- Volume persistente: `mysql_data`.
- Chave local de criptografia: `php/storage/app-local.key`, gerada automaticamente fora do Git.
- Acesso externo: nenhum mapeamento `3306:3306`.
- Acesso permitido: backend PHP dentro da rede Docker.

Quando o comando abaixo e executado, o Docker tambem cria a rede interna automaticamente:

```powershell
docker compose up --build -d
```

## Custo

Para desenvolvimento local, esse MySQL e gratuito: ele usa a imagem oficial do MySQL Community e salva os dados em um volume Docker da sua maquina. Voce so paga algo se decidir hospedar o banco em um provedor externo.

## Dados locais

O volume `mysql_data` guarda o banco `cps_academy`. Parar os containers nao apaga os dados:

Dados sensiveis gravados pela aplicacao sao criptografados antes de entrar no banco. Ainda assim, em producao voce deve proteger backups, chave de criptografia e acesso ao servidor. Se apagar o volume privado que contem `app-local.key`, dados locais ja criptografados podem ficar ilegiveis.

```powershell
docker compose down
```

Para apagar o banco local e recriar tudo do zero:

```powershell
docker compose down -v
docker compose up --build
```

## Seguranca dos dados

O banco nao deve ser acessado diretamente pelo usuario final. O fluxo correto e:

```text
Usuario -> Frontend -> Backend PHP -> MySQL
```

O frontend valida os dados para melhorar a experiencia e evitar envio de entradas ruins. O backend valida novamente antes de gravar, porque ele e a barreira obrigatoria de seguranca.

Protecoes aplicadas:

- PDO com prepared statements para proteger contra SQL Injection.
- Validacao de campos no backend antes de gravar.
- Criptografia de e-mail, nome, avatar, textos sensiveis, legendas, suporte, feedbacks e videos enviados por upload.
- Videos armazenados em `php/storage/private/videos`, servidos apenas por rota autenticada e com suporte a HTTP Range.
- MySQL sem porta publica no Docker Compose.

## Cuidados para producao

Antes de usar dados reais, ainda e necessario configurar:

- HTTPS obrigatorio.
- `APP_ENCRYPTION_KEY` como segredo fora do GitHub.
- Backup automatico do MySQL.
- Rotina de restauracao testada.
- Senhas fortes no Docker/provedor.
- Remocao ou troca das contas demo.

## Usuarios demo

O backend cria automaticamente:

| Perfil | E-mail | Senha |
| --- | --- | --- |
| Aluno | `aluno.cps@etec.sp.gov.br` | `2026` |
| Professor | `professor.cps@etec.sp.gov.br` | `etec2026` |
