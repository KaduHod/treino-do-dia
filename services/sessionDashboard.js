/**
 * View de leitura do modelo multi-sessão (Fase 5A.2.1).
 *
 * Este módulo NÃO escreve no banco e só é chamado quando
 * `FEATURES.multiSessionWorkouts` está ativo (ver `services/dashboard.js`).
 * Ele monta a mesma "view" que o dashboard legado entrega às partials, mas com
 * os dados da SESSÃO SELECIONADA:
 *
 * - sessões listadas por `sequence_in_day` (para o seletor);
 * - seleção explícita (`workout`) validada contra as sessões reais do dia,
 *   com fallback para a primeira;
 * - entradas com conclusão DERIVADA das séries (nunca agregados inventados);
 * - métricas somadas apenas da sessão selecionada.
 */
import { config } from '../config.js';
import { formatLongDate, todayISO } from '../lib/dates.js';
import { sessionService } from './sessionService.js';
import * as exerciseApi from './exerciseApi.js';

export const SESSION_STATUS_LABELS = Object.freeze({
  planned: 'Planejado',
  in_progress: 'Em andamento',
  paused: 'Pausado',
  finished: 'Concluído',
  canceled: 'Cancelado',
});

function toPositiveInt(value) {
  if (typeof value === 'number') return Number.isSafeInteger(value) && value > 0 ? value : null;
  if (typeof value !== 'string') return null;
  const text = value.trim();
  if (!/^\d+$/.test(text)) return null;
  const id = Number(text);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

/** Nome visual: nome do usuário quando existir; senão `Treino <sequence_in_day>`. */
export function sessionDisplayName(session) {
  const name = typeof session?.name === 'string' ? session.name.trim() : '';
  if (name) return name;
  const sequence = Number(session?.sequenceInDay);
  return `Treino ${Number.isInteger(sequence) && sequence > 0 ? sequence : 1}`;
}

export function sessionStatusLabel(status) {
  return SESSION_STATUS_LABELS[status] ?? String(status ?? '');
}

/**
 * Seleciona a sessão do dia. `workout` explícito (query de requisição) só vale
 * se existir na lista real do usuário; qualquer id inválido, ausente ou de
 * outra data cai na primeira sessão. Nunca inventa uma sessão.
 */
export function resolveSelectedSession(sessions, requestedWorkoutId) {
  const list = Array.isArray(sessions) ? sessions : [];
  if (!list.length) return null;
  const requested = toPositiveInt(requestedWorkoutId);
  if (requested !== null) {
    const found = list.find((session) => Number(session.id) === requested);
    if (found) return found;
  }
  return list[0] ?? null;
}

/** Quantidade de sessões realmente `finished` (canceladas/planejadas não contam). */
export function finishedSessionCount(sessions) {
  return (Array.isArray(sessions) ? sessions : []).filter((session) => session?.status === 'finished').length;
}

/**
 * Aviso informativo a partir de DUAS sessões finalizadas. Zero/uma → null.
 * O status vem do banco/serviço; entradas ou séries concluídas não contam.
 */
export function finishedSessionsNotice(sessions, { date, today = todayISO() } = {}) {
  const finished = finishedSessionCount(sessions);
  if (finished < 2) return null;
  return date === today
    ? `Você concluiu ${finished} treinos hoje.`
    : `${finished} treinos concluídos neste dia.`;
}

/** Normaliza as duas formas de conclusão (listDay × getSession) para a UI. */
export function normalizeCompletion(completion) {
  const totalSets = Number(completion?.totalSets ?? completion?.setsCount ?? 0) || 0;
  const completedSets = Number(completion?.completedSets ?? completion?.completedSetsCount ?? 0) || 0;
  return {
    totalSets,
    completedSets,
    allCompleted: completion?.allCompleted
      ?? completion?.allSetsCompleted
      ?? (totalSets > 0 && completedSets === totalSets),
    actualReps: Number(completion?.actualReps ?? 0) || 0,
    volumeKg: Number(completion?.volumeKg ?? 0) || 0,
  };
}

/** Rótulo textual honesto: sem séries → "—" (nunca "0/0"). */
export function entryStatusLabel(completion) {
  const summary = normalizeCompletion(completion);
  if (summary.totalSets === 0) return '—';
  if (summary.allCompleted) return 'Concluído';
  return `${summary.completedSets}/${summary.totalSets} séries`;
}

function mapEntry(entry, catalog) {
  const exercise = catalog.getCachedExercise?.(entry.exerciseId);
  const completion = normalizeCompletion(entry.completion);
  return {
    id: entry.id,
    workoutId: entry.workoutId,
    exerciseId: entry.exerciseId,
    exerciseName: entry.exerciseName ?? '',
    name: exercise?.name || entry.exerciseName || `Exercício #${entry.exerciseId}`,
    groups: exercise?.groups ?? [],
    primaryGroup: exercise?.primaryGroup || exercise?.groups?.[0] || '',
    position: entry.position ?? null,
    notes: entry.notes ?? null,
    sets: Array.isArray(entry.sets) ? entry.sets : [],
    completion,
    statusLabel: entryStatusLabel(completion),
    done: completion.allCompleted,
  };
}

function summarize(entries, selected) {
  const totals = entries.reduce(
    (accumulator, entry) => {
      accumulator.reps += Number(entry.completion.actualReps) || 0;
      accumulator.volume += Number(entry.completion.volumeKg) || 0;
      return accumulator;
    },
    { reps: 0, volume: 0 },
  );
  const sessionCompletion = normalizeCompletion(selected?.completion);
  const sets = sessionCompletion.totalSets
    || entries.reduce((total, entry) => total + entry.completion.totalSets, 0);
  const doneSets = sessionCompletion.totalSets
    ? sessionCompletion.completedSets
    : entries.reduce((total, entry) => total + entry.completion.completedSets, 0);

  return {
    total: entries.length,
    done: entries.filter((entry) => entry.done).length,
    sets,
    doneSets,
    reps: Math.round(totals.reps),
    volume: Math.round(totals.volume),
  };
}

function toUiSession(session, selectedId) {
  const completion = normalizeCompletion(session.completion);
  return {
    id: Number(session.id),
    sequenceInDay: Number(session.sequenceInDay),
    name: session.name ?? '',
    displayName: sessionDisplayName(session),
    status: session.status,
    statusLabel: sessionStatusLabel(session.status),
    notes: session.notes ?? null,
    durationSeconds: session.durationSeconds ?? null,
    completion,
    selected: Number(session.id) === Number(selectedId),
  };
}

/**
 * Fábrica com dependências injetáveis (testes usam dublês; a aplicação usa os
 * singletons). Nunca chama `workoutStore`/rotas legadas.
 */
export function createMultiSessionDashboard({
  sessions = sessionService,
  catalog = exerciseApi,
  userId = config.database.defaultUserId,
  today = () => todayISO(),
} = {}) {
  async function build({ date, search = '', group = '', workoutId = null }) {
    let catalogView = {
      exercises: [],
      groups: [],
      search: String(search ?? '').trim(),
      group: String(group ?? '').trim(),
    };
    let catalogError = null;
    try {
      catalogView = await catalog.getCatalog({ search, group });
    } catch (error) {
      catalogError = error.message;
    }

    let sessionsList = await sessions.listDay(date);
    let selected = resolveSelectedSession(sessionsList, workoutId);
    let detail = selected ? await sessions.getSession(selected.id) : null;

    // Sessão removida entre a listagem e a leitura: relê uma vez e usa o
    // fallback válido. A UI nunca mistura dados de sessões diferentes.
    if (selected && !detail) {
      sessionsList = await sessions.listDay(date);
      selected = resolveSelectedSession(sessionsList, null);
      detail = selected ? await sessions.getSession(selected.id) : null;
    }

    const entries = (detail?.entries ?? []).map((entry) => mapEntry(entry, catalog));
    const selectedId = selected ? Number(selected.id) : null;
    const uiSessions = sessionsList.map((session) => toUiSession(session, selectedId));
    const selectedUi = uiSessions.find((session) => session.id === selectedId) ?? null;
    const stats = summarize(entries, selected);

    return {
      date,
      dateLabel: formatLongDate(date),
      isToday: date === today(),
      multiSession: true,
      userId,
      sessions: uiSessions,
      sessionIds: uiSessions.map((session) => session.id),
      selectedWorkoutId: selectedId,
      selectedSession: selectedUi,
      finishedNotice: finishedSessionsNotice(sessionsList, { date, today: today() }),
      entries,
      stats,
      registeredIds: new Set(entries.map((entry) => entry.exerciseId)),
      elapsedSeconds: Number.isFinite(selected?.durationSeconds) ? selected.durationSeconds : null,
      routineCount: null,
      exercises: catalogView.exercises,
      groups: catalogView.groups,
      filters: { search: catalogView.search, group: catalogView.group },
      catalogError,
    };
  }

  return { build };
}

export const multiSessionDashboard = createMultiSessionDashboard();

export function buildMultiSessionDayView(options) {
  return multiSessionDashboard.build(options);
}

