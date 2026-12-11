# ROADMAP — Prumo

> Plano operacional de desenvolvimento em fases 00–10. As regras permanentes estão em
> `references/AGENTS.md`; as decisões aprovadas, em `references/DECISIONS.md`; o estado
> detalhado, em `references/HANDOFF.md`.
>
> Atualizado em: 08/12/2026 · Checkpoint pós-5A.2.2B (5A concluída, flag ativa) · Branch: `redesign/prumo-v46`

## 1. Visão geral

| Fase | Nome | Estado | Depende de |
| --- | --- | --- | --- |
| 00 | Auditoria e preparação | Concluída | — |
| 01 | Design system e fundação visual | Concluída | 00 |
| 02 | Shell, navegação e componentes globais | Concluída | 01 |
| 03 | Redesign das telas existentes com dados reais | Concluída; fluxos essenciais de sessão/entrada validados na 5A, séries e cronômetros na 5B | 01, 02 |
| 04 | **Modelagem MySQL** | **4A/4B concluídas**: expansão `0001`–`0002` e transição `1001`–`1003` aplicadas e validadas; contração `2001` pendente | 03 + autorização explícita |
| 05 | **Implementação e transição** | **5A concluída**: serviços/rotas, UI, ensaio isolado e transição definitiva + flag ativa; **5B.1 (motor de execução backend) concluída**; **5B.2 (interface de execução e validação real) e 5C (contração) pendentes** | 04B, 5A |
| 06 | Rotinas e favoritos | Não iniciada | 04B, 5A, 5B |
| 07 | Evolução e histórico | Não iniciada | 5B, 5C |
| 08 | Perfil, metas, conquistas e autenticação | Não iniciada | 5A, 5B |
| 09 | Validação final e preparação para produção | **Bloqueada** | 05–08 + autorização explícita |
| 10 | Publicação e operação | **Bloqueada** | 09 + autorização explícita |

Legenda: **Concluída** = entregue e validada no escopo da fase; **Não iniciada** = sem implementação; **Bloqueada** = depende de autorização do responsável.

**Checkpoint 08/12/2026:** fases **00–04B concluídas** e **5A concluída** (5A.1, 5A.2.1, 5A.2.2A e **5A.2.2B**). O schema `treino` tem 5 migrations (`0001`–`0002`, `1001`–`1003`), a flag `multiSessionWorkouts` está ativa e a aplicação foi validada com MySQL/API Go reais. Backups anteriores preservados; nenhum fixture de teste permanece. Em seguida, a **5B.1** entregou o motor de execução backend (start/pause/resume/finish, cronômetro autoritativo, idempotência e 409 de concorrência) validado por testes. Próxima etapa: **5B.2** (interface de execução, séries em tela e validação com MySQL real), com autorização específica; `2001` fica para a 5C.

## 2. Detalhe das fases

### Fase 00 — Auditoria e preparação (concluída)

- Auditoria da arquitetura Node/Express/EJS/HTMX/Tailwind/MySQL e da API Go.
- Mapeamento de rotas, serviços, schema, assets, fontes e comandos de desenvolvimento.
- Identificação de funcionalidades existentes, simuladas e ausentes.
- Verificação da branch `redesign/prumo-v46` e preservação do working tree.
- Critério de saída: arquitetura compreendida, riscos e dependências documentados, referências disponíveis.

### Fase 01 — Design system e fundação visual (concluída)

- Tokens claro/escuro extraídos da V46 em `public/css/prumo.css`.
- Tipografia Funnel Display + Xmind; cores, raios, sombras, espaçamentos e breakpoints.
- Configuração do Tailwind inline no shell, mapeando tokens para variáveis CSS.
- Temas `light`/`dark`/`system` com persistência e bootstrap antes da pintura.
- Critério de saída: base visual reutilizável, sem build step e sem dependências novas.

### Fase 02 — Shell, navegação e componentes globais (concluída)

- Header desktop, navegação principal, navegação inferior mobile e footer.
- Diálogos (configurações, exercício, referência), toast e estados de carregamento/erro.
- Navegação HTMX com `hx-push-url`, `popstate` e sincronização de datas.
- Layout responsivo mobile/tablet/desktop.
- Critério de saída: shell consistente e componentes globais acessíveis nas páginas existentes.

### Fase 03 — Redesign das telas existentes com dados reais (concluída no escopo visual/estrutural)

