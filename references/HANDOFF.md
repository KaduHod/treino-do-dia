# HANDOFF — Prumo (redesign V46)

> Documento de transferência de contexto para uma nova sessão. Leia junto com
> `references/AGENTS.md` (regras permanentes), `references/ROADMAP.md` (fases 00–10)
> e `references/DECISIONS.md` (decisões aprovadas).
>
> Atualizado em: 06/12/2026 · Branch: `redesign/prumo-v46` · Baseline: `1e45b78 checkpoint gtp 6 luna`

## 1. Estado atual

| Item | Estado |
| --- | --- |
| Fases 1–3 (design system, shell/layout global, redesign das telas existentes) | Concluídas no escopo visual/estrutural acordado; a validação funcional completa dos fluxos de escrita continua pendente |
| Fase 4 — Modelagem MySQL | **Não iniciada** (próxima etapa; exige autorização explícita) |
| Schema atual | MySQL 8.4 com `users`, `workouts`, `workout_entries` (schema existente; não foi alterado nesta sessão) |
| Modelagem para novas funcionalidades (rotinas, séries, favoritos, metas etc.) | **Não iniciada** |
| Fluxos de escrita (`POST/PATCH/DELETE` de registros) | Implementados no código, mas **ainda necessitam de validação funcional completa** (E2E, erros, concorrência, swaps OOB) |
| Working tree | 13 arquivos modificados, **não commitados** |
| Commits / merge / push / deploy | **Nenhum realizado** |
| Referências originais (`Prumo-prototipo-v46.html`, PDF, `AGENTS.md`, `LEIA-ME.txt`, `assets/`, `fonts/`) | Intocadas |

### 1.1 Alterações não commitadas

`git diff --stat`: 13 arquivos, +716/−155. Esta transferência adiciona ainda três documentos não rastreados: `references/HANDOFF.md`, `references/ROADMAP.md` e `references/DECISIONS.md`.

| Arquivo | Alteração principal |
| --- | --- |
| `public/css/prumo.css` | Refinos visuais V46 + bloco aditivo final com as duas correções aprovadas (linhas 798–809) |
| `views/partials/exercise-detail.ejs` | Reorganização do modal de detalhe (visual, desempenho, estruturas, ocultação de dados ausentes) |
| `services/exerciseApi.js` | Normalização/derivação de grupo principal, referência muscular e cache |
| `lib/muscleIcons.js` | Ajustes do mapa de SVGs musculares |
| `services/dashboard.js` | Enriquece registros com dados do cache da API |
| `views/pages/shell.ejs` | Ajustes do shell/tema/navegação |
| `views/partials/content.ejs` | Ajustes do dashboard de treino |
| `views/partials/day-panel.ejs` | Cards reais do treino do dia |
| `views/partials/catalog.ejs` | Busca/grupos/lista da Biblioteca |
| `views/partials/exercise-list.ejs` | Estados de erro/vazio e lista |
| `views/partials/exercise-registration.ejs` | Registro individual (kg/reps/feito) com salvamento automático |
| `views/partials/library-exercise-row.ejs` | Linha da Biblioteca e ação de adicionar |
| `views/partials/muscle-icon.ejs` | Renderização do SVG/placeholder muscular |

### 1.2 O que foi feito nesta sessão

- Aplicação das duas correções visuais aprovadas (calendário mobile e respiro da Biblioteca), de forma aditiva no fim de `public/css/prumo.css`.
- Validação por medição em navegador real (Chromium/CDP) em larguras móveis, tablet e desktop, nos temas claro e escuro.
- `node --check` executado com sucesso em todos os arquivos JS do projeto.
- Nenhuma alteração de schema, Docker, API Go, dependências ou configurações sensíveis.
- Nenhum commit, merge, push ou deploy.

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
  └─ 1:N workouts (id, user_id, workout_date, timestamps)
        └─ 1:N workout_entries (id, workout_id, exercise_id, exercise_name,
                               reps, weight_kg, done, timestamps)
