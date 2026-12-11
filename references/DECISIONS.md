# DECISIONS — Prumo

> Registro compacto das decisões técnicas e visuais aprovadas. As regras permanentes estão em
> `references/AGENTS.md`; o plano, em `references/ROADMAP.md`; o estado, em `references/HANDOFF.md`.
>
> Atualizado em: 08/12/2026 · Checkpoint 5B.1 (motor de execução backend e ícone principal da Biblioteca) · Status geral: vigente para o redesign V46

## Índice

| ID | Decisão | Status |
| --- | --- | --- |
| D01 | Portabilidade direta dos componentes da V46 | Aprovada |
| D02 | Utilização exclusiva de dados reais | Aprovada |
| D03 | SVGs musculares e placeholders de exercícios | Aprovada |
| D04 | Ocultação de informações ausentes | Aprovada |
| D05 | Funcionalidades futuras visíveis, porém desabilitadas | Aprovada |
| D06 | Preservação da stack e da infraestrutura existentes | Aprovada |
| D07 | HTML renderizado no servidor + HTMX + JS nativo | Aprovada |
| D08 | Temas claro/escuro/sistema com persistência de preferência | Aprovada |
| D09 | Catálogo de exercícios na API Go, sem duplicação no MySQL | Aprovada |
| D10 | CSS aditivo e overrides escopados para preservar fases aprovadas | Aprovada |
| D11 | Usuário único `default` até a autenticação | Aprovada (provisória) |
| D12 | Gates de aprovação para schema, dependências, infraestrutura e Git | Aprovada |
| D13 | Estados vazios honestos, sem simulação de funcionalidades | Aprovada |
| D14 | Validação visual com o app rodando e medições reais | Aprovada |
| D15 | Séries individuais em `workout_sets` | Aprovada (Fase 4A) |
| D16 | Múltiplas sessões de treino por dia | Aprovada (Fase 4A) |
| D17 | Entrada por ocorrência de exercício (`id`/`position`) | Aprovada (Fase 4A) |
| D18 | Rotinas com estrutura própria e vínculo não destrutivo | Aprovada (Fase 4A) |
| D19 | Favoritos, preferências 1:1 e metas calculáveis por usuário | Aprovada (Fase 4A) |
| D20 | Timestamps em UTC e `workout_date` como dia local | Aprovada (Fase 4A) |
| D21 | Migrations em três fases, sem execução automática | Aprovada (Fase 4A; expansão aplicada na 4B) |
| D22 | Sequência oficial 4A/4B/5A/5B/5C/6 | Aprovada (4A/4B/5A concluídas) |
| D23 | Seed pessoal não distribuível | Aprovada |
| D24 | Ativação da camada multi-sessão por feature flag de código | Aprovada e ativada na 5A.2.2B |
| D25 | Conclusão de entrada derivada das séries, nunca persistida | Aprovada (Fase 5A.1) |
| D26 | Caminhos de escrita legados mutuamente exclusivos | Aprovada (revisão 5A.1) |
| D27 | Catálogo é a fonte do snapshot de `exercise_name` | Aprovada (revisão 5A.1) |
| D28 | Status de execução e exclusão de sessão finalizada bloqueados até a 5B | Aprovada (revisão 5A.1) |
| D29 | Seletor compacto de sessões entre calendário e rotinas | Aprovada (5A.2.1) |
| D30 | Preferência de sessão em localStorage por usuário + data | Aprovada (5A.2.1) |
| D31 | Dia vazio sem criação avulsa; primeira sessão nasce com o primeiro exercício | Aprovada (5A.2.1) |
| D32 | Nome da sessão livre/opcional; `Treino N` é visual e derivado | Aprovada (5A.2.1) |
| D33 | Sessão recém-criada é selecionada automaticamente | Aprovada (5A.2.1) |
| D34 | Aviso de conclusão somente com ≥2 sessões `finished` reais | Aprovada (5A.2.1) |
| D35 | Interface nova inativa preserva integralmente o caminho legado | Aprovada (5A.2.1; superada pela ativação da 5A.2.2B) |
| D36 | Transição definitiva e ativação coordenada no schema principal | Aprovada e executada (5A.2.2B) |
| D37 | Execução autoritativa no servidor, com idempotência e 409 específico | Aprovada (5B.1) |
| D38 | Ícone do exercício representa o grupo principal; chips listam todos os grupos | Aprovada (5B.1) |
| D39 | Helpers de template entregues por contrato explícito nas rotas | Aprovada (correção do 500, 08/12/2026) |

## D01 — Portabilidade direta dos componentes da V46

**Contexto:** o protótipo `references/Prumo-prototipo-v46.html` é a fonte de verdade visual, mas não é a arquitetura de produção.

**Decisão:** portar componentes, proporções, tipografia, cores, espaçamentos, estados e comportamentos da V46 para EJS/CSS/HTMX, usando os seletores e valores reais como referência. Adaptar quando a estrutura do app diferir (ex.: a semana da V46 usa `<button>`; no app usa `<a>`), mantendo a aparência e o comportamento.

**Consequências:** fidelidade visual alta sem reintroduzir o JavaScript de demonstração/localStorage do protótipo. Divergências estruturais devem ser documentadas e resolvidas com o responsável.

## D02 — Utilização exclusiva de dados reais

