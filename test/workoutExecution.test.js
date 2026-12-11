/**
 * Testes do motor de execução (Fase 5B.1) — módulo puro.
 *
 * Cobrem a tabela de ações (aplicar / idempotente / recusar) e a aritmética do
 * cronômetro em UTC: arredondamento, saturação, pausa corrente, duração
 * efetiva e projeção do estado devolvido pela API.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  MAX_UNSIGNED_INT,
  accumulatePausedSeconds,
  assertExecutionAction,
  clampSeconds,
  effectiveDurationMs,
  effectiveDurationSeconds,
  executionState,
  openPauseMs,
  parseInstant,
  secondsFromMs,
} from '../lib/workoutExecution.js';

const NOW = new Date('2026-12-06T12:00:00.000Z');
const at = (offsetSeconds) => new Date(NOW.getTime() + offsetSeconds * 1000).toISOString();

const rejects = (status, code) => (error) =>
  error instanceof Error && error.status === status && error.code === code;

function session(overrides = {}) {
  return {
    id: 1,
    date: '2026-12-06',
    status: 'planned',
    startedAt: null,
    finishedAt: null,
    pausedAt: null,
    pausedSeconds: 0,
    durationSeconds: null,
    ...overrides,
  };
}

// ---- Tabela de ações -----------------------------------------------------

test('assertExecutionAction aplica as transições da máquina de estados', () => {
  assert.equal(assertExecutionAction('start', 'planned'), 'apply');
  assert.equal(assertExecutionAction('pause', 'in_progress'), 'apply');
  assert.equal(assertExecutionAction('resume', 'paused'), 'apply');
  assert.equal(assertExecutionAction('finish', 'in_progress'), 'apply');
  assert.equal(assertExecutionAction('finish', 'paused'), 'apply');
});

test('assertExecutionAction trata repetição como idempotente (sem escrita)', () => {
  assert.equal(assertExecutionAction('start', 'in_progress'), 'noop');
  assert.equal(assertExecutionAction('pause', 'paused'), 'noop');
  assert.equal(assertExecutionAction('resume', 'in_progress'), 'noop');
});

test('assertExecutionAction recusa ações fora de ordem com 422 explicativo', () => {
  assert.throws(
    () => assertExecutionAction('start', 'paused'),
    rejects(422, 'BUSINESS_RULE_VIOLATION'),
  );
  assert.throws(() => assertExecutionAction('start', 'finished'), /finalizada/);
  assert.throws(() => assertExecutionAction('start', 'canceled'), /cancelada/);
  assert.throws(() => assertExecutionAction('pause', 'planned'), /Inicie o treino/);
  assert.throws(() => assertExecutionAction('resume', 'planned'), /Inicie o treino/);
  assert.throws(() => assertExecutionAction('finish', 'planned'), /Inicie o treino/);
  // Finalizar duas vezes não é idempotente: a duração persistida não muda.
  assert.throws(() => assertExecutionAction('finish', 'finished'), /já finalizada/);
  assert.throws(() => assertExecutionAction('finish', 'canceled'), /cancelada/);
});

test('assertExecutionAction recusa ação desconhecida', () => {
  assert.throws(() => assertExecutionAction('restart', 'planned'), /desconhecida/);
});

// ---- Conversões ----------------------------------------------------------

test('secondsFromMs arredonda, zera negativos e satura no INT UNSIGNED', () => {
  assert.equal(secondsFromMs(0), 0);
  assert.equal(secondsFromMs(-5000), 0);
  assert.equal(secondsFromMs(Number.NaN), 0);
  assert.equal(secondsFromMs(999), 1);
  assert.equal(secondsFromMs(1400), 1);
  assert.equal(secondsFromMs(1500), 2);
  assert.equal(secondsFromMs(60_000), 60);
  assert.equal(secondsFromMs(MAX_UNSIGNED_INT * 1000 * 10), MAX_UNSIGNED_INT);
});

test('clampSeconds trunca e satura valores persistidos corrompidos', () => {
  assert.equal(clampSeconds(null), 0);
  assert.equal(clampSeconds('42.9'), 42);
  assert.equal(clampSeconds(-3), 0);
  assert.equal(clampSeconds(MAX_UNSIGNED_INT + 50), MAX_UNSIGNED_INT);
});

test('parseInstant aceita Date, ISO e DATETIME do MySQL como UTC', () => {
  assert.equal(parseInstant(NOW), NOW.getTime());
  assert.equal(parseInstant('2026-12-06T12:00:00.000Z'), NOW.getTime());
  assert.equal(parseInstant('2026-12-06 12:00:00.000'), NOW.getTime());
  assert.equal(parseInstant(null), null);
  assert.equal(parseInstant(''), null);
  assert.equal(parseInstant('data inválida'), null);
});

// ---- Pausas --------------------------------------------------------------

test('openPauseMs só conta quando existe pausa aberta', () => {
  assert.equal(openPauseMs(null, NOW), 0);
  assert.equal(openPauseMs(at(-45), NOW), 45_000);
  assert.equal(openPauseMs(at(30), NOW), 0, 'pausa no futuro nunca vira tempo negativo');
});

test('accumulatePausedSeconds soma a pausa corrente à base persistida', () => {
  assert.equal(accumulatePausedSeconds(0, null, NOW), 0);
  assert.equal(accumulatePausedSeconds(10, null, NOW), 10);
  assert.equal(accumulatePausedSeconds(10, at(-30), NOW), 40);
  assert.equal(accumulatePausedSeconds(10, at(-90), NOW), 100);
  assert.equal(accumulatePausedSeconds(10, 'lixo', NOW), 10, 'pausa ilegível não zera o acumulado');
});

// ---- Duração efetiva -----------------------------------------------------

test('effectiveDurationSeconds = relógio de parede menos pausas', () => {
  assert.equal(effectiveDurationSeconds({ startedAt: at(-60), now: NOW }), 60);
  assert.equal(effectiveDurationSeconds({ startedAt: at(-60), pausedSeconds: 10, now: NOW }), 50);
  assert.equal(
    effectiveDurationSeconds({ startedAt: at(-60), pausedSeconds: 10, pausedAt: at(-5), now: NOW }),
    45,
    'pausa corrente desconta do tempo efetivo em tempo real',
  );
});

test('effectiveDurationSeconds congela em finishedAt e ignora pausedAt', () => {
  assert.equal(
    effectiveDurationSeconds({
      startedAt: at(-600),
      pausedSeconds: 40,
      pausedAt: at(-30),
      finishedAt: at(-60),
      now: NOW,
    }),
    500,
    '540s de relógio menos 40s já acumulados: o pausedAt corrente é ignorado',
  );
});

test('effectiveDurationMs nunca devolve valor negativo', () => {
  assert.equal(effectiveDurationMs({ startedAt: at(120), now: NOW }), 0);
  assert.equal(effectiveDurationMs({ now: NOW }), 0);
  assert.equal(
    effectiveDurationMs({ startedAt: at(-10), pausedSeconds: 999, now: NOW }),
    0,
    'pausas maiores que o tempo total são limitadas a zero',
  );
});


// ---- Estado de execução --------------------------------------------------

test('executionState de sessão planejada não inventa cronômetro', () => {
  const state = executionState(session(), NOW);

  assert.equal(state.sessionId, 1);
  assert.equal(state.status, 'planned');
  assert.equal(state.elapsedSeconds, 0);
  assert.equal(state.effectiveSeconds, 0);
  assert.equal(state.durationSeconds, null);
  assert.equal(state.isRunning, false);
  assert.equal(state.isPaused, false);
  assert.equal(state.isFinished, false);
  assert.equal(state.serverTime, NOW.toISOString());
});

test('executionState em andamento separa tempo de parede e tempo efetivo', () => {
  const state = executionState(
    session({ status: 'in_progress', startedAt: at(-90), pausedSeconds: 30 }),
    NOW,
  );

  assert.equal(state.status, 'in_progress');
  assert.equal(state.startedAt, at(-90));
  assert.equal(state.elapsedSeconds, 90);
  assert.equal(state.effectiveSeconds, 60);
  assert.equal(state.pausedSeconds, 30);
  assert.equal(state.isRunning, true);
});

test('executionState pausada desconta também a pausa corrente', () => {
  const state = executionState(
    session({ status: 'paused', startedAt: at(-120), pausedAt: at(-30), pausedSeconds: 10 }),
    NOW,
  );

  assert.equal(state.isPaused, true);
  assert.equal(state.pausedAt, at(-30));
  assert.equal(state.elapsedSeconds, 120);
  assert.equal(state.effectiveSeconds, 80);
});

test('executionState finalizada usa duration_seconds persistido como verdade', () => {
  const state = executionState(
    session({
      status: 'finished',
      startedAt: at(-600),
      finishedAt: at(-60),
      pausedSeconds: 40,
      durationSeconds: 100,
    }),
    NOW,
  );

  assert.equal(state.isFinished, true);
  assert.equal(state.finishedAt, at(-60));
  assert.equal(state.elapsedSeconds, 540);
  assert.equal(state.effectiveSeconds, 100, 'duração gravada vence o recálculo');
  assert.equal(state.durationSeconds, 100);
});

test('executionState devolve null para sessão ausente', () => {
  assert.equal(executionState(null, NOW), null);
});

