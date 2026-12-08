# HANDOFF — Prumo (redesign V46)

> Documento de transferência de contexto para uma nova sessão. Leia junto com
> `references/AGENTS.md` (regras permanentes), `references/ROADMAP.md` (fases 00–10)
> e `references/DECISIONS.md` (decisões aprovadas).
>
> Atualizado em: 08/12/2026 (UTC) · Checkpoint pós-5A.2.2A (ensaio isolado da transição concluído; schema `treino` intacto) · Branch: `redesign/prumo-v46` · HEAD: `229fd61 checkpoint deepseek`

## 1. Estado atual

| Item | Estado |
| --- | --- |
| Fases 00–04B | **Concluídas** no escopo documentado; a Fase 4B foi encerrada em 06/12/2026 com backup e validação estrutural |
| Fases 1–3 (design system, shell/layout global, redesign das telas existentes) | Concluídas no escopo visual/estrutural acordado; a validação funcional completa dos fluxos de escrita continua pendente. Código e documentos no commit `229fd61` |
| Fase 4A — Modelagem MySQL, migrations e runner | **Concluída** (arquivos revisados e validados estaticamente) |
| Fase 4B — Backup + expansão e validação estrutural | **Concluída em 06/12/2026**: backups pré e pós-expansão verificados, `expansion/0001`–`0002` aplicadas, schema e app validados; transição/contração não executadas |
| Fase 5A — Serviços/rotas + integração + transição | **5A.1 concluída e revisada** (serviços/rotas inativos, 74 testes); **5A.2.1 concluída e revisada em 06/12/2026** (interface multi-sessão implementada e inativa); **5A.2.2A concluída em 08/12/2026** (ensaio real e isolado em `treino_transition_test`; schema `treino` intacto); **5A.2.2B (transição definitiva + flag) pendente de autorização** |
| Fase 5B — Execução de treino e séries individuais | **Não iniciada** (depende da 5A.2.2B) |
| Fase 5C — Contração | **Não iniciada** (depende da 5B validada, backup e autorização) |
| Schema atual (banco em uso) | MySQL 8.4.13 com 11 tabelas (3 legadas + 8 da expansão, incluindo `schema_migrations`); expansão aplicada e dados legados preservados |
| Schema definitivo (instalação limpa) | Escrito em `db/init/01-schema.sql` para uso futuro; incompatível com o código da Fase 3 |
| Fluxos de escrita (`POST/PATCH/DELETE` de registros) | Implementados no código, mas **ainda necessitam de validação funcional completa** (E2E, erros, concorrência, swaps OOB) |
| Working tree | **Nada commitado.** 25 arquivos rastreados modificados acumulados das Fases 4A/4B/5A (inclui, nesta subfase, `public/js/app.js`, `public/css/prumo.css`, `services/dashboard.js`, `routes/pages.js`, `routes/exercises.js`, `views/*` e docs) + 17 não rastreados (`lib/` novos, `services/` novos, `routes/sessions.js`, `public/js/prumo-session.js`, `views/partials/day-sessions.ejs`, `test/`, `references/PHASE-5A-UI-PROPOSAL.md`); `LP.html` permanece preservado |
| Commits / merge / push / deploy das Fases 4A/4B/5A | **Nenhum realizado** |
| Referências originais (`Prumo-prototipo-v46.html`, PDF, `AGENTS.md`, `LEIA-ME.txt`, `assets/`, `fonts/`) | Intocadas |

### 1.1 Alterações não commitadas (Fases 4A/4B)

`git diff --stat`: 6 arquivos modificados, +617/−157. Arquivos novos não rastreados: 6 SQL + README em `db/migrations/`, mais `scripts/migrations.js` e `references/DATABASE.md` (9 no total), além de `LP.html` (não relacionado ao checkpoint, preservado e não commitado), totalizando 10 não rastreados.

| Arquivo | Alteração principal |
| --- | --- |
| `db/init/01-schema.sql` | Schema definitivo (10 tabelas + `schema_migrations`), com `active_user_id` VIRTUAL e aviso de incompatibilidade com a Fase 3 |
| `db/init/02-seed.sql` | Usuário `default` (`id=1`) + linha 1:1 em `user_preferences`; aviso de dados pessoais |
| `package.json` | Scripts `db:migrate:list|selftest|status|dry-run|transition|contraction|baseline` + `db:migrate`; baseline exige `-- --confirm-clean-install` |
| `db/migrations/expansion/0001_expand_session_core.sql` | Tabelas novas; colunas de sessão; `active_user_id` VIRTUAL; `position`/`notes` e `chk_entries_exercise` |
| `db/migrations/expansion/0002_expand_user_features.sql` | `favorites`, `user_preferences`, `user_goals` |
| `db/migrations/transition/1001_transition_backfill_positions.sql` | Preserva posições válidas, preenche apenas NULL, pré-valida dados e cria `UNIQUE (workout_id, position)` |
| `db/migrations/transition/1002_transition_seed_preferences.sql` | Preferências padrão para usuários existentes |
| `db/migrations/transition/1003_transition_identity_constraints.sql` | Troca unicidades, remove unicidade por exercício, `position NOT NULL` e `chk_entries_position` |
| `db/migrations/contraction/2001_contract_remove_entry_aggregates.sql` | Remove `reps`/`weight_kg`/`done` e CHECKs associados |
| `db/migrations/README.md` | Fases, ordem, pré-validações, confirmações e regras de segurança |
| `scripts/migrations.js` | Runner ESM + `mysql2`: checksums, lock, MySQL/schema/timezone, detecção de aplicação parcial, confirmações e fechamento assíncrono da conexão corrigido na 4B |
| `references/DATABASE.md` | Modelo, constraints, migrations, runner, riscos e sequência oficial 4A/4B/5A/5B/5C/6 |

### 1.2 O que foi feito na sessão anterior (Fase 3)

- Aplicação das duas correções visuais aprovadas (calendário mobile e respiro da Biblioteca), de forma aditiva no fim de `public/css/prumo.css`.
- Validação por medição em navegador real (Chromium/CDP) em larguras móveis, tablet e desktop, nos temas claro e escuro.
- `node --check` executado com sucesso em todos os arquivos JS do projeto.
- Nenhuma alteração de schema, Docker, API Go, dependências ou configurações sensíveis.
- Nenhum commit, merge, push ou deploy.

### 1.3 O que foi feito na Fase 4A (sessão anterior)

- Revisão técnica aplicada: `active_user_id` passou de `STORED` para `VIRTUAL`, preservando a expressão e o `UNIQUE` da sessão ativa.
- Migrations reorganizadas: `1001` só faz backfill/unicidade de posição; a nova `1003` concentra a troca de identidades de sessão/exercício e o `position NOT NULL`; a contração `2001` remove apenas `reps`/`weight_kg`/`done` e seus CHECKs.
- Backfill de posições corrigido: preserva posições válidas, preenche apenas NULL com `MAX(position) + ordem de id` e bloqueia dados inválidos antes das constraints.
- `chk_entries_exercise` passou a existir também na expansão, mantendo equivalência com o schema definitivo.
- Runner reforçado (ESM + `mysql2`, sem dependências novas): prefixos únicos, MySQL 8.4+, schema conectado, timezone UTC confirmada, tabelas obrigatórias, detecção de aplicação parcial, validação profunda do baseline e confirmações `--confirm-transition`/`--confirm-contraction`.
- `db/init/01-schema.sql` reescrito como schema definitivo de instalação limpa, agora com `active_user_id` VIRTUAL; `db/init/02-seed.sql` inclui preferências e aviso de dados pessoais.
- `references/DATABASE.md`, `README` das migrations, `ROADMAP.md` e `DECISIONS.md` atualizados para a sequência oficial 4A → 4B → 5A → 5B → 5C → 6.
- Validação **estática**: `node --check` no runner, `npm run db:migrate:list` (6 arquivos, checksums SHA-256) e `npm run db:migrate:selftest` (`expansion=2`, `transition=3`, `contraction=1`, sem conexão com o banco).
- **Nada foi executado no MySQL**: nenhum DDL/DML, `status`, `dry-run`, `up` ou `baseline`, nenhum container/volume alterado, nenhuma variável de ambiente criada.

### 1.4 O que foi feito na Fase 4B (sessão atual)

