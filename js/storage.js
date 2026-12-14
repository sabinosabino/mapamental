'use strict';

function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveNow, 300);
}

function saveNow() {
  recordHistory();
  renderBlocksPanel();
  try {
    localStorage.setItem(currentMapKey(), JSON.stringify(persistableState()));
  } catch (err) {
    if (err && (err.name === 'QuotaExceededError' || err.code === 22 || err.code === 1014)) {
      toast('Limite de armazenamento atingido. Remova imagens grandes.');
    } else {
      toast('Falha ao salvar: ' + err.message);
    }
  }
}

function readUiPrefs() {
  var prefs = { info: false, conn: false, lines: true };
  try {
    var raw = localStorage.getItem(UI_KEY);
    if (raw) {
      var data = JSON.parse(raw);
      if (data && typeof data === 'object') {
        if (typeof data.info === 'boolean') prefs.info = data.info;
        if (typeof data.conn === 'boolean') prefs.conn = data.conn;
        if (typeof data.lines === 'boolean') prefs.lines = data.lines;
      }
    }
  } catch (e) {}
  return prefs;
}

function writeUiPrefs(prefs) {
  try { localStorage.setItem(UI_KEY, JSON.stringify(prefs)); } catch (e) {}
}

function applyUiPrefs(prefs) {
  infoPanel.hidden = !prefs.info;
  connPanel.hidden = !prefs.conn;
  linesHidden = !prefs.lines;
  toggleInfo.classList.toggle('active', prefs.info);
  toggleConn.classList.toggle('active', prefs.conn);
  toggleLines.classList.toggle('active', prefs.lines);
  toggleInfo.setAttribute('aria-pressed', prefs.info ? 'true' : 'false');
  toggleConn.setAttribute('aria-pressed', prefs.conn ? 'true' : 'false');
  toggleLines.setAttribute('aria-pressed', prefs.lines ? 'true' : 'false');
  redrawConnections();
}

function toggleUiPref(key) {
  var prefs = readUiPrefs();
  prefs[key] = !prefs[key];
  writeUiPrefs(prefs);
  applyUiPrefs(prefs);
}

function applyView() {
  world.style.transform = 'translate(' + state.view.x + 'px, ' + state.view.y + 'px) scale(' + state.view.zoom + ')';
  viewport.style.backgroundSize = (GRID * state.view.zoom) + 'px ' + (GRID * state.view.zoom) + 'px';
  viewport.style.backgroundPosition = state.view.x + 'px ' + state.view.y + 'px';
  updateZoomLabel();
}

function resetRuntimeState() {
  placingBranch = null;
  placementPrefill = null;
  connectingSource = null;
  connectHoverId = null;
  pendingAnchor = null;
  formatBody = null;
  formatRange = null;
  formattingInProgress = false;
  selectedElementId = null;
  selectedConnectionId = null;
  colorTargetId = null;
  isEditingText = false;
  panning = null;
  clearTimeout(saveTimer);
  domById.forEach(function (rec) {
    var t = textTimers.get(rec);
    if (t) clearTimeout(t);
  });
  textTimers = new WeakMap();
  hideBranchButton();
  closeColorPicker();
  closeDict();
  document.body.classList.remove('placing-branch', 'connecting-branch');
  placementLayer.hidden = true;
  placementGhost.hidden = true;
  placementHint.hidden = true;
  connectPreview.hidden = true;
  connDeleteBtn.hidden = true;
}

function applyMapData(data) {
  resetRuntimeState();
  world.textContent = '';
  domById.clear();
  zTop = 1;
  state.elements = [];
  state.connections = [];
  state.view = { x: 0, y: 0, zoom: 1 };

  if (data && Array.isArray(data.elements)) {
    for (var i = 0; i < data.elements.length; i++) {
      var el = data.elements[i];
      if (!el || !el.id) continue;
      el.x = Number.isFinite(el.x) ? el.x : 0;
      el.y = Number.isFinite(el.y) ? el.y : 0;
      el.w = Number.isFinite(el.w) ? el.w : (el.type === 'note' ? 280 : 360);
      el.h = Number(el.h);
      if (!Number.isFinite(el.h) || el.h <= 0) delete el.h;
      el.text = typeof el.text === 'string' ? el.text : '';
      el.title = el.title || (el.type === 'note' ? 'Observação' : 'Texto');
      state.elements.push(el);
    }
    state.connections = Array.isArray(data.connections) ? data.connections : [];
    state.view = Object.assign({ x: 0, y: 0, zoom: 1 }, data.view || {});
  }

  for (var j = 0; j < state.elements.length; j++) createElementEl(state.elements[j]);
  applyView();

  requestAnimationFrame(function () {
    for (var k = 0; k < state.elements.length; k++) validateElementAnchors(state.elements[k].id);

    var marked = false;
    for (var m = 0; m < state.connections.length; m++) {
      var conn = state.connections[m];
      if (conn.from && conn.from.start != null && conn.fromStatus !== 'broken') {
        var fromRec = domById.get(conn.from.elementId);
        if (fromRec && ensureReferenceStyle(fromRec, conn.from)) marked = true;
      }
      if (conn.to && conn.to.start != null && conn.toStatus !== 'broken') {
        var toRec = domById.get(conn.to.elementId);
        if (toRec && ensureReferenceStyle(toRec, conn.to)) marked = true;
      }
    }
    if (marked) saveNow();

    redrawConnections();
    refreshConnList();
    settleHistory();
    renderBlocksPanel();
  });
}

function seed() {
  applyMapData({
    elements: [{
      id: uid('el'),
      type: 'text',
      x: 140,
      y: 160,
      w: 380,
      title: 'Gênesis 1:1',
      text: 'No princípio, criou Deus os céus e a terra.'
    }],
    connections: [],
    view: { x: 0, y: 0, zoom: 1 }
  });
  saveNow();
}
