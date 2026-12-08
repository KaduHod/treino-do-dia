import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createSessionService } from '../services/sessionService.js';
import { createFakeDb, rowsResult } from './support/fakeDb.js';
import { USER_ID, entryRow, sessionRow, setRow } from './support/fixtures.js';

function makeService(resolver) {
  const fake = createFakeDb(resolver);
  const service = createSessionService({
    withTransaction: fake.withTransaction,
    queryRunner: fake.queryRunner,
    userId: USER_ID,
  });
  return { service, calls: fake.calls };
}

const isAppError = (status, code) => (error) =>
  error instanceof Error && error.status === status && (!code || error.code === code);

test('listDay mapeia sessões e resume contagens derivadas', async () => {
  const { service, calls } = makeService(() =>
    rowsResult(
      sessionRow({
        id: 5,
        sequence_in_day: 2,
        entries_count: '2',
        sets_count: '3',
        completed_sets_count: '3',
      }),
    ),
  );

  const sessions = await service.listDay('2026-12-06');

  assert.equal(sessions.length, 1);
  assert.equal(sessions[0].id, 5);
  assert.equal(sessions[0].date, '2026-12-06');
  assert.equal(sessions[0].sequenceInDay, 2);
  assert.deepEqual(sessions[0].completion, {
    entriesCount: 2,
    setsCount: 3,
    completedSetsCount: 3,
    allSetsCompleted: true,
  });
  assert.deepEqual(calls[0].params, [USER_ID, '2026-12-06']);
});

const USER_LOCK = /FROM users WHERE id = \? FOR UPDATE/;
const DAY_EXISTS = /SELECT id\s+FROM workouts\s+WHERE user_id = \? AND workout_date = \?\s+LIMIT 1/;
const SEQUENCE = /MAX\(sequence_in_day\)/;
const INSERT_SESSION = /INSERT INTO workouts/;
const LOCK_SESSION = /FROM workouts w WHERE w\.id = \? AND w\.user_id = \? FOR UPDATE/;
const LOAD_SESSION = /FROM workouts w WHERE w\.id = \? AND w\.user_id = \? LIMIT 1/;
const UPDATE_SESSION = /UPDATE workouts/;
const DELETE_SESSION = /DELETE FROM workouts/;

test('createSession trava o usuário ANTES de calcular sequence_in_day e grava notes', async () => {
  const { service, calls } = makeService((sql) => {
    if (USER_LOCK.test(sql)) return rowsResult({ id: USER_ID });
    if (DAY_EXISTS.test(sql)) return rowsResult({ id: 1 });
    if (SEQUENCE.test(sql)) return rowsResult({ next_sequence: 2 });
    if (INSERT_SESSION.test(sql)) return [{ insertId: 10, affectedRows: 1 }, []];
    if (LOAD_SESSION.test(sql)) {
      return rowsResult(sessionRow({ id: 10, sequence_in_day: 2, notes: 'Aquecimento leve' }));
    }
    throw new Error(`SQL inesperado: ${sql}`);
  });

  const session = await service.createSession({
    date: '2026-12-06',
    name: 'Extra',
    notes: '  Aquecimento leve  ',
  });

  assert.equal(session.id, 10);
  assert.equal(session.sequenceInDay, 2);
  assert.equal(session.notes, 'Aquecimento leve');

  const userLockIndex = calls.findIndex((call) => USER_LOCK.test(call.sql));
  const dayCheckIndex = calls.findIndex((call) => DAY_EXISTS.test(call.sql));
  const sequenceIndex = calls.findIndex((call) => SEQUENCE.test(call.sql));
  assert.ok(userLockIndex >= 0, 'deve travar a linha do usuário');
  assert.ok(dayCheckIndex > userLockIndex, 'o dia é checado dentro da transação, após o lock');
  assert.ok(sequenceIndex > dayCheckIndex, 'sequence_in_day é calculada após confirmar dia não vazio');

  const insert = calls.find((call) => INSERT_SESSION.test(call.sql));
  assert.deepEqual(insert.params, [USER_ID, '2026-12-06', 2, 'Extra', 'planned', 'Aquecimento leve']);
});

test('createSession recusa sessão vazia em dia sem nenhuma sessão (409 FIRST_SESSION_REQUIRED)', async () => {
  const { service, calls } = makeService((sql) => {
    if (USER_LOCK.test(sql)) return rowsResult({ id: USER_ID });
    if (DAY_EXISTS.test(sql)) return rowsResult();
    throw new Error(`SQL inesperado: ${sql}`);
  });

  await assert.rejects(
    () => service.createSession({ date: '2026-12-06', name: 'Sessão avulsa' }),
    isAppError(409, 'FIRST_SESSION_REQUIRED'),
  );

  assert.equal(calls.some((call) => INSERT_SESSION.test(call.sql)), false);
  assert.equal(calls.some((call) => SEQUENCE.test(call.sql)), false);
  const userLockIndex = calls.findIndex((call) => USER_LOCK.test(call.sql));
  const dayCheckIndex = calls.findIndex((call) => DAY_EXISTS.test(call.sql));
  assert.ok(userLockIndex >= 0 && dayCheckIndex > userLockIndex);
});

