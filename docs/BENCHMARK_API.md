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
- Backend atual com Nginx na porta `8020`, PHP-FPM com workers concorrentes, OPcache e conexoes PDO persistentes.

Esse ambiente e bom para desenvolvimento, apresentacao de TCC e validacao inicial de capacidade. A medicao final deve ser repetida na VPS/hospedagem real, porque CPU, RAM, disco e rede mudam bastante.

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

Para repetir o teste de 1000 usuarios:

```powershell
docker compose up --build -d
npm.cmd run benchmark:api -- --users 1000 --duration 20 --ramp 8 --timeout 15000 --think 250
docker compose down
```

Para rodar um teste mais leve:

```powershell
npm.cmd run benchmark:api -- --users 100 --duration 15 --ramp 5 --timeout 15000 --think 250
```

## Correcao feita no proprio benchmark

Durante a primeira tentativa, um video antigo criptografado com chave local anterior causou erro de descriptografia. Isso nao representava a capacidade real da API.

Para corrigir, o benchmark agora faz login como professor, publica um video novo usando a chave atual do ambiente e usa esse video recem-criado no teste de streaming. Assim o teste mede a API atual, nao dados antigos incompativeis com outra chave.

## Resultados antes da otimizacao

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

## Interpretacao antes da otimizacao

Antes da troca de servidor, a API nao sustentava 500 usuarios simultaneos nesse ambiente local. O gargalo aparecia pela fila de requisicoes: o throughput ficava praticamente parado em torno de 31 a 33 requests por segundo, enquanto a latencia subia ate bater o timeout.

Leitura pratica:

- Para apresentacao local/controlada: ate cerca de 100 usuarios virtuais ficou estavel.
- Para 200 usuarios virtuais: ainda passou acima de 95% de sucesso, mas a experiencia ja fica lenta.
- Para 300 usuarios virtuais: a taxa de sucesso caiu para 90.3%.
- Para 500 usuarios virtuais: a taxa de sucesso caiu para 53.3%, entao nao e seguro prometer essa carga no backend atual.

O ponto principal nao era o MySQL isolado nem a rota de video estar quebrada. O problema era capacidade de concorrencia do servidor PHP embutido e do ambiente local anterior.

## Otimizacoes aplicadas

Em 2026-08-19, foram feitas as seguintes otimizacoes:

1. O backend deixou de usar `php -S`.
2. O container PHP passou de `php:8.3-cli-alpine` para `php:8.3-fpm-alpine`.
3. Foi adicionado Nginx na frente da API, mantendo a porta externa `8020`.
4. Foi criada configuracao de PHP-FPM com workers concorrentes.
5. OPcache foi habilitado no container PHP.
6. Conexoes PDO persistentes foram habilitadas para reduzir custo de abrir conexao MySQL a cada request.
7. O MySQL local em Docker passou a aceitar mais conexoes simultaneas.
8. A montagem de `course_detail` deixou de buscar aulas modulo por modulo e passou a buscar todas as aulas do curso de uma vez.
9. O calculo de progresso do curso deixou de usar tres consultas separadas e passou a usar uma consulta agregada.
10. Videos novos passaram a usar formato criptografado `CPSENC3`, com blocos independentes para responder HTTP Range sem descriptografar o video inteiro.
11. O benchmark passou a limpar aulas antigas de benchmark antes de publicar uma nova aula de teste.

## Resultados depois da otimizacao

O teste de 500 usuarios foi repetido com `--duration 15 --ramp 5`. O teste de 1000 usuarios foi executado com `--duration 20 --ramp 8`.

| Usuarios virtuais | Requests | Sucesso | Falhas/timeouts | Throughput | P95 latencia | Resultado |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| 500 | 3557 | 100.0% | 0 | 159.13 req/s | 3238 ms | Sustenta com folga local |
| 1000 | 4771 | 100.0% | 0 | 145.19 req/s | 7195 ms | Sustenta como stress local |

No teste final de 1000 usuarios:

- Status HTTP retornados: `200` e `206`.
- `206` confirma que o video protegido respondeu com HTTP Range.
- Nao houve erro 500.
- Nao houve timeout.
- A latencia p95 ficou em 7195 ms, entao a API passou no criterio de estabilidade, mas ainda deve ser revalidada na hospedagem final.

Durante o stress de 1000 usuarios, o PHP-FPM registrou aviso de `pm.max_children` atingido. Foi testado um pool estatico maior, mas ele piorou o resultado local. Por isso a configuracao final ficou em pool dinamico com 128 workers, que teve melhor equilibrio entre throughput e latencia nesta maquina. Na VPS final, esse numero deve ser ajustado conforme RAM/CPU reais.

## Recomendacao para hospedagem

Para tentar suportar uma plateia grande acessando ao mesmo tempo, principalmente com videos, a hospedagem deve manter:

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

Estado atual do benchmark: **500 usuarios virtuais passam com folga no Docker local otimizado; 1000 usuarios virtuais passam como stress local com 100% de sucesso e p95 de 7195 ms**.

Para considerar isso promessa de producao, ainda e obrigatorio repetir o benchmark no servidor final com dominio, HTTPS, banco final e videos de tamanho parecido com os usados na apresentacao.
