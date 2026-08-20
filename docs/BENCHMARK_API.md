# Benchmark e stress da API - CPS Academy

Data: 2026-08-20

Ultimo reteste massivo: 2026-08-20. Os resultados de 2026-08-19 foram mantidos como historico, mas a conclusao atual deve considerar os numeros do reteste mais recente.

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

## Reteste massivo em 2026-08-20

O projeto foi iniciado com Docker Compose usando frontend, backend e MySQL. Antes da carga pesada, o fluxo funcional foi validado com `npm.cmd run verify:flows`:

- frontend ativo;
- login de professor e aluno;
- cadastro publico de aluno;
- publicacao de video protegido;
- aluno matriculado assistindo video por rota autenticada;
- HTTP Range funcionando com resposta `206`;
- progresso salvo;
- duvida criada e respondida;
- nota/status/feedback salvos no MySQL.

### Benchmark da API

| Usuarios virtuais | Requests | Sucesso | Falhas/timeouts | Throughput | P95 latencia | Resultado |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| 200 | 817 | 100.0% | 0 | 33.01 req/s | 7746 ms | Estavel, mas ja com latencia alta |
| 300 | 912 | 100.0% | 0 | 31.70 req/s | 12171 ms | Estavel, experiencia lenta |
| 400 | 1002 | 99.1% | 9 | 29.10 req/s | 19336 ms | Degradado, perto do timeout |
| 500 | 805 | 74.4% | 206 | 21.05 req/s | 20030 ms | Nao sustenta |
| 500 aquecido/ramp maior | 1021 | 85.4% | 149 | 28.13 req/s | 20042 ms | Nao sustenta |

Leitura pratica: no ambiente local testado em 2026-08-20, o backend ficou confortavel ate cerca de 200 usuarios virtuais, passou em 300 usuarios com latencia alta, degradou em 400 e falhou em 500.

### Stress de fluxo completo

O teste completo misturou alunos vendo video, navegando no site, salvando progresso, mandando duvidas, professor respondendo duvidas, publicando atividade/video e avaliando alunos.

| Usuarios virtuais | Requests | Sucesso | Falhas/timeouts | HTTP 502 | Throughput | P95 latencia | Publicacao de video/aula | Resultado |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- |
| 200 | 631 | 99.7% | 2 | 0 | 22.13 req/s | 13864 ms | 1 de 3 publicou | Fluxos de leitura ok; publicacao fragil |
| 300 | 808 | 99.8% | 2 | 0 | 23.87 req/s | 17757 ms | 1 de 3 publicou | Passa, mas lento |
| 500 | 802 | 96.6% | 27 | 9 | 17.58 req/s | 26589 ms | 0 de 3 publicou | Sobrecarga real |
| 1000 | 1522 | 31.1% | 1049 | 1 | 30.54 req/s | 30269 ms | 0 de 3 publicou | Quebra forte |

No stress de 1000 usuarios, o tempo real chegou a 49.8 segundos por causa dos timeouts de 30 segundos. Foram registrados `772` timeouts `AbortError`, `276` erros `ECONNREFUSED` e apenas `473` respostas com sucesso. O frontend continuou respondendo melhor que o backend: `frontend_explore` teve 173 requisicoes, 100% de sucesso e p95 de 6145 ms, enquanto as rotas da API ficaram perto do timeout.

### O que saturou

- O frontend estatico nao foi o principal gargalo. As paginas HTML responderam bem melhor que a API mesmo durante carga alta.
- O PHP-FPM atingiu `pm.max_children = 192`, ou seja, todos os workers ficaram ocupados.
- O Nginx registrou `upstream prematurely closed connection`, gerando respostas `502` durante a sobrecarga.
- O MySQL nao caiu, mas chegou a `Max_used_connections = 192`, acompanhando o limite do PHP-FPM.
- O InnoDB registrou espera de locks durante escritas concorrentes no reteste anterior da mesma rodada: `Innodb_row_lock_waits = 226` e `Innodb_row_lock_time = 251746 ms`.
- O video protegido respondeu com HTTP Range `206`, mas a latencia da rota de video subiu bastante quando muitos usuarios assistiram ao mesmo tempo.
- A publicacao de aula/video foi o fluxo mais sensivel: ela valida arquivo, criptografa video e grava dados enquanto disputa workers com os alunos acessando o site.

