-- ---------------------------------------------------------------------------
-- Fase 4A — Expansão 0001: sessões, exercícios, séries e rotinas.
--
-- Esta migration é ADITIVA. Ela não remove as colunas agregadas
-- (`reps`, `weight_kg`, `done`) nem as unicidades antigas, pois o código atual
-- ainda depende delas.
--
-- Executar somente depois de backup e com autorização explícita.
-- DDL no MySQL faz commit implícito; uma falha parcial exige inspeção manual
-- (ver references/DATABASE.md).
-- ---------------------------------------------------------------------------

-- Rotinas precisam existir antes da FK opcional em workouts.
CREATE TABLE IF NOT EXISTS routines (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id     BIGINT UNSIGNED NOT NULL,
  name        VARCHAR(120)    NOT NULL,
  description VARCHAR(500)    NULL,
  is_archived TINYINT(1)      NOT NULL DEFAULT 0,
  created_at  DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at  DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY idx_routines_user_archived_updated (user_id, is_archived, updated_at),
  CONSTRAINT fk_routines_user
    FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT chk_routines_name CHECK (CHAR_LENGTH(TRIM(name)) > 0),
  CONSTRAINT chk_routines_is_archived CHECK (is_archived IN (0, 1))
) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_0900_ai_ci
  COMMENT='Rotinas reutilizáveis do usuário';

CREATE TABLE IF NOT EXISTS routine_entries (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  routine_id    BIGINT UNSIGNED NOT NULL,
  exercise_id   INT UNSIGNED    NOT NULL COMMENT 'ID do exercício na API externa',
  exercise_name VARCHAR(150)    NOT NULL DEFAULT '' COMMENT 'Snapshot do nome na criação',
  position      SMALLINT UNSIGNED NOT NULL,
  notes         VARCHAR(500)    NULL,
  created_at    DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at    DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_routine_entries_routine_position (routine_id, position),
  KEY idx_routine_entries_routine_exercise (routine_id, exercise_id),
  KEY idx_routine_entries_exercise (exercise_id),
  CONSTRAINT fk_routine_entries_routine
    FOREIGN KEY (routine_id) REFERENCES routines (id) ON DELETE CASCADE,
  CONSTRAINT chk_routine_entries_position CHECK (position >= 1),
  CONSTRAINT chk_routine_entries_exercise CHECK (exercise_id > 0)
) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_0900_ai_ci
  COMMENT='Exercícios planejados de uma rotina';

CREATE TABLE IF NOT EXISTS routine_sets (
  id                 BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  routine_entry_id   BIGINT UNSIGNED NOT NULL,
  set_number         SMALLINT UNSIGNED NOT NULL,
  planned_reps_min   SMALLINT UNSIGNED NOT NULL,
  planned_reps_max   SMALLINT UNSIGNED NOT NULL,
  planned_weight_kg  DECIMAL(6,2)    NULL,
  notes              VARCHAR(255)    NULL,
  created_at         DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at         DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_routine_sets_entry_number (routine_entry_id, set_number),
  CONSTRAINT fk_routine_sets_entry
    FOREIGN KEY (routine_entry_id) REFERENCES routine_entries (id) ON DELETE CASCADE,
  CONSTRAINT chk_routine_sets_set_number CHECK (set_number >= 1),
  CONSTRAINT chk_routine_sets_planned_reps CHECK (
    planned_reps_min >= 1 AND planned_reps_max >= planned_reps_min
  ),
  CONSTRAINT chk_routine_sets_planned_weight CHECK (
    planned_weight_kg IS NULL
    OR (planned_weight_kg >= 0 AND planned_weight_kg <= 1000)
  )
) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_0900_ai_ci
  COMMENT='Séries planejadas de uma rotina';

-- Novos campos de sessão. Os valores default mantêm o código antigo funcional.
ALTER TABLE workouts
  ADD COLUMN routine_id BIGINT UNSIGNED NULL AFTER user_id,
  ADD COLUMN sequence_in_day SMALLINT UNSIGNED NOT NULL DEFAULT 1 AFTER workout_date,
  ADD COLUMN name VARCHAR(120) NOT NULL DEFAULT '' AFTER sequence_in_day,
  ADD COLUMN status ENUM('planned', 'in_progress', 'paused', 'finished', 'canceled')
    NOT NULL DEFAULT 'planned' AFTER name,
  ADD COLUMN scheduled_start_at DATETIME(3) NULL AFTER status,
  ADD COLUMN started_at DATETIME(3) NULL AFTER scheduled_start_at,
  ADD COLUMN finished_at DATETIME(3) NULL AFTER started_at,
  ADD COLUMN paused_at DATETIME(3) NULL AFTER finished_at,
  ADD COLUMN paused_seconds INT UNSIGNED NOT NULL DEFAULT 0 AFTER paused_at,
  ADD COLUMN duration_seconds INT UNSIGNED NULL AFTER paused_seconds,
  ADD COLUMN notes VARCHAR(500) NULL AFTER duration_seconds;

