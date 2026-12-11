# Fase 5A — UI multi-sessão: implementação, ensaio e ativação

**Status:** 5A.2.1 concluída em 06/12/2026, 5A.2.2A (ensaio isolado) e **5A.2.2B** (transição
definitiva + ativação) concluídas em 08/12/2026. `FEATURES.multiSessionWorkouts = true`; a
aplicação principal usa `/api`, e o caminho legado ficou desmontado (`/workouts` → 404). O schema
`treino` tem `1001`–`1003` aplicadas e `2001` pendente (5C). As partials continuam condicionais a
`view.multiSession`, mas esse valor agora é verdadeiro no app principal.

## 1. Decisões aprovadas (substituem as propostas anteriores)

| ID | Decisão |
| --- | --- |
| D29 | Seletor compacto entre o calendário e a barra de rotinas |
| D30 | Seleção persistida em `localStorage` por usuário + data (não na URL) |
| D31 | Dia vazio não oferece criação avulsa; a primeira sessão nasce com o primeiro exercício |
| D32 | Nome da sessão livre e opcional; `Treino N` é nome visual derivado, não persistido |
| D33 | A sessão recém-criada é selecionada automaticamente |
| D34 | Aviso somente a partir de duas sessões `finished` reais |
| D35 | Interface nova inativa, sem alterar o caminho legado |

## 2. Fluxos implementados

### A. Home com sessões (`/` e `/day`)
- `views/partials/content.ejs` adiciona `data-date`, `data-workout-id`, `data-user-id`,
  `data-multi-session` e `data-session-ids` ao `#training-page`.
- `views/partials/day-sessions.ejs` (novo) renderiza o `role="tablist"` horizontal com
  `displayName`, status real e estado selecionado. Cada chip envia
  `GET /day?date=<date>&workout=<id>` para `#training-page` com
  `hx-sync="#training-page:replace"`. A troca **não** usa `hx-push-url`: a seleção é persistida em
  localStorage e não deve empilhar histórico. A URL visível pode carregar `workout` apenas na
  requisição de navegação, que é removido do estado histórico (`hx-push-url` sem `workout`).
- `views/partials/day-panel.ejs` usa `entry.id` (entryId), `workoutId` e o status derivado
  (`Concluído`, `N/M séries` ou `—`). A remoção chama `DELETE /api/entries/:entryId`.
- Card principal, métricas, grupos, progresso, estados vazios e Biblioteca derivam da **sessão
  selecionada**. Em multi-sessão não há formulário editável de reps/carga na home (5B).

### B. Criar sessão adicional
- Botão discreto “Novo treino” ao lado do seletor, visível apenas quando o dia já tem ao menos uma
  sessão (não existe em dia vazio).
- `<dialog id="session-dialog">` no padrão de `#settings-dialog`, com **nome opcional (máx. 120)** e
  data fixa do calendário.
- `hx-post="/api/workouts"`, `hx-swap="none"`; o JSON não é injetado no DOM. A resposta emite
  `HX-Reswap: none` + `HX-Trigger: prumo:session` (`session-created`, `date`, `sessionId`).
- A UI grava a nova sessão como preferência **na data de origem do evento** e atualiza os fragmentos
  dependentes. A data visível não muda. Erros 400/409 aparecem no formulário (sem fechar o modal).
- Backend: sessão adicional vazia é aceita somente quando o dia já tem sessão; dia vazio responde
  **409 `FIRST_SESSION_REQUIRED`**. A primeira sessão é criada exclusivamente com a primeira entrada.

### C. Biblioteca
- `views/partials/library-exercise-row.ejs` e `exercise-item.ejs` mantêm o visual aprovado.
- Sessão selecionada: `POST /api/workouts/<sessionId>/entries` com `{ exerciseId }` (sem
  `exerciseName`; o snapshot vem do catálogo), `hx-swap="none"`.
- Dia vazio: `POST /api/workouts` com `{ date, exerciseId }` cria a primeira sessão **e** a entrada
  na mesma transação (`entryService.createSessionWithEntry`), evitando sessão órfã.
- O modal (`exercise-detail.ejs` / `exercise-registration.ejs`) usa `workout` + `entry` explícitos;
  no modelo novo o registro é **somente leitura** (séries planejadas/realizadas reais quando
  existirem); “Adicionar série” permanece desabilitado até a 5B.

### D. Aviso de conclusão
- `finishedSessionsNotice` (`services/sessionDashboard.js`) conta apenas `status === 'finished'`.
- 0/1 → nenhum aviso; ≥2 → “Você concluiu N treinos hoje.” (data atual) ou
  “N treinos concluídos neste dia.”.
