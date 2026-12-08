import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createDashboard } from '../services/dashboard.js';

const LEGACY_DAY = {
  entries: [
    {
      exerciseId: 12,
      exerciseName: 'Supino',
      reps: '3x10',
      weight: 20,
      done: true,
    },
  ],
};

test('flag desligado usa somente workoutStore legado', async () => {
  const calls = [];
  const legacyStore = {
    async getDay(date) {
      calls.push(date);
      return LEGACY_DAY;
    },
  };
  const dashboard = createDashboard({
    features: { multiSessionWorkouts: false },
    legacyStore,
    multi: async () => {
      throw new Error('não deveria usar o caminho multi-sessão');
    },
  });

  const view = await dashboard.buildStatsView('2026-12-06');

  assert.deepEqual(calls, ['2026-12-06']);
  assert.equal(view.multiSession, undefined);
  assert.equal(view.entries[0].exerciseId, 12);
  assert.equal(view.stats.total, 1);
});

test('flag ligado não toca no legado e recebe o workoutId explícito', async () => {
  const calls = [];
  const multiView = { multiSession: true, selectedWorkoutId: 11, entries: [], stats: { total: 0 } };
  const dashboard = createDashboard({
    features: { multiSessionWorkouts: true },
    legacyStore: {
      async getDay() {
        throw new Error('caminho legado proibido com flag ativo');
      },
    },
    multi: async (options) => {
      calls.push(options);
      return multiView;
    },
  });

  const stats = await dashboard.buildStatsView('2026-12-06', { workoutId: 11 });
  const day = await dashboard.buildDayView({ date: '2026-12-06', search: 'sup', group: 'Peito', workoutId: '11' });

  assert.deepEqual(stats, multiView);
  assert.deepEqual(day, multiView);
  assert.deepEqual(calls, [
    { date: '2026-12-06', workoutId: 11 },
    { date: '2026-12-06', search: 'sup', group: 'Peito', workoutId: '11' },
  ]);
});