**Contexto:** a V46 usa dados demonstrativos e `localStorage`; o sistema real possui API Go e MySQL.

**Decisão:** toda informação exibida deve vir da API Go (exercícios, grupos, referência) ou do MySQL (dias, registros). Não usar dados fictícios, mocks de produção ou `localStorage` como banco principal. O mock local é permitido apenas em desenvolvimento.

**Consequências:** telas podem ficar vazias quando não há dados; estados vazios/erros devem ser explícitos. Nenhuma funcionalidade deve ser “simulada” para parecer pronta.

## D03 — SVGs musculares e placeholders de exercícios

**Contexto:** a V46 possui ilustrações/fotografias; a API fornece dados anatômicos, mas não necessariamente mídia pronta para todos os exercícios.

**Decisão:** usar os SVGs musculares de `lib/muscleIcons.js` + `views/partials/muscle-icon.ejs`, mapeados por grupo. Quando não houver mapeamento seguro, usar placeholder neutro (ex.: ícone genérico em `exercise-item.ejs`). Não inventar URLs de mídia nem copiar assets sem direitos confirmados; usar dados/mídias da API quando disponíveis.

**Consequências:** consistência visual e ausência de imagens quebradas. A ausência de mídia específica é comunicada visualmente, não mascarada com conteúdo falso.

## D04 — Ocultação de informações ausentes

**Contexto:** a API pode não retornar descrição, `info_link`, mappings ou grupos secundários.

**Decisão:** omitir o bloco correspondente quando a informação não existe (ex.: `if (exercise.description)`, `if (secondaryGroups.length)`, `if (exercise.info_link)`, mappings condicionais). Rótulos neutros como “Não informado”/“—” só podem ser usados quando o layout exigir um placeholder explícito; nunca preencher com conteúdo inventado.

**Consequências:** menos ruído visual e nenhuma informação falsa. A estrutura dos modais precisa tolerar seções ausentes sem quebrar o layout.

## D05 — Funcionalidades futuras visíveis, porém desabilitadas

**Contexto:** a V46 apresenta recursos ainda sem backend/modelo (rotinas, execução, favoritos etc.).

**Decisão:** manter os componentes visíveis para comunicar o roadmap, mas desabilitados (`disabled`, `aria-disabled="true"`, `title` explicativo): “Minhas rotinas”, “Repetir treino”, “Salvar rotina”, “Finalizar”, “+ Adicionar série”, “Favoritos” e filtro de “Equipamento”. Não simular comportamento nem criar dados temporários.

**Consequências:** a interface comunica o produto completo sem enganar o usuário. Ao implementar cada recurso, remover o estado desabilitado e validar o fluxo real.

## D06 — Preservação da stack e da infraestrutura existentes

**Contexto:** o projeto já funciona com Node.js/Express/EJS/HTMX/Tailwind/MySQL/API Go e Docker.

**Decisão:** preservar integralmente a stack e a infraestrutura. Não introduzir React/Vue/Next/Angular/Svelte, não substituir o backend, não alterar a API Go, não instalar/atualizar dependências sem autorização e não modificar Dockerfile/compose/containers/imagens/volumes. O Tailwind permanece via CDN, sem build step.

**Consequências:** menor risco de regressão e continuidade operacional. Necessidades futuras de infraestrutura devem ser documentadas para a Fase 10.

## D07 — HTML renderizado no servidor + HTMX + JS nativo

**Contexto:** a V46 simula interações com JavaScript de demonstração.

**Decisão:** manter renderização HTML no servidor (EJS), atualizações parciais via HTMX e JavaScript nativo apenas para comportamentos locais do navegador (tema, diálogos, datas, toasts, histórico, cronômetros futuros). Reutilizar rotas, templates e fragmentos existentes; evitar duplicar listeners/estado após swaps.

**Consequências:** menos JavaScript, estados previsíveis e integração direta com Express/MySQL/API. Comportamentos que exigem execução local continuam em `public/js/app.js`.

## D08 — Temas claro/escuro/sistema com persistência de preferência

**Contexto:** a V46 possui modos claro e escuro; o app precisa lembrar a escolha.

**Decisão:** usar `data-theme`/`data-theme-mode` no `<html>`, tokens CSS para os dois temas e `localStorage` apenas para a preferência (`prumo-theme-mode`), com migração das chaves antigas e suporte a `prefers-color-scheme` no modo “sistema”. O bootstrap do tema ocorre antes da pintura para evitar flash.

**Consequências:** preferência persistente sem usar `localStorage` como banco de dados. Cores e contrastes devem ser validados nos dois temas.

## D09 — Catálogo de exercícios na API Go, sem duplicação no MySQL

**Contexto:** a API Go é a fonte dos exercícios e estruturas anatômicas; o MySQL guarda dados internos.

**Decisão:** não duplicar o catálogo no MySQL. Guardar em `workout_entries` o `exercise_id` (ID externo) e o `exercise_name` como snapshot histórico, além dos dados do registro (reps, carga e feito). Consumir busca, detalhes e referência da API, com cache em memória e tratamento de indisponibilidade.

**Consequências:** consistência com a API e histórico legível. Dependência de disponibilidade da API para catálogo/referência; o painel do dia continua funcionando se a API falhar.

