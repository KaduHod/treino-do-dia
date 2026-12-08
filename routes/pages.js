import { Router } from 'express';
import { asyncHandler } from '../lib/asyncHandler.js';
import { normalizeDate } from '../lib/dates.js';
import { buildDayView } from '../services/dashboard.js';
import { getReference } from '../services/exerciseApi.js';

const router = Router();

function pageNavigation(active) {
  return [
    { key: 'training', label: 'Treino', href: '/' },
    { key: 'library', label: 'Biblioteca', href: '/library' },
    { key: 'evolution', label: 'Evolução', href: '/evolution' },
    { key: 'profile', label: 'Perfil', href: '/profile' },
  ].map((item) => ({ ...item, active: item.key === active }));
}

function renderPage(req, res, page, locals = {}) {
  const pageLocals = {
    view: {},
    formatNumber: req.app.locals.formatNumber,
    roleLabel: req.app.locals.roleLabel,
    muscleIconGroup: req.app.locals.muscleIconGroup,
    ...locals,
    page,
    navigation: pageNavigation(page.active),
  };
  if (req.get('HX-Request') === 'true') return res.render(page.template, pageLocals);
  return res.render('pages/shell', pageLocals);
}

async function buildWorkoutView(query) {
  const date = normalizeDate(query.date);
  return buildDayView({
    date,
    ...catalogFilters(query),
    // Identificador explícito da sessão na REQUISIÇÃO (não é persistência:
    // a preferência fica no localStorage do cliente). Inválido → fallback.
    workoutId: typeof query.workout === 'string' ? query.workout : null,
  });
}

function catalogFilters(query) {
  return {
    search: typeof query.search === 'string' ? query.search : '',
    group: typeof query.group === 'string' ? query.group : '',
  };
}

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const view = await buildWorkoutView(req.query);
    if (req.get('HX-Request') === 'true') {
      return res.render('partials/content', {
        view,
        formatNumber: req.app.locals.formatNumber,
        roleLabel: req.app.locals.roleLabel,
        muscleIconGroup: req.app.locals.muscleIconGroup,
      });
    }
    renderPage(req, res, { active: 'training', title: 'Meu treino', template: 'partials/content' }, { view });
  }),
);

router.get('/library', asyncHandler(async (req, res) => {
  const view = await buildWorkoutView(req.query);
  renderPage(req, res, { active: 'library', title: 'Biblioteca', template: 'pages/library' }, { view });
}));

router.get('/evolution', (req, res) => {
  renderPage(req, res, { active: 'evolution', title: 'Evolução', template: 'pages/evolution' });
});

router.get('/profile', (req, res) => {
  renderPage(req, res, { active: 'profile', title: 'Perfil', template: 'pages/profile' });
});

router.get('/session', asyncHandler(async (req, res) => {
  const date = normalizeDate(req.query.date);
  renderPage(req, res, { active: 'training', title: 'Execução', template: 'pages/session' }, {
    view: { date },
  });
}));

router.get(
  '/day',
  asyncHandler(async (req, res) => {
    const view = await buildWorkoutView(req.query);
    res.render(req.get('HX-Request') === 'true' ? 'partials/content' : 'pages/shell', {
      view,
      page: { active: 'training', title: 'Meu treino', template: 'partials/content' },
      navigation: pageNavigation('training'),
      formatNumber: req.app.locals.formatNumber,
      roleLabel: req.app.locals.roleLabel,
      muscleIconGroup: req.app.locals.muscleIconGroup,
    });
  }),
);

/**
 * Referência muscular (grupos com porções, articulações e movimentos)
 * direto dos endpoints /muscles/groups, /joints e /movements da API.
 * Alvo: <dialog id="reference-modal"> (innerHTML).
 */
router.get(
  '/reference',
  asyncHandler(async (req, res) => {
    try {
      const reference = await getReference();
      res.render('partials/reference', { reference, error: null });
    } catch (error) {
      res.render('partials/reference', { reference: null, error: error.message });
    }
  }),
);

export default router;