- Treino: calendário semanal, hero, métricas reais, cards do dia e registro individual.
- Biblioteca: busca, filtros por grupo, contagem, lista e ação de adicionar.
- Modais: detalhe do exercício, registro individual e referência muscular.
- Estados vazios honestos para Evolução, Perfil e Execução; controles futuros visíveis e desabilitados.
- Correções aprovadas: calendário mobile (7 colunas sem sobreposição) e respiro da Biblioteca (12 px).
- **Pendência:** os fluxos de escrita existentes (`POST`/`PATCH`/`DELETE`) ainda precisam de validação funcional completa; a expansão do banco foi aplicada na Fase 4B, mas a adaptação dos serviços/rotas e as migrations de transição/contração permanecem pendentes.
- Critério de saída: telas existentes fiéis à V46 com dados reais; ausência de regressões visuais conhecidas; pendências funcionais registradas.

### Fase 04 — Modelagem MySQL (4A/4B concluídas)

**Objetivo:** evoluir o banco para suportar as funcionalidades da V46 ainda ausentes, preservando os dados e o schema atuais.

**Estado:** a **Fase 4A** entregou a modelagem definitiva, as migrations em três fases, o runner Node e a documentação revisada. A **Fase 4B** foi concluída em 06/12/2026: backup pré-expansão verificado, `expansion/0001` e `0002` aplicadas, 11 tabelas validadas e app atual testada por GET/HTMX. O checkpoint de encerramento gerou backup pós-expansão verificado. Transição, contração e baseline **não** foram executados; os dados legados foram preservados. A validação funcional dos fluxos de escrita e a revisão final da investigação de horário (aparente divergência MySQL × host) permanecem pendentes.

**Entregue na 4A:**
- Modelo com sessões múltiplas por dia, entradas por ocorrência (`position`) e séries individuais (`workout_sets`).
- Rotinas (`routines`, `routine_entries`, `routine_sets`), favoritos, preferências 1:1 e metas calculáveis.
- Seis migrations: `expansion/0001`, `expansion/0002`, `transition/1001`, `transition/1002`, `transition/1003`, `contraction/2001`.
- `active_user_id` como coluna VIRTUAL, preservando a unicidade da sessão ativa e a compatibilidade com a FK em cascata.
- Backfill de posições que preserva valores válidos, preenche apenas NULL e detecta dados inválidos antes das constraints.
- Runner `scripts/migrations.js` (`list`, `selftest`, `status`, `up`, `baseline`) com SHA-256, `GET_LOCK`, verificação de MySQL/schema/timezone, detecção de aplicação parcial e confirmações para transição/contração.
- `db/init/01-schema.sql` como schema definitivo de instalação limpa; `db/init/02-seed.sql` com preferências e aviso de dados pessoais.
- `db/migrations/README.md` e `references/DATABASE.md` (modelo, regras, riscos, execução e sequência oficial).
- Validação estática: `node --check`, `db:migrate:list` e `db:migrate:selftest`, sem conexão com o banco.

**Concluído na 4B (06/12/2026):**
- Backup pré-expansão verificado e aplicação **somente** de `expansion/0001` e `expansion/0002`.
- Validação de 11 tabelas, colunas, índices, CHECKs, FKs, `active_user_id` VIRTUAL e índice da sessão ativa.
- Preservação de `UNIQUE (user_id, workout_date)`, `UNIQUE (workout_id, exercise_id)`, `reps`, `weight_kg` e `done`; contagens legadas mantidas.
- App atual validada por GET/HTMX (`/health`, `/`, `/library`, `/day`, busca, filtros e detalhe), sem escrita.
- Checkpoint de encerramento com backup pós-expansão verificado em `/home/carlos/backups/prumo/treino-post-expansion-20261206T181151Z.sql` (SHA-256 `ef3a70d7a01f05513b432f67aa2ea6f6ba127dac1459471e06b250f8a09b674d`); o dump pré-expansão foi preservado.

**Concluído na 5A.2.2B:**
- `transition/1001`–`1003` aplicadas no schema principal com escritores parados e backup verificado.
- Flag `multiSessionWorkouts` ativada e validada com MySQL/API Go, navegador e limpeza dos fixtures.
- Contração `2001` e baseline permanecem bloqueados até autorização específica.

**Regras:** `transition`, `contraction` e `baseline` exigem backup, revisão e autorização explícita; a transição foi executada conforme esse gate.

**Critério de saída (4A):** arquivos de modelagem/migrations/runner/documentação revisados e validação estática aprovada, com o banco intocado.
**Critério de saída (4B):** backups pré e pós-expansão verificados, apenas `0001`/`0002` aplicadas, schema e app existente validados, sem transição/contração.