## D10 — CSS aditivo e overrides escopados

**Contexto:** as fases 1–3 já tinham geometria aprovada; correções pontuais não devem causar regressão.

**Decisão:** para ajustes em componentes já aprovados, adicionar um bloco ao final de `public/css/prumo.css`, com escopo restrito (ex.: `@media(max-width:760px)`). Não reescrever componentes nem alterar cores/highlights sem necessidade. Preservar desktop/tablet ao corrigir mobile.

**Consequências:** mudanças rastreáveis e reversíveis. O bloco final (linhas 798–809) contém as correções aprovadas do calendário mobile e do respiro da Biblioteca (12 px).

## D11 — Usuário único `default` até a autenticação

**Contexto:** o login ainda não existe, mas o schema já possui `users`.

**Decisão:** todos os registros pertencem a `DEFAULT_USER_ID` (padrão `1`, criado pelo seed padrão). Não presumir autenticação, sessões ou permissões. O modelo futuro deve prever `user_id` e isolamento por usuário.

**Consequências:** o app funciona em modo single-user. A autenticação e a migração para múltiplos usuários ficam para a Fase 8 (ou antes, se a migração exigir).

## D12 — Gates de aprovação para schema, dependências, infraestrutura e Git

**Contexto:** o `AGENTS.md` restringe alterações estruturais e operações de versionamento.

**Decisão:** exigir autorização explícita para alterar schema/migrations, instalar/atualizar dependências, mudar infraestrutura, criar commits, fazer merge/rebase/push ou deploy. Trabalhar somente na branch `redesign/prumo-v46` e preservar alterações existentes.

**Consequências:** nenhuma fase futura avança por conveniência técnica. A Fase 4 entrega uma proposta de modelagem antes de qualquer alteração.

## D13 — Estados vazios honestos, sem simulação

**Contexto:** Evolução, Perfil e Execução ainda não têm backend/modelo.

**Decisão:** exibir estados vazios claros, explicando a dependência, em vez de dados fictícios. Não criar usuário, histórico, metas ou indicadores de demonstração. Quando a funcionalidade for implementada, substituir o estado vazio por dados reais.

**Consequências:** transparência para o usuário e para o time. A ausência de funcionalidade fica explícita, sem dívida de “dados temporários”.

## D14 — Validação visual com o app rodando e medições reais

**Contexto:** fidelidade não pode ser declarada apenas por inspeção de código.

**Decisão:** validar no navegador (Chromium/CDP) em larguras móveis, tablet e desktop, nos temas claro e escuro, com medições de geometria e capturas de tela. Registrar limitações quando não for possível testar dispositivos/navegadores reais.

**Consequências:** evidências objetivas para as correções aprovadas; testes limitados às larguras/ambiente disponíveis devem ser declarados como tal.

## D15 — Séries individuais em `workout_sets`

**Contexto:** o modelo antigo guardava um único registro por exercício/dia (`reps` textual, `weight_kg`, `done`), insuficiente para séries com cargas/repetições diferentes.

**Decisão:** criar `workout_sets` (1:N de `workout_entries`) com `set_number`, valores planejados (`planned_reps_min/max`, `planned_weight_kg`), realizados (`actual_reps`, `actual_weight_kg`), `completed`/`completed_at` e `notes`. A unicidade é `(workout_entry_id, set_number)`. Os agregados antigos permanecem apenas durante a expansão e são removidos na contração.

**Consequências:** uma linha por série, progresso e volume calculáveis. Não há conversão automática de `3x12` em séries; a contração descarta os agregados legados (ver pendência de migração de dados).

## D16 — Múltiplas sessões de treino por dia

**Contexto:** a unicidade `(user_id, workout_date)` impedia mais de um treino no mesmo dia.

**Decisão:** permitir N sessões por usuário/dia, com `sequence_in_day` e `UNIQUE (user_id, workout_date, sequence_in_day)`. A sessão ativa única é garantida por `active_user_id`, coluna gerada **VIRTUAL** (`CASE WHEN status='in_progress' THEN user_id END`) com `UNIQUE`; os demais estados geram `NULL` e o MySQL 8.4 aceita múltiplos `NULL` no índice. VIRTUAL evita a restrição do MySQL 8.4 sobre ações referenciais em cascata em colunas-base de colunas STORED (`workouts.user_id` tem `ON DELETE CASCADE`).

**Consequências:** consultas antigas que assumem uma sessão por data ficam ambíguas após a transição 1003. O backend deve tratar 1062 como conflito de sessão ativa.

## D17 — Entrada por ocorrência de exercício (`id`/`position`)

**Contexto:** `UNIQUE (workout_id, exercise_id)` impedia repetir o mesmo exercício na sessão e não havia ordenação explícita.

**Decisão:** `workout_entries` passa a identificar a ocorrência por `id`, com `position` para ordenação e `UNIQUE (workout_id, position)` após a transição 1001. `exercise_id` pode repetir; `exercise_name` continua como snapshot histórico. Na expansão, `position` é anulável para não quebrar o código atual. O backfill preserva posições válidas, preenche apenas NULL e aborta em dados inválidos; o `NOT NULL` e a remoção da unicidade por exercício ocorrem em 1003, sem escritores antigos.

**Consequências:** exercícios repetidos e reordenação tornam-se possíveis; a posição exige controle transacional no backend.

