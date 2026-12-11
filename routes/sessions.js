/**
 * Rotas REST/HTMX da Fase 5A.1 (sessões, entradas e séries).
 *
 * IMPORTANTE: este roteador só é montado quando o flag
 * `FEATURES.multiSessionWorkouts` está ativo (ver lib/features.js e
 * `server.js`). Enquanto o flag estiver em `false`, o caminho novo fica inativo
 * e o app legado continua respondendo em /workouts.
 *
 * Contrato (camelCase, alinhado a `references/PHASE-5A-UI-PROPOSAL.md`):
 * - POST /workouts            { date, name?, notes? }        → 201 { session }
 * - PATCH /workouts/:id       { name?, notes?, status? }     → 200 { session }
 * - POST /workouts/:id/entries { exerciseId, notes? }        → 201 { entry }
 *   (exercise_name NÃO é aceito do cliente: o snapshot vem do catálogo)
 * - PATCH /entries/:id        { notes? }                     → 200 { entry }
 * - POST /entries/:id/sets    { setNumber?, plannedRepsMin?, plannedRepsMax?,
 *                               plannedReps?, plannedWeightKg?, notes? }
 *
 * Execução (Fase 5B.1) — sem corpo: o cliente NUNCA envia timestamps.
 * - POST /workouts/:id/start                                 → 200 { execution }
 * - POST /workouts/:id/pause                                 → 200 { execution }
 * - POST /workouts/:id/resume                                → 200 { execution }
 * - POST /workouts/:id/finish                                → 200 { execution }
 * - GET  /workouts/:id/execution                             → 200 { execution }
 * - GET  /execution/current                                  → 200 { execution|null }
 * Repetir a ação já aplicada responde 200 com `changed: false` (idempotência);
 * status incompatível responde 422; treino já em andamento em outra sessão
 * responde 409 SESSION_ALREADY_ACTIVE com `details.activeSessionId`.
 *
 * Integração HTMX (documentada em HANDOFF §1.6): a resposta é sempre JSON
 * (API), nunca fragmento. Para requisições com `HX-Request: true` enviamos
 * `HX-Reswap: none` (o JSON não é injetado no DOM) e um único `HX-Trigger`
 * `prumo:session` com a identidade REAL da resposta:
 * `{ action, date, sessionId?, entryId?, setId? }`. A data vem da sessão
 * travada/consultada no banco, não da URL que o navegador exibe no momento.
 * Assim uma resposta atrasada sabe a qual dia pertence e não altera a seleção
 * de outra data. A UI da 5A.2 escuta o evento e decide o refresh.
 */
import { Router } from 'express';
import { asyncHandler } from '../lib/asyncHandler.js';
import { AppError, featureDisabled, notFound } from '../lib/errors.js';
import { FEATURES, isFeatureEnabled } from '../lib/features.js';
import { entryService } from '../services/entryService.js';
import { executionService } from '../services/executionService.js';
import { sessionService } from '../services/sessionService.js';
import { setService } from '../services/setService.js';

const DEFAULT_SERVICES = { sessionService, entryService, setService, executionService };

/**
 * Fábrica do roteador: a aplicação usa os singletons; os testes injetam dublês
 * e um `featuresProvider` ativo sem tocar no objeto congelado `FEATURES`.
 */
