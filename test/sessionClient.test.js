import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  applyPendingNavigation,
  clearStoredSession,
  createRequestCoordinator,
  createSequenceGate,
  errorCodeFromResponse,
  errorMessageFromResponse,
  nextSessionId,
  planSessionEvent,
  planSelection,
  readStoredSession,
  selectionStorageKey,
  writeStoredSession,
} from '../public/js/prumo-session.js';

function memoryStorage(seed = {}) {
  const map = new Map(Object.entries(seed));
  return {
    map,
    getItem(key) {
      return map.has(key) ? map.get(key) : null;
    },
    setItem(key, value) {
      map.set(key, String(value));
    },
    removeItem(key) {
      map.delete(key);
    },
  };
}

test('chave de preferência é própria da Prumo e associada a usuário + data', () => {
  assert.equal(selectionStorageKey(7, '2026-12-06'), 'prumo:sessions:v1:7:2026-12-06');
  assert.notEqual(selectionStorageKey(7, '2026-12-06'), selectionStorageKey(8, '2026-12-06'));
  assert.notEqual(selectionStorageKey(7, '2026-12-06'), selectionStorageKey(7, '2026-12-07'));
  assert.equal(selectionStorageKey('abc', '2026-12-06'), null);
  assert.equal(selectionStorageKey(7, '06/12/2026'), null);
});

test('localStorage guarda só o id numérico e tolera valores corrompidos', () => {
  const storage = memoryStorage();
  assert.equal(writeStoredSession(storage, 7, '2026-12-06', 11), true);
  assert.equal(storage.map.get('prumo:sessions:v1:7:2026-12-06'), '11');
  assert.equal(readStoredSession(storage, 7, '2026-12-06'), 11);

  storage.setItem('prumo:sessions:v1:7:2026-12-07', '{"id":11,"reps":"3x10"}');
  assert.equal(readStoredSession(storage, 7, '2026-12-07'), null);

  assert.equal(clearStoredSession(storage, 7, '2026-12-06'), true);
  assert.equal(readStoredSession(storage, 7, '2026-12-06'), null);
});

test('planSelection: válida diferente pede UMA troca; inválida usa fallback; igual não pede nada', () => {
  assert.deepEqual(
    planSelection({ sessionIds: [10, 11], storedId: 11, renderedId: 10 }),
    { selectedId: 11, request: true, persist: 11, clear: false },
  );
  assert.deepEqual(
    planSelection({ sessionIds: [10, 11], storedId: 11, renderedId: 11 }),
    { selectedId: 11, request: false, persist: null, clear: false },
  );
  assert.deepEqual(
    planSelection({ sessionIds: [10, 11], storedId: 99, renderedId: 10 }),
    { selectedId: 10, request: false, persist: 10, clear: true },
  );
  assert.deepEqual(
    planSelection({ sessionIds: [10, 11], storedId: null, renderedId: 999 }),
    { selectedId: 10, request: false, persist: 10, clear: false },
  );
  assert.deepEqual(
    planSelection({ sessionIds: [], storedId: 99, renderedId: null }),
    { selectedId: null, request: false, persist: null, clear: true },
  );
});

test('teclado do tablist circula nas setas e usa Home/End', () => {
  const ids = [10, 11, 12];
  assert.equal(nextSessionId(ids, 10, 'ArrowRight'), 11);
  assert.equal(nextSessionId(ids, 12, 'ArrowRight'), 10);
  assert.equal(nextSessionId(ids, 10, 'ArrowLeft'), 12);
  assert.equal(nextSessionId(ids, 11, 'Home'), 10);
  assert.equal(nextSessionId(ids, 11, 'End'), 12);
  assert.equal(nextSessionId(ids, 11, 'Tab'), null);
  assert.equal(nextSessionId([], 11, 'ArrowRight'), null);
});

test('gate descarta respostas fora de ordem', () => {
  const gate = createSequenceGate();
  const first = gate.begin();
  const second = gate.begin();
  assert.equal(gate.isCurrent(first), false);
  assert.equal(gate.isCurrent(second), true);
  gate.invalidate();
  assert.equal(gate.isCurrent(second), false);
});

