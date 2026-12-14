'use strict';

function elementWorldHeight(el) {
  var rec = domById.get(el.id);
  if (!rec) return 0;
  return rec.wrap.getBoundingClientRect().height / (state.view.zoom || 1);
}

function elementWorldRect(el) {
  var x = el.x;
  var y = el.y;
  var w = el.w;
  var h = elementWorldHeight(el);
  return { x: x, y: y, w: w, h: h, left: x, top: y, right: x + w, bottom: y + h, width: w, height: h };
}

function computeWorldBounds() {
  var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (var i = 0; i < state.elements.length; i++) {
    var el = state.elements[i];
    if (!isExported(el) || !domById.has(el.id)) continue;
    var h = elementWorldHeight(el);
    minX = Math.min(minX, el.x);
    minY = Math.min(minY, el.y);
    maxX = Math.max(maxX, el.x + el.w);
    maxY = Math.max(maxY, el.y + h);
  }
  if (!isFinite(minX)) return { x: 0, y: 0, w: 400, h: 300 };
  var m = 60;
  return { x: minX - m, y: minY - m, w: (maxX - minX) + m * 2, h: (maxY - minY) + m * 2 };
}

function roundRectPath(ctx, x, y, w, h, r) {
  var rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

function drawExportElement(ctx, el) {
  var rec = domById.get(el.id);
  if (!rec) return;
  var zoom = state.view.zoom || 1;
  var wrapRect = rec.wrap.getBoundingClientRect();
  var wrapCs = getComputedStyle(rec.wrap);
  var x = el.x, y = el.y, w = el.w, h = wrapRect.height / zoom;
  var radius = parseFloat(wrapCs.borderTopLeftRadius) || 10;

  ctx.save();
  ctx.shadowColor = 'rgba(20, 30, 50, 0.10)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 6;
  ctx.fillStyle = wrapCs.backgroundColor || '#ffffff';
  roundRectPath(ctx, x, y, w, h, radius);
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = wrapCs.borderTopColor || '#d9dde5';
  var border = parseFloat(wrapCs.borderTopWidth) || 1;
  ctx.lineWidth = border;
  roundRectPath(ctx, x + border / 2, y + border / 2, w - border, h - border, radius);
  ctx.stroke();

  ctx.save();
  roundRectPath(ctx, x, y, w, h, radius);
  ctx.clip();
  drawExportImages(ctx, rec.body);
  drawExportRichText(ctx, rec.body);
  ctx.restore();
}

function drawExportImages(ctx, body) {
  var zoom = state.view.zoom || 1;
  var imgs = body.querySelectorAll('img');
  for (var i = 0; i < imgs.length; i++) {
    var img = imgs[i];
    if (!img.complete || !img.naturalWidth) continue;
    var r = img.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) continue;
    var wx = (r.left - state.view.x) / zoom;
    var wy = (r.top - state.view.y) / zoom;
    var ww = r.width / zoom;
    var wh = r.height / zoom;
    try { ctx.drawImage(img, wx, wy, ww, wh); } catch (e) {}
  }
}

function drawExportRichText(ctx, body) {
  var zoom = state.view.zoom || 1;
  var walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
  var node;
  while ((node = walker.nextNode())) {
    var text = node.nodeValue;
    if (!text) continue;
    var parent = node.parentElement || body;
    var cs = getComputedStyle(parent);
    var color = cs.color || '#1f2430';
    var weight = cs.fontWeight || '400';
    var fontStyle = cs.fontStyle || 'normal';
    var fontSize = parseFloat(cs.fontSize) || 16;
    if (!/^\d+$/.test(weight) && weight !== 'bold' && weight !== 'bolder' && weight !== 'lighter') weight = '400';
    if (fontStyle !== 'italic' && fontStyle !== 'oblique') fontStyle = 'normal';
    ctx.fillStyle = color;
    ctx.font = fontStyle + ' ' + weight + ' ' + fontSize + 'px ' + FONT_STACK;
    ctx.textBaseline = 'middle';

    var re = /\S+/g;
    var match;
    while ((match = re.exec(text))) {
      var start = match.index;
      var end = start + match[0].length;
      var range = document.createRange();
      range.setStart(node, start);
      range.setEnd(node, end);
      var rects = range.getClientRects();
      var rect = null;
      for (var i = 0; i < rects.length; i++) {
        if (rects[i].width > 0 || rects[i].height > 0) { rect = rects[i]; break; }
      }
      if (!rect) continue;
      var wx = (rect.left - state.view.x) / zoom;
      var wy = (rect.top + rect.height / 2 - state.view.y) / zoom;
      ctx.fillText(match[0], wx, wy);
    }
  }
}

