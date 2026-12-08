import assert from 'node:assert/strict';
import { test } from 'node:test';
import express from 'express';

import { createSessionsRouter } from '../routes/sessions.js';
import { badRequest } from '../lib/errors.js';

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
