-- ---------------------------------------------------------------------------
-- Fase 4A — Transição 1002: preferências padrão para usuários existentes.
--
-- Não altera o comportamento visual atual: o tema continua em localStorage
-- até a fase de integração das preferências. Apenas garante a relação 1:1
-- para que o backend futuro possa ler/atualizar sem criar linhas implícitas.
-- ---------------------------------------------------------------------------

INSERT INTO user_preferences (user_id)
SELECT u.id
FROM users AS u
LEFT JOIN user_preferences AS p ON p.user_id = u.id
WHERE p.user_id IS NULL;
