# Backend PHP + MySQL

Este backend responde as rotas usadas pelo frontend em `http://127.0.0.1:8020/api/v1`.

## Subir com Docker

Na raiz do projeto:

```powershell
docker compose up --build
```

O Docker sobe MySQL e backend juntos. O backend usa `DB_HOST=mysql` dentro da rede interna dos containers.

## Seguranca

- `APP_ENCRYPTION_KEY` e obrigatoria para criptografar dados sensiveis e videos enviados por upload.
- Videos de upload ficam em `php/storage/private/videos` e sao servidos por rota autenticada.
- URLs externas de video ficam desativadas por padrao porque nao podem ser criptografadas pelo backend.
- Para producao, troque a chave local por um segredo real do provedor.

## Preparar banco

```powershell
Copy-Item php\.env.example php\.env
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts\setup-php-mysql.ps1
```

## Subir API

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts\start-php-backend.ps1
```

## Usuarios demo

| Perfil | E-mail | Senha |
| --- | --- | --- |
| Aluno | `aluno.cps@etec.sp.gov.br` | `2026` |
| Professor | `professor.cps@etec.sp.gov.br` | `etec2026` |