- Backup completo do schema `treino` em `/home/carlos/backups/prumo/treino-20261206T174756Z.sql` (fora do repositório; permissão `600`), com SHA-256 `080166bb5a52ed45175c6822d5fd41b9e1fe834afe1f0112a8c751b0f61a4306`. Dump verificado (código de saída 0, 3 `CREATE TABLE`, 3 `INSERT`, marcador de conclusão) e **não restaurado**.
- Verificações iniciais: branch `redesign/prumo-v46`, MySQL 8.4.13, schema `treino`, timezone da sessão `+00:00`, 3 tabelas legadas, 1 usuário, 1 treino e 3 entradas; `schema_migrations` e objetos parciais ausentes antes da execução.
- Validação prévia: `db:migrate:list`, `db:migrate:selftest`, `db:migrate:status` e `db:migrate:dry-run`; somente `0001` e `0002` estavam pendentes na expansão. O runner recebeu uma correção local para aguardar o fechamento assíncrono da conexão; nenhum efeito no banco.
- `npm run db:migrate` aplicou exclusivamente `expansion/0001_expand_session_core.sql` (checksum `ccd77abc5bc7`) e `expansion/0002_expand_user_features.sql` (checksum `e05dc3071711`). Nenhuma migration de transição, contração ou baseline foi executada.
- Estrutura validada: 11 tabelas; colunas novas/defaults, FKs, índices e CHECKs; `active_user_id` **VIRTUAL** e `uq_workouts_active_user`; `UNIQUE (user_id, workout_date)` e `UNIQUE (workout_id, exercise_id)` preservadas; `reps`, `weight_kg` e `done` intactos; contagens 1 usuário / 1 treino / 3 entradas preservadas.
- App validada por operações **somente leitura**: `/health`, `/`, `/library`, `/day`, busca (`/exercises?search=...`), filtro muscular (`/exercises?group=...`), detalhe de exercício e fragmentos HTMX responderam 200; nenhum registro foi criado, editado ou excluído.
- Tempo: backup às `17:47:56Z`; registros em `schema_migrations` às `17:53:55Z` no banco, resultando em ~6 min entre backup e expansão. As duas migrations ficaram a 91 ms uma da outra. A leitura inicial de `20:53:55Z` era conversão do `mysql2` no cliente, não um relógio adiantado no MySQL.
- Nenhum commit, merge, rebase, push ou deploy; Docker, API Go, `.env`, dependências e interface não foram alterados.

### 1.5 Checkpoint de encerramento (06/12/2026)

- **Fases 00–04B concluídas**; a Fase 5A ainda **não foi iniciada**.
- **Backup pré-expansão preservado:** `/home/carlos/backups/prumo/treino-20261206T174756Z.sql` (6.206 bytes, `600`, SHA-256 `080166bb5a52ed45175c6822d5fd41b9e1fe834afe1f0112a8c751b0f61a4306`).
- **Backup pós-expansão:** `/home/carlos/backups/prumo/treino-post-expansion-20261206T181151Z.sql` (21.486 bytes, `600`, SHA-256 `ef3a70d7a01f05513b432f67aa2ea6f6ba127dac1459471e06b250f8a09b674d`), com sidecar `.sql.sha256`. `mysqldump` usado com `--single-transaction --no-tablespaces --routines --triggers --events`; o dump contém 11 `CREATE TABLE`, 4 `INSERT` e marcador `Dump completed`; checksum conferido e **não restaurado**.
- **Schema:** 11 tabelas; `schema_migrations` registra `0001_expand_session_core` e `0002_expand_user_features`. Dados preservados: 1 usuário, 1 treino e 3 entradas.
- **Aplicação:** código atual continua funcionando com o modelo legado; as tabelas novas ainda não são usadas pelos serviços/rotas. `/health`, `/`, `/library` e `/day` responderam 200 no checkpoint; as validações foram somente GET/HTMX, sem escrita.
- **Pendências:** `transition/1001`–`1003`, `contraction/2001` e `baseline` não executados; validação funcional dos fluxos de escrita pendente; próxima etapa é a **Fase 5A** (serviços/rotas + transição coordenada).
- **Horário (investigação pendente de confirmação final):** a aparente diferença de 3 h foi investigada; host, container e MySQL estavam alinhados em UTC (`NOW(3) = UTC_TIMESTAMP(3) = 18:12:17.512`, `@@system_time_zone = UTC`). A leitura anterior de `20:53:55Z` foi conversão do driver `mysql2` sem `timezone: 'Z'`/`dateStrings`; falta apenas confirmar todos os clientes e revisar na 5A. Nenhuma correção de infraestrutura foi aplicada.
- **Sem alterações nesta sessão:** código da aplicação, migrations, dados, Docker, API Go ou infraestrutura. Sem commits, merge, push ou deploy.

### 1.6 Fase 5A.1 — serviços e rotas novas (inativas) + revisão técnica

Implementada apenas a **camada de serviços + rotas REST/HTMX** do modelo multi-sessão, de forma **isolada e inativa**: nenhuma migration executada, nenhuma tabela alterada, nenhuma view/partial modificada e nenhum commit realizado. O app legado continua sendo o único caminho ativo. Em 06/12/2026 a camada passou por revisão técnica externa e recebeu as correções abaixo.

- **Gate por código, não por `.env`:** `lib/features.js` expõe `FEATURES.multiSessionWorkouts = false`. O roteador `/api` só é montado quando o flag vira `true` (`server.js`). Verificado: com o flag em `false`, `/api/workouts` → **404**, `/health` → **200** e o restante do app inalterado.
- **Ativação coordenada (D24):** 1) parar escritores legados; 2) backup novo verificado; 3) executar `transition/1001`–`1003`; 4) virar o flag; 5) UI da 5A.2. A contração `2001` **não** é pré-requisito da ativação — depende da 5B validada.
- **Escritores mutuamente exclusivos:** com o flag ativo, `server.js` **não monta** `routes/workouts.js` e monta `/api`; com o flag inativo, o contrário. Defesa em profundidade: `legacyWriteGuard()` no roteador legado, `assertLegacyWritesAllowed()` em `workoutStore.addEntry/updateEntry/removeEntry` e em `scripts/import-workouts.js` (falha antes de abrir conexão). Violação → **409 `LEGACY_WRITE_DISABLED`**, nunca 500. `workoutStore.getDay` (leitura usada pelo dashboard) continua liberado até a UI da 5A.2.
- **Serviços novos (sem dual-write com `workoutStore`):**
  - `services/sessionService.js` — `listDay` (por `workout_date`, ordenado por `sequence_in_day`, com contagens), `createSession` (**trava a linha do usuário antes** de calcular `sequence_in_day`, grava `notes`, aceita apenas status `planned`), `getSession` (entradas + séries + conclusão derivada), `updateSession` (nome/notas/`planned`↔`canceled`; status de execução bloqueado) e `deleteSession` (sessão `finished` bloqueada até a política de exclusão).
  - `services/entryService.js` — `listEntries` (**`null` = sessão inexistente × `[]` = sessão vazia**), `addEntry` (`position = max+1`, **`exercise_name` vem do catálogo**), `getEntry`, `updateEntry` (somente `notes`; tentativa de renomear → 400) e `removeEntry` (remove só a entrada; nunca a sessão).
  - `services/setService.js` — `listSets`, `addSet` (planejado; `set_number` automático com o **mesmo teto da numeração manual: `LIMITS.maxSets = 100`**), `updateSet` (PATCH parcial preserva o limite não enviado; realizado/conclusão), `removeSet` e `getEntrySummary`.
