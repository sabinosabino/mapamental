'use strict';

/* Estilo de mapa mental: tema central, uma cor por ramo e "+" para criar sub-bloco. */
var BRANCH_COLORS = ['#f2557a', '#f59f1a', '#2fb56a', '#1ea7e1', '#8b5cf6', '#e8603c', '#12a89d', '#d9468f'];
var ROOT_COLOR = '#5457e6';

// Quem recebe cor: cada filho direto de um tema central inicia um ramo; os descendentes herdam.
function branchStyles() {
  var colors = new Map();
  var targets = new Set(state.connections.map(function (c) { return c.to.elementId; }));
  var roots = new Set();
  var queue = [];
  var next = 0;
  state.elements.forEach(function (el) {
    if (targets.has(el.id) || !hasBranch(el.id)) return;
    roots.add(el.id);
    queue.push(el.id);
  });
  for (var i = 0; i < queue.length; i++) {
    state.connections.forEach(function (c) {
      var to = c.to.elementId;
      if (c.from.elementId !== queue[i] || roots.has(to) || colors.has(to)) return;
      colors.set(to, colors.get(queue[i]) || BRANCH_COLORS[next++ % BRANCH_COLORS.length]);
      queue.push(to);
    });
  }
  return { colors: colors, roots: roots };
}

function applyBranchStyle(rec, styles) {
  var root = styles.roots.has(rec.el.id);
  var color = root ? ROOT_COLOR : styles.colors.get(rec.el.id);
  rec.wrap.classList.toggle('root', root);
  rec.wrap.classList.toggle('in-branch', !root && !!color);
  rec.wrap.style.borderColor = color || borderFor(rec.el.color);
  rec.wrap.style.setProperty('--branch', color || ROOT_COLOR);
}

// Cria um bloco ligado, a direita do pai e sem cair em cima de outro.
function addChild(parentId) {
  var parent = getElement(parentId);
  if (!parent || presentation) return;
  cancelPlacement();
  endConnection();
  closeDict();
  hideBranchButton();
  syncAllTexts(true);
  openBranch(parentId);

  var x = parent.x + parent.w + 110;
  var y = parent.y;
  function overlaps(other) {
    if (!isShown(other)) return false;
    var h = elementWorldHeight(other);
    return x < other.x + other.w + 20 && x + 280 + 20 > other.x && y < other.y + h + 24 && y + 60 + 24 > other.y;
  }
  while (state.elements.some(overlaps)) y += 24;

  var note = { id: uid('el'), type: 'note', x: x, y: y, w: 280, color: '#ffffff', text: 'Novo tópico' };
  state.elements.push(note);
  state.connections.push({ id: uid('c'), from: { elementId: parentId }, to: { elementId: note.id }, status: 'ok' });
  var rec = createElementEl(note);
  refreshConnList();
  redrawConnections();
  scheduleSave();
  selectElement(note.id);
  focusBody(rec);

  // Traz o bloco novo para a tela se ele nasceu fora dela.
  var r = rec.wrap.getBoundingClientRect();
  if (r.right > window.innerWidth - 20 || r.bottom > window.innerHeight - 80 || r.top < 110 || r.left < 0) {
    focusElements([parentId, note.id], state.view.zoom);
  }
}

function createAddChildButton(el, wrap) {
  var button = document.createElement('button');
  button.type = 'button';
  button.className = 'add-child';
  button.textContent = '+';
  button.title = 'Novo sub-bloco (Tab)';
  button.addEventListener('pointerdown', function (e) { e.preventDefault(); e.stopPropagation(); });
  button.addEventListener('click', function (e) {
    e.stopPropagation();
    addChild(el.id);
  });
  wrap.appendChild(button);
}