## D18 — Rotinas com estrutura própria e vínculo não destrutivo

**Contexto:** rotinas reutilizáveis não existiam; era preciso evitá-las como cópia do histórico.

**Decisão:** `routines` (por usuário, com `is_archived`), `routine_entries` (posição e snapshot do nome) e `routine_sets` (séries planejadas). `workouts.routine_id` é opcional e usa `ON DELETE SET NULL`: excluir a rotina não apaga o histórico de treinos.

**Consequências:** aplicar rotina copia a estrutura para a sessão; o histórico permanece íntegro. A exclusão de rotina remove apenas suas entradas/séries.

## D19 — Favoritos, preferências 1:1 e metas calculáveis por usuário

**Contexto:** favoritos, preferências e metas precisam de persistência por usuário, sem antecipar autenticação.

**Decisão:** `favorites` com PK `(user_id, exercise_id)`; `user_preferences` 1:1 com PK `user_id` (tema, unidade, descanso, semana, locale, timezone); `user_goals` com tipos calculáveis (`strength`, `frequency`, `volume`, `consistency`), direção, alvo, datas e status. Progresso de metas não é persistido. O seed garante preferências para o usuário `1` (D11).

**Consequências:** dados isoláveis por `user_id` quando houver login. Metas de composição corporal e conquistas persistidas ficam para fases futuras.

## D20 — Timestamps em UTC e `workout_date` como dia local

**Contexto:** o dia do treino é local, mas timestamps de sessão/cronômetro precisam ser comparáveis.

**Decisão:** usar `DATETIME(3)` em UTC para `created_at`, `updated_at`, `started_at`, `finished_at`, `paused_at`, `completed_at` etc.; `workout_date` é `DATE` representando o dia local escolhido. Preferências guardam `timezone` IANA.

**Consequências:** cálculos de duração usam UTC; associação de sessão ao dia usa `workout_date`/timezone. Comparações ingênuas podem errar o dia.

## D21 — Migrations em três fases, sem execução automática

**Contexto:** o banco existente tem dados e o código da Fase 3 depende do schema antigo.

**Decisão:** `expansion/` (aditiva), `transition/` (backfill e troca de identidades) e `contraction/` (remoção do legado). Seis arquivos: `0001`, `0002`, `1001`, `1002`, `1003` e `2001`. O runner executa uma fase por invocação, valida prefixos únicos e checksums SHA-256, exige fases anteriores em `schema_migrations`, usa `GET_LOCK`, verifica MySQL 8.4+/schema/timezone UTC, detecta aplicação parcial e só registra sucesso após o arquivo inteiro. `transition`/`contraction` exigem confirmação adicional; `baseline` valida o contrato estrutural do schema definitivo antes de registrar. Nenhuma migration foi executada na Fase 4A; em 06/12/2026 a Fase 4B aplicou somente `expansion/0001` e `0002` após backup verificado, sem executar transição ou contração.

**Consequências:** o código antigo continua funcionando durante a expansão. A transição 1003 e a contração 2001 exigem a Fase 5A/5B validada, escritores parados, backup e autorização. DDL parcial não tem rollback automático e o runner não reaplica automaticamente.

## D22 — Sequência oficial das fases de migração

**Contexto:** a divisão anterior 4A/4B/4C/5 não separava a aplicação da expansão da adaptação dos serviços e da execução funcional.

**Decisão:** adotar a sequência 4A (preparação/revisão), 4B (backup + expansão e validação estrutural), 5A (serviços/rotas + transição coordenada), 5B (execução e séries individuais), 5C (contração) e 6 (rotinas e favoritos), seguida pelas demais fases do roadmap.

**Consequências:** a Fase 4B não implementa funcionalidades futuras; a transição não roda junto com a expansão; a contração só ocorre após validação funcional. Cada etapa exige autorização e evidências próprias.

**Status em 08/12/2026:** fases 00–04B concluídas; `expansion/0001` e `0002` aplicadas e validadas. A **5A** foi concluída: 5A.1 (serviços/rotas), 5A.2.1 (UI), 5A.2.2A (ensaio isolado) e **5A.2.2B** (transição definitiva, flag ativa e validação real no schema `treino`). `contraction/2001` permanece pendente para a 5C, depois da 5B.

## D23 — Seed pessoal não distribuível

**Contexto:** `db/init/02-seed.sql` contém nome e identificador pessoais do banco atual.

**Decisão:** preservar o usuário existente em bancos em uso e não alterar dados por migration. Antes de distribuição/publicação pública, substituir o seed por um usuário genérico.

**Consequências:** o repositório continua funcional para uso pessoal, mas não é distribuível como está. O `ON DUPLICATE KEY UPDATE id=id` evita sobrescrever o usuário atual.

## D24 — Ativação da camada multi-sessão por feature flag de código

**Contexto:** entre a 5A.1 e a transição `1001`–`1003` existe uma janela em que o schema tem `workout_entries.position` ainda anulável, identidades antigas ainda ativas e o código legado escrevendo por data/exercise_id.