- **Catálogo como fonte do snapshot:** `addEntry` valida `exerciseId` via `getCachedExercise`/`getExercise` da API Go e grava o nome retornado; `exercise_name` enviado pelo navegador é ignorado. A consulta acontece **antes da transação** (não segura conexão MySQL aguardando HTTP). Catálogo 404 → **404 `NOT_FOUND`**; API fora do ar/timeout → **502 `CATALOG_UNAVAILABLE`**.
- **Concorrência e locks:** `lib/workoutLocks.js` centraliza a ordem canônica `users → workouts → workout_entries → workout_sets`; `addSet/updateSet/removeSet` travam a cadeia inteira e `addEntry` trava a sessão antes de `MAX(position)+1`. `lib/mysqlErrors.js` traduz **1062 → 409 `CONFLICT`** e **1205/1213 (lock timeout/deadlock) → 409 `CONCURRENCY_CONFLICT`**. A unicidade do banco permanece como proteção final. Overflow de `SMALLINT UNSIGNED` em `sequence_in_day`, `position` e `set_number` → **422** antes do INSERT.
- **Métricas derivadas:** `deriveCompletion` conta reps realizadas e volume **apenas de séries concluídas** (`completed = 1`). Série não concluída pode ter valores digitados, mas não incrementa desempenho realizado; carga `0`/`NULL` continua fora do volume.
- **Validações complementares:** conversões numéricas rejeitam arrays/booleanos/espaços (`Number([])`/`Number('  ')` não viram 0); PATCH de faixa preserva o outro limite; `SMALLINT UNSIGNED` validado; `deleteSession` não expõe exclusão de sessão finalizada; `updateSession`/`updateEntry`/`updateSet` **nunca** escrevem `started_at`/`finished_at`/`paused_at`/`duration_seconds` (testes verificam o SQL).
- **Fuso (UTC efetivo):** leitura real do servidor confirmou `@@session.time_zone = +00:00`, `@@global.time_zone = +00:00`, `@@system_time_zone = UTC` e `NOW(3) = UTC_TIMESTAMP(3)`. `services/db.js` exporta `CONNECTION_OPTIONS` (`timezone: 'Z'`, `dateStrings: true`, `utf8mb4`) usado pelo pool; o runner de migrations usa as mesmas opções (teste de regressão em `test/dbConfig.test.js`). `workout_date` permanece DATE local do usuário.
- **Contrato da API e integração HTMX:** campos em camelCase, alinhados a `references/PHASE-5A-UI-PROPOSAL.md` — `POST /api/workouts` `{ date, name?, notes? }` (ou `{ date, exerciseId }` no primeiro treino); `PATCH /api/workouts/:id` `{ name?, notes?, status? }`; `POST /api/workouts/:id/entries` `{ exerciseId, notes? }`; `PATCH /api/entries/:id` `{ notes? }`; `PATCH /api/sets/:id` com campos parciais. Requisições com `HX-Request: true` recebem o mesmo JSON + `HX-Reswap: none` (o JSON **não** é injetado no DOM) e `HX-Trigger: prumo:session` com `{ action, date, sessionId?, entryId?, setId? }`. A `date` é a identidade REAL da sessão/entrada/série retornada pelo serviço, não a URL visível; a UI planeja refresh/persistência por essa origem. `GET` não emite evento de mutação.
- **Dia vazio e concorrência:** `entryService.createSessionWithEntry` revalida, **após o lock do usuário e dentro da transação**, que o dia continua vazio. Se outra requisição criou a primeira sessão, responde **409 `FIRST_SESSION_ALREADY_EXISTS`** sem criar sessão nem anexar o exercício. `sessionService.createSession` também checa o dia após o lock e recusa sessão avulsa em dia vazio com **409 `FIRST_SESSION_REQUIRED`** (adicional só pode nascer vazia quando já existe a primeira).
- **Testes:** suíte `node:test` em `test/` (duplos de banco, sem conexão real): **74 no checkpoint da 5A.1**, **140 após a revisão da 5A.2.1** e **142 após a 5A.2.2A** (`npm test` → 141 passando + 1 integração real gated; `PRUMO_TRANSITION_TEST=1` executa o teste no schema isolado). Cobrem concorrência simulada, primeiro treino atômico, evento atrasado, filtros/histórico, restauração e classificação 404 do catálogo. O ensaio 5A.2.2A acrescentou MySQL/API Go/browser reais somente em `treino_transition_test`; ver §1.8.
- **Fora de escopo nesta subfase:** migrations de transição (1001–1003), UI (seleção/criação de sessão, contagem de concluídas, associação com a Library), timers/pausa (5B) e contração (5C). Nenhuma execução concorrente real contra o banco foi feita.

### 1.7 Fase 5A.2.1 — integração da interface multi-sessão (inativa)

Implementação da camada EJS/HTMX sobre os serviços da 5A.1, **sem migrations, sem flag ligado, sem
alterar registros, Docker, `.env`, API Go ou dependências**. O caminho legado continua sendo o único
ativo e foi validado por GET.

- **Gate mantido:** `FEATURES.multiSessionWorkouts = false`. As partials novas só renderizam com
  `view.multiSession` verdadeiro; `services/dashboard.js` ganhou `createDashboard` com caminhos
  exclusivos: flag desligado → `workoutStore.getDay` (legado); flag ligado → somente
  `sessionService`/`sessionDashboard` (sem leitura de “um treino por data”).
- **Seletor (D29):** `views/partials/day-sessions.ejs` entre a semana e a barra de rotinas, com
  `role="tablist"`, chips compactos, nome (`name` ou `Treino <sequence_in_day>`), status real
  textual, estado selecionado, rolagem horizontal, `hx-sync="#training-page:replace"` e navegação
  por setas/Home/End em `app.js`. O id global não é usado como número visual.
- **Persistência (D30):** `public/js/prumo-session.js` centraliza a chave
  `prumo:sessions:v1:<userId>:<date>` (somente id numérico), leitura robusta, fallback, gate de
  respostas e mensagens de erro. Script inline marca `data-session-restore="pending"` antes da
  pintura; `app.js` faz no máximo uma requisição via `#session-refresh`/`#library-refresh`.
  Preferência igual ao renderizado não gera requisição; id inválido é removido. `?session=` não é
  usado como persistência; `workout` explícito na requisição é validado pelo servidor.
- **Criação (D31–D33):** diálogo “Novo treino” (nome opcional, máx. 120) só aparece quando o dia já
  tem sessão. `POST /api/workouts` com JSON, `hx-swap="none"`; a nova sessão é gravada no
  localStorage e selecionada via `prumo:session`. Em dia vazio não há ação avulsa: a Biblioteca
  envia `{ date, exerciseId }` e `entryService.createSessionWithEntry` valida o catálogo **antes**
  da transação e cria sessão + entrada (`position = 1`) juntas, sem sessão órfã.
- **Aviso (D34):** `finishedSessionsNotice` conta apenas `status = 'finished'`; ≥2 mostra
  “Você concluiu N treinos hoje.”/“N treinos concluídos neste dia.”. Fica oculto até a 5B; nada é
  simulado.
- **Componentes adaptados:** card principal, métricas, grid de exercícios, estado vazio, Biblioteca,
  modal de detalhe/registro, busca/filtros e navegação carregam `workout`/`entry`. No modelo novo o
  modal é somente leitura (sem reps/carga legadas; séries reais quando existirem) e todas as ações
  usam `/api` com `entryId`/`setId`, nunca `exerciseId` como identidade exclusiva.
- **HTMX seguro:** rotas novas respondem JSON com `HX-Reswap: none` (sucesso e erro) e
  `HX-Trigger: prumo:session`; `app.js` atualiza o fragmento atual e fecha apenas diálogos
  relacionados, sem inserir JSON no DOM. Erros 400/404/409/422/502/503/500 viram mensagens seguras;
  requisições abortadas (`status 0`) são ignoradas. O coordenador de requisições aplica o gate
  **somente a GET**: respostas antigas de data/sessão/busca/filtro não fazem swap; escritas não são
  canceladas e são reconciliadas pelo evento de mutação.
- **Revisão técnica de 06/12/2026:** (a) concorrência da primeira sessão revalidada dentro da
  transação, com códigos específicos `FIRST_SESSION_ALREADY_EXISTS`/`FIRST_SESSION_REQUIRED`;
  (b) eventos carregam `date`/IDs reais e não usam o contexto visível para decidir a preferência;
  (c) `createRequestCoordinator` foi integrado ao `app.js` (`beforeRequest` → `beforeSwap`), cobrindo
  data, sessão, restauração, busca, filtros, refresh e navegação; enquanto uma troca está em voo, o
  refresh de mutação planeja com a navegação pendente (não com o DOM antigo), evitando que um GET
  atrasado reabra a data/sessão abandonada; (d) Biblioteca voltou a usar
  `is-active` em view/CSS/requisições, com fallback de data sem depender de `#calendar-date`;
  (e) `hx-push-url` de chips removido, histórico interno com `replaceState` e filtros sem entradas
  redundantes; (f) restauração ganhou watchdog de 3,5 s, limpeza de `pending` em abort/timeout/erro
  e bloqueio de loop; (g) contrato de INSERT conferido contra o schema pós-1003 (`position`
  obrigatória; `reps`/`weight_kg`/`done` continuam com defaults até `2001`).
- **CSS:** bloco aditivo ao final de `public/css/prumo.css` para seletor, diálogo, aviso, cards e
  lista de séries, usando os tokens V46, temas claro/escuro e ajustes mobile. Nenhum componente
  aprovado foi redesenhado.
- **Testes no checkpoint 5A.2.1:** `npm test` → **140 testes, 140 passando**. Novos: seleção/fallback/aviso, dashboard
  legado × multi (legado nunca chamado com flag ativo), `createSessionWithEntry` (catálogo antes da
  transação, rollback sem commit, 404/502, status, concorrência de duas primeiras sessões),
  bloqueio de sessão avulsa em dia vazio, contrato das rotas `/api` via Express/fetch com dublês,
  eventos com data/IDs de origem, renderização EJS (seletor, 1/N sessões, nomes longos, dia vazio,
  Biblioteca, modal, legado sem `/api`, shell), filtros `is-active`, histórico sem pushes
  redundantes, navegação pendente em eventos atrasados, watchdog/limpeza da restauração e helpers do
  cliente (chave por usuário/data, preferência inválida, localStorage bloqueado, teclado, gate
  integrado, plano de mutação e erros).
  São **unitários/com dublês**, não integração real.
- **Validação legada:** `npm test` e app em porta local com flag desligado — `/health`, `/`, `/library`
  e `/session` → 200; `/api/workouts` → 404; `POST /workouts/<data>/entries` inválido → 400; HTML
  sem seletor/diálogo/`/api`; estáticos `prumo-session.js` e `prumo.css` → 200. Nenhuma escrita real.
- **Limitações:** o caminho novo não foi exercitado contra MySQL/API Go reais; validação visual
  automatizada em navegador não foi executada nesta sessão (apenas renderização EJS e inspeção de
  CSS). A contração `2001` continua fora de dependência; `workoutStore.js` permanece para o legado.
