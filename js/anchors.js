'use strict';

function countText(node) {
  if (node.nodeType === Node.TEXT_NODE) return node.nodeValue.length;
  var walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
  var total = 0;
  var n;
  while ((n = walker.nextNode())) total += n.nodeValue.length;
  return total;
}

function pointToOffset(root, node, offset) {
  if (!node || (node !== root && !root.contains(node))) return null;
  var r = document.createRange();
  r.selectNodeContents(root);
  try { r.setEnd(node, offset); } catch (err) { return null; }
  return countText(r.cloneContents());
}

function createRangeFromOffsets(root, start, end) {
  var nodes = [];
  var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  var n;
  while ((n = walker.nextNode())) {
    if (n.nodeValue.length > 0) nodes.push(n);
  }
  var total = 0;
  for (var i = 0; i < nodes.length; i++) total += nodes[i].nodeValue.length;
  if (start < 0 || end < 0 || start > end || end > total) return null;

  var acc = 0;
  var startNode = null, sOff = 0, endNode = null, eOff = 0;
  for (var j = 0; j < nodes.length; j++) {
    var len = nodes[j].nodeValue.length;
    if (startNode === null && start < acc + len) { startNode = nodes[j]; sOff = start - acc; }
    if (endNode === null && end <= acc + len) { endNode = nodes[j]; eOff = end - acc; }
    acc += len;
  }
  if (startNode === null && nodes.length && start === total) {
    var lastNode = nodes[nodes.length - 1];
    startNode = lastNode;
    sOff = lastNode.nodeValue.length;
  }
  if (!startNode || !endNode) return null;

  var r = document.createRange();
  try {
    r.setStart(startNode, sOff);
    r.setEnd(endNode, eOff);
  } catch (err) { return null; }
  return r;
}

function getAnchorClientRects(el, anchor) {
  var rec = domById.get(el.id);
  if (!rec) return [];
  if (isCollapsed(el)) return [];
  var range = createRangeFromOffsets(rec.body, anchor.start, anchor.end);
  if (!range) return [];
  var rects = range.getClientRects();
  var out = [];
  for (var i = 0; i < rects.length; i++) {
    if (rects[i].width > 0 || rects[i].height > 0) out.push(rects[i]);
  }
  return out;
}

function validateAnchor(el, anchor) {
  var text = el.text || '';
  if (anchor.start < 0 || anchor.end > text.length || anchor.start >= anchor.end) return 'broken';
  if (text.slice(anchor.start, anchor.end) === anchor.text) return 'ok';
  var occurrences = [];
  if (anchor.text && anchor.text.length) {
    var idx = text.indexOf(anchor.text);
    while (idx !== -1) {
      occurrences.push(idx);
      idx = text.indexOf(anchor.text, idx + anchor.text.length);
    }
  }
  if (occurrences.length === 1) {
    anchor.start = occurrences[0];
    anchor.end = occurrences[0] + anchor.text.length;
    return 'shifted';
  }
  return 'broken';
}

function validateConnection(c) {
  var fromStatus = 'ok';
  var toStatus = 'ok';

  if (c.from && c.from.start != null) {
    var fromEl = getElement(c.from.elementId);
    fromStatus = fromEl ? validateAnchor(fromEl, c.from) : 'broken';
  }
  if (c.to && c.to.start != null) {
    var toEl = getElement(c.to.elementId);
    toStatus = toEl ? validateAnchor(toEl, c.to) : 'broken';
  }

  c.fromStatus = fromStatus;
  c.toStatus = toStatus;
  if (fromStatus === 'broken' || toStatus === 'broken') c.status = 'broken';
  else if (fromStatus === 'shifted' || toStatus === 'shifted') c.status = 'shifted';
  else c.status = 'ok';
}

function validateElementAnchors(elementId) {
  for (var i = 0; i < state.connections.length; i++) {
    var c = state.connections[i];
    var involved = (c.from && c.from.elementId === elementId) || (c.to && c.to.elementId === elementId);
    if (involved) validateConnection(c);
  }
}

