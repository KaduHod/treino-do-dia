import assert from 'node:assert/strict';
import { test } from 'node:test';
import express from 'express';

import { createSessionsRouter } from '../routes/sessions.js';
import { badRequest, sessionAlreadyActive, unprocessable } from '../lib/errors.js';

const ENABLED = { multiSessionWorkouts: true };
const DISABLED = { multiSessionWorkouts: false };

function baseServices(overrides = {}) {
  return {
    sessionService: {
      async createSession() {
        throw new Error('createSession inesperado');
      },
      async listDay() {
        return [];
      },
      ...overrides.sessionService,
    },
    entryService: {
      async createSessionWithEntry() {
        throw new Error('createSessionWithEntry inesperado');
      },
      async updateEntry() {
        return null;
      },
      ...overrides.entryService,
    },
    setService: {
      ...overrides.setService,
    },
    executionService: {
      async start() {
        throw new Error('start inesperado');
      },
      async pause() {
        throw new Error('pause inesperado');
      },
      async resume() {
        throw new Error('resume inesperado');
      },
      async finish() {
        throw new Error('finish inesperado');
      },
      async getState() {
        throw new Error('getState inesperado');
      },
      async getCurrent() {
        throw new Error('getCurrent inesperado');
      },
      ...overrides.executionService,
    },
  };
}

async function withServer(services, features, callback) {
  const app = express();
  app.use(express.urlencoded({ extended: false }));
  app.use(express.json());
  app.use('/api', createSessionsRouter({ services, featuresProvider: () => features }));
  const server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const { port } = server.address();
  try {
    await callback(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test('com o flag desligado /api responde 503 FEATURE_DISABLED sem chamar serviços', async () => {
  let called = false;
  const services = baseServices({
    sessionService: {
      async createSession() {
        called = true;
        return {};
      },
    },
  });
  await withServer(services, DISABLED, async (base) => {
    const response = await fetch(`${base}/api/workouts`, { method: 'POST' });
    assert.equal(response.status, 503);
    const body = await response.json();
    assert.equal(body.error.code, 'FEATURE_DISABLED');
  });
  assert.equal(called, false);
});

test('POST /workouts com exerciseId cria a primeira sessão+entrada e envia headers HTMX', async () => {
  const calls = [];
  const services = baseServices({
    entryService: {
      async createSessionWithEntry(input) {
        calls.push(input);
        return { session: { id: 7, status: 'planned' }, entry: { id: 8 } };
      },
    },
  });

  await withServer(services, ENABLED, async (base) => {
    const response = await fetch(`${base}/api/workouts`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'HX-Request': 'true' },
      body: JSON.stringify({ date: '2026-12-06', exerciseId: 12, status: 'planned' }),
    });

    assert.equal(response.status, 201);
    assert.match(response.headers.get('content-type'), /application\/json/);
    assert.equal(response.headers.get('hx-reswap'), 'none');
    const trigger = JSON.parse(response.headers.get('hx-trigger'));
    assert.deepEqual(trigger['prumo:session'], {
      feature: 'multiSessionWorkouts',
      action: 'session-created',
      sessionId: 7,
      entryId: 8,
    });
    assert.deepEqual(await response.json(), { session: { id: 7, status: 'planned' }, entry: { id: 8 } });
  });

  assert.deepEqual(calls, [
    { date: '2026-12-06', name: undefined, notes: undefined, status: 'planned', exerciseId: 12, entryNotes: undefined },
  ]);
});

test('POST /workouts com exerciseId vazio/inválido não cria sessão vazia', async () => {
  const calls = [];
  const services = baseServices({
    entryService: {
      async createSessionWithEntry(input) {
        calls.push(input);
        throw badRequest('exerciseId inválido.');
      },
    },
  });

  await withServer(services, ENABLED, async (base) => {
    const response = await fetch(`${base}/api/workouts`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ date: '2026-12-06', exerciseId: '' }),
    });
    assert.equal(response.status, 400);
    const body = await response.json();
    assert.equal(body.error.code, 'VALIDATION_ERROR');
  });

  assert.deepEqual(calls, [
    { date: '2026-12-06', name: undefined, notes: undefined, status: undefined, exerciseId: '', entryNotes: undefined },
  ]);
});

