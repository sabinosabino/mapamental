'use strict';

function findBodyEl(node) {
  var el = node && node.nodeType === 1 ? node : (node ? node.parentElement : null);
  return el && el.closest ? el.closest('.element-body') : null;
}

function ensureFormatSelection() {
  var sel = window.getSelection();
  if (sel && sel.rangeCount) {
    var r = sel.getRangeAt(0);
    var body = findBodyEl(r.startContainer);
    if (body && body.contains(r.endContainer)) {
      formatBody = body;
      formatRange = r.cloneRange();
      return true;
    }
  }
  if (!formatBody || !formatRange) return false;
  try {
    formatBody.focus();
    sel.removeAllRanges();
    sel.addRange(formatRange);
    return true;
  } catch (e) { return false; }
}

function selectionStartElement() {
  var sel = window.getSelection();
  if (!sel || !sel.rangeCount) return null;
  var c = sel.getRangeAt(0).startContainer;
  return c.nodeType === 1 ? c : c.parentElement;
}

function styleValue(el, prop) {
  var node = el;
  while (node && node.nodeType === 1 && node !== formatBody) {
    var inline = node.style ? node.style[prop] : '';
    if (inline) return inline;
    node = node.parentElement;
  }
  if (el) {
    var cs = getComputedStyle(el);
    var cv = cs ? cs[prop] : '';
    if (cv) return cv;
  }
  if (formatBody) {
    var bs = getComputedStyle(formatBody);
    var bv = bs ? bs[prop] : '';
    if (bv) return bv;
  }
  return '';
}

function unwrapElement(el) {
  var parent = el && el.parentNode;
  if (!parent) return;
  while (el.firstChild) parent.insertBefore(el.firstChild, el);
  parent.removeChild(el);
}

function normalizeFragment(frag, prop, tagsToUnwrap) {
  var els = frag.querySelectorAll('*');
  for (var i = els.length - 1; i >= 0; i--) {
    var e = els[i];
    if (e.style) {
      if (prop === 'fontWeight') e.style.fontWeight = '';
      else if (prop === 'fontStyle') e.style.fontStyle = '';
      else if (prop === 'color') e.style.color = '';
      else if (prop === 'fontSize') e.style.fontSize = '';
    }
    if (tagsToUnwrap && tagsToUnwrap.indexOf(e.tagName) !== -1) unwrapElement(e);
  }
}

function applyFormatToSelection(prop, value, tagsToUnwrap) {
  if (!ensureFormatSelection()) return;
  var body = formatBody;
  var sel = window.getSelection();
  if (!sel || !sel.rangeCount || sel.isCollapsed) return;
  var range = sel.getRangeAt(0);
  formattingInProgress = true;
  try {
    var frag = range.extractContents();
    normalizeFragment(frag, prop, tagsToUnwrap);
    var span = document.createElement('span');
    span.style[prop] = value;
    span.appendChild(frag);
    range.insertNode(span);
    var nr = document.createRange();
    nr.selectNodeContents(span);
    sel.removeAllRanges();
    sel.addRange(nr);
  } catch (e) {
    formattingInProgress = false;
    return;
  }
  formattingInProgress = false;
  formatBody = body;
  afterFormat();
}

function toggleBold() {
  if (!ensureFormatSelection()) return;
  var weight = styleValue(selectionStartElement(), 'fontWeight');
  var bold = weight === 'bold' || parseInt(weight, 10) >= 600;
  applyFormatToSelection('fontWeight', bold ? '400' : '700', ['B', 'STRONG']);
}

function toggleItalic() {
  if (!ensureFormatSelection()) return;
  var italic = styleValue(selectionStartElement(), 'fontStyle') === 'italic';
  applyFormatToSelection('fontStyle', italic ? 'normal' : 'italic', ['I', 'EM']);
}

function applyTextColor(color) {
  applyFormatToSelection('color', color, ['FONT']);
}

function fontStep(delta) {
  if (!ensureFormatSelection()) return;
  var base = parseFloat(styleValue(selectionStartElement(), 'fontSize'));
  if (!isFinite(base) || base <= 0) base = 16;
  var size = clamp(base + delta, 8, 96);
  applyFormatToSelection('fontSize', size + 'px', ['FONT']);
}

