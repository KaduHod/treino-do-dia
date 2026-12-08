/**
 * Serviço de ENTRADAS de exercício dentro de uma sessão (Fase 5A.1).
 *
 * Entradas guardam um snapshot histórico (`exercise_name`) para que stats
 * antigas não mudem quando a Library for renomeada. A ordem é dada por
 * `position` dentro da sessão. Nada aqui escreve em colunas agregadas legadas
 * (reps/weight_kg/done) — a conclusão é derivada das séries.
 *
 * Catálogo (revisão 5A.1): `exerciseId` é validado na API Go e o nome gravado
 * vem SEMPRE da resposta do catálogo. O nome enviado pelo navegador é ignorado.
 * A consulta externa acontece ANTES da transação para não manter conexão MySQL
 * aberta esperando a API.
 *
 * Concorrência: a sessão é travada antes de calcular `position`; 1062 → 409 e
 * 1205/1213 → 409 CONCURRENCY_CONFLICT (ver `lib/mysqlErrors.js`).
 */
import { config } from '../config.js';
import { getCachedExercise, getExercise } from './exerciseApi.js';
import { getPool, withTransaction as defaultWithTransaction } from './db.js';
import {
  badRequest,
  catalogUnavailable,
  firstSessionAlreadyExists,
  notFound,
} from '../lib/errors.js';
import { translateWriteError } from '../lib/mysqlErrors.js';
import {
  SMALLINT_UNSIGNED_MAX,
  deriveCompletion,
  ensureGeneratedNumber,
  exerciseSnapshotName,
  normalizeCreateSessionStatus,
  normalizeEntryNotes,
  normalizeExerciseName,
  normalizeSessionName,
  normalizeSessionNotes,
  normalizeWorkoutDate,
  parsePositiveInt,
} from '../lib/workoutRules.js';
import { mapEntryRow, mapSessionRow, mapSetRow } from '../lib/workoutMappers.js';
import { ENTRY_COLUMNS, SESSION_COLUMNS, SET_COLUMNS } from '../lib/workoutSql.js';
import { findOwnedSession, lockEntryChain, lockSessionRow, lockUserRow } from '../lib/workoutLocks.js';

const MAX_INT_UNSIGNED = 4294967295;

function defaultCatalog() {
  return { getCachedExercise, getExercise };
}