test('POST /workouts sem exerciseId cria apenas a sessão', async () => {
  const calls = [];
  const services = baseServices({
    sessionService: {
      async createSession(input) {
        calls.push(input);
        return { id: 9 };
      },
    },
  });

  await withServer(services, ENABLED, async (base) => {
    const response = await fetch(`${base}/api/workouts`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ date: '2026-12-06', name: 'Novo', status: 'planned' }),
    });
    assert.equal(response.status, 201);
    assert.deepEqual(await response.json(), { session: { id: 9 } });
  });

  assert.deepEqual(calls, [{ date: '2026-12-06', name: 'Novo', notes: undefined, status: 'planned' }]);
});

test('PATCH /entries encaminha apenas os campos realmente enviados', async () => {
  const calls = [];
  const services = baseServices({
    entryService: {
      async updateEntry(entryId, changes) {
        calls.push({ entryId, changes });
        return { id: 3, workoutId: 7 };
      },
    },
  });

  await withServer(services, ENABLED, async (base) => {
    const response = await fetch(`${base}/api/entries/3`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ notes: '  observação  ' }),
    });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { entry: { id: 3, workoutId: 7 } });
  });

  assert.deepEqual(calls, [{ entryId: '3', changes: { notes: '  observação  ' } }]);
});

test('evento de mutação carrega a data e os IDs reais da resposta', async () => {
  const services = baseServices({
    entryService: {
      async updateEntry(entryId) {
        return { id: Number(entryId), workoutId: 7, date: '2026-12-06' };
      },
    },
  });

  await withServer(services, ENABLED, async (base) => {
    const response = await fetch(`${base}/api/entries/3`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json', 'HX-Request': 'true' },
      body: JSON.stringify({ notes: 'ok' }),
    });
    assert.equal(response.status, 200);
    const trigger = JSON.parse(response.headers.get('hx-trigger'));
    assert.deepEqual(trigger['prumo:session'], {
      feature: 'multiSessionWorkouts',
      action: 'entry-updated',
      date: '2026-12-06',
      sessionId: 7,
      entryId: 3,
    });
  });
});

test('erro de validação responde JSON estável + HX-Reswap none, sem stack', async () => {
  const services = baseServices({
    sessionService: {
      async createSession() {
        throw badRequest('Status de execução depende da Fase 5B.');
      },
    },
  });

  await withServer(services, ENABLED, async (base) => {
    const response = await fetch(`${base}/api/workouts`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'HX-Request': 'true' },
      body: JSON.stringify({ date: '2026-12-06', status: 'finished' }),
    });
    assert.equal(response.status, 400);
    assert.equal(response.headers.get('hx-reswap'), 'none');
    const text = await response.text();
    assert.equal(text.includes('at '), false);
    const body = JSON.parse(text);
    assert.equal(body.error.code, 'VALIDATION_ERROR');
    assert.match(body.error.message, /Fase 5B/);
  });
});

// ---- Execução (Fase 5B.1) ------------------------------------------------

const EXECUTION = {
  sessionId: 7,
  date: '2026-12-06',
  status: 'in_progress',
  startedAt: '2026-12-06T12:00:00.000Z',
  finishedAt: null,
  pausedAt: null,
  pausedSeconds: 0,
  durationSeconds: null,
  elapsedSeconds: 0,
  effectiveSeconds: 0,
  isRunning: true,
  isPaused: false,
  isFinished: false,
  serverTime: '2026-12-06T12:00:00.000Z',
};