- Texto real, `role="status"`; nada é simulado enquanto a 5B não finaliza sessões.

## 3. Persistência da seleção (D30)

- Chave: `prumo:sessions:v1:<userId>:<date>`; valor: somente o id numérico.
- `public/js/prumo-session.js` (ES module, carregado antes de `app.js`) expõe leitura/escrita,
  validação, fallback, navegação por teclado, gate de respostas e mensagens de erro seguras.
- Script inline em `content.ejs`/`library.ejs` marca `data-session-restore="pending"` antes da
  pintura quando a preferência difere do HTML renderizado; CSS mantém o bloco oculto até a
  resolução. `app.js` faz **uma** requisição no máximo, via formulários ocultos
  `#session-refresh`/`#library-refresh` com `hx-sync="...:replace"`.
- Preferência igual ao renderizado → nenhuma requisição. Id inválido/obsoleto → removido e
  substituído pelo fallback real. O backend sempre valida usuário, data e existência.
- Recuperação: watchdog inline de 3,5 s libera `data-session-restore="pending"` mesmo se o módulo
  JavaScript não carregar; `app.js` limpa o estado em `sendError`, `timeout`, `abort`, `status 0`,
  404/erro de resposta, localStorage indisponível e módulo ausente. Uma chave de tentativa evita
  loop quando o servidor continua devolvendo fallback; o pior caso é exibir o fallback válido.
- `workout` explícito é permitido em requisições; `?session=` não é mecanismo de persistência.
- O coordenador de requisições usa `createSequenceGate` em todas as leituras GET: `beforeRequest`
  registra o token, `beforeSwap` impede o swap de resposta antiga e `afterRequest` libera. Escritas
  não entram no gate; o evento de mutação reconcilia a UI depois da confirmação.

## 4. Componentes/arquivos

| Arquivo | Ação |
| --- | --- |
| `services/sessionDashboard.js` | **novo**: leitura da sessão selecionada, nomes/status, conclusão derivada, aviso |
| `services/dashboard.js` | fábrica `createDashboard` com caminho legado × multi-sessão exclusivos |
| `services/entryService.js` | **novo** `createSessionWithEntry` (primeira sessão + entrada atômicas) |
| `routes/sessions.js` | fábrica testável; `POST /api/workouts` aceita `exerciseId`; erros JSON com `HX-Reswap: none` |
| `routes/pages.js` / `routes/exercises.js` | contexto `workout`/`entry`, view multi-sessão |
| `views/partials/day-sessions.ejs` | **novo** seletor + diálogo de criação |
| `views/partials/content.ejs`, `day-panel.ejs`, `exercise-detail.ejs`, `exercise-registration.ejs`, `library-exercise-row.ejs`, `exercise-item.ejs`, `catalog.ejs`, `exercise-list.ejs` | caminhos condicionais multi-sessão |
| `views/pages/library.ejs`, `shell.ejs` | contexto, refresh, nav com data/sessão, módulo de preferência |
| `public/js/prumo-session.js` | **novo** preferência/teclado/gate/erros |
| `public/js/app.js` | restauração coordenada, evento `prumo:session`, refresh, erros seguros |
| `public/css/prumo.css` | bloco aditivo do seletor/diálogo/aviso/cards (tokens V46, temas, mobile) |

## 5. HTMX e respostas

- Rotas novas respondem sempre JSON (`{ session }`, `{ entry }`, `{ error: { code, message } }`).
- `HX-Request: true` recebe `HX-Reswap: none` (sucesso **e** erro) e `HX-Trigger: prumo:session`
  com `{ action, date, sessionId?, entryId?, setId? }`. `date` e IDs vêm da resposta real do
  serviço, nunca da URL/contexto visível.
- `app.js` escuta `prumo:session` e aplica um plano (`planSessionEvent`): só atualiza a data visível
  quando `date` coincide; criação persiste/autosseleciona a sessão na data de origem; entrada/série
  de sessão antiga atualiza a sessão atual sem trocar a preferência; exclusão da selecionada pede
  fallback. Fecha apenas `#session-dialog`/`#exercise-modal` quando o contexto do modal coincide.
  Respostas GET não têm `action` e são ignoradas (sem refresh recursivo).
- Erros 400/404/409/422/502/503/500 viram mensagens compreensíveis; HTML, SQL, stack e credenciais
  não são exibidos. Requisições abortadas (`status 0`) não geram toast.
