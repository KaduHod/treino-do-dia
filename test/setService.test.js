import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createSetService } from '../services/setService.js';
import { createFakeDb, rowsResult } from './support/fakeDb.js';
import { USER_ID, sessionRow, setRow } from './support/fixtures.js';

const FIND_ENTRY_LOCATION = /SELECT e\.id, e\.workout_id\s+FROM workout_entries e/;
const FIND_SET_LOCATION = /SELECT s\.id, s\.workout_entry_id, e\.workout_id/;
const LOCK_SESSION = /FROM workouts w WHERE w\.id = \? AND w\.user_id = \? FOR UPDATE/;
const LOCK_ENTRY = /SELECT id, workout_id FROM workout_entries/;
const LOCK_SET = /SELECT id, workout_entry_id FROM workout_sets/;
const SET_NUMBER_MAX = /MAX\(set_number\)/;
const INSERT_SET = /INSERT INTO workout_sets/;
const LOAD_SET = /FROM workout_sets s WHERE s\.id = \? LIMIT 1/;
const SETS_BY_ENTRY = /WHERE s\.workout_entry_id = \?/;
const UPDATE_SET = /UPDATE workout_sets/;
const DELETE_SET = /DELETE FROM workout_sets/;
const UPDATE_ENTRY = /UPDATE workout_entries/;

function makeService(resolver) {
  const fake = createFakeDb(resolver);
  const service = createSetService({
    withTransaction: fake.withTransaction,
    queryRunner: fake.queryRunner,
    userId: USER_ID,
  });
  return { service, calls: fake.calls };
}

const isAppError = (status, code) => (error) =>
  error instanceof Error && error.status === status && (!code || error.code === code);

function entryChain(sql) {
  if (FIND_ENTRY_LOCATION.test(sql)) return rowsResult({ id: 10, workout_id: 1 });
  if (LOCK_SESSION.test(sql)) return rowsResult(sessionRow({ id: 1 }));
  if (LOCK_ENTRY.test(sql)) return rowsResult({ id: 10, workout_id: 1 });
  return undefined;
}

function setChain(sql, loadSet) {
  if (FIND_SET_LOCATION.test(sql)) {
    return rowsResult({ id: 100, workout_entry_id: 10, workout_id: 1 });
  }
  if (LOCK_SESSION.test(sql)) return rowsResult(sessionRow({ id: 1 }));
  if (LOCK_ENTRY.test(sql)) return rowsResult({ id: 10, workout_id: 1 });
  if (LOCK_SET.test(sql)) return rowsResult({ id: 100, workout_entry_id: 10 });
  if (LOAD_SET.test(sql)) return rowsResult(loadSet);
  return undefined;
}

test('addSet calcula set_number e grava planejado com locks workouts → entry', async () => {
  const { service, calls } = makeService((sql) => {
    const chain = entryChain(sql);
    if (chain !== undefined) return chain;
    if (SET_NUMBER_MAX.test(sql)) return rowsResult({ next_number: 2 });
    if (INSERT_SET.test(sql)) return [{ insertId: 9 }, []];
    if (LOAD_SET.test(sql)) return rowsResult(setRow({ id: 9, set_number: 2 }));
    throw new Error(`SQL inesperado: ${sql}`);
  });

  const set = await service.addSet(10, { plannedRepsMin: 8, plannedRepsMax: 10, plannedWeightKg: 20 });

  assert.equal(set.id, 9);
  assert.equal(set.setNumber, 2);
  assert.equal(set.plannedWeightKg, 20);
  assert.equal(set.workoutId, 1);
  assert.equal(set.date, '2026-12-06', 'evento de série carrega a data real da sessão');

  const insert = calls.find((call) => INSERT_SET.test(call.sql));
  assert.deepEqual(insert.params, [10, 2, 8, 10, 20, null]);
  assert.equal(/\bdone\b|\bactual_reps\b/.test(insert.sql), false);

  const sessionLockIndex = calls.findIndex((call) => LOCK_SESSION.test(call.sql));
  const entryLockIndex = calls.findIndex((call) => LOCK_ENTRY.test(call.sql));
  const maxIndex = calls.findIndex((call) => SET_NUMBER_MAX.test(call.sql));
  assert.ok(sessionLockIndex >= 0 && sessionLockIndex < entryLockIndex && entryLockIndex < maxIndex);
  assert.match(
    calls[maxIndex].sql,
    /FOR UPDATE/,
    'MAX(set_number) precisa ser current read; snapshot REPEATABLE READ gera 1062 concorrente',
  );
});

