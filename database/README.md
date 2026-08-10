# Banco de dados MySQL

No fluxo recomendado, o banco roda dentro do Docker pelo servico `mysql` do `docker-compose.yml`.

## Custo

Para desenvolvimento local, esse MySQL e gratuito: ele usa a imagem oficial do MySQL Community e salva os dados em um volume Docker da sua maquina. Voce so paga algo se decidir hospedar o banco em um provedor externo.

## Dados locais

O volume `mysql_data` guarda o banco `cps_academy`. Parar os containers nao apaga os dados:

```powershell
docker compose down
```

Para apagar o banco local e recriar tudo do zero:

```powershell
docker compose down -v
docker compose up --build
```

## Usuarios demo

O backend cria automaticamente:

| Perfil | E-mail | Senha |
| --- | --- | --- |
| Aluno | `aluno.cps@etec.sp.gov.br` | `2026` |
| Professor | `professor.cps@etec.sp.gov.br` | `etec2026` |