test('createSession rejeita status de execução (na criação) sem tocar no banco', async () => {
  const { service, calls } = makeService(() => {
    throw new Error('não deveria consultar o banco');
  });

  for (const status of ['in_progress', 'paused', 'finished']) {
    await assert.rejects(
      () => service.createSession({ date: '2026-12-06', status }),
      isAppError(400, 'VALIDATION_ERROR'),
    );
  }
  assert.equal(calls.length, 0);
});

test('createSession traduz chave duplicada em conflito 409', async () => {
  const { service } = makeService((sql) => {
    if (USER_LOCK.test(sql)) return rowsResult({ id: USER_ID });
    if (DAY_EXISTS.test(sql)) return rowsResult({ id: 1 });
    if (SEQUENCE.test(sql)) return rowsResult({ next_sequence: 2 });
    if (INSERT_SESSION.test(sql)) {
      throw Object.assign(new Error('Duplicate entry'), { errno: 1062 });
    }
    throw new Error(`SQL inesperado: ${sql}`);
  });

  await assert.rejects(
    () => service.createSession({ date: '2026-12-06', name: 'Extra' }),
    isAppError(409, 'CONFLICT'),
  );
});

test('createSession converte deadlock/lock timeout em 409, nunca em 500', async () => {
  for (const errno of [1205, 1213]) {
    const { service } = makeService((sql) => {
      if (USER_LOCK.test(sql)) {
        throw Object.assign(new Error('Lock conflict'), { errno });
      }
      throw new Error(`SQL inesperado: ${sql}`);
    });

    await assert.rejects(
      () => service.createSession({ date: '2026-12-06' }),
      isAppError(409, 'CONCURRENCY_CONFLICT'),
    );
  }
});

test('createSession valida estouro de SMALLINT UNSIGNED na sequência', async () => {
  const { service, calls } = makeService((sql) => {
    if (USER_LOCK.test(sql)) return rowsResult({ id: USER_ID });
    if (DAY_EXISTS.test(sql)) return rowsResult({ id: 1 });
    if (SEQUENCE.test(sql)) return rowsResult({ next_sequence: 65536 });
    throw new Error(`SQL inesperado: ${sql}`);
  });

  await assert.rejects(
    () => service.createSession({ date: '2026-12-06' }),
    isAppError(422, 'BUSINESS_RULE_VIOLATION'),
  );
  assert.equal(calls.some((call) => INSERT_SESSION.test(call.sql)), false);
});

test('createSession falha com 404 quando o usuário não existe', async () => {
  const { service } = makeService((sql) => {
    if (USER_LOCK.test(sql)) return rowsResult();
    throw new Error(`SQL inesperado: ${sql}`);
  });

  await assert.rejects(
    () => service.createSession({ date: '2026-12-06' }),
    isAppError(404, 'NOT_FOUND'),
  );
});

test('getSession agrupa entradas e séries com conclusão derivada', async () => {
  const { service } = makeService((sql) => {
    if (/LIMIT 1/.test(sql)) return rowsResult(sessionRow({ id: 1 }));
    if (/FROM workout_entries e/.test(sql)) {
      return rowsResult(
        entryRow({ id: 10, position: 1 }),
        entryRow({ id: 11, position: 2, exercise_name: 'Remada curvada' }),
      );
    }
    if (/FROM workout_sets s/.test(sql)) {
      return rowsResult(
        setRow({
          id: 100,
          workout_entry_id: 10,
          set_number: 1,
          completed: 1,
          actual_reps: 10,
          actual_weight_kg: '20.00',
          completed_at: '2026-12-06 10:10:00.000',
        }),
        setRow({
          id: 101,
          workout_entry_id: 10,
          set_number: 2,
          completed: 1,
          actual_reps: 8,
          actual_weight_kg: '20.00',
          completed_at: '2026-12-06 10:12:00.000',
        }),
        setRow({ id: 102, workout_entry_id: 11, set_number: 1 }),
      );
    }
    throw new Error(`SQL inesperado: ${sql}`);
  });

  const session = await service.getSession(1);

  assert.equal(session.entries.length, 2);
  assert.equal(session.entries[0].sets.length, 2);
  assert.equal(session.entries[0].completion.allCompleted, true);
  assert.equal(session.entries[0].completion.volumeKg, 360);
  assert.equal(session.entries[1].completion.allCompleted, false);
});