-- Garantia de no máximo uma sessão in_progress por usuário.
-- Em MySQL 8.4, o índice UNIQUE permite múltiplos NULL: sessões planejadas,
-- pausadas, finalizadas ou canceladas não disputam a restrição.
--
-- A coluna é VIRTUAL, não STORED: user_id é coluna-base de uma FK com
-- ON DELETE CASCADE e o MySQL 8.4 restringe ações referenciais em cascata
-- sobre colunas geradas STORED. A expressão e a unicidade são preservadas.
ALTER TABLE workouts
  ADD COLUMN active_user_id BIGINT UNSIGNED
    GENERATED ALWAYS AS (
      CASE WHEN status = 'in_progress' THEN user_id ELSE NULL END
    ) VIRTUAL
    COMMENT 'NULL exceto para a sessão in_progress do usuário'
    AFTER notes,
  ADD UNIQUE KEY uq_workouts_active_user (active_user_id);

ALTER TABLE workouts
  ADD KEY idx_workouts_user_status (user_id, status),
  ADD KEY idx_workouts_routine (routine_id),
  ADD CONSTRAINT fk_workouts_routine
    FOREIGN KEY (routine_id) REFERENCES routines (id) ON DELETE SET NULL,
  ADD CONSTRAINT chk_workouts_sequence CHECK (sequence_in_day >= 1),
  ADD CONSTRAINT chk_workouts_finished_requires_start CHECK (
    finished_at IS NULL OR started_at IS NOT NULL
  ),
  ADD CONSTRAINT chk_workouts_finished_after_start CHECK (
    finished_at IS NULL OR finished_at >= started_at
  ),
  ADD CONSTRAINT chk_workouts_paused_before_finish CHECK (
    paused_at IS NULL OR finished_at IS NULL OR paused_at <= finished_at
  );

-- Posição e notas são aditivas e inicialmente NULL. O backfill, a unicidade,
-- a identidade de sessão e o NOT NULL pertencem à fase de transição.
-- A contração remove somente os agregados legados.
ALTER TABLE workout_entries
  ADD COLUMN position SMALLINT UNSIGNED NULL AFTER exercise_name,
  ADD COLUMN notes VARCHAR(500) NULL AFTER position,
  ADD CONSTRAINT chk_entries_exercise CHECK (exercise_id > 0);

CREATE TABLE IF NOT EXISTS workout_sets (
  id                 BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  workout_entry_id   BIGINT UNSIGNED NOT NULL,
  set_number         SMALLINT UNSIGNED NOT NULL,
  planned_reps_min   SMALLINT UNSIGNED NULL,
  planned_reps_max   SMALLINT UNSIGNED NULL,
  planned_weight_kg  DECIMAL(6,2)    NULL,
  actual_reps        SMALLINT UNSIGNED NULL,
  actual_weight_kg   DECIMAL(6,2)    NULL,
  completed          TINYINT(1)      NOT NULL DEFAULT 0,
  completed_at       DATETIME(3)     NULL,
  notes              VARCHAR(255)    NULL,
  created_at         DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at         DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_workout_sets_entry_number (workout_entry_id, set_number),
  KEY idx_workout_sets_entry_completed (workout_entry_id, completed),
  CONSTRAINT fk_workout_sets_entry
    FOREIGN KEY (workout_entry_id) REFERENCES workout_entries (id) ON DELETE CASCADE,
  CONSTRAINT chk_workout_sets_set_number CHECK (set_number >= 1),
  CONSTRAINT chk_workout_sets_planned_reps CHECK (
    (planned_reps_min IS NULL AND planned_reps_max IS NULL)
    OR (
      planned_reps_min IS NOT NULL
      AND planned_reps_max IS NOT NULL
      AND planned_reps_min >= 1
      AND planned_reps_max >= planned_reps_min
    )
  ),
  CONSTRAINT chk_workout_sets_actual_reps CHECK (
    actual_reps IS NULL OR actual_reps >= 0
  ),
  CONSTRAINT chk_workout_sets_planned_weight CHECK (
    planned_weight_kg IS NULL
    OR (planned_weight_kg >= 0 AND planned_weight_kg <= 1000)
  ),
  CONSTRAINT chk_workout_sets_actual_weight CHECK (
    actual_weight_kg IS NULL
    OR (actual_weight_kg >= 0 AND actual_weight_kg <= 1000)
  ),
  CONSTRAINT chk_workout_sets_completed CHECK (completed IN (0, 1)),
  CONSTRAINT chk_workout_sets_completed_at CHECK (
    (completed = 0 AND completed_at IS NULL)
    OR (completed = 1 AND completed_at IS NOT NULL)
  )
) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_0900_ai_ci
  COMMENT='Séries individuais realizadas em um exercício da sessão';