- `hx-sync` nos fragmentos + gate no `app.js` evitam respostas fora de ordem ao alternar
  data/sessão/busca/filtro. O gate é aplicado apenas a GET; escritas confirmadas não são canceladas.
  Refresh de mutação usa a navegação pendente como intenção mais recente (nunca o DOM antigo), então
  um evento atrasado não reabre a data/sessão abandonada.
- Histórico: chips de sessão não usam `hx-push-url`; busca/filtros/refresh usam `replaceState`; só
  navegação de data/página empilha (`pushState`), sem entradas redundantes.

## 6. Limites desta subfase

- Nenhuma migration, DDL/DML, alteração de dados, Docker, `.env`, API Go, dependências ou commit.
- Cronômetro, execução de séries, início/pausa/finalização, rotinas, favoritos, metas, conquistas,
  evolução e autenticação continuam fora do escopo.
- Nenhuma sessão é finalizada artificialmente para demonstrar o aviso D34.
- Naquela subfase o novo caminho ainda não havia sido validado contra o MySQL/API Go reais; isso foi
  feito na 5A.2.2A (isolado) e na 5A.2.2B (schema principal).

## 7. 5A.2.2A — ensaio isolado (concluído em 08/12/2026)

- Schema `treino_transition_test` criado, restaurado a partir de backup novo verificado e usado por
  uma cópia temporária da aplicação com a flag ativa apenas nessa cópia (porta 3105).
- `transition/1001`–`1003` aplicadas no schema isolado; `2001` não executada. Backfill, `position
  NOT NULL`, unicidade tripla, coluna VIRTUAL, preferências e colunas legadas validados.
- Integração MySQL/API Go, concorrência real e Chrome/CDP concluídas. Quatro bugs reais corrigidos:
  404 de catálogo, `MAX(set_number)+1` concorrente, timing da restauração inicial e contador da
  Biblioteca.
- Schema `treino`, flag principal, `.env`, Docker e app da porta 3000 intocados; schema isolado
  preservado. Evidências em `HANDOFF.md` §1.8.

## 8. 5A.2.2B — ativação definitiva (executada em 08/12/2026)

1. Branch/checkpoint confirmados; escritores (`npm run dev` e porta 3000) parados; MySQL/API Go
   mantidos.
2. Backup `treino-pre-transition-20261208T004211Z.sql` (21.486 bytes, `600`, SHA-256
   `c679623a…a4f2a38`) verificado.
3. Fixture legado `workout_id=4`/entradas `4–6` removido em transação; usuário preservado.
4. `transition/1001`–`1003` aplicadas com `--confirm-transition`; `2001` pendente.
5. Estrutura validada: 11 tabelas, 5 migrations, `position NOT NULL`, unicidades, VIRTUAL,
   CHECKs/FKs, preferências e colunas legadas.
6. `FEATURES.multiSessionWorkouts = true`; app reiniciada com `npm start` (sem watcher).
7. MySQL/API Go/browser reais: primeiro treino, sessão adicional, nome opcional, autosseleção,
   múltiplas sessões, exercício repetido, remoção por `entryId`, sessão vazia, localStorage,
   busca/filtro e bloqueio legado; fixtures `7–9` removidos.
8. Chrome/CDP em 1440/768/390/360, temas claro/escuro/sistema; sem overflow/JSON bruto/erro de
   console. Screenshots em `/home/carlos/backups/prumo/5a22b-screenshots/`.
9. Recuperação documentada em `references/DATABASE.md` §9.4; voltar só o flag a `false` não é
   rollback seguro.
10. `2001` mantida para a 5C.

**Ícones:** Antebraço, Core e Pescoço substituídos por SVGs anatômicos simplificados em
`lib/muscleIcons.js` e `views/partials/muscle-icon.ejs`, no mesmo `viewBox 0 0 24 24`,
`stroke-width 1.7`, `currentColor` e `muscle-fill`; comparativos claro/escuro na pasta de capturas.

**Testes após a 5A.2.2B:** `npm test` → **143 testes (142 passando + 1 integração gated)**; o teste
gated passou separado no schema isolado com `PRUMO_TRANSITION_TEST=1` e
`MYSQL_DATABASE=treino_transition_test`. A suíte cobre serviços, dashboard, contrato de rotas com
dublês, renderização EJS, helpers de cliente, concorrência simulada, eventos atrasados, filtros,
histórico, restauração e os três SVGs novos. A validação real de MySQL/API Go/browser foi concluída
no schema principal; concorrência extensiva permanece no ambiente isolado.

