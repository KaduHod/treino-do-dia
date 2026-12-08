import assert from 'node:assert/strict';
import { test } from 'node:test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ejs from 'ejs';

import { muscleIconGroup } from '../lib/muscleIcons.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const formatNumber = (value) => String(Number(value) || 0);
const roleLabel = (value) => value ?? '';

function render(partial, data = {}) {
  return ejs.renderFile(path.join(ROOT, 'views/partials', partial), {
    formatNumber,
    roleLabel,
    muscleIconGroup,
    ...data,
  });
}

const EXERCISE = {
  id: 12,
  name: 'Supino reto',
  primaryGroup: 'Peitoral',
  groups: ['Peitoral', 'Tríceps'],
  description: 'Exercício de empurrar.',
  mappings: [],
  info_link: '',
};

function session(id, sequenceInDay, overrides = {}) {
  return {
    id,
    sequenceInDay,
    name: '',
    displayName: `Treino ${sequenceInDay}`,
    status: 'planned',
    statusLabel: 'Planejado',
    selected: false,
    completion: { totalSets: 0, completedSets: 0, allCompleted: false },
    ...overrides,
  };
}

function multiView(overrides = {}) {
  return {
    date: '2026-12-06',
    dateLabel: 'Sábado, 06 de dezembro de 2026',
    isToday: true,
    multiSession: true,
    userId: 7,
    selectedWorkoutId: 11,
    selectedSession: { id: 11, displayName: 'Peito e tríceps', status: 'finished', statusLabel: 'Concluído' },
    sessions: [
      session(10, 1),
      session(11, 2, { name: 'Peito e tríceps', displayName: 'Peito e tríceps', status: 'finished', statusLabel: 'Concluído', selected: true }),
    ],
    entries: [
      {
        id: 100,
        workoutId: 11,
        exerciseId: 12,
        exerciseName: 'Supino reto',
        name: 'Supino reto',
        groups: ['Peitoral', 'Tríceps'],
        primaryGroup: 'Peitoral',
        statusLabel: '1/2 séries',
        done: false,
        completion: { totalSets: 2, completedSets: 1, allCompleted: false },
        sets: [{ setNumber: 1, plannedRepsMin: 8, plannedRepsMax: 10, actualReps: 9, completed: true }],
      },
    ],
    finishedNotice: null,
    stats: { total: 1, done: 0, sets: 2, doneSets: 1, reps: 9, volume: 180 },
    registeredIds: new Set([12]),
    ...overrides,
  };
}

const MULTI_ENTRY = multiView().entries[0];

test('seletor lista sessões reais, nome automático, status e navegação HTMX', async () => {
  const html = await render('day-sessions.ejs', { view: multiView() });

  assert.match(html, /role="tablist"/);
  assert.match(html, /data-session-selector/);
  assert.match(html, /data-session-id="10"/);
  assert.match(html, /Treino 1/);
  assert.match(html, /Peito e tríceps/);
  assert.match(html, /Treino 2 · Concluído/);
  assert.match(html, /aria-selected="true"/);
  assert.match(html, /hx-get="\/day\?date=2026-12-06&amp;workout=11"/);
  assert.match(html, /hx-sync="#training-page:replace"/);
  // A seleção é persistida em localStorage; trocar de aba não empilha
  // histórico nem trata `workout` como estado persistente da URL visível.
  assert.doesNotMatch(html, /hx-push-url/);
  assert.doesNotMatch(html, /\?session=/);
  assert.match(html, /data-open-session-dialog/);
  assert.match(html, /hx-post="\/api\/workouts"/);
  assert.match(html, /maxlength="120"/);
  assert.match(html, /hx-swap="none"/);
});

test('seletor com uma sessão continua válido e nomes longos ficam no chip', async () => {
  const html = await render('day-sessions.ejs', {
    view: multiView({
      selectedWorkoutId: 11,
      sessions: [session(11, 7, { displayName: 'Treino longo de peito, ombros e tríceps', selected: true })],
    }),
  });
  assert.match(html, /Treino longo de peito, ombros e tríceps/);
  assert.match(html, /role="tablist"/);
});

test('sem sessões reais não existe seletor, ação nem diálogo', async () => {
  const html = await render('day-sessions.ejs', {
    view: multiView({ sessions: [], selectedWorkoutId: null }),
  });
  assert.equal(html.trim(), '');
});

