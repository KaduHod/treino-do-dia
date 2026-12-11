/**
 * Execução de treino (Fase 5B.1): iniciar, pausar, retomar e finalizar sessões.
 *
 * O backend é a única fonte de verdade do cronômetro:
 * - `started_at` é gravado UMA vez (`COALESCE`) no primeiro início;
 * - `paused_at` marca a pausa CORRENTE (NULL fora de pausa);
 * - `paused_seconds` acumula as pausas JÁ encerradas (retomada/finalização);
 * - `duration_seconds` é calculado e persistido apenas ao finalizar.
 *
 * Nenhum segundo é escrito enquanto o treino roda: fechar o navegador não
 * pausa o treino, e a UI sempre recalcula a partir dos timestamps do servidor.
 * Todos os instantes são UTC (pool com `timezone: 'Z'` + `dateStrings`).
 *
 * Concorrência (revisão 5A.1 + 5B.1):
 * - a linha do usuário é travada ANTES da sessão (ordem canônica
 *   `users → workouts`), serializando as ações de execução por usuário;
 * - na largada, a sessão `in_progress` concorrente é detectada dentro da
 *   transação e responde 409 `SESSION_ALREADY_ACTIVE` com o id conflitante;
 * - `uq_workouts_active_user` continua sendo a proteção final: 1062 vira 409,
 *   1205/1213 viram 409 `CONCURRENCY_CONFLICT` (nunca 500).
 *
 * Idempotência: repetir a ação já aplicada (start em `in_progress`, pause em
 * `paused`, resume em `in_progress`) devolve o estado atual com `changed: false`
 * sem `UPDATE` — duplo clique não corrompe timestamps.
 */
import { config } from '../config.js';
import { getPool, withTransaction as defaultWithTransaction } from './db.js';
import { AppError, concurrencyConflict, notFound, sessionAlreadyActive } from '../lib/errors.js';
import { isDuplicateKey, isLockConflict } from '../lib/mysqlErrors.js';
import { parsePositiveInt } from '../lib/workoutRules.js';
import { mapSessionRow } from '../lib/workoutMappers.js';
import { SESSION_COLUMNS } from '../lib/workoutSql.js';
import { lockSessionRow, lockUserRow } from '../lib/workoutLocks.js';
import {
  accumulatePausedSeconds,
  assertExecutionAction,
  effectiveDurationSeconds,
  executionState,
} from '../lib/workoutExecution.js';

const UPDATE_TIMESTAMP = 'updated_at = CURRENT_TIMESTAMP(3)';

