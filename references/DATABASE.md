# Banco de dados — Prumo (Fase 5A concluída — transição aplicada)

> **Estado atual (08/12/2026):** as fases 00–04B, a **5A** e a **5B.1** (backend de execução) estão concluídas.
> O schema `treino` tem 11 tabelas e cinco migrations aplicadas:
> `expansion/0001`–`0002` e `transition/1001`–`1003`. `position` é `NOT NULL`,
> a unicidade tripla e a unicidade por posição estão ativas, `active_user_id` é
> VIRTUAL e as preferências padrão existem. `contraction/2001` e `baseline`
> **não** foram executados; `reps`, `weight_kg` e `done` foram preservados.
> A **5A.2.2A** ensaiou a transição em `treino_transition_test`; a **5A.2.2B**
> executou o procedimento definitivo em `treino`, removeu o fixture legado,
> ativou a flag e validou a aplicação com MySQL/API Go/browser reais. O banco
> final tem 1 usuário, 0 treinos, 0 entradas, 0 séries e 1 preferência.
> A **5B.1** implementou `start`/`pause`/`resume`/`finish` sobre as colunas de
> execução (§3.2.1) **sem nenhuma alteração de schema** e sem exercitar o banco
> real — a validação real e a interface pertencem à 5B.2.

Ambiente de referência: MySQL 8.4.13, InnoDB, `utf8mb4`, schema `treino`,
horários do banco em UTC. O catálogo de exercícios permanece exclusivamente
na API Go; `exercise_id` é referência externa, sem tabela local e sem FK.

## 0. Execução da Fase 4B

- Backup pré-expansão: `/home/carlos/backups/prumo/treino-20261206T174756Z.sql`
  (fora do repositório), 6.206 bytes, permissão `600`, SHA-256
  `080166bb5a52ed45175c6822d5fd41b9e1fe834afe1f0112a8c751b0f61a4306`.
  Dump verificado e não restaurado.
- Backup pós-expansão (checkpoint): `/home/carlos/backups/prumo/treino-post-expansion-20261206T181151Z.sql`
  (21.486 bytes, permissão `600`), SHA-256
  `ef3a70d7a01f05513b432f67aa2ea6f6ba127dac1459471e06b250f8a09b674d`,
  com sidecar `.sha256`; 11 `CREATE TABLE`, 4 `INSERT` e marcador de conclusão.
  Checksum conferido e não restaurado; o dump anterior foi preservado.
- Migrations aplicadas: `0001_expand_session_core` (checksum
  `ccd77abc5bc7`) e `0002_expand_user_features` (checksum `e05dc3071711`).
  `schema_migrations.applied_at` armazena `2026-12-06 17:53:55.754` e
  `17:53:55.845`.
- Resultado: 11 tabelas; `active_user_id` VIRTUAL e índice único da sessão
  ativa aceitos; `reps`, `weight_kg`, `done` e as unicidades legadas
  preservados.
- Dados: 1 usuário, 1 treino e 3 entradas antes e depois; nenhuma limpeza ou
  conversão de dados foi executada.
- Validação da aplicação: `/health`, `/`, `/library`, `/day`, busca, filtros,
  detalhe de exercício e fragmentos HTMX, somente por GET.
- Tempo: backup às `17:47:56Z`; expansão às `17:53:55Z`, ~6 min depois. A
  leitura inicial de `20:53:55Z` era conversão do `mysql2` no cliente, não
  diferença de relógio do MySQL.
- Horário: host, container e MySQL estavam alinhados em UTC na verificação
  (`date -u` iguais; `NOW(3) = UTC_TIMESTAMP(3)`; `@@system_time_zone=UTC`).
  A investigação de clientes externos permanece para a 5A; nenhuma correção de
  infraestrutura foi aplicada.
- Não executados: transição, contração e baseline. Recuperação: ver §9.4.

### 0.1 Ensaio isolado da transição (5A.2.2A)

Executado **somente** em `treino_transition_test`, criado para o ensaio e preservado para revisão.
O schema `treino` não foi restaurado, alterado por DDL/DML nem teve migrations de transição.

- Backup novo: `/home/carlos/backups/prumo/treino-transition-test-20261208T000223Z.sql` (21.486
  bytes, modo `600`, 11 `CREATE TABLE`, 4 `INSERT`, sem `USE`/`CREATE DATABASE`/referências
  qualificadas a `treino`), SHA-256
  `caa70c824f7aac1c1e143c3a078a4f31908b0b53f1a44f87682149754c9020a2`.
- Restauração: estrutura, índices, CHECKs, FKs, contagens `1/1/3/0/2` e `CHECKSUM TABLE` idênticos à
  origem. A sessão legada de teste `workout_id=4` foi registrada e removida **após** o backfill,
  preservando o usuário; nenhum agregado foi convertido em série.
- Migrations: `1001_transition_backfill_positions` (`2eb19ad0f5c5e1b90998a4bf717788bfdb7479fd6ddc909df963d478575ab6e2`),
  `1002_transition_seed_preferences` (`984deb8b44b08da132d2a457b33f2ddff30ab6b8f39e1d6eb86c7a7b25ab4ca7`) e
  `1003_transition_identity_constraints` (`e1e3e194679e67d1a253cc0dc372e424c60df3c7858cbd117341908d5677f4aa`)
  aplicadas; `2001` pendente.
- Estrutura validada: backfill `1,2,3`, `position NOT NULL`, unicidade
  `(user_id, workout_date, sequence_in_day)`, unicidade `(workout_id, position)`, índice não
  exclusivo `(workout_id, exercise_id)`, `active_user_id` VIRTUAL, preferências padrão e colunas
  legadas `reps`/`weight_kg`/`done` preservadas.
- Integração/concorrência/browser reais: ver `HANDOFF.md` §1.8. A transição definitiva em `treino`
  foi executada na **5A.2.2B** (ver §0.2).

### 0.2 Transição definitiva e ativação (5A.2.2B)

Executada em 08/12/2026, com autorização explícita, escritores parados (watcher e app da porta
3000 encerrados; MySQL, Docker e API Go mantidos) e backup verificado.

- Backup: `/home/carlos/backups/prumo/treino-pre-transition-20261208T004211Z.sql` (21.486 bytes,
  modo `600`, SHA-256 `c679623a93fa13f7f715815d12cfd3d7efa7446568eb5afabe489d858a4f2a38`,
  sidecar `.sql.sha256`, 11 `CREATE TABLE`, 4 `INSERT`, marcador de conclusão e somente
  `0001`/`0002` em `schema_migrations`). Backups anteriores preservados; nenhum restaurado.
- Limpeza: `workout_id=4` e entradas `4,5,6` removidos em transação, após confirmar que eram os
  únicos dados de treino. Usuário `id=1` preservado; nenhuma série fictícia; `AUTO_INCREMENT`
  não foi reiniciado nem `TRUNCATE` foi usado.
- Migrations: `1001`–`1003` aplicadas com `--confirm-transition`; `2001` pendente. Checksums
  registrados em `schema_migrations` e iguais aos arquivos.
- Estrutura validada: 11 tabelas, 5 migrations, `position NOT NULL`, unicidade
  `(workout_id, position)`, índice não exclusivo `(workout_id, exercise_id)`, unicidade
  `(user_id, workout_date, sequence_in_day)`, `active_user_id` VIRTUAL + `uq_workouts_active_user`,
  CHECKs/FKs válidos, preferências `system/kg/60/1/pt-BR/UTC` e colunas legadas preservadas.
- Ativação: `FEATURES.multiSessionWorkouts = true`; aplicação reiniciada com `npm start` (sem
  watcher), conectada a `treino`; `/health`, `/`, `/library` e `/api/workouts` 200, `/workouts`
  legado 404. Testes reais de sessão/entrada, navegador e limpeza dos fixtures `7–9`.
- Recuperação: o backup acima é o ponto pré-transição; ver §9.4. Voltar apenas a flag para `false`
  não é rollback seguro.

## 1. Modelo definitivo

```
users 1 ─── N workouts 1 ─── N workout_entries 1 ─── N workout_sets
  │                 │
  │                 └── routine_id (opcional, proveniência) ──┐
  │                                                            │
  ├── 1 ─── N routines 1 ─── N routine_entries 1 ─── N routine_sets
  ├── 1 ─── N favorites        (PK composta user_id + exercise_id)
  ├── 1 ─── 1 user_preferences (PK user_id)
  └── 1 ─── N user_goals

schema_migrations (tabela técnica, sem relacionamento de negócio)
```

Regras estruturais:

