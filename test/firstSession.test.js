import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createEntryService } from '../services/entryService.js';
import { createFakeDb, rowsResult } from './support/fakeDb.js';
import { USER_ID, entryRow, sessionRow } from './support/fixtures.js';

const USER_LOCK = /FROM users WHERE id = \? FOR UPDATE/;
const EMPTY_DAY = /SELECT id\s+FROM workouts\s+WHERE user_id = \? AND workout_date = \?\s+LIMIT 1/;
const SEQUENCE = /MAX\(sequence_in_day\)/;
const INSERT_SESSION = /INSERT INTO workouts/;
const INSERT_ENTRY = /INSERT INTO workout_entries/;
const LOAD_SESSION = /SELECT .*FROM workouts w WHERE w\.id = \? AND w\.user_id = \? LIMIT 1/s;
const LOAD_ENTRY = /FROM workout_entries e\s+JOIN workouts w ON w\.id = e\.workout_id AND w\.user_id = \?/;

const isAppError = (status, code) => (error) =>
  error instanceof Error && error.status === status && (!code || error.code === code);

function catalog(overrides = {}) {
  const hits = [];
  return {
    hits,
    getCachedExercise() {
      hits.push(['cache']);
      return null;
    },
    async getExercise(exerciseId) {
      hits.push(['fetch', exerciseId]);
      return { id: exerciseId, name: 'Supino reto' };
    },
    ...overrides,
  };
}

function firstSessionResolver(overrides = {}) {
  return (sql) => {
    if (overrides.handler) {
      const result = overrides.handler(sql);
      if (result !== undefined) return result;
    }
    if (USER_LOCK.test(sql)) return rowsResult({ id: USER_ID });
    if (EMPTY_DAY.test(sql)) return rowsResult();
    if (SEQUENCE.test(sql)) return rowsResult({ next_sequence: 1 });
    if (INSERT_SESSION.test(sql)) return [{ insertId: 50 }, []];
    if (INSERT_ENTRY.test(sql)) return [{ insertId: 70 }, []];
    if (LOAD_SESSION.test(sql)) return rowsResult(sessionRow({ id: 50, name: 'Extra', notes: 'leve' }));
    if (LOAD_ENTRY.test(sql)) return rowsResult(entryRow({ id: 70, workout_id: 50, position: 1 }));
    throw new Error(`SQL inesperado: ${sql}`);
  };
}

test('createSessionWithEntry valida o catálogo antes da transação e grava sessão+entrada juntas', async () => {
  let transactionStarted = false;
  const catalogImpl = catalog({
    async getExercise(exerciseId) {
      assert.equal(transactionStarted, false, 'catálogo deve ser consultado antes da transação');
      return { id: exerciseId, name: 'Supino reto' };
    },
  });
  const fake = createFakeDb(firstSessionResolver());
  const service = createEntryService({
    withTransaction: async (task) => {
      transactionStarted = true;
      return task(fake.connection);
    },
    queryRunner: fake.queryRunner,
    userId: USER_ID,
    catalog: catalogImpl,
  });

  const result = await service.createSessionWithEntry({
    date: '2026-12-06',
    name: 'Extra',
    notes: 'leve',
    exerciseId: 12,
  });

  assert.equal(result.session.id, 50);
  assert.equal(result.session.date, '2026-12-06');
  assert.equal(result.entry.id, 70);
  assert.equal(result.entry.position, 1);
  assert.equal(result.entry.date, '2026-12-06');

  const index = (regex) => fake.calls.findIndex((call) => regex.test(call.sql));
  assert.ok(index(USER_LOCK) >= 0, 'trava o usuário');
  assert.ok(index(SEQUENCE) > index(USER_LOCK), 'sequence após o lock do usuário');
  assert.ok(index(INSERT_SESSION) > index(SEQUENCE));
  assert.ok(index(INSERT_ENTRY) > index(INSERT_SESSION), 'entrada na mesma transação, após a sessão');

  const sessionInsert = fake.calls.find((call) => INSERT_SESSION.test(call.sql));
  assert.deepEqual(sessionInsert.params, [USER_ID, '2026-12-06', 1, 'Extra', 'planned', 'leve']);
  const entryInsert = fake.calls.find((call) => INSERT_ENTRY.test(call.sql));
  assert.deepEqual(entryInsert.params, [50, 12, 'Supino reto', 1, null]);
  // Compatível com o schema pós-1003: `position` é obrigatória e os agregados
  // legados (reps/weight_kg/done) ficam com seus defaults até a contração 2001.
  assert.match(entryInsert.sql, /position/);
  assert.equal(/\breps\b|\bweight_kg\b|\bdone\b/.test(entryInsert.sql), false);
  assert.equal(/\breps\b|\bweight_kg\b|\bdone\b/.test(sessionInsert.sql), false);
});

