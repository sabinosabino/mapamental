'use strict';

function zoomAtPoint(clientX, clientY, deltaY) {
  var factor = Math.exp(-deltaY * 0.0015);
  var newZoom = clamp(state.view.zoom * factor, 0.2, 4);
  var wx = (clientX - state.view.x) / state.view.zoom;
  var wy = (clientY - state.view.y) / state.view.zoom;
  state.view.x = clientX - wx * newZoom;
  state.view.y = clientY - wy * newZoom;
  state.view.zoom = newZoom;
  applyView();
  redrawConnections();
  if (placingBranch) updateGhost(placementCursor.x, placementCursor.y);
  else if (connectingSource) updateConnectPreview(connectCursor.x, connectCursor.y);
  scheduleSave();
}

viewport.addEventListener('wheel', function (e) {
  e.preventDefault();
  hideBranchButton();
  closeColorPicker();
  closeDict();
  zoomAtPoint(e.clientX, e.clientY, e.deltaY);
}, { passive: false });

placementLayer.addEventListener('wheel', function (e) {
  e.preventDefault();
  zoomAtPoint(e.clientX, e.clientY, e.deltaY);
}, { passive: false });

placementLayer.addEventListener('pointermove', function (e) {
  if (placingBranch) updateGhost(e.clientX, e.clientY);
  else if (connectingSource) updateConnectPreview(e.clientX, e.clientY);
});

placementLayer.addEventListener('pointerdown', function (e) {
  if (placingBranch) {
    if (e.button === 2) {
      e.preventDefault();
      cancelPlacement();
      return;
    }
    if (e.button !== 0) return;
    e.preventDefault();
    if (e.pointerType === 'touch') updateGhost(e.clientX - 34, e.clientY - 34);
    placeBranchAt(placementGhostPos.x, placementGhostPos.y);
    return;
  }
  if (connectingSource) {
    if (e.button === 2) {
      e.preventDefault();
      endConnection();
      return;
    }
    if (e.button !== 0) return;
    e.preventDefault();
    finishConnection(e.clientX, e.clientY);
  }
});

placementLayer.addEventListener('contextmenu', function (e) {
  if (placingBranch) {
    e.preventDefault();
    cancelPlacement();
  } else if (connectingSource) {
    e.preventDefault();
    endConnection();
  }
});

overlay.addEventListener('click', function (e) {
  var t = e.target;
  var id = t && t.getAttribute ? t.getAttribute('data-conn-id') : null;
  if (!id) return;
  e.stopPropagation();
  selectConnection(id);
});

connDeleteBtn.addEventListener('click', function (e) {
  e.stopPropagation();
  if (selectedConnectionId) removeConnection(selectedConnectionId);
});

viewport.addEventListener('pointerdown', function (e) {
  var isBackground = e.target === viewport || e.target === world;
  if (e.button === 0 && isBackground) {
    isEditingText = false;
    clearElementSelection();
    clearConnectionSelection();
    closeColorPicker();
    closeDict();
  }
  if (e.button === 1 || (e.button === 0 && isBackground)) {
    e.preventDefault();
    hideBranchButton();
    panning = {
      startX: e.clientX,
      startY: e.clientY,
      ox: state.view.x,
      oy: state.view.y,
      pointerId: e.pointerId
    };
    try { viewport.setPointerCapture(e.pointerId); } catch (_) {}
    viewport.style.cursor = 'grabbing';
  }
});

viewport.addEventListener('pointermove', function (e) {
  if (!panning || e.pointerId !== panning.pointerId) return;
  state.view.x = panning.ox + (e.clientX - panning.startX);
  state.view.y = panning.oy + (e.clientY - panning.startY);
  applyView();
  redrawConnections();
});

function endPan(e) {
  if (!panning) return;
  if (e && e.pointerId !== panning.pointerId) return;
  try { viewport.releasePointerCapture(panning.pointerId); } catch (_) {}
  panning = null;
  viewport.style.cursor = '';
  scheduleSave();
}

viewport.addEventListener('pointerup', endPan);

viewport.addEventListener('pointercancel', endPan);

document.addEventListener('mouseup', function (e) {
  if (e.target && e.target.closest && (e.target.closest('#branchBtn') || e.target.closest('#formatBar') || e.target.closest('#colorPopover'))) return;
  setTimeout(tryShowBranchButton, 0);
});

document.addEventListener('mousedown', function (e) {
  var t = e.target;
  if (t && t.closest && (t.closest('#branchBtn') || t.closest('#formatBar'))) return;
  hideBranchButton();
  var insidePicker = t && t.closest && (t.closest('#colorPopover') || t.closest('.element-color'));
  if (!insidePicker) closeColorPicker();
  var insideDict = t && t.closest && (t.closest('#dictPopover') || t.closest('.element-dict'));
  if (!insideDict) closeDict();
});

document.addEventListener('selectionchange', function () {
  if (formattingInProgress) return;
  var sel = window.getSelection();
  if (!isTouch() && (!sel || sel.rangeCount === 0 || sel.isCollapsed)) hideBranchButton();
});