- **Roteiro manual reproduzível (browser, após autorização da 5A.2.2):**
  1. Abrir um dia com ≥2 sessões e alternar chips rapidamente; confirmar que o fragmento final é o
     último selecionado, o foco volta ao chip e a URL não ganha entradas por troca de sessão.
  2. Com DevTools em throttling lento, trocar de data antes de concluir uma mutação e confirmar que
     a resposta antiga não reabre a data abandonada nem muda a preferência da data atual.
  3. Na Biblioteca, aplicar busca + grupo muscular, selecionar outra sessão e forçar um refresh de
     mutação; conferir que busca, grupo, data e sessão permanecem.
  4. Bloquear `localStorage` (ou lançar erro no acesso) e recarregar; confirmar que o conteúdo do
     servidor aparece e que `data-session-restore` não fica `pending`.
  5. Em Network, simular falha/timeout/aborto durante a restauração; confirmar que o watchdog libera
     a tela e que não há loop de requisições.
  6. Navegar entre Treino/Biblioteca/datas e usar Voltar/Avançar; confirmar navegação válida e
     ausência de entradas redundantes em trocas de sessão, busca ou filtro.
  7. Repetir em tema claro/escuro e viewport mobile; verificar teclado do tablist e diálogos
     relacionados (criação/registro não podem fechar por evento de outra data/sessão).
- **Próximo passo:** **5A.2.2B**, somente com autorização explícita (checkpoint, parada de
  escritores, backup novo do schema principal, limpeza apenas de registros de teste confirmados,
  `1001`–`1003` no schema `treino`, validação estrutural, flag, testes reais e recuperação conjunta
  schema+dados+código). Voltar o flag para `false` após a transição **não** é rollback seguro.

### 1.8 Fase 5A.2.2A — ensaio isolado da transição (concluído)

O ensaio executou a transição real **somente** em `treino_transition_test`, usando uma cópia
temporária do código em `/tmp/prumo-5a22a-app` (flag ativa apenas nessa cópia, porta 3105) e o
MySQL/API Go reais. O schema `treino`, a flag principal e a aplicação da porta 3000 não foram
alterados.

- **Isolamento:** `treino_transition_test` não existia; dump sem `USE`/`CREATE DATABASE`/referência
  qualificada a `treino`; usuário MySQL temporário restrito ao schema de teste; `SELECT DATABASE()`
  confirmado antes de restaurar e em cada processo de teste; credenciais do `.env` não foram
  modificadas nem expostas. A credencial temporária foi removida após o ensaio; o schema de teste
  foi preservado para revisão.
- **Backup:** `/home/carlos/backups/prumo/treino-transition-test-20261208T000223Z.sql` (21.486 bytes,
  modo `600`, SHA-256 `caa70c824f7aac1c1e143c3a078a4f31908b0b53f1a44f87682149754c9020a2`), com 11
  `CREATE TABLE` e 4 `INSERT`. Os backups anteriores foram preservados.
- **Restauração:** estrutura, índices, CHECKs, FKs, contagens `1/1/3/0/2` e `CHECKSUM TABLE` do dump
  idênticos à origem; a sessão legada de teste `workout_id=4` foi registrada e removida somente após
  a validação do backfill, preservando o usuário.
- **Migrations:** `1001_transition_backfill_positions`, `1002_transition_seed_preferences` e
  `1003_transition_identity_constraints` aplicadas com `--confirm-transition`; `2001` permanece
  pendente. Backfill `1,2,3`, `position NOT NULL`, unicidade tripla, `active_user_id` VIRTUAL,
  preferências padrão e colunas legadas `reps`/`weight_kg`/`done` preservadas.
- **Integração real:** 22 cenários no MySQL/API Go (sessão atômica, múltiplas sessões, nomes,
  sequências, entrada repetida por `exerciseId`, remoção por `entryId`, sessões vazias, séries
  planejadas/realizadas, carga `0` × `NULL`, PATCH parcial, conclusão/desmarcação, métricas,
  isolamento por segundo usuário e erros 400/404/409/422/502/503).
- **Concorrência real:** primeira sessão concorrente (1×201 + 1×409), sessões adicionais,
  `position`, `set_number`, ausência de órfãos/duplicatas e unicidade da sessão ativa garantida pelo
  banco. O ensaio revelou e corrigiu o `MAX(set_number)+1` sob `REPEATABLE READ` (`FOR UPDATE`).
- **Bugs reais corrigidos na 5A.2.2A:** (a) resposta 200 da API Go com `id=0` era classificada como
  502 em vez de 404; (b) `MAX(set_number)+1` concorrente usava snapshot antigo; (c) a restauração
  inicial rodava antes de o HTMX processar `#session-refresh`, fazendo `htmx.trigger` virar no-op;
  (d) a Biblioteca não tinha `.prumo-library-count`, impedindo `replaceState` de busca/grupo.
- **Navegador:** 16 verificações em Chrome headless/CDP, 10 screenshots em
  `/home/carlos/backups/prumo/5a22a-screenshots/` (desktop 1440, tablet 768, mobile 390; temas
  claro/escuro/sistema), criação/autosseleção/persistência, filtros, navegação, `applyPendingNavigation`
  com navegação atrasada/falha e recuperação da restauração. Sem JSON visível, overflow indevido ou
  erro de console no estado final. `applyPendingNavigation` foi exercitado no navegador real.
- **Regressão:** `npm test` → **142 testes (141 passando + 1 skip gated)**;
  `PRUMO_TRANSITION_TEST=1 node --env-file=.env --test test/transitionIntegration.test.js` → 1
  passando no schema isolado.
- **Schema principal:** antes/depois sem diferença estrutural; 11 tabelas, contagens `1/1/3/0/2`,
  checksums idênticos e somente `0001`/`0002` em `schema_migrations`. Flag principal `false`; app da
  porta 3000 operacional. Nenhum commit/merge/push foi realizado.

**5A.2.2B (pendente):** repetir o procedimento com autorização explícita sobre `treino`, parar
escritores, gerar/verificar novo backup, executar `1001`–`1003`, ligar o flag na aplicação principal,
validar e definir recuperação conjunta. Não executar `2001`.

## 2. Arquitetura e serviços

### 2.1 Stack em uso

| Camada | Tecnologia | Evidência |
| --- | --- | --- |
| Runtime | Node.js >= 18, ES Modules | `package.json` (`"type": "module"`, `engines`) |
| Backend | Express 4 + EJS 3 | `server.js`, `package.json` |
| Interações | HTMX 2.0.11 (CDN) | `views/pages/shell.ejs` |
| Estilo | Tailwind CSS (CDN) + CSS próprio | `views/pages/shell.ejs`, `public/css/prumo.css` |
| JS de navegador | JavaScript nativo | `public/js/app.js` |
| Persistência | MySQL 8.4 + `mysql2` | `services/db.js`, `db/init/*.sql` |
| Exercícios | API externa em Go (mock local em dev) | `services/exerciseApi.js`, `mock-api/` |
| Infraestrutura | Docker Compose (`db`, `app`, `mock`) | `docker-compose.yml` (não alterar) |

Sem build step. Tailwind é configurado inline no shell, mapeando tokens para variáveis CSS.

### 2.2 Fluxo de uma requisição

1. O navegador chama uma rota Express (`routes/`).
2. `services/dashboard.js` monta a view do dia: registros do MySQL (`workoutStore`) + catálogo/referência da API (`exerciseApi`).
3. O EJS renderiza a página completa (`pages/shell.ejs`) ou apenas um fragmento HTMX (`partials/*`).
4. `public/js/app.js` cobre o que o HTMX não cobre: tema, datas, diálogos, toasts, histórico e estados de carregamento.
5. Nas escritas, a rota valida/parseia os campos, o `workoutStore` executa a transação e a resposta re-renderiza o painel/linha com swaps OOB.

### 2.3 Serviços existentes