**Decisão:** a camada nova fica atrás de `FEATURES.multiSessionWorkouts` em `lib/features.js` (inicialmente `false`; ativada na 5A.2.2B). A ativação é uma mudança de código revisada e versionada, não uma variável de ambiente, e segue a ordem: parar escritores → backup novo → `1001`–`1003` → flag → UI da 5A.2. A contração `2001` **não** é pré-requisito da ativação; ela pertence à 5C, após a 5B validada.

**Consequências:** com o flag desligado o comportamento é idêntico ao da Fase 4B (`/api` → 404, `/health` → 200, telas e escrita legadas inalteradas). Ligar o flag antes da transição faria a API nova escrever em `position`/identidades ainda não migradas; rodar `2001` antes do flag não traz benefício e remove colunas que o app legado ainda usa. O `.env` não alterna funcionalidades, evitando divergência entre ambientes. **Em 08/12/2026 o flag foi ativado após `1001`–`1003` e a validação estrutural; o caminho legado ficou desmontado (`/workouts` → 404).**

## D25 — Conclusão de entrada derivada das séries, nunca persistida

**Contexto:** o modelo legado guardava `done` por entrada; o modelo novo guarda `completed` por série. Manter os dois sincronizados criaria duas fontes de verdade sujeitas a divergência.

**Decisão:** `workout_entries` não tem coluna de conclusão. `deriveCompletion(sets)` (`lib/workoutRules.js`) calcula `totalSets`, `completedSets`, `allCompleted`, `actualReps` e `volumeKg` a partir de `workout_sets`. Reps realizadas e volume consideram **apenas séries concluídas**: valores digitados em série não concluída não são desempenho realizado. A série guarda `completed` e `completed_at` de forma coerente (`COALESCE` ao marcar, `NULL` ao desmarcar, atendendo ao CHECK do schema). Os serviços novos nunca escrevem `reps`, `weight_kg` ou `done`.

**Consequências:** não há backfill de conclusão na transição e o resumo sempre reflete as séries atuais. O custo é recalcular o resumo por leitura (barato, o conjunto por entrada é pequeno) e a impossibilidade de "concluir" uma entrada sem séries. Até a 5B, a UI legada continua exibindo `done` da tabela antiga; a troca de fonte ocorre junto com a ativação da 5A.2/5B.

## D26 — Caminhos de escrita legados mutuamente exclusivos

**Contexto:** `routes/workouts.js` grava por `(date, exercise_id)` e depende das unicidades antigas e das colunas `reps`/`weight_kg`/`done`. Com o modelo novo ativo, esses escritores não podem coexistir com `workout_sets`/`position`, mesmo que o roteador legado permaneça montado por engano.

**Decisão:** `server.js` monta **ou** `routes/workouts.js` (flag desligado) **ou** `routes/sessions.js` em `/api` (flag ligado). Em profundidade, `legacyWriteGuard()` no roteador legado, `assertLegacyWritesAllowed()` em `workoutStore.addEntry/updateEntry/removeEntry` e no `scripts/import-workouts.js` recusam escrita legada com o flag ativo (409 `LEGACY_WRITE_DISABLED`). Leituras legadas (`workoutStore.getDay` via dashboard) seguem liberadas até a 5A.2.

**Consequências:** não existe janela de dual-write: uma vez ligado o flag, nenhuma rota ou script escreve por data/exercise_id. A guarda é testada com duplos (flag injetável) e por verificação do mapeamento exclusivo em `server.js`. Quando a UI nova cobrir todos os fluxos, `workoutStore` pode ser aposentado; até lá, continua servindo de leitura.

## D27 — Catálogo é a fonte do snapshot de `exercise_name`

**Contexto:** o navegador enviava `exerciseName` junto com `exerciseId`, permitindo gravar nome inexistente ou divergente do catálogo. `exercise_name` é snapshot histórico e precisa refletir o exercício real no momento da criação.

**Decisão:** `addEntry` valida `exerciseId` via `services/exerciseApi.js` (`getCachedExercise` → `getExercise`) e grava o `name` retornado; qualquer `exerciseName` do cliente é ignorado. A consulta ocorre **fora da transação**, para não manter conexão MySQL aberta durante uma chamada HTTP. `updateEntry` só aceita `notes`: tentativa de renomear o snapshot → 400.

**Consequências:** não é possível cadastrar exercício inexistente (404 do catálogo → 404 `NOT_FOUND`) nem gravar nome arbitrário. A API Go continua sendo a única fonte do catálogo (D03): nada é duplicado no MySQL. Indisponibilidade do catálogo vira 502 `CATALOG_UNAVAILABLE`, sem efeitos no banco.

## D28 — Status de execução e exclusão de sessão finalizada bloqueados até a 5B

**Contexto:** `updateSession` aceitava qualquer transição da máquina de estados, mas `in_progress`/`paused`/`finished` exigem `started_at`/`finished_at`/`duration_seconds` coerentes e cronômetros, que só a 5B implementa. Do mesmo modo, excluir sessão `finished` envolve uma política de histórico ainda não definida.

**Decisão:** `createSession` cria sempre `planned`; `updateSession` aceita `name`, `notes` e `planned`↔`canceled`; status de execução → 422 com mensagem da Fase 5B. `deleteSession` recusa `finished` com 422. Nenhuma correção de registro altera timestamps de execução.

