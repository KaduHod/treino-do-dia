import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createEntryService } from '../services/entryService.js';
import { createFakeDb, rowsResult } from './support/fakeDb.js';
import { USER_ID, entryRow, sessionRow } from './support/fixtures.js';

const CATALOG_EXERCISE = { id: 12, name: 'Supino reto' };

const OWNED_SESSION = /SELECT id, status FROM workouts WHERE id = \? AND user_id = \?/;
const LOCK_SESSION = /FROM workouts w WHERE w\.id = \? AND w\.user_id = \? FOR UPDATE/;
const MAX_POSITION = /MAX\(position\)/;
const INSERT_ENTRY = /INSERT INTO workout_entries/;
const ENTRY_LOCATION = /SELECT e\.id, e\.workout_id\s+FROM workout_entries e/;
const LOCK_ENTRY = /SELECT id, workout_id FROM workout_entries/;
const LIST_ENTRIES = /WHERE e\.workout_id = \?/;
const LOAD_ENTRY = /FROM workout_entries e/;
const UPDATE_ENTRY = /UPDATE workout_entries/;
const DELETE_ENTRY = /DELETE FROM workout_entries/;

function makeService(resolver, { catalog } = {}) {
  const fake = createFakeDb(resolver);
  const hits = [];
  const defaultCatalog = {
    getCachedExercise(exerciseId) {
      hits.push(['cache', exerciseId]);
      return null;
    },
    async getExercise(exerciseId) {
      hits.push(['fetch', exerciseId]);
      return { ...CATALOG_EXERCISE, id: exerciseId };
    },
  };
  const service = createEntryService({
    withTransaction: fake.withTransaction,
    queryRunner: fake.queryRunner,
    userId: USER_ID,
    catalog: catalog ?? defaultCatalog,
  });
  return { service, calls: fake.calls, hits };
}

const isAppError = (status, code) => (error) =>
  error instanceof Error && error.status === status && (!code || error.code === code);

function addEntryResolver(overrides = {}) {
  return (sql) => {
    if (overrides.handler) {
      const result = overrides.handler(sql);
      if (result !== undefined) return result;
    }
    if (LOCK_SESSION.test(sql)) return rowsResult(sessionRow({ id: 1 }));
    if (MAX_POSITION.test(sql)) return rowsResult({ next_position: 3 });
    if (INSERT_ENTRY.test(sql)) return [{ insertId: 44 }, []];
    if (LOAD_ENTRY.test(sql)) return rowsResult(entryRow({ id: 44, exercise_id: 12, position: 3 }));
    throw new Error(`SQL inesperado: ${sql}`);
  };
}

test('addEntry obtém o snapshot do catálogo e ignora o nome do navegador', async () => {
  const { service, calls, hits } = makeService(addEntryResolver());

  const entry = await service.addEntry(1, {
    exerciseId: 12,
    exerciseName: 'Nome arbitrário do navegador',
    notes: '  leve  ',
  });

  assert.equal(entry.id, 44);
  assert.equal(entry.position, 3);
  assert.equal(entry.date, '2026-12-06', 'evento de entrada carrega a data real da sessão');
  assert.deepEqual(hits, [['cache', 12], ['fetch', 12]]);

  const insert = calls.find((call) => INSERT_ENTRY.test(call.sql));
  assert.deepEqual(insert.params, [1, 12, 'Supino reto', 3, 'leve']);
  assert.equal(/\bdone\b|\breps\b|\bweight_kg\b/.test(insert.sql), false);
});

test('addEntry usa o nome do cache sem consultar a API', async () => {
  const catalog = {
    getCachedExercise: () => ({ id: 12, name: 'Supino inclinado' }),
    getExercise: async () => {
      throw new Error('não deveria consultar a API');
    },
  };

  const { service, calls } = makeService(addEntryResolver(), { catalog });
  await service.addEntry(1, { exerciseId: 12 });

  const insert = calls.find((call) => INSERT_ENTRY.test(call.sql));
  assert.equal(insert.params[2], 'Supino inclinado');
});

test('addEntry valida o catálogo ANTES de abrir a transação MySQL', async () => {
  const events = [];
  const fake = createFakeDb(addEntryResolver());
  const service = createEntryService({
    withTransaction: async (task) => {
      events.push('tx');
      return task(fake.connection);
    },
    queryRunner: fake.queryRunner,
    userId: USER_ID,
    catalog: {
      getCachedExercise: () => null,
      async getExercise() {
        events.push('catalog');
        await new Promise((resolve) => setTimeout(resolve, 1));
        return CATALOG_EXERCISE;
      },
    },
  });

  await service.addEntry(1, { exerciseId: 12 });

  assert.deepEqual(events, ['catalog', 'tx']);
});