- Entidades filhas herdam o usuário pelo pai (`workouts.user_id`,
  `routines.user_id`). `workout_entries` e `workout_sets` não repetem
  `user_id`; `routine_entries` e `routine_sets` também não.
- A mesma ocorrência de exercício pode aparecer mais de uma vez na sessão e na
  rotina. A identidade é o `id` da entrada, não `exercise_id`.
- Rotinas são modelos independentes. Usar uma rotina copia exercícios e séries
  planejadas para uma nova sessão; o histórico não é alterado depois.
- `workouts.routine_id` é proveniência opcional. `ON DELETE SET NULL` preserva
  o treino quando a rotina é excluída.
- Excluir usuário remove seus dados em cascata. Excluir sessão remove entradas
  e séries em cascata. Excluir rotina remove suas entradas/séries em cascata,
  mas não os treinos originados dela.

## 2. Tipos e convenções

| Item | Tipo | Motivo |
| --- | --- | --- |
| IDs locais | `BIGINT UNSIGNED AUTO_INCREMENT` | Compatível com `users`, `workouts` e `workout_entries` atuais |
| `exercise_id` | `INT UNSIGNED` | Compatível com o contrato atual da API Go |
| Timestamps de evento | `DATETIME(3)` | Precisão de milissegundos; persistidos em UTC |
| `workout_date` | `DATE` | Dia local escolhido pelo usuário, não UTC |
| Cargas | `DECIMAL(6,2)` | 0,00 a 1000,00 kg; zero significa sem carga externa |
| Repetições | `SMALLINT UNSIGNED` | Planejadas e realizadas; NULL = não definido/registrado |
| Booleanos | `TINYINT(1)` + `CHECK IN (0,1)` | Compatível com o schema atual |
| Textos | `VARCHAR` | Nomes, notas e descrições |
| Estado | `ENUM` | Sessões, metas e preferências com domínio fechado |

Convenções:

- `created_at`/`updated_at` usam `CURRENT_TIMESTAMP(3)` e `ON UPDATE`.
- O backend deve gravar eventos com `UTC_TIMESTAMP(3)` ou converter para UTC.
- `timezone` é um identificador IANA (`America/Sao_Paulo`). A validação de
  existência do identificador é do backend; o banco só garante texto não vazio.
- `workout_date` é a data local; nunca derive essa coluna de `started_at` em UTC
  sem aplicar o timezone do usuário.

### 2.1 `users` (existente, preservada)

| Campo | Tipo | Observação |
| --- | --- | --- |
| `id` | `BIGINT UNSIGNED` PK | Mantido |
| `username` | `VARCHAR(50)` UNIQUE | Login futuro |
| `email` | `VARCHAR(254)` UNIQUE NULL | Opcional |
| `password_hash` | `VARCHAR(255)` NULL | NULL enquanto não há login |
| `display_name` | `VARCHAR(100)` | Nome exibido |
| `is_active` | `TINYINT(1)` | CHECK 0/1 |
| `created_at`, `updated_at` | `DATETIME(3)` | UTC |

### 2.2 `workouts` — sessões de treino

| Campo | Tipo | Nulo/default | Regra |
| --- | --- | --- | --- |
| `id` | `BIGINT UNSIGNED` PK | auto | Identidade da sessão |
| `user_id` | `BIGINT UNSIGNED` | NOT NULL | FK `users(id)` ON DELETE CASCADE |
| `routine_id` | `BIGINT UNSIGNED` | NULL | FK `routines(id)` ON DELETE SET NULL |
| `workout_date` | `DATE` | NOT NULL | Dia local escolhido |
| `sequence_in_day` | `SMALLINT UNSIGNED` | NOT NULL default 1 | Positivo; único com usuário/data |
| `name` | `VARCHAR(120)` | NOT NULL default `''` | Nome opcional da sessão |
| `status` | ENUM | NOT NULL default `planned` | `planned`, `in_progress`, `paused`, `finished`, `canceled` |
| `scheduled_start_at` | `DATETIME(3)` | NULL | Planejamento; UTC |
| `started_at` | `DATETIME(3)` | NULL | Primeiro início; UTC |
| `finished_at` | `DATETIME(3)` | NULL | Fim; UTC |
| `paused_at` | `DATETIME(3)` | NULL | Início da pausa corrente; UTC |
| `paused_seconds` | `INT UNSIGNED` | NOT NULL default 0 | Pausas anteriores acumuladas |
| `duration_seconds` | `INT UNSIGNED` | NULL | Tempo ativo persistido ao finalizar |
| `notes` | `VARCHAR(500)` | NULL | Observações |
| `active_user_id` | `BIGINT UNSIGNED` gerado | VIRTUAL | `user_id` somente se `in_progress`; senão NULL. VIRTUAL porque `user_id` é base de FK com `ON DELETE CASCADE` |
| `created_at`, `updated_at` | `DATETIME(3)` | NOT NULL | UTC |

Unicidades e índices:

- `UNIQUE (user_id, workout_date, sequence_in_day)` — identidade da sessão no
  dia. No schema final não existe mais `UNIQUE (user_id, workout_date)`.
- `UNIQUE (active_user_id)` — no máximo uma sessão `in_progress` por usuário.
- `INDEX (user_id, status)` — sessões por usuário e estado.
- `INDEX (routine_id)` — proveniência.
- CHECKs: `sequence_in_day >= 1`; `finished_at` exige `started_at`;
  `finished_at >= started_at`; `paused_at <= finished_at` quando ambos existem.

### 2.3 `workout_entries` — exercícios da sessão

| Campo | Tipo | Nulo/default | Regra |
| --- | --- | --- | --- |
| `id` | `BIGINT UNSIGNED` PK | auto | Identidade da ocorrência |
| `workout_id` | `BIGINT UNSIGNED` | NOT NULL | FK `workouts(id)` ON DELETE CASCADE |
| `exercise_id` | `INT UNSIGNED` | NOT NULL | Referência externa à API Go |
| `exercise_name` | `VARCHAR(150)` | NOT NULL default `''` | Snapshot histórico |
| `position` | `SMALLINT UNSIGNED` | NOT NULL no schema final | Ordem; positivo |
| `notes` | `VARCHAR(500)` | NULL | Observações |
| `created_at`, `updated_at` | `DATETIME(3)` | NOT NULL | UTC |

Unicidades e índices:

- `UNIQUE (workout_id, position)` — ordenação determinística.
- `INDEX (workout_id, exercise_id)` — não exclusivo; permite repetir exercício.
- `INDEX (exercise_id)` — histórico por exercício.
- CHECK `position >= 1` e `exercise_id > 0`.

Campos legados `reps`, `weight_kg` e `done` existem apenas durante a expansão e
são removidos na contração. Não há conversão automática de `3x12` em séries.

### 2.4 `workout_sets` — séries individuais

| Campo | Tipo | Nulo/default | Regra |
| --- | --- | --- | --- |
| `id` | `BIGINT UNSIGNED` PK | auto | Identidade da série |
| `workout_entry_id` | `BIGINT UNSIGNED` | NOT NULL | FK `workout_entries(id)` ON DELETE CASCADE |
| `set_number` | `SMALLINT UNSIGNED` | NOT NULL | Começa em 1; positivo |
| `planned_reps_min` | `SMALLINT UNSIGNED` | NULL | Mínimo planejado |
| `planned_reps_max` | `SMALLINT UNSIGNED` | NULL | Máximo planejado |
| `planned_weight_kg` | `DECIMAL(6,2)` | NULL | Carga planejada; 0 = sem carga externa |
| `actual_reps` | `SMALLINT UNSIGNED` | NULL | Realizado; NULL = não registrado |
| `actual_weight_kg` | `DECIMAL(6,2)` | NULL | Realizado; NULL = não registrado |
| `completed` | `TINYINT(1)` | NOT NULL default 0 | 0/1 |
| `completed_at` | `DATETIME(3)` | NULL | Obrigatório se `completed = 1`; proibido se 0 |
| `notes` | `VARCHAR(255)` | NULL | Observações |
| `created_at`, `updated_at` | `DATETIME(3)` | NOT NULL | UTC |

Regras:

- `UNIQUE (workout_entry_id, set_number)`.
- `INDEX (workout_entry_id, completed)` para agregações de conclusão.
- Repetições planejadas: exatas usam mínimo = máximo; intervalos usam
  `min <= max`. Ambos NULL significa planejamento não definido; apenas um NULL
  é inválido.
- Planejado e realizado são independentes. O backend não deve preencher
  `actual_*` por dedução.
- Carga zero é válida e representa ausência de carga externa. Não atribua peso
  corporal fictício nem invente volume em kg.
