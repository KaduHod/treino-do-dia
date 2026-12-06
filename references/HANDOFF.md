# HANDOFF — Prumo (redesign V46)

> Documento de transferência de contexto para uma nova sessão. Leia junto com
> `references/AGENTS.md` (regras permanentes), `references/ROADMAP.md` (fases 00–10)
> e `references/DECISIONS.md` (decisões aprovadas).
>
> Atualizado em: 06/12/2026 · Checkpoint pós-Fase 4B · Branch: `redesign/prumo-v46` · HEAD: `229fd61 checkpoint deepseek`

## 1. Estado atual

| Item | Estado |
| --- | --- |
| Fases 00–04B | **Concluídas** no escopo documentado; a Fase 4B foi encerrada em 06/12/2026 com backup e validação estrutural |
| Fases 1–3 (design system, shell/layout global, redesign das telas existentes) | Concluídas no escopo visual/estrutural acordado; a validação funcional completa dos fluxos de escrita continua pendente. Código e documentos no commit `229fd61` |
| Fase 4A — Modelagem MySQL, migrations e runner | **Concluída** (arquivos revisados e validados estaticamente) |
| Fase 4B — Backup + expansão e validação estrutural | **Concluída em 06/12/2026**: backups pré e pós-expansão verificados, `expansion/0001`–`0002` aplicadas, schema e app validados; transição/contração não executadas |
| Fase 5A — Serviços/rotas + transição coordenada | **Não iniciada** (próxima etapa; depende da 4B validada) |
| Fase 5B — Execução de treino e séries individuais | **Não iniciada** (depende da 5A) |
| Fase 5C — Contração | **Não iniciada** (depende da 5B validada, backup e autorização) |
| Schema atual (banco em uso) | MySQL 8.4.13 com 11 tabelas (3 legadas + 8 da expansão, incluindo `schema_migrations`); expansão aplicada e dados legados preservados |
| Schema definitivo (instalação limpa) | Escrito em `db/init/01-schema.sql` para uso futuro; incompatível com o código da Fase 3 |
| Fluxos de escrita (`POST/PATCH/DELETE` de registros) | Implementados no código, mas **ainda necessitam de validação funcional completa** (E2E, erros, concorrência, swaps OOB) |
| Working tree | 6 arquivos modificados + 10 não rastreados, **não commitados** (ver 1.1); inclui `LP.html`, arquivo não relacionado ao escopo, preservado |
| Commits / merge / push / deploy das Fases 4A/4B | **Nenhum realizado** |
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
| `services/dashboard.js` | `buildStatsView` (registros enriquecidos, totais, `registeredIds`) e `buildDayView` (dia + catálogo + erro da API) |
| `services/workoutStore.js` | Persistência MySQL: `getDay`, `addEntry` (upsert do dia + unicidade por exercício), `updateEntry`, `removeEntry` (remove o dia se ficar vazio) |
| `services/db.js` | Pool único `mysql2`, `withTransaction` (commit/rollback/release), `pingDatabase`, `closePool` |
| `services/exerciseApi.js` | Cliente da API Go: envelope `{data}`, timeout, cache em memória com TTL, hidratação de detalhes com concorrência, normalização de mappings, grupo principal, catálogo e referência |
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
| `routes/workouts.js` | `POST /workouts/:date/entries`, `PATCH` e `DELETE /workouts/:date/entries/:exerciseId`; validação de data/ID/reps/carga |

### 3.2 Views

| Arquivo | Responsabilidade |
| --- | --- |
| `views/pages/shell.ejs` | Documento HTML, bootstrap do tema, Tailwind inline, header/nav desktop, nav mobile, footer, diálogos de configurações/exercício/referência, toast |
| `views/pages/library.ejs` | Página da Biblioteca (banner, título, inclusão do catálogo) |
| `views/pages/evolution.ejs` | Estado vazio honesto da Evolução (sem dados fictícios) |
| `views/pages/profile.ejs` | Estado vazio honesto do Perfil (sem usuário fictício) |
| `views/pages/session.ejs` | Estado vazio honesto da Execução (depende da evolução do modelo) |
| `views/partials/content.ejs` | Dashboard de treino: calendário semanal, hero, métricas, painel do dia |
| `views/partials/day-panel.ejs` | Cards dos exercícios reais do dia |
| `views/partials/catalog.ejs` | Busca, filtros, grupos musculares e lista da Biblioteca |
| `views/partials/exercise-list.ejs` | Lista/estados de erro e vazio para HTMX |
| `views/partials/exercise-item.ejs` | Card de exercício no catálogo; placeholder quando não há SVG seguro |
| `views/partials/library-exercise-row.ejs` | Linha compacta da Biblioteca + botão adicionar/registrado |
| `views/partials/exercise-detail.ejs` | Modal de detalhe: descrição, desempenho e estruturas (blocos condicionais) |
| `views/partials/exercise-registration.ejs` | Modal de registro individual: kg/reps/feito com auto-save e detalhes anatômicos |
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
| `public/css/prumo.css` | Tokens claro/escuro, tipografia, shell, componentes, responsividade e overrides V46 (809 linhas) |
| `public/js/app.js` | Tema (light/dark/system + persistência), atalhos de data, diálogos, toasts, sincronização de calendário, histórico/popstate, erros HTMX |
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

**5A — serviços/rotas e transição coordenada**
- Adaptar `workoutStore.js` e rotas para sessões por `id`, múltiplas sessões por dia, entradas por `id`/`position` e séries em `workout_sets`.
- Tratar 400/404/409/422/500, concorrência (sessão ativa/posição) e timezone (dia local × UTC).
- Parar escritores antigos, backup novo e executar `transition/1001`–`1003` com `--confirm-transition`.
- Validar o schema e os fluxos em ambiente de teste, sem alterar o banco de produção.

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
