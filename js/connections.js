'use strict';

function edgePoint(rect, toward) {
  var cx = rect.left + rect.width / 2;
  var cy = rect.top + rect.height / 2;
  var dx = toward.x - cx;
  var dy = toward.y - cy;
  if (Math.abs(dx) >= Math.abs(dy)) {
    return { x: dx >= 0 ? rect.right : rect.left, y: cy };
  }
  return { x: cx, y: dy >= 0 ? rect.bottom : rect.top };
}

function closestRectPoint(rects, toward) {
  var best = rects[0];
  var bestD = Infinity;
  for (var i = 0; i < rects.length; i++) {
    var r = rects[i];
    var cx = r.left + r.width / 2;
    var cy = r.top + r.height / 2;
    var d = (cx - toward.x) * (cx - toward.x) + (cy - toward.y) * (cy - toward.y);
    if (d < bestD) { bestD = d; best = r; }
  }
  return edgePoint(best, toward);
}

function curvePath(a, b) {
  var dx = Math.max(40, Math.abs(b.x - a.x) * 0.5);
  var c1x = a.x + (b.x >= a.x ? dx : -dx);
  var c2x = b.x + (b.x >= a.x ? -dx : dx);
  return 'M ' + a.x + ',' + a.y + ' C ' + c1x + ',' + a.y + ' ' + c2x + ',' + b.y + ' ' + b.x + ',' + b.y;
}

function svgCircle(x, y, r, color) {
  var c = document.createElementNS(NS, 'circle');
  c.setAttribute('cx', x);
  c.setAttribute('cy', y);
  c.setAttribute('r', r);
  c.setAttribute('fill', color);
  c.setAttribute('stroke', '#ffffff');
  c.setAttribute('stroke-width', '1.5');
  return c;
}

function redrawConnections() {
  overlay.setAttribute('width', String(window.innerWidth));
  overlay.setAttribute('height', String(window.innerHeight));
  connLayer.textContent = '';
  var selectedShown = false;
  var styles = branchStyles();

  if (linesHidden) {
    selectedConnectionId = null;
    connDeleteBtn.hidden = true;
    return;
  }

  for (var i = 0; i < state.connections.length; i++) {
    var c = state.connections[i];
    var fromEl = getElement(c.from.elementId);
    var toEl = getElement(c.to.elementId);
    if (!fromEl || !toEl || !isShown(fromEl) || !isShown(toEl)) continue;
    var toRec = domById.get(toEl.id);
    if (!toRec) continue;

    var toRect = toRec.wrap.getBoundingClientRect();
    if (toRect.width === 0 && toRect.height === 0) continue;
    var toCenter = { x: toRect.left + toRect.width / 2, y: toRect.top + toRect.height / 2 };

    var fromBroken = (c.fromStatus || c.status) === 'broken';
    var toBroken = (c.toStatus || c.status) === 'broken';
    var broken = c.status === 'broken' || fromBroken || toBroken;

    var sourcePoint = null;
    if (c.from.start != null && !fromBroken) {
      var rects = getAnchorClientRects(fromEl, c.from);
      if (rects.length) sourcePoint = closestRectPoint(rects, toCenter);
    }
    if (!sourcePoint) {
      var fromRec = domById.get(fromEl.id);
      if (!fromRec) continue;
      var fromRect = fromRec.wrap.getBoundingClientRect();
      sourcePoint = edgePoint(fromRect, toCenter);
    }

    var targetPoint = null;
    if (c.to.start != null && !toBroken) {
      var toRects = getAnchorClientRects(toEl, c.to);
      if (toRects.length) targetPoint = closestRectPoint(toRects, sourcePoint);
    }
    if (!targetPoint) targetPoint = edgePoint(toRect, sourcePoint);

    var faded = !presentation && (fromEl.hidden || toEl.hidden);
    var color = broken ? '#e8890c' : (styles.colors.get(toEl.id) || ROOT_COLOR);
    var d = curvePath(sourcePoint, targetPoint);

    if (selectedConnectionId === c.id) {
      selectedShown = true;
      var halo = document.createElementNS(NS, 'path');
      halo.setAttribute('d', d);
      halo.setAttribute('fill', 'none');
      halo.setAttribute('stroke', 'rgba(59, 108, 240, 0.28)');
      halo.setAttribute('stroke-width', '9');
      halo.setAttribute('stroke-linecap', 'round');
      connLayer.appendChild(halo);

      connDeleteBtn.style.left = ((sourcePoint.x + targetPoint.x) / 2) + 'px';
      connDeleteBtn.style.top = ((sourcePoint.y + targetPoint.y) / 2) + 'px';
      connDeleteBtn.hidden = false;
    }

    var hit = document.createElementNS(NS, 'path');
    hit.setAttribute('d', d);
    hit.setAttribute('fill', 'none');
    hit.setAttribute('stroke', 'transparent');
    hit.setAttribute('stroke-width', '14');
    hit.setAttribute('stroke-linecap', 'round');
    hit.setAttribute('data-conn-id', c.id);
    hit.style.pointerEvents = 'stroke';
    hit.style.cursor = 'pointer';
    connLayer.appendChild(hit);

    var path = document.createElementNS(NS, 'path');
    path.setAttribute('d', d);
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', color);
    path.setAttribute('stroke-width', broken ? '2.5' : '3.5');
    path.setAttribute('stroke-linecap', 'round');
    path.setAttribute('data-visible-conn-id', c.id);
    if (faded) path.setAttribute('opacity', '0.3');
    if (broken) path.setAttribute('stroke-dasharray', '6 5');
    connLayer.appendChild(path);
    connLayer.appendChild(svgCircle(sourcePoint.x, sourcePoint.y, broken ? 4 : 4.5, color));
    connLayer.appendChild(svgCircle(targetPoint.x, targetPoint.y, 2.5, color));
  }

  if (!selectedShown) connDeleteBtn.hidden = true;
}

