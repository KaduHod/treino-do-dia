# ROADMAP — Prumo

> Plano operacional de desenvolvimento em fases 00–10. As regras permanentes estão em
> `references/AGENTS.md`; as decisões aprovadas, em `references/DECISIONS.md`; o estado
> detalhado, em `references/HANDOFF.md`.
>
> Atualizado em: 06/12/2026 · Branch: `redesign/prumo-v46`

## 1. Visão geral

| Fase | Nome | Estado | Depende de |
| --- | --- | --- | --- |
| 00 | Auditoria e preparação | Concluída | — |
| 01 | Design system e fundação visual | Concluída | 00 |
| 02 | Shell, navegação e componentes globais | Concluída | 01 |
| 03 | Redesign das telas existentes com dados reais | Concluída no escopo visual/estrutural; validação funcional dos fluxos de escrita pendente | 01, 02 |
| 04 | **Modelagem MySQL** | **Não iniciada — próxima etapa** | 03 + autorização explícita |
| 05 | Persistência e validação dos fluxos de escrita | Não iniciada | 04 |
| 06 | Execução de treino | Não iniciada | 04, 05 |
| 07 | Rotinas e recorrência | Não iniciada | 04, 05 (reusa 06) |
| 08 | Evolução e histórico | Não iniciada | 04, 05, 06 |
| 09 | Perfil, metas, conquistas e autenticação | Não iniciada | 04, 05 |
| 10 | Validação final e preparação para produção | **Bloqueada** | 05–09 + autorização explícita |

Legenda: **Concluída** = entregue e validada no escopo da fase; **Não iniciada** = sem implementação; **Bloqueada** = depende de autorização do responsável.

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
- **Pendência:** os fluxos de escrita existentes (`POST`/`PATCH`/`DELETE`) ainda precisam de validação funcional completa; a modelagem do banco para novas funcionalidades não foi iniciada.
- Critério de saída: telas existentes fiéis à V46 com dados reais; ausência de regressões visuais conhecidas; pendências funcionais registradas.

### Fase 04 — Modelagem MySQL (não iniciada — próxima etapa)

**Objetivo:** projetar a evolução do banco para suportar as funcionalidades da V46 ainda ausentes, preservando os dados e o schema atuais.

**Estado:** não iniciada. O banco atual possui apenas `users`, `workouts` e `workout_entries`; não há modelagem para rotinas, séries individuais, favoritos, perfil, metas, conquistas ou sessão/tempos.

**Escopo proposto (a detalhar e aprovar):**
- Revisar o modelo atual e a limitação de um único registro por exercício/dia (`reps` textual).
- Definir se haverá normalização para séries individuais (ex.: `workout_sets`) e como migrar `3x12`.
- Propor entidades/relacionamentos para rotinas, favoritos, perfil, metas, conquistas e sessão.
- Definir chaves, unicidades, FKs, checks, índices, timestamps UTC e políticas de exclusão.
- Prever `user_id` em todas as entidades que precisarão de isolamento futuro.

**Entregáveis:**
1. Diagrama/descrição do modelo proposto (tabelas, colunas, relações).
2. Justificativa, impacto nas funcionalidades e compatibilidade com dados existentes.
3. Estratégia de migração e rollback (AGENTS §11).
4. Lista de decisões pendentes para aprovação.

**Regras:** não alterar schema nem executar migrations sem aprovação explícita. Nesta fase, a entrega é uma proposta técnica, não uma implementação.

**Critério de saída:** modelo aprovado pelo responsável, com migração/rollback definidos e nenhuma alteração aplicada sem autorização.

### Fase 05 — Persistência e validação dos fluxos de escrita (não iniciada)

**Objetivo:** implementar/ajustar a persistência das novas entidades e validar de ponta a ponta os fluxos de escrita existentes e novos.

- Exercitar `POST`/`PATCH`/`DELETE` com MySQL real: criação, atualização, remoção, idempotência, erros 400/404/500, transações e concorrência.
- Garantir consistência dos swaps HTMX/OOB e dos estados de carregamento/erro.
- Cobrir validações de data, IDs, reps e carga; confirmar persistência após recarregar.
- Implementar repositórios/serviços para as entidades aprovadas na Fase 04.
- Critério de saída: fluxos de escrita validados, sem regressões e com evidências de teste.

### Fase 06 — Execução de treino (não iniciada)

**Objetivo:** transformar a tela de Execução em um fluxo funcional.

