'use strict';

function syncTextNow(rec) {
  var txt = rec.body.textContent;
  rec.el.text = txt;
  rec.el.html = rec.body.innerHTML;
  validateElementAnchors(rec.el.id);
  scheduleSave();
  redrawConnections();
  refreshConnList();
}

function scheduleTextSync(rec) {
  var prev = textTimers.get(rec);
  if (prev) clearTimeout(prev);
  textTimers.set(rec, setTimeout(function () {
    textTimers.delete(rec);
    syncTextNow(rec);
  }, 350));
}

function selectElement(id) {
  clearConnectionSelection();
  if (selectedElementId && selectedElementId !== id) {
    var prev = domById.get(selectedElementId);
    if (prev) prev.wrap.classList.remove('selected');
  }
  selectedElementId = id;
  var rec = domById.get(id);
  if (rec) rec.wrap.classList.add('selected');
}

function clearElementSelection() {
  if (!selectedElementId) return;
  var rec = domById.get(selectedElementId);
  if (rec) rec.wrap.classList.remove('selected');
  selectedElementId = null;
}

function defaultColor(type) {
  return type === 'note' ? '#fffbe6' : '#ffffff';
}

function darken(hex, amount) {
  var m = /^#([0-9a-f]{6})$/i.exec(hex || '');
  if (!m) return '#d9dde5';
  var n = parseInt(m[1], 16);
  var r = Math.round(((n >> 16) & 255) * (1 - amount));
  var g = Math.round(((n >> 8) & 255) * (1 - amount));
  var b = Math.round((n & 255) * (1 - amount));
  return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
}

function borderFor(color) {
  var c = String(color || '').toLowerCase();
  if (c === '#ffffff') return '#d9dde5';
  if (c === '#fffbe6') return '#e6d98f';
  return darken(color, 0.18);
}

function applyElementColor(rec) {
  var color = rec.el.color || defaultColor(rec.el.type);
  rec.wrap.style.backgroundColor = color;
  rec.wrap.style.borderColor = borderFor(color);
  if (rec.colorBtn) rec.colorBtn.style.background = color;
}

function setElementColor(id, color) {
  var el = getElement(id);
  if (!el) return;
  el.color = color;
  var rec = domById.get(id);
  if (rec) applyElementColor(rec);
  scheduleSave();
  applyAllVisibility();
}

function openColorPicker(id, anchor) {
  var el = getElement(id);
  if (!el) return;
  closeDict();
  selectElement(id);
  colorTargetId = id;
  hideBranchButton();

  var current = (el.color || defaultColor(el.type)).toLowerCase();
  customColor.value = /^#[0-9a-f]{6}$/i.test(current) ? current : '#ffffff';
  var swatches = colorSwatches.querySelectorAll('.swatch');
  for (var i = 0; i < swatches.length; i++) {
    if (swatches[i].dataset.color.toLowerCase() === current) swatches[i].classList.add('active');
    else swatches[i].classList.remove('active');
  }

  colorPopover.hidden = false;
  var r = anchor.getBoundingClientRect();
  var pw = colorPopover.offsetWidth || 160;
  var ph = colorPopover.offsetHeight || 100;
  var x = Math.min(r.left, window.innerWidth - pw - 10);
  var y = r.bottom + 8;
  if (y + ph > window.innerHeight - 10) y = r.top - ph - 8;
  colorPopover.style.left = Math.max(10, x) + 'px';
  colorPopover.style.top = Math.max(10, y) + 'px';
}

function closeColorPicker() {
  colorPopover.hidden = true;
  colorTargetId = null;
}

function removeElement(id) {
  checkpointHistory();
  state.elements = state.elements.filter(function (e) { return e.id !== id; });
  state.connections = state.connections.filter(function (c) {
    return c.from.elementId !== id && c.to.elementId !== id;
  });
  if (selectedConnectionId && !getConnection(selectedConnectionId)) {
    selectedConnectionId = null;
    connDeleteBtn.hidden = true;
  }
  var rec = domById.get(id);
  if (rec && rec.wrap.parentNode) rec.wrap.parentNode.removeChild(rec.wrap);
  domById.delete(id);
  if (selectedElementId === id) selectedElementId = null;
  if (colorTargetId === id) closeColorPicker();
  if (pendingAnchor && pendingAnchor.elementId === id) hideBranchButton();
  hideBranchButton();
  scheduleSave();
  redrawConnections();
  refreshConnList();
  toast('Elemento excluído');
}

