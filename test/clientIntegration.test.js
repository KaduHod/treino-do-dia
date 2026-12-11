import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const read = (relative) => readFile(new URL(`../${relative}`, import.meta.url), 'utf8');

test('app.js integra o coordenador ao ciclo HTMX real e preserva escritas', async () => {
  const source = await read('public/js/app.js');

  assert.match(source, /createRequestCoordinator/);
  assert.match(source, /htmx:beforeRequest[\s\S]*?coordinator\(\)\.begin/);
  assert.match(source, /htmx:beforeSwap[\s\S]*?coordinator\(\)\.canApply/);
  assert.match(source, /shouldSwap\s*=\s*false/);
  assert.match(source, /htmx:afterRequest[\s\S]*?coordinator\(\)\.finish/);
  // O gate não cancela escritas: elas entram no coordenador como método não-GET
  // e o evento de mutação é planejado pela identidade devolvida pelo servidor.
  assert.match(source, /planSessionEvent/);
  assert.doesNotMatch(source, /closeApplicationDialogs/);
  assert.match(source, /entryScopedActions/);
  assert.match(source, /session-deleted' && modalSession !== plan\.sessionId/);
  assert.match(source, /FIRST_SESSION_ALREADY_EXISTS[\s\S]*?FIRST_SESSION_REQUIRED[\s\S]*?refreshSessionView/);
});

test('refresh de mutação usa a navegação pendente em vez do DOM antigo', async () => {
  const source = await read('public/js/app.js');
  const handlerStart = source.indexOf("document.addEventListener('prumo:session'");
  const handlerEnd = source.indexOf("document.addEventListener('htmx:responseError'");
  const handler = source.slice(handlerStart, handlerEnd);

  assert.match(handler, /applyPendingNavigation/);
  assert.match(handler, /currentPendingNavigation\(\)/);
  assert.match(handler, /planSessionEvent\(\{ detail, context: effectiveContext \}\)/);

  assert.match(source, /function recordPendingNavigation/);
  assert.match(source, /sessionChip[\s\S]*?recordPendingNavigation\(context\?\.date, sessionChip\.dataset\.sessionId\)/);
  assert.match(source, /data-calendar-date[\s\S]*?recordPendingNavigation\(date\)/);
  assert.match(source, /pendingNavigation[\s\S]*?15000/);
});

test('refresh da Biblioteca consulta is-active e usa o contexto da página como fallback de data', async () => {
  const source = await read('public/js/app.js');
  const refreshStart = source.indexOf('function refreshSessionView');
  const refreshEnd = source.indexOf('function restoreInitialSelection');
  const refresh = source.slice(refreshStart, refreshEnd);

  assert.match(refresh, /\[data-group-filter\]\.is-active/);
  assert.doesNotMatch(refresh, /\.chosen/);
  assert.match(refresh, /form\.querySelector\('\[name="search"\]'\)\.value/);
  assert.match(refresh, /context\.date/);
  assert.match(source, /function currentDate\(\)[\s\S]*?calendar-date[\s\S]*?data-date/);
});

test('histórico interno usa replaceState e seleção de sessão não empilha entradas', async () => {
  const source = await read('public/js/app.js');
  const settleStart = source.indexOf("document.addEventListener('htmx:afterSettle'");
  const settleEnd = source.indexOf("document.addEventListener('htmx:beforeRequest'");
  const settle = source.slice(settleStart, settleEnd);

  assert.match(settle, /replaceVisibleUrl/);
  assert.doesNotMatch(settle, /pushState/);
  assert.match(source, /function pushVisibleUrl[\s\S]*?pushState/);

  const chips = await read('views/partials/day-sessions.ejs');
  assert.doesNotMatch(chips, /hx-push-url/);
  assert.match(chips, /hx-sync="#training-page:replace"/);
});

test('restauração tem watchdog e limpa pending em erro, timeout, abort e módulo ausente', async () => {
  const app = await read('public/js/app.js');
  assert.match(app, /function clearPendingRestoration/);
  assert.match(app, /htmx:sendError[\s\S]*?clearPendingRestoration/);
  assert.match(app, /htmx:timeout[\s\S]*?clearPendingRestoration/);
  assert.match(app, /htmx:abort[\s\S]*?clearPendingRestoration/);
  assert.match(app, /Number\(xhr\?\.status\) === 0[\s\S]*?clearPendingRestoration/);
  assert.match(app, /lastRestoreAttempt[\s\S]*?clearPendingRestoration/);

  const training = await read('views/partials/content.ejs');
  const library = await read('views/pages/library.ejs');
  for (const source of [training, library]) {
    assert.match(source, /3500/);
    assert.match(source, /setTimeout[\s\S]*?data-session-restore/);
    assert.match(source, /removeAttribute\('data-session-restore'\)/);
  }
});

test('filtros e modais usam is-active/contexto explícito sem depender de .chosen', async () => {
  const catalog = await read('views/partials/catalog.ejs');
  const list = await read('views/partials/exercise-list.ejs');
  const css = await read('public/css/prumo.css');

  assert.match(catalog, /data-group-filter\]\.is-active/);
  assert.match(catalog, /hx-sync="#exercise-list:replace"/);
  assert.match(list, /data-group-filter\]\.is-active/);
  assert.doesNotMatch(catalog, /\.chosen/);
  assert.doesNotMatch(list, /\.chosen/);
  assert.match(css, /\.group-tile\.is-active/);
  assert.doesNotMatch(css, /\.group-tile\.chosen/);

  const detail = await read('views/partials/exercise-detail.ejs');
  const registration = await read('views/partials/exercise-registration.ejs');
  for (const source of [detail, registration]) {
    assert.match(source, /data-modal-context/);
    assert.match(source, /data-date=/);
    assert.match(source, /data-session-id=/);
  }
});