test('addEntry recusa exercício inexistente no catálogo (404) sem tocar no banco', async () => {
  const { service, calls } = makeService(
    () => {
      throw new Error('não deveria consultar o banco');
    },
    {
      catalog: {
        getCachedExercise: () => null,
        async getExercise() {
          throw Object.assign(new Error('Exercício não encontrado na API.'), { status: 404 });
        },
      },
    },
  );

  await assert.rejects(
    () => service.addEntry(1, { exerciseId: 999 }),
    isAppError(404, 'NOT_FOUND'),
  );
  assert.equal(calls.length, 0);
});

test('addEntry traduz API fora do ar em 502 sem tocar no banco', async () => {
  const { service, calls } = makeService(
    () => {
      throw new Error('não deveria consultar o banco');
    },
    {
      catalog: {
        getCachedExercise: () => null,
        async getExercise() {
          throw new Error('connect ECONNREFUSED');
        },
      },
    },
  );

  await assert.rejects(
    () => service.addEntry(1, { exerciseId: 12 }),
    isAppError(502, 'CATALOG_UNAVAILABLE'),
  );
  assert.equal(calls.length, 0);
});

test('addEntry valida exerciseId antes do catálogo e do banco', async () => {
  const { service, calls, hits } = makeService(
    () => {
      throw new Error('não deveria consultar o banco');
    },
    {
      catalog: {
        getCachedExercise: () => {
          throw new Error('não deveria consultar o catálogo');
        },
        getExercise: async () => {
          throw new Error('não deveria consultar o catálogo');
        },
      },
    },
  );

  await assert.rejects(() => service.addEntry(1, { exerciseId: 0 }), isAppError(400));
  assert.equal(calls.length, 0);
  assert.deepEqual(hits, []);
});

test('addEntry valida estouro de SMALLINT UNSIGNED na position', async () => {
  const { service, calls } = makeService(
    addEntryResolver({
      handler(sql) {
        if (MAX_POSITION.test(sql)) return rowsResult({ next_position: 65536 });
        return undefined;
      },
    }),
  );

  await assert.rejects(
    () => service.addEntry(1, { exerciseId: 12 }),
    isAppError(422, 'BUSINESS_RULE_VIOLATION'),
  );
  assert.equal(calls.some((call) => INSERT_ENTRY.test(call.sql)), false);
});

test('addEntry falha com 404 quando a sessão não é do usuário', async () => {
  const { service } = makeService((sql) => {
    if (LOCK_SESSION.test(sql)) return rowsResult();
    throw new Error(`SQL inesperado: ${sql}`);
  });

  await assert.rejects(
    () => service.addEntry(1, { exerciseId: 12 }),
    isAppError(404, 'NOT_FOUND'),
  );
});

test('addEntry traduz conflito de posição (1062) em 409', async () => {
  const { service } = makeService(
    addEntryResolver({
      handler(sql) {
        if (INSERT_ENTRY.test(sql)) {
          throw Object.assign(new Error('Duplicate entry'), { errno: 1062 });
        }
        return undefined;
      },
    }),
  );

  await assert.rejects(
    () => service.addEntry(1, { exerciseId: 12 }),
    isAppError(409, 'CONFLICT'),
  );
});

test('listEntries diferencia sessão inexistente (null) de sessão vazia ([])', async () => {
  const missing = makeService((sql) => {
    if (OWNED_SESSION.test(sql)) return rowsResult();
    throw new Error(`SQL inesperado: ${sql}`);
  });
  assert.equal(await missing.service.listEntries(1), null);

  const empty = makeService((sql) => {
    if (OWNED_SESSION.test(sql)) return rowsResult({ id: 1, status: 'planned' });
    if (LIST_ENTRIES.test(sql)) return rowsResult();
    throw new Error(`SQL inesperado: ${sql}`);
  });
  assert.deepEqual(await empty.service.listEntries(1), []);
});

test('getEntry devolve null quando a entrada não pertence ao usuário', async () => {
  const { service } = makeService(() => rowsResult());
  assert.equal(await service.getEntry(10), null);
});

