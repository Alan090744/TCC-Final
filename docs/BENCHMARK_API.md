# Benchmark e stress da API - CPS Academy

Data: 2026-08-19

## Objetivo

Medir quanto a API atual aguenta em Docker local simulando usuarios simultaneos acessando funcionalidades reais do projeto:

- listagem de cursos;
- detalhe de curso autenticado;
- sessao autenticada em `/auth/me/`;
- chamados de suporte;
- video protegido por rota autenticada com HTTP Range.

## Ambiente testado

- Maquina local Windows.
- Docker Compose com `frontend`, `backend` e `mysql`.
- Frontend: `http://127.0.0.1:5520/html/site.html`.
- Backend: `http://127.0.0.1:8020/api/v1`.
- MySQL interno no Docker, sem porta `3306` publicada para o usuario.
- Backend atual ainda usando o servidor embutido do PHP: `php -S 0.0.0.0:8020`.

Esse ambiente e bom para desenvolvimento e apresentacao de TCC, mas nao deve ser usado como medida final de producao real.

## Ferramenta criada

Foi criado o script:

```text
scripts/benchmark-api.js
```

Ele pode ser executado por:

```powershell
npm.cmd run benchmark:api
```

Por padrao, o script usa:

- 500 usuarios virtuais;
- 20 segundos de carga sustentada;
- 8 segundos de entrada gradual;
- timeout de 15 segundos por requisicao;
- pausa de 250 ms entre acoes de cada usuario;
- video protegido incluido no mix.

Para repetir o teste de 500 usuarios:

```powershell
docker compose up --build -d
npm.cmd run benchmark:api -- --users 500 --duration 20 --ramp 8 --timeout 15000 --think 250
docker compose down
```

Para rodar um teste mais leve:

```powershell
npm.cmd run benchmark:api -- --users 100 --duration 15 --ramp 5 --timeout 15000 --think 250
```

## Correcao feita no proprio benchmark

Durante a primeira tentativa, um video antigo criptografado com chave local anterior causou erro de descriptografia. Isso nao representava a capacidade real da API.

Para corrigir, o benchmark agora faz login como professor, publica um video novo usando a chave atual do ambiente e usa esse video recem-criado no teste de streaming. Assim o teste mede a API atual, nao dados antigos incompativeis com outra chave.

## Resultados

| Usuarios virtuais | Requests | Sucesso | Falhas/timeouts | Throughput | P95 latencia | Resultado |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| 10 | 110 | 100.0% | 0 | 16.46 req/s | 816 ms | Estavel |
| 100 | 744 | 100.0% | 0 | 32.99 req/s | 2810 ms | Estavel para demo |
| 200 | 813 | 98.4% | 13 | 31.08 req/s | 9003 ms | No limite |
| 300 | 969 | 90.3% | 94 | 33.31 req/s | 15006 ms | Saturado |
| 500 | 1316 | 53.3% | 614 | 31.87 req/s | 15155 ms | Nao sustenta |

No teste de 500 usuarios:

- Status HTTP retornados: `200` e `206`.
- `206` confirma que o video protegido respondeu com HTTP Range.
- Nao houve erro 500 no resultado corrigido.
- As falhas principais foram `AbortError` por timeout de 15 segundos.

## Interpretacao

A API atual nao sustenta 500 usuarios simultaneos nesse ambiente local. O gargalo aparece pela fila de requisicoes: o throughput fica praticamente parado em torno de 31 a 33 requests por segundo, enquanto a latencia sobe ate bater o timeout.

Leitura pratica:

- Para apresentacao local/controlada: ate cerca de 100 usuarios virtuais ficou estavel.
- Para 200 usuarios virtuais: ainda passou acima de 95% de sucesso, mas a experiencia ja fica lenta.
- Para 300 usuarios virtuais: a taxa de sucesso caiu para 90.3%.
- Para 500 usuarios virtuais: a taxa de sucesso caiu para 53.3%, entao nao e seguro prometer essa carga no backend atual.

O ponto principal nao e o MySQL isolado nem a rota de video estar quebrada. O problema e capacidade de concorrencia do servidor PHP embutido e do ambiente local atual.

## Recomendacao para hospedagem

Para tentar suportar uma plateia grande acessando ao mesmo tempo, principalmente com videos, o proximo passo tecnico e trocar o backend de producao para:

- Nginx + PHP-FPM;
- OPcache habilitado;
- configuracao de workers do PHP-FPM conforme CPU/RAM da VPS;
- banco MySQL gerenciado ou MySQL em container com backups;
- videos fora do MySQL, mantendo no banco apenas metadados;
- storage privado para videos, idealmente com object storage/CDN se a demonstracao crescer.

Para TCC, se a apresentacao for neste mes, a rota mais segura e:

1. usar Docker para empacotar frontend, backend e banco;
2. hospedar em VPS que aceite Docker Compose;
3. manter videos de demonstracao comprimidos em 720p ou 480p;
4. subir os videos antes da apresentacao;
5. testar novamente na VPS com `npm.cmd run benchmark:api`;
6. evitar que 500 pessoas iniciem o mesmo video exatamente no mesmo segundo.

## Conclusao

Estado atual do benchmark: **bom para desenvolvimento e apresentacao controlada, mas insuficiente para 500 usuarios simultaneos reais**.

Para chegar perto de 500 usuarios com estabilidade, a prioridade e transformar o container do backend de `php -S` para uma arquitetura de producao com Nginx + PHP-FPM e repetir os benchmarks no servidor final.