test('catálogo inexistente (404) não abre transação nem cria sessão órfã', async () => {
  const catalogImpl = catalog({
    async getExercise() {
      throw Object.assign(new Error('não encontrado'), { status: 404 });
    },
  });
  const fake = createFakeDb(firstSessionResolver());
  const service = createEntryService({
    withTransaction: fake.withTransaction,
    queryRunner: fake.queryRunner,
    userId: USER_ID,
    catalog: catalogImpl,
  });

  await assert.rejects(
    () => service.createSessionWithEntry({ date: '2026-12-06', exerciseId: 999 }),
    isAppError(404, 'NOT_FOUND'),
  );
  assert.equal(fake.calls.length, 0);
});

test('catálogo indisponível vira 502 sem tocar no banco', async () => {
  const catalogImpl = catalog({
    async getExercise() {
      throw new Error('timeout');
    },
  });
  const fake = createFakeDb(firstSessionResolver());
  const service = createEntryService({
    withTransaction: fake.withTransaction,
    queryRunner: fake.queryRunner,
    userId: USER_ID,
    catalog: catalogImpl,
  });

  await assert.rejects(
    () => service.createSessionWithEntry({ date: '2026-12-06', exerciseId: 12 }),
    isAppError(502, 'CATALOG_UNAVAILABLE'),
  );
  assert.equal(fake.calls.length, 0);
});

test('status de execução é recusado antes do catálogo e do banco', async () => {
  const catalogImpl = catalog();
  const fake = createFakeDb(firstSessionResolver());
  const service = createEntryService({
    withTransaction: fake.withTransaction,
    queryRunner: fake.queryRunner,
    userId: USER_ID,
    catalog: catalogImpl,
  });

  for (const status of ['in_progress', 'paused', 'finished', 'canceled']) {
    await assert.rejects(
      () => service.createSessionWithEntry({ date: '2026-12-06', exerciseId: 12, status }),
      isAppError(400, 'VALIDATION_ERROR'),
    );
  }
  assert.equal(catalogImpl.hits.length, 0);
  assert.equal(fake.calls.length, 0);
});

