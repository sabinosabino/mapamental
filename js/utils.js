'use strict';

function uid(prefix) {
  return prefix + '_' + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3);
}

function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

function getElement(id) {
  for (var i = 0; i < state.elements.length; i++) {
    if (state.elements[i].id === id) return state.elements[i];
  }
  return null;
}

function truncate(s, n) {
  s = String(s == null ? '' : s);
  return s.length > n ? s.slice(0, n - 1) + '…' : s;
}

function sanitizeHtml(html) {
  var tpl = document.createElement('template');
  tpl.innerHTML = String(html == null ? '' : html);
  var walker = document.createTreeWalker(tpl.content, NodeFilter.SHOW_ELEMENT);
  var bad = [];
  var n;
  while ((n = walker.nextNode())) {
    var tag = n.tagName;
    if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'IFRAME' ||
        tag === 'OBJECT' || tag === 'EMBED' || tag === 'LINK' || tag === 'META') {
      bad.push(n);
      continue;
    }
    var attrs = Array.prototype.slice.call(n.attributes);
    for (var i = 0; i < attrs.length; i++) {
      var name = attrs[i].name.toLowerCase();
      var val = attrs[i].value || '';
      if (name.indexOf('on') === 0) n.removeAttribute(attrs[i].name);
      else if ((name === 'href' || name === 'src') && /^\s*javascript:/i.test(val)) {
        n.removeAttribute(attrs[i].name);
      }
    }
  }
  for (var j = 0; j < bad.length; j++) {
    if (bad[j].parentNode) bad[j].parentNode.removeChild(bad[j]);
  }
  return tpl.innerHTML;
}

function toast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toastEl._t);
  toastEl._t = setTimeout(function () { toastEl.classList.remove('show'); }, 2600);
}

function timestamp() {
  return new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
}

function downloadBlob(blob, filename) {
  var url = URL.createObjectURL(blob);
  var a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
}