test('POST /workouts/:id/{start,pause,resume,finish} delega sem corpo e responde { execution }', async () => {
  const called = [];
  const services = baseServices({
    executionService: {
      start: async (id) => {
        called.push(['start', id]);
        return { ...EXECUTION, changed: true };
      },
      pause: async (id) => {
        called.push(['pause', id]);
        return { ...EXECUTION, status: 'paused', isRunning: false, isPaused: true };
      },
      resume: async (id) => {
        called.push(['resume', id]);
        return { ...EXECUTION, changed: true };
      },
      finish: async (id) => {
        called.push(['finish', id]);
        return { ...EXECUTION, status: 'finished', isRunning: false, isFinished: true };
      },
    },
  });

  await withServer(services, ENABLED, async (base) => {
    for (const action of ['start', 'pause', 'resume', 'finish']) {
      const response = await fetch(`${base}/api/workouts/7/${action}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ startedAt: '1999-01-01T00:00:00.000Z' }),
      });
      assert.equal(response.status, 200, action);
      const body = await response.json();
      assert.deepEqual(Object.keys(body), ['execution'], action);
      assert.equal(body.execution.sessionId, 7, action);
    }
  });

  // O corpo enviado pelo cliente é ignorado: o serviço recebe apenas o id.
  assert.deepEqual(called, [
    ['start', '7'],
    ['pause', '7'],
    ['resume', '7'],
    ['finish', '7'],
  ]);
});


test('transição publica HX-Trigger com ação, data e sessão reais', async () => {
  const services = baseServices({
    executionService: {
      async start() {
        return { ...EXECUTION, changed: true };
      },
    },
  });

  await withServer(services, ENABLED, async (base) => {
    const response = await fetch(`${base}/api/workouts/7/start`, {
      method: 'POST',
      headers: { 'HX-Request': 'true' },
    });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('hx-reswap'), 'none');
    assert.deepEqual(JSON.parse(response.headers.get('hx-trigger'))['prumo:session'], {
      feature: 'multiSessionWorkouts',
      action: 'execution-started',
      date: '2026-12-06',
      sessionId: 7,
    });
  });
});

test('repetição idempotente responde 200 com changed:false', async () => {
  const services = baseServices({
    executionService: {
      async start() {
        return { ...EXECUTION, changed: false };
      },
    },
  });

  await withServer(services, ENABLED, async (base) => {
    const response = await fetch(`${base}/api/workouts/7/start`, { method: 'POST' });
    assert.equal(response.status, 200);
    assert.equal((await response.json()).execution.changed, false);
  });
});

test('sessão inexistente responde 404 nas transições e na leitura de estado', async () => {
  const services = baseServices({
    executionService: {
      async start() {
        return null;
      },
      async getState() {
        return null;
      },
    },
  });

  await withServer(services, ENABLED, async (base) => {
    const started = await fetch(`${base}/api/workouts/99/start`, { method: 'POST' });
    assert.equal(started.status, 404);
    assert.equal((await started.json()).error.code, 'NOT_FOUND');

    const state = await fetch(`${base}/api/workouts/99/execution`);
    assert.equal(state.status, 404);
  });
});

test('409 SESSION_ALREADY_ACTIVE atravessa a rota com details.activeSessionId', async () => {
  const services = baseServices({
    executionService: {
      async start() {
        throw sessionAlreadyActive({ sessionId: 7, activeSessionId: 9 });
      },
    },
  });

  await withServer(services, ENABLED, async (base) => {
    const response = await fetch(`${base}/api/workouts/7/start`, { method: 'POST' });
    assert.equal(response.status, 409);
    const body = await response.json();
    assert.equal(body.error.code, 'SESSION_ALREADY_ACTIVE');
    assert.deepEqual(body.error.details, { sessionId: 7, activeSessionId: 9 });
  });
});


test('422 de transição inválida chega ao cliente como BUSINESS_RULE_VIOLATION', async () => {
  const services = baseServices({
    executionService: {
      async finish() {
        throw unprocessable('Sessão já finalizada: a duração persistida não muda.');
      },
    },
  });

  await withServer(services, ENABLED, async (base) => {
    const response = await fetch(`${base}/api/workouts/7/finish`, { method: 'POST' });
    assert.equal(response.status, 422);
    const body = await response.json();
    assert.equal(body.error.code, 'BUSINESS_RULE_VIOLATION');
    assert.match(body.error.message, /duração persistida/);
  });
});

test('GET /execution/current devolve 200 com execution:null quando não há treino aberto', async () => {
  const services = baseServices({
    executionService: {
      async getCurrent() {
        return null;
      },
    },
  });

  await withServer(services, ENABLED, async (base) => {
    const response = await fetch(`${base}/api/execution/current`);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { execution: null });
  });
});

test('GET /workouts/:id/execution devolve o estado calculado pelo servidor', async () => {
  const services = baseServices({
    executionService: {
      async getState(id) {
        return { ...EXECUTION, sessionId: Number(id), effectiveSeconds: 42 };
      },
    },
  });

  await withServer(services, ENABLED, async (base) => {
    const response = await fetch(`${base}/api/workouts/7/execution`);
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.execution.sessionId, 7);
    assert.equal(body.execution.effectiveSeconds, 42);
  });
});

test('rotas de execução também respeitam o flag desligado', async () => {
  await withServer(baseServices(), DISABLED, async (base) => {
    const response = await fetch(`${base}/api/workouts/7/start`, { method: 'POST' });
    assert.equal(response.status, 503);
    assert.equal((await response.json()).error.code, 'FEATURE_DISABLED');
  });
});
