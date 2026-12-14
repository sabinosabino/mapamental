'use strict';

/* Camera (enquadrar) e modo apresentacao. */
var presentation = null; // { steps, index, visible, view }
var cameraFrame = 0;

function boundsOf(ids) {
  var zoom = state.view.zoom || 1;
  var b = null;
  ids.forEach(function (id) {
    var el = getElement(id);
    var rec = domById.get(id);
    if (!el || !rec) return;
    var h = rec.wrap.getBoundingClientRect().height / zoom;
    if (!h) return;
    if (!b) b = { left: el.x, top: el.y, right: el.x + el.w, bottom: el.y + h };
    b.left = Math.min(b.left, el.x);
    b.top = Math.min(b.top, el.y);
    b.right = Math.max(b.right, el.x + el.w);
    b.bottom = Math.max(b.bottom, el.y + h);
  });
  return b;
}

function animateView(target) {
  cancelAnimationFrame(cameraFrame);
  var from = Object.assign({}, state.view);
  var start = performance.now();
  (function frame(now) {
    var t = clamp(((now || start) - start) / 350, 0, 1);
    var k = 1 - Math.pow(1 - t, 3);
    state.view.x = from.x + (target.x - from.x) * k;
    state.view.y = from.y + (target.y - from.y) * k;
    state.view.zoom = from.zoom + (target.zoom - from.zoom) * k;
    applyView();
    redrawConnections();
    if (t < 1) cameraFrame = requestAnimationFrame(frame);
    else scheduleSave();
  })();
}

function focusElements(ids, maxZoom) {
  var b = boundsOf(ids);
  if (!b) return;
  var vw = window.innerWidth;
  var vh = window.innerHeight;
  var w = b.right - b.left;
  var h = b.bottom - b.top;
  var zoom = clamp(Math.min((vw - (vw <= 700 ? 32 : 160)) / w, (vh - 200) / h), 0.2, maxZoom || 1.5);
  animateView({
    zoom: zoom,
    x: vw / 2 - (b.left + w / 2) * zoom,
    y: vh / 2 - (b.top + h / 2) * zoom
  });
}

function fitAll() {
  focusElements(state.elements.filter(isShown).map(function (el) { return el.id; }));
}

// O que vai para o localStorage: a camera da apresentacao nao substitui a da edicao.
function persistableState() {
  return presentation ? Object.assign({}, state, { view: presentation.view }) : state;
}

function startPresentation() {
  if (presentation) return;
  syncAllTexts(true);
  var away = closedAway();
  var steps = orderedElements().filter(function (el) { return !el.hidden && !away.has(el.id); }).map(function (el) { return el.id; });
  if (!steps.length) { toast('Não há blocos visíveis para apresentar'); return; }

  cancelPlacement();
  endConnection();
  closeDict();
  closeColorPicker();
  hideBranchButton();
  clearElementSelection();
  clearConnectionSelection();
  window.getSelection().removeAllRanges();
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  setBlocksPanel(false);
  saveNow();

  presentation = {
    steps: steps, index: 0, visible: new Set(), opened: new Set(),
    collapsed: new Set(state.elements.filter(function (el) { return el.collapsed; }).map(function (el) { return el.id; })),
    closed: new Set(state.elements.filter(function (el) { return el.branchClosed; }).map(function (el) { return el.id; })),
    view: Object.assign({}, state.view)
  };
  document.body.classList.add('presenting');
  domById.forEach(function (rec) { rec.body.contentEditable = 'false'; });
  presentBar.hidden = false;
  if (document.documentElement.requestFullscreen) {
    document.documentElement.requestFullscreen().catch(function () {});
  }
  goToStep(1);
}

function stopPresentation() {
  if (!presentation) return;
  var view = presentation.view;
  presentation = null;
  cancelAnimationFrame(cameraFrame);
  document.body.classList.remove('presenting');
  domById.forEach(function (rec) { rec.body.contentEditable = 'true'; });
  presentBar.hidden = true;
  setBlocksPanel(false);
  if (document.fullscreenElement) document.exitFullscreen().catch(function () {});
  state.view = view;
  applyView();
  refreshVisibility();
  saveNow();
}