export function createSessionsRouter({
  services = DEFAULT_SERVICES,
  featuresProvider = () => FEATURES,
} = {}) {
  const { sessionService, entryService, setService, executionService } = services;
  const router = Router();

  router.use((req, res, next) => {
    if (!isFeatureEnabled('multiSessionWorkouts', featuresProvider())) {
      return next(featureDisabled('multiSessionWorkouts'));
    }
    return next();
  });

  function respond(req, res, status, payload, event = null) {
    if (req.get('HX-Request') === 'true') {
      const detail = { feature: 'multiSessionWorkouts', ...(event ?? {}) };
      res.set('HX-Trigger', JSON.stringify({ 'prumo:session': detail }));
      // O corpo é JSON de API: nunca deve ser trocado no DOM pelo HTMX.
      res.set('HX-Reswap', 'none');
    }
    res.status(status).json(payload);
  }


// ---- Sessões -------------------------------------------------------------

router.get(
  '/workouts',
  asyncHandler(async (req, res) => {
    const sessions = await sessionService.listDay(req.query.date);
    respond(req, res, 200, { date: req.query.date, sessions });
  }),
);

router.post(
  '/workouts',
  asyncHandler(async (req, res) => {
    const body = req.body ?? {};
    const input = {
      date: body.date,
      name: body.name,
      notes: body.notes,
      // Enviado apenas quando o cliente tenta forçar status; o serviço recusa
      // qualquer valor diferente de `planned` (400).
      status: body.status,
    };

    // Dia vazio (Fase 5A.2.1): a primeira sessão nasce junto com a primeira
    // entrada, na mesma transação. Um `exerciseId` presente mas inválido é
    // recusado pelo serviço (400), nunca transformado em sessão vazia.
    if (body.exerciseId !== undefined && body.exerciseId !== null) {
      const result = await entryService.createSessionWithEntry({
        ...input,
        exerciseId: body.exerciseId,
        entryNotes: body.entryNotes,
      });
      return respond(req, res, 201, { session: result.session, entry: result.entry }, {
        action: 'session-created',
        date: result.session.date,
        sessionId: result.session.id,
        entryId: result.entry.id,
      });
    }

    const session = await sessionService.createSession(input);
    respond(req, res, 201, { session }, {
      action: 'session-created',
      date: session.date,
      sessionId: session.id,
    });
  }),
);

router.get(
  '/workouts/:workoutId',
  asyncHandler(async (req, res) => {
    const session = await sessionService.getSession(req.params.workoutId);
    if (!session) throw notFound('Sessão não encontrada.');
    respond(req, res, 200, { session });
  }),
);

router.patch(
  '/workouts/:workoutId',
  asyncHandler(async (req, res) => {
    const session = await sessionService.updateSession(req.params.workoutId, req.body ?? {});
    if (!session) throw notFound('Sessão não encontrada.');
    respond(req, res, 200, { session }, {
      action: 'session-updated',
      date: session.date,
      sessionId: session.id,
    });
  }),
);

router.delete(
  '/workouts/:workoutId',
  asyncHandler(async (req, res) => {
    const session = await sessionService.deleteSession(req.params.workoutId);
    if (!session) throw notFound('Sessão não encontrada.');
    respond(req, res, 200, { session }, {
      action: 'session-deleted',
      date: session.date,
      sessionId: session.id,
    });
  }),
);

// ---- Execução (Fase 5B.1) ------------------------------------------------

/**
 * Handler de transição de execução. O corpo da requisição é ignorado de
 * propósito: `started_at`/`paused_at`/`duration_seconds` vêm do relógio do
 * servidor, nunca do cliente. A resposta repete o estado calculado e usa a data
 * real da sessão no `HX-Trigger`, como as demais rotas.
 */
function executionHandler(action, actionEvent) {
  return asyncHandler(async (req, res) => {
    const execution = await executionService[action](req.params.workoutId);
    if (!execution) throw notFound('Sessão não encontrada.');
    respond(req, res, 200, { execution }, {
      action: actionEvent,
      date: execution.date,
      sessionId: execution.sessionId,
    });
  });
}

router.get(
  '/execution/current',
  asyncHandler(async (req, res) => {
    // `null` é resposta válida: o usuário não tem treino em andamento nem pausado.
    const execution = await executionService.getCurrent();
    respond(req, res, 200, { execution });
  }),
);

router.get(
  '/workouts/:workoutId/execution',
  asyncHandler(async (req, res) => {
    const execution = await executionService.getState(req.params.workoutId);
    if (!execution) throw notFound('Sessão não encontrada.');
    respond(req, res, 200, { execution });
  }),
);

router.post('/workouts/:workoutId/start', executionHandler('start', 'execution-started'));
router.post('/workouts/:workoutId/pause', executionHandler('pause', 'execution-paused'));
router.post('/workouts/:workoutId/resume', executionHandler('resume', 'execution-resumed'));
router.post('/workouts/:workoutId/finish', executionHandler('finish', 'execution-finished'));

// ---- Entradas ------------------------------------------------------------

router.get(
  '/workouts/:workoutId/entries',
  asyncHandler(async (req, res) => {
    const entries = await entryService.listEntries(req.params.workoutId);
    // null = sessão inexistente/de outro usuário; [] = sessão vazia.
    if (entries === null) throw notFound('Sessão não encontrada.');
    respond(req, res, 200, { entries });
  }),
);

router.post(
  '/workouts/:workoutId/entries',
  asyncHandler(async (req, res) => {
    const body = req.body ?? {};
    const entry = await entryService.addEntry(req.params.workoutId, {
      exerciseId: body.exerciseId,
      notes: body.notes,
      // `exerciseName` do cliente é ignorado de propósito.
    });
    respond(req, res, 201, { entry }, {
      action: 'entry-added',
      date: entry.date,
      sessionId: entry.workoutId,
      entryId: entry.id,
    });
  }),
);

router.get(
  '/entries/:entryId',
  asyncHandler(async (req, res) => {
    const entry = await entryService.getEntry(req.params.entryId);
    if (!entry) throw notFound('Exercício da sessão não encontrado.');
    respond(req, res, 200, { entry });
  }),
);

router.patch(
  '/entries/:entryId',
  asyncHandler(async (req, res) => {
    const body = req.body ?? {};
    // Encaminha apenas campos realmente enviados: `notes` ausente não pode
    // virar null nem `exerciseName` ausente pode ser comparado ao snapshot.
    const changes = {};
    if ('notes' in body) changes.notes = body.notes;
    if ('exerciseName' in body) changes.exerciseName = body.exerciseName;

    const entry = await entryService.updateEntry(req.params.entryId, changes);
    if (!entry) throw notFound('Exercício da sessão não encontrado.');
    respond(req, res, 200, { entry }, {
      action: 'entry-updated',
      date: entry.date,
      sessionId: entry.workoutId,
      entryId: entry.id,
    });
  }),
);

router.delete(
  '/entries/:entryId',
  asyncHandler(async (req, res) => {
    const entry = await entryService.removeEntry(req.params.entryId);
    if (!entry) throw notFound('Exercício da sessão não encontrado.');
    respond(req, res, 200, { entry }, {
      action: 'entry-removed',
      date: entry.date,
      sessionId: entry.workoutId,
      entryId: entry.id,
    });
  }),
);

// ---- Séries --------------------------------------------------------------

router.get(
  '/entries/:entryId/sets',
  asyncHandler(async (req, res) => {
    const summary = await setService.getEntrySummary(req.params.entryId);
    if (!summary) throw notFound('Exercício da sessão não encontrado.');
    respond(req, res, 200, { entryId: summary.entryId, sets: summary.sets, completion: summary.completion });
  }),
);

router.post(
  '/entries/:entryId/sets',
  asyncHandler(async (req, res) => {
    const body = req.body ?? {};
    const set = await setService.addSet(req.params.entryId, {
      setNumber: body.setNumber,
      plannedRepsMin: body.plannedRepsMin,
      plannedRepsMax: body.plannedRepsMax,
      plannedReps: body.plannedReps,
      plannedWeightKg: body.plannedWeightKg,
      notes: body.notes,
    });
    respond(req, res, 201, { set }, {
      action: 'set-added',
      date: set.date,
      sessionId: set.workoutId,
      entryId: set.workoutEntryId,
      setId: set.id,
    });
  }),
);

router.patch(
  '/sets/:setId',
  asyncHandler(async (req, res) => {
    const set = await setService.updateSet(req.params.setId, req.body ?? {});
    if (!set) throw notFound('Série não encontrada.');
    respond(req, res, 200, { set }, {
      action: 'set-updated',
      date: set.date,
      sessionId: set.workoutId,
      entryId: set.workoutEntryId,
      setId: set.id,
    });
  }),
);

router.delete(
  '/sets/:setId',
  asyncHandler(async (req, res) => {
    const set = await setService.removeSet(req.params.setId);
    if (!set) throw notFound('Série não encontrada.');
    respond(req, res, 200, { set }, {
      action: 'set-removed',
      date: set.date,
      sessionId: set.workoutId,
      entryId: set.workoutEntryId,
      setId: set.id,
    });
  }),
);

// ---- Tratamento de erro do roteador --------------------------------------

router.use((error, req, res, next) => {
  if (res.headersSent) return next(error);

  const isAppError = error instanceof AppError;
  const status = isAppError ? error.status : 500;
  const payload = {
    error: {
      code: isAppError ? error.code : 'INTERNAL_ERROR',
      message: isAppError ? error.message : 'Erro interno no servidor.',
    },
  };
  if (isAppError && error.details !== undefined) payload.error.details = error.details;

  if (!isAppError) console.error('[treino] erro em /api:', error);

  // Mesmo em erro, o corpo é JSON de API: não deve ser injetado no DOM.
  if (req.get('HX-Request') === 'true') res.set('HX-Reswap', 'none');

  res.status(status).json(payload);
});

  return router;
}

export default createSessionsRouter();