| Serviço | Responsabilidade |
| --- | --- |
| `services/dashboard.js` | Fábrica `createDashboard` com caminhos exclusivos: legado (`workoutStore`) × multi-sessão (`sessionDashboard`); mantém `buildStatsView`/`buildDayView` |
| `services/sessionDashboard.js` | **5A.2.1, inativo:** sessão selecionada/fallback, nome visual, status, conclusão derivada, métricas da sessão e aviso de ≥2 `finished`; catálogo tolerante a falha |
| `services/workoutStore.js` | Persistência MySQL legada: `getDay` (leitura liberada), `addEntry` (upsert do dia + unicidade por exercício), `updateEntry`, `removeEntry`. **Escritas bloqueadas com `multiSessionWorkouts` ativo** (`LEGACY_WRITE_DISABLED`); `features` injetável só para testes |
| `services/db.js` | Pool único `mysql2` com `CONNECTION_OPTIONS` exportadas (`timezone:'Z'`, `dateStrings`, `utf8mb4`), `withTransaction` (commit/rollback/release), `pingDatabase`, `closePool` |
| `services/exerciseApi.js` | Cliente da API Go: envelope `{data}`, timeout, cache em memória com TTL, hidratação de detalhes com concorrência, normalização de mappings, grupo principal, catálogo e referência |
| `services/sessionService.js` | **5A.1, inativo:** dia por `workout_date`, criação com lock do usuário + `sequence_in_day`, `notes`, leitura com entradas/séries, status limitado a `planned`/`canceled` e exclusão com política pendente para `finished` |
| `services/entryService.js` | **5A.1/5A.2.1, inativo:** entradas por `position`, `exercise_name` obtido do catálogo (nunca do cliente), leitura/atualização/remoção isoladas por `user_id`; `null` diferencia sessão inexistente de sessão vazia; `createSessionWithEntry` cria a primeira sessão + entrada na mesma transação |
| `services/setService.js` | **5A.1, inativo:** séries planejadas/realizadas, `set_number` com teto único, PATCH parcial de faixas, `completed` + `completed_at` coerentes e resumo derivado por entrada |
| `lib/features.js` | Flags de funcionalidade; `multiSessionWorkouts = false` mantém `/api` desmontada e libera a escrita legada |
| `lib/mysqlErrors.js` | Tradução de 1062 → 409 `CONFLICT` e 1205/1213 → 409 `CONCURRENCY_CONFLICT` |
| `lib/workoutLocks.js` | Ordem canônica de locks `users → workouts → entries → sets` e cadeias `lockEntryChain`/`lockSetChain` |
| `lib/errors.js` | `AppError` com códigos 400/404/409/422/503 e payload `{ error: { code, message } }` |
| `lib/timestamps.js` | Leitura de `DATETIME` UTC (string do pool) sem reconversão de fuso |
| `lib/workoutRules.js` | Validação/normalização pura (datas, IDs, reps, pesos, status) e `deriveCompletion` |
| `lib/workoutSql.js` | Listas explícitas de colunas por tabela (sem `SELECT *`) |
| `lib/workoutMappers.js` | Conversão snake_case → camelCase e DECIMAL → Number |
| `lib/dates.js` | Datas ISO, validação e formatação pt-BR |
| `lib/reps.js` | Parse de `3x12`/`3x10-12` e cálculo de volume |
| `lib/labels.js` | Rótulos de papel muscular |
| `lib/muscleIcons.js` | Mapa grupo muscular → conjunto de SVG |
| `lib/asyncHandler.js` | Encapsula erros assíncronos nas rotas |

### 2.4 Banco de dados atual

```text
users (id, username, email, password_hash, display_name, is_active, timestamps)
  └─ 1:N workouts (id, user_id, workout_date, sessão/estado, timestamps)
        └─ 1:N workout_entries (id, workout_id, exercise_id, exercise_name,
                               reps, weight_kg, done, position, notes, timestamps)
```

- `workouts` mantém a unicidade `(user_id, workout_date)` usada pelo código atual; a expansão adicionou campos de sessão, `active_user_id` VIRTUAL e o índice `uq_workouts_active_user`.
- `workout_entries` mantém `UNIQUE (workout_id, exercise_id)` e as colunas `reps`/`weight_kg`/`done`; a expansão adicionou `position`/`notes` e `chk_entries_exercise`.
- A expansão também criou `routines`, `routine_entries`, `routine_sets`, `workout_sets`, `favorites`, `user_preferences`, `user_goals` e `schema_migrations` (11 tabelas no total). O código atual ainda **não usa** essas estruturas.
- `exercise_name` é um snapshot do nome vindo da API; o catálogo **não** é duplicado no MySQL.
- Enquanto não há login, tudo pertence a `DEFAULT_USER_ID` (seed `1`).
- `db/init/` roda somente no primeiro boot do volume. A Fase 4B aplicou `expansion/0001` e `0002`; transição, contração e baseline **não** foram executados. O schema definitivo de instalação limpa permanece em `db/init/01-schema.sql`.

### 2.5 API de exercícios

Base configurável por `EXERCISES_API_URL` (dev: mock; produção prevista: `https://gymapi.kadu.tec.br/api/v1`). Autenticação opcional por `EXERCISES_API_AUTH_HEADER`/`EXERCISES_API_AUTH_VALUE`.

| Endpoint | Uso no app |
| --- | --- |
| `GET /exercises?Search=termo` | Busca do catálogo |
| `GET /exercises/:id` | Detalhe/mappings do modal e snapshot ao adicionar |
| `GET /muscles/groups` | Grupos/porções da referência e filtros |
| `GET /muscles/portions` | Complemento das porções |
| `GET /joints` | Modal de referência |
| `GET /movements` | Modal de referência |
| `GET /muscles/movement-map` | Documentado, **não consumido** atualmente |

- Cache em memória (listas, detalhes, grupos e referência), TTL padrão 60 s e concorrência 6.
- A lista simples não traz `mappings`; os detalhes são hidratados sob demanda para montar grupos/badges.
- A API de produção exige autenticação e **não está habilitada**; o desenvolvimento usa o mock local.
- O filtro por equipamento não existe no contrato atual e permanece desabilitado na UI.

### 2.6 Infraestrutura

- `docker compose` define `db` (MySQL 8.4, host `3307`), `app` (porta `3000`) e `mock` (porta interna `3055`).
- Regras do `AGENTS.md`: não alterar Dockerfile/compose, não reconstruir imagens, não reiniciar/remover containers sem autorização, não fazer deploy.
- O app expõe `GET /health`, que verifica o MySQL e retorna `503` se o banco estiver fora.

## 3. Arquivos relevantes e responsabilidades

### 3.1 Núcleo e rotas

| Arquivo | Responsabilidade |
| --- | --- |
| `server.js` | Bootstrap Express, EJS, estáticos, parsers, routers, `/health`, 404 e tratamento de erro (HTML/HTMX) |
| `config.js` | Configuração por ambiente: porta, API de exercícios, cache/timeout/concorrência, MySQL e `DEFAULT_USER_ID` |
| `routes/pages.js` | `GET /`, `/library`, `/evolution`, `/profile`, `/session`, `/day`, `/reference`; shell vs fragmento HTMX |
| `routes/exercises.js` | `GET /exercises` (busca/filtro) e `GET /exercises/:id` (detalhe ou registro com `?mode=register`) |
| `routes/workouts.js` | `POST /workouts/:date/entries`, `PATCH` e `DELETE /workouts/:date/entries/:exerciseId`; validação de data/ID/reps/carga; roteador **não montado** com o flag ativo |
| `routes/sessions.js` | **5A.1/5A.2.1, inativo:** fábrica `createSessionsRouter` (dublês em teste) montada em `/api` só com o flag; sessões, entradas e séries em JSON/HTMX; `POST /workouts` aceita `exerciseId` para o primeiro treino atômico |

### 3.2 Views

| Arquivo | Responsabilidade |
| --- | --- |
| `views/pages/shell.ejs` | Documento HTML, bootstrap do tema/js, Tailwind inline, header/nav desktop e mobile (`data-nav-link`), footer, diálogos, toast, módulo `prumo-session.js` antes de `app.js` |
| `views/pages/library.ejs` | Página da Biblioteca + contexto `date/workout/user`, input `selected-workout`, formulário `#library-refresh` e restauração de seleção |
| `views/pages/evolution.ejs` | Estado vazio honesto da Evolução (sem dados fictícios) |
| `views/pages/profile.ejs` | Estado vazio honesto do Perfil (sem usuário fictício) |
| `views/pages/session.ejs` | Estado vazio honesto da Execução (depende da evolução do modelo) |
| `views/partials/content.ejs` | Dashboard de treino: calendário semanal, seletor de sessões (inativo), hero, métricas, painel do dia, contexto multi-sessão e refresh |
| `views/partials/day-sessions.ejs` | **5A.2.1:** `tablist` compacto das sessões, status real, aviso de concluídas e diálogo “Novo treino” |
| `views/partials/day-panel.ejs` | Cards dos exercícios reais; multi-sessão usa entryId/workoutId, status derivado e remoção `/api` |
| `views/partials/catalog.ejs` | Busca, filtros, grupos musculares e lista da Biblioteca |
| `views/partials/exercise-list.ejs` | Lista/estados de erro e vazio para HTMX |
| `views/partials/exercise-item.ejs` | Card de exercício no catálogo; placeholder quando não há SVG seguro |
| `views/partials/library-exercise-row.ejs` | Linha compacta da Biblioteca + botão adicionar/registrado |
| `views/partials/exercise-detail.ejs` | Modal de detalhe: descrição, desempenho e estruturas; multi-sessão mostra conclusão derivada e adiciona em `/api` |
| `views/partials/exercise-registration.ejs` | Modal de registro individual (legado kg/reps/feito); multi-sessão somente leitura com séries reais e aviso da 5B |
| `views/partials/reference.ejs` | Modal de referência muscular (grupos, porções, articulações, movimentos) |
| `views/partials/day-mutation.ejs` | Painel do dia + item do catálogo via `hx-swap-oob` |
| `views/partials/entry-response.ejs` | Linha editada + estatísticas via OOB |
| `views/partials/entry-row.ejs` | Formulário HTMX de um registro; usado por `entry-response` e `day-exercise-card` |
| `views/partials/day-stats.ejs` | Cards de estatísticas via OOB; usado por `day-mutation` e `entry-response` |
| `views/partials/day-exercise-card.ejs` | Card com formulário; não referenciado pelo fluxo atual |
| `views/partials/muscle-icon.ejs` | Renderiza o SVG do grupo ou placeholder neutro |
| `views/index.ejs` | **Legado não utilizado** pelo fluxo atual (o shell é `pages/shell.ejs`) |