// index = quantos passos estao revelados.
function goToStep(index) {
  if (!presentation) return;
  presentation.index = clamp(index, 1, presentation.steps.length);
  presentation.visible = new Set(presentation.steps.slice(0, presentation.index));
  presentation.opened.forEach(function (id) { presentation.visible.add(id); });
  refreshVisibility();
  updatePresentBar();

  // Enquadra o bloco novo junto com os que apontam para ele.
  var last = presentation.steps[presentation.index - 1];
  var ids = [last];
  state.connections.forEach(function (c) {
    if (c.to.elementId === last && presentation.visible.has(c.from.elementId)) ids.push(c.from.elementId);
  });
  // Tela pequena: se o conjunto ficaria ilegivel, mostra so o bloco novo.
  var b = boundsOf(ids);
  if (window.innerWidth <= 700 && b && (window.innerWidth - 32) / (b.right - b.left) < 0.7) ids = [last];
  focusElements(ids);
}

function toggleRevealed(id) {
  if (!presentation) return;
  if (presentation.visible.has(id)) presentation.visible.delete(id);
  else presentation.visible.add(id);
  refreshVisibility();
  updatePresentBar();
}

function updatePresentBar() {
  presentCount.textContent = presentation.index + ' / ' + presentation.steps.length;
}

function handlePresentationKey(e) {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  var key = e.key;
  // Enter e espaco sobre um botao continuam acionando o botao.
  if ((key === 'Enter' || key === ' ') && e.target && e.target.tagName === 'BUTTON') return;
  if (key === 'ArrowRight' || key === 'ArrowDown' || key === 'PageDown' || key === ' ' || key === 'Enter') {
    goToStep(presentation.index + 1);
  } else if (key === 'ArrowLeft' || key === 'ArrowUp' || key === 'PageUp' || key === 'Backspace') {
    goToStep(presentation.index - 1);
  } else if (key === 'Home') goToStep(1);
  else if (key === 'End') goToStep(presentation.steps.length);
  else if (key === 'o' || key === 'O') fitAll();
  else if (key === '+' || key === '=') zoomBy(1.2);
  else if (key === '-') zoomBy(1 / 1.2);
  else if (key === '0') zoomReset();
  else if (key === 'b' || key === 'B') setBlocksPanel(blocksPanel.hidden);
  else if (key === 'Escape') stopPresentation();
  else return;
  e.preventDefault();
}

/* Captura antes dos atalhos de edicao. */
window.addEventListener('keydown', function (e) {
  if (presentation) {
    e.stopPropagation();
    handlePresentationKey(e);
    return;
  }
  var t = e.target;
  if (t && (t.isContentEditable || t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
  var key = String(e.key).toLowerCase();
  if ((e.ctrlKey || e.metaKey) && !e.altKey && (key === 'z' || key === 'y')) {
    e.preventDefault();
    if (key === 'y' || e.shiftKey) redo();
    else undo();
  } else if (e.ctrlKey || e.metaKey || e.altKey) {
    return; // Ctrl +/- continua sendo o zoom do navegador.
  } else if (key === 'p') {
    e.preventDefault();
    startPresentation();
  } else if (key === '+' || key === '=') zoomBy(1.2);
  else if (key === '-') zoomBy(1 / 1.2);
  else if (key === '0') zoomReset();
}, true);

document.addEventListener('fullscreenchange', function () {
  if (!document.fullscreenElement) stopPresentation();
});

world.addEventListener('click', function (e) {
  if (!presentation) return;
  var card = e.target.closest('.element');
  if (!card) return;
  if (isCollapsed(getElement(card.dataset.id))) toggleCollapsed(card.dataset.id);
  focusElements([card.dataset.id]);
});

document.getElementById('presentBtn').addEventListener('click', startPresentation);
document.getElementById('presPrev').addEventListener('click', function () { goToStep(presentation.index - 1); });
document.getElementById('presNext').addEventListener('click', function () { goToStep(presentation.index + 1); });
document.getElementById('presFit').addEventListener('click', fitAll);
document.getElementById('presBlocks').addEventListener('click', function () { setBlocksPanel(blocksPanel.hidden); });
document.getElementById('presExit').addEventListener('click', stopPresentation);
document.getElementById('undoBtn').addEventListener('click', undo);
document.getElementById('redoBtn').addEventListener('click', redo);
document.getElementById('toggleBlocks').addEventListener('click', function () { setBlocksPanel(blocksPanel.hidden); });
document.getElementById('showAll').addEventListener('click', function () { setAllBlocks(true); });
document.getElementById('hideAll').addEventListener('click', function () { setAllBlocks(false); });
document.getElementById('autoOrder').addEventListener('click', resetBlockOrder);