- Apenas séries convencionais. Não há `set_type`, drop sets, supersets, descanso
  por série ou tabela de intervalos de pausa nesta versão.
- A conclusão do exercício é derivada: existe pelo menos uma série **e** todas
  as séries estão concluídas. Exercício sem séries nunca é concluído.

### 2.5 `routines` — rotinas reutilizáveis

| Campo | Tipo | Nulo/default | Regra |
| --- | --- | --- | --- |
| `id` | `BIGINT UNSIGNED` PK | auto | Identidade |
| `user_id` | `BIGINT UNSIGNED` | NOT NULL | FK `users(id)` ON DELETE CASCADE |
| `name` | `VARCHAR(120)` | NOT NULL | Pode repetir entre rotinas |
| `description` | `VARCHAR(500)` | NULL | Descrição livre |
| `is_archived` | `TINYINT(1)` | NOT NULL default 0 | 0/1; arquivamento lógico |
| `created_at`, `updated_at` | `DATETIME(3)` | NOT NULL | UTC |

Índice `(user_id, is_archived, updated_at)` atende listagens do usuário sem
índice redundante só em `user_id`. Exclusão de rotina é física e remove
entradas/séries por cascata; o histórico de treinos permanece.

### 2.6 `routine_entries` e `routine_sets`

`routine_entries` repete a estrutura de `workout_entries` sem vínculo com uma
sessão: `id`, `routine_id`, `exercise_id`, `exercise_name`, `position`, `notes`,
timestamps. Possui `UNIQUE (routine_id, position)`, índice não exclusivo
`(routine_id, exercise_id)`, índice `(exercise_id)` e CHECKs de posição e
`exercise_id`.

`routine_sets` contém apenas planejamento: `id`, `routine_entry_id`,
`set_number`, `planned_reps_min`, `planned_reps_max`, `planned_weight_kg`,
`notes`, timestamps. Possui `UNIQUE (routine_entry_id, set_number)` e CHECKs de
numeração, intervalo de repetições e carga não negativa. Não existem
`actual_*`, `completed` ou `completed_at` na rotina.

Ao usar uma rotina, o backend deve, em uma única transação:

1. validar que `routines.user_id` é o mesmo usuário da sessão;
2. criar a sessão com `routine_id` de proveniência;
3. copiar `routine_entries` para `workout_entries`, preservando `position`,
   `exercise_id` e o snapshot de nome;
4. copiar `routine_sets` para `workout_sets`, preservando `set_number` e os
   campos `planned_*`;
5. criar as séries realizadas com `actual_reps`, `actual_weight_kg`,
   `completed = 0` e `completed_at = NULL`;
6. confirmar a transação. Falha em qualquer passo desfaz a cópia inteira.

Alterar a rotina depois não altera sessões já criadas. Excluir a rotina não
exclui as sessões; apenas `workouts.routine_id` vira NULL.

### 2.7 `favorites`

| Campo | Tipo | Regra |
| --- | --- | --- |
| `user_id` | `BIGINT UNSIGNED` | PK composta; FK `users(id)` ON DELETE CASCADE |
| `exercise_id` | `INT UNSIGNED` | PK composta; referência externa, sem FK local |
| `created_at` | `DATETIME(3)` | UTC |

A PK `(user_id, exercise_id)` impede duplicatas. O índice em `exercise_id`
atende consultas por exercício, se necessárias. Não há tabela local de catálogo
nem FK para a API Go.

### 2.8 `user_preferences` (1:1)

| Campo | Tipo | Default | Regra |
| --- | --- | --- | --- |
| `user_id` | `BIGINT UNSIGNED` PK | — | FK `users(id)` ON DELETE CASCADE |
| `theme` | ENUM | `system` | `light`, `dark`, `system` |
| `weight_unit` | ENUM | `kg` | `kg` ou `lb`; persistência sempre em kg |
| `default_rest_seconds` | `INT UNSIGNED` | 60 | CHECK `<= 3600` |
| `week_starts_on` | `TINYINT UNSIGNED` | 1 | 1=segunda ... 7=domingo |
| `locale` | `VARCHAR(10)` | `pt-BR` | Texto não vazio |
| `timezone` | `VARCHAR(64)` | `UTC` | IANA; validado no backend |
| `created_at`, `updated_at` | `DATETIME(3)` | — | UTC |

O tema atual continua em `localStorage` até a fase de integração das
preferências. Nenhuma alteração visual é feita nesta fase.

### 2.9 `user_goals`

| Campo | Tipo | Nulo/default | Regra |
| --- | --- | --- | --- |
| `id` | `BIGINT UNSIGNED` PK | auto | Identidade |
| `user_id` | `BIGINT UNSIGNED` | NOT NULL | FK `users(id)` ON DELETE CASCADE |
| `goal_type` | ENUM | NOT NULL | `strength`, `frequency`, `volume`, `consistency` |
| `direction` | ENUM | `increase` | `increase`, `decrease`, `maintain` |
| `exercise_id` | `INT UNSIGNED` | NULL | Opcional; referência externa |
| `target_value` | `DECIMAL(10,2)` | NOT NULL | CHECK `>= 0` |
| `target_unit` | `VARCHAR(16)` | NOT NULL | Ex.: kg, sessoes, dias |
| `start_date` | `DATE` | NULL | Início do período |
| `target_date` | `DATE` | NULL | CHECK `>= start_date` |
| `status` | ENUM | `active` | `active`, `achieved`, `canceled` |
| `achieved_at` | `DATETIME(3)` | NULL | Só com status `achieved` ou `canceled` |
| `notes` | `VARCHAR(500)` | NULL | Observações |
| `created_at`, `updated_at` | `DATETIME(3)` | NOT NULL | UTC |

Progresso não é persistido: metas são calculadas a partir dos registros reais.
Não há metas de composição corporal nem tabela de medições nesta versão.
Conquistas também serão calculadas; não há tabela de conquistas até a Fase 4B.

### 2.10 `schema_migrations` (técnica)

| Campo | Tipo | Regra |
| --- | --- | --- |
| `version` | `VARCHAR(64)` PK | Prefixo + nome, ex.: `0001_expand_session_core` |
| `name` | `VARCHAR(255)` | Nome do arquivo |
| `phase` | ENUM | `expansion`, `transition`, `contraction` |
| `checksum` | `CHAR(64)` | SHA-256 do conteúdo do arquivo |
| `applied_at` | `DATETIME(3)` | UTC, default do banco |

Índice `(phase, applied_at)` para status e auditoria.

## 3. Sessões: estados, cronômetro e concorrência

### 3.1 Estados

| Estado | Significado | Campos temporais esperados |
| --- | --- | --- |
| `planned` | Planejada, ainda não iniciada | `started_at`/`finished_at` NULL |
| `in_progress` | Cronômetro ativo | `started_at` preenchido; `paused_at` NULL |
| `paused` | Cronômetro pausado | `started_at` e `paused_at` preenchidos |
| `finished` | Sessão encerrada | `started_at`, `finished_at`, `duration_seconds` preenchidos |
| `canceled` | Encerrada sem treino válido | `finished_at` opcional; não conta nas métricas |

Transições permitidas:

```
planned ──▶ in_progress ──▶ paused ──▶ in_progress
   │             │              │
   │             ├──────────────┴──▶ finished
   │             │
   └─────────────┴──────────────────▶ canceled

finished ──▶ finished   (somente correções de registros; cronômetro não reinicia)
canceled ──▶ canceled   (terminal)
```

Regras:

- `planned` pode ser editada ou cancelada.
- `in_progress` pode pausar, finalizar ou cancelar.
- `paused` pode retomar, finalizar ou cancelar.
- `finished` não volta para `in_progress`/`paused`. Correções posteriores em
  entradas/séries não alteram `started_at`, `finished_at` nem
  `duration_seconds`.
- `canceled` é terminal e não entra em frequência, dias ativos ou duração.
- Apenas uma sessão `in_progress` por usuário, garantida pelo índice único da
  coluna gerada. Sessões `planned` e `paused` podem existir em quantidade
  ilimitada.

### 3.2 Cronômetro

A fonte de verdade são os campos da sessão; não existe tabela de intervalos de
pausa nesta versão.

- `started_at`: primeiro início. Não reiniciar em retomadas.
- `paused_at`: início da pausa corrente. NULL quando não pausada.
- `paused_seconds`: soma das pausas já encerradas.
- `duration_seconds`: tempo ativo persistido no encerramento.

Ao pausar:

```
paused_at = UTC_TIMESTAMP(3)
status = 'paused'
```

Ao retomar:

```
paused_seconds += TIMESTAMPDIFF(SECOND, paused_at, UTC_TIMESTAMP(3))
paused_at = NULL
status = 'in_progress'
```