function anchorWorldPoint(el, anchor, towardWorld) {
  var zoom = state.view.zoom || 1;
  var rects = getAnchorClientRects(el, anchor);
  if (!rects.length) return null;
  var towardScreen = {
    x: state.view.x + towardWorld.x * zoom,
    y: state.view.y + towardWorld.y * zoom
  };
  var p = closestRectPoint(rects, towardScreen);
  return {
    x: (p.x - state.view.x) / zoom,
    y: (p.y - state.view.y) / zoom
  };
}

function drawExportConnections(ctx) {
  var styles = branchStyles();
  for (var i = 0; i < state.connections.length; i++) {
    var c = state.connections[i];
    var fromEl = getElement(c.from.elementId);
    var toEl = getElement(c.to.elementId);
    if (!fromEl || !toEl || !isExported(fromEl) || !isExported(toEl)) continue;
    if (!domById.has(fromEl.id) || !domById.has(toEl.id)) continue;

    var toRect = elementWorldRect(toEl);
    var toCenter = { x: toRect.x + toRect.w / 2, y: toRect.y + toRect.h / 2 };
    var fromBroken = (c.fromStatus || c.status) === 'broken';
    var toBroken = (c.toStatus || c.status) === 'broken';
    var broken = c.status === 'broken' || fromBroken || toBroken;
    var sourcePoint = null;

    if (c.from.start != null && !fromBroken) {
      sourcePoint = anchorWorldPoint(fromEl, c.from, toCenter);
    }
    if (!sourcePoint) sourcePoint = edgePoint(elementWorldRect(fromEl), toCenter);

    var targetPoint = null;
    if (c.to.start != null && !toBroken) {
      targetPoint = anchorWorldPoint(toEl, c.to, sourcePoint);
    }
    if (!targetPoint) targetPoint = edgePoint(toRect, sourcePoint);

    var color = broken ? '#e8890c' : (styles.colors.get(toEl.id) || ROOT_COLOR);

    var dx = Math.max(40, Math.abs(targetPoint.x - sourcePoint.x) * 0.5);
    var c1x = sourcePoint.x + (targetPoint.x >= sourcePoint.x ? dx : -dx);
    var c2x = targetPoint.x + (targetPoint.x >= sourcePoint.x ? -dx : dx);

    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = broken ? 2.5 : 3.5;
    ctx.lineCap = 'round';
    if (broken) ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.moveTo(sourcePoint.x, sourcePoint.y);
    ctx.bezierCurveTo(c1x, sourcePoint.y, c2x, targetPoint.y, targetPoint.x, targetPoint.y);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = color;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(sourcePoint.x, sourcePoint.y, broken ? 4 : 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(targetPoint.x, targetPoint.y, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
}

function renderMapToCanvas(maxScale) {
  var bounds = computeWorldBounds();
  var MAX = 6000;
  var scale = Math.min(maxScale || 2, MAX / bounds.w, MAX / bounds.h);
  scale = Math.max(0.2, scale);
  var W = Math.max(1, Math.ceil(bounds.w * scale));
  var H = Math.max(1, Math.ceil(bounds.h * scale));

  var canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  var ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.setTransform(scale, 0, 0, scale, -bounds.x * scale, -bounds.y * scale);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(bounds.x, bounds.y, bounds.w, bounds.h);

  for (var i = 0; i < state.elements.length; i++) {
    if (isExported(state.elements[i])) drawExportElement(ctx, state.elements[i]);
  }
  drawExportConnections(ctx);

  return canvas;
}

function exportJSON() {
  syncAllTexts(true);
  saveNow();
  var data = JSON.stringify(state, null, 2);
  downloadBlob(new Blob([data], { type: 'application/json' }), 'mapa-mental-' + timestamp() + '.json');
  toast('JSON exportado');
}

function whenImagesReady(callback) {
  var imgs = document.querySelectorAll('.element-body img');
  var pending = [];
  for (var i = 0; i < imgs.length; i++) {
    (function (img) {
      if (img.complete) return;
      pending.push(new Promise(function (resolve) {
        img.addEventListener('load', resolve, { once: true });
        img.addEventListener('error', resolve, { once: true });
      }));
    })(imgs[i]);
  }
  if (!pending.length) { callback(); return; }
  Promise.all(pending).then(callback);
}

function exportPNG() {
  syncAllTexts(true);
  redrawConnections();
  whenImagesReady(function () {
    var canvas = renderMapToCanvas(2);
    if (!canvas) { toast('Não foi possível gerar a imagem'); return; }
    canvas.toBlob(function (blob) {
      if (!blob) { toast('Falha ao gerar PNG'); return; }
      downloadBlob(blob, 'mapa-mental-' + timestamp() + '.png');
      toast('PNG exportado');
    }, 'image/png');
  });
}

function exportPDF() {
  syncAllTexts(true);
  redrawConnections();
  whenImagesReady(function () {
    var canvas = renderMapToCanvas(2);
    if (!canvas) { toast('Não foi possível gerar o PDF'); return; }
    var dataUrl = canvas.toDataURL('image/png');

    var availW = 277;
    var availH = 190;
    var dispW = availW;
    var dispH = dispW * canvas.height / canvas.width;
    if (dispH > availH) {
      dispH = availH;
      dispW = dispH * canvas.width / canvas.height;
    }

    var win = window.open('', '_blank');
    if (!win) { toast('Permita pop-ups para exportar PDF'); return; }

    win.document.open();
    win.document.write(
      '<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8">' +
      '<title>Mapa Mental Bíblico</title><style>' +
      '@page{size:A4 landscape;margin:10mm;}' +
      'html,body{margin:0;padding:0;background:#fff;}' +
      'img{display:block;width:' + dispW.toFixed(2) + 'mm;height:' + dispH.toFixed(2) + 'mm;}' +
      '</style></head><body><img id="exportImg" alt="Mapa mental"></body></html>'
    );
    win.document.close();

    var img = win.document.getElementById('exportImg');
    img.onload = function () {
      setTimeout(function () {
        try { win.focus(); win.print(); } catch (err) {}
      }, 150);
    };
    img.src = dataUrl;
    toast('Escolha "Salvar como PDF" na janela de impressão');
  });
}

function importJSONFile(file) {
  var reader = new FileReader();
  reader.onload = function () {
    var data;
    try {
      data = JSON.parse(String(reader.result));
      if (!data || !Array.isArray(data.elements)) throw new Error('estrutura inválida');
    } catch (err) {
      toast('JSON inválido: ' + err.message);
      return;
    }
    if (!window.confirm('Substituir o mapa desta aba pelo arquivo importado?')) return;
    try {
      applyMapData(data);
      saveNow();
      toast('Mapa importado nesta aba');
    } catch (err) {
      toast('Falha ao importar: ' + err.message);
    }
  };
  reader.readAsText(file);
}

function importFromFile(file) {
  if (!file) return;
  var name = (file.name || '').toLowerCase();
  var isZip = /\.zip$/i.test(name) ||
    file.type === 'application/zip' ||
    file.type === 'application/x-zip-compressed';
  if (isZip) importZipFile(file);
  else importJSONFile(file);
}
