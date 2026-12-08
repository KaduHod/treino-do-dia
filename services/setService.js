/**
 * Serviço de SÉRIES de uma entrada (Fase 5A.1).
 *
 * Semântica combinada com DATABASE.md:
 * - `planned_*` / `actual_*` podem ser NULL (desconhecido): nunca 0 por omissão;
 * - carga 0 significa peso corporal (volume não conta);
 * - `completed` exige `completed_at` e vice-versa (coerência garantida aqui,
 *   complementando o CHECK do banco);
 * - a conclusão da entrada é DERIVADA daqui (não há agregado persistido) e
 *   métricas de desempenho só contam séries concluídas.
 *
 * Concorrência (revisão 5A.1): locks na ordem workouts → workout_entries →
 * workout_sets (`lib/workoutLocks.js`); a numeração automática respeita o mesmo
 * teto da manual (`LIMITS.maxSets`); 1062 → 409 e 1205/1213 → 409.
 */
import { config } from '../config.js';
import { getPool, withTransaction as defaultWithTransaction } from './db.js';
import { notFound } from '../lib/errors.js';
import { translateWriteError } from '../lib/mysqlErrors.js';
import {
  LIMITS,
  deriveCompletion,
  ensureGeneratedNumber,
  mergeRepsRange,
  normalizeActualReps,
  normalizeCompleted,
  normalizeRepsRange,
  normalizeSetNotes,
  normalizeSetNumber,
  normalizeWeightKg,
  parsePositiveInt,
} from '../lib/workoutRules.js';
import { mapSetRow } from '../lib/workoutMappers.js';
import { SET_COLUMNS } from '../lib/workoutSql.js';
import { findEntryLocation, lockEntryChain, lockSetChain } from '../lib/workoutLocks.js';

function withSessionContext(set, chain) {
  if (!set) return null;
  return {
    ...set,
    workoutId: chain?.workout_id ?? null,
    // Identidade de origem do evento de mutação: nunca a data visível atual.
    // `lockSetChain`/`lockEntryChain` devolvem a linha crua da sessão.
    date: chain?.session?.date ?? chain?.session?.workout_date ?? null,
  };
}