### Fase 05 — Implementação e transição (5A concluída; 5B.1 backend concluída; 5B.2/5C pendentes)

**Objetivo:** adaptar a aplicação ao modelo novo e executar a transição em janela coordenada, sem antecipar a contração.

**5A.1 — Serviços e rotas da nova camada (concluída e revisada em 06/12/2026, inativa)**
- `services/sessionService.js`, `services/entryService.js` e `services/setService.js`; apoio em `lib/errors.js`, `lib/features.js`, `lib/timestamps.js`, `lib/workoutRules.js`, `lib/workoutSql.js`, `lib/workoutMappers.js`, `lib/workoutLocks.js` e `lib/mysqlErrors.js`.
- Rotas REST/HTMX em `routes/sessions.js`, montadas em `/api` **apenas** com `FEATURES.multiSessionWorkouts = true`; UI e app legado intocados, sem migrations e sem commit.
- Escritores mutuamente exclusivos: `server.js` monta **ou** `/workouts` **ou** `/api`; roteador legado, `workoutStore` e importador recusam escrita com o flag ativo (409 `LEGACY_WRITE_DISABLED`).
- Catálogo validado antes da transação (nome do snapshot vem da API Go), lock do usuário antes de `sequence_in_day`, ordem canônica de locks, 1062/1205/1213 → 409, limites/overflow de numeração e métricas só de séries concluídas.
- Critério de saída: `npm test` com **74 testes unitários** passando e app legado funcionando com o flag desligado (`/api` 404, `/health` 200, telas e escrita legadas inalteradas). **Atingido.**

**5A.2.1 — Integração da interface multi-sessão (concluída em 06/12/2026, inativa)**
- Seletor compacto entre calendário e rotinas, diálogo “Novo treino” (nome opcional), status real e nome visual `Treino N` derivado de `sequence_in_day` (D29/D32).
- Preferência em `localStorage` por usuário+data (`prumo:sessions:v1:<userId>:<date>`), fallback validado no servidor, restauração sem flash e uma requisição no máximo (D30).
- Dia vazio sem ação avulsa: primeiro exercício cria a primeira sessão e a entrada na mesma transação (`entryService.createSessionWithEntry`); nova sessão é autosselecionada (D31/D33).
- Aviso somente com ≥2 sessões `finished` reais (D34); componentes multi-sessão (home, Biblioteca, modal, navegação) usam `workoutId`/`entryId`/`setId`.
- `services/sessionDashboard.js`, fábrica `createDashboard`, rotas testáveis, `public/js/prumo-session.js`, partials condicionais e CSS aditivo; `FEATURES.multiSessionWorkouts` permanecia `false` naquele checkpoint (ativada depois na 5A.2.2B).
- Critério de saída: `npm test` com **120 testes** passando, legado validado por GET com o flag desligado e nenhuma escrita/migration executada. **Atingido.**

**5A.2.2A — Ensaio isolado da transição (concluída em 08/12/2026)**
1. Backup novo do schema `treino` verificado e restaurado **somente** em `treino_transition_test`.
2. `transition/1001`–`1003` executadas no schema isolado; `2001` mantida pendente; backfill/constraints validados.
3. Integração real com MySQL/API Go, concorrência real e navegador (Chrome/CDP) executadas; quatro bugs corrigidos.
4. Schema principal, flag, `.env`, Docker e app da porta 3000 intocados; schema isolado preservado para revisão.
5. Critério de saída: ensaio reproduzível e documentado, sem qualquer escrita/migration em `treino`. **Atingido.**

**5A.2.2B — Transição definitiva e ativação (concluída em 08/12/2026)**
1. Escritores antigos interrompidos; backup `/home/carlos/backups/prumo/treino-pre-transition-20261208T004211Z.sql` verificado (21.486 bytes, `600`, SHA-256 `c679623a…a4f2a38`).
2. Fixture legado confirmado e removido em transação (`workout_id=4`, entradas `4–6`), preservando o usuário.
3. `transition/1001`–`1003` aplicadas no schema `treino` com `--confirm-transition`; `2001` pendente.
4. Flag ativada; app reiniciada sem watcher e validada com MySQL/API Go, navegador responsivo/temas e limpeza dos IDs de teste `7–9`.
5. Recuperação documentada em `references/DATABASE.md` §9.4; voltar só o flag a `false` não é rollback seguro.
6. Critério de saída atingido: aplicação nova e schema de transição consistentes, sem escritores antigos. `2001` permanece na 5C; `workoutStore.js` só será aposentado após a UI cobrir todos os fluxos.