### Como corrigir antes da hospedagem

Prioridade alta:

- Separar upload/processamento de video do request principal. O ideal e salvar o upload, devolver status ao professor e criptografar/processar em fila/background job.
- Servir videos por infraestrutura propria para arquivo pesado, como object storage/CDN, ou usar Nginx com rota segura para reduzir tempo de worker PHP preso em streaming.
- Pre-publicar os videos da apresentacao antes da banca. Evitar publicar video grande enquanto muitos alunos assistem.
- Ajustar PHP-FPM na VPS real com base em CPU/RAM, sem aumentar workers no escuro. Worker demais pode piorar por excesso de concorrencia no MySQL.
- Reduzir locks na publicacao de aulas. Hoje a criacao usa transacao e `FOR UPDATE` no curso/modulo para evitar conflito de posicao; e seguro, mas vira gargalo quando varios professores publicam ao mesmo tempo no mesmo curso/topico.
- Revisar rotas de escrita concorrente, principalmente progresso, suporte e avaliacoes, para diminuir disputa nas mesmas linhas.

Prioridade media:

- Repetir o benchmark na hospedagem final com dominio, HTTPS, banco definitivo e videos reais de 15 minutos.
- Usar banco MySQL gerenciado ou container MySQL com volume persistente, backup e recursos dedicados.
- Medir CPU, RAM, conexoes MySQL e logs de Nginx/PHP-FPM durante os testes.
- Adicionar um teste separado de assets do frontend se a hospedagem final usar servidor/CDN diferente do Docker local.

Conclusao do reteste antes da correcao: o sistema estava funcional, mas **nao dava para prometer 500 a 1000 usuarios simultaneos com video e professor publicando aula ao mesmo tempo no ambiente atual**. O teste de 1000 usuarios confirmou quebra forte do backend. Para apresentacao, o caminho seguro era limitar a carga real, pre-carregar os videos e repetir o stress na VPS/hospedagem final.

## Correcao aplicada em 2026-08-20 sem fila de upload

Foi decidido manter a publicacao de aula/video sincronica: o professor envia o video, o backend valida, criptografa, grava no banco e devolve a aula publicada na propria requisicao. Nao foi criada fila/background job.

O que foi alterado:

- A criacao de aula deixou de travar a linha do curso inteiro com `FOR UPDATE`.
- A criacao de modulo agora usa um lock curto por curso/topico com `GET_LOCK`, evitando disputa ampla no curso.
- A insercao da aula passou a ter retry controlado para deadlock, lock wait e conflito temporario de posicao.
- Escritas de suporte, resposta, avaliacao e progresso ganharam retry curto contra falhas transientes do MySQL.
- O progresso do aluno passou a buscar a matricula com uma consulta JOIN em vez de duas consultas separadas.
- O Nginx recebeu `fastcgi_buffering off` e o PHP passou a enviar `X-Accel-Buffering: no` no video, evitando buffering desnecessario de streaming em arquivo temporario.
- O PHP-FPM passou a iniciar mais workers aquecidos: `pm.start_servers = 96`, `pm.min_spare_servers = 64`, `pm.max_spare_servers = 128`.
- O MySQL local passou a usar `--innodb-lock-wait-timeout=10`, evitando waits longos demais quando uma escrita fica presa.
- Foram adicionadas variaveis de ambiente para retry: `DB_RETRY_ATTEMPTS`, `DB_RETRY_BASE_USLEEP` e `DB_NAMED_LOCK_TIMEOUT_SECONDS`.

### Validacao funcional depois da correcao

`npm.cmd run verify:flows` passou com sucesso:

- frontend ativo;
- login professor/aluno;
- cadastro publico;
- publicacao de video protegido;
- aluno assistindo video por HTTP Range `206`;
- progresso salvo;
- duvida respondida;
- nota/status/feedback salvos e visiveis.

### Stress depois da correcao