export function createEntryService({
  withTransaction = defaultWithTransaction,
  queryRunner = () => getPool(),
  userId = config.database.defaultUserId,
  catalog = defaultCatalog(),
} = {}) {
  async function loadEntry(connection, entryId) {
    const [rows] = await connection.execute(
      `SELECT ${ENTRY_COLUMNS}
         FROM workout_entries e
         JOIN workouts w ON w.id = e.workout_id AND w.user_id = ?
        WHERE e.id = ?
        LIMIT 1`,
      [userId, entryId],
    );
    return rows[0] ?? null;
  }

  /**
   * Valida o exercício no catálogo fora da transação e devolve o snapshot do
   * nome. 404 do catálogo → 404 nosso; demais falhas → 502 CATALOG_UNAVAILABLE.
   */
  async function resolveExerciseName(exerciseId) {
    const cached = catalog.getCachedExercise?.(exerciseId);
    if (cached?.name) return exerciseSnapshotName(exerciseId, cached.name);

    try {
      const exercise = await catalog.getExercise(exerciseId);
      return exerciseSnapshotName(exerciseId, exercise?.name);
    } catch (error) {
      if (error?.status === 404) throw notFound('Exercício não encontrado no catálogo.');
      throw catalogUnavailable(error?.message);
    }
  }

  async function runWrite(task) {
    try {
      return await withTransaction(task);
    } catch (error) {
      const mapped = translateWriteError(error, {
        duplicateMessage: 'Já existe uma entrada nessa posição para a sessão.',
      });
      if (mapped) throw mapped;
      throw error;
    }
  }

  return {
    /** Lista as entradas da sessão; `null` se a sessão não existir/for de outro usuário. */
    async listEntries(workoutId) {
      const id = parsePositiveInt(workoutId, { field: 'workoutId' });
      const runner = queryRunner();

      if (!(await findOwnedSession(runner, id, userId))) return null;

      const [rows] = await runner.execute(
        `SELECT ${ENTRY_COLUMNS}
           FROM workout_entries e
           JOIN workouts w ON w.id = e.workout_id AND w.user_id = ?
          WHERE e.workout_id = ?
          ORDER BY e.position IS NULL, e.position, e.id`,
        [userId, id],
      );
      return rows.map(mapEntryRow);
    },

    /**
     * Adiciona uma entrada no fim da sessão (position = max + 1).
     * `exerciseName` do cliente é ignorado: o snapshot vem do catálogo.
     */
    async addEntry(workoutId, input = {}) {
      const id = parsePositiveInt(workoutId, { field: 'workoutId' });
      const body = input ?? {};
      const exerciseId = parsePositiveInt(body.exerciseId, {
        field: 'exerciseId',
        max: MAX_INT_UNSIGNED,
      });
      const notes = normalizeEntryNotes(body.notes);

      // Fora da transação: não segura a conexão MySQL aguardando a API Go.
      const exerciseName = await resolveExerciseName(exerciseId);

      return runWrite(async (connection) => {
        const session = await lockSessionRow(connection, id, userId);
        if (!session) throw notFound('Sessão não encontrada.');

        const [positionRows] = await connection.execute(
          `SELECT COALESCE(MAX(position), 0) + 1 AS next_position
             FROM workout_entries
            WHERE workout_id = ?`,
          [id],
        );
        const position = ensureGeneratedNumber(Number(positionRows[0]?.next_position ?? 1), {
          field: 'Posição na sessão',
          max: SMALLINT_UNSIGNED_MAX,
        });

        const [result] = await connection.execute(
          `INSERT INTO workout_entries (workout_id, exercise_id, exercise_name, position, notes)
           VALUES (?, ?, ?, ?, ?)`,
          [id, exerciseId, exerciseName, position, notes],
        );

        return mapEntryRow(await loadEntry(connection, result.insertId));
      });
    },

    /**
     * Fluxo de DIA VAZIO (Fase 5A.2.1): cria a primeira sessão do dia e a
     * primeira entrada na MESMA transação.
     *
     * - o catálogo é validado antes de abrir a transação (falha → nenhuma sessão
     *   órfã é criada);
     * - a linha do usuário é travada antes de calcular `sequence_in_day`
     *   (mesma ordem canônica do `sessionService`);
     * - depois do lock, a transação confirma que o dia CONTINUA vazio. Se outra
     *   requisição criou a primeira sessão enquanto esta esperava, o fluxo
     *   retorna 409 FIRST_SESSION_ALREADY_EXISTS sem criar sessão nem anexar o
     *   exercício a uma sessão alheia;
     * - `position` da primeira entrada é 1;
     * - qualquer falha no INSERT da entrada reverte também o INSERT da sessão
     *   quando executado no MySQL real (`withTransaction`).
     */
    async createSessionWithEntry(input = {}) {
      const body = input ?? {};
      const workoutDate = normalizeWorkoutDate(body.date);
      const sessionName = normalizeSessionName(body.name);
      const sessionNotes = normalizeSessionNotes(body.notes);
      const status = normalizeCreateSessionStatus(body.status);
      const exerciseId = parsePositiveInt(body.exerciseId, {
        field: 'exerciseId',
        max: MAX_INT_UNSIGNED,
      });
      const entryNotes = normalizeEntryNotes(body.entryNotes);

      // Fora da transação: não segura a conexão MySQL aguardando a API Go.
      const exerciseName = await resolveExerciseName(exerciseId);

      return runWrite(async (connection) => {
        const user = await lockUserRow(connection, userId);
        if (!user) throw notFound('Usuário não encontrado.');

        // O lock do usuário serializa o fluxo, mas a decisão de criar a
        // primeira sessão foi tomada antes de entrar na transação. Revalidar
        // AQUI evita duplicar o dia ou anexar o exercício em outra sessão.
        const [dayRows] = await connection.execute(
          `SELECT id
             FROM workouts
            WHERE user_id = ? AND workout_date = ?
            LIMIT 1`,
          [userId, workoutDate],
        );
        if (dayRows.length) throw firstSessionAlreadyExists({ date: workoutDate });

        const [sequenceRows] = await connection.execute(
          `SELECT COALESCE(MAX(sequence_in_day), 0) + 1 AS next_sequence
             FROM workouts
            WHERE user_id = ? AND workout_date = ?`,
          [userId, workoutDate],
        );
        const sequence = ensureGeneratedNumber(Number(sequenceRows[0]?.next_sequence ?? 1), {
          field: 'Sequência do dia',
          max: SMALLINT_UNSIGNED_MAX,
        });

        const [sessionResult] = await connection.execute(
          `INSERT INTO workouts (user_id, workout_date, sequence_in_day, name, status, notes)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [userId, workoutDate, sequence, sessionName, status, sessionNotes],
        );

        const [entryResult] = await connection.execute(
          `INSERT INTO workout_entries (workout_id, exercise_id, exercise_name, position, notes)
           VALUES (?, ?, ?, ?, ?)`,
          [sessionResult.insertId, exerciseId, exerciseName, 1, entryNotes],
        );

        const [sessionRows] = await connection.execute(
          `SELECT ${SESSION_COLUMNS} FROM workouts w WHERE w.id = ? AND w.user_id = ? LIMIT 1`,
          [sessionResult.insertId, userId],
        );
        const [entryRows] = await connection.execute(
          `SELECT ${ENTRY_COLUMNS}
             FROM workout_entries e
             JOIN workouts w ON w.id = e.workout_id AND w.user_id = ?
            WHERE e.id = ?
            LIMIT 1`,
          [userId, entryResult.insertId],
        );

        return {
          session: mapSessionRow(sessionRows[0]),
          entry: mapEntryRow(entryRows[0]),
        };
      });
    },

    /** Retorna a entrada com séries e conclusão derivada (ou null). */
    async getEntry(entryId) {
      const id = parsePositiveInt(entryId, { field: 'entryId' });
      const runner = queryRunner();

      const entry = await loadEntry(runner, id);
      if (!entry) return null;

      const [setRows] = await runner.execute(
        `SELECT ${SET_COLUMNS}
           FROM workout_sets s
          WHERE s.workout_entry_id = ?
          ORDER BY s.set_number`,
        [id],
      );
      const sets = setRows.map(mapSetRow);
      return { ...mapEntryRow(entry), sets, completion: deriveCompletion(sets) };
    },

    /**
     * Atualiza somente observações. `exercise_name` é snapshot imutável do
     * catálogo: enviar um nome diferente é recusado com 400 (evita que o
     * navegador se torne fonte de verdade do catálogo).
     */
    async updateEntry(entryId, changes = {}) {
      const id = parsePositiveInt(entryId, { field: 'entryId' });
      const body = changes ?? {};

      return runWrite(async (connection) => {
        if (!(await lockEntryChain(connection, id, userId))) return null;

        const current = await loadEntry(connection, id);
        const updates = [];
        const params = [];

        if (body.exerciseName !== undefined) {
          const requested = normalizeExerciseName(body.exerciseName);
          if (requested !== (current.exercise_name ?? '')) {
            throw badRequest(
              'O nome do exercício é um snapshot do catálogo e não pode ser alterado por aqui.',
            );
          }
        }
        if ('notes' in body) {
          updates.push('notes = ?');
          params.push(normalizeEntryNotes(body.notes));
        }

        if (!updates.length) return mapEntryRow(current);

        updates.push('updated_at = CURRENT_TIMESTAMP(3)');
        params.push(id);

        await connection.execute(
          `UPDATE workout_entries SET ${updates.join(', ')} WHERE id = ?`,
          params,
        );

        return mapEntryRow(await loadEntry(connection, id));
      });
    },

    /** Remove a entrada (séries caem por ON DELETE CASCADE). */
    async removeEntry(entryId) {
      const id = parsePositiveInt(entryId, { field: 'entryId' });

      return runWrite(async (connection) => {
        if (!(await lockEntryChain(connection, id, userId))) return null;
        const current = await loadEntry(connection, id);
        await connection.execute('DELETE FROM workout_entries WHERE id = ?', [id]);
        return mapEntryRow(current);
      });
    },
  };
}

export const entryService = createEntryService();
