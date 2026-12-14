'use strict';

function updateGhost(clientX, clientY) {
  placementCursor.x = clientX;
  placementCursor.y = clientY;
  var gx = clientX + 14;
  var gy = clientY + 14;
  placementGhostPos.x = gx;
  placementGhostPos.y = gy;
  placementGhost.style.left = gx + 'px';
  placementGhost.style.top = gy + 'px';
  placementGhost.style.width = (280 * state.view.zoom) + 'px';
}

function startPlacement(source, prefillText) {
  var el = getElement(source.elementId);
  if (!el) return;
  closeDict();
  endConnection();
  clearConnectionSelection();
  placingBranch = source;
  placementPrefill = prefillText || null;
  hideBranchButton();
  closeColorPicker();
  branchBtn.hidden = true;
  document.body.classList.add('placing-branch');
  placementLayer.hidden = false;
  placementHint.textContent = 'Clique no quadro para posicionar a ramificação · Esc para cancelar';
  placementHint.hidden = false;
  placementGhost.hidden = false;

  var px = window.innerWidth / 2;
  var py = window.innerHeight / 2;
  if (source.start != null) {
    var rects = getAnchorClientRects(el, source);
    if (rects.length) {
      var last = rects[rects.length - 1];
      px = last.right + 26;
      py = last.top;
    }
  } else {
    var srcRec = domById.get(el.id);
    if (srcRec) {
      var r = srcRec.wrap.getBoundingClientRect();
      px = r.right + 26;
      py = r.top;
    }
  }
  updateGhost(px, py);
}

function cancelPlacement() {
  placingBranch = null;
  placementPrefill = null;
  document.body.classList.remove('placing-branch');
  placementLayer.hidden = true;
  placementGhost.hidden = true;
  placementHint.hidden = true;
}

function placeBranchAt(clientX, clientY) {
  var source = placingBranch;
  if (!source) return;
  var srcEl = getElement(source.elementId);
  if (!srcEl) { cancelPlacement(); return; }
  var prefill = placementPrefill;

  var wx = (clientX - state.view.x) / state.view.zoom;
  var wy = (clientY - state.view.y) / state.view.zoom;

  var note = {
    id: uid('el'),
    type: 'note',
    x: wx,
    y: wy,
    w: 280,
    color: defaultColor('note'),
    text: prefill ? prefill.text : 'Escreva sua observação…',
    html: prefill ? prefill.html : ''
  };
  var from;
  if (source.start != null) {
    from = { elementId: source.elementId, start: source.start, end: source.end, text: source.text };
  } else {
    from = { elementId: source.elementId };
  }
  var conn = {
    id: uid('c'),
    from: from,
    to: { elementId: note.id },
    status: 'ok'
  };

  openBranch(source.elementId);
  state.elements.push(note);
  state.connections.push(conn);

  var rec = createElementEl(note);
  rec.wrap.style.zIndex = String(++zTop);

  if (from.start != null) applyReferenceStyle(from.elementId, from);
  cancelPlacement();
  window.getSelection().removeAllRanges();
  scheduleSave();
  redrawConnections();
  refreshConnList();
  if (!prefill) focusBody(rec);
  toast(source.start != null ? 'Ramificação criada a partir de "' + source.text + '"' : 'Ramificação criada a partir da caixa');
}