Ao finalizar (pausada ou não):

```
se paused_at não for NULL:
  paused_seconds += TIMESTAMPDIFF(SECOND, paused_at, UTC_TIMESTAMP(3))
finished_at = UTC_TIMESTAMP(3)
duration_seconds = TIMESTAMPDIFF(SECOND, started_at, finished_at) - paused_seconds
paused_at = NULL
status = 'finished'
```

O backend deve usar `GREATEST(0, ...)` para nunca persistir duração negativa e
deve fazer a atualização com `WHERE id = ? AND status IN (...)` para evitar
transições concorrentes inválidas. O cronômetro deve resistir a atualização da
página, fechamento do navegador, reinício da aplicação e requisições
concorrentes porque o estado está no banco, não apenas no cliente.

### 3.2.1 Implementação real (5B.1)

O desenho acima foi implementado em `lib/workoutExecution.js` (regras puras) e
`services/executionService.js`, com cálculos em JavaScript no servidor e escrita
parametrizada (nada de `NOW()`/`TIMESTAMPDIFF` no SQL):

| Ação | `UPDATE workouts` efetivo |
| --- | --- |
| `start` | `status='in_progress'`, `started_at = COALESCE(started_at, ?)`, `paused_at=NULL`, `finished_at=NULL` |
| `pause` | `status='paused'`, `paused_at=?` |
| `resume` | `status='in_progress'`, `paused_at=NULL`, `paused_seconds=acumulado` |
| `finish` | `status='finished'`, `finished_at=?`, `paused_at=NULL`, `paused_seconds=acumulado`, `duration_seconds=tempoAtivo` |

Diferenças conscientes em relação ao esboço acima:

- **Sem `WHERE status IN (...)`:** a serialização vem de `SELECT ... FOR UPDATE` na linha do
  usuário e depois na da sessão (ordem `users → workouts`), com a máquina de estados validada
  antes da escrita. É a mesma proteção contra transição concorrente, com a vantagem de devolver
  422/409 descritivos em vez de `affectedRows = 0` silencioso.
- **`GREATEST(0, …)` em JS:** `effectiveDurationMs` nunca devolve negativo e `secondsFromMs`
  arredonda e satura em `INT UNSIGNED` (4294967295) antes de gravar.
- **`duration_seconds` só no `finish`:** durante a execução nada é atualizado por segundo; a
  leitura (`GET /workouts/:id/execution`) recalcula `now - started_at - paused_seconds - pausaAberta`.
- **Idempotência:** repetir a ação já aplicada devolve `changed: false` **sem** `UPDATE`; `finish`
  em sessão `finished` é 422 para não reescrever o tempo persistido.
- **Pausa corrente × acumulada:** `paused_seconds` só cresce em `resume`/`finish`
  (`accumulatePausedSeconds`); nunca é recalculado a partir de `started_at`.

### 3.3 Geração segura de `sequence_in_day`

O banco impõe `UNIQUE (user_id, workout_date, sequence_in_day)`. O backend deve
gerar o número dentro de transação, nunca com `MAX + 1` fora de transação:

1. `START TRANSACTION`;
2. serializar a criação por usuário, por exemplo
   `SELECT id FROM users WHERE id = ? FOR UPDATE` (lock estável) ou
   `GET_LOCK('workout_seq:<user_id>:<date>', 5)`;
3. `SELECT COALESCE(MAX(sequence_in_day), 0) + 1 FROM workouts
   WHERE user_id = ? AND workout_date = ?`;
4. inserir a sessão;
5. `COMMIT`;
6. se o MySQL retornar erro 1062 na unicidade, repetir a operação com novo
   número (número finito de tentativas).

O índice único é a garantia final; o lock apenas reduz retrabalho. Não imponha
limite artificial de sessões por dia.

### 3.4 Uma única sessão ativa

A coluna gerada `active_user_id` retorna `user_id` quando
`status = 'in_progress'` e NULL nos demais estados. O índice `UNIQUE` aceita
múltiplos NULL no MySQL 8.4, portanto:

- várias sessões `planned`, `paused`, `finished` ou `canceled` coexistem;
- uma segunda sessão `in_progress` do mesmo usuário falha com erro 1062.

O backend ainda deve validar em transação antes de iniciar/retomar:

1. bloquear o usuário (`SELECT ... FOR UPDATE`) ou usar advisory lock;
2. procurar sessão `in_progress` do usuário;
3. se existir outra, retornar conflito (`409`) sem alterar dados;
4. atualizar a sessão desejada e confirmar;
5. se houver corrida, traduzir o erro 1062 em conflito.

### 3.5 Correções em sessões finalizadas

Correções comuns (nome do exercício, notas, séries realizadas, `completed`,
`completed_at`) são permitidas sem reativar o cronômetro. Não altere
`started_at`, `finished_at` ou `duration_seconds` nessas correções. Se uma série
for marcada como concluída depois do encerramento, `completed_at` registra o
momento da correção, mas a duração da sessão permanece a persistida.

## 4. Regras de negócio consolidadas

### 4.1 Sessões e entradas

- Múltiplas sessões por usuário/dia, sem limite artificial.
- Cada sessão tem `id` próprio e `sequence_in_day` único no dia.
- Sessões sem exercícios são válidas e preservadas.
- O mesmo `exercise_id` pode repetir na sessão; cada ocorrência tem `id` e
  `position` próprios.
- `exercise_name` é snapshot histórico e não deve ser reescrito por mudanças
  futuras no catálogo da API.
- `position` é único por sessão e começa em 1.

### 4.2 Séries e conclusão

- Cada série pertence a uma ocorrência de exercício.
- `set_number` é único por entrada e começa em 1.
- Repetições exatas: `planned_reps_min = planned_reps_max`.
- Intervalo: `planned_reps_min < planned_reps_max`.
- `NULL` em planejado significa não definido; `NULL` em realizado significa
  não registrado. Não invente valores.
- `completed = 1` exige `completed_at`; `completed = 0` proíbe `completed_at`.
- A conclusão do exercício é derivada; não existe coluna `done` na entrada no
  schema final.
- Não há descanso individual por série nesta versão.

### 4.3 Rotinas

- Nomes podem repetir; não há unicidade de nome.
- Exercícios podem repetir na mesma rotina.
- Ordenação por `position`; séries por `set_number`.
- Arquivar (`is_archived = 1`) ou excluir são permitidos.
- Alterar rotina não altera histórico de sessões.
- Criar sessão a partir de rotina copia planejamento e deixa realizado vazio.
- `workouts.routine_id` é proveniência opcional com `ON DELETE SET NULL`.
- O backend deve validar `routine.user_id = session.user_id` dentro da mesma
  transação da cópia.

### 4.4 Favoritos, preferências e metas

- Favoritos: PK composta impede duplicata; sem FK para catálogo externo.
- Preferências: 1:1 com usuário; `weight_unit` só afeta exibição, persistência
  em kg; `timezone` IANA; locale inicial `pt-BR`.
- Metas: apenas tipos calculáveis (`strength`, `frequency`, `volume`,
  `consistency`); `user_goals.exercise_id` é opcional; progresso calculado sob
  demanda; sem medições corporais nesta versão.

## 5. Constraints, índices e integridade

### 5.1 CHECKs

O MySQL considera `CHECK` satisfeito quando a expressão resulta em NULL. Por
isso os CHECKs que envolvem campos opcionais usam `IS NULL OR ...`.

| Tabela | Constraint | Efeito |
| --- | --- | --- |
| `workouts` | `chk_workouts_sequence` | `sequence_in_day >= 1` |
| `workouts` | `chk_workouts_finished_requires_start` | `finished_at` exige `started_at` |
| `workouts` | `chk_workouts_finished_after_start` | `finished_at >= started_at` |
| `workouts` | `chk_workouts_paused_before_finish` | pausa não posterior ao fim |
| `workout_entries` | `chk_entries_position` / `chk_entries_exercise` | Posição e ID positivos |
| `workout_sets` | `chk_workout_sets_set_number` | `set_number >= 1` |
| `workout_sets` | `chk_workout_sets_planned_reps` | Ambos NULL ou ambos definidos com `1 <= min <= max` |
| `workout_sets` | `chk_workout_sets_actual_reps` | NULL ou `>= 0` |
| `workout_sets` | `chk_workout_sets_planned_weight` | NULL ou 0..1000 |
| `workout_sets` | `chk_workout_sets_actual_weight` | NULL ou 0..1000 |
| `workout_sets` | `chk_workout_sets_completed` | 0/1 |
| `workout_sets` | `chk_workout_sets_completed_at` | coerência com `completed` |
| `routines` | `chk_routines_name` / `chk_routines_is_archived` | Nome não vazio e booleano |
| `routine_entries` | posição/exercício | Posição e ID positivos |
| `routine_sets` | numeração/repetições/carga | Positivos e intervalo coerente |
| `favorites` | `chk_favorites_exercise` | `exercise_id > 0` |
| `user_preferences` | rest/week/locale/timezone | Faixas e textos não vazios |
| `user_goals` | valor/datas/achieved_at | Faixas e coerência temporal |