**Consequências:** o banco nunca recebe sessão artificialmente finalizada/pausada/em execução nem histórico excluído por engano. **Revisão 5B.1:** as transições de execução passaram a existir em endpoints dedicados (`POST /api/workouts/:id/start|pause|resume|finish`, D37); o `PATCH /api/workouts/:id` genérico **continua** recusando `in_progress`/`paused`/`finished` com 422 e mensagem que aponta para esses endpoints, porque só eles controlam os timestamps. A política de exclusão de sessão `finished` segue aberta para a 5B.2; a 5C pode então revisar `2001`.

## D29 — Seletor compacto de sessões entre calendário e rotinas

**Contexto:** a home precisa alternar entre as sessões reais do dia sem redesenhar a página de Treino aprovada na V46.

**Decisão:** inserir um `tablist` horizontal compacto logo após a semana do calendário e antes da barra de rotinas. Cada chip mostra `displayName`, status real e estado selecionado; suporta uma, duas ou várias sessões, nomes longos com ellipsis e rolagem horizontal em telas estreitas. A sessão selecionada determina card principal, métricas, exercícios, estados vazios e ações.

**Consequências:** a composição V46 permanece; o seletor não ocupa área fixa além da linha necessária. A identificação visual vem de `sequence_in_day`/`name`, nunca do id global. Apenas a borda/fundo/status mudam entre chips; o status também é textual (não depende só de cor).

## D30 — Preferência de sessão em localStorage por usuário + data

**Contexto:** a seleção precisa sobreviver a navegações, mas o servidor EJS não lê localStorage e a URL não deve ser o mecanismo de persistência.

**Decisão:** usar a chave própria `prumo:sessions:v1:<userId>:<date>` guardando apenas o id numérico da sessão. Cada data/usuário tem sua preferência. Requisições podem levar `workout=<id>` explicitamente para identificar a sessão pedida; o servidor valida se o id pertence ao usuário e ao dia, senão usa a primeira sessão real. Preferências inválidas/obsoletas são removidas. Nada de dados de treino, credenciais ou informações sensíveis no localStorage.

**Consequências:** a restauração é coordenada: um script inline marca `data-session-restore="pending"` antes da pintura quando a preferência difere do renderizado; `public/js/app.js` faz no máximo **uma** requisição, via formulários com `hx-sync="...:replace"`. Preferência igual ao HTML renderizado não gera requisição. `?session=` não é usado.

## D31 — Dia vazio sem criação avulsa; primeira sessão nasce com o primeiro exercício

**Contexto:** a criação de uma sessão vazia em dia sem treino duplicaria o fluxo de montagem e poderia gerar sessões órfãs se o registro do exercício falhasse.

**Decisão:** não existe ação “Nova sessão” em dia vazio. Na Biblioteca, adicionar o primeiro exercício envia `POST /api/workouts { date, exerciseId }`; o serviço `entryService.createSessionWithEntry` valida o catálogo **antes** da transação e cria sessão + entrada (`position = 1`) na mesma transação, travando o usuário antes de `sequence_in_day`. A partir da primeira sessão, o diálogo “Novo treino” cria sessões adicionais.

**Consequências:** falha de catálogo/banco não deixa sessão vazia; não há limite artificial de sessões diárias; nenhuma sessão existente é reutilizada silenciosamente quando a ação é criar outra. O fluxo legado de primeiro treino permanece intocado com o flag desligado.

## D32 — Nome da sessão livre/opcional; `Treino N` é visual e derivado

**Contexto:** exigir nome atrapalharia a criação rápida; persistir “Treino 1” faria o banco parecer conter um nome informado pelo usuário.

**Decisão:** o diálogo oferece apenas nome opcional (máx. 120). Quando `name` está vazio/NULL, a UI deriva `Treino <sequence_in_day>`. O valor automático nunca é gravado em `workouts.name` nem enviado como nome do usuário. O id global nunca é usado como número visual.

**Consequências:** renomear/ordenar permanece fiel ao banco; a interface não cria dados fictícios. Nomes extensos são truncados visualmente com ellipsis e permanecem acessíveis por `title`/`aria-label`.

## D33 — Sessão recém-criada é selecionada automaticamente

**Contexto:** após criar uma sessão, o usuário espera continuar nela, não voltar à primeira.

**Decisão:** ao receber `prumo:session` com `action = session-created`, o cliente grava a nova sessão como preferência da data e atualiza os fragmentos dependentes com `workout = sessionId`. O mesmo vale para a primeira sessão criada junto ao primeiro exercício na Biblioteca.

**Consequências:** a seleção e todos os componentes (card, métricas, exercícios, Biblioteca) refletem a mesma identidade; a data selecionada não muda.

## D34 — Aviso de conclusão somente com ≥2 sessões `finished` reais

**Contexto:** a V46 sugere um aviso de múltiplos treinos concluídos, mas a 5B ainda não finaliza sessões.

**Decisão:** o servidor conta somente `status = 'finished'` da data selecionada. Zero/uma → nenhum aviso; duas ou mais → “Você concluiu N treinos hoje.” na data atual e “N treinos concluídos neste dia.” nas demais. Sessões `canceled`, entradas ou séries concluídas não contam.

**Consequências:** o aviso fica naturalmente oculto até a 5B e nunca é demonstrado com dados fictícios. A mensagem é textual, `role="status"` e não bloqueia criar novas sessões.

