-- ---------------------------------------------------------------------------
-- Seed: usuário padrão do modo single-user.
--
-- Enquanto não existe login, o app usa este usuário (id 1) como dono dos
-- treinos. Quando a autenticação chegar, usuários reais passam a ser criados
-- na mesma tabela e o "default" pode ser desativado ou migrado.
--
-- PRIVACIDADE: este arquivo contém nome e identificador pessoais do banco
-- existente. Ele não deve ser distribuído publicamente como está; antes de uma
-- distribuição, substitua por um usuário genérico. Não altere nem remova o
-- usuário já existente em um banco em uso: o ON DUPLICATE KEY abaixo preserva
-- os dados.
-- ---------------------------------------------------------------------------

USE treino;

INSERT INTO users (id, username, display_name)
VALUES (1, 'kaduhod', 'Carlos Alberto Ribas Júnior')
ON DUPLICATE KEY UPDATE id = id;

-- Garante a relação 1:1 de preferências no schema definitivo. O tema visual
-- continua em localStorage até a fase de integração das preferências.
INSERT INTO user_preferences (user_id)
VALUES (1)
ON DUPLICATE KEY UPDATE user_id = user_id;