### 3.3 Estilo, JS e assets

| Arquivo | Responsabilidade |
| --- | --- |
| `public/css/prumo.css` | Tokens claro/escuro, tipografia, shell, componentes, responsividade e overrides V46; bloco aditivo 5A.2.1 para seletor/diálogo/aviso/cards multi-sessão (893 linhas) |
| `public/js/app.js` | Tema, datas, diálogos, toasts, calendário, histórico/popstate, erros HTMX; restauração da sessão sem flash, refresh com `hx-sync`, evento `prumo:session`, teclado do seletor e mensagens seguras |
| `public/js/prumo-session.js` | **5A.2.1:** preferência `prumo:sessions:v1:<user>:<date>`, fallback, teclado, gate de respostas e parsing seguro de erros (ES module/testável) |
| `public/assets/prumo-logo.svg` | Logo Prumo no header |
| `public/assets/{treino,biblioteca,evolucao,perfil}.webp` | Imagens das áreas |
| `public/fonts/*.ttf` | Funnel Display e Xmind |
| `public/favicon*`, `public/png/*`, `public/svg/*` | Favicons e assets legados de marca (Rastro) |

### 3.4 Dados, scripts e referências

| Arquivo | Responsabilidade |
| --- | --- |
| `db/init/01-schema.sql` | Schema definitivo de instalação limpa: usuários, rotinas, sessões, entradas, séries, favoritos, preferências, metas e `schema_migrations` (MySQL 8.4) |
| `db/init/02-seed.sql` | Usuário `default` (`id=1`) + `user_preferences` inicial |
| `db/migrations/` | Seis migrations em `expansion/`, `transition/` e `contraction/`, com README de fases/ordem/segurança |
| `scripts/migrations.js` | Runner de migrations (`list`, `selftest`, `status`, `up`, `baseline`), checksums SHA-256 e lock |
| `references/DATABASE.md` | Modelo definitivo, regras, constraints, índices, execução, riscos e sequência 4A/4B/5A/5B/5C/6 |
| `services/workoutStore.js` | CRUD transacional dos registros do dia |
| `mock-api/server.js` + `mock-api/data/exercises.json` | Mock local do contrato da API Go |
| `scripts/dev-all.js` | Sobe mock + app juntos |
| `scripts/import-workouts.js` | Importa o JSON legado para o MySQL |
| `data/workouts.json` | JSON legado (não usado pelo app atual) |
| `references/AGENTS.md` | Regras permanentes e sequência macro de migração |
| `references/PHASE-5A-UI-PROPOSAL.md` | Proposta/registro da UI 5A.2.1: decisões D29–D35, seletor, criação, primeiro treino atômico, persistência localStorage, contrato JSON/HX-Trigger, componentes, limites e checklist 5A.2.2 |
| `test/` | Suíte `node:test` (regras, gate, locks, erros MySQL, configuração UTC, serviços, dashboard, contrato `/api`, renderização EJS e cliente); `npm test` — **142 testes (141 passando + 1 integração gated)**; `test/transitionIntegration.test.js` só roda no schema isolado com `PRUMO_TRANSITION_TEST=1` |
| `references/Prumo-prototipo-v46.html` | Fonte de verdade visual |
| `references/Prumo_Estudo_UI_UX_V46.pdf` | Estudo de produto/UX |
| `references/assets/`, `references/fonts/` | Assets e fontes originais (não alterar) |
| `README.md` | Documentação operacional; **parcialmente desatualizado** em estrutura/rotas e porta padrão do mock (3005 no `.env.example`, fallback 3055 no código) |

## 4. Funcionalidades implementadas

### 4.1 Global / shell

- Identidade Prumo: logo SVG, fontes Funnel Display + Xmind, paleta azul da V46 e tokens claro/escuro.
- Temas `light`, `dark` e `system`, com persistência em `localStorage` (`prumo-theme-mode`), migração das chaves antigas e listener de preferência do sistema.
- Header desktop, navegação principal, navegação inferior mobile e footer com a stack.
- Diálogo de configurações de aparência, diálogos de exercício/referência e toast de feedback/erro.
- Navegação e atualizações parciais com HTMX, incluindo `hx-push-url`, `popstate`, classe de carregamento e mensagens de erro para falha/timeout.
- Layout responsivo (mobile, tablet, desktop), com tratamento específico para ≤ 760 px.

### 4.2 Treino (dados reais do MySQL)

- Calendário da semana (segunda a domingo), com dia selecionado, seletor de data e navegação por data via HTMX.
- Hero do treino com grupos musculares reais, séries totais, progresso e próximo exercício pendente.
- Métricas reais: tempo (placeholder 00:00 até existir sessão), séries realizadas/totais, exercícios concluídos.
- Cards dos exercícios do dia, com grupo principal, status e abertura do registro individual.
- Adicionar exercício ao dia (catálogo/Biblioteca), atualizar kg/reps/feito e remover exercício (implementados; validação funcional pendente).
- Persistência transacional em `users` → `workouts` → `workout_entries`; ao remover o último exercício, o dia é removido.

### 4.3 Biblioteca (dados reais da API)

- Busca textual com debounce (`input changed delay:300ms, search`) e filtro por grupo muscular.
- Contagem de exercícios por grupo e total; chips/estado ativo; “Ver todos” e “Limpar filtros”.
- Lista de exercícios da API com nome, grupo principal e ação de adicionar ao dia.
- Estados de carregamento, erro com “Tentar novamente” e vazio sem dados fictícios.
- Combinação de `/muscles/groups` + `/muscles/portions` e derivação de grupos a partir dos exercícios quando necessário.

### 4.4 Modais

- **Detalhe do exercício:** descrição, grupo principal/secundários, mappings (porção, articulação, movimento, papel), último registro do dia e ação de adicionar.
- **Registro individual:** carga, repetições e checkbox “feito” com auto-save via `PATCH`; detalhes de execução/musculatura; estado vazio quando o exercício não está no dia.
- **Referência muscular:** grupos com porções, articulações e movimentos, com mensagem de erro quando a API falha.
- SVGs musculares por grupo; placeholder neutro quando não há mapeamento seguro.

### 4.5 Conteúdo futuro comunicado sem simulação

- Evolução, Perfil e Execução mostram estados vazios honestos, explicando a dependência de funcionalidades/modelo ainda não implementados.
- Controles de funcionalidades futuras ficam visíveis, porém desabilitados (`disabled`, `aria-disabled="true"`, `title`): “Minhas rotinas”, “Repetir treino”, “Salvar rotina”, “Finalizar”, “+ Adicionar série”, “Favoritos” e filtro de “Equipamento”.
- Nenhum usuário, histórico, meta ou indicador fictício é exibido.

### 4.6 Correções visuais aprovadas nesta sessão

| Correção | Implementação | Resultado medido |
| --- | --- | --- |
| Cápsulas do calendário sobrepostas no mobile | Override escopado em `@media(max-width:760px)` no bloco final de `public/css/prumo.css` (linhas 798–809): grid de 7 colunas, gap 5 px, `<a>` com `width:100%`/`min-width:0`, círculo `clamp(25px,8vw,34px)` | 7 dias visíveis sem sobreposição; largura por dia: 320→37 px, 360→43, 375→45, 390→47, 430→53; círculos 26/29/30/31/34 px; borda direita alinhada; trocar o dia selecionado não redimensiona colunas |
| “Ver todos” muito próximo dos cards de grupos | `.library-groups-heading{margin-bottom:12px}` (valor da V46) | Gap de 0 → 12 px em 1440 e 390, claro e escuro; botão mantém 42 px de altura |
| Preservação do desktop/tablet | Override só em ≤ 760 px | 1440: semana 168 px/dia (altura 86); 768: 92 px/dia |
| Cores/highlight | Sem alteração de cores | Claro: círculo azul `#02648e` com número branco; escuro: círculo claro com número branco; raio 50% |

## 5. Funcionalidades pendentes