function syncAllTexts(validate) {
  for (var i = 0; i < state.elements.length; i++) {
    var el = state.elements[i];
    var rec = domById.get(el.id);
    if (!rec) continue;
    var txt = rec.body.textContent;
    var changed = el.text !== txt;
    el.text = txt;
    el.html = rec.body.innerHTML;
    if (changed && validate) validateElementAnchors(el.id);
  }
}

function insertTextAtSelection(text) {
  var sel = window.getSelection();
  if (!sel || !sel.rangeCount) return;
  var range = sel.getRangeAt(0);
  if (!range) return;
  range.deleteContents();
  var node = document.createTextNode(text);
  range.insertNode(node);
  var after = document.createRange();
  after.setStart(node, node.nodeValue.length);
  after.collapse(true);
  sel.removeAllRanges();
  sel.addRange(after);
}

function getClipboardImage(clip) {
  if (!clip) return null;
  if (clip.items) {
    for (var i = 0; i < clip.items.length; i++) {
      var item = clip.items[i];
      if (item && item.kind === 'file' && /^image\//i.test(item.type || '')) {
        var f = item.getAsFile ? item.getAsFile() : null;
        if (f) return f;
      }
    }
  }
  if (clip.files) {
    for (var j = 0; j < clip.files.length; j++) {
      if (clip.files[j] && /^image\//i.test(clip.files[j].type || '')) return clip.files[j];
    }
  }
  return null;
}

function imageFileToDataUrl(file, callback) {
  var url = URL.createObjectURL(file);
  var img = new Image();
  img.onload = function () {
    URL.revokeObjectURL(url);
    try {
      var maxDim = 1600;
      var w = img.naturalWidth || img.width || 0;
      var h = img.naturalHeight || img.height || 0;
      if (!w || !h) { callback(null); return; }
      var scale = Math.min(1, maxDim / Math.max(w, h));
      var cw = Math.max(1, Math.round(w * scale));
      var ch = Math.max(1, Math.round(h * scale));
      var canvas = document.createElement('canvas');
      canvas.width = cw;
      canvas.height = ch;
      var ctx = canvas.getContext('2d');
      if (!ctx) { callback(null); return; }
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, cw, ch);
      ctx.drawImage(img, 0, 0, cw, ch);
      var mime = /^image\/jpe?g$/i.test(file.type || '') ? 'image/jpeg' : 'image/png';
      var dataUrl = canvas.toDataURL(mime, 0.85);
      if (dataUrl.length > 1400000 && mime !== 'image/jpeg') {
        var jpeg = canvas.toDataURL('image/jpeg', 0.72);
        if (jpeg.length < dataUrl.length) dataUrl = jpeg;
      }
      callback(dataUrl);
    } catch (e) {
      callback(null);
    }
  };
  img.onerror = function () {
    URL.revokeObjectURL(url);
    callback(null);
  };
  img.src = url;
}

function insertImageIntoCard(rec, dataUrl) {
  var img = document.createElement('img');
  img.className = 'card-image';
  img.alt = 'imagem';
  img.src = dataUrl;

  var inserted = false;
  var sel = window.getSelection();
  if (sel && sel.rangeCount) {
    var range = sel.getRangeAt(0);
    if (rec.body.contains(range.startContainer) && rec.body.contains(range.endContainer)) {
      range.deleteContents();
      range.insertNode(img);
      var after = document.createRange();
      after.setStartAfter(img);
      after.collapse(true);
      sel.removeAllRanges();
      sel.addRange(after);
      inserted = true;
    }
  }
  if (!inserted) rec.body.appendChild(img);
  syncTextNow(rec);
  toast('Imagem adicionada');
}