test('coordenador aplica o gate somente a GET e nunca descarta escritas', () => {
  const coordinator = createRequestCoordinator();
  const firstRead = {};
  const secondRead = {};
  const write = {};

  assert.notEqual(coordinator.begin(firstRead, { method: 'GET' }), null);
  assert.notEqual(coordinator.begin(secondRead, { method: 'get' }), null);
  assert.equal(coordinator.canApply(firstRead), false, 'resposta antiga de leitura é descartada');
  assert.equal(coordinator.canApply(secondRead), true, 'última leitura pode aplicar');

  assert.equal(coordinator.begin(write, { method: 'POST' }), null);
  assert.equal(coordinator.canApply(write), true, 'escrita confirmada continua reconciliável');

  coordinator.finish(secondRead);
  assert.equal(coordinator.canApply(secondRead), true);
});

test('localStorage indisponível não lança e devolve fallback seguro', () => {
  const broken = {
    getItem() { throw new Error('SecurityError'); },
    setItem() { throw new Error('QuotaExceededError'); },
    removeItem() { throw new Error('SecurityError'); },
  };
  assert.equal(readStoredSession(broken, 7, '2026-12-06'), null);
  assert.equal(writeStoredSession(broken, 7, '2026-12-06', 10), false);
  assert.equal(clearStoredSession(broken, 7, '2026-12-06'), false);
});

const CONTEXT = Object.freeze({
  date: '2026-12-06',
  userId: 7,
  workoutId: 11,
  sessionIds: [10, 11],
  multi: true,
});

test('evento de mutação atrasado não altera a data visível nem reabre o dia abandonado', () => {
  const plan = planSessionEvent({
    detail: {
      action: 'entry-updated',
      date: '2026-12-05',
      sessionId: 90,
      entryId: 900,
    },
    context: CONTEXT,
  });

  assert.equal(plan.sameDate, false);
  assert.equal(plan.refresh, false);
  assert.equal(plan.persist, null);
  assert.equal(plan.closeSessionDialog, false);
  assert.equal(plan.closeExerciseDialog, false);

  const delayedUpdate = planSessionEvent({
    detail: { action: 'session-updated', date: '2026-12-05', sessionId: 90 },
    context: CONTEXT,
  });
  assert.equal(delayedUpdate.refresh, false);
  assert.equal(delayedUpdate.persist, null);
});

test('navegação pendente impede refresh atrasado de reabrir a data ou a sessão abandonada', () => {
  const nextDay = applyPendingNavigation(CONTEXT, { date: '2026-12-07', workoutId: null });
  assert.equal(nextDay.date, '2026-12-07');
  assert.equal(nextDay.workoutId, null);

  const oldDayMutation = planSessionEvent({
    detail: { action: 'entry-updated', date: '2026-12-06', sessionId: 10, entryId: 100 },
    context: nextDay,
  });
  assert.equal(oldDayMutation.sameDate, false);
  assert.equal(oldDayMutation.refresh, false);

  const nextSession = applyPendingNavigation(CONTEXT, { date: '2026-12-06', workoutId: 12 });
  assert.equal(nextSession.date, '2026-12-06');
  assert.equal(nextSession.workoutId, 12);

  const mutation = planSessionEvent({
    detail: { action: 'entry-updated', date: '2026-12-06', sessionId: 10, entryId: 100 },
    context: nextSession,
  });
  assert.equal(mutation.refresh, true);
  assert.equal(mutation.refreshWorkoutId, 12, 'refresh nasce com a sessão que o usuário pediu');

  const deletingOld = planSessionEvent({
    detail: { action: 'session-deleted', date: '2026-12-06', sessionId: 11 },
    context: nextSession,
  });
  assert.equal(deletingOld.refreshWorkoutId, 12, 'excluir a antiga não força fallback sobre a nova');

  assert.deepEqual(applyPendingNavigation(CONTEXT, { date: '06/12/2026' }), CONTEXT);
});

test('criação de sessão na data atual autosseleciona e persiste na data de origem', () => {
  const plan = planSessionEvent({
    detail: {
      action: 'session-created',
      date: '2026-12-06',
      sessionId: 12,
      entryId: 120,
    },
    context: CONTEXT,
  });

  assert.deepEqual(plan.persist, { date: '2026-12-06', sessionId: 12 });
  assert.equal(plan.refresh, true);
  assert.equal(plan.refreshWorkoutId, 12);
  assert.equal(plan.closeSessionDialog, true);
  assert.equal(plan.closeExerciseDialog, true);
});

