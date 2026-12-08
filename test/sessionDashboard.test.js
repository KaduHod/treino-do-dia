import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  createMultiSessionDashboard,
  entryStatusLabel,
  finishedSessionCount,
  finishedSessionsNotice,
  normalizeCompletion,
  resolveSelectedSession,
  sessionDisplayName,
  sessionStatusLabel,
} from '../services/sessionDashboard.js';
import { deriveCompletion } from '../lib/workoutRules.js';

const CATALOG = {
  12: { id: 12, name: 'Supino reto', groups: ['Peitoral', 'Tríceps'], primaryGroup: 'Peitoral' },
  13: { id: 13, name: 'Remada', groups: ['Costas'], primaryGroup: 'Costas' },
};

function session(overrides = {}) {
  return {
    id: 10,
    sequenceInDay: 1,
    name: '',
    status: 'planned',
    durationSeconds: null,
    completion: { setsCount: 2, completedSetsCount: 1, allSetsCompleted: false },
    ...overrides,
  };
}

function entry(overrides = {}) {
  return {
    id: 100,
    workoutId: 10,
    exerciseId: 12,
    exerciseName: 'Supino reto',
    position: 1,
    notes: null,
    sets: [],
    completion: deriveCompletion([]),
    ...overrides,
  };
}

function fakeDeps({ sessions = [], details = new Map(), listSequence = null, catalogError = null } = {}) {
  const listCalls = [];
  let listIndex = 0;
  return {
    sessions: {
      async listDay(date) {
        listCalls.push(date);
        if (listSequence) {
          const value = listSequence[Math.min(listIndex, listSequence.length - 1)];
          listIndex += 1;
          return value;
        }
        return sessions;
      },
      async getSession(id) {
        return details.get(Number(id)) ?? null;
      },
    },
    catalog: {
      async getCatalog({ search = '', group = '' } = {}) {
        if (catalogError) throw new Error(catalogError);
        return { exercises: Object.values(CATALOG), groups: ['Peitoral', 'Costas'], search, group };
      },
      getCachedExercise(id) {
        return catalogError ? null : (CATALOG[id] ?? null);
      },
    },
    userId: 7,
    today: () => '2026-12-06',
    listCalls,
  };
}

test('nome visual usa o nome do usuário ou deriva Treino N sem persistir nada', () => {
  const auto = session({ sequenceInDay: 2, name: '' });
  assert.equal(sessionDisplayName(auto), 'Treino 2');
  assert.equal(auto.name, '', 'o nome automático não pode ser gravado no objeto/banco');
  assert.equal(sessionDisplayName(session({ sequenceInDay: 1, name: '  Peito  ' })), 'Peito');
  assert.equal(sessionDisplayName(session({ sequenceInDay: null, name: null })), 'Treino 1');
});

test('status usa rótulos reais e mantém valor desconhecido visível', () => {
  assert.equal(sessionStatusLabel('planned'), 'Planejado');
  assert.equal(sessionStatusLabel('in_progress'), 'Em andamento');
  assert.equal(sessionStatusLabel('paused'), 'Pausado');
  assert.equal(sessionStatusLabel('finished'), 'Concluído');
  assert.equal(sessionStatusLabel('canceled'), 'Cancelado');
  assert.equal(sessionStatusLabel('archived'), 'archived');
});

test('seleção explícita só vale se a sessão pertence ao dia; senão usa a primeira', () => {
  const list = [session({ id: 10 }), session({ id: 11, sequenceInDay: 2 })];
  assert.equal(resolveSelectedSession(list, '11').id, 11);
  assert.equal(resolveSelectedSession(list, 999).id, 10);
  assert.equal(resolveSelectedSession(list, 'abc').id, 10);
  assert.equal(resolveSelectedSession([], 11), null);
});

test('aviso de treinos concluídos exige duas sessões finished e status reais', () => {
  const planned = session({ id: 1, status: 'planned' });
  const canceled = session({ id: 2, status: 'canceled' });
  const finished = session({ id: 3, status: 'finished' });
  assert.equal(finishedSessionCount([planned, canceled]), 0);
  assert.equal(finishedSessionsNotice([finished], { date: '2026-12-06', today: '2026-12-06' }), null);
  assert.equal(
    finishedSessionsNotice([finished, { ...finished, id: 4 }], { date: '2026-12-06', today: '2026-12-06' }),
    'Você concluiu 2 treinos hoje.',
  );
  assert.equal(
    finishedSessionsNotice([finished, { ...finished, id: 4 }], { date: '2026-12-05', today: '2026-12-06' }),
    '2 treinos concluídos neste dia.',
  );
  assert.equal(
    finishedSessionsNotice([finished, planned, canceled], { date: '2026-12-06', today: '2026-12-06' }),
    null,
  );
});

test('normalizeCompletion/entryStatusLabel derivam das séries sem inventar 0/0', () => {
  assert.equal(entryStatusLabel({}), '—');
  assert.equal(entryStatusLabel({ totalSets: 0, completedSets: 0 }), '—');
  assert.equal(entryStatusLabel({ totalSets: 3, completedSets: 1 }), '1/3 séries');
  assert.equal(entryStatusLabel({ totalSets: 3, completedSets: 3 }), 'Concluído');
  assert.deepEqual(normalizeCompletion({ setsCount: '2', completedSetsCount: '1' }), {
    totalSets: 2,
    completedSets: 1,
    allCompleted: false,
    actualReps: 0,
    volumeKg: 0,
  });
});