test('ajustes de fidelidade V46 do calendário, Biblioteca e rodapé do modal', async () => {
  const css = await read('public/css/prumo.css');
  const marker = 'Ajustes de fidelidade V46 — revisão de Treino e Biblioteca';
  const start = css.indexOf(marker);
  assert.ok(start > 0, 'bloco aditivo dos ajustes V46 ausente');
  const block = css.slice(start);

  // Treino: a V46 tem 56 px de altura, raio 19 px, rótulo 13 px e número de 20 px.
  assert.match(block, /\.home-grid \.week\.week-bubbles>a\{[\s\S]*?height:56px!important/);
  assert.match(block, /\.home-grid \.week\.week-bubbles>a\{[\s\S]*?border-radius:19px!important/);
  assert.match(block, /\.home-grid \.week\.week-bubbles>a small\{[\s\S]*?font-size:13px!important/);
  assert.match(block, /\.home-grid \.week\.week-bubbles>a>span\{[\s\S]*?font:400 20px\/1/);
  // Dia e número formam um conjunto compacto e centrado: o "margin:0 auto"
  // legado da linha 678 precisa ser neutralizado, senão o número é empurrado
  // para a direita e o vão salta de 12 px (V46) para ~48 px.
  assert.match(block, /\.home-grid \.week\.week-bubbles>a>span\{[\s\S]*?margin:0!important/);
  // Ícones do Treino mais finos, sem tocar no mapa global (1.7) da Biblioteca.
  assert.match(block, /\.home-exercises \.home-ex-art>svg\.prumo-muscle-icon\{stroke-width:\.9!important\}/);
  assert.match(css, /svg\.prumo-muscle-icon\{stroke-width:1\.7!important/);

  // Biblioteca: botões convencionais com canto arredondado (10 px), não pílula.
  assert.match(block, /\.library-search \.ghost,\.library-groups-heading \.ghost\{border-radius:10px\}/);
  assert.match(block, /\.favorite-toggle\{[\s\S]*?border-radius:10px/);
  assert.match(block, /\.favorite-toggle\{[\s\S]*?padding:12px 16px/);

  // Estruturas envolvidas: coluna fixa, numerais tabulares e baseline.
  assert.match(block, /\.detail-steps>div\{display:flex;align-items:baseline/);
  assert.match(block, /\.detail-steps>div>span\{[\s\S]*?font-variant-numeric:tabular-nums/);
  assert.match(block, /\.detail-steps>div>span\{[\s\S]*?min-width:18px/);

  // Rodapé do modal: padding devolvido à ação principal.
  assert.match(block, /\.sheet-footer>\.primary\{[\s\S]*?padding:12px 16px/);
});
