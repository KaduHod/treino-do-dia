/**
 * Testes do serviço de execução (Fase 5B.1) com duplos de banco.
 *
 * Verificam o contrato transacional: ordem canônica de locks (users → workouts),
 * escrita de timestamps vindos do relógio injetado, acúmulo de pausas, duração
 * congelada ao finalizar, idempotência, 409 de sessão concorrente e tradução de
 * erros de concorrência do MySQL.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createExecutionService } from '../services/executionService.js';
import { createFakeDb, headerResult, rowsResult } from './support/fakeDb.js';
import { USER_ID, sessionRow } from './support/fixtures.js';

const NOW = new Date('2026-12-06T12:00:00.000Z');
const at = (offsetSeconds) => new Date(NOW.getTime() + offsetSeconds * 1000).toISOString();
/** Formato que o mysql2 devolve com `dateStrings` (UTC, sem fuso). */
const mysqlAt = (offsetSeconds) => at(offsetSeconds).replace('T', ' ').replace('Z', '');

const USER_LOCK = /FROM users WHERE id = \? FOR UPDATE/;
const LOCK_SESSION = /FROM workouts w WHERE w\.id = \? AND w\.user_id = \? FOR UPDATE/;
const LOAD_SESSION = /FROM workouts w WHERE w\.id = \? AND w\.user_id = \? LIMIT 1/;
const OTHER_ACTIVE = /FROM workouts\s+WHERE active_user_id = \? AND id <> \?/;
const ACTIVE_ID = /^SELECT id FROM workouts WHERE active_user_id = \? LIMIT 1$/;
const CURRENT = /w\.status IN \('in_progress', 'paused'\)/;
const UPDATE = /^UPDATE workouts/;

const rejects = (status, code) => (error) =>
  error instanceof Error && error.status === status && (!code || error.code === code);

function harness({
  before = null,
  after = null,
  otherActiveId = null,
  activeId = null,
  currentRows = [],
  updateError = null,
  userMissing = false,
} = {}) {
  const updates = [];
  const db = createFakeDb((sql, params) => {
    if (USER_LOCK.test(sql)) return rowsResult(...(userMissing ? [] : [{ id: USER_ID }]));
    if (OTHER_ACTIVE.test(sql)) return rowsResult(...(otherActiveId ? [{ id: otherActiveId }] : []));
    if (LOCK_SESSION.test(sql)) return rowsResult(...(before ? [before] : []));
    if (ACTIVE_ID.test(sql)) return rowsResult(...(activeId ? [{ id: activeId }] : []));
    if (CURRENT.test(sql)) return rowsResult(...currentRows);
    if (UPDATE.test(sql)) {
      if (updateError) throw updateError;
      updates.push({ sql, params });
      return headerResult(0, 1);
    }
    if (LOAD_SESSION.test(sql)) {
      // Reload dentro da transação exige a linha "depois" (evita teste falso-verde).
      const insideTransition = db.calls.some((call) => LOCK_SESSION.test(call.sql));
      if (insideTransition && !after) throw new Error('reload inesperado: falta a linha "after"');
      return rowsResult(...(after ? [after] : []));
    }
    throw new Error(`SQL inesperado: ${sql.replace(/\s+/g, ' ')}`);
  });

  const service = createExecutionService({
    withTransaction: db.withTransaction,
    queryRunner: db.queryRunner,
    userId: USER_ID,
    now: () => NOW,
  });

  return { service, calls: db.calls, updates };
}

const planned = (overrides = {}) => sessionRow({ id: 1, status: 'planned', ...overrides });
const running = (overrides = {}) =>
  sessionRow({ id: 1, status: 'in_progress', started_at: mysqlAt(-90), ...overrides });

// ---- start ---------------------------------------------------------------

test('start grava started_at com o relógio do servidor e trava usuário antes da sessão', async () => {
  const { service, calls, updates } = harness({
    before: planned(),
    after: running({ started_at: mysqlAt(0) }),
  });

  const result = await service.start('1');

  assert.equal(updates.length, 1);
  assert.match(updates[0].sql, /started_at = COALESCE\(started_at, \?\)/);
  assert.match(updates[0].sql, /paused_at = NULL/);
  assert.match(updates[0].sql, /finished_at = NULL/);
  assert.deepEqual(updates[0].params, ['in_progress', NOW, 1, USER_ID]);

  assert.match(calls[0].sql, USER_LOCK, 'users é travado primeiro (ordem canônica)');
  assert.match(calls[1].sql, LOCK_SESSION, 'workouts vem depois de users');
  assert.match(calls[2].sql, OTHER_ACTIVE, 'checagem de sessão concorrente na transação');

  assert.equal(result.status, 'in_progress');
  assert.equal(result.changed, true);
  assert.equal(result.sessionId, 1);
  assert.equal(result.startedAt, at(0));
});