- Séries individuais, carga, repetições e marcação de concluído.
- Cronômetro geral, cronômetro de descanso, pausa/retomada e progresso.
- Finalização da sessão e reflexo nos indicadores.
- Critério de saída: execução completa com persistência e retomada consistente.

### Fase 07 — Rotinas e recorrência (não iniciada)

**Objetivo:** permitir criar, salvar, aplicar e repetir rotinas.

- CRUD de rotinas e associação de exercícios.
- “Minhas rotinas”, “Salvar rotina” e “Repetir treino” habilitados.
- Aplicação de rotina a um dia e contagem de rotinas.
- Critério de saída: rotinas persistidas e reutilizáveis sem duplicar dados.

### Fase 08 — Evolução e histórico (não iniciada)

**Objetivo:** substituir o estado vazio por indicadores reais.

- Volume, frequência, consistência, séries/repetições e histórico por período.
- Gráficos, filtros de período e calendário de frequência.
- Critério de saída: indicadores derivados exclusivamente de dados reais, com filtros funcionais.

### Fase 09 — Perfil, metas, conquistas e autenticação (não iniciada)

**Objetivo:** individualizar a experiência e habilitar o gerenciamento de usuário.

- Perfil, preferências de treino/descanso, metas e conquistas.
- Login, sessão, permissões e isolamento por usuário (substituir o usuário `default`).
- Critério de saída: cada usuário acessa apenas seus dados; perfil/metas/conquistas persistidos.

### Fase 10 — Validação final e preparação para produção (bloqueada)

**Objetivo:** consolidar qualidade e preparar a publicação.

- Validação visual (mobile/tablet/desktop, claro/escuro), usabilidade e acessibilidade.
- Testes funcionais e de regressão, integração HTMX/API/MySQL e performance.
- Revisão da infraestrutura e atualização da imagem Docker.
- **Bloqueada** até autorização explícita do responsável; nenhum deploy/publicação deve ocorrer antes.

## 3. Dependências entre funcionalidades

| Funcionalidade | Depende de | Fase |
| --- | --- | --- |
| Calendário, treino do dia e registro básico (já existentes) | Schema atual `users`/`workouts`/`workout_entries`; API para nome/grupo | 03 |
| Busca, filtros e referência muscular | API Go; cache em memória | 03 |
| Adicionar/editar/remover registros | Fluxos de escrita validados; MySQL | 05 |
| Tema claro/escuro/sistema | `localStorage` apenas para preferência | 01/02 |
| Séries individuais | Modelo de dados + fluxos de escrita | 04, 05 |
| Execução (cronômetros, descanso, finalização) | Séries individuais + persistência + UI | 04, 05, 06 |
| Rotinas / repetir / salvar | Modelo + persistência; reutiliza execução | 04, 05, 07 |
| Favoritos | Modelo + persistência | 04, 05 |
| Filtro por equipamento | Contrato da API Go (hoje não expõe equipamento) | Bloqueado pela API |
| Evolução / histórico / gráficos | Modelo + persistência + histórico real gerado por treino/execução | 04, 05, 06, 08 |
| Perfil / metas / conquistas | Modelo + persistência + usuário | 04, 05, 09 |
| Autenticação / isolamento por usuário | Modelo com `user_id` + backend/sessão | 04, 09 |
| Preparação para produção | Todas as fases + autorização | 10 |

## 4. Gates de aprovação

1. **Fase 4:** apresentar proposta de modelagem (estrutura, impacto, migração e rollback) e aguardar aprovação antes de alterar schema ou executar migrations.
2. **Dependências:** qualquer nova dependência exige autorização (AGENTS §16).
3. **Infraestrutura:** Docker/compose/containers/imagens/volumes permanecem intocados até a Fase 10 e autorização específica.
4. **Versionamento:** nenhum commit, merge, rebase, push ou deploy sem autorização; a branch de trabalho é `redesign/prumo-v46`.
5. **Funcionalidades fora do escopo:** não implementar antecipadamente; registrar como pendência e propor fase.

## 5. Observações de escopo

- A numeração 00–10 é o plano operacional adotado neste projeto. O `AGENTS.md` mantém as regras permanentes e a sequência macro de migração; em caso de conflito, prevalece a autorização explícita do responsável.
- As fases 1–3 foram concluídas no escopo visual/estrutural; a validação funcional completa dos fluxos de escrita e a modelagem do banco para novas funcionalidades permanecem pendentes.
- Nenhuma fase futura deve ser iniciada por conveniência técnica sem aprovação.