document.addEventListener('keydown', function (e) {
  if (e.key === 'Escape') {
    if (placingBranch) {
      cancelPlacement();
      return;
    }
    if (connectingSource) {
      endConnection();
      return;
    }
    hideBranchButton();
    closeColorPicker();
    closeDict();
    clearElementSelection();
    clearConnectionSelection();
    return;
  }
  if (e.key !== 'Delete' && e.key !== 'Backspace') return;
  var active = document.activeElement;
  if (isEditingText || (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA'))) return;
  if (selectedConnectionId) {
    e.preventDefault();
    removeConnection(selectedConnectionId);
    return;
  }
  if (!selectedElementId) return;
  e.preventDefault();
  removeElement(selectedElementId);
});

branchBtn.addEventListener('mousedown', function (e) { e.preventDefault(); });

branchBtn.addEventListener('click', function () {
  if (!pendingAnchor) return;
  var anchor = pendingAnchor;
  pendingAnchor = null;
  branchBtn.hidden = true;
  startPlacement(anchor);
});

formatBar.addEventListener('mousedown', function (e) {
  if (e.target && e.target.closest && e.target.closest('button')) e.preventDefault();
});

formatBar.addEventListener('click', function (e) {
  var btn = e.target && e.target.closest ? e.target.closest('button') : null;
  if (!btn) return;
  var fmt = btn.dataset.fmt;
  if (fmt === 'bold') toggleBold();
  else if (fmt === 'italic') toggleItalic();
  else if (fmt === 'smaller') fontStep(-2);
  else if (fmt === 'larger') fontStep(2);
  else if (fmt === 'clear') clearFormatting();
  else if (fmt === 'color') applyTextColor(btn.dataset.color);
  else if (fmt === 'connect') {
    if (pendingAnchor) startConnection(pendingAnchor);
  }
  else if (fmt === 'dict') {
    if (pendingAnchor) {
      var rec = domById.get(pendingAnchor.elementId);
      var el2 = rec ? rec.wrap.querySelector('.element-dict') : btn;
      openDict(pendingAnchor.elementId, el2, pendingAnchor);
    }
  }
});

for (var tc = 0; tc < TEXT_COLORS.length; tc++) {
  (function (color) {
    var chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'fmt-color';
    chip.dataset.fmt = 'color';
    chip.dataset.color = color;
    chip.style.background = color;
    chip.title = 'Cor do texto';
    fmtColors.appendChild(chip);
  })(TEXT_COLORS[tc]);
}

for (var p = 0; p < PALETTE.length; p++) {
  (function (color) {
    var swatch = document.createElement('button');
    swatch.type = 'button';
    swatch.className = 'swatch';
    swatch.dataset.color = color;
    swatch.style.background = color;
    swatch.title = color;
    swatch.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
    swatch.addEventListener('click', function (e) {
      e.stopPropagation();
      if (!colorTargetId) return;
      setElementColor(colorTargetId, color);
      closeColorPicker();
    });
    colorSwatches.appendChild(swatch);
  })(PALETTE[p]);
}

customColor.addEventListener('input', function () {
  if (colorTargetId) setElementColor(colorTargetId, customColor.value);
});

customColor.addEventListener('change', function () {
  if (colorTargetId) setElementColor(colorTargetId, customColor.value);
});

dictSearchBtn.addEventListener('click', searchDict);

dictInput.addEventListener('keydown', function (e) {
  if (e.key === 'Enter') {
    e.preventDefault();
    searchDict();
  }
});

dictAddBtn.addEventListener('click', appendDictToCard);

dictNewNoteBtn.addEventListener('click', dictNewNote);

toggleInfo.addEventListener('click', function () { toggleUiPref('info'); });

toggleConn.addEventListener('click', function () { toggleUiPref('conn'); });

toggleLines.addEventListener('click', function () { toggleUiPref('lines'); });

document.getElementById('addText').addEventListener('click', addTextElement);

document.getElementById('addNote').addEventListener('click', addNoteElement);

document.getElementById('exportJson').addEventListener('click', exportJSON);

document.getElementById('exportZip').addEventListener('click', exportProjectZip);

document.getElementById('exportPng').addEventListener('click', exportPNG);

document.getElementById('exportPdf').addEventListener('click', exportPDF);

document.getElementById('importJson').addEventListener('click', function () {
  cancelPlacement();
  endConnection();
  closeDict();
  importFile.value = '';
  importFile.click();
});

// Fecha o menu "Exportar" ao clicar fora ou escolher um item.
document.addEventListener('click', function (e) {
  if (!e.target.closest('#exportMenu summary')) document.getElementById('exportMenu').open = false;
});

importFile.addEventListener('change', function () {
  if (importFile.files && importFile.files[0]) importFromFile(importFile.files[0]);
});

document.getElementById('clearAll').addEventListener('click', function () {
  if (!window.confirm('Apagar todos os elementos e conexões desta aba?')) return;
  checkpointHistory();
  clearTimeout(saveTimer);
  applyMapData({ elements: [], connections: [], view: { x: 0, y: 0, zoom: 1 } });
  saveNow();
  toast('Aba limpa');
});

window.addEventListener('resize', function () {
  closeColorPicker();
  redrawConnections();
});

window.addEventListener('beforeunload', function () {
  syncAllTexts(true);
  saveNow();
  saveTabRegistry();
});

if (document.fonts && document.fonts.ready) {
  document.fonts.ready.then(function () { redrawConnections(); });
}

addTabBtn.addEventListener('click', addTab);

applyUiPrefs(readUiPrefs());

initTabs();

renderTabs();

loadActiveTab();