## D35 — Interface nova inativa preserva integralmente o caminho legado

**Contexto:** a 5A.2.1 começa antes das migrations `1001`–`1003`; o schema ainda não tem `sequence_in_day`/`position NOT NULL` e o app legado é o único caminho válido.

**Decisão:** todas as partials/ações novas são condicionais a `view.multiSession` (derivado de `FEATURES.multiSessionWorkouts`). Com o flag `false`, o HTML servido continua sem seletor, sem diálogo, sem `/api` e com os mesmos endpoints por data/exercise_id; `services/dashboard.js` usa exclusivamente `workoutStore`. Com o flag `true`, nenhuma leitura/ação nova aponta para rota legada. A UI não depende da contração `2001`.

**Consequências:** é possível revisar a interface antes da transição sem escrever no banco atual. O caminho novo só é exercitado por testes/renderização com duplos; a validação real ocorre após a ativação coordenada (5A.2.2). **Estado em 08/12/2026:** a decisão foi superada pela ativação da 5A.2.2B; a interface e `/api` são o caminho ativo.

## D36 — Transição definitiva e ativação coordenada no schema principal

**Contexto:** a 5A.2.2A validou o procedimento em schema isolado, mas `treino` ainda estava no modelo de expansão, com fixture de teste e flag desligada.

**Decisão:** com autorização explícita, parar os escritores, gerar e verificar backup novo, remover apenas o fixture confirmado em transação, executar `1001`–`1003` com `--confirm-transition`, validar a estrutura, ativar `multiSessionWorkouts` e testar com MySQL/API Go/navegador reais. Não executar `2001`, não resetar `AUTO_INCREMENT`, não restaurar o banco durante o procedimento e não fazer commit/merge/push.

**Consequências:** o schema `treino` tem 5 migrations (`0001`–`0002`, `1001`–`1003`), a flag está ativa e o banco ficou sem fixtures (1 usuário, 0 treinos, 1 preferência). O backup pré-transição é o ponto de recuperação; voltar só o flag para `false` não é rollback seguro. A contração `2001` e a execução de séries permanecem na 5B/5C.

## D37 — Execução autoritativa no servidor, com idempotência e 409 específico

**Contexto:** cronômetro de treino é sensível a relógio do cliente, duplo clique e abas simultâneas. A expansão já reservava `started_at`/`paused_at`/`paused_seconds`/`duration_seconds` e a coluna VIRTUAL `active_user_id` com `UNIQUE`, mas nenhum código as usava.

**Decisão:** quatro endpoints dedicados (`start`, `pause`, `resume`, `finish`) mais duas leituras (`GET /workouts/:id/execution` e `GET /execution/current`) concentram a máquina de estados em `lib/workoutExecution.js` + `services/executionService.js`. Regras: `started_at` gravado **uma vez** (`COALESCE(started_at, ?)`); `paused_at` marca só a pausa corrente; `paused_seconds` acumula pausas encerradas em `resume` e `finish`; `duration_seconds` só é calculado/persistido no `finish`; leitura sempre recalcula `now - started_at - pausas`. Repetir a ação já aplicada devolve o estado atual com `changed: false` **sem `UPDATE`**; `finish` em sessão `finished` é **422** (o tempo persistido é imutável); ação fora de ordem é 422. Concorrência segue a ordem de locks `users → workouts`; a sessão `in_progress` concorrente é detectada na transação e responde **409 `SESSION_ALREADY_ACTIVE`** com `details.activeSessionId`; 1062 → 409 `SESSION_ALREADY_ACTIVE`, 1205/1213 → 409 `CONCURRENCY_CONFLICT` (nunca 500).

**Consequências:** nenhum segundo é gravado enquanto o treino roda, então fechar o navegador não pausa nem corrompe o treino, e a UI pode contar o tempo a partir dos timestamps do servidor. Duplo clique/retry de rede são seguros. O cliente nunca envia tempo, data ou status — só a ação. A interface (5B.2) fica sendo apenas apresentação dos valores devolvidos.

## D38 — Ícone do exercício representa o grupo principal; chips listam todos os grupos

**Contexto:** cards do dia, itens da Biblioteca e linhas do catálogo mostravam o ícone do **primeiro** grupo da lista da API, que nem sempre é o principal — e podia ser um grupo sem desenho mapeado, caindo no ícone neutro mesmo havendo grupo principal com ícone.

**Decisão:** `primaryMuscleGroupName(exercise)` (em `lib/muscleIcons.js`) escolhe nesta ordem: `primaryGroup`; se ausente **ou** sem ícone mapeado, o primeiro grupo de `groups` que tenha ícone; `''` quando nada é mapeável (o partial cai no ícone neutro). Os partials de exercício/entrada usam essa função; os chips de grupo da Biblioteca continuam exibindo **todos** os grupos, cada um com seu próprio ícone, sem reordenar nem descartar grupos secundários.

**Consequências:** o desenho identifica o grupo principal real do exercício, e o fallback nunca troca um principal mapeável por um secundário só porque ele vem primeiro na lista. `primaryGroup` continua vindo da API (D09/D27) e não é recalculado nem persistido no MySQL.

## D39 — Helpers de template entregues por contrato explícito nas rotas

