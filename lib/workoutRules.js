/**
 * Regras puras de validação e derivação do modelo de sessões, entradas e séries
 * (Fase 5A.1).
 *
 * Este módulo NÃO acessa o banco: recebe valores crus (body/query/linhas) e
 * devolve valores normalizados ou lança AppError (400/422). É compartilhado
 * pelos serviços novos e pelos testes com duplos.
 */
import { isValidISODate } from './dates.js';
import { badRequest, unprocessable } from './errors.js';

export const LIMITS = Object.freeze({
  name: 120,
  notes: 500,
  setNotes: 255,
  exerciseName: 150,
  maxWeightKg: 1000,
  maxReps: 9999,
  // Teto de negócio para séries por exercício — usado tanto na numeração
  // automática (MAX + 1) quanto na manual (setNumber), para que a API não
  // aceite um número que ela mesma nunca geraria.
  maxSets: 100,
});

/** Limite físico de SMALLINT UNSIGNED (sequence_in_day, position, set_number). */
export const SMALLINT_UNSIGNED_MAX = 65535;

export const SESSION_STATUSES = Object.freeze(['planned', 'in_progress', 'paused', 'finished', 'canceled']);

/**
 * Status que dependem do cronômetro/execução da sessão (Fase 5B). Na 5A.1 eles
 * são recusados explicitamente: mudá-los sem started_at/finished_at/duration
 * produziria sessões artificialmente pausadas/finalizadas/em execução.
 */
const EXECUTION_STATUSES = Object.freeze(['in_progress', 'paused', 'finished']);

const STATUS_TRANSITIONS = Object.freeze({
  planned: Object.freeze(['in_progress', 'canceled']),
  in_progress: Object.freeze(['paused', 'finished', 'canceled']),
  paused: Object.freeze(['in_progress', 'finished', 'canceled']),
  finished: Object.freeze([]),
  canceled: Object.freeze([]),
});

function isBlank(value) {
  return typeof value === 'string' && value.trim() === '';
}

/**
 * Converte somente inteiros de fato: number inteiro ou string decimal sem
 * sinais extras. Arrays, booleanos, objetos e strings com espaços são
 * rejeitados — `Number([])`/`Number('  ')` viravam 0 silenciosamente.
 */
function toOptionalInt(value) {
  if (value === null || value === undefined) return null;
  if (typeof value === 'number') return Number.isSafeInteger(value) ? value : null;
  if (typeof value !== 'string') return null;
  const text = value.trim();
  if (!text || !/^[+-]?\d+$/.test(text)) return null;
  const n = Number(text);
  return Number.isSafeInteger(n) ? n : null;
}

/**
 * Converte decimais (aceita vírgula) sem transformar arrays/espaços/booleanos
 * em números válidos.
 */
function toNullableNumber(value) {
  if (value === null || value === undefined) return null;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const text = value.trim().replace(',', '.');
  if (!text || !/^[+-]?(\d+(\.\d*)?|\.\d+)$/.test(text)) return null;
  const n = Number(text);
  return Number.isFinite(n) ? n : null;
}

function parseCount(raw, label) {
  if (raw === null || raw === undefined || raw === '' || isBlank(raw)) return null;
  const n = toOptionalInt(raw);
  if (n === null) throw badRequest(`${label} inválido.`);
  return n;
}

export function parsePositiveInt(value, { field = 'Identificador', max = Number.MAX_SAFE_INTEGER } = {}) {
  const n = toOptionalInt(value);
  if (n === null || n < 1 || n > max) throw badRequest(`${field} inválido.`);
  return n;
}

export function normalizeWorkoutDate(value) {
  if (!isValidISODate(value)) throw badRequest('Data do treino inválida.');
  return value;
}

function optionalText(value, max, label) {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'string') throw badRequest(`${label} inválido.`);
  const trimmed = value.trim();
  if (trimmed.length > max) throw badRequest(`${label} excede ${max} caracteres.`);
  return trimmed.length ? trimmed : null;
}

export function normalizeSessionName(value) {
  return optionalText(value, LIMITS.name, 'Nome da sessão') ?? '';
}

export function normalizeSessionNotes(value) {
  return optionalText(value, LIMITS.notes, 'Observações da sessão');
}

export function normalizeEntryNotes(value) {
  return optionalText(value, LIMITS.notes, 'Observações do exercício');
}