| Usuarios virtuais | Requests | Sucesso | Falhas/timeouts | Throughput | P95 latencia | Publicacao de video/aula | Resultado |
| --- | ---: | ---: | ---: | ---: | ---: | --- | --- |
| 500 | 1320 | 100.0% | 0 | 47.62 req/s | 13860 ms | 3 de 3 publicou | Estavel no Docker local |
| 1000 | 1846 | 99.9% | 1 | 51.17 req/s | 22738 ms | 2 de 3 publicou | Quase passa, mas ainda lento |

Comparacao direta com o teste anterior:

- Em 500 usuarios, saiu de 96.6% no fluxo completo com 27 falhas e 0/3 publicacoes para 100% de sucesso e 3/3 publicacoes.
- Em 1000 usuarios, saiu de 31.1% de sucesso, 1049 falhas/timeouts e muitos `ECONNREFUSED` para 99.9% de sucesso, apenas 1 timeout e 2/3 publicacoes.
- O frontend continuou nao sendo gargalo: p95 de 233 ms em 500 usuarios e 373 ms em 1000 usuarios para `frontend_explore`.

Mesmo com a melhora, o backend ainda atingiu `pm.max_children = 192` durante o stress de 1000 usuarios. No final do teste, o backend estava com cerca de 393 MiB de RAM e 177 processos; o MySQL com cerca de 551 MiB, `Max_used_connections = 193` e locks acumulados menores que antes (`Innodb_row_lock_time_avg = 459 ms`, maximo de 1802 ms).

Conclusao daquela rodada: **500 usuarios virtuais simultaneos ficaram estaveis no Docker local depois da correcao. 1000 usuarios virtuais melhoraram muito, mas ainda nao devem ser vendidos como capacidade confortavel porque a latencia p95 ficou em 22.7 s e uma publicacao de aula/video ainda estourou timeout**. Depois disso, o ajuste de memoria abaixo reduziu o limite do backend para uma configuracao mais economica e repetiu o stress para confirmar o novo ponto de equilibrio.

## Ajuste de memoria do backend em 2026-08-20

Foi aplicado limite explicito de memoria no container backend:

```text
BACKEND_MEMORY_LIMIT=1g
BACKEND_MEMORY_RESERVATION=384m
pids_limit=384
```

O PHP tambem foi ajustado para:

```text
memory_limit=256M
upload_max_filesize=160M
post_max_size=180M
```

Tambem foram aplicadas otimizacoes para reduzir memoria por request:

- videos novos em `CPSENC3` passaram de blocos de 1 MiB para 256 KiB;
- streaming limpa buffers de saida antes de enviar video;
- streaming para de trabalhar se a conexao do player cair;
- migracoes de criptografia e migracao de videos antigos passaram a ler em lotes (`DB_BATCH_SIZE=200`) em vez de carregar tabelas inteiras com `fetchAll()`.

Foi testado aumentar o PHP-FPM de `pm.max_children = 192` para `224`, mas o stress de 1000 usuarios piorou: a taxa de sucesso caiu para 30.9%, com 964 falhas/timeouts. O container nao sofreu OOM kill e usou cerca de 385 MiB de 2 GiB, confirmando que o gargalo nao era falta de memoria bruta, e sim concorrencia demais para CPU/MySQL/PHP-FPM neste ambiente local.

Depois da reducao para `1g`/`256M`, o fluxo funcional continuou passando. No stress de 300 usuarios virtuais, o resultado foi 707 requests, 100% de sucesso, p95 de 13351 ms e 3/3 aulas publicadas. O backend usou cerca de 228.9 MiB de 1 GiB e nao sofreu OOM kill.

No stress de 500 usuarios virtuais, o backend usou cerca de 292.2 MiB de 1 GiB e tambem nao sofreu OOM kill, mas a taxa de sucesso caiu para 93.3% com HTTP 502. Isso confirma que, nesse nivel, a falha e saturacao de concorrencia/PHP-FPM, nao falta de memoria.

Por isso, o ajuste final manteve `pm.max_children = 192`, reduziu o teto de memoria por request para 256M e deixou a memoria do backend explicita em 1 GiB. Essa configuracao e mais previsivel para Docker local e para VPS pequena. Em servidor maior, so aumente `pm.max_children` depois de medir CPU, RAM, conexoes MySQL e latencia com `stress:flows`.

