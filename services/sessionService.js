/**
 * Serviço de SESSÕES de treino (Fase 5A.1).
 *
 * Isolado do `workoutStore` legado: não faz dual-write nem compartilha SQL.
 * Uma sessão é uma linha em `workouts` identificada por (user_id, workout_date,
 * sequence_in_day). Este serviço cuida do cabeçalho da sessão; entradas e
 * séries ficam em `entryService`/`setService`.
 *
 * Regras de concorrência (revisão 5A.1):
 * - criação trava a linha do usuário ANTES de calcular `sequence_in_day`;
 * - locks seguem a ordem canônica de `lib/workoutLocks.js`;
 * - 1062 vira 409 CONFLICT, 1205/1213 viram 409 CONCURRENCY_CONFLICT.
 *
 * Fuso: `workout_date` é DATE local do usuário; TIMESTAMPs são tratados como
 * UTC (o pool usa timezone 'Z' + dateStrings).
 */
import { config } from '../config.js';
import { getPool, withTransaction as defaultWithTransaction } from './db.js';
import { badRequest, firstSessionRequired, notFound, unprocessable } from '../lib/errors.js';
import { translateWriteError } from '../lib/mysqlErrors.js';
import {
  SMALLINT_UNSIGNED_MAX,
  assertExecutionStatusSupported,
  assertStatusTransition,
  deriveCompletion,
  ensureGeneratedNumber,
  normalizeCreateSessionStatus,
  normalizeSessionName,
  normalizeSessionNotes,
  normalizeStatus,
  normalizeWorkoutDate,
  parsePositiveInt,
} from '../lib/workoutRules.js';
import { mapEntryRow, mapSessionRow, mapSetRow } from '../lib/workoutMappers.js';
import { SESSION_COLUMNS } from '../lib/workoutSql.js';
import { lockSessionRow, lockUserRow } from '../lib/workoutLocks.js';

function summarizeCounts(row) {
  const entriesCount = Number(row.entries_count ?? 0);
  const setsCount = Number(row.sets_count ?? 0);
  const completedSetsCount = Number(row.completed_sets_count ?? 0);
  return {
    entriesCount,
    setsCount,
    completedSetsCount,
    allSetsCompleted: setsCount > 0 && completedSetsCount === setsCount,
  };
}

/**
 * Sessões nascem sempre `planned`. Status de execução (in_progress/paused/
 * finished) só podem ser produzidos pela Fase 5B, com timestamps coerentes.
 * A regra vive em `lib/workoutRules.js` porque o fluxo de primeira sessão
 * (`entryService.createSessionWithEntry`) precisa da mesma validação.
 */

