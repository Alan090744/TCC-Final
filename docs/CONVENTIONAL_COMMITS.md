# Conventional Commits - CPS Academy

Todos os proximos commits do projeto devem seguir o padrao Conventional Commits 1.0.0:

```text
tipo(escopo opcional): descricao curta
```

Exemplos:

```text
feat(deploy): add production compose setup
fix(teacher): persist student assessment feedback
docs(docker): document local startup commands
chore(cleanup): remove unused local artifacts
refactor(api): simplify support ticket rendering
test(flows): verify video and assessment workflow
```

## Tipos aceitos

- `feat`: nova funcionalidade.
- `fix`: correcao de bug.
- `docs`: documentacao.
- `style`: formatacao sem mudar comportamento.
- `refactor`: melhoria interna sem mudar comportamento.
- `perf`: melhoria de performance.
- `test`: testes.
- `build`: Docker, dependencias ou build.
- `ci`: automacao de CI.
- `chore`: manutencao geral.
- `revert`: reversao de commit.

## Regras

- Use letras minusculas no tipo e no escopo.
- Use descricao curta no imperativo ou infinitivo simples.
- Nao termine a primeira linha com ponto final.
- Mantenha a primeira linha com ate 72 caracteres.
- Para mudanca quebrando compatibilidade, use `!`:

```text
feat(auth)!: move tokens from localStorage to secure cookies
```

## Validar mensagem antes do commit

```powershell
npm.cmd run commit:lint -- "feat(deploy): add production compose setup"
```

Ou valide um arquivo de mensagem:

```powershell
node scripts/validate-commit-message.js .git/COMMIT_EDITMSG
```

## Ativar hook local opcional

Copie o exemplo:

```powershell
Copy-Item hooks\commit-msg.sample .git\hooks\commit-msg
```

Depois disso, o Git vai bloquear commits fora do padrao nesta maquina.