test('updateEntry aceita reenvio do mesmo snapshot e ignora undefined', async () => {
  const { service, calls } = makeService((sql) => {
    if (ENTRY_LOCATION.test(sql)) return rowsResult({ id: 10, workout_id: 1 });
    if (LOCK_SESSION.test(sql)) return rowsResult(sessionRow({ id: 1 }));
    if (LOCK_ENTRY.test(sql)) return rowsResult({ id: 10, workout_id: 1 });
    if (UPDATE_ENTRY.test(sql)) return [{ affectedRows: 1 }, []];
    if (LOAD_ENTRY.test(sql)) return rowsResult(entryRow({ id: 10, notes: 'ok' }));
    throw new Error(`SQL inesperado: ${sql}`);
  });

  const updated = await service.updateEntry(10, {
    notes: 'ok',
    exerciseName: 'Supino reto',
  });
  assert.equal(updated.notes, 'ok');
  assert.ok(calls.some((call) => UPDATE_ENTRY.test(call.sql)));

  const ignored = makeService((sql) => {
    if (ENTRY_LOCATION.test(sql)) return rowsResult({ id: 10, workout_id: 1 });
    if (LOCK_SESSION.test(sql)) return rowsResult(sessionRow({ id: 1 }));
    if (LOCK_ENTRY.test(sql)) return rowsResult({ id: 10, workout_id: 1 });
    if (LOAD_ENTRY.test(sql)) return rowsResult(entryRow({ id: 10 }));
    throw new Error(`SQL inesperado: ${sql}`);
  });
  // `exerciseName: undefined` não é tratado como tentativa de renomear.
  const untouched = await ignored.service.updateEntry(10, { exerciseName: undefined });
  assert.equal(untouched.id, 10);
  assert.equal(ignored.calls.some((call) => UPDATE_ENTRY.test(call.sql)), false);
});

test('removeEntry apaga apenas a entrada, nunca a sessão', async () => {
  const { service, calls } = makeService((sql) => {
    if (ENTRY_LOCATION.test(sql)) return rowsResult({ id: 10, workout_id: 1 });
    if (LOCK_SESSION.test(sql)) return rowsResult(sessionRow({ id: 1 }));
    if (LOCK_ENTRY.test(sql)) return rowsResult({ id: 10, workout_id: 1 });
    if (DELETE_ENTRY.test(sql)) return [{ affectedRows: 1 }, []];
    if (LOAD_ENTRY.test(sql)) return rowsResult(entryRow({ id: 10 }));
    throw new Error(`SQL inesperado: ${sql}`);
  });

  const removed = await service.removeEntry(10);

  assert.equal(removed.id, 10);
  assert.equal(calls.some((call) => DELETE_ENTRY.test(call.sql)), true);
  assert.equal(calls.some((call) => /DELETE FROM workouts/.test(call.sql)), false);
});

test('updateEntry atualiza somente notes e trava a cadeia workouts → entry', async () => {
  const { service, calls } = makeService((sql) => {
    if (ENTRY_LOCATION.test(sql)) return rowsResult({ id: 10, workout_id: 1 });
    if (LOCK_SESSION.test(sql)) return rowsResult(sessionRow({ id: 1 }));
    if (LOCK_ENTRY.test(sql)) return rowsResult({ id: 10, workout_id: 1 });
    if (UPDATE_ENTRY.test(sql)) return [{ affectedRows: 1 }, []];
    if (LOAD_ENTRY.test(sql)) return rowsResult(entryRow({ id: 10, notes: 'ok' }));
    throw new Error(`SQL inesperado: ${sql}`);
  });

  const updated = await service.updateEntry(10, { notes: '  ok  ' });

  assert.equal(updated.notes, 'ok');
  const update = calls.find((call) => UPDATE_ENTRY.test(call.sql));
  assert.match(update.sql, /notes = \?/);
  assert.equal(/exercise_name = \?/.test(update.sql), false);
  // Correções de registro não tocam timestamps de execução da sessão.
  assert.equal(/started_at|finished_at|paused_at|duration_seconds/.test(update.sql), false);

  const locationIndex = calls.findIndex((call) => ENTRY_LOCATION.test(call.sql));
  const sessionLockIndex = calls.findIndex((call) => LOCK_SESSION.test(call.sql));
  const entryLockIndex = calls.findIndex((call) => LOCK_ENTRY.test(call.sql));
  assert.ok(locationIndex < sessionLockIndex && sessionLockIndex < entryLockIndex);
});

test('updateEntry recusa alterar o nome do exercício (snapshot do catálogo)', async () => {
  const { service, calls } = makeService((sql) => {
    if (ENTRY_LOCATION.test(sql)) return rowsResult({ id: 10, workout_id: 1 });
    if (LOCK_SESSION.test(sql)) return rowsResult(sessionRow({ id: 1 }));
    if (LOCK_ENTRY.test(sql)) return rowsResult({ id: 10, workout_id: 1 });
    if (UPDATE_ENTRY.test(sql)) return [{ affectedRows: 1 }, []];
    if (LOAD_ENTRY.test(sql)) return rowsResult(entryRow({ id: 10, exercise_name: 'Supino reto' }));
    throw new Error(`SQL inesperado: ${sql}`);
  });

  await assert.rejects(
    () => service.updateEntry(10, { exerciseName: 'Nome inventado' }),
    isAppError(400, 'VALIDATION_ERROR'),
  );
  assert.equal(calls.some((call) => UPDATE_ENTRY.test(call.sql)), false);
});