test('view seleciona a sessão explícita e soma apenas as métricas dela', async () => {
  const setsA = [
    { completed: true, actualReps: 10, actualWeightKg: 20 },
    { completed: true, actualReps: 10, actualWeightKg: 20 },
  ];
  const setsB = [
    { completed: true, actualReps: 5, actualWeightKg: 10 },
    { completed: false, actualReps: 99, actualWeightKg: 99 },
  ];
  const deps = fakeDeps({
    sessions: [
      session({ id: 10, sequenceInDay: 1 }),
      session({ id: 11, sequenceInDay: 2, name: 'Peito e tríceps', status: 'finished', completion: { setsCount: 4, completedSetsCount: 3, allSetsCompleted: false } }),
    ],
    details: new Map([
      [10, { id: 10, entries: [entry({ id: 100, sets: setsA, completion: deriveCompletion(setsA) })] }],
      [
        11,
        {
          id: 11,
          entries: [
            entry({ id: 201, exerciseId: 12, sets: setsA, completion: deriveCompletion(setsA) }),
            entry({ id: 202, exerciseId: 13, sets: setsB, completion: deriveCompletion(setsB) }),
          ],
        },
      ],
    ]),
  });
  const dashboard = createMultiSessionDashboard(deps);

  const view = await dashboard.build({ date: '2026-12-06', workoutId: '11' });

  assert.equal(view.multiSession, true);
  assert.equal(view.userId, 7);
  assert.equal(view.selectedWorkoutId, 11);
  assert.equal(view.selectedSession.displayName, 'Peito e tríceps');
  assert.deepEqual(view.sessionIds, [10, 11]);
  assert.equal(view.sessions.find((item) => item.id === 10).selected, false);
  assert.equal(view.entries.length, 2);
  assert.equal(view.entries[0].id, 201);
  assert.equal(view.entries[0].name, 'Supino reto');
  assert.equal(view.entries[0].statusLabel, 'Concluído');
  assert.equal(view.entries[1].statusLabel, '1/2 séries');
  assert.equal(view.stats.sets, 4);
  assert.equal(view.stats.doneSets, 3);
  assert.equal(view.stats.done, 1);
  assert.equal(view.stats.reps, 25);
  assert.equal(view.stats.volume, 450);
  assert.deepEqual([...view.registeredIds].sort(), [12, 13]);
  assert.equal(view.isToday, true);
});

test('id inválido/ausente cai na primeira sessão e usa suas entradas', async () => {
  const deps = fakeDeps({
    sessions: [session({ id: 10 }), session({ id: 11, sequenceInDay: 2 })],
    details: new Map([[10, { id: 10, entries: [entry({ id: 100 })] }], [11, { id: 11, entries: [] }]]),
  });
  const view = await createMultiSessionDashboard(deps).build({ date: '2026-12-06', workoutId: '999' });
  assert.equal(view.selectedWorkoutId, 10);
  assert.equal(view.entries[0].id, 100);
});

test('sessão excluída entre listar e abrir relê uma vez e usa o fallback real', async () => {
  const first = [session({ id: 99, sequenceInDay: 1 }), session({ id: 11, sequenceInDay: 2 })];
  const second = [session({ id: 11, sequenceInDay: 2 })];
  const deps = fakeDeps({
    listSequence: [first, second],
    details: new Map([[11, { id: 11, entries: [entry({ id: 201, workoutId: 11 })] }]]),
  });
  const view = await createMultiSessionDashboard(deps).build({ date: '2026-12-06', workoutId: '99' });
  assert.equal(deps.listCalls.length, 2);
  assert.equal(view.selectedWorkoutId, 11);
  assert.equal(view.entries[0].id, 201);
  assert.equal(view.selectedSession.id, 11);
});

test('dia vazio não inventa sessão, entradas ou aviso', async () => {
  const deps = fakeDeps({ sessions: [], details: new Map() });
  const view = await createMultiSessionDashboard(deps).build({ date: '2026-12-06' });
  assert.equal(view.selectedWorkoutId, null);
  assert.equal(view.selectedSession, null);
  assert.deepEqual(view.sessions, []);
  assert.deepEqual(view.entries, []);
  assert.deepEqual(view.stats, { total: 0, done: 0, sets: 0, doneSets: 0, reps: 0, volume: 0 });
  assert.equal(view.finishedNotice, null);
});

test('falha do catálogo não impede a leitura da sessão', async () => {
  const deps = fakeDeps({
    sessions: [session({ id: 10 })],
    details: new Map([[10, { id: 10, entries: [entry({ id: 100, exerciseName: 'Snapshot antigo' })] }]]),
    catalogError: 'API fora do ar',
  });
  const view = await createMultiSessionDashboard(deps).build({ date: '2026-12-06' });
  assert.equal(view.catalogError, 'API fora do ar');
  assert.equal(view.entries[0].name, 'Snapshot antigo');
  assert.deepEqual(view.exercises, []);
});

