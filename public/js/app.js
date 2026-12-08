/* Comportamentos que o HTMX não cobre: atalhos de data, modal e feedback de erros. */
(function () {
  const DATE_INPUT_ID = 'calendar-date';
  const TOAST_ID = 'toast';
  const THEME_KEY = 'prumo-theme-mode';
  const THEMES = ['light', 'dark', 'system'];
  const SAVED_FEEDBACK_MS = 2500;

  let savedTimers = [];
  let pendingSessionFocus = false;
  let requestCoordinator = null;
  let lastRestoreAttempt = '';
  let pendingNavigation = null;

  const sessionApi = () => window.PrumoSession;

  function pageRoot() {
    return document.getElementById('training-page') || document.getElementById('library-page');
  }

  function sessionStorageSafe() {
    try { return window.localStorage; } catch (error) { return null; }
  }

  function coordinator() {
    if (requestCoordinator) return requestCoordinator;
    const api = sessionApi();
    requestCoordinator = api?.createRequestCoordinator?.() ?? {
      begin() { return null; },
      canApply() { return true; },
      finish() {},
      invalidate() { return null; },
    };
    return requestCoordinator;
  }

  function clearPendingRestoration() {
    document.querySelectorAll('[data-session-restore="pending"]').forEach((element) => {
      element.removeAttribute('data-session-restore');
    });
  }

  /**
   * Data real do fragmento/rota atual. `#calendar-date` existe no Treino e na
   * Biblioteca, mas outras páginas podem não tê-lo: nesse caso usamos o
   * `data-date` do painel/página, que é a fonte renderizada pelo servidor.
   */
  function currentDate() {
    return document.getElementById('calendar-date')?.value
      || document.getElementById('day-panel')?.dataset.date
      || pageRoot()?.dataset.date
      || '';
  }

  function currentWorkoutId() {
    return pageContext()?.workoutId || Number(document.getElementById('selected-workout')?.value) || null;
  }

  function pageContext() {
    const root = pageRoot();
    if (!root) return null;
    const sessionIds = String(root.dataset.sessionIds || '')
      .split(',')
      .map((value) => Number(value))
      .filter((value) => Number.isSafeInteger(value) && value > 0);
    return {
      root,
      date: root.dataset.date || dayInput()?.value || '',
      userId: root.dataset.userId || '',
      workoutId: Number(root.dataset.workoutId) || null,
      sessionIds,
      multi: root.dataset.multiSession === 'true',
    };
  }

  /**
   * Intenção de navegação já enviada ao servidor e ainda não pintada. Ela é
   * usada APENAS para planejar refresh de mutação; não altera a URL nem a
   * identidade enviada nas requisições.
   */
  function recordPendingNavigation(date, workoutId = null) {
    const iso = typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : '';
    if (!iso) return;
    const id = Number(workoutId);
    pendingNavigation = {
      date: iso,
      workoutId: Number.isSafeInteger(id) && id > 0 ? id : null,
      at: Date.now(),
    };
  }

  function clearPendingNavigation() {
    pendingNavigation = null;
  }

  function currentPendingNavigation() {
    if (!pendingNavigation) return null;
    // Uma intenção que nunca foi pintada (ex.: falha de rede) não pode
    // influenciar indefinidamente eventos de mutação posteriores.
    if (Date.now() - pendingNavigation.at > 15000) {
      pendingNavigation = null;
      return null;
    }
    return pendingNavigation;
  }

  /**
   * Mantém navegação, links e input oculto com a MESMA sessão/data exibidas.
   * Só o identificador é propagado; identidade/propriedade são do servidor.
   */
  function syncSelectionContext() {
    const context = pageContext();
    if (!context || !context.date) return;
    const date = encodeURIComponent(context.date);
    const workout = context.workoutId ? `&workout=${context.workoutId}` : '';

    const hidden = document.getElementById('selected-workout');
    if (hidden) hidden.value = context.workoutId ? String(context.workoutId) : '';

    document.querySelectorAll('[data-nav-link]').forEach((link) => {
      let visibleUrl = null;
      let requestUrl = null;
      if (link.dataset.navLink === 'library') {
        visibleUrl = `/library?date=${date}`;
        requestUrl = `${visibleUrl}${workout}`;
      }
      if (link.dataset.navLink === 'training') {
        visibleUrl = `/?date=${date}`;
        requestUrl = `${visibleUrl}${workout}`;
      }
      if (!visibleUrl) return;
      // A sessão viaja na REQUISIÇÃO para evitar um primeiro paint errado,
      // mas a URL visível/histórico não usa a seleção como estado persistente.
      link.setAttribute('href', visibleUrl);
      if (link.hasAttribute('hx-get')) {
        link.setAttribute('hx-get', requestUrl);
        link.setAttribute('hx-push-url', visibleUrl);
      }
    });

    document.querySelectorAll('[data-date-link]').forEach((link) => {
      const iso = link.dataset.dateLink;
      link.setAttribute('aria-current', iso === context.date ? 'date' : 'false');
      if (iso !== context.date) link.removeAttribute('aria-current');
    });
  }

  /**
   * Um único refresh coordenado. Os formulários ocultos carregam
   * `hx-sync="...:replace"`, então uma troca rápida aborta a requisição
   * anterior em vez de aplicar respostas fora de ordem.
   */
  function refreshSessionView(workoutId) {
    if (!window.htmx) return false;
    const context = pageContext();
    if (!context) return false;
    // `null` explícito = sessão removida; envia vazio para o servidor escolher
    // o fallback real. Qualquer outro valor preserva a sessão exibida.
    const selected = workoutId === null || workoutId === ''
      ? ''
      : (Number(workoutId) || context.workoutId || '');

    if (context.root.id === 'training-page') {
      const form = document.getElementById('session-refresh');
      if (!form) return false;
      form.querySelector('[name="date"]').value = context.date;
      form.querySelector('[name="workout"]').value = selected;
      window.htmx.trigger(form, 'submit');
      return true;
    }

    if (context.root.id === 'library-page') {
      const form = document.getElementById('library-refresh');
      if (!form) return false;
      form.querySelector('[name="date"]').value = context.date;
      form.querySelector('[name="workout"]').value = selected;
      form.querySelector('[name="search"]').value = document.querySelector('#filter-form [name="search"], #library-search')?.value || '';
      // A classe sincronizada pelo app é `is-active` (o `chosen` era o estado
      // inicial do EJS e ficava preso após o primeiro filtro).
      form.querySelector('[name="group"]').value = document.querySelector('[data-group-filter].is-active')?.dataset.groupFilter || '';
      window.htmx.trigger(form, 'submit');
      return true;
    }
    return false;
  }

  /**
   * Coordena a preferência do localStorage com o HTML já renderizado pelo
   * servidor. Preferência igual → nenhuma requisição; diferente/válida → UMA
   * requisição; inválida/obsoleta → fallback real e chave corrigida.
   */
  function restoreInitialSelection() {
    const context = pageContext();
    syncSelectionContext();
    if (!context || !context.multi) {
      clearPendingRestoration();
      return;
    }

    const api = sessionApi();
    const storage = sessionStorageSafe();
    if (!api || !storage) {
      // localStorage bloqueado: o fallback do servidor já é conteúdo válido.
      // Módulo ainda não avaliado: tenta uma vez no load e depois libera a tela.
      if (!storage) clearPendingRestoration();
      window.addEventListener('load', () => {
        if (window.PrumoSession) {
          restoreInitialSelection();
          return;
        }
        clearPendingRestoration();
      }, { once: true });
      return;
    }

    const storedId = api.readStoredSession(storage, context.userId, context.date);
    const plan = api.planSelection({
      sessionIds: context.sessionIds,
      storedId,
      renderedId: context.workoutId,
    });

    if (plan.clear) api.clearStoredSession(storage, context.userId, context.date);
    if (plan.persist) api.writeStoredSession(storage, context.userId, context.date, plan.persist);

    context.root.removeAttribute('data-session-restore');
    if (plan.request && plan.selectedId) {
      // Evita loop se o servidor continuar devolvendo outro fallback para a
      // mesma preferência (ex.: registro removido entre listagem e detalhe).
      const attemptKey = `${context.userId}:${context.date}:${plan.selectedId}`;
      if (attemptKey === lastRestoreAttempt) {
        clearPendingRestoration();
        return;
      }
      lastRestoreAttempt = attemptKey;
      context.root.setAttribute('data-session-restore', 'pending');
      recordPendingNavigation(context.date, plan.selectedId);
      if (!refreshSessionView(plan.selectedId)) {
        clearPendingRestoration();
      }
    } else {
      lastRestoreAttempt = '';
      clearPendingRestoration();
    }
  }

  function closeSessionDialog() {
    const dialog = document.getElementById('session-dialog');
    if (dialog?.open) dialog.close();
  }

  /**
   * Fecha o modal de exercício apenas quando o evento pertence ao contexto
   * exibido nele. Configurações e diálogos não relacionados permanecem abertos.
   */
  function closeExerciseDialog(plan) {
    const dialog = document.getElementById('exercise-modal');
    if (!dialog?.open) return;
    const context = dialog.querySelector('[data-modal-context]');
    const modalDate = context?.dataset.date || '';
    if (modalDate && plan.date && modalDate !== plan.date) return;

    const modalSession = Number(context?.dataset.sessionId) || null;
    if (plan.sessionId && modalSession && modalSession !== plan.sessionId) return;
    if (plan.action === 'session-deleted' && modalSession !== plan.sessionId) return;

    const modalEntry = Number(context?.dataset.entryId) || null;
    if (plan.entryId && modalEntry && modalEntry !== plan.entryId) return;
    // Eventos de entrada/série só fecham o modal quando ele comprova a mesma
    // entrada. `entry-added` pode fechar um detalhe ainda sem entryId porque o
    // próprio botão do modal originou a criação.
    const entryScopedActions = ['entry-updated', 'entry-removed', 'set-added', 'set-updated', 'set-removed'];
    if (entryScopedActions.includes(plan.action) && !modalEntry) return;

    dialog.close();
  }

  function persistSessionChoice(sessionId, target = null) {
    const context = pageContext();
    const api = sessionApi();
    const storage = sessionStorageSafe();
    if (!context || !api || !storage) return false;
    // Eventos usam a data de ORIGEM; cliques usam a data atual do fragmento.
    const date = target?.date || context.date;
    if (!date) return false;
    return api.writeStoredSession(storage, context.userId, date, sessionId);
  }

  function openSessionDialog() {
    const dialog = document.getElementById('session-dialog');
    if (!dialog) return;
    const error = dialog.querySelector('[data-session-error]');
    if (error) {
      error.textContent = '';
      error.hidden = true;
    }
    if (!dialog.open) dialog.showModal();
    dialog.querySelector('[data-session-name]')?.focus();
  }


  function dayInput() {
    return document.getElementById(DATE_INPUT_ID);
  }

  const systemTheme = window.matchMedia('(prefers-color-scheme: dark)');

  function applyTheme(mode, persist = true) {
    const selected = THEMES.includes(mode) ? mode : 'system';
    const dark = selected === 'dark' || (selected === 'system' && systemTheme.matches);
    document.documentElement.dataset.themeMode = selected;
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    document.querySelectorAll('[data-theme-choice]').forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.themeChoice === selected));
    });
    if (!persist) return;
    try { localStorage.setItem(THEME_KEY, selected); } catch (error) {}
  }

  function syncTheme() {
    let mode = 'system';
    try { mode = localStorage.getItem(THEME_KEY) || document.documentElement.dataset.themeMode || 'system'; } catch (error) {}
    applyTheme(mode, false);
  }

  function openDialog(dialog) {
    if (!dialog || dialog.tagName !== 'DIALOG') return;
    if (!dialog.innerHTML.trim()) return;
    if (!dialog.open) dialog.showModal();
  }

  function openSettings() {
    const dialog = document.getElementById('settings-dialog');
    if (dialog && !dialog.open) dialog.showModal();
  }

  function closeDialogFrom(element) {
    const dialog = element?.closest?.('dialog');
    if (dialog) dialog.close();
  }

  function toast(message) {
    const el = document.getElementById(TOAST_ID);
    if (!el || !message) return;

    const text = String(message).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
    el.textContent = text.length > 220 ? `${text.slice(0, 217)}...` : text;
    el.classList.remove('hidden');

    clearTimeout(el._timer);
    el._timer = setTimeout(() => el.classList.add('hidden'), 4000);
  }

  function formatISO(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  function todayISO() {
    return formatISO(new Date());
  }

  function shiftISO(value, days) {
    const base = /^\d{4}-\d{2}-\d{2}$/.test(value || '') ? value : todayISO();
    const date = new Date(`${base}T00:00:00`);
    date.setDate(date.getDate() + Number(days));
    return formatISO(date);
  }

  function visibleLocation() {
    return `${window.location.pathname}${window.location.search}`;
  }

  function pushVisibleUrl(url, state = {}) {
    if (!url || visibleLocation() === url) return;
    window.history.pushState(state, '', url);
  }

  function replaceVisibleUrl(url, state = {}) {
    if (!url || visibleLocation() === url) return;
    window.history.replaceState(state, '', url);
  }

  function setGroupFilterActive(group) {
    document.querySelectorAll('[data-group-filter]').forEach((button) => {
      const active = (button.dataset.groupFilter || '') === (group || '');
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
  }

  function loadDate(value) {
    const input = dayInput();
    if (!input || !value) return;
    input.value = value;
    if (window.htmx) window.htmx.trigger(input, 'change');
  }

  function syncCalendar() {
    const input = dayInput();
    if (!input) return;
    document.querySelectorAll('[data-date-link]').forEach((link) => {
      const active = link.dataset.dateLink === input.value;
      if (active) link.setAttribute('aria-current', 'date');
      else link.removeAttribute('aria-current');
    });
    const today = document.querySelector('[data-today-link]');
    if (today) today.href = `/?date=${encodeURIComponent(input.value)}`;
    syncSelectionContext();
  }

  function syncDateInput() {
    const input = dayInput();
    const panel = document.getElementById('day-panel');
    const calendar = document.querySelector('[data-calendar-date]');
    const panelDate = panel?.dataset.date || calendar?.value;
    if (!panelDate) return;
    if (input && input.value !== panelDate) input.value = panelDate;
    if (calendar && calendar.value !== panelDate) calendar.value = panelDate;
  }

  function clearSavedFeedback() {
    savedTimers.forEach(clearTimeout);
    savedTimers = [];

    document.querySelectorAll('[data-saved]').forEach((el) => {
      savedTimers.push(
        setTimeout(() => {
          el.remove();
        }, SAVED_FEEDBACK_MS),
      );
    });
  }

  document.addEventListener('click', (event) => {
    const shiftButton = event.target.closest('[data-date-shift]');
    if (shiftButton) {
      loadDate(shiftISO(dayInput()?.value, shiftButton.dataset.dateShift));
      return;
    }

    if (event.target.closest('[data-date-today]')) {
      loadDate(todayISO());
      return;
    }

    const sessionChip = event.target.closest('[data-session-selector] [data-session-id]');
    if (sessionChip) {
      const context = pageContext();
      recordPendingNavigation(context?.date, sessionChip.dataset.sessionId);
      persistSessionChoice(sessionChip.dataset.sessionId);
      pendingSessionFocus = true;
    }

    if (event.target.closest('[data-open-session-dialog]')) openSessionDialog();

    if (event.target.closest('[data-modal-close]')) {
      closeDialogFrom(event.target);
    }

    if (event.target.closest('[data-open-settings]')) openSettings();
    if (event.target.closest('[data-close-dialog]')) closeDialogFrom(event.target);
  });

  document.addEventListener('change', (event) => {
    if (event.target.matches('[data-theme-choice]')) applyTheme(event.target.dataset.themeChoice);
    if (event.target.matches('[data-calendar-date]')) {
      const date = event.target.value;
      if (window.htmx && date) {
        const url = `/?date=${encodeURIComponent(date)}`;
        recordPendingNavigation(date);
        pushVisibleUrl(url, { date });
        window.htmx.ajax('GET', `/day?date=${encodeURIComponent(date)}`, { target: '#training-page', swap: 'outerHTML' });
      }
    }
  });

  document.addEventListener('input', (event) => {
    if (event.target.matches('#filter-form [name="search"]')) {
      const count = document.querySelector('.prumo-library-count');
      if (count) count.textContent = 'Buscando…';
    }
  });

  document.addEventListener('click', (event) => {
    const choice = event.target.closest('[data-theme-choice]');
    if (choice) applyTheme(choice.dataset.themeChoice);
    const dateLink = event.target.closest('[data-date-link]');
    if (dateLink && window.htmx) {
      event.preventDefault();
      const date = dateLink.dataset.dateLink;
      const url = `/?date=${encodeURIComponent(date)}`;
      recordPendingNavigation(date);
      pushVisibleUrl(url, { date });
      window.htmx.ajax('GET', `/day?date=${encodeURIComponent(date)}`, { target: '#training-page', swap: 'outerHTML' });
    }
    const clearGroup = event.target.closest('[data-clear-group]');
    const groupFilter = event.target.closest('[data-group-filter]');
    if ((clearGroup || groupFilter) && window.htmx) {
      event.preventDefault();
      const group = clearGroup ? '' : (groupFilter.dataset.groupFilter || '');
      const search = document.querySelector('#filter-form [name="search"], #library-search')?.value || '';
      const date = currentDate();
      const workout = currentWorkoutId();
      const requestParams = new URLSearchParams({ group, search, date });
      if (workout) requestParams.set('workout', String(workout));

      const visibleParams = new URLSearchParams({ date });
      if (search) visibleParams.set('search', search);
      if (group) visibleParams.set('group', group);
      replaceVisibleUrl(`/library?${visibleParams.toString()}`, { group, search, date });
      setGroupFilterActive(group);
      window.htmx.ajax('GET', `/exercises?${requestParams.toString()}`, { target: '#exercise-list', swap: 'outerHTML' });
      return;
    }
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      document.querySelectorAll('dialog[open]').forEach((dialog) => dialog.close());
      return;
    }

    const chip = event.target.closest('[data-session-selector] [data-session-id]');
    if (!chip) return;
    const api = sessionApi();
    if (!api) return;
    const ids = [...document.querySelectorAll('[data-session-selector] [data-session-id]')]
      .map((button) => button.dataset.sessionId);
    const next = api.nextSessionId(ids, chip.dataset.sessionId, event.key);
    if (next === null) return;
    event.preventDefault();
    const target = document.getElementById(`session-tab-${next}`);
    if (!target) return;
    target.focus();
    if (String(next) !== chip.dataset.sessionId) target.click();
  });

  document.addEventListener('click', (event) => {
    // Clique no backdrop do <dialog> fecha o modal.
    if (event.target.tagName === 'DIALOG' && event.target.open) event.target.close();
  });

  document.addEventListener('htmx:afterSwap', (event) => {
    const target = event.target;

    openDialog(target);

    if (target.id === 'content' || target.id === 'day-panel' || target.id === 'app-content') {
      syncDateInput();
      syncCalendar();
    }
    if (target.id === 'training-page' || target.id === 'library-page' || target.id === 'app-content') {
      syncDateInput();
      syncCalendar();
      const context = pageContext();
      // A intenção já foi pintada (ou o servidor devolveu um fallback real):
      // eventos seguintes devem usar o contexto efetivo do DOM.
      if (pendingNavigation && context?.date === pendingNavigation.date) clearPendingNavigation();
      restoreInitialSelection();
      if (pendingSessionFocus) {
        pendingSessionFocus = false;
        const context = pageContext();
        if (context?.workoutId) document.getElementById(`session-tab-${context.workoutId}`)?.focus();
      }
    }
    syncTheme();
    clearSavedFeedback();
  });

  document.addEventListener('htmx:afterSettle', () => {
    const path = window.location.pathname;
    const params = new URL(window.location.href).searchParams;
    const group = params.get('group') || '';
    document.querySelectorAll('.prumo-nav-link,.prumo-mobile-link').forEach((link) => {
      let linkPath = '';
      try { linkPath = new URL(link.getAttribute('href') || '/', window.location.origin).pathname; } catch (error) { linkPath = ''; }
      const active = linkPath === path;
      if (active) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
    document.querySelectorAll('[data-group-filter]').forEach((button) => {
      const active = (button.dataset.groupFilter || '') === group;
      button.classList.toggle('is-active', active);
      button.classList.remove('chosen');
      button.setAttribute('aria-pressed', String(active));
    });
    const resultCount = document.querySelector('#exercise-list');
    const countLabel = document.querySelector('.prumo-library-count');
    if (resultCount && countLabel && path === '/library') {
      countLabel.textContent = `${resultCount.querySelectorAll('article[id^="ex-"]').length} exercícios`;
      // Atualização interna de fragmento: substitui a entrada atual em vez de
      // empilhar uma nova. A sessão não é persistida na URL visível.
      const search = document.querySelector('#filter-form [name="search"]')?.value || '';
      const date = currentDate();
      const visibleParams = new URLSearchParams({ date });
      if (search) visibleParams.set('search', search);
      if (group) visibleParams.set('group', group);
      replaceVisibleUrl(`/library?${visibleParams.toString()}`, { search, group, date });
    }
    syncCalendar();
  });

  document.addEventListener('htmx:beforeRequest', (event) => {
    const target = event.detail?.target;
    const method = event.detail?.requestConfig?.verb || event.detail?.verb || '';
    coordinator().begin(event.detail?.xhr, { method });
    if (target?.id === 'training-page' || target?.id === 'app-content') {
      target.classList.add('prumo-loading');
    }
  });

  /**
   * O gate só bloqueia o SWAP de leituras antigas. A requisição de escrita
   * continua autoritativa: se ela já confirmou, o evento de mutação reconcilia
   * o fragmento depois, sem o cliente fingir que a transação não aconteceu.
   */
  document.addEventListener('htmx:beforeSwap', (event) => {
    const xhr = event.detail?.xhr;
    if (xhr && !coordinator().canApply(xhr)) {
      event.detail.shouldSwap = false;
      event.detail.isError = false;
    }
  });

  document.addEventListener('htmx:afterRequest', (event) => {
    const xhr = event.detail?.xhr;
    // Libera o token só depois do ciclo de swap: independente da ordem exata
    // dos eventos do HTMX, `beforeSwap` ainda consegue identificar a leitura.
    setTimeout(() => coordinator().finish(xhr), 0);
    event.detail?.target?.classList.remove('prumo-loading');
    // Requisição cancelada/abortada não deixa a interface oculta esperando
    // uma restauração que nunca vai chegar.
    if (Number(xhr?.status) === 0) clearPendingRestoration();
  });

  window.addEventListener('popstate', () => {
    if (!window.htmx) return window.location.reload();
    const url = new URL(window.location.href);
    const path = url.pathname;
    if (path === '/' || path === '/library') {
      const requestedDate = url.searchParams.get('date');
      if (requestedDate) recordPendingNavigation(requestedDate);
      else clearPendingNavigation();
    } else {
      clearPendingNavigation();
    }
    const target = document.getElementById('app-content');
    if (target && path === '/library') {
      window.htmx.ajax('GET', `${path}${url.search}`, { target, swap: 'innerHTML' });
      return;
    }
    if (target && ['/evolution', '/profile', '/session'].includes(path)) {
      window.htmx.ajax('GET', `${path}${url.search}`, { target, swap: 'innerHTML' });
      return;
    }
    if (path === '/' && document.getElementById('training-page')) {
      window.htmx.ajax('GET', `/day${url.search}`, { target: '#training-page', swap: 'outerHTML' });
      return;
    }
    window.location.reload();
  });

  systemTheme.addEventListener('change', () => {
    if ((document.documentElement.dataset.themeMode || 'system') === 'system') applyTheme('system', false);
  });

  document.addEventListener('prumo:session', (event) => {
    const detail = event.detail || {};
    const context = pageContext();
    const api = sessionApi();
    if (!context || !api?.planSessionEvent) return;

    // Enquanto uma troca de sessão/data está em voo, o DOM ainda descreve o
    // contexto anterior. Planejar com a intenção pendente evita que o refresh
    // da mutação nasca "mais novo" apontando para o contexto que o usuário
    // acabou de abandonar.
    const effectiveContext = api.applyPendingNavigation?.(context, currentPendingNavigation()) || context;
    const plan = api.planSessionEvent({ detail, context: effectiveContext });
    // Sem ação reconhecida (por exemplo, uma resposta GET sem mutação): nada
    // a fazer. Isso evita refresh recursivo disparado por leitura.
    if (!plan) return;

    // Persistência é keyed pela data de origem do evento, nunca pela data
    // visível atual. Só criação de sessão altera a preferência.
    if (plan.persist) persistSessionChoice(plan.persist.sessionId, { date: plan.persist.date });

    if (plan.closeSessionDialog) closeSessionDialog();
    if (plan.closeExerciseDialog) closeExerciseDialog(plan);

    if (plan.refresh) {
      if (plan.action === 'session-created' && plan.sameDate) pendingSessionFocus = true;
      // Sessão excluída: null força o servidor a devolver o fallback real.
      refreshSessionView(plan.action === 'session-deleted' && plan.refreshWorkoutId === null
        ? null
        : plan.refreshWorkoutId);
    }
  });

  document.addEventListener('htmx:responseError', (event) => {
    const xhr = event.detail?.xhr;
    const statusCode = Number(xhr?.status) || 0;
    if (!statusCode) return; // requisição abortada por hx-sync: sem erro de UI

    const raw = typeof xhr?.responseText === 'string' ? xhr.responseText : '';
    const api = sessionApi();
    const isJson = raw.trim().startsWith('{');
    const errorCode = isJson ? api?.errorCodeFromResponse?.(raw) : null;
    const friendly = isJson
      ? api?.errorMessageFromResponse(raw, statusCode)
      : (statusCode < 500 ? raw : null);
    const message = friendly || api?.errorMessageFromResponse(raw, statusCode)
      || 'Não foi possível concluir a ação agora.';

    const form = event.detail?.target?.closest?.('[data-session-create-form]');
    if (form && statusCode >= 400 && statusCode < 500) {
      const error = form.querySelector('[data-session-error]');
      if (error) {
        error.textContent = message;
        error.hidden = false;
      }
      return;
    }

    clearPendingRestoration();
    toast(message);

    // 404 = registro removido/inexistente. Os conflitos de primeiro treino
    // significam que o dia mudou durante a operação: atualiza a tela para o
    // usuário escolher a sessão real, sem anexar o exercício silenciosamente.
    const context = pageContext();
    const staleDay = errorCode === 'FIRST_SESSION_ALREADY_EXISTS'
      || errorCode === 'FIRST_SESSION_REQUIRED';
    if ((statusCode === 404 || staleDay) && context?.multi) {
      refreshSessionView(context.workoutId);
    }
  });

  document.addEventListener('htmx:sendError', () => {
    clearPendingRestoration();
    toast('Falha de conexão com o servidor. Verifique se o app está rodando.');
  });

  document.addEventListener('htmx:timeout', () => {
    clearPendingRestoration();
    toast('O servidor demorou demais para responder.');
  });

  document.addEventListener('htmx:abort', () => {
    clearPendingRestoration();
  });

  syncDateInput();
  syncTheme();
  syncCalendar();
  // Scripts `defer` executam antes do DOMContentLoaded, quando o HTMX ainda
  // não processou os formulários ocultos. Disparar a restauração ali fazia
  // `htmx.trigger(form,'submit')` virar no-op (sem GET /day e sem seleção,
  // apesar da preferência válida). O listener do HTMX é registrado antes do
  // nosso, portanto DOMContentLoaded garante o processamento dos atributos.
  if (document.readyState === 'complete') {
    restoreInitialSelection();
  } else {
    document.addEventListener('DOMContentLoaded', restoreInitialSelection, { once: true });
  }
})();
