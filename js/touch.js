'use strict';

/* Celular e tablet: selecao de texto, posicionamento de ramo, arrastar e pinca. */
var touchQuery = window.matchMedia('(pointer: coarse)');
var touchSelectionTimer = null;
var pinch = null;

function isTouch() {
  return touchQuery.matches;
}

// No toque nao ha "mouseup" confiavel ao selecionar: acompanha a propria selecao.
document.addEventListener('selectionchange', function () {
  if (!isTouch() || formattingInProgress || suppressSelectionUI) return;
  clearTimeout(touchSelectionTimer);
  // A espera tambem mantem a ancora viva enquanto o dedo toca num botao da barra.
  touchSelectionTimer = setTimeout(tryShowBranchButton, 350);
});

// Tocar nos botoes nao pode desfazer a selecao.
[formatBar, branchBtn].forEach(function (node) {
  node.addEventListener('pointerdown', function (e) { e.preventDefault(); });
});

// Barra de cima no celular: o resto das opcoes abre no botao de menu.
var mainToolbar = document.getElementById('toolbar');
var moreBtn = document.getElementById('moreBtn');
function setMoreMenu(open) {
  mainToolbar.classList.toggle('open', open);
  moreBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
}
moreBtn.addEventListener('click', function () { setMoreMenu(!mainToolbar.classList.contains('open')); });
// Fecha depois de escolher uma opcao ou tocar fora. "Exportar" abre um submenu.
document.addEventListener('click', function (e) {
  if (e.target.closest('#moreBtn') || e.target.closest('#exportMenu summary')) return;
  if (!e.target.closest('#toolbar') || e.target.closest('button')) setMoreMenu(false);
});

// Mantem a barra acima do teclado virtual.
function updateKeyboardOffset() {
  var vv = window.visualViewport;
  var hidden = vv ? Math.max(0, window.innerHeight - vv.height - vv.offsetTop) : 0;
  document.documentElement.style.setProperty('--keyboard', hidden + 'px');
}
if (window.visualViewport) {
  window.visualViewport.addEventListener('resize', updateKeyboardOffset);
  window.visualViewport.addEventListener('scroll', updateKeyboardOffset);
}

function isBackground(node) {
  return node === viewport || node === world;
}

function pinchInfo(touches) {
  var a = touches[0];
  var b = touches[1];
  return {
    distance: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
    x: (a.clientX + b.clientX) / 2,
    y: (a.clientY + b.clientY) / 2
  };
}

viewport.addEventListener('touchstart', function (e) {
  if (e.touches.length === 2) {
    e.preventDefault();
    panning = null;
    cancelAnimationFrame(cameraFrame);
    hideBranchButton();
    pinch = pinchInfo(e.touches);
  } else if (isBackground(e.target)) {
    e.preventDefault();
    // Sem o comportamento padrao o foco nao sai sozinho do texto: fecha o teclado aqui.
    if (document.activeElement && document.activeElement.isContentEditable) document.activeElement.blur();
    window.getSelection().removeAllRanges();
    closeColorPicker();
    closeDict();
  }
}, { passive: false });

viewport.addEventListener('touchmove', function (e) {
  if (pinch && e.touches.length === 2) {
    e.preventDefault();
    var now = pinchInfo(e.touches);
    state.view.x += now.x - pinch.x;
    state.view.y += now.y - pinch.y;
    zoomAtPoint(now.x, now.y, -Math.log(now.distance / pinch.distance) / 0.0015);
    pinch = now;
  } else if (panning) {
    e.preventDefault();
  }
}, { passive: false });

['touchend', 'touchcancel'].forEach(function (type) {
  viewport.addEventListener(type, function (e) {
    if (e.touches.length < 2) pinch = null;
  });
});

updateKeyboardOffset();

// Tela estreita: abre ja com o mapa inteiro visivel. Espera main.js carregar o mapa.
window.addEventListener('load', function () {
  if (window.innerWidth <= 700) setTimeout(fitAll, 100);
});