function processPastedImage(file, rec) {
  imageFileToDataUrl(file, function (dataUrl) {
    if (!dataUrl) { toast('Não foi possível processar a imagem'); return; }
    insertImageIntoCard(rec, dataUrl);
  });
}

function attachElementEvents(rec) {
  var el = rec.el, wrap = rec.wrap, head = rec.head, body = rec.body;

  wrap.addEventListener('pointerdown', function (e) {
    wrap.style.zIndex = String(++zTop);
    if (e.target && e.target.closest && e.target.closest('.element-del')) return;
    selectElement(el.id);
  });

  head.addEventListener('pointerdown', function (e) {
    if (e.button !== 0) return;
    if (e.target && e.target.closest && e.target.closest('.element-del')) return;
    isEditingText = false;
    var active = document.activeElement;
    if (active && active.isContentEditable) active.blur();
    selectElement(el.id);
    e.preventDefault();
    e.stopPropagation();
    hideBranchButton();

    var startX = e.clientX;
    var startY = e.clientY;
    var ox = el.x;
    var oy = el.y;
    var pid = e.pointerId;
    try { head.setPointerCapture(pid); } catch (_) {}

    function onMove(ev) {
      if (ev.pointerId !== pid) return;
      el.x = ox + (ev.clientX - startX) / state.view.zoom;
      el.y = oy + (ev.clientY - startY) / state.view.zoom;
      wrap.style.transform = 'translate(' + el.x + 'px, ' + el.y + 'px)';
      redrawConnections();
    }
    function onUp(ev) {
      if (ev.pointerId !== pid) return;
      try { head.releasePointerCapture(pid); } catch (_) {}
      head.removeEventListener('pointermove', onMove);
      head.removeEventListener('pointerup', onUp);
      head.removeEventListener('pointercancel', onUp);
      scheduleSave();
    }
    head.addEventListener('pointermove', onMove);
    head.addEventListener('pointerup', onUp);
    head.addEventListener('pointercancel', onUp);
  });

  body.addEventListener('pointerdown', function (e) {
    if (e.button !== 0 || !isCollapsed(el) || presentation) return;
    e.preventDefault();
    toggleCollapsed(el.id);
  });
  body.addEventListener('focus', function () { isEditingText = true; });
  body.addEventListener('input', function () { scheduleTextSync(rec); });
  body.addEventListener('blur', function () {
    isEditingText = false;
    syncTextNow(rec);
  });

  body.addEventListener('keydown', function (e) {
    if (e.key === 'Tab' && !e.shiftKey) {
      e.preventDefault();
      addChild(el.id);
      return;
    }
    if ((e.ctrlKey || e.metaKey) && !e.altKey) {
      var shortcut = String(e.key || '').toLowerCase();
      if (shortcut === 'b' || shortcut === 'i') {
        e.preventDefault();
        if (shortcut === 'b') toggleBold();
        else toggleItalic();
        return;
      }
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      insertTextAtSelection('\n');
      scheduleTextSync(rec);
    }
  });

  body.addEventListener('paste', function (e) {
    var clip = e.clipboardData || window.clipboardData;
    var image = getClipboardImage(clip);
    if (image) {
      e.preventDefault();
      processPastedImage(image, rec);
      return;
    }
    e.preventDefault();
    var text = clip ? clip.getData('text/plain') : '';
    insertTextAtSelection(text);
    scheduleTextSync(rec);
  });

  body.addEventListener('dragstart', function (e) { e.preventDefault(); });
}