**5B.1 — Motor de execução (backend) (concluída em 08/12/2026)**
- `lib/workoutExecution.js` com as regras puras (máquina de estados, `parseInstant`, arredondamento/saturação em `INT UNSIGNED`, pausa aberta, acúmulo de pausas, duração efetiva e `executionState`).
- `services/executionService.js` com `start`/`pause`/`resume`/`finish`, `getState` e `getCurrent`; cronômetro exclusivamente do servidor (`started_at` via `COALESCE`, `paused_at`, `paused_seconds`, `duration_seconds` só no finish).
- Rotas em `/api` (`POST /workouts/:id/start`, `pause`, `resume`, `finish`; `GET /workouts/:id/execution` e `/execution/current`), com `HX-Trigger` e 200 `{ execution }`.
- Idempotência (`changed: false` sem `UPDATE`), 409 `SESSION_ALREADY_ACTIVE` na largada concorrente e 1062/1205/1213 → 409; 400/404/422 nos casos de borda.
- Critério de saída: suíte verde (**198 testes, 197 passando + 1 gated**) e nenhuma escrita real. **Atingido.**

**Sessão de recuperação (08/12/2026) — regressão da Biblioteca e validação real**
- Causa do HTTP 500 em `/library`: `ReferenceError: primaryMuscleGroupName is not defined` (`partials/library-exercise-row.ejs:3`) — partials novas servidas por um processo iniciado antes da 5B.1, com `app.locals` antigo (D39).
- Correção: `lib/templateLocals.js` + `buildPageLocals()` em `routes/pages.js` + bundle nos renders de `routes/exercises.js`; teste de regressão em `test/sessionUi.test.js` (reproduz o erro quando o helper é removido).
- Validação: `npm test` → 198 (197 + 1 gated); instância temporária em `:3101` com MySQL real (leitura) e API do repo em `:3055`; `/health`, `/`, `/library`, `/session` e fragmentos HTMX 200; Chrome/CDP em 1440/768/390/360 px, temas claro e escuro.
- Calendário: markup e CSS da semana idênticos ao checkpoint aprovado `229fd61`; a diferença medida contra o protótipo V46 vem das regras legadas `prumo.css:668-677` (escritas para `<a>`) sobrepondo o seletor unificado da V46 (escrito para `<button>`). Nada foi redesenhado — aguardando screenshot do estado atual e autorização.
- Pendências abertas: reiniciar a instância da porta 3000, credenciais da API Go recusadas (401) e validação real dos endpoints de execução (5B.2, não iniciada).

**5B.2 — Interface de execução e validação real (não iniciada)**
- Acionar iniciar/pausar/retomar/finalizar pela tela, cronômetro derivado dos timestamps do servidor e séries individuais (carga, repetições, conclusão) com progresso da sessão.
- Exercitar os fluxos de escrita com MySQL real: persistência, retomada após recarregar e concorrência entre abas.
- Definir a política de exclusão de sessão `finished` (hoje 422, D28) antes da 5C.
- Critério de saída: execução completa funcional, com evidências de teste real.

**5C — Contração**
- Após a 5B validada, backup verificado e autorização, executar `contraction/2001` com `--confirm-contraction`.
- Confirmar que `reps`/`weight_kg`/`done` e seus CHECKs foram removidos e que a aplicação não os usa.
- Critério de saída: schema definitivo estável, com o código novo validado.

### Fase 06 — Rotinas e favoritos (não iniciada)

**Objetivo:** habilitar os recursos já modelados que não dependem de nova contração.

- CRUD de rotinas e associação de exercícios.
- “Minhas rotinas”, “Salvar rotina”, “Repetir treino” e favoritos habilitados.
- Aplicação de rotina a um dia e contagem de rotinas.
- Critério de saída: rotinas/favoritos persistidos e reutilizáveis sem duplicar dados.

### Fase 07 — Evolução e histórico (não iniciada)

**Objetivo:** substituir o estado vazio por indicadores reais.

- Volume, frequência, consistência, séries/repetições e histórico por período.
- Gráficos, filtros de período e calendário de frequência.
- Critério de saída: indicadores derivados exclusivamente de dados reais, com filtros funcionais.

### Fase 08 — Perfil, metas, conquistas e autenticação (não iniciada)

**Objetivo:** individualizar a experiência e habilitar o gerenciamento de usuário.

