-- ---------------------------------------------------------------------------
-- Fase 4A — Contração 2001: remoção dos agregados legados.
--
-- Pré-requisitos obrigatórios:
--   * Transição 1003 aplicada e validada.
--   * Serviços/rotas já leem e escrevem workout_sets.
--   * Dados de teste legados conferidos, com backup e limpeza autorizada.
--   * Nenhuma conversão fictícia de `3x12` em séries realizadas.
--
-- Esta migration remove somente as colunas agregadas e seus CHECKs. As
-- identidades de sessão/entrada e as unicidades já foram substituídas em 1003.
-- A partir daqui, o schema só é compatível com a versão nova da aplicação; o
-- código antigo deixa de funcionar.
-- ---------------------------------------------------------------------------

ALTER TABLE workout_entries
  DROP CHECK chk_entries_weight,
  DROP CHECK chk_entries_done,
  DROP COLUMN reps,
  DROP COLUMN weight_kg,
  DROP COLUMN done;