### 5.2 Índices e consultas atendidas

| Consulta | Índice |
| --- | --- |
| Sessões por usuário/data | `UNIQUE (user_id, workout_date, sequence_in_day)` |
| Sessões por usuário/status | `(user_id, status)` |
| Sessão ativa única | `UNIQUE (active_user_id)` |
| Exercícios por sessão/posição | `UNIQUE (workout_id, position)` |
| Histórico por exercício | `(exercise_id)` |
| Entradas por sessão/exercício | `(workout_id, exercise_id)` |
| Séries por exercício da sessão | `UNIQUE (workout_entry_id, set_number)` |
| Conclusão de séries | `(workout_entry_id, completed)` |
| Rotinas por usuário | `(user_id, is_archived, updated_at)` |
| Entradas de rotina | `UNIQUE (routine_id, position)` e `(routine_id, exercise_id)` |
| Favoritos por usuário | PK `(user_id, exercise_id)` |
| Metas por usuário/status | `(user_id, status)` |
| Metas por usuário/tipo | `(user_id, goal_type)` |
| Proveniência de rotina | `(routine_id)` em `workouts` |

Não foram criados índices redundantes apenas em `user_id` quando a chave
composta já começa por ele. Índices em `exercise_id` externo existem para
histórico e metas, sem FK local.

### 5.3 ON DELETE

| Relação | Regra |
| --- | --- |
| `workouts.user_id` → `users.id` | `CASCADE` |
| `routines.user_id` → `users.id` | `CASCADE` |
| `favorites.user_id` → `users.id` | `CASCADE` |
| `user_preferences.user_id` → `users.id` | `CASCADE` |
| `user_goals.user_id` → `users.id` | `CASCADE` |
| `workout_entries.workout_id` → `workouts.id` | `CASCADE` |
| `workout_sets.workout_entry_id` → `workout_entries.id` | `CASCADE` |
| `routine_entries.routine_id` → `routines.id` | `CASCADE` |
| `routine_sets.routine_entry_id` → `routine_entries.id` | `CASCADE` |
| `workouts.routine_id` → `routines.id` | `SET NULL` |

## 6. Métricas futuras

Fontes de verdade — nenhum dashboard é implementado nesta fase:

| Métrica | Fonte |
| --- | --- |
| Volume realizado | `SUM(actual_reps * actual_weight_kg)` das séries `completed = 1` com ambos os valores não NULL |
| Frequência | `COUNT(*)` de sessões `status = 'finished'` |
| Dias ativos | `COUNT(DISTINCT workout_date)` de sessões `status = 'finished'` |
| Duração | `SUM(duration_seconds)` das sessões finalizadas |
| Recordes | maior `actual_weight_kg`/`actual_reps` registrado em séries concluídas, por exercício |
| Consistência | dias ativos dentro do período definido na meta |

Cuidados:

- Sessões realizadas não são a mesma coisa que dias ativos. Duas sessões no
  mesmo dia contam como uma data distinta.
- Séries sem carga externa (`actual_weight_kg = 0` ou NULL) não geram volume
  fictício em kg. Zero é zero; NULL é ausência de informação.
- Sessões `canceled` não entram em frequência, dias ativos ou duração.
- Progresso de metas e conquistas é calculado a partir dos registros reais, sem
  coluna redundante.

## 7. Estratégia de migrations

O banco existente **não** é atualizado pela alteração de `db/init/01-schema.sql`.
A evolução incremental fica em `db/migrations/`, dividida em três fases:

| Fase | Pasta | Prefixo | Execução |
| --- | --- | --- | --- |
| Expansão | `db/migrations/expansion/` | `0xxx` | Pode rodar com `npm run db:migrate` |
| Transição | `db/migrations/transition/` | `1xxx` | Somente explícita, após adaptar serviços |
| Contração | `db/migrations/contraction/` | `2xxx` | Somente explícita, após validar transição |

O runner executa **uma fase por invocação**. A execução normal da expansão não
aplica transição nem contração.

### 7.1 Ordem e dependências

| Ordem | Arquivo | Depende de | Efeito |
| --- | --- | --- | --- |
| 1 | `expansion/0001_expand_session_core.sql` | schema atual | Cria `routines`, `routine_entries`, `routine_sets`, `workout_sets`; adiciona campos de sessão, `position`/`notes`, `chk_entries_exercise`, coluna VIRTUAL e índice da sessão ativa |
| 2 | `expansion/0002_expand_user_features.sql` | `users` | Cria `favorites`, `user_preferences`, `user_goals` |
| 3 | `transition/1001_transition_backfill_positions.sql` | 0001, 0002 | Preserva posições válidas, preenche apenas NULL e cria `UNIQUE (workout_id, position)` |
| 4 | `transition/1002_transition_seed_preferences.sql` | 0002 | Cria preferências padrão para usuários existentes |
| 5 | `transition/1003_transition_identity_constraints.sql` | 1001, 1002 | Substitui as unicidades de sessão/exercício, torna `position` NOT NULL e adiciona `chk_entries_position` |
| 6 | `contraction/2001_contract_remove_entry_aggregates.sql` | 1003 | Remove `reps`, `weight_kg`, `done` e seus CHECKs |

### 7.2 Expansão (compatível com o código atual)

- Adiciona colunas e tabelas sem remover nada que o código usa.
- `workouts.sequence_in_day` tem default 1; a unicidade tripla só entra na
  transição, então `addEntry` continua funcionando com `UNIQUE (user_id,
  workout_date)`.
- `workout_entries.position` é NULL na expansão, porque o código atual insere
  sem essa coluna. O backfill, a unicidade, a troca de identidades e o NOT NULL
  ficam na transição.
- `reps`, `weight_kg` e `done` permanecem com defaults e CHECKs atuais.
- `workout_entries` mantém `UNIQUE (workout_id, exercise_id)` até a transição
  1003.
- `active_user_id` é `VIRTUAL`, não `STORED`: `user_id` é coluna-base de FK
  com `ON DELETE CASCADE`, e o MySQL 8.4 restringe ações em cascata sobre bases
  de colunas geradas STORED. A expressão e o `UNIQUE` são preservados.
- Novas tabelas não são usadas pelo código atual.

Pré-requisitos: backup verificado, conexão com o schema `treino`, usuário com
permissão DDL, janela sem deploy concorrente. A expansão pode ser executada
com o app antigo no ar, mas a escrita concorrente deve ser considerada.

**Execução 4B:** concluída em 06/12/2026 com backups pré e pós-expansão
verificados; as duas migrations foram registradas em `schema_migrations`. A
validação estrutural confirmou 11 tabelas, a coluna VIRTUAL, o índice exclusivo
e a preservação das colunas/unicidades legadas. Nenhuma transição ou contração
foi executada.

### 7.3 Transição (requer código adaptado e escritores parados)

- 1001 preserva posições positivas existentes, preenche somente NULL por
  `MAX(position) + ordem de id` e adiciona a unicidade por posição. Antes de
  alterar qualquer linha, detecta posição zero, posição duplicada e estouro de
  `SMALLINT UNSIGNED`; em caso de problema, aborta sem aplicar constraints.
- 1002 cria `user_preferences` para usuários existentes de forma idempotente.
- 1003 é a transição estrutural: troca a unicidade de sessão pela tripla,
  remove a unicidade por exercício (preservando índice não exclusivo para FK),
  torna `position` NOT NULL e adiciona `chk_entries_position`. Exige a nova
  versão dos serviços/rotas e nenhum escritor antigo ativo.
- Não converte `reps` agregadas em séries realizadas.
- O código novo deve passar a preencher `sequence_in_day`, `position`, criar
  `workout_sets` e usar IDs de entrada/série.
- A limpeza de dados de teste, se autorizada, ocorre nesta janela.
- **Ordem de ativação (revisão 5A.1):** a virada de
  `FEATURES.multiSessionWorkouts` acontece **depois** de 1001–1003 e **antes**
  de 2001. A contração não é pré-requisito para ativar a API nova; 2001 remove
  `reps`/`weight_kg`/`done` apenas na 5C, após a 5B validada. Com o flag ligado,
  `server.js` deixa de montar o roteador legado e `workoutStore`/importador
  recusam escrita por data/exercise_id (409 `LEGACY_WRITE_DISABLED`).
