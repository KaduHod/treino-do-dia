/**
 * Motor de execução de sessões (Fase 5B.1).
 *
 * Este módulo é PURO: não acessa o banco e não conhece HTTP. Ele define
 *
 * - a tabela de ações da execução (`start`, `pause`, `resume`, `finish`), com
 *   as transições que MUDAM estado e as que são NO-OP idempotentes (duplo
 *   clique / requisição repetida não reescreve timestamps);
 * - a aritmética do cronômetro em UTC, sempre a partir de `started_at`,
 *   `paused_at` e `paused_seconds` persistidos — nunca de estado do navegador.
 *
 * Decisões de unidade (colunas INT UNSIGNED de segundos, timestamps DATETIME(3)):
 * - toda conversão ms → s usa `Math.round` (arredondamento, não truncamento),
 *   para que várias pausas curtas não percam segundo a segundo;
 * - resultados negativos são 0: relógio do app atrás de `started_at` nunca
 *   produz duração negativa;
 * - valores acima de INT UNSIGNED (4.294.967.295) são saturados, para que uma
 *   linha corrompida não estoure a escrita.
 *
 * "Tempo efetivo" = (agora − started_at) − pausas. Ao finalizar, o valor é
 * persistido em `duration_seconds` e passa a ser a fonte de verdade; a partir
 * daí `paused_at` é considerado já acumulado em `paused_seconds`.
 */
import { unprocessable } from './errors.js';
import { toIso } from './timestamps.js';

/** Limite físico de `paused_seconds`/`duration_seconds` (INT UNSIGNED). */
export const MAX_UNSIGNED_INT = 4294967295;

/**
 * Ações da execução.
 *
 * - `applyFrom`: status em que a ação realmente escreve timestamps/status;
 * - `noopFrom`: status em que a ação é idempotente (responde o estado atual,
 *   sem `UPDATE`) — protege contra duplo clique e reenvio do navegador;
 * - `target`: status resultante quando a ação é aplicada.
 */
export const EXECUTION_ACTIONS = Object.freeze({
  start: Object.freeze({
    applyFrom: Object.freeze(['planned']),
    noopFrom: Object.freeze(['in_progress']),
    target: 'in_progress',
  }),
  pause: Object.freeze({
    applyFrom: Object.freeze(['in_progress']),
    noopFrom: Object.freeze(['paused']),
    target: 'paused',
  }),
  resume: Object.freeze({
    applyFrom: Object.freeze(['paused']),
    noopFrom: Object.freeze(['in_progress']),
    target: 'in_progress',
  }),
  finish: Object.freeze({
    applyFrom: Object.freeze(['in_progress', 'paused']),
    noopFrom: Object.freeze([]),
    target: 'finished',
  }),
});

/**
 * Mensagens de recusa por (ação, status). O texto diz o próximo passo correto
 * em vez de apenas "transição inválida", porque a UI da execução vai exibi-lo.
 */
const BLOCKED_REASONS = Object.freeze({
  'start:paused': 'O treino está pausado: use a retomada para continuar.',
  'start:finished': 'Sessão finalizada não pode ser reiniciada.',
  'start:canceled': 'Sessão cancelada não pode ser iniciada.',
  'pause:planned': 'Inicie o treino antes de pausar.',
  'pause:finished': 'Sessão finalizada não pode ser pausada.',
  'pause:canceled': 'Sessão cancelada não pode ser pausada.',
  'resume:planned': 'Inicie o treino antes de retomar.',
  'resume:finished': 'Sessão finalizada não pode ser retomada.',
  'resume:canceled': 'Sessão cancelada não pode ser retomada.',
  'finish:planned': 'Inicie o treino antes de finalizar.',
  'finish:finished': 'Sessão já finalizada: a duração persistida não muda.',
  'finish:canceled': 'Sessão cancelada não pode ser finalizada.',
});

/**
 * Valida uma ação contra o status atual.
 * Devolve `'apply'` (deve escrever) ou `'noop'` (idempotente) e lança 422
 * `BUSINESS_RULE_VIOLATION` quando a ação não faz sentido no estado.
 */
export function assertExecutionAction(action, status) {
  const definition = EXECUTION_ACTIONS[action];
  if (!definition) throw unprocessable(`Ação de execução desconhecida: ${action}.`);
  if (definition.applyFrom.includes(status)) return 'apply';
  if (definition.noopFrom.includes(status)) return 'noop';
  throw unprocessable(
    BLOCKED_REASONS[`${action}:${status}`] ?? `Ação "${action}" inválida para o status "${status}".`,
  );
}