function clearFormatting() {
  if (!ensureFormatSelection()) return;
  var body = formatBody;
  var sel = window.getSelection();
  if (!sel || !sel.rangeCount || sel.isCollapsed) return;
  var range = sel.getRangeAt(0);
  var text = range.toString();
  var bodyCs = getComputedStyle(body);
  formattingInProgress = true;
  try {
    range.extractContents();
    var neutral = document.createElement('span');
    neutral.style.fontWeight = '400';
    neutral.style.fontStyle = 'normal';
    neutral.style.color = bodyCs.color || '#1f2430';
    neutral.style.fontSize = (parseFloat(bodyCs.fontSize) || 16) + 'px';
    var node = document.createTextNode(text);
    neutral.appendChild(node);
    range.insertNode(neutral);
    var nr = document.createRange();
    nr.selectNodeContents(node);
    sel.removeAllRanges();
    sel.addRange(nr);
  } catch (e) {
    formattingInProgress = false;
    return;
  }
  formattingInProgress = false;
  formatBody = body;
  afterFormat();
}

function refreshFormatRange() {
  var sel = window.getSelection();
  if (!sel || !sel.rangeCount) return;
  var r = sel.getRangeAt(0);
  if (formatBody && formatBody.contains(r.startContainer) && formatBody.contains(r.endContainer)) {
    formatRange = r.cloneRange();
  }
}

function afterFormat() {
  var rec = formatBody ? domById.get(formatBody.dataset.id) : null;
  if (rec) syncTextNow(rec);
  refreshFormatRange();
  setTimeout(tryShowBranchButton, 0);
}

function positionFormatBar(firstRect, lastRect) {
  var vw = window.innerWidth;
  var fw = formatBar.offsetWidth || 280;
  var fh = formatBar.offsetHeight || 38;
  var left = clamp(firstRect.left + firstRect.width / 2, fw / 2 + 12, vw - fw / 2 - 12);
  var top = firstRect.top - fh - 10;
  if (top < 58) top = lastRect.bottom + 48;
  formatBar.style.left = left + 'px';
  formatBar.style.top = top + 'px';
}

function hideBranchButton() {
  branchBtn.hidden = true;
  pendingAnchor = null;
  formatBar.hidden = true;
  formatBody = null;
  formatRange = null;
}

function positionBranchButton(rect) {
  var vw = window.innerWidth;
  var vh = window.innerHeight;
  var x = rect.left + rect.width / 2;
  var y = rect.bottom + 8;
  if (y > vh - 50) y = rect.top - 42;
  branchBtn.style.left = clamp(x, 95, vw - 95) + 'px';
  branchBtn.style.top = clamp(y, 56, vh - 40) + 'px';
}

function tryShowBranchButton() {
  if (suppressSelectionUI || presentation) return;
  var sel = window.getSelection();
  if (!sel || sel.rangeCount === 0 || sel.isCollapsed) { hideBranchButton(); return; }
  var range = sel.getRangeAt(0);
  var container = range.commonAncestorContainer;
  var elNode = container.nodeType === 1 ? container : container.parentElement;
  var body = elNode && elNode.closest ? elNode.closest('.element-body') : null;
  if (!body) { hideBranchButton(); return; }
  if (!body.contains(range.startContainer) || !body.contains(range.endContainer)) {
    hideBranchButton();
    return;
  }
  var el = getElement(body.dataset.id);
  if (!el) { hideBranchButton(); return; }

  var start = pointToOffset(body, range.startContainer, range.startOffset);
  var end = pointToOffset(body, range.endContainer, range.endOffset);
  if (start == null || end == null || end <= start) { hideBranchButton(); return; }

  var text = body.textContent.slice(start, end);
  if (!text.trim()) { hideBranchButton(); return; }

  var rects = range.getClientRects();
  var usable = [];
  for (var i = 0; i < rects.length; i++) {
    if (rects[i].width > 0 || rects[i].height > 0) usable.push(rects[i]);
  }
  if (!usable.length) { hideBranchButton(); return; }

  pendingAnchor = { elementId: el.id, start: start, end: end, text: text };
  formatBody = body;
  formatRange = range.cloneRange();
  formatBar.hidden = false;
  positionBranchButton(usable[usable.length - 1]);
  positionFormatBar(usable[0], usable[usable.length - 1]);
  branchBtn.hidden = false;
}