## Ferramenta criada

Foi criado o script:

```text
scripts/benchmark-api.js
scripts/stress-user-flows.js
```

Eles podem ser executados por:

```powershell
npm.cmd run benchmark:api
npm.cmd run stress:flows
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

Para repetir o stress de fluxo completo com 1000 usuarios:

```powershell
docker compose up --build -d
npm.cmd run stress:flows -- --users 1000 --duration 20 --ramp 8 --timeout 20000 --think 250
docker compose down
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
12. A publicacao de aulas passou a usar transacao e lock no curso para evitar conflito de posicao quando mais de uma aula e criada ao mesmo tempo.
13. A listagem de suporte passou a buscar chamados/mensagens em lote e usar paginacao por padrao.
14. Foram adicionados indices em tabelas de cursos, modulos, aulas, matriculas, avaliacoes, chamados e mensagens.
15. A listagem de alunos do professor e a lista de cursos logada passaram a calcular progresso em lote, evitando consultas repetidas.

## Resultados historicos de 2026-08-19 depois da otimizacao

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

Durante o stress de 1000 usuarios, o PHP-FPM registrou aviso de `pm.max_children` atingido. Foi testado um pool maior, mas 256 workers piorou o resultado local por aumentar concorrencia demais para 2 CPUs. Por isso a configuracao final ficou em pool dinamico com 192 workers, que teve melhor equilibrio entre throughput e latencia nesta maquina. Na VPS final, esse numero deve ser ajustado conforme RAM/CPU reais.

## Stress de fluxo completo com 1000 usuarios

Foi criado `scripts/stress-user-flows.js` para simular um cenario mais proximo da apresentacao: alunos navegando, vendo video protegido, consultando cursos, salvando progresso e mandando duvidas enquanto o professor responde chamados, publica videoaulas e avalia aluno.

As primeiras rodadas completas falharam porque o teste forçava escrita demais no mesmo aluno/curso/chamado e fazia algumas telas carregarem dados sem paginacao. Os sintomas medidos foram:

- taxa de sucesso abaixo de 90%;
- timeouts de 20 segundos;
- `ECONNREFUSED` durante saturacao da ponte Docker/Windows;
- log do Nginx com timeout ao tentar conectar no PHP-FPM;
- espera de lock no MySQL quando muitas atualizacoes batiam nas mesmas linhas.

Depois das otimizacoes de banco, paginacao, distribuicao do simulador e ajuste do PHP-FPM, o stress completo final passou:

| Usuarios virtuais | Requests | Sucesso | Falhas/timeouts | Throughput | P95 latencia | P99 latencia | Resultado |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| 1000 | 3193 | 100.0% | 0 | 79.96 req/s | 14761 ms | 16496 ms | Passou no Docker local |

Acoes reais concluidas no stress aprovado:

- 359 requisicoes de video protegido com HTTP 206;
- 386 paginas do frontend abertas;
- 137 progressos de aula salvos;
- 80 duvidas criadas por aluno;
- 61 respostas de professor;
- 40 avaliacoes salvas;
- 3 videoaulas publicadas pelo professor.

Observacao importante: esse teste usa uma maquina local Windows com Docker Desktop, 2 CPUs e cerca de 7,7 GB de RAM disponiveis ao Docker. Ele mostra que o projeto empacotado aguenta um stress local controlado de 1000 usuarios virtuais, mas nao substitui teste na VPS real com rede, dominio, HTTPS, banco e videos finais.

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

Estado atual apos o ajuste de memoria de 2026-08-20: **o projeto funciona e ficou com uso de memoria mais previsivel; 300 usuarios virtuais passaram com 100% de sucesso usando cerca de 228.9 MiB no backend. Em 500 usuarios virtuais, o backend nao estourou memoria, mas caiu para 93.3% de sucesso por saturacao de PHP-FPM/concorrencia**.

Para considerar qualquer numero promessa de producao, ainda e obrigatorio repetir o benchmark no servidor final com dominio, HTTPS, banco final e videos de tamanho parecido com os usados na apresentacao.