function refreshConnList() {
  applyAllVisibility();
  connList.textContent = '';
  if (!state.connections.length) {
    var empty = document.createElement('li');
    empty.className = 'empty';
    empty.textContent = 'Nenhuma ainda';
    connList.appendChild(empty);
    return;
  }
  for (var i = 0; i < state.connections.length; i++) {
    var c = state.connections[i];
    var fromEl = getElement(c.from.elementId);
    var toEl = getElement(c.to.elementId);
    var status = c.status || 'ok';
    var li = document.createElement('li');
    li.className = 'conn-item';

    var label = document.createElement('span');
    label.className = 'label';
    var fromLabel = c.from.start != null && c.from.text ? '"' + truncate(c.from.text, 22) + '"' : (fromEl ? truncate(fromEl.text || 'caixa', 18) : 'caixa');
    var toLabel = c.to.start != null && c.to.text ? '"' + truncate(c.to.text, 22) + '"' : (toEl ? truncate(toEl.text || (toEl.type === 'note' ? 'nota' : 'texto'), 18) : '?');
    label.textContent = fromLabel + ' → ' + toLabel;

    var badge = document.createElement('span');
    badge.className = 'badge ' + status;
    badge.textContent = status === 'broken' ? 'revisar' : (status === 'shifted' ? 'ajustado' : 'ok');

    var del = document.createElement('button');
    del.type = 'button';
    del.textContent = '✕';
    del.title = 'Remover conexão';
    del.addEventListener('click', (function (id) {
      return function () { removeConnection(id); };
    })(c.id));

    li.appendChild(label);
    li.appendChild(badge);
    li.appendChild(del);
    connList.appendChild(li);
  }
}

function removeConnection(id) {
  checkpointHistory();
  state.connections = state.connections.filter(function (c) { return c.id !== id; });
  if (selectedConnectionId === id) {
    selectedConnectionId = null;
    connDeleteBtn.hidden = true;
  }
  scheduleSave();
  redrawConnections();
  refreshConnList();
}

function selectConnection(id) {
  if (!getConnection(id)) return;
  selectedConnectionId = id;
  isEditingText = false;
  var active = document.activeElement;
  if (active && active.isContentEditable) active.blur();
  clearElementSelection();
  hideBranchButton();
  closeColorPicker();
  window.getSelection().removeAllRanges();
  redrawConnections();
}

function clearConnectionSelection() {
  if (!selectedConnectionId) return;
  selectedConnectionId = null;
  connDeleteBtn.hidden = true;
  redrawConnections();
}

function getConnection(id) {
  for (var i = 0; i < state.connections.length; i++) {
    if (state.connections[i].id === id) return state.connections[i];
  }
  return null;
}

function sourceScreenPoint(source, toward) {
  var el = getElement(source.elementId);
  if (!el) return { x: toward.x, y: toward.y };
  if (source.start != null) {
    var rects = getAnchorClientRects(el, source);
    if (rects.length) return closestRectPoint(rects, toward);
  }
  var rec = domById.get(el.id);
  if (!rec) return { x: toward.x, y: toward.y };
  return edgePoint(rec.wrap.getBoundingClientRect(), toward);
}

function elementAtPoint(clientX, clientY) {
  if (!document.elementsFromPoint) return null;
  var list = document.elementsFromPoint(clientX, clientY);
  for (var i = 0; i < list.length; i++) {
    var el = list[i];
    if (el && el.classList && el.classList.contains('element')) return el;
  }
  return null;
}