function wordAnchorFromSelectionInBody(body, elementId) {
  var sel = window.getSelection();
  if (!sel || !sel.rangeCount || sel.isCollapsed) return null;
  var range = sel.getRangeAt(0);
  if (!body.contains(range.startContainer) || !body.contains(range.endContainer)) return null;
  var start = pointToOffset(body, range.startContainer, range.startOffset);
  var end = pointToOffset(body, range.endContainer, range.endOffset);
  if (start == null || end == null || end <= start) return null;
  var text = body.textContent.slice(start, end);
  if (!text.trim()) return null;
  return { elementId: elementId, start: start, end: end, text: text };
}

function nodeInRefMark(node, body) {
  var el = node && node.nodeType === 1 ? node : (node ? node.parentElement : null);
  while (el && el !== body) {
    if (el.getAttribute && el.getAttribute('data-ref-mark') === '1') return true;
    el = el.parentElement;
  }
  return false;
}

function ensureReferenceStyle(rec, anchor) {
  if (!rec || !anchor || anchor.start == null) return false;
  var range = createRangeFromOffsets(rec.body, anchor.start, anchor.end);
  if (!range) return false;
  if (nodeInRefMark(range.startContainer, rec.body) && nodeInRefMark(range.endContainer, rec.body)) return false;

  var frag;
  try { frag = range.extractContents(); } catch (e) { return false; }

  var els = frag.querySelectorAll('*');
  for (var i = els.length - 1; i >= 0; i--) {
    var e = els[i];
    if (e.style) {
      e.style.fontWeight = '';
      e.style.color = '';
      e.style.fontSize = '';
    }
    if (e.tagName === 'B' || e.tagName === 'STRONG' || e.tagName === 'FONT') unwrapElement(e);
  }

  var span = document.createElement('span');
  span.setAttribute('data-ref-mark', '1');
  span.style.fontWeight = '700';
  span.style.color = REF_COLOR;
  span.style.fontSize = REF_SIZE;
  span.appendChild(frag);
  try { range.insertNode(span); } catch (e) { return false; }

  rec.el.text = rec.body.textContent;
  rec.el.html = rec.body.innerHTML;
  return true;
}

function applyReferenceStyle(elementId, anchor) {
  var rec = domById.get(elementId);
  if (!rec) return;
  if (ensureReferenceStyle(rec, anchor)) syncTextNow(rec);
}

function wordAnchorAtPoint(body, clientX, clientY) {
  var range = null;
  if (document.caretRangeFromPoint) {
    range = document.caretRangeFromPoint(clientX, clientY);
  } else if (document.caretPositionFromPoint) {
    var pos = document.caretPositionFromPoint(clientX, clientY);
    if (pos && pos.offsetNode) {
      range = document.createRange();
      try {
        range.setStart(pos.offsetNode, pos.offset);
        range.collapse(true);
      } catch (e) { range = null; }
    }
  }
  if (!range) return null;

  var node = range.startContainer;
  var offset = range.startOffset;
  if (!node || node.nodeType !== 3 || !body.contains(node)) return null;

  var text = node.nodeValue || '';
  if (offset > text.length) offset = text.length;

  function isWordChar(ch) { return /[A-Za-z0-9À-ÖØ-öø-ÿ_]/.test(ch); }

  var start = offset;
  var end = offset;
  if (start > 0 && isWordChar(text.charAt(start - 1))) {
    while (start > 0 && isWordChar(text.charAt(start - 1))) start--;
  } else if (end < text.length && isWordChar(text.charAt(end))) {
    while (end < text.length && isWordChar(text.charAt(end))) end++;
  } else {
    return null;
  }
  while (end < text.length && isWordChar(text.charAt(end))) end++;
  if (start >= end) return null;

  var globalStart = pointToOffset(body, node, start);
  var globalEnd = pointToOffset(body, node, end);
  if (globalStart == null || globalEnd == null || globalEnd <= globalStart) return null;

  return {
    elementId: body.dataset.id,
    start: globalStart,
    end: globalEnd,
    text: body.textContent.slice(globalStart, globalEnd)
  };
}