test('start é idempotente quando a sessão já está em andamento', async () => {
  const { service, calls, updates } = harness({ before: running() });

  const result = await service.start('1');

  assert.equal(updates.length, 0, 'nenhum timestamp é reescrito');
  assert.equal(result.changed, false);
  assert.equal(result.status, 'in_progress');
  assert.equal(result.effectiveSeconds, 90);
  assert.equal(calls.some((call) => OTHER_ACTIVE.test(call.sql)), false, 'nem checa conflito');
});

test('start recusa 409 SESSION_ALREADY_ACTIVE informando a sessão em andamento', async () => {
  const { service, updates } = harness({ before: planned(), otherActiveId: 99 });

  await assert.rejects(service.start('1'), (error) => {
    assert.ok(rejects(409, 'SESSION_ALREADY_ACTIVE')(error));
    assert.deepEqual(error.details, { sessionId: 1, activeSessionId: 99 });
    return true;
  });
  assert.equal(updates.length, 0);
});

test('start em sessão finalizada responde 422 sem escrever', async () => {
  const { service, updates } = harness({
    before: sessionRow({ id: 1, status: 'finished', duration_seconds: 600 }),
  });

  await assert.rejects(service.start('1'), /finalizada/);
  assert.equal(updates.length, 0);
});

// ---- pause ---------------------------------------------------------------

test('pause marca paused_at com o instante do servidor', async () => {
  const { service, updates } = harness({
    before: running(),
    after: sessionRow({ id: 1, status: 'paused', started_at: mysqlAt(-90), paused_at: mysqlAt(0) }),
  });

  const result = await service.pause('1');

  assert.equal(updates.length, 1);
  assert.match(updates[0].sql, /status = \?, paused_at = \?/);
  assert.deepEqual(updates[0].params, ['paused', NOW, 1, USER_ID]);
  assert.equal(result.status, 'paused');
  assert.equal(result.isPaused, true);
  assert.equal(result.pausedAt, at(0));
  assert.equal(result.changed, true);
});

test('pause repetido é idempotente', async () => {
  const { service, updates } = harness({
    before: sessionRow({ id: 1, status: 'paused', started_at: mysqlAt(-90), paused_at: mysqlAt(-10) }),
  });

  const result = await service.pause('1');

  assert.equal(updates.length, 0);
  assert.equal(result.changed, false);
  assert.equal(result.effectiveSeconds, 80, 'pausa corrente continua descontando');
});

test('pause antes de iniciar responde 422', async () => {
  const { service, updates } = harness({ before: planned() });

  await assert.rejects(service.pause('1'), /Inicie o treino/);
  assert.equal(updates.length, 0);
});


// ---- resume --------------------------------------------------------------

test('resume acumula a pausa em paused_seconds e reabre o cronômetro', async () => {
  const { service, updates } = harness({
    before: sessionRow({
      id: 1,
      status: 'paused',
      started_at: mysqlAt(-90),
      paused_at: mysqlAt(-30),
      paused_seconds: 10,
    }),
    after: sessionRow({
      id: 1,
      status: 'in_progress',
      started_at: mysqlAt(-90),
      paused_at: null,
      paused_seconds: 40,
    }),
  });

  const result = await service.resume('1');

  assert.equal(updates.length, 1);
  assert.match(updates[0].sql, /paused_at = NULL/);
  assert.match(updates[0].sql, /paused_seconds = \?/);
  assert.deepEqual(updates[0].params, ['in_progress', 40, 1, USER_ID]);
  assert.equal(result.status, 'in_progress');
  assert.equal(result.pausedSeconds, 40);
  assert.equal(result.pausedAt, null);
  assert.equal(result.changed, true);
});

test('resume soma à base persistida (várias pausas não zeram o acumulado)', async () => {
  const { service, updates } = harness({
    before: sessionRow({
      id: 1,
      status: 'paused',
      started_at: mysqlAt(-600),
      paused_at: mysqlAt(-5),
      paused_seconds: 100,
    }),
    after: sessionRow({ id: 1, status: 'in_progress', started_at: mysqlAt(-600), paused_seconds: 105 }),
  });

  await service.resume('1');

  assert.equal(updates[0].params[1], 105);
});

test('resume em sessão já em andamento é idempotente', async () => {
  const { service, updates } = harness({ before: running() });

  const result = await service.resume('1');

  assert.equal(updates.length, 0);
  assert.equal(result.changed, false);
});

// ---- finish --------------------------------------------------------------

test('finish a partir de pausa acumula a pausa aberta e congela a duração', async () => {
  const { service, updates } = harness({
    before: sessionRow({
      id: 1,
      status: 'paused',
      started_at: mysqlAt(-600),
      paused_at: mysqlAt(-30),
      paused_seconds: 10,
    }),
    after: sessionRow({
      id: 1,
      status: 'finished',
      started_at: mysqlAt(-600),
      finished_at: mysqlAt(0),
      paused_at: null,
      paused_seconds: 40,
      duration_seconds: 560,
    }),
  });

  const result = await service.finish('1');

  assert.equal(updates.length, 1);
  assert.match(updates[0].sql, /duration_seconds = \?/);
  assert.deepEqual(updates[0].params, ['finished', NOW, 40, 560, 1, USER_ID]);
  assert.equal(result.status, 'finished');
  assert.equal(result.isFinished, true);
  assert.equal(result.pausedAt, null);
  assert.equal(result.effectiveSeconds, 560);
  assert.equal(result.durationSeconds, 560);
});