test('addSet manual respeita o mesmo teto da numeração automática', async () => {
  const { service, calls } = makeService(() => {
    throw new Error('não deveria consultar o banco');
  });

  await assert.rejects(() => service.addSet(10, { setNumber: 101 }), isAppError(400));
  assert.equal(calls.length, 0);

  const manual = makeService((sql) => {
    const chain = entryChain(sql);
    if (chain !== undefined) return chain;
    if (INSERT_SET.test(sql)) return [{ insertId: 9 }, []];
    if (LOAD_SET.test(sql)) return rowsResult(setRow({ id: 9, set_number: 100 }));
    throw new Error(`SQL inesperado: ${sql}`);
  });

  const set = await manual.service.addSet(10, { setNumber: 100 });
  assert.equal(set.setNumber, 100);
  assert.equal(manual.calls.some((call) => SET_NUMBER_MAX.test(call.sql)), false);
});

test('addSet automático recusa ultrapassar LIMITS.maxSets (422)', async () => {
  const { service, calls } = makeService((sql) => {
    const chain = entryChain(sql);
    if (chain !== undefined) return chain;
    if (SET_NUMBER_MAX.test(sql)) return rowsResult({ next_number: 101 });
    throw new Error(`SQL inesperado: ${sql}`);
  });

  await assert.rejects(() => service.addSet(10, {}), isAppError(422, 'BUSINESS_RULE_VIOLATION'));
  assert.equal(calls.some((call) => INSERT_SET.test(call.sql)), false);
});

test('addSet rejeita faixa de repetições inválida antes do banco', async () => {
  const { service, calls } = makeService(() => {
    throw new Error('não deveria consultar o banco');
  });

  await assert.rejects(
    () => service.addSet(10, { plannedRepsMin: 12, plannedRepsMax: 8 }),
    isAppError(400, 'VALIDATION_ERROR'),
  );
  assert.equal(calls.length, 0);
});

test('addSet falha com 404 quando a entrada não pertence ao usuário', async () => {
  const { service } = makeService((sql) => {
    if (FIND_ENTRY_LOCATION.test(sql)) return rowsResult();
    throw new Error(`SQL inesperado: ${sql}`);
  });

  await assert.rejects(() => service.addSet(10, {}), isAppError(404, 'NOT_FOUND'));
});

test('addSet traduz conflito de número (1062) em 409', async () => {
  const { service } = makeService((sql) => {
    const chain = entryChain(sql);
    if (chain !== undefined) return chain;
    if (SET_NUMBER_MAX.test(sql)) return rowsResult({ next_number: 2 });
    if (INSERT_SET.test(sql)) {
      throw Object.assign(new Error('Duplicate entry'), { errno: 1062 });
    }
    throw new Error(`SQL inesperado: ${sql}`);
  });

  await assert.rejects(() => service.addSet(10, {}), isAppError(409, 'CONFLICT'));
});

test('addSet converte lock timeout/deadlock em 409', async () => {
  for (const errno of [1205, 1213]) {
    const { service } = makeService((sql) => {
      if (FIND_ENTRY_LOCATION.test(sql)) {
        throw Object.assign(new Error('Lock conflict'), { errno });
      }
      throw new Error(`SQL inesperado: ${sql}`);
    });

    await assert.rejects(
      () => service.addSet(10, {}),
      isAppError(409, 'CONCURRENCY_CONFLICT'),
    );
  }
});

test('updateSet marca concluído preenchendo completed_at e trava a cadeia', async () => {
  const { service, calls } = makeService((sql) => {
    const chain = setChain(sql, setRow({ id: 100, completed: 1, actual_reps: 10, completed_at: '2026-12-06 10:10:00.000' }));
    if (chain !== undefined) return chain;
    if (UPDATE_SET.test(sql)) return [{ affectedRows: 1 }, []];
    throw new Error(`SQL inesperado: ${sql}`);
  });

  const set = await service.updateSet(100, { completed: true, actualReps: 10 });

  assert.equal(set.completed, true);

  const update = calls.find((call) => UPDATE_SET.test(call.sql));
  assert.match(update.sql, /completed_at = COALESCE\(completed_at, CURRENT_TIMESTAMP\(3\)\)/);
  assert.equal(update.sql.includes('completed_at = NULL'), false);
  assert.equal(update.params.includes(1), true);
  assert.equal(update.params[update.params.length - 1], 100);
  // `completed_at` é da série; timestamps de execução da sessão não mudam.
  assert.equal(/started_at|finished_at|paused_at|duration_seconds/.test(update.sql), false);

  const locationIndex = calls.findIndex((call) => FIND_SET_LOCATION.test(call.sql));
  const sessionLockIndex = calls.findIndex((call) => LOCK_SESSION.test(call.sql));
  const entryLockIndex = calls.findIndex((call) => LOCK_ENTRY.test(call.sql));
  const setLockIndex = calls.findIndex((call) => LOCK_SET.test(call.sql));
  assert.ok(locationIndex < sessionLockIndex);
  assert.ok(sessionLockIndex < entryLockIndex && entryLockIndex < setLockIndex);
});