function startConnection(source) {
  var el = getElement(source.elementId);
  if (!el) return;
  closeDict();
  cancelPlacement();
  hideBranchButton();
  closeColorPicker();
  clearElementSelection();
  clearConnectionSelection();

  connectingSource = source;
  connectHoverId = null;
  var srcRec = domById.get(el.id);
  if (srcRec) srcRec.wrap.classList.add('connect-source');

  connectPreview.setAttribute('width', String(window.innerWidth));
  connectPreview.setAttribute('height', String(window.innerHeight));
  connectPreviewPath.setAttribute('d', '');
  connectPreview.hidden = false;
  placementLayer.hidden = false;
  placementHint.textContent = 'Clique sobre uma palavra ou card de destino · Esc para cancelar';
  placementHint.hidden = false;

  var r = srcRec ? srcRec.wrap.getBoundingClientRect() : { right: 200, top: 120 };
  updateConnectPreview(r.right + 40, r.top + 20);
}

function updateConnectPreview(clientX, clientY) {
  if (!connectingSource) return;
  connectCursor.x = clientX;
  connectCursor.y = clientY;

  var target = elementAtPoint(clientX, clientY);
  var targetId = target ? target.dataset.id : null;
  if (connectHoverId && connectHoverId !== targetId) {
    var prev = domById.get(connectHoverId);
    if (prev) prev.wrap.classList.remove('connect-target');
    connectHoverId = null;
  }
  if (target && targetId !== connectingSource.elementId) {
    target.classList.add('connect-target');
    connectHoverId = targetId;
  }

  var sp = sourceScreenPoint(connectingSource, { x: clientX, y: clientY });
  connectPreviewPath.setAttribute('d', curvePath(sp, { x: clientX, y: clientY }));
}

function sameEndpoint(a, b) {
  if (!a || !b) return false;
  if (a.elementId !== b.elementId) return false;
  if (a.start == null && b.start == null) return true;
  return a.start === b.start && a.end === b.end;
}

function endConnection() {
  if (connectingSource) {
    var srcRec = domById.get(connectingSource.elementId);
    if (srcRec) srcRec.wrap.classList.remove('connect-source');
  }
  if (connectHoverId) {
    var prev = domById.get(connectHoverId);
    if (prev) prev.wrap.classList.remove('connect-target');
  }
  connectingSource = null;
  connectHoverId = null;
  connectPreview.hidden = true;
  connectPreviewPath.setAttribute('d', '');
  placementLayer.hidden = true;
  placementHint.hidden = true;
}

function finishConnection(clientX, clientY) {
  var source = connectingSource;
  if (!source) return;

  placementLayer.hidden = true;
  connectPreview.hidden = true;

  var targetEl = elementAtPoint(clientX, clientY);
  var target = null;
  if (targetEl) {
    var targetId = targetEl.dataset.id;
    var body = targetEl.querySelector('.element-body');
    if (body) {
      var br = body.getBoundingClientRect();
      if (clientX >= br.left && clientX <= br.right && clientY >= br.top && clientY <= br.bottom) {
        target = wordAnchorAtPoint(body, clientX, clientY);
      }
    }
    if (!target) target = { elementId: targetId };
  }

  if (!target) {
    placementLayer.hidden = false;
    connectPreview.hidden = false;
    toast('Clique sobre um card de destino');
    return;
  }

  var from = source.start != null
    ? { elementId: source.elementId, start: source.start, end: source.end, text: source.text }
    : { elementId: source.elementId };
  var to = target.start != null
    ? { elementId: target.elementId, start: target.start, end: target.end, text: target.text }
    : { elementId: target.elementId };

  if (from.elementId === to.elementId && from.start == null && to.start == null) {
    placementLayer.hidden = false;
    connectPreview.hidden = false;
    toast('Escolha outro card para conectar');
    return;
  }

  var duplicate = false;
  for (var i = 0; i < state.connections.length; i++) {
    var c = state.connections[i];
    if ((sameEndpoint(c.from, from) && sameEndpoint(c.to, to)) ||
        (sameEndpoint(c.from, to) && sameEndpoint(c.to, from))) {
      duplicate = true;
      break;
    }
  }
  if (duplicate) {
    endConnection();
    toast('Essa conexão já existe');
    return;
  }

  openBranch(from.elementId);
  state.connections.push({
    id: uid('c'),
    from: from,
    to: to,
    status: 'ok',
    fromStatus: 'ok',
    toStatus: 'ok'
  });
  endConnection();
  if (from.start != null) applyReferenceStyle(from.elementId, from);
  if (to.start != null) applyReferenceStyle(to.elementId, to);
  scheduleSave();
  redrawConnections();
  refreshConnList();
  toast(to.start != null ? 'Conexão criada até "' + to.text + '"' : 'Conexão criada');
}
