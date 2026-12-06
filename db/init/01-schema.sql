-- ---------------------------------------------------------------------------
-- Prumo — schema definitivo de instalação limpa (MySQL 8.4)
--
-- ATENÇÃO: este arquivo representa o estado FINAL após expansão, transição e
-- contração da Fase 4. Ele NÃO é compatível com os serviços/rotas atuais da
-- Fase 3, que ainda usam reps/weight_kg/done e as unicidades antigas.
--
-- Use este arquivo apenas com a versão da aplicação adaptada para sessões,
-- entradas e séries identificadas por ID. O banco existente NÃO é atualizado
-- por este arquivo; use db/migrations/ com backup e autorização explícita.
--
-- O usuário "default" (id 1, ver 02-seed.sql) mantém o comportamento de uso
-- pessoal enquanto não há autenticação.
-- ---------------------------------------------------------------------------

CREATE DATABASE IF NOT EXISTS treino
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_0900_ai_ci;

USE treino;

-- ---------------------------------------------------------------------------
-- Usuários (base para a futura autenticação)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  username      VARCHAR(50)     NOT NULL COMMENT 'Identificador de login (único)',
  email         VARCHAR(254)    NULL     COMMENT 'E-mail opcional; único quando informado',
  password_hash VARCHAR(255)    NULL     COMMENT 'Hash da senha (NULL enquanto não há login)',
  display_name  VARCHAR(100)    NOT NULL DEFAULT '' COMMENT 'Nome exibido na interface',
  is_active     TINYINT(1)      NOT NULL DEFAULT 1,
  created_at    DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at    DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_username (username),
  UNIQUE KEY uq_users_email (email),
  CONSTRAINT chk_users_is_active CHECK (is_active IN (0, 1))
) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_0900_ai_ci
  COMMENT='Usuários do app';

-- ---------------------------------------------------------------------------
-- Rotinas reutilizáveis
-- ---------------------------------------------------------------------------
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

-- ---------------------------------------------------------------------------
-- Sessões de treino: múltiplas por usuário/dia, cada uma com seu identificador
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS workouts (
  id                 BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id            BIGINT UNSIGNED NOT NULL,
  routine_id         BIGINT UNSIGNED NULL COMMENT 'Proveniência opcional; SET NULL ao excluir a rotina',
  workout_date       DATE            NOT NULL COMMENT 'Dia local escolhido pelo usuário',
  sequence_in_day    SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  name               VARCHAR(120)    NOT NULL DEFAULT '',
  status             ENUM('planned', 'in_progress', 'paused', 'finished', 'canceled')
    NOT NULL DEFAULT 'planned',
  scheduled_start_at DATETIME(3)     NULL,
  started_at         DATETIME(3)     NULL,
  finished_at        DATETIME(3)     NULL,
  paused_at          DATETIME(3)     NULL,
  paused_seconds     INT UNSIGNED    NOT NULL DEFAULT 0,
  duration_seconds   INT UNSIGNED    NULL,
  notes              VARCHAR(500)    NULL,
  active_user_id     BIGINT UNSIGNED
    GENERATED ALWAYS AS (
      CASE WHEN status = 'in_progress' THEN user_id ELSE NULL END
    ) VIRTUAL
    COMMENT 'NULL exceto para a sessão in_progress do usuário; VIRTUAL por causa da FK ON DELETE CASCADE em user_id',
  created_at         DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at         DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_workouts_user_date_sequence (user_id, workout_date, sequence_in_day),
  UNIQUE KEY uq_workouts_active_user (active_user_id),
  KEY idx_workouts_user_status (user_id, status),
  KEY idx_workouts_routine (routine_id),
  CONSTRAINT fk_workouts_user
    FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_workouts_routine
    FOREIGN KEY (routine_id) REFERENCES routines (id) ON DELETE SET NULL,
  CONSTRAINT chk_workouts_sequence CHECK (sequence_in_day >= 1),
  CONSTRAINT chk_workouts_finished_requires_start CHECK (
    finished_at IS NULL OR started_at IS NOT NULL
  ),
  CONSTRAINT chk_workouts_finished_after_start CHECK (
    finished_at IS NULL OR finished_at >= started_at
  ),
  CONSTRAINT chk_workouts_paused_before_finish CHECK (
    paused_at IS NULL OR finished_at IS NULL OR paused_at <= finished_at
  )
) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_0900_ai_ci
  COMMENT='Sessões de treino do usuário';

-- ---------------------------------------------------------------------------
-- Exercícios de uma sessão. O mesmo exercise_id pode aparecer mais de uma vez;
-- a ocorrência é identificada por id e ordenada por position.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS workout_entries (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  workout_id    BIGINT UNSIGNED NOT NULL,
  exercise_id   INT UNSIGNED    NOT NULL COMMENT 'ID do exercício na API externa',
  exercise_name VARCHAR(150)    NOT NULL DEFAULT '' COMMENT 'Snapshot histórico do nome',
  position      SMALLINT UNSIGNED NOT NULL,
  notes         VARCHAR(500)    NULL,
  created_at    DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at    DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_entries_workout_position (workout_id, position),
  KEY idx_entries_workout_exercise (workout_id, exercise_id),
  KEY idx_entries_exercise (exercise_id),
  CONSTRAINT fk_entries_workout
    FOREIGN KEY (workout_id) REFERENCES workouts (id) ON DELETE CASCADE,
  CONSTRAINT chk_entries_position CHECK (position >= 1),
  CONSTRAINT chk_entries_exercise CHECK (exercise_id > 0)
) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_0900_ai_ci
  COMMENT='Exercícios de uma sessão, com ocorrências independentes';