```

- `workouts` tem unicidade `(user_id, workout_date)`.
- `workout_entries` tem unicidade `(workout_id, exercise_id)` e guarda um único registro por exercício/dia (`reps` textual, `weight_kg`, `done`). **Não há tabela de séries individuais.**
- `exercise_name` é um snapshot do nome vindo da API; o catálogo **não** é duplicado no MySQL.
- Enquanto não há login, tudo pertence a `DEFAULT_USER_ID` (seed `1`).
- `db/init/` roda somente no primeiro boot do volume; o schema atual **não cobre** rotinas, favoritos, metas, conquistas, perfil, sessão/tempos ou séries individuais.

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
| `db/init/01-schema.sql` | Schema `users` → `workouts` → `workout_entries` (MySQL 8.4) |
| `db/init/02-seed.sql` | Usuário `default` (`id=1`) |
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
| Modelagem MySQL | **Não iniciada.** Projetar tabelas/relacionamentos para rotinas, séries individuais, favoritos, perfil, metas, conquistas e sessão/tempos | Fase 4 + aprovação explícita |
| Fluxos de escrita | **Validação funcional completa** de `POST`/`PATCH`/`DELETE`: persistência real, erros 400/404/500, concorrência, transações, swaps OOB, estados de carregamento | Fase 4/5 |
| Treino | Séries individuais (hoje há um único registro por exercício/dia) e edição de múltiplas séries | Modelo + Fase 5 |
| Execução de treino | Cronômetro geral/descanso, pausa/retomada, progresso, finalização | Fases 4–6 |
| Rotinas | Criar/editar/aplicar rotinas, “Repetir treino”, “Salvar rotina”, contagem de rotinas | Fases 4/5/7 |
| Biblioteca | Favoritos persistentes | Fase 4/5 |
| Biblioteca | Filtro por equipamento | Contrato da API Go (não expõe equipamento) |
| Evolução | Indicadores, volume, frequência, consistência, gráficos, filtros por período, calendário/histórico | Fases 4/5/8 + histórico real |
| Perfil | Dados pessoais, metas, conquistas, preferências de treino/descanso | Fases 4/5/9 |
| Usuários | Login, sessões, permissões, isolamento por usuário (hoje tudo é do usuário `1`) | Fase 9 |
| Qualidade | Testes automatizados, auditoria de acessibilidade, cross-browser, performance | Fase 10 |
| Produção | Atualização de imagem Docker, deploy/publicação | Fase 10, bloqueada até autorização |

> **Registro obrigatório:** a modelagem do banco para as novas funcionalidades **ainda não foi iniciada** (existe apenas o schema atual de três tabelas) e os fluxos de escrita **ainda necessitam de validação funcional completa**. Não declarar essas frentes como concluídas.

## 6. Validações realizadas e limitações

### 6.1 Executadas

- **Calendário mobile:** medições em navegador real (Chromium/CDP) em 320, 360, 375, 390 e 430 px; 7 dias visíveis, sem sobreposição, borda direita alinhada. Troca do dia selecionado em 390 px manteve o dia vizinho e o selecionado com 47 px (sem resize de coluna).
- **Highlight:** claro com círculo azul `#02648e` e número branco; escuro com círculo claro e número branco; raio 50%.
- **Biblioteca:** gap “Ver todos” → cards passou de 0 para 12 px em 1440 e 390, nos dois temas; altura do botão preservada (42 px).
- **Desktop/tablet:** 1440 px com 168 px/dia (altura 86); 768 px com 92 px/dia; override aplicado somente ≤ 760 px.
- **Sintaxe:** `node --check` OK em `server.js`, `config.js`, `routes/*.js`, `services/*.js`, `lib/*.js`, `public/js/app.js`, `scripts/*.js` e `mock-api/server.js`.
- **Não houve** alteração de schema, Docker, API Go ou dependências nesta sessão.

### 6.2 Limitações

- **Sem suíte de testes automatizados** no projeto (não há arquivos `*test*`/`*spec*`).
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
git status --short          # preserve as alterações não commitadas (13 arquivos de código + 3 documentos)
```

- Não descartar, sobrescrever ou commitar alterações existentes sem autorização.
- Não alterar Dockerfile, `docker-compose.yml`, containers, imagens ou volumes.
- Não alterar a API Go, o schema MySQL, migrations ou configurações sensíveis sem aprovação.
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

### 7.4 Próxima etapa: Fase 4 — Modelagem MySQL

**Não iniciar a Fase 4 sem autorização explícita.** Quando autorizada, a primeira entrega deve ser uma **proposta**, não uma alteração de schema:

- Revisar o modelo atual (`users`, `workouts`, `workout_entries`) e suas limitações (um registro por exercício/dia).
- Propor entidades/relacionamentos para as funcionalidades pendentes (rotinas, séries individuais, favoritos, perfil, metas, conquistas, sessão/tempos).
- Definir chaves, unicidades, FKs, checks, índices e estratégia de timestamps/UTC.
- Apresentar justificativa, impacto nas funcionalidades, compatibilidade com dados existentes, estratégia de migração e rollback (AGENTS §11).
- Só executar migrations/alterar schema após aprovação explícita.

### 7.5 Decisões ainda em aberto para a Fase 4

- Manter `workout_entries` como registro único por exercício/dia ou normalizar para `workout_sets` (uma linha por série)?
- Quais entidades exatas para rotinas, metas e conquistas (nomes, cardinalidades e histórico)?
- Autenticação entra na Fase 9 ou precisa ser antecipada para isolar dados por usuário?
- Onde armazenar metadados de equipamento, já que a API Go não os expõe?
- Como tratar mídia/demonstração de exercícios (URLs da API, assets locais ou ausência)?
- Estratégia de migração dos registros atuais (reps textuais como `3x12`) para séries individuais, se houver normalização.

### 7.6 Regras de ouro

1. V46 é a fonte de verdade visual; o código atual é a fonte de verdade técnica.
2. Usar exclusivamente dados reais (API Go + MySQL); não criar dados fictícios.
3. Ocultar informações ausentes em vez de inventar conteúdo.
4. Funcionalidades futuras permanecem visíveis, porém desabilitadas, sem simulação.
5. Preservar a stack (Node/Express/EJS/HTMX/Tailwind/MySQL/API Go) e a infraestrutura.
6. Preferir CSS aditivo e overrides escopados para não regredir fases aprovadas.
7. Validar com o app rodando e medições reais antes de declarar fidelidade.
8. Registrar claramente o que foi implementado, testado e o que ainda é pendente.