function attachResizeHandle(el, wrap, handle, dir) {
  handle.addEventListener('pointerdown', function (e) {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    isEditingText = false;
    var active = document.activeElement;
    if (active && active.isContentEditable) active.blur();
    window.getSelection().removeAllRanges();
    selectElement(el.id);
    hideBranchButton();
    closeColorPicker();
    closeDict();

    var startX = e.clientX;
    var startY = e.clientY;
    var startW = el.w;
    var startH = wrap.getBoundingClientRect().height / state.view.zoom;
    var pid = e.pointerId;
    try { handle.setPointerCapture(pid); } catch (_) {}

    function onMove(ev) {
      if (ev.pointerId !== pid) return;
      var dx = (ev.clientX - startX) / state.view.zoom;
      var dy = (ev.clientY - startY) / state.view.zoom;
      if (dir === 'e' || dir === 'se') {
        el.w = Math.max(140, Math.round(startW + dx));
        wrap.style.width = el.w + 'px';
      }
      if (dir === 's' || dir === 'se') {
        el.h = Math.max(60, Math.round(startH + dy));
        wrap.style.height = el.h + 'px';
        wrap.classList.add('fixed-height');
      }
      redrawConnections();
    }

    function onUp(ev) {
      if (ev.pointerId !== pid) return;
      try { handle.releasePointerCapture(pid); } catch (_) {}
      handle.removeEventListener('pointermove', onMove);
      handle.removeEventListener('pointerup', onUp);
      handle.removeEventListener('pointercancel', onUp);
      scheduleSave();
      toast('Tamanho atualizado');
    }

    handle.addEventListener('pointermove', onMove);
    handle.addEventListener('pointerup', onUp);
    handle.addEventListener('pointercancel', onUp);
  });
}

function createElementEl(el) {
  var wrap = document.createElement('div');
  wrap.className = 'element ' + (el.type === 'note' ? 'note' : 'text');
  wrap.dataset.id = el.id;
  wrap.style.width = el.w + 'px';
  wrap.style.transform = 'translate(' + el.x + 'px, ' + el.y + 'px)';
  wrap.style.zIndex = String(++zTop);

  var head = document.createElement('div');
  head.className = 'element-head';
  var grip = document.createElement('span');
  grip.className = 'grip';
  grip.textContent = '⠿';

  var branchBtnEl = document.createElement('button');
  branchBtnEl.type = 'button';
  branchBtnEl.className = 'element-branch';
  branchBtnEl.innerHTML = icon('branch');
  branchBtnEl.title = 'Criar ramificação a partir desta caixa';
  branchBtnEl.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
  branchBtnEl.addEventListener('click', function (e) {
    e.stopPropagation();
    startPlacement({ elementId: el.id });
  });

  var connectBtnEl = document.createElement('button');
  connectBtnEl.type = 'button';
  connectBtnEl.className = 'element-connect';
  connectBtnEl.innerHTML = icon('connect');
  connectBtnEl.title = 'Criar conexão a partir desta caixa';
  connectBtnEl.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
  connectBtnEl.addEventListener('click', function (e) {
    e.stopPropagation();
    startConnection({ elementId: el.id });
  });

  var dictBtnEl = document.createElement('button');
  dictBtnEl.type = 'button';
  dictBtnEl.className = 'element-dict';
  dictBtnEl.innerHTML = icon('dict');
  dictBtnEl.title = 'Dicionário: buscar significado';
  dictBtnEl.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
  dictBtnEl.addEventListener('mousedown', function (e) { e.preventDefault(); });
  dictBtnEl.addEventListener('click', function (e) {
    e.stopPropagation();
    var recNow = domById.get(el.id);
    var anchor = recNow ? wordAnchorFromSelectionInBody(recNow.body, el.id) : null;
    openDict(el.id, dictBtnEl, anchor);
  });

  var colorBtn = document.createElement('button');
  colorBtn.type = 'button';
  colorBtn.className = 'element-color';
  colorBtn.title = 'Cor da caixa';
  colorBtn.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
  colorBtn.addEventListener('click', function (e) {
    e.stopPropagation();
    if (colorTargetId === el.id && !colorPopover.hidden) {
      closeColorPicker();
      return;
    }
    openColorPicker(el.id, colorBtn);
  });

  var delBtn = document.createElement('button');
  delBtn.type = 'button';
  delBtn.className = 'element-del';
  delBtn.innerHTML = icon('close');
  delBtn.title = 'Excluir elemento';
  delBtn.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
  delBtn.addEventListener('click', function (e) {
    e.stopPropagation();
    removeElement(el.id);
  });

  head.appendChild(grip);
  head.appendChild(branchBtnEl);
  head.appendChild(connectBtnEl);
  head.appendChild(dictBtnEl);
  head.appendChild(colorBtn);

  var eyeBtn = document.createElement('button');
  eyeBtn.type = 'button';
  eyeBtn.className = 'element-eye';
  eyeBtn.innerHTML = icon('eye');
  eyeBtn.title = 'Bloco oculto na apresentação: reexibir';
  eyeBtn.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
  eyeBtn.addEventListener('click', function (e) {
    e.stopPropagation();
    toggleCardHidden(el.id, e.shiftKey);
  });
  head.appendChild(eyeBtn);
  head.appendChild(delBtn);

  var body = document.createElement('div');
  body.className = 'element-body';
  body.contentEditable = 'true';
  body.spellcheck = false;
  body.dataset.id = el.id;
  if (typeof el.html === 'string' && el.html.length) body.innerHTML = sanitizeHtml(el.html);
  else body.textContent = el.text || '';
  el.text = body.textContent;
  el.html = body.innerHTML;

  var handleE = document.createElement('div');
  handleE.className = 'element-resize e';
  handleE.title = 'Redimensionar largura';
  var handleS = document.createElement('div');
  handleS.className = 'element-resize s';
  handleS.title = 'Redimensionar altura';
  var handleSE = document.createElement('div');
  handleSE.className = 'element-resize se';
  handleSE.title = 'Redimensionar largura e altura';

  wrap.appendChild(head);
  wrap.appendChild(body);
  wrap.appendChild(handleE);
  wrap.appendChild(handleS);
  wrap.appendChild(handleSE);

  if (Number.isFinite(el.h) && el.h > 0) {
    wrap.style.height = el.h + 'px';
    wrap.classList.add('fixed-height');
  }

  var controls = createCollapseControls(el, wrap, head);
  createAddChildButton(el, wrap);
  world.appendChild(wrap);

  if (!el.color) el.color = defaultColor(el.type);

  var rec = { el: el, wrap: wrap, head: head, body: body, colorBtn: colorBtn,
    collapseBtn: controls.collapseBtn, branchToggle: controls.branchToggle };
  domById.set(el.id, rec);
  applyElementColor(rec);
  applyVisibility(rec);
  attachElementEvents(rec);
  attachResizeHandle(el, wrap, handleE, 'e');
  attachResizeHandle(el, wrap, handleS, 's');
  attachResizeHandle(el, wrap, handleSE, 'se');
  return rec;
}