-- ---------------------------------------------------------------------------
-- Séries individuais de cada ocorrência de exercício
-- ---------------------------------------------------------------------------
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

-- ---------------------------------------------------------------------------
-- Estrutura das rotinas
-- ---------------------------------------------------------------------------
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

CREATE TABLE IF NOT EXISTS favorites (
  user_id     BIGINT UNSIGNED NOT NULL,
  exercise_id INT UNSIGNED    NOT NULL COMMENT 'ID do exercício na API externa',
  created_at  DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (user_id, exercise_id),
  KEY idx_favorites_exercise (exercise_id),
  CONSTRAINT fk_favorites_user
    FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT chk_favorites_exercise CHECK (exercise_id > 0)
) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_0900_ai_ci
  COMMENT='Exercícios favoritos por usuário';

CREATE TABLE IF NOT EXISTS user_preferences (
  user_id              BIGINT UNSIGNED NOT NULL,
  theme                ENUM('light', 'dark', 'system') NOT NULL DEFAULT 'system',
  weight_unit          ENUM('kg', 'lb') NOT NULL DEFAULT 'kg'
    COMMENT 'Unidade de exibição; cargas persistidas em kg',
  default_rest_seconds INT UNSIGNED NOT NULL DEFAULT 60,
  week_starts_on       TINYINT UNSIGNED NOT NULL DEFAULT 1
    COMMENT '1=segunda ... 7=domingo',
  locale               VARCHAR(10) NOT NULL DEFAULT 'pt-BR',
  timezone             VARCHAR(64) NOT NULL DEFAULT 'UTC'
    COMMENT 'Identificador IANA, ex.: America/Sao_Paulo',
  created_at           DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at           DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (user_id),
  CONSTRAINT fk_user_preferences_user
    FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT chk_user_preferences_rest CHECK (default_rest_seconds <= 3600),
  CONSTRAINT chk_user_preferences_week CHECK (week_starts_on BETWEEN 1 AND 7),
  CONSTRAINT chk_user_preferences_locale CHECK (CHAR_LENGTH(TRIM(locale)) > 0),
  CONSTRAINT chk_user_preferences_timezone CHECK (CHAR_LENGTH(TRIM(timezone)) > 0)
) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_0900_ai_ci
  COMMENT='Preferências 1:1 do usuário';

CREATE TABLE IF NOT EXISTS user_goals (
  id           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id      BIGINT UNSIGNED NOT NULL,
  goal_type    ENUM('strength', 'frequency', 'volume', 'consistency') NOT NULL,
  direction    ENUM('increase', 'decrease', 'maintain') NOT NULL DEFAULT 'increase',
  exercise_id  INT UNSIGNED    NULL COMMENT 'Opcional; metas de força podem ser por exercício',
  target_value DECIMAL(10,2)   NOT NULL,
  target_unit  VARCHAR(16)     NOT NULL,
  start_date   DATE            NULL,
  target_date  DATE            NULL,
  status       ENUM('active', 'achieved', 'canceled') NOT NULL DEFAULT 'active',
  achieved_at  DATETIME(3)     NULL,
  notes        VARCHAR(500)    NULL,
  created_at   DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at   DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY idx_user_goals_user_status (user_id, status),
  KEY idx_user_goals_user_type (user_id, goal_type),
  KEY idx_user_goals_exercise (exercise_id),
  CONSTRAINT fk_user_goals_user
    FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT chk_user_goals_exercise CHECK (exercise_id IS NULL OR exercise_id > 0),
  CONSTRAINT chk_user_goals_target_value CHECK (target_value >= 0),
  CONSTRAINT chk_user_goals_target_unit CHECK (CHAR_LENGTH(TRIM(target_unit)) > 0),
  CONSTRAINT chk_user_goals_dates CHECK (
    target_date IS NULL OR start_date IS NULL OR target_date >= start_date
  ),
  CONSTRAINT chk_user_goals_achieved_at CHECK (
    achieved_at IS NULL OR status IN ('achieved', 'canceled')
  )
) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_0900_ai_ci
  COMMENT='Metas calculáveis; progresso não é persistido';

-- ---------------------------------------------------------------------------
-- Controle técnico de migrations. Em instalação limpa, o schema já representa
-- o estado final; registre o baseline sem executar as migrations.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS schema_migrations (
  version    VARCHAR(64)  NOT NULL,
  name       VARCHAR(255) NOT NULL,
  phase      ENUM('expansion', 'transition', 'contraction') NOT NULL,
  checksum   CHAR(64)     NOT NULL,
  applied_at DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (version),
  KEY idx_schema_migrations_phase_applied (phase, applied_at)
) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_0900_ai_ci
  COMMENT='Controle de migrations aplicadas';