| Área | Pendência | Dependência |
| --- | --- | --- |
| Modelagem MySQL | **Fases 4A e 4B concluídas**: modelo/SQL/runner revisados; expansão `0001`–`0002` aplicada em 06/12/2026 com backups pré/pós verificados e validação estrutural. Pendente: serviços/rotas + transição (5A), execução/séries (5B) e contração (5C) | Fases 5A, 5B e 5C + autorização explícita |
| Fluxos de escrita | **Validação funcional completa** de `POST`/`PATCH`/`DELETE`: persistência real, erros 400/404/500, concorrência, transações, swaps OOB, estados de carregamento | Fases 5A/5B |
| Treino | Séries individuais (hoje há um único registro por exercício/dia) e edição de múltiplas séries | 4B + 5A/5B |
| Execução de treino | Cronômetro geral/descanso, pausa/retomada, progresso, finalização | 5A/5B |
| Rotinas | Criar/editar/aplicar rotinas, “Repetir treino”, “Salvar rotina”, contagem de rotinas | 4B + 5A/5B + Fase 6 |
| Biblioteca | Favoritos persistentes | 4B + 5A + Fase 6 |
| Biblioteca | Filtro por equipamento | Contrato da API Go (não expõe equipamento) |
| Evolução | Indicadores, volume, frequência, consistência, gráficos, filtros por período, calendário/histórico | 5B/5C + Fase 7 |
| Perfil | Dados pessoais, metas, conquistas, preferências de treino/descanso | 5A/5B + Fase 8 |
| Usuários | Login, sessões, permissões, isolamento por usuário (hoje tudo é do usuário `1`) | Fase 8 |
| Qualidade | Testes automatizados, auditoria de acessibilidade, cross-browser, performance | Fase 9 |
| Produção | Atualização de imagem Docker, deploy/publicação | Fases 9/10, bloqueadas até autorização |

> **Registro obrigatório:** a Fase 4B **aplicou somente a expansão** (`0001`/`0002`) após backup verificado e encerrou com backup pós-expansão também verificado; a transição e a contração **não foram executadas**. A estrutura nova foi validada por leitura e o app atual por GET/HTMX, mas os fluxos de escrita **ainda necessitam de validação funcional completa** e os novos recursos só funcionarão após a adaptação dos serviços/rotas (5A) e a execução (5B). Não declarar essas frentes como concluídas.

## 6. Validações realizadas e limitações

### 6.1 Executadas

- **Calendário mobile:** medições em navegador real (Chromium/CDP) em 320, 360, 375, 390 e 430 px; 7 dias visíveis, sem sobreposição, borda direita alinhada. Troca do dia selecionado em 390 px manteve o dia vizinho e o selecionado com 47 px (sem resize de coluna).
- **Highlight:** claro com círculo azul `#02648e` e número branco; escuro com círculo claro e número branco; raio 50%.
- **Biblioteca:** gap “Ver todos” → cards passou de 0 para 12 px em 1440 e 390, nos dois temas; altura do botão preservada (42 px).
- **Desktop/tablet:** 1440 px com 168 px/dia (altura 86); 768 px com 92 px/dia; override aplicado somente ≤ 760 px.
- **Sintaxe:** `node --check` OK em `server.js`, `config.js`, `routes/*.js`, `services/*.js`, `lib/*.js`, `public/js/app.js`, `scripts/*.js` e `mock-api/server.js`.
- **Sintaxe (Fase 4A):** `node --check scripts/migrations.js` OK.
- **Migrations (estático):** `npm run db:migrate:list` encontrou 6 arquivos com checksums SHA-256; `npm run db:migrate:selftest` validou fases (`expansion=2`, `transition=3`, `contraction=1`), ordem, prefixos únicos e checksums, **sem conexão com o banco**.
- **Fase 4B — backup:** dump completo do schema `treino` em `/home/carlos/backups/prumo/treino-20261206T174756Z.sql`, SHA-256 `080166bb5a52ed45175c6822d5fd41b9e1fe834afe1f0112a8c751b0f61a4306`; arquivo não vazio, estruturas esperadas presentes e marcador de conclusão; não restaurado.
- **Checkpoint 4B — backup pós-expansão:** dump em `/home/carlos/backups/prumo/treino-post-expansion-20261206T181151Z.sql`, SHA-256 `ef3a70d7a01f05513b432f67aa2ea6f6ba127dac1459471e06b250f8a09b674d`; 21.486 bytes, `600`, sidecar de checksum verificado, 11 `CREATE TABLE`, 4 `INSERT`, marcador `Dump completed`; não restaurado. O dump pré-expansão continua preservado.
- **Fase 4B — migrations:** `db:migrate:list`, `db:migrate:selftest`, `db:migrate:status` e `db:migrate:dry-run` executados; `npm run db:migrate` aplicou somente `expansion/0001` e `0002`. `schema_migrations` registra as duas com checksums; transição/contração permanecem pendentes.
- **Fase 4B — estrutura:** 11 tabelas (`users`, `workouts`, `workout_entries`, `routines`, `routine_entries`, `routine_sets`, `workout_sets`, `favorites`, `user_preferences`, `user_goals`, `schema_migrations`); `active_user_id` VIRTUAL, `uq_workouts_active_user`, FKs/CHECKs e defaults conferidos; `UNIQUE` legadas e colunas `reps`/`weight_kg`/`done` intactas.
- **Fase 4B — dados:** contagens antes/depois idênticas (1 usuário, 1 treino, 3 entradas); nenhum DML de limpeza ou conversão executado.
- **Fase 4B — aplicação:** `/health`, `/`, `/library`, `/day`, busca, filtro muscular, detalhe de exercício e fragmentos HTMX validados por GET; todos responderam 200, sem escrita.
- **Checkpoint — saúde e dados:** `/health`, `/`, `/library` e `/day` responderam 200; contagens permaneceram 1 usuário / 1 treino / 3 entradas / 2 migrations; as 7 tabelas funcionais novas permaneceram vazias.
- **Não houve** alteração de Docker, API Go, dependências ou configurações sensíveis. Os arquivos de schema/migrations e o runner foram apenas editados no repositório.

### 6.2 Limitações

- **Sem suíte de testes automatizados** no projeto (não há arquivos `*test*`/`*spec*`).
- **Expansão MySQL validada; transição/contração pendentes**: a Fase 4B executou somente `0001`/`0002` e validou o DDL no MySQL 8.4. O backfill, a troca de unicidades, `position NOT NULL` e a remoção dos agregados continuam dependentes da 5A/5C.
- **Schema definitivo incompatível com o código atual**: `workoutStore.js` ainda usa `reps`/`weight_kg`/`done` e a unicidade por exercício/dia; a transição 1003 e a contração 2001 não podem rodar antes da Fase 5A/5B.
- **Aceitação parcial no MySQL**: a coluna VIRTUAL e as constraints da expansão foram aceitas; backfill e constraints de transição ainda precisam de validação real na 5A.
- **Investigação de horário (MySQL × host)**: em 06/12/2026 host, container e MySQL estavam alinhados em UTC (`date -u` iguais; `NOW(3)`/`UTC_TIMESTAMP(3)` iguais; `@@system_time_zone=UTC`). A aparente diferença de 3 h veio da conversão de `DATETIME` pelo `mysql2` sem `timezone: 'Z'`/`dateStrings` antes de serializar; `services/db.js` e o runner usam essas opções. `schema_migrations.applied_at` armazena `17:53:55Z`. Falta confirmar clientes externos e revisar o tema na 5A; nenhuma correção de infraestrutura foi aplicada.
- **Fluxos de escrita não validados de ponta a ponta**: falta exercitar adicionar/editar/remover com MySQL real, erros de validação, concorrência e OOB em todos os alvos.
- **Validação visual limitada** às larguras testadas em Chromium/CDP; não houve dispositivos reais, Safari/Firefox nem auditoria formal de acessibilidade.
- **API de produção não habilitada** (exige autenticação); o ambiente local usa o mock. A documentação pública está desatualizada segundo o `AGENTS.md`.
- **Filtro por equipamento indisponível** no contrato atual da API.
- **Usuário único** (`DEFAULT_USER_ID=1`): não há login nem isolamento por usuário.
- **CSS/markup híbridos:** classes novas `prumo-*` convivem com componentes legados (`home-*`, `catalog`, `week-*`, `setrow`); nem todos os partials foram unificados. `views/index.ejs` é legado não usado.
- **README parcialmente desatualizado**; o código e os documentos de `references/` são a fonte de verdade.
- **Screenshots e ferramentas CDP em `/tmp` são efêmeros**; não dependem do repositório e podem não existir na próxima sessão.

## 7. Instruções para retomar o desenvolvimento

### 7.1 Leitura mínima

1. `references/AGENTS.md` — regras permanentes (stack, API, Docker, Git, segurança, critérios de aceitação).
2. `references/HANDOFF.md` — este documento.
3. `references/ROADMAP.md` — fases 00–10, estado e dependências.
4. `references/DECISIONS.md` — decisões aprovadas.
5. Código relevante: `server.js`, `routes/`, `services/`, `views/pages/shell.ejs`, `public/css/prumo.css`, `public/js/app.js`.

### 7.2 Antes de alterar qualquer coisa

```bash
cd /home/carlos/projetos/app_htmx_vibe
git branch --show-current   # deve ser redesign/prumo-v46
git status --short          # preserve as alterações não commitadas (Fases 4A/4B: 6 modificados + 9 novos + LP.html)
```

