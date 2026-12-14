'use strict';

/* Ocultar/reexibir blocos, ordem de apresentacao e painel "Blocos".
   el.hidden e el.order sao salvos junto com o mapa. */

// Bloco desenhado agora? Editando, os ocultos continuam na tela (esmaecidos).
function isShown(el) {
  if (presentation && !presentation.visible.has(el.id)) return false;
  return !closedAway().has(el.id);
}

function applyVisibility(rec, away) {
  away = away instanceof Set ? away : closedAway();
  applyCollapse(rec, away);
  rec.wrap.classList.toggle('card-hidden', !!rec.el.hidden);
  rec.wrap.classList.toggle('not-revealed',
    away.has(rec.el.id) || (!!presentation && !presentation.visible.has(rec.el.id)));
}

function applyAllVisibility() {
  var away = closedAway();
  var styles = branchStyles();
  domById.forEach(function (rec) {
    applyVisibility(rec, away);
    applyBranchStyle(rec, styles);
  });
}

function refreshVisibility() {
  applyAllVisibility();
  redrawConnections();
  renderBlocksPanel();
}

// O bloco e tudo o que sai dele pelas conexoes.
function branchIds(rootId) {
  var ids = [rootId];
  for (var i = 0; i < ids.length; i++) {
    state.connections.forEach(function (c) {
      if (c.from.elementId === ids[i] && ids.indexOf(c.to.elementId) < 0) ids.push(c.to.elementId);
    });
  }
  return ids;
}

function setHidden(ids, hidden) {
  ids.forEach(function (id) {
    var el = getElement(id);
    if (!el) return;
    if (hidden) el.hidden = true;
    else delete el.hidden;
  });
  refreshVisibility();
  scheduleSave();
}

function toggleCardHidden(id, wholeBranch) {
  var el = getElement(id);
  if (el) setHidden(wholeBranch ? branchIds(id) : [id], !el.hidden);
}

// Ordem automatica: cada raiz seguida das suas ramificacoes, de cima para baixo.
function automaticOrder() {
  var byPosition = state.elements.slice().sort(function (a, b) { return (a.y - b.y) || (a.x - b.x); });
  var targets = new Set(state.connections.map(function (c) { return c.to.elementId; }));
  var seen = new Set();
  var out = [];
  function visit(el) {
    if (seen.has(el.id)) return;
    seen.add(el.id);
    out.push(el);
    byPosition.forEach(function (child) {
      var linked = state.connections.some(function (c) {
        return c.from.elementId === el.id && c.to.elementId === child.id;
      });
      if (linked) visit(child);
    });
  }
  byPosition.filter(function (el) { return !targets.has(el.id); }).forEach(visit);
  byPosition.forEach(visit);
  return out;
}

function orderedElements() {
  var list = automaticOrder();
  if (!list.some(function (el) { return Number.isFinite(el.order); })) return list;
  function rank(el) { return Number.isFinite(el.order) ? el.order : Infinity; }
  return list.sort(function (a, b) { return rank(a) === rank(b) ? 0 : rank(a) - rank(b); });
}

function moveBlock(id, delta) {
  var list = orderedElements();
  var from = list.findIndex(function (el) { return el.id === id; });
  var to = from + delta;
  if (from < 0 || to < 0 || to >= list.length) return;
  list.splice(to, 0, list.splice(from, 1)[0]);
  list.forEach(function (el, i) { el.order = i; });
  renderBlocksPanel();
  scheduleSave();
}

function resetBlockOrder() {
  state.elements.forEach(function (el) { delete el.order; });
  renderBlocksPanel();
  scheduleSave();
}

function smallButton(label, title, onClick) {
  var b = document.createElement('button');
  b.type = 'button';
  b.textContent = label;
  b.title = title;
  b.addEventListener('click', onClick);
  return b;
}

function renderBlocksPanel() {
  if (blocksPanel.hidden) return;
  blocksList.textContent = '';
  orderedElements().forEach(function (el, i) {
    var shown = presentation ? presentation.visible.has(el.id) : !el.hidden;
    var closed = closedAway().has(el.id);
    var li = document.createElement('li');
    li.className = 'block-item' + (shown && !closed ? '' : ' off');
    li.dataset.id = el.id;

    var label = smallButton((i + 1) + '. ' + truncate((el.text || '').trim() || 'bloco vazio', 34), 'Ir até o bloco', function () {
      if (closed) toast('Este bloco está em um ramo fechado');
      else focusElements([el.id]);
    });
    label.className = 'block-label';
    li.appendChild(label);

    var eye = smallButton('', shown ? 'Ocultar' : 'Reexibir', function (e) {
      if (presentation) toggleRevealed(el.id);
      else toggleCardHidden(el.id, e.shiftKey);
    });
    eye.className = 'block-eye';
    eye.innerHTML = icon('eye');
    eye.style.opacity = shown ? '1' : '.35';
    li.appendChild(eye);

    if (!presentation) {
      li.appendChild(smallButton('↑', 'Apresentar antes', function () { moveBlock(el.id, -1); }));
      li.appendChild(smallButton('↓', 'Apresentar depois', function () { moveBlock(el.id, 1); }));
    }
    blocksList.appendChild(li);
  });
}

function setBlocksPanel(open) {
  blocksPanel.hidden = !open;
  document.getElementById('toggleBlocks').classList.toggle('active', open);
  renderBlocksPanel();
}

function setAllBlocks(visible) {
  var ids = state.elements.map(function (el) { return el.id; });
  if (presentation) {
    presentation.visible = new Set(visible ? ids : []);
    refreshVisibility();
    updatePresentBar();
  } else {
    setHidden(ids, !visible);
  }
}
