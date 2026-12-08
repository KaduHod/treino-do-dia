import * as exerciseApi from './exerciseApi.js';
import * as workoutStore from './workoutStore.js';
import { FEATURES, isFeatureEnabled } from '../lib/features.js';
import { formatLongDate, todayISO } from '../lib/dates.js';
import { parseReps, volumeOf } from '../lib/reps.js';
import { buildMultiSessionDayView } from './sessionDashboard.js';

function enrichEntry(entry) {
  const exercise = exerciseApi.getCachedExercise(entry.exerciseId);
  const repInfo = parseReps(entry.reps);

  return {
    ...entry,
    name: exercise?.name || entry.exerciseName || `Exercício #${entry.exerciseId}`,
    groups: exercise?.groups ?? [],
    primaryGroup: exercise?.primaryGroup || exercise?.groups?.[0] || '',
    repInfo,
    volume: Math.round(volumeOf(entry.reps, entry.weight) * 10) / 10,
  };
}

function summarize(entries) {
  const totals = entries.reduce(
    (accumulator, entry) => {
      accumulator.sets += entry.repInfo?.sets ?? 0;
      accumulator.reps += entry.repInfo?.totalReps ?? 0;
      accumulator.volume += entry.volume;
      return accumulator;
    },
    { sets: 0, reps: 0, volume: 0 },
  );

  return {
    total: entries.length,
    done: entries.filter((entry) => entry.done).length,
    sets: Math.round(totals.sets),
    reps: Math.round(totals.reps),
    volume: Math.round(totals.volume),
  };
}

async function legacyStatsView(date, store) {
  const day = await store.getDay(date);
  const entries = (day?.entries ?? []).map(enrichEntry);

  return {
    date,
    dateLabel: formatLongDate(date),
    isToday: date === todayISO(),
    entries,
    stats: summarize(entries),
    registeredIds: new Set(entries.map((entry) => entry.exerciseId)),
    elapsedSeconds: null,
    routineCount: null,
  };
}

async function legacyDayView({ date, search = '', group = '' }, store) {
  let catalog = { exercises: [], groups: [], search: String(search ?? '').trim(), group: String(group ?? '').trim() };
  let catalogError = null;

  try {
    catalog = await exerciseApi.getCatalog({ search, group });
  } catch (error) {
    catalogError = error.message;
  }

  const statsView = await legacyStatsView(date, store);

  return {
    ...statsView,
    exercises: catalog.exercises,
    groups: catalog.groups,
    filters: { search: catalog.search, group: catalog.group },
    catalogError,
  };
}

/**
 * Fábrica de leitura do dashboard com caminho legado e multi-sessão isolados.
 *
 * - flag desligado: usa `workoutStore.getDay` como sempre (app legado intacto);
 * - flag ligado: usa apenas `sessionService` (via `sessionDashboard`), sem
 *   nenhuma leitura que dependa de "um treino por data".
 *
 * `features`, `legacyStore` e `multi` são injetáveis apenas para testes; a
 * aplicação usa o objeto congelado `FEATURES` e os singletons.
 */
export function createDashboard({
  features = FEATURES,
  legacyStore = workoutStore,
  multi = buildMultiSessionDayView,
} = {}) {
  const multiEnabled = () => isFeatureEnabled('multiSessionWorkouts', features);

  async function buildStatsView(date, { workoutId = null } = {}) {
    if (multiEnabled()) return multi({ date, workoutId });
    return legacyStatsView(date, legacyStore);
  }

  async function buildDayView({ date, search = '', group = '', workoutId = null }) {
    if (multiEnabled()) return multi({ date, search, group, workoutId });
    return legacyDayView({ date, search, group }, legacyStore);
  }

  return { buildStatsView, buildDayView };
}

const defaultDashboard = createDashboard();

export function buildStatsView(date, options = {}) {
  return defaultDashboard.buildStatsView(date, options);
}

export function buildDayView(options) {
  return defaultDashboard.buildDayView(options);
}
