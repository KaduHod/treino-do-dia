import { Router } from 'express';
import { asyncHandler } from '../lib/asyncHandler.js';
import { normalizeDate } from '../lib/dates.js';
import { templateHelpers } from '../lib/templateLocals.js';
import { buildDayView, buildStatsView } from '../services/dashboard.js';
import { getExercise } from '../services/exerciseApi.js';

const router = Router();

function positiveInt(value) {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : null;
}

function findViewEntry(view, exerciseId, entryId) {
  const list = Array.isArray(view.entries) ? view.entries : [];
  if (entryId) {
    return list.find((item) => item.id === entryId && item.exerciseId === exerciseId) ?? null;
  }
  if (view.multiSession) {
    // Com o novo modelo, `exerciseId` sozinho não identifica uma entrada.
    // Só devolvemos uma entrada quando ela é inequívoca no dia/sessão.
    const matches = list.filter((item) => item.exerciseId === exerciseId);
    return matches.length === 1 ? matches[0] : null;
  }
  return list.find((item) => item.exerciseId === exerciseId) ?? null;
}

/**
 * Lista de exercícios para o HTMX (busca + filtro por grupo muscular).
 * Alvo: #exercise-list (outerHTML).
 */
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const date = normalizeDate(req.query.date);
    const view = await buildDayView({
      date,
      search: typeof req.query.search === 'string' ? req.query.search : '',
      group: typeof req.query.group === 'string' ? req.query.group : '',
      workoutId: typeof req.query.workout === 'string' ? req.query.workout : null,
    });
    const currentUrl = req.get('HX-Current-URL') || '';
    const onLibrary = new URL(currentUrl || 'http://localhost/').pathname === '/library'
      || req.get('HX-Target') === 'exercise-list';
    res.render('partials/exercise-list', {
      ...templateHelpers(req.app.locals),
      view,
      onLibrary,
    });
  }),
);

/**
 * Detalhes de um exercício (descrição + mappings) para o modal.
 * Alvo: <dialog id="exercise-modal"> (innerHTML).
 */
router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const date = normalizeDate(req.query.date);
    const exerciseId = Number(req.params.id);
    const workoutId = typeof req.query.workout === 'string' ? req.query.workout : null;
    const entryId = positiveInt(req.query.entry);
    const view = await buildStatsView(date, { workoutId });
    const currentUrl = req.get('HX-Current-URL') || '';
    const onLibrary = new URL(currentUrl || 'http://localhost/').pathname === '/library';

    if (!Number.isInteger(exerciseId) || exerciseId <= 0) {
      return res.render('partials/exercise-detail-error', {
        ...templateHelpers(req.app.locals),
        view,
        exerciseId,
        message: 'Identificador de exercício inválido.',
      });
    }

    try {
      const exercise = await getExercise(exerciseId);
      const registered = view.registeredIds.has(exercise.id);
      const entry = findViewEntry(view, exercise.id, entryId);
      if (req.query.mode === 'register') {
        // Mesma regra da Biblioteca: o ícone segue o grupo PRINCIPAL.
        const iconGroup = req.app.locals.primaryMuscleGroupName(exercise);
        return res.render('partials/exercise-registration', {
          ...templateHelpers(req.app.locals),
          view,
          exercise,
          entry,
          registered,
          registrationIconGroup: iconGroup ? req.app.locals.muscleIconGroup(iconGroup) : '',
        });
      }
      return res.render('partials/exercise-detail', {
        ...templateHelpers(req.app.locals),
        view,
        exercise,
        entry,
        registered,
        onLibrary,
      });
    } catch (error) {
      res.render('partials/exercise-detail-error', {
        ...templateHelpers(req.app.locals),
        view,
        exerciseId,
        message: error.message,
      });
    }
  }),
);

export default router;