test('aviso de treinos finalizados aparece só quando o servidor o calcula', async () => {
  const withNotice = await render('day-sessions.ejs', {
    view: multiView({ finishedNotice: 'Você concluiu 2 treinos hoje.' }),
  });
  assert.match(withNotice, /session-notice/);
  assert.match(withNotice, /Você concluiu 2 treinos hoje\./);

  const withoutNotice = await render('day-sessions.ejs', { view: multiView({ finishedNotice: null }) });
  assert.doesNotMatch(withoutNotice, /session-notice/);
});

test('card multi-sessão usa entryId/workoutId, status derivado e remoção via /api', async () => {
  const html = await render('day-panel.ejs', { view: multiView() });

  assert.match(html, /id="day-exercise-100"/);
  assert.match(html, /workout=11&amp;entry=100/);
  assert.match(html, /1\/2 séries/);
  assert.match(html, /hx-delete="\/api\/entries\/100"/);
  assert.match(html, /hx-swap="none"/);
  assert.doesNotMatch(html, /\/workouts\/2026-12-06\/entries/);
});

test('sessão vazia tem estado próprio sem simular séries', async () => {
  const html = await render('day-panel.ejs', { view: multiView({ entries: [], stats: { total: 0, done: 0, sets: 0, doneSets: 0 } }) });
  assert.match(html, /Esta sessão ainda não tem exercícios\./);
  assert.match(html, /href="\/library\?date=2026-12-06"/);
  assert.doesNotMatch(html, /workout=11/);
  assert.doesNotMatch(html, /photo-status/);
});

test('dia vazio mantém o fluxo inicial, sem ação de criar sessão vazia', async () => {
  const html = await render('day-panel.ejs', {
    view: multiView({ entries: [], selectedWorkoutId: null, selectedSession: null, sessions: [] }),
  });
  assert.match(html, /primeiro exercício cria o primeiro treino/);
  assert.doesNotMatch(html, /data-open-session-dialog/);
});