export function createExecutionService({
  withTransaction = defaultWithTransaction,
  queryRunner = () => getPool(),
  userId = config.database.defaultUserId,
  now = () => new Date(),
} = {}) {
  /** Instante da operação: sempre um `Date` (aceita string apenas em testes). */
  function currentInstant() {
    const value = now();
    const date = value instanceof Date ? value : new Date(value);
    return Number.isNaN(date.getTime()) ? new Date() : date;
  }

  async function loadSession(connection, workoutId) {
    const [rows] = await connection.execute(
      `SELECT ${SESSION_COLUMNS} FROM workouts w WHERE w.id = ? AND w.user_id = ? LIMIT 1`,
      [workoutId, userId],
    );
    return rows[0] ?? null;
  }

  /**
   * Outra sessão `in_progress` do mesmo usuário (leitura travante para enxergar
   * o commit concorrente). `active_user_id` é a coluna VIRTUAL que materializa
   * exatamente esse estado, então a consulta usa o índice único.
   */
  async function findOtherActiveSession(connection, workoutId) {
    const [rows] = await connection.execute(
      `SELECT id
         FROM workouts
        WHERE active_user_id = ? AND id <> ?
        LIMIT 1
        FOR UPDATE`,
      [userId, workoutId],
    );
    return rows[0] ?? null;
  }

  /** Id da sessão ativa, para o 409 de corrida em que o 1062 foi a proteção. */
  async function resolveActiveSessionId() {
    try {
      const [rows] = await queryRunner().execute(
        'SELECT id FROM workouts WHERE active_user_id = ? LIMIT 1',
        [userId],
      );
      return rows[0] ? Number(rows[0].id) : null;
    } catch {
      return null;
    }
  }

  /** Traduz erros previsíveis de escrita; devolve `null` para os demais. */
  async function translateExecutionError(error, sessionId) {
    if (!error || error instanceof AppError) return null;
    if (isDuplicateKey(error)) {
      return sessionAlreadyActive({
        sessionId,
        activeSessionId: await resolveActiveSessionId(),
      });
    }
    if (isLockConflict(error)) {
      return concurrencyConflict({ errno: typeof error.errno === 'number' ? error.errno : null });
    }
    return null;
  }

  async function runWrite(sessionId, task) {
    try {
      return await withTransaction(task);
    } catch (error) {
      const mapped = await translateExecutionError(error, sessionId);
      if (mapped) throw mapped;
      throw error;
    }
  }

  /** `UPDATE` de cada ação, sempre com os instantes vindo do mesmo `at`. */
  function buildTransition(action, session, at) {
    const id = session.id;

    if (action === 'start') {
      return {
        sql: `UPDATE workouts
                 SET status = ?, started_at = COALESCE(started_at, ?),
                     paused_at = NULL, finished_at = NULL, ${UPDATE_TIMESTAMP}
               WHERE id = ? AND user_id = ?`,
        values: ['in_progress', at, id, userId],
      };
    }

    if (action === 'pause') {
      return {
        sql: `UPDATE workouts
                 SET status = ?, paused_at = ?, ${UPDATE_TIMESTAMP}
               WHERE id = ? AND user_id = ?`,
        values: ['paused', at, id, userId],
      };
    }

    if (action === 'resume') {
      const pausedSeconds = accumulatePausedSeconds(session.pausedSeconds, session.pausedAt, at);
      return {
        sql: `UPDATE workouts
                 SET status = ?, paused_at = NULL, paused_seconds = ?, ${UPDATE_TIMESTAMP}
               WHERE id = ? AND user_id = ?`,
        values: ['in_progress', pausedSeconds, id, userId],
      };
    }

    // finish: a pausa aberta (se houver) é acumulada antes de congelar o tempo.
    const pausedSeconds =
      session.status === 'paused'
        ? accumulatePausedSeconds(session.pausedSeconds, session.pausedAt, at)
        : session.pausedSeconds;
    const durationSeconds = effectiveDurationSeconds({
      startedAt: session.startedAt,
      pausedSeconds,
      pausedAt: null,
      finishedAt: at,
      now: at,
    });

    return {
      sql: `UPDATE workouts
               SET status = ?, finished_at = ?, paused_at = NULL,
                   paused_seconds = ?, duration_seconds = ?, ${UPDATE_TIMESTAMP}
             WHERE id = ? AND user_id = ?`,
      values: ['finished', at, pausedSeconds, durationSeconds, id, userId],
    };
  }

  /** Núcleo transacional compartilhado pelas quatro ações. */
  async function applyAction(action, workoutId) {
    const id = parsePositiveInt(workoutId, { field: 'workoutId' });

    return runWrite(id, async (connection) => {
      const user = await lockUserRow(connection, userId);
      if (!user) throw notFound('Usuário não encontrado.');

      const current = await lockSessionRow(connection, id, userId);
      if (!current) return null;

      const session = mapSessionRow(current);
      const outcome = assertExecutionAction(action, session.status);
      const at = currentInstant();

      if (outcome === 'noop') {
        return { ...executionState(session, at), changed: false };
      }

      if (action === 'start') {
        const conflicting = await findOtherActiveSession(connection, id);
        if (conflicting) {
          throw sessionAlreadyActive({ sessionId: id, activeSessionId: Number(conflicting.id) });
        }
      }

      const transition = buildTransition(action, session, at);
      await connection.execute(transition.sql, transition.values);

      const updated = mapSessionRow(await loadSession(connection, id));
      return { ...executionState(updated, at), changed: true };
    });
  }


  /** Estado de execução de uma sessão específica (null quando não é do usuário). */
  async function getState(workoutId) {
    const id = parsePositiveInt(workoutId, { field: 'workoutId' });
    const [rows] = await queryRunner().execute(
      `SELECT ${SESSION_COLUMNS} FROM workouts w WHERE w.id = ? AND w.user_id = ? LIMIT 1`,
      [id, userId],
    );
    const row = rows[0];
    return row ? executionState(mapSessionRow(row), currentInstant()) : null;
  }

  /**
   * Sessão "corrente" para a UI restaurar o cronômetro após recarregar:
   * prioriza a sessão `in_progress` (única por usuário) e, na ausência dela,
   * devolve a pausa mais recente (retomável). `null` quando nada está aberto —
   * o `status` devolvido é o discriminador, sem flags redundantes.
   */
  async function getCurrent() {
    const [rows] = await queryRunner().execute(
      `SELECT ${SESSION_COLUMNS}
         FROM workouts w
        WHERE w.user_id = ? AND w.status IN ('in_progress', 'paused')
        ORDER BY (w.status = 'in_progress') DESC,
                 COALESCE(w.paused_at, w.started_at) DESC,
                 w.id DESC
        LIMIT 1`,
      [userId],
    );
    const row = rows[0];
    return row ? executionState(mapSessionRow(row), currentInstant()) : null;
  }

  return {
    start: (workoutId) => applyAction('start', workoutId),
    pause: (workoutId) => applyAction('pause', workoutId),
    resume: (workoutId) => applyAction('resume', workoutId),
    finish: (workoutId) => applyAction('finish', workoutId),
    getState,
    getCurrent,
  };
}

/** Singleton usado pelo roteador; a fábrica existe para os testes injetarem dublês. */
export const executionService = createExecutionService();