test('updateSet desmarcar zera completed_at', async () => {
  const { service, calls } = makeService((sql) => {
    const chain = setChain(sql, setRow({ id: 100, completed: 0 }));
    if (chain !== undefined) return chain;
    if (UPDATE_SET.test(sql)) return [{ affectedRows: 1 }, []];
    throw new Error(`SQL inesperado: ${sql}`);
  });

  const set = await service.updateSet(100, { completed: false });

  assert.equal(set.completed, false);
  const update = calls.find((call) => UPDATE_SET.test(call.sql));
  assert.match(update.sql, /completed_at = NULL/);
  assert.equal(update.params[0], 0);
});

test('updateSet preserva o máximo da faixa quando só o mínimo é enviado', async () => {
  const current = setRow({ id: 100, planned_reps_min: 8, planned_reps_max: 10 });
  const { service, calls } = makeService((sql) => {
    const chain = setChain(sql, current);
    if (chain !== undefined) return chain;
    if (UPDATE_SET.test(sql)) return [{ affectedRows: 1 }, []];
    throw new Error(`SQL inesperado: ${sql}`);
  });

  await service.updateSet(100, { plannedRepsMin: 6 });

  const update = calls.find((call) => UPDATE_SET.test(call.sql));
  assert.match(update.sql, /planned_reps_min = \?, planned_reps_max = \?/);
  assert.deepEqual(update.params.slice(0, 2), [6, 10]);
});

test('updateSet com plannedReps define mínimo = máximo', async () => {
  const { service, calls } = makeService((sql) => {
    const chain = setChain(sql, setRow({ id: 100 }));
    if (chain !== undefined) return chain;
    if (UPDATE_SET.test(sql)) return [{ affectedRows: 1 }, []];
    throw new Error(`SQL inesperado: ${sql}`);
  });

  await service.updateSet(100, { plannedReps: 12 });

  const update = calls.find((call) => UPDATE_SET.test(call.sql));
  assert.deepEqual(update.params.slice(0, 2), [12, 12]);
});

test('updateSet retorna null quando a série não pertence ao usuário', async () => {
  const { service } = makeService(() => rowsResult());
  assert.equal(await service.updateSet(999, { completed: true }), null);
});

test('updateSet converte lock timeout em 409', async () => {
  const { service } = makeService((sql) => {
    if (FIND_SET_LOCATION.test(sql)) {
      throw Object.assign(new Error('Lock wait timeout exceeded'), { errno: 1205 });
    }
    throw new Error(`SQL inesperado: ${sql}`);
  });

  await assert.rejects(
    () => service.updateSet(100, { completed: true }),
    isAppError(409, 'CONCURRENCY_CONFLICT'),
  );
});

test('removeSet apaga a série e toca a entrada pai', async () => {
  const { service, calls } = makeService((sql) => {
    const chain = setChain(sql, setRow({ id: 100, workout_entry_id: 10 }));
    if (chain !== undefined) return chain;
    if (DELETE_SET.test(sql)) return [{ affectedRows: 1 }, []];
    if (UPDATE_ENTRY.test(sql)) return [{ affectedRows: 1 }, []];
    throw new Error(`SQL inesperado: ${sql}`);
  });

  const removed = await service.removeSet(100);

  assert.equal(removed.id, 100);
  const touch = calls.find((call) => UPDATE_ENTRY.test(call.sql));
  assert.deepEqual(touch.params, [10]);
});

test('getEntrySummary deriva conclusão a partir das séries', async () => {
  const { service } = makeService((sql) => {
    if (FIND_ENTRY_LOCATION.test(sql)) return rowsResult({ id: 10, workout_id: 1 });
    if (SETS_BY_ENTRY.test(sql)) {
      return rowsResult(
        setRow({ id: 100, set_number: 1, completed: 1, actual_reps: 10, actual_weight_kg: '20.00' }),
        setRow({
          id: 101,
          set_number: 2,
          completed: 0,
          actual_reps: 12,
          actual_weight_kg: '20.00',
        }),
      );
    }
    throw new Error(`SQL inesperado: ${sql}`);
  });

  const summary = await service.getEntrySummary(10);

  assert.equal(summary.entryId, 10);
  assert.equal(summary.sets.length, 2);
  assert.equal(summary.completion.totalSets, 2);
  assert.equal(summary.completion.completedSets, 1);
  assert.equal(summary.completion.allCompleted, false);
  // Série não concluída com valores digitados não entra no volume realizado.
  assert.equal(summary.completion.volumeKg, 200);
  assert.equal(summary.completion.actualReps, 10);
});

test('getEntrySummary devolve null quando a entrada não existe', async () => {
  const { service } = makeService(() => rowsResult());
  assert.equal(await service.getEntrySummary(404), null);
});