test('caminho legado do painel permanece por data/exerciseId e sem /api', async () => {
  const legacyEntry = { exerciseId: 12, name: 'Supino', groups: ['Peitoral'], primaryGroup: 'Peitoral', repInfo: { sets: 3 }, done: false };
  const html = await render('day-panel.ejs', {
    view: { date: '2026-12-06', multiSession: false, entries: [legacyEntry] },
  });
  assert.match(html, /hx-get="\/exercises\/12\?date=2026-12-06&mode=register"/);
  assert.match(html, /0\/3 séries/);
  assert.doesNotMatch(html, /\/api\//);
});

test('Biblioteca adiciona na sessão selecionada via /api, sem exerciseName', async () => {
  const html = await render('library-exercise-row.ejs', {
    view: multiView({ registeredIds: new Set() }),
    exercise: EXERCISE,
  });
  assert.match(html, /hx-post="\/api\/workouts\/11\/entries"/);
  assert.match(html, /hx-swap="none"/);
  assert.match(html, /exerciseId/);
  assert.doesNotMatch(html, /exerciseName/);
  assert.match(html, /workout=11/);
});

test('Biblioteca em dia vazio cria a primeira sessão junto ao exercício', async () => {
  const html = await render('library-exercise-row.ejs', {
    view: multiView({ selectedWorkoutId: null, sessions: [], registeredIds: new Set() }),
    exercise: EXERCISE,
  });
  assert.match(html, /hx-post="\/api\/workouts"/);
  assert.match(html, /date/);
  assert.match(html, /exerciseId/);
  assert.doesNotMatch(html, /\/workouts\/2026-12-06\/entries/);
});

test('registro multi-sessão é somente leitura e não aponta para rota legada', async () => {
  const html = await render('exercise-registration.ejs', {
    view: multiView(),
    exercise: EXERCISE,
    entry: MULTI_ENTRY,
    registered: true,
    registrationIconGroup: '',
  });
  assert.match(html, /1\/2 concluídas/);
  assert.match(html, /Série 1/);
  assert.match(html, /Registro somente leitura/);
  assert.doesNotMatch(html, /hx-patch="\/workouts/);
});

test('detalhe multi-sessão mostra séries derivadas e adiciona em /api', async () => {
  const html = await render('exercise-detail.ejs', {
    view: multiView({ registeredIds: new Set() }),
    exercise: EXERCISE,
    entry: MULTI_ENTRY,
    registered: false,
    onLibrary: true,
  });
  assert.match(html, /1 de 2 séries concluídas/);
  assert.match(html, /hx-post="\/api\/workouts\/11\/entries"/);
  assert.doesNotMatch(html, /hx-post="\/workouts\/2026-12-06\/entries"/);
  assert.doesNotMatch(html, /kg ×/);
});

test('detalhe legado continua usando peso × reps e rota por data', async () => {
  const legacyEntry = { exerciseId: 12, weight: 20, reps: '3x10', done: true };
  const html = await render('exercise-detail.ejs', {
    view: { date: '2026-12-06', multiSession: false, entries: [legacyEntry], registeredIds: new Set() },
    exercise: EXERCISE,
    registered: false,
    onLibrary: false,
  });
  assert.match(html, /20 kg × 3x10 reps\./);
  assert.match(html, /hx-post="\/workouts\/2026-12-06\/entries"/);
});

function renderTemplate(relative, data = {}) {
  return ejs.renderFile(path.join(ROOT, 'views', relative), {
    formatNumber,
    roleLabel,
    muscleIconGroup,
    ...data,
  });
}

test('página de Treino multi-sessão renderiza seletor, scripts de restauração e sem rotas legadas', async () => {
  const html = await renderTemplate('partials/content.ejs', { view: multiView() });
  assert.match(html, /id="training-page"/);
  assert.match(html, /data-multi-session="true"/);
  assert.match(html, /data-session-ids="10,11"/);
  assert.match(html, /role="tablist"/);
  assert.match(html, /id="session-refresh"/);
  assert.match(html, /prumo:sessions:v1/);
  assert.match(html, /hx-delete="\/api\/entries\/100"/);
  assert.doesNotMatch(html, /\/workouts\/2026-12-06\/entries/);
});

test('página de Treino legada continua sem seletor, sem diálogo e sem /api', async () => {
  const legacyView = {
    date: '2026-12-06',
    dateLabel: 'Sábado, 06 de dezembro de 2026',
    multiSession: false,
    entries: [
      { exerciseId: 12, name: 'Supino', groups: ['Peitoral'], primaryGroup: 'Peitoral', repInfo: { sets: 3 }, done: false, weight: 10, reps: '3x10' },
    ],
    stats: { total: 1, done: 0, volume: 0 },
    elapsedSeconds: null,
    exercises: [],
    groups: [],
    filters: { search: '', group: '' },
  };
  const html = await renderTemplate('partials/content.ejs', { view: legacyView });
  assert.doesNotMatch(html, /role="tablist"/);
  assert.doesNotMatch(html, /session-dialog/);
  assert.doesNotMatch(html, /\/api\//);
  assert.match(html, /hx-get="\/exercises\/12\?date=2026-12-06&mode=register"/);
  assert.match(html, /Adicione exercícios|Supino/);
});

test('filtro muscular renderiza is-active e as requisições preservam grupo/data/sessão', async () => {
  const view = multiView({
    exercises: [EXERCISE],
    groups: ['Peitoral'],
    filters: { search: 'supino', group: 'Peitoral' },
  });
  const html = await render('catalog.ejs', { view });

  assert.match(html, /class="group-tile is-active"/);
  assert.match(html, /aria-pressed="true"/);
  assert.match(html, /data-group-filter\]\.is-active/);
  assert.match(html, /document\.getElementById\("selected-workout"\)\?\.value/);
  assert.match(html, /document\.getElementById\("library-page"\)\?\.dataset\.date/);
  assert.match(html, /hx-sync="#exercise-list:replace"/);
  assert.doesNotMatch(html, /data-group-filter\]\.chosen/);
});

test('Biblioteca multi-sessão carrega contexto da sessão e formulário de refresh', async () => {
  const view = multiView({
    exercises: [EXERCISE],
    groups: ['Peitoral'],
    filters: { search: '', group: '' },
  });
  const html = await renderTemplate('pages/library.ejs', { view });
  assert.match(html, /id="library-page"/);
  assert.match(html, /data-workout-id="11"/);
  assert.match(html, /id="selected-workout"/);
  assert.match(html, /id="library-refresh"/);
  assert.match(html, /prumo:sessions:v1/);
  assert.match(html, /workout=11/);
  // O contador é a âncora usada por app.js para replaceState de search/group.
  assert.match(html, /class="badge prumo-library-count"/);
});

test('shell carrega o módulo de preferência antes do app.js', async () => {
  const html = await renderTemplate('pages/shell.ejs', {
    page: { title: 'Meu treino', active: 'training', template: 'partials/content' },
    navigation: [{ key: 'training', label: 'Treino', href: '/', active: true }],
    view: multiView(),
  });
  assert.match(html, /dataset\.js='on'/);
  assert.match(html, /\/js\/prumo-session\.js/);
  assert.ok(html.indexOf('/js/prumo-session.js') < html.indexOf('/js/app.js'));
  assert.match(html, /data-nav-link="training"/);
});

