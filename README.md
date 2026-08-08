# CPS Academy

Projeto web da CPS Academy com frontend estatico e backend Django REST.

## Rodar localmente

Use dois terminais PowerShell.

### 1. Preparar o backend

Na primeira execucao, a partir da raiz do projeto:

```powershell
Copy-Item backend\.env.example backend\.env
py -m venv backend\.venv
backend\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
backend\.venv\Scripts\python.exe backend\manage.py migrate
backend\.venv\Scripts\python.exe backend\manage.py seed_demo_data
```

Depois, para subir o backend:

```powershell
backend\.venv\Scripts\python.exe backend\manage.py runserver 127.0.0.1:8020
```

Backend:

```text
http://127.0.0.1:8020/api/docs/
```

### 2. Subir o frontend

Em outro PowerShell, a partir da raiz do projeto:

```powershell
node scripts\secure-static-server.js
```

Frontend:

```text
http://127.0.0.1:5520/html/site.html
```

## Usuarios demo

Depois de rodar `seed_demo_data`, use:

| Perfil | E-mail | Senha |
| --- | --- | --- |
| Aluno | `aluno.cps@etec.sp.gov.br` | `2026` |
| Professor | `professor.cps@etec.sp.gov.br` | `etec2026` |

## Observacao sobre deploy e Git

Arquivos locais como `backend\.env`, `backend\.venv`, `backend\db.sqlite3`, `tools`, caches e logs nao devem ser enviados ao GitHub. Eles ficam ignorados para evitar vazamento de configuracao, uploads pesados e conflitos como `Path`/`PATH` em ambientes Windows.
