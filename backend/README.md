# CPS Academy API

Back-end Django REST para autenticação, catálogo de cursos, aulas, progresso, avaliações e suporte entre aluno e professor.

## Estrutura

- `apps/accounts`: usuário com e-mail como login, perfis e tokens.
- `apps/learning`: categorias, cursos, módulos, aulas, matrículas e progresso.
- `apps/teaching`: avaliações e chamados de suporte.
- `config`: configuração, rotas globais e documentação OpenAPI.

## Executar localmente

No PowerShell, a partir da raiz do projeto:

```powershell
cd caminho\para\WEB
Copy-Item backend\.env.example backend\.env
py -m venv backend\.venv
backend\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
backend\.venv\Scripts\python.exe backend\manage.py migrate
backend\.venv\Scripts\python.exe backend\manage.py seed_demo_data
backend\.venv\Scripts\python.exe backend\manage.py runserver 127.0.0.1:8020
```

Documentação interativa: `http://127.0.0.1:8020/api/docs/`.

Usuários demo criados pelo `seed_demo_data`:

| Perfil | E-mail | Senha |
| --- | --- | --- |
| Aluno | `aluno.cps@etec.sp.gov.br` | `2026` |
| Professor | `professor.cps@etec.sp.gov.br` | `etec2026` |

## Autenticação

Após `POST /api/v1/auth/login/` ou `POST /api/v1/auth/register/`, envie o token nas próximas chamadas:

```http
Authorization: Token <token>
```

O cadastro público cria apenas contas de aluno. Contas de professor devem ser provisionadas pelo administrador, evitando que alguém se conceda permissões de gestão.

## Endpoints principais

| Área | Endpoint |
| --- | --- |
| Autenticação | `POST /api/v1/auth/register/`, `login/`, `logout/`; `GET/PATCH me/` |
| Catálogo | `GET /api/v1/learning/categories/`, `courses/`, `courses/{slug}/` |
| Matrículas | `POST /api/v1/learning/courses/{slug}/enroll/`; `GET /api/v1/learning/enrollments/` |
| Progresso | `PUT /api/v1/learning/lessons/{id}/progress/` |
| Professor | `GET/POST /api/v1/teaching/assessments/` |
| Suporte | `GET/POST /api/v1/teaching/support-tickets/`, `take/`, `reply/` |

## Segurança e produção

- Copie `.env.example` para `.env` e substitua `DJANGO_SECRET_KEY`.
- Defina `DJANGO_DEBUG=false`, hosts e origens CORS explícitos.
- O projeto usa SQLite para desenvolvimento. Para produção, defina `DATABASE_ENGINE`, `DATABASE_NAME`, `DATABASE_USER`, `DATABASE_PASSWORD`, `DATABASE_HOST` e `DATABASE_PORT` para PostgreSQL, junto do driver correspondente.
- Nunca use as credenciais do comando `seed_demo_data` fora do ambiente local.
- Nao publique `backend/db.sqlite3`, `backend/media/`, `.env`, `.codex-run/` ou caches/dependencias geradas.
- O logout revoga o token no backend; tokens antigos deixam de funcionar apos sair ou fazer novo login.
- Uploads de video sao limitados por extensao, tipo MIME e tamanho antes da conversao para MP4 H.264/AAC.