test('finish em andamento grava a duração efetiva sem pausas', async () => {
  const { service, updates } = harness({
    before: sessionRow({ id: 1, status: 'in_progress', started_at: mysqlAt(-600) }),
    after: sessionRow({
      id: 1,
      status: 'finished',
      started_at: mysqlAt(-600),
      finished_at: mysqlAt(0),
      paused_seconds: 0,
      duration_seconds: 600,
    }),
  });

  await service.finish('1');

  assert.equal(updates[0].params[2], 0);
  assert.equal(updates[0].params[3], 600);
});

test('finish antes de iniciar responde 422 (não há duração a congelar)', async () => {
  const { service, updates } = harness({ before: planned() });

  await assert.rejects(service.finish('1'), /Inicie o treino/);
  assert.equal(updates.length, 0);
});


test('finish repetido responde 422 e preserva a duração gravada', async () => {
  const { service, updates } = harness({
    before: sessionRow({
      id: 1,
      status: 'finished',
      started_at: mysqlAt(-600),
      finished_at: mysqlAt(-60),
      duration_seconds: 540,
    }),
  });

  await assert.rejects(service.finish('1'), /já finalizada/);
  assert.equal(updates.length, 0);
});

// ---- 404 / concorrência --------------------------------------------------

test('sessão inexistente devolve null (a rota responde 404)', async () => {
  const { service, calls } = harness({ before: null });

  assert.equal(await service.pause('1'), null);
  assert.equal(calls.length, 2, 'usuário e sessão são travados antes do null');
});

test('usuário inexistente responde 404 antes de tocar na sessão', async () => {
  const { service, calls } = harness({ userMissing: true });

  await assert.rejects(service.start('1'), rejects(404, 'NOT_FOUND'));
  assert.equal(calls.length, 1);
});

test('1062 no UPDATE vira 409 SESSION_ALREADY_ACTIVE com o id conflitante', async () => {
  const duplicate = Object.assign(new Error('Duplicate entry'), {
    errno: 1062,
    code: 'ER_DUP_ENTRY',
  });
  const { service } = harness({ before: planned(), updateError: duplicate, activeId: 55 });

  await assert.rejects(service.start('1'), (error) => {
    assert.ok(rejects(409, 'SESSION_ALREADY_ACTIVE')(error));
    assert.deepEqual(error.details, { sessionId: 1, activeSessionId: 55 });
    return true;
  });
});

test('lock wait timeout (1205) vira 409 CONCURRENCY_CONFLICT, nunca 500', async () => {
  const timeout = Object.assign(new Error('Lock wait timeout exceeded'), {
    errno: 1205,
    code: 'ER_LOCK_WAIT_TIMEOUT',
  });
  const { service } = harness({ before: running(), updateError: timeout });

  await assert.rejects(service.pause('1'), (error) => {
    assert.ok(rejects(409, 'CONCURRENCY_CONFLICT')(error));
    assert.deepEqual(error.details, { errno: 1205 });
    return true;
  });
});

test('identificador inválido responde 400 sem abrir transação', async () => {
  const { service, calls } = harness({});

  await assert.rejects(service.start('abc'), rejects(400, 'VALIDATION_ERROR'));
  await assert.rejects(service.getState('0'), rejects(400, 'VALIDATION_ERROR'));
  assert.equal(calls.length, 0);
});

// ---- leitura -------------------------------------------------------------

test('getState devolve o estado calculado com o relógio do servidor', async () => {
  const { service, calls } = harness({ after: running({ paused_seconds: 30 }) });

  const state = await service.getState('1');

  assert.equal(state.status, 'in_progress');
  assert.equal(state.elapsedSeconds, 90);
  assert.equal(state.effectiveSeconds, 60);
  assert.equal(state.serverTime, NOW.toISOString());
  assert.deepEqual(calls[0].params, [1, USER_ID]);
});

test('getState de sessão de outro usuário devolve null', async () => {
  const { service } = harness({ after: null });

  assert.equal(await service.getState('1'), null);
});

test('getCurrent prioriza a sessão em andamento e devolve null quando nada está aberto', async () => {
  const { service, calls } = harness({ currentRows: [running({ id: 4 })] });

  const state = await service.getCurrent();

  assert.equal(state.sessionId, 4);
  assert.equal(state.status, 'in_progress');
  assert.match(calls[0].sql, /ORDER BY \(w\.status = 'in_progress'\) DESC/);
  assert.deepEqual(calls[0].params, [USER_ID]);

  const empty = harness({ currentRows: [] });
  assert.equal(await empty.service.getCurrent(), null);
});

