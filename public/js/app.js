/* Comportamentos que o HTMX não cobre: atalhos de data, modal e feedback de erros. */
(function () {
  const DATE_INPUT_ID = 'calendar-date';
  const TOAST_ID = 'toast';
  const THEME_KEY = 'prumo-theme-mode';
  const THEMES = ['light', 'dark', 'system'];
  const SAVED_FEEDBACK_MS = 2500;

  let savedTimers = [];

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
    const addLinks = document.querySelectorAll('[data-nav-link="library"]');
    addLinks.forEach((link) => { link.href = `/library?date=${encodeURIComponent(input.value)}`; });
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
        window.history.pushState({ date }, '', url);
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
      window.history.pushState({ date }, '', url);
      window.htmx.ajax('GET', `/day?date=${encodeURIComponent(date)}`, { target: '#training-page', swap: 'outerHTML' });
    }
    const clearGroup = event.target.closest('[data-clear-group]');
    const groupFilter = event.target.closest('[data-group-filter]');
    const selectedGroupButton = clearGroup ? document.querySelector('[data-group-filter=""]') : groupFilter;
    if (selectedGroupButton && window.htmx) {
      event.preventDefault();
      const group = selectedGroupButton.dataset.groupFilter || '';
      const search = document.querySelector('#filter-form [name="search"], #library-search')?.value || '';
      const date = document.querySelector('#calendar-date')?.value || '';
      const params = new URLSearchParams({ group, search, date });
      window.history.pushState({ group, search, date }, '', `/library?${params.toString()}`);
      window.htmx.ajax('GET', `/exercises?${params.toString()}`, { target: '#exercise-list', swap: 'outerHTML' });
      return;
    }
  });

  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    document.querySelectorAll('dialog[open]').forEach((dialog) => dialog.close());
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
    if (target.id === 'training-page') {
      syncDateInput();
      syncCalendar();
    }
    syncTheme();
    clearSavedFeedback();
  });

  document.addEventListener('htmx:afterSettle', () => {
    const path = window.location.pathname;
    const params = new URL(window.location.href).searchParams;
    const group = params.get('group') || '';
    document.querySelectorAll('.prumo-nav-link,.prumo-mobile-link').forEach((link) => {
      const active = link.getAttribute('href') === path || (path === '/' && link.getAttribute('href') === '/');
      if (active) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
    document.querySelectorAll('[data-group-filter]').forEach((button) => {
      const active = button.dataset.groupFilter === group;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    const resultCount = document.querySelector('#exercise-list');
    const countLabel = document.querySelector('.prumo-library-count');
    if (resultCount && countLabel && path === '/library') {
      countLabel.textContent = `${resultCount.querySelectorAll('article[id^="ex-"]').length} exercícios`;
      const search = document.querySelector('#filter-form [name="search"]')?.value || '';
      const date = document.querySelector('#calendar-date')?.value || '';
      const params = new URLSearchParams({ search, group, date });
      window.history.pushState({ search, group, date }, '', `/library?${params.toString()}`);
    }
    syncCalendar();
  });

  document.addEventListener('htmx:beforeRequest', (event) => {
    const target = event.detail?.target;
    if (target?.id === 'training-page' || target?.id === 'app-content') {
      target.classList.add('prumo-loading');
    }
  });
  document.addEventListener('htmx:afterRequest', (event) => {
    event.detail?.target?.classList.remove('prumo-loading');
  });

  window.addEventListener('popstate', () => {
    if (!window.htmx) return window.location.reload();
    const url = new URL(window.location.href);
    const path = url.pathname;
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

  document.addEventListener('htmx:responseError', (event) => {
    const xhr = event.detail?.xhr;
    const status = xhr?.status ? ` (HTTP ${xhr.status})` : '';
    toast(xhr?.responseText || `Não foi possível concluir a ação${status}.`);
  });

  document.addEventListener('htmx:sendError', () => {
    toast('Falha de conexão com o servidor. Verifique se o app está rodando.');
  });

  document.addEventListener('htmx:timeout', () => {
    toast('O servidor demorou demais para responder.');
  });

  syncDateInput();
  syncTheme();
  syncCalendar();
})();