test('duas requisições concorrentes que começaram com dia vazio: só uma cria sessão+entrada', async () => {
  const state = {
    sessions: [],
    entries: [],
    nextSession: 50,
    nextEntry: 70,
    activeTransactions: 0,
    maxActiveTransactions: 0,
  };

  // Fila do "lock do usuário": a segunda transação só entra depois da primeira.
  let lockTail = Promise.resolve();
  function acquireUserLock() {
    let release;
    const current = new Promise((resolve) => { release = resolve; });
    const wait = lockTail;
    lockTail = current;
    return wait.then(() => release);
  }

  const connection = {
    async execute(sql, params = []) {
      if (USER_LOCK.test(sql)) return rowsResult({ id: USER_ID });
      if (EMPTY_DAY.test(sql)) return rowsResult(...state.sessions);
      if (SEQUENCE.test(sql)) return rowsResult({ next_sequence: state.sessions.length + 1 });
      if (INSERT_SESSION.test(sql)) {
        const id = state.nextSession++;
        state.sessions.push({
          id,
          user_id: USER_ID,
          workout_date: params[1],
          sequence_in_day: params[2],
        });
        return [{ insertId: id }, []];
      }
      if (INSERT_ENTRY.test(sql)) {
        const id = state.nextEntry++;
        state.entries.push({
          id,
          workout_id: params[0],
          exercise_id: params[1],
          exercise_name: params[2],
          position: params[3],
        });
        return [{ insertId: id }, []];
      }
      if (LOAD_SESSION.test(sql)) {
        const row = state.sessions.find((session) => session.id === params[0]);
        return rowsResult(row ? sessionRow(row) : null);
      }
      if (LOAD_ENTRY.test(sql)) {
        const row = state.entries.find((entry) => entry.id === params[1]);
        return rowsResult(row ? entryRow(row) : null);
      }
      throw new Error(`SQL inesperado: ${sql}`);
    },
  };

  let catalogArrivals = 0;
  let releaseCatalog;
  const bothCatalogStarted = new Promise((resolve) => { releaseCatalog = resolve; });
  const catalogImpl = {
    getCachedExercise: () => null,
    async getExercise(exerciseId) {
      catalogArrivals += 1;
      if (catalogArrivals === 2) releaseCatalog();
      // Garante que as duas requisições já passaram pela decisão inicial de
      // "dia vazio" antes de disputar o lock.
      await bothCatalogStarted;
      return { id: exerciseId, name: 'Supino reto' };
    },
  };

  const service = createEntryService({
    withTransaction: async (task) => {
      const release = await acquireUserLock();
      state.activeTransactions += 1;
      state.maxActiveTransactions = Math.max(state.maxActiveTransactions, state.activeTransactions);
      try {
        return await task(connection);
      } finally {
        state.activeTransactions -= 1;
        release();
      }
    },
    queryRunner: () => connection,
    userId: USER_ID,
    catalog: catalogImpl,
  });

  const results = await Promise.allSettled([
    service.createSessionWithEntry({ date: '2026-12-06', exerciseId: 12 }),
    service.createSessionWithEntry({ date: '2026-12-06', exerciseId: 13 }),
  ]);

  const fulfilled = results.filter((result) => result.status === 'fulfilled');
  const rejected = results.filter((result) => result.status === 'rejected');
  assert.equal(fulfilled.length, 1);
  assert.equal(rejected.length, 1);
  assert.equal(rejected[0].reason.status, 409);
  assert.equal(rejected[0].reason.code, 'FIRST_SESSION_ALREADY_EXISTS');
  assert.equal(state.sessions.length, 1, 'não pode existir segunda sessão no dia');
  assert.equal(state.entries.length, 1, 'o exercício da requisição perdedora não pode ser anexado');
  assert.equal(state.entries[0].workout_id, state.sessions[0].id);
  assert.equal(state.maxActiveTransactions, 1, 'o lock do usuário serializa as transações');
});

test('falha no INSERT da entrada não confirma a transação (sem sessão órfã)', async () => {
  let committed = false;
  const fake = createFakeDb(firstSessionResolver({
    handler(sql) {
      if (INSERT_ENTRY.test(sql)) throw Object.assign(new Error('falha na entrada'), { errno: 1205 });
      return undefined;
    },
  }));
  const service = createEntryService({
    withTransaction: async (task) => {
      try {
        const result = await task(fake.connection);
        committed = true;
        return result;
      } catch (error) {
        committed = false;
        throw error;
      }
    },
    queryRunner: fake.queryRunner,
    userId: USER_ID,
    catalog: catalog(),
  });

  await assert.rejects(
    () => service.createSessionWithEntry({ date: '2026-12-06', exerciseId: 12 }),
    isAppError(409, 'CONCURRENCY_CONFLICT'),
  );
  assert.equal(committed, false);
  assert.equal(fake.calls.some((call) => INSERT_SESSION.test(call.sql)), true);
  assert.equal(fake.calls.some((call) => INSERT_ENTRY.test(call.sql)), true);
});

