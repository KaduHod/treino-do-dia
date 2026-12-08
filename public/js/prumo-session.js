/**
 * Preferência de sessão selecionada (Fase 5A.2.1) — JavaScript nativo.
 *
 * O localStorage guarda APENAS a preferência de interface, associada ao
 * usuário + data: nenhum dado de treino, credencial ou informação sensível.
 * O backend continua validando identidade, propriedade e existência; um id
 * inválido/obsoleto é descartado e substituído por uma sessão real.
 *
 * Este arquivo é um ES module servido ao navegador e importado pelos testes.
 */
export const SELECTION_PREFIX = 'prumo:sessions:v1';

function normalizePositiveInt(value) {
  if (typeof value === 'number') return Number.isSafeInteger(value) && value > 0 ? value : null;
  if (typeof value !== 'string') return null;
  const text = value.trim();
  if (!/^\d+$/.test(text)) return null;
  const id = Number(text);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function normalizeIds(list) {
  return (Array.isArray(list) ? list : [])
    .map((value) => normalizePositiveInt(value))
    .filter((value) => value !== null);
}

export function selectionStorageKey(userId, date) {
  const user = normalizePositiveInt(userId);
  const iso = typeof date === 'string' ? date.trim() : '';
  if (user === null || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  return `${SELECTION_PREFIX}:${user}:${iso}`;
}

export function readStoredSession(storage, userId, date) {
  const key = selectionStorageKey(userId, date);
  if (!key || !storage) return null;
  try {
    return normalizePositiveInt(storage.getItem(key));
  } catch (error) {
    return null;
  }
}

export function writeStoredSession(storage, userId, date, sessionId) {
  const key = selectionStorageKey(userId, date);
  const id = normalizePositiveInt(sessionId);
  if (!key || !storage || id === null) return false;
  try {
    storage.setItem(key, String(id));
    return true;
  } catch (error) {
    return false;
  }
}

export function clearStoredSession(storage, userId, date) {
  const key = selectionStorageKey(userId, date);
  if (!key || !storage) return false;
  try {
    storage.removeItem(key);
    return true;
  } catch (error) {
    return false;
  }
}

/**
 * Plano de seleção inicial, sem efeitos colaterais:
 * - sem sessões reais → limpa preferência e não pede nada;
 * - preferência válida e diferente do renderizado → UMA requisição;
 * - preferência ausente/inválida → mantém o fallback renderizado e grava-o;
 * - preferência igual ao renderizado → nenhuma requisição e nenhuma escrita.
 */
export function planSelection({ sessionIds, storedId, renderedId } = {}) {
  const ids = normalizeIds(sessionIds);
  if (!ids.length) {
    return { selectedId: null, request: false, persist: null, clear: Boolean(normalizePositiveInt(storedId)) };
  }

  const rendered = normalizePositiveInt(renderedId);
  const fallback = ids.includes(rendered) ? rendered : ids[0];
  const stored = normalizePositiveInt(storedId);
  const hasStored = stored !== null && ids.includes(stored);

  if (hasStored && stored !== fallback) {
    return { selectedId: stored, request: true, persist: stored, clear: false };
  }
  if (hasStored && stored === fallback) {
    return { selectedId: stored, request: false, persist: null, clear: false };
  }
  return { selectedId: fallback, request: false, persist: fallback, clear: stored !== null };
}

/** Navegação por teclado do tablist (setas circulam, Home/End vão às pontas). */
export function nextSessionId(sessionIds, currentId, key) {
  const ids = normalizeIds(sessionIds);
  if (!ids.length) return null;
  const current = normalizePositiveInt(currentId);
  let index = current === null ? 0 : ids.indexOf(current);
  if (index < 0) index = 0;

  if (key === 'Home') return ids[0];
  if (key === 'End') return ids[ids.length - 1];
  if (key === 'ArrowRight' || key === 'ArrowDown') return ids[(index + 1) % ids.length];
  if (key === 'ArrowLeft' || key === 'ArrowUp') return ids[(index - 1 + ids.length) % ids.length];
  return null;
}

/**
 * Gate simples para respostas assíncronas: só a requisição mais recente pode
 * aplicar efeitos de UI. Complementa o `hx-sync="...:replace"` dos fragmentos.
 */
export function createSequenceGate() {
  let latest = 0;
  return {
    begin() {
      latest += 1;
      return latest;
    },
    isCurrent(token) {
      return token === latest;
    },
    invalidate() {
      latest += 1;
      return latest;
    },
  };
}

function isReadMethod(method) {
  return String(method ?? 'get').trim().toLowerCase() === 'get';
}

/**
 * Coordenador usado pelo `app.js`. Somente leituras (GET) entram no gate:
 * uma resposta antiga de data/sessão/busca/filtro não pode substituir o
 * contexto mais recente. Escritas (POST/PATCH/DELETE) NUNCA são canceladas
 * pelo gate; elas precisam concluir e ser reconciliadas pelo evento
 * `prumo:session` mesmo que o usuário tenha navegado durante a operação.
 */
export function createRequestCoordinator({ gate = createSequenceGate() } = {}) {
  const inFlight = new Map();

  return {
    begin(xhr, { method = 'get' } = {}) {
      if (!xhr || !isReadMethod(method)) return null;
      const token = gate.begin();
      inFlight.set(xhr, token);
      return token;
    },
    canApply(xhr) {
      if (!xhr) return true;
      const token = inFlight.get(xhr);
      return token === undefined || gate.isCurrent(token);
    },
    finish(xhr) {
      if (xhr) inFlight.delete(xhr);
    },
    invalidate() {
      const token = gate.invalidate();
      inFlight.clear();
      return token;
    },
  };
}

const MUTATION_ACTIONS = new Set([
  'session-created',
  'session-updated',
  'session-deleted',
  'entry-added',
  'entry-updated',
  'entry-removed',
  'set-added',
  'set-updated',
  'set-removed',
]);

const EXERCISE_DIALOG_ACTIONS = new Set([
  'session-created',
  'session-deleted',
  'entry-added',
  'entry-updated',
  'entry-removed',
  'set-added',
  'set-updated',
  'set-removed',
]);

function normalizeIsoDate(value) {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : null;
}

/**
 * Substitui o contexto do DOM pela navegação já solicitada e ainda não
 * pintada. Sem isso, um refresh de mutação atrasado poderia nascer com a
 * sessão/data antiga e, por ser o GET mais recente, vencer o gate contra a
 * troca que o usuário acabou de pedir.
 */
export function applyPendingNavigation(context, pending) {
  if (!context) return null;
  const pendingDate = normalizeIsoDate(pending?.date);
  if (!pendingDate) return context;

  const sameDate = pendingDate === normalizeIsoDate(context.date);
  return {
    ...context,
    date: pendingDate,
    workoutId: sameDate
      ? (normalizePositiveInt(pending?.workoutId) ?? normalizePositiveInt(context.workoutId))
      : null,
  };
}

/**
 * Decide os efeitos de um evento de mutação usando a identidade devolvida pelo
 * servidor (`date`, `sessionId`, `entryId`, `setId`) e o contexto atual da
 * página. Eventos sem ação (inclusive respostas GET) são ignorados.
 *
 * - `persist`: somente criação de sessão. A chave é gravada na data de ORIGEM,
 *   então uma resposta atrasada nunca troca a preferência de outra data.
 * - `refresh`: só quando o dia de origem ainda é o dia visível. Atualizar ou
 *   remover entrada/série de uma sessão antiga não força a seleção dela.
 * - `session-deleted` da sessão selecionada usa `refreshWorkoutId = null`: o
 *   servidor devolve um fallback válido e a restauração corrige a preferência.
 * - `closeSessionDialog`/`closeExerciseDialog` são direcionados; um evento
 *   não relacionado não fecha configurações ou outros diálogos.
 */
export function planSessionEvent({ detail, context } = {}) {
  if (!detail || typeof detail !== 'object') return null;
  const action = typeof detail.action === 'string' ? detail.action.trim() : '';
  if (!MUTATION_ACTIONS.has(action)) return null;

  const contextDate = normalizeIsoDate(context?.date);
  const rawEventDate = typeof detail.date === 'string' ? detail.date.trim() : '';
  const eventDate = normalizeIsoDate(detail.date);
  // Data presente mas inválida é evento inconsistente: não aplica efeitos.
  if (rawEventDate && !eventDate) return null;

  const date = eventDate ?? contextDate;
  if (!date) return null;

  const sameDate = contextDate !== null && date === contextDate;
  const multi = context?.multi === true;
  const contextWorkoutId = normalizePositiveInt(context?.workoutId);
  const sessionId = normalizePositiveInt(detail.sessionId);
  const entryId = normalizePositiveInt(detail.entryId);
  const setId = normalizePositiveInt(detail.setId);

  const persist = action === 'session-created' && sessionId !== null
    ? { date, sessionId }
    : null;

  const refresh = Boolean(multi && sameDate);
  let refreshWorkoutId = null;
  if (refresh) {
    if (action === 'session-created') refreshWorkoutId = sessionId;
    else if (action === 'session-deleted' && sessionId !== null && sessionId === contextWorkoutId) {
      refreshWorkoutId = null;
    } else {
      refreshWorkoutId = contextWorkoutId;
    }
  }

  return {
    action,
    date,
    sameDate,
    sessionId,
    entryId,
    setId,
    persist,
    refresh,
    refreshWorkoutId,
    closeSessionDialog: refresh && action === 'session-created',
    closeExerciseDialog: refresh && EXERCISE_DIALOG_ACTIONS.has(action),
  };
}

const STATUS_MESSAGES = Object.freeze({
  400: 'Não foi possível concluir: confira os dados enviados.',
  404: 'Registro não encontrado. A tela será atualizada.',
  409: 'Já existe um registro nessa posição ou outra atualização aconteceu. Tente novamente.',
  422: 'Essa operação não é permitida neste momento.',
  502: 'Catálogo de exercícios indisponível. Tente novamente.',
  503: 'Não foi possível salvar agora. Tente novamente.',
});

function cleanMessage(value) {
  if (typeof value !== 'string') return '';
  return value.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 220);
}

/**
 * Mensagem segura para o usuário a partir do corpo JSON `{ error: { message } }`.
 * Nunca devolve HTML, SQL, stack trace ou credenciais; status 0 (abortado) é
 * ignorado para não exibir erro ao trocar de sessão rapidamente.
 */
/** Código estável de erro (`FIRST_SESSION_ALREADY_EXISTS`, etc.) sem expor texto livre. */
export function errorCodeFromResponse(text) {
  if (typeof text !== 'string' || !text.trim().startsWith('{')) return null;
  try {
    const payload = JSON.parse(text);
    const code = payload?.error?.code;
    return typeof code === 'string' && /^[A-Z][A-Z0-9_]{1,63}$/.test(code) ? code : null;
  } catch (error) {
    return null;
  }
}

export function errorMessageFromResponse(text, status) {
  if (!status) return null;
  let message = '';
  if (typeof text === 'string' && text.trim().startsWith('{')) {
    try {
      const payload = JSON.parse(text);
      message = cleanMessage(payload?.error?.message);
    } catch (error) {
      message = '';
    }
  }
  if (message && !/(select|insert|update|delete|stack|password|token)\b/i.test(message)) return message;
  return STATUS_MESSAGES[status] ?? `Não foi possível concluir a ação (HTTP ${status}).`;
}

export const PrumoSession = {
  SELECTION_PREFIX,
  selectionStorageKey,
  readStoredSession,
  writeStoredSession,
  clearStoredSession,
  planSelection,
  nextSessionId,
  createSequenceGate,
  createRequestCoordinator,
  applyPendingNavigation,
  planSessionEvent,
  errorCodeFromResponse,
  errorMessageFromResponse,
};

if (typeof window !== 'undefined') {
  window.PrumoSession = PrumoSession;
}