export function normalizeSetNotes(value) {
  return optionalText(value, LIMITS.setNotes, 'Observações da série');
}

export function normalizeExerciseName(value) {
  return optionalText(value, LIMITS.exerciseName, 'Nome do exercício') ?? '';
}

export function normalizeWeightKg(value, { field = 'Carga', allowNull = true } = {}) {
  if (value === null || value === undefined || value === '' || isBlank(value)) {
    return allowNull ? null : 0;
  }
  const n = toNullableNumber(value);
  if (n === null || n < 0 || n > LIMITS.maxWeightKg) {
    throw badRequest(`${field} deve estar entre 0 e ${LIMITS.maxWeightKg} kg.`);
  }
  return Math.round(n * 100) / 100;
}

export function normalizeRepsRange(input = {}, { field = 'Repetições', required = false } = {}) {
  const source = input ?? {};
  const exact = source.exact ?? source.reps ?? null;

  let lower;
  let upper;
  if (exact !== null && exact !== undefined && exact !== '') {
    lower = parseCount(exact, field);
    upper = lower;
  } else {
    lower = parseCount(source.min ?? source.minReps, `${field}: mínimo`);
    upper = parseCount(source.max ?? source.maxReps, `${field}: máximo`);
  }

  if (lower === null && upper === null) {
    if (required) throw badRequest(`${field} obrigatórias.`);
    return { min: null, max: null };
  }
  if (lower === null) lower = upper;
  if (upper === null) upper = lower;
  if (lower < 1) throw badRequest(`${field}: mínimo deve ser >= 1.`);
  if (upper > LIMITS.maxReps) throw badRequest(`${field} excede ${LIMITS.maxReps}.`);
  if (lower > upper) throw badRequest(`${field}: mínimo não pode ser maior que o máximo.`);
  return { min: lower, max: upper };
}

export function normalizeActualReps(value, { field = 'Repetições realizadas' } = {}) {
  if (value === null || value === undefined || value === '' || isBlank(value)) return null;
  const n = toOptionalInt(value);
  if (n === null || n < 0 || n > LIMITS.maxReps) {
    throw badRequest(`${field} deve estar entre 0 e ${LIMITS.maxReps}.`);
  }
  return n;
}

export function normalizeSetNumber(value) {
  if (value === null || value === undefined || value === '' || isBlank(value)) return null;
  return parsePositiveInt(value, { field: 'Número da série', max: LIMITS.maxSets });
}

/**
 * Numeração automática (MAX + 1) usa o mesmo teto da numeração manual e o
 * limite físico da coluna SMALLINT UNSIGNED. Sem isso, a API poderia gravar
 * `set_number = 101` que a própria validação manual recusaria.
 */
export function ensureGeneratedNumber(value, { field, max }) {
  if (!Number.isInteger(value) || value < 1) {
    throw unprocessable(`${field} inválido.`);
  }
  if (value > max) {
    throw unprocessable(`${field} excedeu o limite de ${max}.`);
  }
  return value;
}

export function normalizeCompleted(value) {
  if (typeof value === 'boolean') return value;
  if (value === null || value === undefined || value === '' || value === 0 || value === '0') return false;
  if (value === 1 || value === '1') return true;
  if (typeof value === 'string') {
    const text = value.trim().toLowerCase();
    if (['true', 'on', 'yes', 'sim'].includes(text)) return true;
    if (['false', 'off', 'no', 'nao', 'não'].includes(text)) return false;
  }
  throw badRequest('Indicador de conclusão inválido.');
}

export function normalizeStatus(value) {
  if (!SESSION_STATUSES.includes(value)) throw badRequest('Status da sessão inválido.');
  return value;
}

/**
 * Status aceito na CRIAÇÃO de sessões (Fase 5A.1/5A.2.1): sempre `planned`.
 * Status de execução na criação (in_progress/paused/finished) é recusado com 400
 * antes de tocar no banco ou no catálogo. `canceled` também não é um estado
 * inicial válido pela API.
 */
export function normalizeCreateSessionStatus(status) {
  if (status === undefined || status === null || status === '') return 'planned';
  if (status !== 'planned') {
    throw badRequest(
      'Sessões novas são criadas como "planned"; para iniciar a execução use POST /api/workouts/:workoutId/start.',
    );
  }
  return 'planned';
}