test('updateSession rejeita transição de status inválida (422)', async () => {
  const { service, calls } = makeService((sql) => {
    if (LOCK_SESSION.test(sql)) return rowsResult(sessionRow({ id: 1, status: 'planned' }));
    throw new Error(`SQL inesperado: ${sql}`);
  });

  await assert.rejects(
    () => service.updateSession(1, { status: 'finished' }),
    isAppError(422, 'BUSINESS_RULE_VIOLATION'),
  );
  assert.equal(calls.some((call) => UPDATE_SESSION.test(call.sql)), false);
});

test('updateSession bloqueia status de execução mesmo em transição válida', async () => {
  const { service, calls } = makeService((sql) => {
    if (LOCK_SESSION.test(sql)) return rowsResult(sessionRow({ id: 1, status: 'planned' }));
    throw new Error(`SQL inesperado: ${sql}`);
  });

  await assert.rejects(
    () => service.updateSession(1, { status: 'in_progress' }),
    isAppError(422, 'BUSINESS_RULE_VIOLATION'),
  );
  assert.equal(calls.some((call) => UPDATE_SESSION.test(call.sql)), false);
});

test('updateSession preserva edição de nome/observações sem status', async () => {
  const { service, calls } = makeService((sql) => {
    if (LOCK_SESSION.test(sql)) return rowsResult(sessionRow({ id: 1, status: 'planned' }));
    if (UPDATE_SESSION.test(sql)) return [{ affectedRows: 1 }, []];
    if (LOAD_SESSION.test(sql)) {
      return rowsResult(sessionRow({ id: 1, status: 'planned', name: 'Peito', notes: 'de leve' }));
    }
    throw new Error(`SQL inesperado: ${sql}`);
  });

  const session = await service.updateSession(1, { name: '  Peito  ', notes: '  de leve  ' });

  assert.equal(session.name, 'Peito');
  assert.equal(session.notes, 'de leve');

  const update = calls.find((call) => UPDATE_SESSION.test(call.sql));
  assert.match(update.sql, /name = \?/);
  assert.match(update.sql, /notes = \?/);
  assert.equal(/status = \?/.test(update.sql), false);
  assert.equal(/started_at|finished_at|duration_seconds/.test(update.sql), false);
});

test('updateSession permite cancelar sessão planejada', async () => {
  const { service, calls } = makeService((sql) => {
    if (LOCK_SESSION.test(sql)) return rowsResult(sessionRow({ id: 1, status: 'planned' }));
    if (UPDATE_SESSION.test(sql)) return [{ affectedRows: 1 }, []];
    if (LOAD_SESSION.test(sql)) return rowsResult(sessionRow({ id: 1, status: 'canceled' }));
    throw new Error(`SQL inesperado: ${sql}`);
  });

  const session = await service.updateSession(1, { status: 'canceled' });

  assert.equal(session.status, 'canceled');
  const update = calls.find((call) => UPDATE_SESSION.test(call.sql));
  assert.ok(update.params.includes('canceled'));
  assert.equal(/started_at|finished_at|duration_seconds/.test(update.sql), false);
});

test('updateSession retorna null quando a sessão não pertence ao usuário', async () => {
  const { service } = makeService(() => rowsResult());
  assert.equal(await service.updateSession(99, { name: 'X' }), null);
});

test('deleteSession remove a sessão e devolve o snapshot anterior', async () => {
  const { service, calls } = makeService((sql) => {
    if (LOCK_SESSION.test(sql)) return rowsResult(sessionRow({ id: 3 }));
    if (DELETE_SESSION.test(sql)) return [{ affectedRows: 1 }, []];
    throw new Error(`SQL inesperado: ${sql}`);
  });

  const removed = await service.deleteSession(3);

  assert.equal(removed.id, 3);
  const deletion = calls.find((call) => DELETE_SESSION.test(call.sql));
  assert.deepEqual(deletion.params, [3, USER_ID]);
});

test('deleteSession bloqueia sessão finalizada até a política de exclusão', async () => {
  const { service, calls } = makeService((sql) => {
    if (LOCK_SESSION.test(sql)) return rowsResult(sessionRow({ id: 3, status: 'finished' }));
    throw new Error(`SQL inesperado: ${sql}`);
  });

  await assert.rejects(
    () => service.deleteSession(3),
    isAppError(422, 'BUSINESS_RULE_VIOLATION'),
  );
  assert.equal(calls.some((call) => DELETE_SESSION.test(call.sql)), false);
});