**Contexto:** em 08/12/2026 a Biblioteca passou a responder **HTTP 500** com
`ReferenceError: primaryMuscleGroupName is not defined` em
`views/partials/library-exercise-row.ejs:3`. As partials da 5B.1 (D38) chamavam o helper,
mas ele só chegava ao EJS por `app.locals` (`server.js`). Fora de produção o EJS relê os
templates do disco a cada request, então um processo iniciado **antes** da mudança servia
partials novas com `app.locals` antigo e quebrava a página inteira — `/library` tinha itens
no catálogo, `/` não chamava o helper e continuou 200.

**Decisão:** helpers de template são um contrato explícito das rotas.
`lib/templateLocals.js` expõe `templateHelpers(appLocals)` e `routes/pages.js` exporta
`buildPageLocals(appLocals, page, locals)`, usado por `/`, `/library`, `/day` e pelo caminho
HTMX; `routes/exercises.js` repassa o mesmo bundle nos quatro renders de partial.
`app.locals` continua existindo como rede de segurança, mas **não** é o único caminho.
Nenhum helper é embrulhado em `try/catch`: helper ausente deve falhar alto, não degradar a
página silenciosamente.

**Consequências:** o contrato de render é verificável por teste — `test/sessionUi.test.js`
renderiza a cadeia real da Biblioteca usando exatamente os locals de `buildPageLocals()`, sem
o teste injetar helpers, e reproduz o `ReferenceError` original quando o helper é removido.
Como EJS herda os locals do pai nos `include`, não é preciso repetir o bundle em cada
partial; repetir na view (`shell.ejs`/`index.ejs`) criaria um `ReferenceError` em páginas que
nem usam o helper, então essa repetição foi rejeitada.

## Pendências remanescentes (Fases 5A/5B/5C)

| Tema | Pendência |
| --- | --- |
| Expansão/transição | `0001`–`0002` e `1001`–`1003` aplicadas e validadas; `2001` pendente |
| Backups | Manter `treino-20261206T174756Z.sql` (pré-4B), `treino-post-expansion-20261206T181151Z.sql` (pós-4B) e `treino-pre-transition-20261208T004211Z.sql`; nunca restaurar sem autorização |
| Camada nova | Serviços/rotas e UI ativos; **198 testes (197 passando + 1 integração gated)**; flag `true` e escritores legados desmontados/guardados |
| Interface 5A.2.1/5A.2.2B | Seletor, diálogo, preferência por usuário/data, primeiro treino atômico e estados multi-sessão validados no navegador real |
| Ensaio 5A.2.2A | Backup, restauração, `1001`–`1003`, MySQL/API Go, concorrência e navegador validados **somente** em `treino_transition_test`; quatro bugs corrigidos |
| Ativação 5A.2.2B | `1001`–`1003` no schema `treino`, flag ativa, 22+ cenários reais, testes responsivos e recuperação documentada; fixtures `7–9` removidos |
| Horário | **Resolvido na 5A.1:** leitura real confirmou `@@session.time_zone = @@global.time_zone = +00:00`, `@@system_time_zone = UTC` e `NOW(3) = UTC_TIMESTAMP(3)`; container e host em UTC, host local em `America/Sao_Paulo`. Pool e runner usam `timezone:'Z'` + `dateStrings:true`; a camada nova anexa `Z` sem reconverter. `workout_date` continua sendo o dia local do usuário |
| Escrita | Fluxos essenciais de sessão/entrada validados no schema principal; **5B.1 entregou o backend de execução** (start/pause/resume/finish) validado por testes com duplos — a validação com MySQL real e as séries em tela pertencem à 5B.2 |
| Dados legados | `reps`, `weight_kg` e `done` não são convertidos em séries; decidir exportação/descarte antes da contração |
| Autenticação | Login e isolamento multiusuário continuam previstos para a Fase 8; até lá, `DEFAULT_USER_ID=1` |
| Equipamento | A API Go não expõe equipamento; metadados permanecem bloqueados |
| Execução | **5B.1:** `start`/`pause`/`resume`/`finish` e leituras implementados no backend, cronômetro autoritativo, idempotência e 409 `SESSION_ALREADY_ACTIVE`; **5B.2** pendente (UI, séries, exclusão de `finished`, validação real). Contração `2001` continua exigindo 5B validada, backup e autorização específica |
| Mídia | Demonstrações de exercícios dependem do contrato da API |
| Aceitação MySQL | Expansão, backfill, `position NOT NULL`, unicidades, CHECKs/FKs e coluna VIRTUAL validados no schema principal; contração não executada |

## Relação com o AGENTS.md

Este documento não substitui o `AGENTS.md`. Permanecem válidos, entre outros:

- stack obrigatória e proibições de frameworks alternativos (AGENTS §2);
- integração com a API Go sem alterar contratos (AGENTS §5);
- hierarquia das fontes de verdade (AGENTS §6);
- diretrizes de HTMX/Node/Tailwind e responsividade (AGENTS §7–8);
- restrições de Docker e ambiente (AGENTS §9);
- controle de versão e operações proibidas (AGENTS §10);
- segurança e integridade dos dados (AGENTS §11);
- critérios de aceitação e relatórios (AGENTS §17–18).

Em caso de conflito entre este registro e o `AGENTS.md`, prevalece o `AGENTS.md` e a autorização explícita do responsável.