test('criação de sessão concluída após troca de data grava só a preferência da data correta', () => {
  const plan = planSessionEvent({
    detail: { action: 'session-created', date: '2026-12-05', sessionId: 12 },
    context: CONTEXT,
  });

  assert.deepEqual(plan.persist, { date: '2026-12-05', sessionId: 12 });
  assert.equal(plan.refresh, false);
  assert.notDeepEqual(plan.persist, { date: '2026-12-06', sessionId: 12 });
});

test('mutação de entrada/série em sessão antiga nunca força a seleção daquela sessão', () => {
  for (const action of ['entry-added', 'entry-updated', 'entry-removed', 'set-added', 'set-updated', 'set-removed']) {
    const plan = planSessionEvent({
      detail: {
        action,
        date: '2026-12-06',
        sessionId: 10,
        entryId: 100,
        setId: 1000,
      },
      context: CONTEXT,
    });

    assert.equal(plan.refresh, true);
    assert.equal(plan.refreshWorkoutId, 11, `${action} deve atualizar a sessão exibida`);
    assert.equal(plan.persist, null, `${action} não pode trocar a preferência`);
  }
});

test('exclusão da sessão selecionada pede fallback; sessão não selecionada mantém a atual', () => {
  const selected = planSessionEvent({
    detail: { action: 'session-deleted', date: '2026-12-06', sessionId: 11 },
    context: CONTEXT,
  });
  assert.equal(selected.refresh, true);
  assert.equal(selected.refreshWorkoutId, null);
  assert.equal(selected.persist, null);

  const other = planSessionEvent({
    detail: { action: 'session-deleted', date: '2026-12-06', sessionId: 10 },
    context: CONTEXT,
  });
  assert.equal(other.refresh, true);
  assert.equal(other.refreshWorkoutId, 11);
});

test('GET, evento desconhecido ou data malformada não disparam mutação nem fecham diálogos', () => {
  assert.equal(planSessionEvent({ detail: { feature: 'multiSessionWorkouts' }, context: CONTEXT }), null);
  assert.equal(planSessionEvent({ detail: { action: 'other' }, context: CONTEXT }), null);
  assert.equal(
    planSessionEvent({ detail: { action: 'entry-updated', date: '06/12/2026', sessionId: 10 }, context: CONTEXT }),
    null,
  );

  const sessionUpdate = planSessionEvent({
    detail: { action: 'session-updated', date: '2026-12-06', sessionId: 11 },
    context: CONTEXT,
  });
  assert.equal(sessionUpdate.closeSessionDialog, false);
  assert.equal(sessionUpdate.closeExerciseDialog, false);
});

test('código de erro do conflito de primeiro treino é reconhecido para refresh da tela', () => {
  const body = JSON.stringify({
    error: { code: 'FIRST_SESSION_ALREADY_EXISTS', message: 'Atualize a tela.' },
  });
  assert.equal(errorCodeFromResponse(body), 'FIRST_SESSION_ALREADY_EXISTS');
  assert.equal(errorCodeFromResponse('<html>erro</html>'), null);
  assert.equal(errorCodeFromResponse('{"error":{"code":"<script>"}}'), null);
});

test('mensagens de erro são compreensíveis e nunca expõem conteúdo interno', () => {
  assert.equal(
    errorMessageFromResponse(JSON.stringify({ error: { code: 'CONFLICT', message: 'Já existe.' } }), 409),
    'Já existe.',
  );
  assert.equal(
    errorMessageFromResponse(JSON.stringify({ error: { message: '<b>Erro</b> SELECT * FROM users' } }), 400),
    'Não foi possível concluir: confira os dados enviados.',
  );
  assert.equal(errorMessageFromResponse('Erro interno: stack at ...', 500), 'Não foi possível concluir a ação (HTTP 500).');
  assert.equal(errorMessageFromResponse('', 502), 'Catálogo de exercícios indisponível. Tente novamente.');
  assert.equal(errorMessageFromResponse('', 0), null);
});
