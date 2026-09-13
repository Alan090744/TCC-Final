# Banco independente e storage de videos

Este projeto deve separar dados estruturados de arquivos pesados.

## MySQL independente

Use MySQL independente ou gerenciado para:

- usuarios;
- cursos;
- aulas;
- matriculas;
- progresso;
- duvidas e respostas;
- avaliacoes;
- metadados dos videos.

As variaveis principais ficam fora do Git, em segredo do provedor ou em `.env.production`:

```env
DB_MANAGED=true
DB_HOST=mysql-do-provedor
DB_PORT=3306
DB_DATABASE=cps_academy
DB_USERNAME=cps_academy
DB_PASSWORD=senha-forte-do-banco
```

Quando `DB_MANAGED=true`, o backend nao tenta criar usuario/root no MySQL. Ele apenas conecta no banco ja criado pelo provedor e prepara as tabelas da aplicacao.

## Cloudflare R2 ou AWS S3

Use storage S3 compativel para videos e arquivos grandes. O banco guarda apenas o caminho do objeto, por exemplo:

```text
s3:private/videos/aula-123.mp4.enc
```

O arquivo continua criptografado antes de sair do backend. O frontend nunca recebe chave do R2/S3 e nunca acessa o bucket diretamente.

Variaveis para Cloudflare R2:

```env
VIDEO_STORAGE_DRIVER=s3
S3_ENDPOINT=https://SEU_ACCOUNT_ID.r2.cloudflarestorage.com
S3_REGION=auto
S3_BUCKET=cps-academy-videos
S3_ACCESS_KEY_ID=access-key-do-r2
S3_SECRET_ACCESS_KEY=secret-key-do-r2
S3_FORCE_PATH_STYLE=true
S3_REQUEST_TIMEOUT_SECONDS=120
```

Para AWS S3, tambem use `VIDEO_STORAGE_DRIVER=s3`, mas configure o endpoint, regiao, bucket e chaves do S3.

## Fluxo de upload

1. Professor envia o video pelo painel.
2. Backend valida tamanho, extensao, MIME, dimensoes e malware scan quando ativo.
3. Backend criptografa o video em blocos.
4. Backend envia o `.enc` para R2/S3.
5. MySQL salva apenas o caminho do objeto.

## Fluxo de reproducao

1. Aluno pede a aula pelo frontend.
2. Backend verifica login e matricula.
3. Backend busca do R2/S3 apenas os blocos necessarios com `Range`.
4. Backend descriptografa o bloco autorizado e entrega o video com `HTTP 206`.

Isso evita gravar videos no banco e reduz o risco de travar o backend com arquivos grandes em memoria.

## Cuidados obrigatorios

- Nunca subir `S3_SECRET_ACCESS_KEY`, `S3_ACCESS_KEY_ID`, `DB_PASSWORD` ou `APP_ENCRYPTION_KEY` para o GitHub.
- Manter o bucket privado.
- Fazer backup automatico do MySQL.
- Guardar `APP_ENCRYPTION_KEY` com seguranca. Se ela for perdida, os videos criptografados nao poderao ser recuperados.
- Testar upload e reproducao depois de configurar o bucket definitivo.
