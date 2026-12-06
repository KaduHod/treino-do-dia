-- ---------------------------------------------------------------------------
-- Fase 4A — Expansão 0002: favoritos, preferências e metas.
--
-- Aditiva e independente da expansão de sessões. As três tabelas pertencem
-- diretamente ao usuário. O catálogo continua na API Go: exercise_id é uma
-- referência externa e não recebe FK local.
-- ---------------------------------------------------------------------------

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
