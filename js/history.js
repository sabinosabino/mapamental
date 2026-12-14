'use strict';

/* Desfazer/refazer: copias do conteudo (sem pan/zoom) por aba, apenas em memoria. */
var HISTORY_LIMIT = 60;
var historyByTab = new Map();
var restoringHistory = false;

function currentHistory() {
  var h = historyByTab.get(activeTabId);
  if (!h) {
    h = { past: [], future: [], current: null };
    historyByTab.set(activeTabId, h);
  }
  return h;
}

function recordHistory() {
  var h = currentHistory();
  var snap = JSON.stringify({ elements: state.elements, connections: state.connections });
  if (snap !== h.current) {
    if (h.current !== null) {
      h.past.push(h.current);
      if (h.past.length > HISTORY_LIMIT) h.past.shift();
      h.future = [];
    }
    h.current = snap;
  }
  updateHistoryButtons();
}

// Registra o que esta na tela antes de uma acao destrutiva, sem esperar o salvamento automatico.
function checkpointHistory() {
  syncAllTexts(true);
  recordHistory();
}

function stepHistory(fromKey, toKey, emptyMsg) {
  syncAllTexts(true);
  clearTimeout(saveTimer);
  saveNow();
  var h = currentHistory();
  if (!h[fromKey].length) { toast(emptyMsg); return; }
  h[toKey].push(h.current);
  h.current = h[fromKey].pop();
  var data = JSON.parse(h.current);
  data.view = Object.assign({}, state.view);
  restoringHistory = true;
  applyMapData(data);
  // Grava direto: saveNow registraria o estado recem-restaurado como uma nova edicao.
  try { localStorage.setItem(currentMapKey(), JSON.stringify(state)); } catch (e) {}
  h.current = JSON.stringify({ elements: state.elements, connections: state.connections });
  updateHistoryButtons();
}

// Chamado quando um mapa recem-carregado termina de revalidar as ancoras.
function settleHistory() {
  if (restoringHistory) {
    restoringHistory = false;
    currentHistory().current = JSON.stringify({ elements: state.elements, connections: state.connections });
    updateHistoryButtons();
  } else {
    recordHistory();
  }
}

function undo() { stepHistory('past', 'future', 'Nada para desfazer'); }
function redo() { stepHistory('future', 'past', 'Nada para refazer'); }

function updateHistoryButtons() {
  var h = currentHistory();
  document.getElementById('undoBtn').disabled = !h.past.length;
  document.getElementById('redoBtn').disabled = !h.future.length;
}