- Não descartar, sobrescrever ou commitar alterações existentes sem autorização.
- Não alterar Dockerfile, `docker-compose.yml`, containers, imagens ou volumes.
- Não executar `db:migrate`, `db:migrate:transition`, `db:migrate:contraction` ou `db:migrate:baseline` sem backup, revisão e autorização explícita.
- Não alterar a API Go, o schema do banco em uso ou configurações sensíveis sem aprovação.
- Não instalar/atualizar dependências sem autorização.
- Não fazer commit, merge, rebase, push, deploy ou publicação.

### 7.3 Subir o ambiente local

- Se o MySQL local já estiver disponível, use-o. Se for necessário subir o serviço `db` do compose, faça somente com autorização do responsável (sem alterar o compose).
- O `.env.example` aponta o mock para `http://localhost:3005/api/v1`; `config.js` usa `3055` apenas como fallback quando a variável não existe. O compose usa `http://mock:3055/api/v1`.

```bash
npm install          # somente se node_modules estiver ausente
npm run dev:all      # app em :3000 + mock em :3005 (ou MOCK_API_PORT=3105 npm run dev:all)
# alternativa: npm run dev:mock + npm run dev em terminais separados
```

Smoke test manual mínimo:

1. `GET /health` → `{ ok: true, database: "up" }`.
2. `/` → calendário da semana, troca de data, cards do dia.
3. `/library` → busca, filtro por grupo, “Ver todos”, abrir detalhe e adicionar ao treino.
4. Abrir um card do dia → alterar kg/reps/feito → conferir persistência após recarregar.
5. Alternar tema claro/escuro/sistema → recarregar e conferir persistência.
6. Testar falha da API (mock parado) → o catálogo mostra erro e o painel do dia continua funcionando.
7. Testar 320/390/768/1440 px nos dois temas.

### 7.4 Próximas etapas: 5A, 5B e 5C

**Não iniciar nenhuma delas sem autorização explícita.** A Fase 4B foi concluída; a expansão está aplicada, mas a transição e a contração não.

**4B — backup e expansão (concluída em 06/12/2026)**
- Backup verificado e aplicação exclusiva de `expansion/0001` e `0002`; validação estrutural e da app atual concluídas.
- Checkpoint de encerramento registrado no item 1.5, com backup pós-expansão verificado em `/home/carlos/backups/prumo/treino-post-expansion-20261206T181151Z.sql`; o dump pré-expansão foi preservado.
- A transição, a contração e o baseline não foram executados; nenhum dado de treino foi limpo.

**5A — serviços/rotas, interface e transição coordenada**

*5A.1 (concluída e revisada em 06/12/2026, sem migrations e inativa)*
- Camada nova criada: `sessionService`, `entryService`, `setService`, regras puras em `lib/workoutRules.js`, locks em `lib/workoutLocks.js`, tradução de erros MySQL em `lib/mysqlErrors.js` e rotas em `routes/sessions.js`, montadas em `/api` **somente** com `FEATURES.multiSessionWorkouts = true`.
- Escritores mutuamente exclusivos: `server.js` monta **ou** o roteador legado **ou** `/api`; `routes/workouts.js`, `workoutStore.js` e `scripts/import-workouts.js` recusam escrita legada com o flag ativo (409 `LEGACY_WRITE_DISABLED`).
- Catálogo validado antes da transação; snapshot do nome vem da API Go. Lock do usuário antes de `sequence_in_day`, ordem canônica de locks, limites de numeração/overflow e métricas só de séries concluídas.
- Suíte `npm test` com **74 testes** no checkpoint e app legado verificado com o flag desligado (`/api` → 404, telas/escrita legada inalteradas).

*5A.2.1 (concluída em 06/12/2026, inativa)*
- Interface EJS/HTMX pronta para ativação: seletor (D29), localStorage por usuário/data (D30), primeiro treino atômico (D31), nome opcional/visual (D32), autosseleção (D33), aviso ≥2 finalizadas (D34) e legado intocado (D35).
- `sessionDashboard`, `createSessionWithEntry`, fábrica de rotas, partials condicionais, `prumo-session.js`, refresh com `hx-sync` e CSS aditivo; `npm test` → **140 testes passando** após a revisão técnica. Nenhuma escrita real, migration ou flag ligado.
- A UI depende de `sequence_in_day`, `position` e séries reais; por isso **não roda** antes de `1001`–`1003`.

*5A.2.2A (concluída em 08/12/2026, isolada)*
- Ensaio completo em `treino_transition_test`: backup novo verificado, restauração exata, `1001`–`1003`, integração MySQL/API Go, concorrência real e Chrome/CDP; `2001` não executada.
- Quatro bugs reais corrigidos (404 de catálogo, `set_number` concorrente, timing da restauração e contador da Biblioteca). Detalhes/evidências em §1.8.
- Schema `treino`, flag principal, `.env`, Docker e app da porta 3000 intocados; schema isolado preservado.

*5A.2.2B (pendente — exige autorização explícita)*
Checklist técnico (não executar sem autorização):
1. Checkpoint do código e confirmação da branch.
2. Parar escritores antigos e identificar registros legados de teste.
3. Backup novo do schema `treino` e verificação; preservar os backups anteriores.
4. Limpar **somente** registros de teste confirmados, preservando o usuário existente.
5. Executar `transition/1001`–`1003` na ordem, com `--confirm-transition`, no schema principal.
6. Validar schema (colunas, índices, FKs, CHECKs, `position NOT NULL` e unicidades).
7. Ligar `FEATURES.multiSessionWorkouts = true` em mudança revisada.
8. Testar leitura/escrita reais, concorrência, primeiro treino, sessões adicionais e Biblioteca.
9. Validar a interface em claro/escuro/sistema, mobile/tablet/desktop e sem dependência de `2001`.
10. Definir recuperação conjunta schema+dados+código; **voltar o flag para `false` não é rollback seguro** após a transição.
11. Aposentar gradualmente `workoutStore.js` somente depois de a UI nova cobrir todos os fluxos; `2001` fica para a 5C.

**Ponto de atenção:** ativar o flag antes de `1001`–`1003` faria a leitura/escrita nova usar `sequence_in_day`/`position` ainda não migrados; executar `2001` antes do flag não é necessário e remove colunas que o legado ainda usa.

**5B — execução de treino e séries**
- Implementar séries, carga, repetições, conclusão, cronômetros, pausa/retomada e finalização.
- Exercitar os fluxos de escrita com MySQL real e confirmar persistência/retomada.

**5C — contração**
- Só após a 5B validada, backup verificado e autorização específica, executar `contraction/2001` com `--confirm-contraction`.
- Confirmar que a aplicação não usa `reps`/`weight_kg`/`done` e que o schema final está estável.

O procedimento de backup, execução e recuperação está em `references/DATABASE.md` (§7, §8 e §9).

### 7.5 Decisões das Fases 4A/4B e pendências

Decisões registradas em `references/DECISIONS.md` (D15–D23):

- Séries individuais em `workout_sets`; `workout_entries` representa a ocorrência do exercício na sessão.
- Múltiplas sessões por dia, identificadas por `id` e ordenadas por `sequence_in_day`; `active_user_id` é VIRTUAL.
- `position` obrigatória na transição 1003; `exercise_id` pode repetir na mesma sessão.
- Rotinas em `routines`/`routine_entries`/`routine_sets`, sem vínculo destrutivo com o histórico.
- Favoritos e preferências por usuário; metas apenas calculáveis (`strength`, `frequency`, `volume`, `consistency`).
- Timestamps em UTC (`DATETIME(3)`) e `workout_date` como dia local.
- A expansão `0001`/`0002` foi aplicada em 06/12/2026; transição e contração permanecem não executadas. O seed atual contém dados pessoais e não é distribuível.

Ainda em aberto:

- Metadados de equipamento (a API Go não os expõe) — bloqueado pela API.
- Autenticação/login e isolamento multiusuário — previstos para a Fase 8; até lá, usa-se `DEFAULT_USER_ID`.
- Momento exato da transição/contração e tratamento de dados de teste — Fases 5A/5C, com autorização.
- Mídia/demonstração de exercícios — depende do contrato da API.

### 7.6 Regras de ouro

1. V46 é a fonte de verdade visual; o código atual é a fonte de verdade técnica.
2. Usar exclusivamente dados reais (API Go + MySQL); não criar dados fictícios.
3. Ocultar informações ausentes em vez de inventar conteúdo.
4. Funcionalidades futuras permanecem visíveis, porém desabilitadas, sem simulação.
5. Preservar a stack (Node/Express/EJS/HTMX/Tailwind/MySQL/API Go) e a infraestrutura.
6. Preferir CSS aditivo e overrides escopados para não regredir fases aprovadas.
7. Validar com o app rodando e medições reais antes de declarar fidelidade.
8. Registrar claramente o que foi implementado, testado e o que ainda é pendente.
9. SQL de migration só é considerado pronto quando executado e validado em ambiente autorizado; até lá, é apenas código não verificado.
