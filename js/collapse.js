'use strict';

/* Recolher bloco (el.collapsed) e fechar ramo (el.branchClosed).
   Na apresentacao valem copias temporarias, para nao alterar o mapa salvo. */

var ICONS = {
  chevron: '<path d="M6 9l6 6 6-6"/>',
  branch: '<path d="M12 5v14M5 12h14"/>',
  connect: '<path d="M5 12h13M13 6l6 6-6 6"/>',
  dict: '<path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h11"/>',
  eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>'
};

function icon(name) {
  return '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">' + ICONS[name] + '</svg>';
}

function isCollapsed(el) {
  return presentation ? presentation.collapsed.has(el.id) : !!el.collapsed;
}

function isBranchClosed(el) {
  return presentation ? presentation.closed.has(el.id) : !!el.branchClosed;
}

function hasBranch(id) {
  return state.connections.some(function (c) {
    return c.from.elementId === id && c.to.elementId !== id;
  });
}

// Blocos que um ramo fechado em rootId esconde. Quem aponta de volta para a raiz (ciclo) fica.
function closedByRoot(rootId) {
  var ancestors = [rootId];
  for (var i = 0; i < ancestors.length; i++) {
    state.connections.forEach(function (c) {
      if (c.to.elementId === ancestors[i] && ancestors.indexOf(c.from.elementId) < 0) ancestors.push(c.from.elementId);
    });
  }
  return branchIds(rootId).filter(function (id) { return ancestors.indexOf(id) < 0; });
}

function closedAway() {
  var away = new Set();
  state.elements.forEach(function (el) {
    if (isBranchClosed(el)) closedByRoot(el.id).forEach(function (id) { away.add(id); });
  });
  return away;
}

// Entra no PNG e no PDF?
function isExported(el) {
  return !el.hidden && !closedAway().has(el.id);
}

function toggleCollapsed(id) {
  var el = getElement(id);
  if (!el) return;
  if (presentation) {
    if (!presentation.collapsed.delete(id)) presentation.collapsed.add(id);
  } else if (el.collapsed) delete el.collapsed;
  else el.collapsed = true;
  refreshVisibility();
  if (!presentation) scheduleSave();
}

function toggleBranch(id) {
  var el = getElement(id);
  if (!el) return;
  if (presentation) {
    if (presentation.closed.delete(id)) {
      closedByRoot(id).forEach(function (child) {
        if (!getElement(child).hidden) presentation.visible.add(child), presentation.opened.add(child);
      });
    } else presentation.closed.add(id);
  } else if (el.branchClosed) delete el.branchClosed;
  else el.branchClosed = true;
  refreshVisibility();
  if (!presentation) scheduleSave();
}

// Ao ligar um bloco novo a um ramo fechado, o ramo abre.
function openBranch(id) {
  var el = getElement(id);
  if (el) delete el.branchClosed;
}

function setAllCollapsed(collapsed) {
  state.elements.forEach(function (el) {
    if (presentation) {
      if (collapsed) presentation.collapsed.add(el.id);
      else presentation.collapsed.delete(el.id);
    } else if (collapsed) el.collapsed = true;
    else delete el.collapsed;
  });
  refreshVisibility();
  if (!presentation) scheduleSave();
}

function applyCollapse(rec, away) {
  var el = rec.el;
  var collapsed = isCollapsed(el);
  rec.wrap.classList.toggle('collapsed', collapsed);
  rec.collapseBtn.title = collapsed ? 'Expandir bloco' : 'Recolher bloco';
  rec.collapseBtn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');

  var closed = isBranchClosed(el);
  rec.branchToggle.hidden = !hasBranch(el.id) || away.has(el.id);
  rec.branchToggle.classList.toggle('closed', closed);
  rec.branchToggle.textContent = closed ? '+' + closedByRoot(el.id).length : '−';
  rec.branchToggle.title = closed ? 'Abrir ramo' : 'Fechar ramo';
}

function createCollapseControls(el, wrap, head) {
  var collapseBtn = document.createElement('button');
  collapseBtn.type = 'button';
  collapseBtn.className = 'element-collapse';
  collapseBtn.innerHTML = icon('chevron');
  collapseBtn.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
  collapseBtn.addEventListener('click', function (e) {
    e.stopPropagation();
    toggleCollapsed(el.id);
  });
  head.insertBefore(collapseBtn, head.firstChild);

  var branchToggle = document.createElement('button');
  branchToggle.type = 'button';
  branchToggle.className = 'branch-toggle';
  branchToggle.hidden = true;
  branchToggle.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
  branchToggle.addEventListener('click', function (e) {
    e.stopPropagation();
    toggleBranch(el.id);
  });
  wrap.appendChild(branchToggle);

  return { collapseBtn: collapseBtn, branchToggle: branchToggle };
}

/* Zoom por botoes, sempre em torno do centro da tela. */
function zoomBy(factor) {
  cancelAnimationFrame(cameraFrame);
  hideBranchButton();
  closeColorPicker();
  closeDict();
  zoomAtPoint(window.innerWidth / 2, window.innerHeight / 2, -Math.log(factor) / 0.0015);
}

function zoomReset() {
  zoomBy(1 / state.view.zoom);
}

function updateZoomLabel() {
  var text = Math.round(state.view.zoom * 100) + '%';
  document.getElementById('zoomLevel').textContent = text;
  document.getElementById('presZoomLevel').textContent = text;
}

['zoomIn', 'presZoomIn'].forEach(function (id) {
  document.getElementById(id).addEventListener('click', function () { zoomBy(1.2); });
});
['zoomOut', 'presZoomOut'].forEach(function (id) {
  document.getElementById(id).addEventListener('click', function () { zoomBy(1 / 1.2); });
});
['zoomLevel', 'presZoomLevel'].forEach(function (id) {
  document.getElementById(id).addEventListener('click', zoomReset);
});
document.getElementById('zoomFit').addEventListener('click', fitAll);
document.getElementById('collapseAll').addEventListener('click', function () { setAllCollapsed(true); });
document.getElementById('expandAll').addEventListener('click', function () { setAllCollapsed(false); });