- **Leitura sob REPEATABLE READ (revisão 5A.2.2B):** `set_number` usa
  `MAX(...) FOR UPDATE` (current read) porque `lockEntryChain` faz uma leitura simples anterior.
  `sequence_in_day` e `position` são calculados depois do lock do usuário/sessão; a primeira leitura
  dessas transações é um locking read e o read view da leitura simples é criado após a espera, já
  vendo o commit anterior. O lock pai serializa os writers; as unicidades continuam sendo a
  proteção final. A concorrência real foi validada no schema isolado.

Consultas de diagnóstico antes da transição (somente leitura):

```sql
-- Posições inválidas ou duplicadas na mesma sessão.
SELECT workout_id, position, COUNT(*) AS total
FROM workout_entries
WHERE position IS NOT NULL
GROUP BY workout_id, position
HAVING position = 0 OR COUNT(*) > 1;

-- Posições ausentes que serão preenchidas e possível estouro de SMALLINT.
SELECT
  workout_id,
  SUM(position IS NULL) AS sem_posicao,
  COALESCE(MAX(position), 0) + SUM(position IS NULL) AS maior_posicao_necessaria
FROM workout_entries
GROUP BY workout_id
HAVING maior_posicao_necessaria > 65535;

-- Sessões que colidiriam na unicidade tripla.
SELECT user_id, workout_date, sequence_in_day, COUNT(*) AS total
FROM workouts
GROUP BY user_id, workout_date, sequence_in_day
HAVING COUNT(*) > 1;
```

Pré-requisitos: expansão completa, serviços/rotas adaptados e validados,
backup novo antes da limpeza, aplicação antiga parada e autorização explícita.
A execução é separada e exige confirmação adicional:
`npm run db:migrate:transition -- --confirm-transition`.

**Execução 5A.2.2B (08/12/2026):** `1001`–`1003` aplicadas no schema `treino` com escritores
parados e backup verificado; `2001` permanece pendente. Resultado: 11 tabelas, 5 migrations,
`position NOT NULL`, unicidades de posição/sessão, coluna VIRTUAL, CHECKs/FKs e preferências
válidos; `reps`/`weight_kg`/`done` preservados. Detalhes em §0.2.

### 7.4 Contração (schema definitivo)

- 2001 remove somente `reps`, `weight_kg`, `done` e os CHECKs associados. As
  identidades de sessão/entrada já foram substituídas em 1003.
- A partir daqui o código antigo deixa de funcionar.

Pré-requisitos: transição completa, Fase 5B validada, nenhum registro com
`position` NULL, nenhum serviço antigo escrevendo, backup verificado. Execução
separada e com confirmação adicional:
`npm run db:migrate:contraction -- --confirm-contraction`.

### 7.5 Por que não remover tudo de uma vez

- `addEntry` depende de `UNIQUE (user_id, workout_date)` para o upsert.
- `updateEntry` e `removeEntry` localizam a entrada por `exercise_id`; com
  exercícios repetidos, isso deixa de ser único.
- `removeEntry` exclui a sessão quando ela fica sem exercícios; sessões vazias
  agora são válidas.
- O código atual não preenche `position`, `sequence_in_day`, `status`,
  `started_at` nem séries.
- A troca de identidades (1003) e a remoção dos agregados (2001) são separadas
  para permitir validação e recuperação em etapas distintas.
- DDL no MySQL faz commit implícito; uma contração prematura não tem rollback
  automático.

## 8. Mecanismo de controle de migrations

Arquivo: `scripts/migrations.js` (Node.js ESM + `mysql2` existente). Não há ORM
nem dependência nova. Não há execução automática ao iniciar a aplicação.

### 8.1 Comandos

```bash
npm run db:migrate:list          # arquivos + checksums; não conecta
npm run db:migrate:selftest      # ordenação/checksum; não conecta
npm run db:migrate:status        # somente leitura
npm run db:migrate:dry-run       # pendências da expansão, sem escrita
npm run db:migrate               # aplica SOMENTE expansão
npm run db:migrate:transition -- --confirm-transition    # 5A, escritores parados
npm run db:migrate:contraction -- --confirm-contraction  # 5C, após validação
npm run db:migrate:baseline -- --confirm-clean-install   # instalação limpa, sem executar SQL
```

`db:migrate:baseline` exige `--confirm-clean-install` e só aceita banco criado
pelo schema definitivo. A validação do baseline vai além dos nomes: confere
colunas, tipos, nullability, defaults, `active_user_id` VIRTUAL, índices,
CHECKs e FKs essenciais, além de rejeitar colunas, índices e CHECKs legados.
`transition` e `contraction` exigem confirmação adicional; `--dry-run` não
dispensa as verificações de ambiente.

### 8.2 Garantias implementadas

- Listagem por diretório de fase, ordenação determinística e prefixos únicos
  validados globalmente.
- Nome obrigatório `NNNN_nome_snake_case.sql`, com prefixo na faixa da fase.
- Checksum SHA-256 do conteúdo; migrations alteradas após execução são
  detectadas e bloqueiam a execução.
- Verificação de MySQL 8.4+ (rejeita MariaDB) e do schema conectado antes de
  qualquer escrita.
- `SET SESSION time_zone = '+00:00'` com leitura de confirmação da sessão.
- Verificação das tabelas obrigatórias da fase antes de executar.
- Registro em `schema_migrations` somente após o arquivo inteiro executar.
- `GET_LOCK('prumo_schema_migrations', 10)` impede execução concorrente.
- Interrupção no primeiro erro; nenhuma tentativa de continuar.
- `status` usa transação `READ ONLY`; `dry-run` não cria tabela nem executa SQL.
- `transition` exige expansão completa; `contraction` exige transição completa.
- `transition` e `contraction` exigem `--confirm-transition`/`--confirm-contraction`.
- `baseline` registra todas as migrations em transação, sem executar DDL/DML de
  negócio, após validar colunas, tipos, índices, CHECKs e FKs essenciais.

### 8.3 Falhas parciais

DDL no MySQL provoca commit implícito. Se uma migration falhar no meio:

1. o runner não registra a versão;
2. o schema pode conter parte das alterações;
3. não há rollback automático confiável;
4. a próxima execução pode falhar por objeto já existente.

O runner possui marcadores de aplicação parcial por migration (tabelas, colunas,
índices e CHECKs). Se a versão está pendente mas o objeto já existe, ou se uma
coluna legada já desapareceu, a execução é bloqueada **antes** de qualquer
escrita, com instrução de inspeção. Ele não tenta reparar, reexecutar ou apagar
objetos automaticamente.

Procedimento: interromper, inspecionar `information_schema` (tabelas, colunas,
índices, constraints), comparar com o arquivo, corrigir manualmente ou restaurar
o backup, e só então registrar/reexecutar com autorização. Nunca edite uma
migration já aplicada; crie uma nova ou use procedimento manual documentado.
O backup e a restauração estão na seção 9.

## 9. Backup, limpeza e recuperação

**Os backups da seção 9.1 foram executados na Fase 4B (pré e pós-expansão); a
limpeza das seções 9.2/9.3 não foi executada.** Não exclua o volume
`mysql-data`, não use `docker compose down -v` e não recrie containers.
Qualquer restauração exige autorização.

### 9.1 Backup antes de qualquer migration

```bash
mkdir -p backups
STAMP=$(date -u +%Y%m%dT%H%M%SZ)

docker compose exec -T db sh -c \
  'MYSQL_PWD="$MYSQL_PASSWORD" mysqldump \
     -u"$MYSQL_USER" \
     --single-transaction --no-tablespaces --routines --triggers --events \
     --default-character-set=utf8mb4 \
     "$MYSQL_DATABASE"' \
  | gzip > "backups/treino-${STAMP}.sql.gz"

gzip -t "backups/treino-${STAMP}.sql.gz"
```

- `--single-transaction` produz snapshot consistente para InnoDB sem bloquear
  escritas.
- `--no-tablespaces` evita exigir o privilégio `PROCESS` em contas de aplicação.
- O dump inclui `users`, treinos e, quando existir, `schema_migrations`.
- Guarde o arquivo fora do repositório ou em local com controle de acesso.
- Confira também o tamanho e o cabeçalho do dump antes de prosseguir.

#### 9.1.1 Backup pré-expansão executado na Fase 4B

- Arquivo: `/home/carlos/backups/prumo/treino-20261206T174756Z.sql`
  (6.206 bytes; permissão `600`; fora do repositório).