export function canTransitionStatus(from, to) {
  if (from === to) return true;
  const allowed = STATUS_TRANSITIONS[from];
  return Array.isArray(allowed) && allowed.includes(to);
}

export function assertStatusTransition(from, to) {
  if (!canTransitionStatus(from, to)) {
    throw unprocessable(`Transição de status inválida: ${from} → ${to}.`);
  }
  return to;
}

/**
 * `in_progress`, `paused` e `finished` exigem started_at/finished_at/duration
 * coerentes, que só o motor de execução (Fase 5B) sabe produzir. O PATCH
 * genérico continua recusando esses status: eles têm endpoints dedicados, com
 * as transições e o cronômetro do servidor. `canceled` segue permitido porque
 * não depende de cronômetro.
 */
export function assertExecutionStatusSupported(to) {
  if (EXECUTION_STATUSES.includes(to)) {
    throw unprocessable(
      `Status "${to}" é controlado pela execução de treino; use POST /api/workouts/:workoutId/{start|pause|resume|finish}.`,
    );
  }
  return to;
}

/**
 * Mescla um PATCH de faixa de repetições com os valores atuais: campos não
 * enviados são preservados (antes, enviar só o mínimo zerava o máximo).
 * Enviar `plannedReps`/`reps` define mínimo = máximo explicitamente.
 */
export function mergeRepsRange(changes = {}, current = {}, { field = 'Repetições planejadas' } = {}) {
  const source = changes ?? {};
  const has = (key) => Object.prototype.hasOwnProperty.call(source, key);

  const exact = has('plannedReps') ? source.plannedReps : has('reps') ? source.reps : undefined;
  if (exact !== undefined && exact !== null && exact !== '' && !isBlank(exact)) {
    return normalizeRepsRange({ reps: exact }, { field });
  }

  const currentMin = current?.plannedRepsMin ?? current?.planned_reps_min ?? null;
  const currentMax = current?.plannedRepsMax ?? current?.planned_reps_max ?? null;

  const nextMin = has('plannedRepsMin') ? source.plannedRepsMin : has('min') ? source.min : currentMin;
  const nextMax = has('plannedRepsMax') ? source.plannedRepsMax : has('max') ? source.max : currentMax;

  return normalizeRepsRange({ min: nextMin, max: nextMax }, { field });
}

/**
 * Nome histórico do exercício. A fonte é SEMPRE o catálogo (API Go): o nome
 * enviado pelo navegador é ignorado. Truncamos no limite da coluna e usamos um
 * rótulo determinístico se o catálogo vier sem nome.
 */
export function exerciseSnapshotName(exerciseId, catalogName) {
  const text = typeof catalogName === 'string' ? catalogName.trim() : '';
  const fallback = `Exercício #${exerciseId}`;
  return (text || fallback).slice(0, LIMITS.exerciseName);
}

/** Considera `true`, `1` e `'1'` como série concluída (linhas do MySQL vêm 0/1). */
export function isCompletedSet(set) {
  if (!set) return false;
  const value = set.completed;
  return value === true || value === 1 || value === '1';
}

/**
 * Conclusão da entrada é DERIVADA das séries (nunca um agregado persistido):
 * - totalSets/completedSets contam as séries;
 * - allCompleted só é true com ao menos uma série e todas concluídas;
 * - reps realizadas e volume consideram APENAS séries concluídas: uma série
 *   não concluída pode ter valores digitados, mas não é desempenho realizado;
 * - volumeKg ignora carga nula/0 (peso corporal) e reps ausentes/zero.
 */
export function deriveCompletion(sets = []) {
  const list = Array.isArray(sets) ? sets : [];
  const totalSets = list.length;
  const completed = list.filter(isCompletedSet);
  const completedSets = completed.length;

  let actualReps = 0;
  let volumeKg = 0;
  for (const set of completed) {
    const reps = toNullableNumber(set.actualReps ?? set.actual_reps);
    const weight = toNullableNumber(set.actualWeightKg ?? set.actual_weight_kg);
    if (reps !== null && reps > 0) actualReps += reps;
    if (reps !== null && reps > 0 && weight !== null && weight > 0) {
      volumeKg += reps * weight;
    }
  }

  return {
    totalSets,
    completedSets,
    allCompleted: totalSets > 0 && completedSets === totalSets,
    actualReps: Math.round(actualReps),
    volumeKg: Math.round(volumeKg * 10) / 10,
  };
}