export function createSetService({
  withTransaction = defaultWithTransaction,
  queryRunner = () => getPool(),
  userId = config.database.defaultUserId,
} = {}) {
  async function loadSet(connection, setId) {
    const [rows] = await connection.execute(
      `SELECT ${SET_COLUMNS} FROM workout_sets s WHERE s.id = ? LIMIT 1`,
      [setId],
    );
    return rows[0] ?? null;
  }

  async function runWrite(task) {
    try {
      return await withTransaction(task);
    } catch (error) {
      const mapped = translateWriteError(error, {
        duplicateMessage: 'Já existe uma série com esse número para o exercício.',
      });
      if (mapped) throw mapped;
      throw error;
    }
  }

  return {
    /** Lista as séries da entrada por `set_number`; null se a entrada não existir. */
    async listSets(entryId) {
      const id = parsePositiveInt(entryId, { field: 'entryId' });
      const runner = queryRunner();

      if (!(await findEntryLocation(runner, id, userId))) return null;

      const [rows] = await runner.execute(
        `SELECT ${SET_COLUMNS}
           FROM workout_sets s
          WHERE s.workout_entry_id = ?
          ORDER BY s.set_number`,
        [id],
      );
      return rows.map(mapSetRow);
    },

    /**
     * Cria uma série planejada.
     *
     * `setNumber` omitido → MAX + 1. Automático e manual compartilham
     * `LIMITS.maxSets`, então a API nunca grava um número que ela recusaria.
     */
    async addSet(entryId, input = {}) {
      const id = parsePositiveInt(entryId, { field: 'entryId' });
      const body = input ?? {};
      const planned = normalizeRepsRange(
        {
          min: body.plannedRepsMin ?? body.min,
          max: body.plannedRepsMax ?? body.max,
          reps: body.plannedReps,
        },
        { field: 'Repetições planejadas' },
      );
      const plannedWeightKg = normalizeWeightKg(body.plannedWeightKg, {
        field: 'Carga planejada',
      });
      const requestedNumber = normalizeSetNumber(body.setNumber);
      const notes = normalizeSetNotes(body.notes);

      return runWrite(async (connection) => {
        const chain = await lockEntryChain(connection, id, userId);
        if (!chain) {
          throw notFound('Exercício da sessão não encontrado.');
        }

        let setNumber = requestedNumber;
        if (setNumber === null) {
          // `FOR UPDATE` força leitura ATUAL (current read). Sem ele, a leitura
          // simples usa o snapshot REPEATABLE READ criado antes dos locks
          // (`findEntryLocation`) e duas requisições concorrentes calculariam o
          // mesmo MAX, fazendo a segunda falhar com 1062 em vez de gerar N+1.
          const [numberRows] = await connection.execute(
            `SELECT COALESCE(MAX(set_number), 0) + 1 AS next_number
               FROM workout_sets
              WHERE workout_entry_id = ?
              FOR UPDATE`,
            [id],
          );
          setNumber = ensureGeneratedNumber(Number(numberRows[0]?.next_number ?? 1), {
            field: 'Número da série',
            max: LIMITS.maxSets,
          });
        }

        const [result] = await connection.execute(
          `INSERT INTO workout_sets
             (workout_entry_id, set_number, planned_reps_min, planned_reps_max,
              planned_weight_kg, notes)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [id, setNumber, planned.min, planned.max, plannedWeightKg, notes],
        );

        return withSessionContext(mapSetRow(await loadSet(connection, result.insertId)), chain);
      });
    },

    /**
     * Atualiza planejado/realizado/conclusão.
     *
     * PATCH parcial de faixa: apenas os campos enviados mudam; o restante é
     * preservado (ver `mergeRepsRange`). Quando `completed` vira true,
     * `completed_at` é preenchido com CURRENT_TIMESTAMP(3); ao desmarcar, é
     * zerado — mantendo a coerência exigida pelo CHECK do banco.
     */
    async updateSet(setId, changes = {}) {
      const id = parsePositiveInt(setId, { field: 'setId' });
      const body = changes ?? {};
      const touchesPlannedRange = [
        'plannedRepsMin',
        'plannedRepsMax',
        'plannedReps',
        'min',
        'max',
        'reps',
      ].some((key) => key in body);

      return runWrite(async (connection) => {
        const chain = await lockSetChain(connection, id, userId);
        if (!chain) return null;

        const current = await loadSet(connection, id);
        const updates = [];
        const params = [];

        if (touchesPlannedRange) {
          const range = mergeRepsRange(body, current, { field: 'Repetições planejadas' });
          updates.push('planned_reps_min = ?', 'planned_reps_max = ?');
          params.push(range.min, range.max);
        }
        if ('plannedWeightKg' in body) {
          updates.push('planned_weight_kg = ?');
          params.push(normalizeWeightKg(body.plannedWeightKg, { field: 'Carga planejada' }));
        }
        if ('actualReps' in body) {
          updates.push('actual_reps = ?');
          params.push(normalizeActualReps(body.actualReps));
        }
        if ('actualWeightKg' in body) {
          updates.push('actual_weight_kg = ?');
          params.push(normalizeWeightKg(body.actualWeightKg, { field: 'Carga realizada' }));
        }
        if ('completed' in body) {
          const done = normalizeCompleted(body.completed);
          updates.push('completed = ?');
          params.push(done ? 1 : 0);
          updates.push(
            done
              ? 'completed_at = COALESCE(completed_at, CURRENT_TIMESTAMP(3))'
              : 'completed_at = NULL',
          );
        }
        if ('notes' in body) {
          updates.push('notes = ?');
          params.push(normalizeSetNotes(body.notes));
        }

        if (!updates.length) return withSessionContext(mapSetRow(current), chain);

        updates.push('updated_at = CURRENT_TIMESTAMP(3)');
        params.push(id);

        await connection.execute(
          `UPDATE workout_sets SET ${updates.join(', ')} WHERE id = ?`,
          params,
        );

        return withSessionContext(mapSetRow(await loadSet(connection, id)), chain);
      });
    },

    /**
     * Remove a série e sinaliza alteração na entrada pai.
     * A cadeia já está travada por `lockSetChain` (workouts → entry → set).
     */
    async removeSet(setId) {
      const id = parsePositiveInt(setId, { field: 'setId' });

      return runWrite(async (connection) => {
        const chain = await lockSetChain(connection, id, userId);
        if (!chain) return null;

        const current = await loadSet(connection, id);
        await connection.execute('DELETE FROM workout_sets WHERE id = ?', [id]);
        await connection.execute(
          'UPDATE workout_entries SET updated_at = CURRENT_TIMESTAMP(3) WHERE id = ?',
          [chain.workout_entry_id],
        );

        return withSessionContext(mapSetRow(current), chain);
      });
    },

    /** Resumo da entrada (séries + conclusão derivada) ou null se inexistente. */
    async getEntrySummary(entryId) {
      const id = parsePositiveInt(entryId, { field: 'entryId' });
      const sets = await this.listSets(id);
      if (sets === null) return null;
      return { entryId: id, sets, completion: deriveCompletion(sets) };
    },
  };
}

export const setService = createSetService();