- SHA-256:
  `080166bb5a52ed45175c6822d5fd41b9e1fe834afe1f0112a8c751b0f61a4306`.
- Comando: `mysqldump` dentro do container `treino-db`, com
  `--single-transaction --routines --triggers --events`, sem expor
  credenciais no relatório.
- Verificação: código de saída 0; arquivo não vazio; 3 `CREATE TABLE` e 3
  `INSERT` para o schema legado; marcador `Dump completed on 2026-12-06
  17:47:56`.
- O dump **não foi restaurado**. A recuperação segue o §9.4 e exige
  autorização; prefira restaurar primeiro em banco isolado.

#### 9.1.2 Backup pós-expansão (checkpoint de encerramento)

- Arquivo: `/home/carlos/backups/prumo/treino-post-expansion-20261206T181151Z.sql`
  (21.486 bytes; permissão `600`; fora do repositório).
- SHA-256:
  `ef3a70d7a01f05513b432f67aa2ea6f6ba127dac1459471e06b250f8a09b674d`;
  sidecar `.sql.sha256` com permissão `600` e checksum conferido.
- Comando: `mysqldump` no container `treino-db`, com
  `--single-transaction --no-tablespaces --routines --triggers --events`
  e `--default-character-set=utf8mb4`. `--no-tablespaces` evita a exigência
  de `PROCESS`; não altera dados.
- Verificação: código de saída 0; 11 `CREATE TABLE`; 4 `INSERT`; marcador
  `Dump completed`; todas as 11 tabelas presentes. O dump **não foi
  restaurado**.
- O backup pré-expansão (`treino-20261206T174756Z.sql`) foi preservado. Use o
  dump pós-expansão como ponto de recuperação do estado anterior à transição e o
  pré-expansão como ponto de reversão anterior à 4B.

#### 9.1.3 Backup definitivo pré-transição (5A.2.2B)

- Arquivo: `/home/carlos/backups/prumo/treino-pre-transition-20261208T004211Z.sql`
  (21.486 bytes; modo `600`; fora do repositório).
- SHA-256:
  `c679623a93fa13f7f715815d12cfd3d7efa7446568eb5afabe489d858a4f2a38`;
  sidecar `.sql.sha256` modo `600`.
- Comando: `mysqldump` no container `treino-db`, com
  `--single-transaction --no-tablespaces --routines --triggers --events` e
  `--default-character-set=utf8mb4`, com o app/watcher parado.
- Verificação: código de saída 0; 11 `CREATE TABLE`; 4 `INSERT`; marcador
  `Dump completed`; somente `0001`/`0002` em `schema_migrations`. O dump **não
  foi restaurado**.
- Este é o ponto de recuperação pré-transição: contém o usuário e o fixture
  antigo (`workout_id=4`) que foi removido antes de `1001`–`1003`.

### 9.2 Conferência dos dados existentes

Antes de qualquer limpeza, registrar quantidade e natureza:

```sql
SELECT user_id, COUNT(*) AS workouts FROM workouts GROUP BY user_id;
SELECT COUNT(*) AS entries FROM workout_entries;
SELECT COUNT(*) AS sets FROM workout_sets;
SELECT COUNT(*) AS routines FROM routines;
SELECT id, user_id, workout_date, created_at FROM workouts ORDER BY id;
```

A limpeza só pode ocorrer após conferência e autorização do responsável.

### 9.3 Limpeza autorizada de dados de treino de teste

Pré-requisitos: backup verificado, quantidade/natureza conferidas, autorização
explícita, serviços parados ou em manutenção. Preserve o usuário existente.

```sql
-- Exemplo: excluir somente IDs confirmados como teste.
-- A FK ON DELETE CASCADE remove entries e sets.
DELETE FROM workouts WHERE id IN (/* IDs confirmados */);

-- Se houver rotinas de teste confirmadas:
DELETE FROM routines WHERE id IN (/* IDs confirmados */);
```

- Não use `TRUNCATE` em tabelas com relacionamentos.
- Não exclua `users`; o usuário existente é preservado.
- Não converta `reps`/`weight_kg`/`done` em séries realizadas fictícias.
- Se uma rotina for excluída, `workouts.routine_id` das sessões mantidas vira
  NULL por `ON DELETE SET NULL`.
- Registre a data, os IDs removidos e o responsável pela autorização.
- **Execução 5A.2.2B (08/12/2026):** após backup verificado e com escritores parados, foram
  removidos `workout_id=4` e as entradas `4,5,6` em uma transação, depois de confirmar que o dia
  tinha exatamente esses registros (1 usuário, 1 workout, 3 entradas, 0 séries). O usuário `id=1`
  foi preservado; `AUTO_INCREMENT` não foi reiniciado. Fixtures dos testes funcionais (`7–9`) também
  foram removidos ao final.

### 9.4 Recuperação

Restauração sobre o banco atual (operação destrutiva, somente com autorização).
Os backups são SQL puro (não gzip):
- **pré-transição (5A.2.2B):**
  `/home/carlos/backups/prumo/treino-pre-transition-20261208T004211Z.sql`, SHA-256
  `c679623a93fa13f7f715815d12cfd3d7efa7446568eb5afabe489d858a4f2a38` — ponto de recuperação
  para o estado anterior a `1001`–`1003`;
- **pós-expansão (4B):**
  `/home/carlos/backups/prumo/treino-post-expansion-20261206T181151Z.sql`, SHA-256
  `ef3a70d7a01f05513b432f67aa2ea6f6ba127dac1459471e06b250f8a09b674d` — estado anterior à
  transição;
- **pré-expansão (4B):**
  `/home/carlos/backups/prumo/treino-20261206T174756Z.sql`, SHA-256
  `080166bb5a52ed45175c6822d5fd41b9e1fe834afe1f0112a8c751b0f61a4306` — reversão anterior à 4B.

Confira o checksum e prefira restaurar primeiro em banco isolado. Exemplo (não execute sem
autorização):

```bash
docker exec -i treino-db sh -c \
  'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql -uroot --default-character-set=utf8mb4 "$MYSQL_DATABASE"' \
  < /home/carlos/backups/prumo/treino-pre-transition-20261208T004211Z.sql
```

Para um dump gzip genérico:

```bash
gunzip -c backups/treino-AAAA-MM-DDTHHMMSSZ.sql.gz \
  | docker compose exec -T db sh -c \
    'MYSQL_PWD="$MYSQL_PASSWORD" mysql \
       -u"$MYSQL_USER" --default-character-set=utf8mb4 "$MYSQL_DATABASE"'
```

O dump padrão contém `DROP TABLE IF EXISTS`; a restauração recria as tabelas do
snapshot. Alternativa mais segura para ensaio: restaurar em um banco separado
(`treino_restore_test`), validar contagens e só depois decidir sobre o banco
principal. Nunca apague o volume para "limpar" um estado parcial.

Validação pós-restauração:

```sql
SHOW TABLES;
SELECT COUNT(*) FROM users;
SELECT COUNT(*) FROM workouts;
SELECT COUNT(*) FROM workout_entries;
SELECT COUNT(*) FROM schema_migrations;
```

Se uma migration falhou parcialmente e não há backup utilizável, a correção é
manual e exige inspeção de `information_schema`; não presuma rollback.

## 10. Compatibilidade com a aplicação atual (Fase 5A)

Com `multiSessionWorkouts = true`, a aplicação usa `sessionService`, `entryService`,
`setService`, `sessionDashboard`, `executionService` e `/api`. `services/workoutStore.js` e
`routes/workouts.js` permanecem no repositório como caminho legado desmontado/guardado; com o
flag ativo, escrita por data/exercise_id retorna `409 LEGACY_WRITE_DISABLED` (ou 404, pois o
roteador não é montado).

| Etapa | Estado | Observação |
| --- | --- | --- |
| Expansão 0001/0002 | Aplicada na 4B | Compatível com o código antigo; tabelas novas não eram usadas |
| Transição 1001 | Aplicada na 5A.2.2B | Backfill de posições e `UNIQUE (workout_id, position)` |
| Transição 1002 | Aplicada na 5A.2.2B | Preferências padrão por usuário |
| Transição 1003 | Aplicada na 5A.2.2B | Unicidade tripla, remoção da unicidade por exercício e `position NOT NULL` |
| Contração 2001 | Pendente (5C) | Removerá `reps`, `weight_kg`, `done` e CHECKs; código novo não os utiliza |

Resolvido na 5A:

- leitura por lista de sessões/`sequence_in_day` e seleção por `workoutId`;
- criação explícita de sessão e cálculo transacional de `sequence_in_day`/`position`;
- atualização/remoção por `entryId`/`setId`, permitindo exercício repetido;
- sessão vazia preservada;
- novos fluxos não escrevem `reps`/`weight_kg`/`done`;
- frontend e API usam o modelo novo, sem dual-write.

Resolvido na 5B.1 (backend de execução):

- `start`/`pause`/`resume`/`finish` gravam `started_at`/`paused_at`/`paused_seconds`/
  `duration_seconds` conforme §3.2.1, sem tocar `reps`/`weight_kg`/`done`;
- `uq_workouts_active_user` é a proteção final da sessão ativa única (1062 → 409
  `SESSION_ALREADY_ACTIVE`), com checagem antecipada dentro da transação;
- 1205/1213 (lock wait/deadlock) viram 409 `CONCURRENCY_CONFLICT`, nunca 500;
- nenhum endpoint de execução foi exercitado contra o MySQL real até aqui (5B.2).

`db/init/01-schema.sql` representa o estado **final**; a contração `2001` é a única mudança
estrutural pendente no banco em uso.

## 11. Autorização futura nos serviços

A autenticação não é implementada até a Fase 4B. Quando existir, toda operação
deve ser escopada pelo usuário da sessão, nunca por um `user_id` arbitrário do
corpo da requisição.

Validações mínimas:

1. **Sessão**: `workouts.user_id = :current_user` antes de ler/alterar.
2. **Entrada**: obter a entrada por `workout_entries.id` com
   `JOIN workouts w ON w.id = e.workout_id AND w.user_id = :current_user`.
3. **Série**: obter a série por `workout_sets.id` com joins até `workouts` e
   comparar o usuário; nunca confiar apenas em `workout_entry_id` recebido.
4. **Rotina**: `routines.user_id = :current_user` antes de ler, alterar, excluir
   ou copiar.
5. **Entrada/série de rotina**: validar pelo `routine_id` pai e pelo usuário.
6. **Favoritos, preferências e metas**: usar o usuário autenticado como
   `user_id`; ignorar/validar qualquer `user_id` enviado pelo cliente.
7. **Cópia de rotina**: validar `routine.user_id = session.user_id` na mesma
   transação; em divergência, retornar 404/403 sem copiar nada.
8. **Mutações**: usar `SELECT ... FOR UPDATE` ou transação com condição de
   usuário para evitar TOCTOU entre validação e escrita.

Política sugerida: 404 para recurso inexistente ou de outro usuário, evitando
revelar existência; 409 para conflito de sessão ativa/sequência; 422 para
violação de regra de negócio.

## 12. Instalação limpa

`db/init/01-schema.sql` foi revisado para representar o schema definitivo
esperado após expansão + transição + contração. `db/init/02-seed.sql` continua
criando o usuário padrão e agora também garante a linha 1:1 de
`user_preferences`.

**Não execute esses arquivos nesta fase e não recrie o banco para validar a
instalação.** O schema final exige a versão correspondente do código da
aplicação; os serviços atuais da Fase 3 não funcionam com ele.

Procedimento futuro de instalação limpa:

1. subir um MySQL vazio (sem reutilizar o volume existente);
2. executar `db/init/01-schema.sql` e `db/init/02-seed.sql`;
3. validar tabelas, FKs, CHECKs e índices;
4. registrar o baseline:
   `npm run db:migrate:baseline -- --confirm-clean-install`;
5. só então iniciar a versão adaptada da aplicação.

O baseline não executa SQL de negócio: ele apenas registra as seis migrations
como aplicadas, com os checksums atuais. Antes de registrar, valida o contrato
estrutural definitivo (colunas, tipos, nullability, defaults, coluna VIRTUAL,
índices, CHECKs e FKs). Se qualquer arquivo for alterado depois, o checksum
diverge e o runner bloqueia novas execuções.

`db/init/02-seed.sql` contém o nome do responsável e um identificador pessoal do
banco atual. Esses dados **não devem ser distribuídos publicamente**: antes de
qualquer publicação ou distribuição do projeto, o seed deve ser substituído por
um usuário genérico, preservando o usuário existente do banco em uso.

## 13. Riscos e limitações restantes

- **Expansão validada; transição/contração pendentes**: o MySQL 8.4 aceitou
  `0001`/`0002`; backfill, troca de unicidades e contração não foram
  executados e dependem da Fase 5A/5C. O código atual continua no schema
  compatível com a expansão.
- **Backup 4B**: arquivo SQL puro, verificável e fora do repositório; qualquer
  restauração é destrutiva e exige autorização específica.
- **DDL parcial**: commits implícitos podem deixar o schema meio alterado. O
  backup e a inspeção manual são obrigatórios; o runner bloqueia marcadores de
  aplicação parcial, mas `GET_LOCK` não substitui a parada dos escritores.
- **Ordem de transição**: o backfill e a unicidade de posição precisam ocorrer
  antes do NOT NULL; a transição 1003 e a contração não podem rodar antes da
  adaptação e validação do código.
- **Código antigo**: enquanto `workoutStore.js` não for adaptado, 1003 quebra
  `addEntry` por data, `updateEntry`/`removeEntry` por exercício e `getDay`;
  2001 remove as colunas usadas pela Fase 3.
- **Múltiplas sessões**: consultas antigas que assumem uma sessão por data
  retornarão resultados ambíguos ou parciais após a transição 1003.
- **Sessão ativa**: `active_user_id` é VIRTUAL para respeitar a FK em cascata;
  o índice único protege contra corrida; desde a 5B.1 o backend traduz o 1062 em
  `409 SESSION_ALREADY_ACTIVE` e valida as transições antes de escrever.
- **Timezone**: `workout_date` é local; `started_at`/`finished_at` são UTC. O
  runner fixa e confirma a sessão MySQL em UTC, mas o cálculo do dia local
  continua sendo responsabilidade da aplicação.
- **Cronômetro**: a lógica existe desde a 5B.1 (backend, §3.2.1), mas nunca foi
  exercitada contra o MySQL real; a interface de execução e as séries em tela
  pertencem à 5B.2.
- **Volume**: séries sem carga externa não geram volume em kg; não preencha
  `actual_weight_kg` com peso corporal fictício.
- **Metas**: apenas tipos calculáveis; composição corporal e conquistas
  persistidas ficam para fases futuras.
- **Autorização**: não há autenticação nesta fase; as validações por usuário são
  pré-requisitos da Fase 5A/5B.
- **Seed**: `02-seed.sql` pressupõe que `user_preferences` exista no schema
  definitivo; não o execute contra o schema antigo. Contém dados pessoais e
  deve ser tornado genérico antes de distribuição pública.

## 14. Sequência oficial das fases

A sequência abaixo substitui a divisão anterior 4A/4B/4C/5. Ela é deliberadamente
incremental: cada etapa valida o banco antes de expor a próxima mudança.

| Etapa | Escopo | Banco/aplicação |
| --- | --- | --- |
| 4A (concluída) | Preparação e revisão dos arquivos SQL, runner e documentação | Nenhuma alteração executada |
| 4B (concluída em 06/12/2026) | Backups pré/pós verificados, aplicação exclusiva das migrations de expansão e validação estrutural | `expansion/0001` e `0002` aplicadas; código atual ainda compatível |
| 5A (concluída em 08/12/2026) | Serviços/rotas, UI, ensaio isolado e transição coordenada | `transition/1001`–`1003` aplicadas; flag ativa; escritores antigos desmontados |
| 5B.1 (concluída em 08/12/2026) | Backend de execução: start/pause/resume/finish, cronômetro autoritativo, idempotência e 409 de concorrência | Nenhuma alteração de schema; usa `started_at`/`paused_at`/`paused_seconds`/`duration_seconds`/`active_user_id` |
| 5B.2 (não iniciada) | Interface de execução, séries em tela e validação real dos endpoints | Serviços/rotas novos; sem nova mudança estrutural obrigatória |
| 5C | Contração após validação funcional | `contraction/2001`; código antigo deixa de funcionar |
| 6 | Rotinas e favoritos | Usa a estrutura já criada; sem contração adicional |
| Demais | Evolução/histórico, perfil/metas/autenticação e validação final | Conforme `references/ROADMAP.md` |

A Fase 4A **preparou** os arquivos e as regras. A Fase 4B **aplicou a expansão** com backup
verificado. A Fase 5A **aplicou a transição** e ativou o modelo novo, com backup pré-transição,
validação estrutural e testes reais. A Fase 5B.1 implementou o backend de séries/cronômetros e
a 5B.2 trará a interface e a validação real; a 5C executará a contração `2001`. Baseline
permanece sem execução.
