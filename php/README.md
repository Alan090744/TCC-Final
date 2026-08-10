# Backend PHP + MySQL

Este backend responde as rotas usadas pelo frontend em `http://127.0.0.1:8020/api/v1`.

## Subir com Docker

Na raiz do projeto:

```powershell
docker compose up --build
```

O Docker sobe MySQL e backend juntos. O backend usa `DB_HOST=mysql` dentro da rede interna dos containers.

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