/** Normaliza um instante (Date, ISO ou DATETIME do MySQL) em milissegundos UTC. */
export function parseInstant(value) {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.getTime();
  const iso = toIso(value);
  if (!iso) return null;
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? null : ms;
}

/** Diferença em ms entre dois instantes; 0 quando algum falta ou é inválido. */
export function diffMs(from, to) {
  const start = parseInstant(from);
  const end = parseInstant(to);
  if (start === null || end === null) return 0;
  return Math.max(0, end - start);
}

/** Converte ms em segundos inteiros, arredondando e saturando no INT UNSIGNED. */
export function secondsFromMs(ms) {
  const value = Number(ms);
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.min(MAX_UNSIGNED_INT, Math.round(value / 1000));
}

/** Satura um valor em segundos no intervalo [0, INT UNSIGNED]. */
export function clampSeconds(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.min(MAX_UNSIGNED_INT, Math.floor(n));
}

/** Duração da pausa corrente ainda não acumulada (0 quando não há pausa aberta). */
export function openPauseMs(pausedAt, now) {
  if (pausedAt === null || pausedAt === undefined) return 0;
  return diffMs(pausedAt, now);
}

/**
 * `paused_seconds` após mais uma pausa: base persistida + pausa corrente
 * arredondada. A pausa aberta nunca é contada duas vezes, porque `paused_at`
 * e `paused_seconds` são atualizados na MESMA escrita.
 */
export function accumulatePausedSeconds(pausedSeconds, pausedAt, now) {
  const base = clampSeconds(pausedSeconds ?? 0);
  return clampSeconds(base + secondsFromMs(openPauseMs(pausedAt, now)));
}

/**
 * Tempo efetivo em ms: relógio de parede desde `started_at` (ou até
 * `finished_at`) menos todas as pausas. Quando `finishedAt` é informado, a
 * pausa corrente já deve ter sido acumulada em `pausedSeconds` — por isso
 * `pausedAt` é ignorado nesse cálculo (evita contar a mesma pausa duas vezes).
 */
export function effectiveDurationMs({ startedAt, pausedSeconds, pausedAt, finishedAt = null, now } = {}) {
  const end = finishedAt ?? now;
  const total = diffMs(startedAt, end);
  if (total === 0) return 0;
  const accumulated = clampSeconds(pausedSeconds ?? 0) * 1000;
  const open = finishedAt ? 0 : openPauseMs(pausedAt, now);
  return Math.max(0, total - accumulated - open);
}

/** Tempo efetivo em segundos (ver `effectiveDurationMs`). */
export function effectiveDurationSeconds(options = {}) {
  return secondsFromMs(effectiveDurationMs(options));
}

function toIsoOrNull(value) {
  const ms = parseInstant(value);
  return ms === null ? null : new Date(ms).toISOString();
}

/**
 * Projeta o estado de execução a partir da sessão mapeada (`mapSessionRow`).
 *
 * O cálculo é sempre do servidor: o navegador recebe `serverTime` +
 * `effectiveSeconds` e só desenha. Nenhum segundo é gravado no banco fora das
 * transições; fechar o navegador não pausa nem altera o treino.
 */
export function executionState(session, now = new Date()) {
  if (!session) return null;

  const status = session.status;
  const startedAt = session.startedAt ?? null;
  const finishedAt = session.finishedAt ?? null;
  const pausedAt = session.pausedAt ?? null;
  const pausedSeconds = clampSeconds(session.pausedSeconds ?? 0);

  const storedDuration =
    session.durationSeconds === null || session.durationSeconds === undefined
      ? null
      : clampSeconds(session.durationSeconds);

  const elapsedSeconds = secondsFromMs(diffMs(startedAt, finishedAt ?? now));
  const effectiveSeconds =
    storedDuration === null
      ? secondsFromMs(effectiveDurationMs({ startedAt, pausedSeconds, pausedAt, finishedAt, now }))
      : storedDuration;

  return {
    sessionId: Number(session.id),
    date: session.date ?? null,
    status,
    startedAt: toIsoOrNull(startedAt),
    finishedAt: toIsoOrNull(finishedAt),
    pausedAt: toIsoOrNull(pausedAt),
    pausedSeconds,
    durationSeconds: storedDuration,
    elapsedSeconds,
    effectiveSeconds,
    isRunning: status === 'in_progress',
    isPaused: status === 'paused',
    isFinished: status === 'finished',
    serverTime: toIsoOrNull(now),
  };
}
