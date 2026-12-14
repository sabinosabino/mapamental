'use strict';

function normalizeDictWord(s) {
  var m = String(s == null ? '' : s).match(/[A-Za-z0-9À-ÖØ-öø-ÿ][A-Za-z0-9À-ÖØ-öø-ÿ'-]*/);
  return m ? m[0] : '';
}

function cleanDictText(s) {
  return String(s == null ? '' : s)
    .replace(/\r/g, '')
    .split('\n')
    .map(function (l) { return l.replace(/\s+/g, ' ').trim(); })
    .filter(function (l) { return l.length > 0; })
    .join('\n');
}

function parseDictionary(data) {
  var out = { word: '', senses: [] };
  if (!Array.isArray(data)) return out;
  for (var i = 0; i < data.length; i++) {
    var xml = data[i] && data[i].xml;
    if (!xml) continue;
    var doc;
    try { doc = new DOMParser().parseFromString(xml, 'application/xml'); }
    catch (e) { continue; }
    if (doc.getElementsByTagName('parsererror').length) continue;

    var orth = doc.getElementsByTagName('orth')[0];
    if (orth && !out.word) out.word = cleanDictText(orth.textContent).replace(/\n/g, ' ');

    var senseEls = doc.getElementsByTagName('sense');
    for (var j = 0; j < senseEls.length; j++) {
      var se = senseEls[j];
      var defEl = se.getElementsByTagName('def')[0];
      var defText = defEl ? cleanDictText(defEl.textContent) : '';
      if (!defText) continue;
      var gramEl = se.getElementsByTagName('gramGrp')[0];
      var gram = gramEl ? cleanDictText(gramEl.textContent).replace(/\n/g, ' ') : '';
      var usgEl = se.getElementsByTagName('usg')[0];
      var usg = usgEl ? cleanDictText(usgEl.textContent).replace(/\n/g, ' ') : '';
      out.senses.push({ gram: gram, usg: usg, def: defText });
    }
  }
  return out;
}

var GRAM_NAMES = {
  'm.': 'substantivo masculino', 'f.': 'substantivo feminino', 'adj.': 'adjetivo', 'adv.': 'advérbio',
  'v. t.': 'verbo transitivo', 'v. i.': 'verbo intransitivo', 'v. p.': 'verbo pronominal',
  'pron.': 'pronome', 'prep.': 'preposição', 'conj.': 'conjunção', 'interj.': 'interjeição'
};

function dictPart(parent, tag, text, style) {
  var node = document.createElement(tag);
  if (style) node.setAttribute('style', style);
  node.textContent = text;
  parent.appendChild(node);
  return node;
}

// O dicionario marca italico como _assim_.
function appendMarkedText(parent, text) {
  text.split(/_([^_]+)_/).forEach(function (piece, i) {
    if (!piece) return;
    if (i % 2) dictPart(parent, 'i', piece);
    else parent.appendChild(document.createTextNode(piece));
  });
}

// Mesmo formato na previa e no card. As quebras sao "\n" no texto, como as digitadas.
function buildDictEntry(title, senses) {
  var entry = document.createElement('span');
  entry.className = 'dict-entry';
  entry.setAttribute('style', 'display:block;text-align:left;font-weight:400;font-size:15px');
  function add(text) { entry.appendChild(document.createTextNode(text)); }
  dictPart(entry, 'b', title, 'font-size:18px');

  var total = senses.reduce(function (n, s) { return n + s.def.split('\n').length; }, 0);
  var number = 0;
  senses.forEach(function (sense) {
    var label = [GRAM_NAMES[sense.gram] || sense.gram, sense.usg === 'Fig.' ? 'sentido figurado' : sense.usg]
      .filter(Boolean).join(' · ');
    add('\n');
    if (label) {
      add('\n');
      dictPart(entry, 'i', label, 'color:#737a90');
    }
    sense.def.split('\n').forEach(function (line) {
      number++;
      add('\n');
      if (total > 1) dictPart(entry, 'b', number + '. ');
      appendMarkedText(entry, line);
    });
  });
  return entry;
}

function positionDictPopover(anchorEl) {
  var r = anchorEl && anchorEl.getBoundingClientRect
    ? anchorEl.getBoundingClientRect()
    : { left: 20, top: 80, bottom: 110 };
  var pw = dictPopover.offsetWidth || 340;
  var ph = dictPopover.offsetHeight || 260;
  var x = Math.min(r.left, window.innerWidth - pw - 10);
  var y = r.bottom + 8;
  if (y + ph > window.innerHeight - 10) y = Math.max(10, r.top - ph - 8);
  dictPopover.style.left = Math.max(10, x) + 'px';
  dictPopover.style.top = Math.max(10, y) + 'px';
}

function openDict(elementId, anchorEl, anchor) {
  var el = getElement(elementId);
  if (!el) return;
  if (dictTargetId === elementId && !dictPopover.hidden && !anchor) {
    closeDict();
    return;
  }
  hideBranchButton();
  closeColorPicker();
  endConnection();
  cancelPlacement();

  dictTargetId = elementId;
  dictAnchor = anchor || null;
  dictAnchorEl = anchorEl || null;
  dictResultText = '';
  dictInput.value = anchor && anchor.text ? normalizeDictWord(anchor.text).toLocaleLowerCase('pt-BR') : '';
  dictStatus.textContent = '';
  dictResults.textContent = '';
  dictAddBtn.disabled = true;
  dictNewNoteBtn.disabled = true;
  dictPopover.hidden = false;
  positionDictPopover(dictAnchorEl);
  dictInput.focus();
  if (dictInput.value) searchDict();
}

function closeDict() {
  if (dictController) {
    try { dictController.abort(); } catch (e) {}
    dictController = null;
  }
  dictRequestId++;
  dictPopover.hidden = true;
  dictTargetId = null;
  dictAnchor = null;
  dictAnchorEl = null;
  dictResultText = '';
}

function searchDict() {
  var word = normalizeDictWord(dictInput.value).toLocaleLowerCase('pt-BR');
  if (!word) {
    dictStatus.textContent = 'Digite uma palavra.';
    return;
  }
  dictInput.value = word;
  var reqId = ++dictRequestId;
  dictStatus.textContent = 'Buscando…';
  dictResults.textContent = '';
  dictResultText = '';
  dictAddBtn.disabled = true;
  dictNewNoteBtn.disabled = true;

  if (dictController) {
    try { dictController.abort(); } catch (e) {}
  }
  dictController = window.AbortController ? new AbortController() : null;
  var timer = setTimeout(function () {
    if (dictController) {
      try { dictController.abort(); } catch (e) {}
    }
  }, 15000);

  var opts = dictController ? { signal: dictController.signal } : {};
  fetch('https://api.dicionario-aberto.net/word/' + encodeURIComponent(word), opts)
    .then(function (res) {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.json();
    })
    .then(function (data) {
      if (reqId !== dictRequestId) return;
      clearTimeout(timer);
      handleDictData(word, data);
    })
    .catch(function (err) {
      if (reqId !== dictRequestId) return;
      clearTimeout(timer);
      dictStatus.textContent = err && err.name === 'AbortError'
        ? 'A busca demorou demais. Tente novamente.'
        : 'Não foi possível buscar agora. Verifique a conexão.';
    });
}

function handleDictData(word, data) {
  var parsed = parseDictionary(data);
  if (!parsed.senses.length) {
    dictStatus.textContent = 'Nenhum significado encontrado para "' + word + '".';
    return;
  }
  var title = parsed.word || word;
  dictStatus.textContent = '';
  dictResults.textContent = '';

  var entry = buildDictEntry(title, parsed.senses);
  dictResults.appendChild(entry);
  dictResultText = entry.textContent;
  dictResultHtml = entry.outerHTML;

  dictAddBtn.disabled = false;
  dictNewNoteBtn.disabled = false;
  positionDictPopover(dictAnchorEl);
}

function appendDictToCard() {
  if (!dictResultText || !dictTargetId) return;
  var rec = domById.get(dictTargetId);
  if (!rec) { closeDict(); return; }
  var body = rec.body;
  var prefix = body.textContent && body.textContent.length ? '\n\n' : '';
  if (prefix) body.appendChild(document.createTextNode(prefix));
  body.insertAdjacentHTML('beforeend', sanitizeHtml(dictResultHtml));
  syncTextNow(rec);
  closeDict();
  toast('Significado adicionado ao card');
}

function dictNewNote() {
  if (!dictResultText || !dictTargetId) return;
  var source = dictAnchor
    ? { elementId: dictAnchor.elementId, start: dictAnchor.start, end: dictAnchor.end, text: dictAnchor.text }
    : { elementId: dictTargetId };
  var content = { text: dictResultText, html: dictResultHtml };
  closeDict();
  startPlacement(source, content);
}
