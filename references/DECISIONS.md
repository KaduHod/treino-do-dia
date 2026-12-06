# DECISIONS — Prumo

> Registro compacto das decisões técnicas e visuais aprovadas. As regras permanentes estão em
> `references/AGENTS.md`; o plano, em `references/ROADMAP.md`; o estado, em `references/HANDOFF.md`.
>
> Atualizado em: 06/12/2026 · Status geral: vigente para o redesign V46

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

**Consequências:** o app funciona em modo single-user. A autenticação e a migração para múltiplos usuários ficam para a Fase 9 (ou antes, se a Fase 4 exigir).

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

## Decisões pendentes (Fase 4 — Modelagem MySQL)

Estas decisões **não foram tomadas** e devem ser apresentadas ao responsável antes de qualquer alteração de schema:

| Tema | Pergunta |
| --- | --- |
| Séries | Manter um registro por exercício/dia (`workout_entries`) ou normalizar para uma tabela de séries (`workout_sets`)? Como migrar `reps` textuais como `3x12`? |
| Entidades | Quais tabelas exatas para rotinas, favoritos, perfil, metas, conquistas e sessão/tempos? Quais cardinalidades e históricos? |
| Usuários | A autenticação entra na Fase 9 ou precisa ser antecipada para isolar dados por usuário já na Fase 4? |
| Equipamento | Onde armazenar metadados de equipamento, já que a API Go não os expõe? |
| Mídia | Como tratar demonstrações/mídias de exercícios: URLs da API, assets locais ou ausência explícita? |
| Migração | Estratégia de migração e rollback para dados existentes; período de convivência entre modelo antigo e novo. |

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
