-- ---------------------------------------------------------------------------
-- Fase 4A — Transição 1001: backfill determinístico de posições.
--
-- Pré-requisitos:
--   * Expansão 0001 e 0002 aplicadas.
--   * Escritores antigos interrompidos durante a janela de transição.
--
-- Esta migration NÃO converte `reps`/`weight_kg`/`done` em séries realizadas.
-- Também NÃO altera identidades nem torna `position` NOT NULL: isso pertence à
-- transição 1003, coordenada com a nova versão dos serviços e rotas.
--
-- Regra do backfill:
--   * posições positivas existentes são preservadas;
--   * apenas NULL são preenchidos, por ordem de id;
--   * o novo valor é MAX(position) da sessão + ordem do NULL, sem colisões;
--   * posições inválidas (zero) e duplicadas são detectadas antes do backfill.
-- ---------------------------------------------------------------------------

-- Pré-validação. Se houver posição zero, posição positiva duplicada na mesma
-- sessão ou estouro de SMALLINT UNSIGNED após o preenchimento, o INSERT abaixo
-- tenta gravar uma segunda linha com a PK 1 e falha com erro 1062. Nenhuma
-- posição é alterada antes dessa verificação.
DROP TEMPORARY TABLE IF EXISTS tmp_workout_position_preflight;
CREATE TEMPORARY TABLE tmp_workout_position_preflight (
  marker TINYINT UNSIGNED NOT NULL,
  PRIMARY KEY (marker)
);
INSERT INTO tmp_workout_position_preflight (marker) VALUES (1);

INSERT INTO tmp_workout_position_preflight (marker)
SELECT 1
FROM (
  SELECT
    (
      SELECT COUNT(*)
      FROM (
        SELECT workout_id, position
        FROM workout_entries
        WHERE position IS NOT NULL
        GROUP BY workout_id, position
        HAVING COUNT(*) > 1
      ) AS duplicate_positions
    )
    +
    (
      SELECT COUNT(*)
      FROM workout_entries
      WHERE position = 0
    )
    +
    (
      SELECT COUNT(*)
      FROM (
        SELECT workout_id
        FROM workout_entries
        GROUP BY workout_id
        HAVING COALESCE(MAX(position), 0)
             + SUM(CASE WHEN position IS NULL THEN 1 ELSE 0 END) > 65535
      ) AS position_overflow
    ) AS issue_count
) AS preflight
WHERE preflight.issue_count > 0;

-- Limite atual de cada sessão, calculado antes da atualização.
CREATE TEMPORARY TABLE tmp_workout_position_limits AS
SELECT
  workout_id,
  COALESCE(MAX(position), 0) AS max_position
FROM workout_entries
GROUP BY workout_id;

-- Apenas as linhas sem posição entram no backfill. A ordenação por id mantém
-- a ordem de criação atual e é determinística.
CREATE TEMPORARY TABLE tmp_workout_entry_positions AS
SELECT
  id,
  workout_id,
  ROW_NUMBER() OVER (PARTITION BY workout_id ORDER BY id) AS position_offset
FROM workout_entries
WHERE position IS NULL;

UPDATE workout_entries AS e
JOIN tmp_workout_entry_positions AS pending ON pending.id = e.id
JOIN tmp_workout_position_limits AS limits ON limits.workout_id = e.workout_id
SET e.position = limits.max_position + pending.position_offset
WHERE e.position IS NULL;

DROP TEMPORARY TABLE tmp_workout_entry_positions;
DROP TEMPORARY TABLE tmp_workout_position_limits;
DROP TEMPORARY TABLE tmp_workout_position_preflight;

-- A unicidade permite NULL (escritores antigos podem inserir sem posição), mas
-- garante que qualquer posição definida seja única dentro da sessão. O NOT NULL
-- e a substituição das identidades ocorrem em 1003, sem escritores antigos.
ALTER TABLE workout_entries
  ADD UNIQUE KEY uq_entries_workout_position (workout_id, position);
