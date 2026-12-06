-- ---------------------------------------------------------------------------
-- Fase 4A — Transição 1003: identidades de sessão e posição obrigatória.
--
-- ATENÇÃO: esta migration é estrutural e incompatível com escritores antigos.
-- Executar somente na janela coordenada da Fase 5A, com a nova versão dos
-- serviços e rotas pronta, aplicação antiga parada e backup verificado.
--
-- Efeitos:
--   * troca UNIQUE (user_id, workout_date) pela unicidade tripla;
--   * remove a unicidade por exercício dentro da sessão, preservando um índice
--     não exclusivo para suporte à FK;
--   * torna workout_entries.position NOT NULL e adiciona chk_entries_position.
--
-- A remoção de reps/weight_kg/done e seus CHECKs pertence à contração 2001.
-- ---------------------------------------------------------------------------

-- Pré-validação antes de qualquer DDL. Se houver posição ausente/zero,
-- posição duplicada na mesma sessão ou sequência de sessão duplicada, o INSERT
-- abaixo tenta gravar uma segunda linha com a PK 1 e falha com erro 1062.
DROP TEMPORARY TABLE IF EXISTS tmp_identity_preflight;
CREATE TEMPORARY TABLE tmp_identity_preflight (
  marker TINYINT UNSIGNED NOT NULL,
  PRIMARY KEY (marker)
);
INSERT INTO tmp_identity_preflight (marker) VALUES (1);

INSERT INTO tmp_identity_preflight (marker)
SELECT 1
FROM (
  SELECT
    (
      SELECT COUNT(*)
      FROM workout_entries
      WHERE position IS NULL OR position = 0
    )
    +
    (
      SELECT COUNT(*)
      FROM (
        SELECT workout_id, position
        FROM workout_entries
        GROUP BY workout_id, position
        HAVING COUNT(*) > 1
      ) AS duplicate_positions
    )
    +
    (
      SELECT COUNT(*)
      FROM (
        SELECT user_id, workout_date, sequence_in_day
        FROM workouts
        GROUP BY user_id, workout_date, sequence_in_day
        HAVING COUNT(*) > 1
      ) AS duplicate_sessions
    ) AS issue_count
) AS preflight
WHERE preflight.issue_count > 0;

DROP TEMPORARY TABLE tmp_identity_preflight;

-- Índice de suporte à FK criado antes de remover a unicidade antiga. A FK de
-- workout_entries.workout_id continua coberta durante a substituição.
ALTER TABLE workout_entries
  ADD KEY idx_entries_workout_exercise (workout_id, exercise_id);

-- A restrição nova permite várias sessões no mesmo dia, desde que
-- sequence_in_day seja distinto. O índice de suporte à FK de user_id
-- (idx_workouts_user_status) já foi criado na expansão 0001.
ALTER TABLE workouts
  DROP INDEX uq_workouts_user_date,
  ADD UNIQUE KEY uq_workouts_user_date_sequence
    (user_id, workout_date, sequence_in_day);

-- O backfill 1001 preencheu as linhas existentes. Qualquer NULL/zero criado por
-- escritor antigo após o backfill já foi recusado na pré-validação.
ALTER TABLE workout_entries
  MODIFY COLUMN position SMALLINT UNSIGNED NOT NULL,
  ADD CONSTRAINT chk_entries_position CHECK (position >= 1);

-- O mesmo exercise_id pode aparecer mais de uma vez na sessão; a ocorrência é
-- identificada por id e ordenada por position. O índice não exclusivo acima
-- continua atendendo consultas por (workout_id, exercise_id).
ALTER TABLE workout_entries
  DROP INDEX uq_entries_workout_exercise;