function focusBody(rec) {
  suppressSelectionUI = true;
  hideBranchButton();
  try { rec.body.focus(); } catch (_) {}
  var range = document.createRange();
  range.selectNodeContents(rec.body);
  var sel = window.getSelection();
  sel.removeAllRanges();
  sel.addRange(range);
  setTimeout(function () { suppressSelectionUI = false; }, 80);
}

function centerWorldFor(width, height) {
  var cx = window.innerWidth / 2;
  var cy = window.innerHeight / 2;
  return {
    x: (cx - state.view.x) / state.view.zoom - width / 2,
    y: (cy - state.view.y) / state.view.zoom - height / 2
  };
}

function addTextElement() {
  cancelPlacement();
  endConnection();
  closeDict();
  hideBranchButton();
  var pos = centerWorldFor(360, 60);
  var textEl = {
    id: uid('el'),
    type: 'text',
    x: pos.x,
    y: pos.y,
    w: 360,
    title: 'Texto',
    text: 'Novo texto bíblico. Selecione uma palavra para criar uma ramificação.'
  };
  state.elements.push(textEl);
  var rec = createElementEl(textEl);
  scheduleSave();
  focusBody(rec);
  redrawConnections();
  refreshConnList();
}

function addNoteElement() {
  cancelPlacement();
  endConnection();
  closeDict();
  hideBranchButton();
  var pos = centerWorldFor(280, 60);
  var note = {
    id: uid('el'),
    type: 'note',
    x: pos.x,
    y: pos.y,
    w: 280,
    title: 'Observação',
    text: 'Nova observação.'
  };
  state.elements.push(note);
  var rec = createElementEl(note);
  scheduleSave();
  focusBody(rec);
  redrawConnections();
  refreshConnList();
}