- Perfil, preferências de treino/descanso, metas e conquistas.
- Login, sessão, permissões e isolamento por usuário (substituir o usuário `default`).
- Critério de saída: cada usuário acessa apenas seus dados; perfil/metas/conquistas persistidos.

### Fase 09 — Validação final e preparação para produção (bloqueada)

**Objetivo:** consolidar qualidade e preparar a publicação.

- Validação visual (mobile/tablet/desktop, claro/escuro), usabilidade e acessibilidade.
- Testes funcionais e de regressão, integração HTMX/API/MySQL e performance.
- Revisão da infraestrutura e atualização da imagem Docker.
- **Bloqueada** até autorização explícita do responsável.

### Fase 10 — Publicação e operação (bloqueada)

**Objetivo:** publicar somente depois da validação final e de autorização específica.

- Implantação, monitoramento e procedimento de recuperação.
- **Bloqueada**; nenhum deploy/publicação deve ocorrer antes da Fase 09 e de autorização explícita.

## 3. Dependências entre funcionalidades

| Funcionalidade | Depende de | Fase |
| --- | --- | --- |
| Calendário, treino do dia e registro básico (já existentes) | Schema atual `users`/`workouts`/`workout_entries`; API para nome/grupo | 03 |
| Busca, filtros e referência muscular | API Go; cache em memória | 03 |
| Adicionar/editar/remover registros | Serviços/rotas adaptados; MySQL | 5A |
| Tema claro/escuro/sistema | `localStorage` apenas para preferência | 01/02 |
| Séries individuais | Modelo (4A) + expansão aplicada (4B) + serviços/rotas (5A) + execução (5B) | 04B, 5A, 5B |
| Execução (cronômetros, descanso, finalização) | Séries + persistência + UI | 5A, 5B |
| Rotinas / repetir / salvar | Modelo (4A) + expansão (4B) + execução (5B) | 04B, 5A, 5B, 06 |
| Favoritos | Modelo (4A) + expansão (4B) + serviços (5A) | 04B, 5A, 06 |
| Filtro por equipamento | Contrato da API Go (hoje não expõe equipamento) | Bloqueado pela API |
| Evolução / histórico / gráficos | Modelo + histórico real gerado por treino/execução | 5B, 5C, 07 |
| Perfil / metas / conquistas | Modelo (4A) + expansão (4B) + serviços (5A) + usuário | 5A, 5B, 08 |
| Autenticação / isolamento por usuário | Modelo com `user_id` + backend/sessão | 4B, 08 |
| Preparação para produção | Todas as fases + autorização | 09 |
| Publicação e operação | Fase 09 concluída + autorização | 10 |

## 4. Gates de aprovação

1. **Fases 4A/4B/5A:** modelagem revisada, expansão `0001`–`0002` e transição `1001`–`1003` aplicadas com backup verificado e validação estrutural. **Fase 5C:** `contraction/2001` e `baseline` continuam exigindo backup verificado, revisão e autorização explícita; `contraction` exige `--confirm-contraction`.
2. **Dependências:** qualquer nova dependência exige autorização (AGENTS §16).
3. **Infraestrutura:** Docker/compose/containers/imagens/volumes permanecem intocados até a Fase 10 e autorização específica.
4. **Versionamento:** nenhum commit, merge, rebase, push ou deploy sem autorização; a branch de trabalho é `redesign/prumo-v46`.
5. **Funcionalidades fora do escopo:** não implementar antecipadamente; registrar como pendência e propor fase.

## 5. Observações de escopo

- A numeração 00–10 é o plano operacional adotado neste projeto. O `AGENTS.md` mantém as regras permanentes e a sequência macro de migração; em caso de conflito, prevalece a autorização explícita do responsável.
- As fases 00–03 foram concluídas no escopo visual/estrutural; a Fase 4A preparou a modelagem, as migrations e o runner; a 4B aplicou a expansão; a 5A concluiu serviços/rotas, UI, ensaio isolado e transição definitiva, com a flag ativa; a **5B.1** entregou o motor de execução backend (cronômetro do servidor, idempotência e 409 de concorrência). A interface de execução e as séries individuais em tela ainda pertencem à 5B.2.
- A sequência oficial da migração é: 4A (preparação) → 4B (expansão aplicada) → 5A (serviços/rotas + transição) → 5B (execução/séries) → 5C (contração) → 6 (rotinas/favoritos), seguida pelas demais fases.
- Nenhuma fase futura deve ser iniciada por conveniência técnica sem aprovação.
