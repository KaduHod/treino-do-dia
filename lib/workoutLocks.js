/**
 * Aquisição de locks na ordem canônica da Fase 5A.1:
 *
 *   users → workouts → workout_entries → workout_sets
 *
 * Todas as transações de escrita passam por aqui para que duas operações
 * concorrentes nunca travem as mesmas linhas em ordens opostas (evita deadlock)
 * e para que o "pai" esteja sempre bloqueado antes do "filho". A unicidade do
 * banco continua sendo a proteção final.
 *
 * O primeiro SELECT de cada cadeia é somente leitura: descobre o caminho até a
 * raiz sem travar linhas; em seguida os locks são tomados da raiz para a folha.
 */
import { SESSION_COLUMNS } from './workoutSql.js';

/** Trava a linha do usuário. Serializa a criação de sessões por usuário. */
export async function lockUserRow(connection, userId) {
  const [rows] = await connection.execute('SELECT id FROM users WHERE id = ? FOR UPDATE', [userId]);
  return rows[0] ?? null;
}

/** Trava a sessão (workouts) já restrita ao usuário. Retorna a linha completa. */
export async function lockSessionRow(connection, workoutId, userId) {
  const [rows] = await connection.execute(
    `SELECT ${SESSION_COLUMNS} FROM workouts w WHERE w.id = ? AND w.user_id = ? FOR UPDATE`,
    [workoutId, userId],
  );
  return rows[0] ?? null;
}

/** Sessão do usuário sem lock (verificação de existência). */
export async function findOwnedSession(connection, workoutId, userId) {
  const [rows] = await connection.execute(
    'SELECT id, status FROM workouts WHERE id = ? AND user_id = ? LIMIT 1',
    [workoutId, userId],
  );
  return rows[0] ?? null;
}

/** Localiza a entrada e sua sessão por leitura simples (sem travar). */
export async function findEntryLocation(connection, entryId, userId) {
  const [rows] = await connection.execute(
    `SELECT e.id, e.workout_id
       FROM workout_entries e
       JOIN workouts w ON w.id = e.workout_id AND w.user_id = ?
      WHERE e.id = ?
      LIMIT 1`,
    [userId, entryId],
  );
  return rows[0] ?? null;
}

/** Trava a entrada já sabendo a sessão (o pai deve estar travado antes). */
export async function lockEntryRow(connection, entryId, workoutId) {
  const [rows] = await connection.execute(
    'SELECT id, workout_id FROM workout_entries WHERE id = ? AND workout_id = ? FOR UPDATE',
    [entryId, workoutId],
  );
  return rows[0] ?? null;
}

/**
 * Cadeia completa de uma entrada: workouts → workout_entries.
 * Retorna `{ id, workout_id, session }` ou null se não pertencer ao usuário.
 */
export async function lockEntryChain(connection, entryId, userId) {
  const location = await findEntryLocation(connection, entryId, userId);
  if (!location) return null;

  const session = await lockSessionRow(connection, location.workout_id, userId);
  if (!session) return null;

  const entry = await lockEntryRow(connection, entryId, location.workout_id);
  if (!entry) return null;

  return { id: entry.id, workout_id: entry.workout_id, session };
}

/** Localiza a série, sua entrada e a sessão por leitura simples. */
export async function findSetLocation(connection, setId, userId) {
  const [rows] = await connection.execute(
    `SELECT s.id, s.workout_entry_id, e.workout_id
       FROM workout_sets s
       JOIN workout_entries e ON e.id = s.workout_entry_id
       JOIN workouts w ON w.id = e.workout_id AND w.user_id = ?
      WHERE s.id = ?
      LIMIT 1`,
    [userId, setId],
  );
  return rows[0] ?? null;
}

/** Trava a série já sabendo a entrada (pai travado antes). */
export async function lockSetRow(connection, setId, workoutEntryId) {
  const [rows] = await connection.execute(
    'SELECT id, workout_entry_id FROM workout_sets WHERE id = ? AND workout_entry_id = ? FOR UPDATE',
    [setId, workoutEntryId],
  );
  return rows[0] ?? null;
}

/**
 * Cadeia completa de uma série: workouts → workout_entries → workout_sets.
 * Retorna `{ id, workout_entry_id, workout_id, session }` ou null.
 */
export async function lockSetChain(connection, setId, userId) {
  const location = await findSetLocation(connection, setId, userId);
  if (!location) return null;

  const session = await lockSessionRow(connection, location.workout_id, userId);
  if (!session) return null;

  const entry = await lockEntryRow(connection, location.workout_entry_id, location.workout_id);
  if (!entry) return null;

  const set = await lockSetRow(connection, setId, location.workout_entry_id);
  if (!set) return null;

  return {
    id: set.id,
    workout_entry_id: set.workout_entry_id,
    workout_id: location.workout_id,
    session,
  };
}
