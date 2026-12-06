# DECISIONS — Prumo

> Registro compacto das decisões técnicas e visuais aprovadas. As regras permanentes estão em
> `references/AGENTS.md`; o plano, em `references/ROADMAP.md`; o estado, em `references/HANDOFF.md`.
>
> Atualizado em: 06/12/2026 · Checkpoint pós-Fase 4B · Status geral: vigente para o redesign V46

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
| D22 | Sequência oficial 4A/4B/5A/5B/5C/6 | Aprovada (4A/4B concluídas) |
| D23 | Seed pessoal não distribuível | Aprovada |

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

**Status em 06/12/2026:** fases 00–04B concluídas; `expansion/0001` e `0002` aplicadas e validadas. O checkpoint de encerramento preservou o backup pré-expansão e gerou backup pós-expansão verificado. A Fase 5A é a próxima etapa, ainda não iniciada.

## D23 — Seed pessoal não distribuível

**Contexto:** `db/init/02-seed.sql` contém nome e identificador pessoais do banco atual.

**Decisão:** preservar o usuário existente em bancos em uso e não alterar dados por migration. Antes de distribuição/publicação pública, substituir o seed por um usuário genérico.

**Consequências:** o repositório continua funcional para uso pessoal, mas não é distribuível como está. O `ON DUPLICATE KEY UPDATE id=id` evita sobrescrever o usuário atual.

## Pendências remanescentes (Fases 5A/5B/5C)

| Tema | Pendência |
| --- | --- |
| Expansão | `0001`/`0002` aplicadas e validadas na 4B; nenhuma migration de transição/contração executada |
| Backups | Manter `treino-20261206T174756Z.sql` (pré) e `treino-post-expansion-20261206T181151Z.sql` (pós); nunca restaurar sem autorização |
| Horário | Aparente divergência MySQL × host explicada pela conversão de `DATETIME` no `mysql2`; confirmar clientes externos na 5A |
| Escrita | Validação funcional E2E de `POST`/`PATCH`/`DELETE`, erros e concorrência ainda pendente |
| Dados legados | `reps`, `weight_kg` e `done` não são convertidos em séries; decidir exportação/descarte antes da contração |
| Autenticação | Login e isolamento multiusuário continuam previstos para a Fase 8; até lá, `DEFAULT_USER_ID=1` |
| Equipamento | A API Go não expõe equipamento; metadados permanecem bloqueados |
| Execução | Janela, novo backup, ordem e responsáveis pela transição/contração ainda precisam de autorização específica |
| Mídia | Demonstrações de exercícios dependem do contrato da API |
| Aceitação MySQL | Expansão e coluna VIRTUAL validadas; backfill, constraints de transição e contração ainda não executados |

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