export function createSessionService({
  withTransaction = defaultWithTransaction,
  queryRunner = () => getPool(),
  userId = config.database.defaultUserId,
} = {}) {
  async function loadSession(connection, workoutId) {
    const [rows] = await connection.execute(
      `SELECT ${SESSION_COLUMNS} FROM workouts w WHERE w.id = ? AND w.user_id = ? LIMIT 1`,
      [workoutId, userId],
    );
    return rows[0] ?? null;
  }

  /**
   * Executa a escrita traduzindo conflitos previsíveis (duplicidade, deadlock,
   * lock timeout) em 409 — nunca em 500.
   */
  async function runWrite(task) {
    try {
      return await withTransaction(task);
    } catch (error) {
      const mapped = translateWriteError(error, {
        duplicateMessage: 'Já existe uma sessão com essa sequência para o dia.',
      });
      if (mapped) throw mapped;
      throw error;
    }
  }

  return {
    /** Lista sessões de um dia (por sequence_in_day) com contagens. */
    async listDay(date) {
      const workoutDate = normalizeWorkoutDate(date);
      const [rows] = await queryRunner().execute(
        `SELECT ${SESSION_COLUMNS},
                (SELECT COUNT(*) FROM workout_entries e WHERE e.workout_id = w.id) AS entries_count,
                (SELECT COUNT(*) FROM workout_sets s
                   JOIN workout_entries e2 ON e2.id = s.workout_entry_id
                  WHERE e2.workout_id = w.id) AS sets_count,
                (SELECT COUNT(*) FROM workout_sets s2
                   JOIN workout_entries e3 ON e3.id = s2.workout_entry_id
                  WHERE e3.workout_id = w.id AND s2.completed = 1) AS completed_sets_count
           FROM workouts w
          WHERE w.user_id = ? AND w.workout_date = ?
          ORDER BY w.sequence_in_day`,
        [userId, workoutDate],
      );
      return rows.map((row) => ({ ...mapSessionRow(row), completion: summarizeCounts(row) }));
    },

    /**
     * Cria uma sessão `planned`.
     *
     * A linha do usuário é travada primeiro: duas criações simultâneas para o
     * mesmo usuário serializam e a segunda enxerga o `sequence_in_day` já
     * gravado. A unicidade (user_id, workout_date, sequence_in_day) continua
     * sendo a proteção final (1003).
     *
     * Regra D31: sessões adicionais podem nascer vazias, mas somente quando o
     * dia já tem a primeira sessão. Em dia vazio a criação avulsa é recusada
     * com 409 FIRST_SESSION_REQUIRED; a primeira sessão nasce exclusivamente
     * por `entryService.createSessionWithEntry` (sessão + entrada atômicas).
     * A checagem acontece DEPOIS do lock do usuário, dentro da transação, para
     * não depender apenas do botão oculto da interface.
     */
    async createSession(input = {}) {
      const body = input ?? {};
      const workoutDate = normalizeWorkoutDate(body.date);
      const sessionName = normalizeSessionName(body.name);
      const sessionNotes = normalizeSessionNotes(body.notes);
      const status = normalizeCreateSessionStatus(body.status);

      return runWrite(async (connection) => {
        const user = await lockUserRow(connection, userId);
        if (!user) throw notFound('Usuário não encontrado.');

        const [dayRows] = await connection.execute(
          `SELECT id
             FROM workouts
            WHERE user_id = ? AND workout_date = ?
            LIMIT 1`,
          [userId, workoutDate],
        );
        if (!dayRows.length) throw firstSessionRequired({ date: workoutDate });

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

        const [result] = await connection.execute(
          `INSERT INTO workouts (user_id, workout_date, sequence_in_day, name, status, notes)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [userId, workoutDate, sequence, sessionName, status, sessionNotes],
        );
        return mapSessionRow(await loadSession(connection, result.insertId));
      });
    },

    /** Retorna a sessão com entradas, séries e conclusão derivada. */
    async getSession(workoutId) {
      const id = parsePositiveInt(workoutId, { field: 'workoutId' });
      const runner = queryRunner();

      const session = await loadSession(runner, id);
      if (!session) return null;

      const [entryRows] = await runner.execute(
        `SELECT e.id, e.workout_id, e.exercise_id, e.exercise_name, e.position,
                e.notes, e.created_at, e.updated_at, w.workout_date
           FROM workout_entries e
           JOIN workouts w ON w.id = e.workout_id AND w.user_id = ?
          WHERE e.workout_id = ?
          ORDER BY e.position IS NULL, e.position, e.id`,
        [userId, id],
      );
      const [setRows] = await runner.execute(
        `SELECT s.id, s.workout_entry_id, s.set_number, s.planned_reps_min,
                s.planned_reps_max, s.planned_weight_kg, s.actual_reps,
                s.actual_weight_kg, s.completed, s.completed_at, s.notes,
                s.created_at, s.updated_at
           FROM workout_sets s
           JOIN workout_entries e ON e.id = s.workout_entry_id
           JOIN workouts w ON w.id = e.workout_id AND w.user_id = ?
          WHERE e.workout_id = ?
          ORDER BY s.workout_entry_id, s.set_number`,
        [userId, id],
      );

      const setsByEntry = new Map();
      for (const row of setRows) {
        const set = mapSetRow(row);
        const bucket = setsByEntry.get(set.workoutEntryId) ?? [];
        bucket.push(set);
        setsByEntry.set(set.workoutEntryId, bucket);
      }

      const entries = entryRows.map((row) => {
        const entry = mapEntryRow(row);
        const sets = setsByEntry.get(entry.id) ?? [];
        return { ...entry, sets, completion: deriveCompletion(sets) };
      });

      return { ...mapSessionRow(session), entries };
    },

    /**
     * Atualiza nome/observações e, quando suportado, o status.
     *
     * Fase 5A.1: somente `planned` e `canceled` são aceitos. Transições de
     * execução (`in_progress`, `paused`, `finished`) são recusadas com 422
     * porque dependem de cronômetro/timestamps (5B). Nenhum timestamp de
     * execução (started_at/finished_at/duration_seconds) é escrito aqui.
     */
    async updateSession(workoutId, changes = {}) {
      const id = parsePositiveInt(workoutId, { field: 'workoutId' });
      const body = changes ?? {};

      return runWrite(async (connection) => {
        const current = await lockSessionRow(connection, id, userId);
        if (!current) return null;

        const updates = [];
        const params = [];

        if ('name' in body) {
          updates.push('name = ?');
          params.push(normalizeSessionName(body.name));
        }
        if ('notes' in body) {
          updates.push('notes = ?');
          params.push(normalizeSessionNotes(body.notes));
        }
        if ('status' in body) {
          const next = normalizeStatus(body.status);
          assertStatusTransition(current.status, next);
          assertExecutionStatusSupported(next);
          if (next !== current.status) {
            updates.push('status = ?');
            params.push(next);
          }
        }

        if (!updates.length) return mapSessionRow(current);

        updates.push('updated_at = CURRENT_TIMESTAMP(3)');
        params.push(id, userId);

        await connection.execute(
          `UPDATE workouts SET ${updates.join(', ')} WHERE id = ? AND user_id = ?`,
          params,
        );

        return mapSessionRow(await loadSession(connection, id));
      });
    },

    /**
     * Remove a sessão (entradas e séries caem por ON DELETE CASCADE).
     *
     * Sessões `finished` ficam bloqueadas até a política de exclusão ser
     * definida (5B/5C) — não expor exclusão implícita de histórico.
     */
    async deleteSession(workoutId) {
      const id = parsePositiveInt(workoutId, { field: 'workoutId' });

      return runWrite(async (connection) => {
        const current = await lockSessionRow(connection, id, userId);
        if (!current) return null;
        if (current.status === 'finished') {
          throw unprocessable(
            'Sessão finalizada ainda não pode ser excluída: política de exclusão pendente (5B).',
          );
        }

        await connection.execute('DELETE FROM workouts WHERE id = ? AND user_id = ?', [id, userId]);
        return mapSessionRow(current);
      });
    },
  };
}

export const sessionService = createSessionService();
