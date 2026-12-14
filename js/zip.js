'use strict';

var CRC32_TABLE = (function () {
  var table = new Uint32Array(256);
  for (var n = 0; n < 256; n++) {
    var c = n;
    for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes) {
  var c = 0xFFFFFFFF;
  for (var i = 0; i < bytes.length; i++) {
    c = CRC32_TABLE[(c ^ bytes[i]) & 255] ^ (c >>> 8);
  }
  return (c ^ 0xFFFFFFFF) >>> 0;
}

function utf8Bytes(str) {
  str = String(str == null ? '' : str);
  var out = [];
  for (var i = 0; i < str.length; i++) {
    var c = str.charCodeAt(i);
    if (c >= 0xD800 && c <= 0xDBFF && i + 1 < str.length) {
      var c2 = str.charCodeAt(i + 1);
      if (c2 >= 0xDC00 && c2 <= 0xDFFF) {
        c = 0x10000 + ((c - 0xD800) << 10) + (c2 - 0xDC00);
        i++;
      }
    }
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xC0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) out.push(0xE0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else out.push(0xF0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  return new Uint8Array(out);
}

function zipU16(v) { return [v & 255, (v >>> 8) & 255]; }

function zipU32(v) { return [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255]; }

function makeZip(files) {
  var localChunks = [];
  var centralChunks = [];
  var offset = 0;
  var now = new Date();
  var dosTime = ((now.getHours() << 11) | (now.getMinutes() << 5) | Math.floor(now.getSeconds() / 2)) & 0xffff;
  var dosDate = (((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate()) & 0xffff;

  for (var i = 0; i < files.length; i++) {
    var nameBytes = utf8Bytes(files[i].name);
    var data = files[i].data;
    var crc = crc32(data);

    var local = [];
    local = local.concat(zipU32(0x04034b50));
    local = local.concat(zipU16(20));
    local = local.concat(zipU16(0x0800));
    local = local.concat(zipU16(0));
    local = local.concat(zipU16(dosTime));
    local = local.concat(zipU16(dosDate));
    local = local.concat(zipU32(crc));
    local = local.concat(zipU32(data.length));
    local = local.concat(zipU32(data.length));
    local = local.concat(zipU16(nameBytes.length));
    local = local.concat(zipU16(0));
    localChunks.push(new Uint8Array(local), nameBytes, data);

    var central = [];
    central = central.concat(zipU32(0x02014b50));
    central = central.concat(zipU16(20));
    central = central.concat(zipU16(20));
    central = central.concat(zipU16(0x0800));
    central = central.concat(zipU16(0));
    central = central.concat(zipU16(dosTime));
    central = central.concat(zipU16(dosDate));
    central = central.concat(zipU32(crc));
    central = central.concat(zipU32(data.length));
    central = central.concat(zipU32(data.length));
    central = central.concat(zipU16(nameBytes.length));
    central = central.concat(zipU16(0));
    central = central.concat(zipU16(0));
    central = central.concat(zipU16(0));
    central = central.concat(zipU16(0));
    central = central.concat(zipU32(0));
    central = central.concat(zipU32(offset));
    centralChunks.push(new Uint8Array(central), nameBytes);

    offset += local.length + nameBytes.length + data.length;
  }

  var centralSize = 0;
  for (var j = 0; j < centralChunks.length; j++) centralSize += centralChunks[j].length;

  var eocd = [];
  eocd = eocd.concat(zipU32(0x06054b50));
  eocd = eocd.concat(zipU16(0));
  eocd = eocd.concat(zipU16(0));
  eocd = eocd.concat(zipU16(files.length));
  eocd = eocd.concat(zipU16(files.length));
  eocd = eocd.concat(zipU32(centralSize));
  eocd = eocd.concat(zipU32(offset));
  eocd = eocd.concat(zipU16(0));

  var all = localChunks.concat(centralChunks, [new Uint8Array(eocd)]);
  return new Blob(all, { type: 'application/zip' });
}

function zipSafeName(name) {
  var s = String(name == null ? '' : name)
    .replace(/[\\/:*?"<>|\x00-\x1f]+/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60);
  return s || 'projeto';
}

function prettyJson(raw) {
  try { return JSON.stringify(JSON.parse(raw), null, 2); }
  catch (e) { return raw; }
}

function exportProjectZip() {
  syncAllTexts(true);
  saveNow();
  saveTabRegistry();

  var files = [];
  var manifest = {
    app: 'mapa-mental-biblico',
    version: 1,
    exportedAt: new Date().toISOString(),
    activeId: activeTabId,
    tabs: []
  };

  for (var i = 0; i < tabs.length; i++) {
    var tab = tabs[i];
    var raw = null;
    if (tab.id === activeTabId) {
      raw = JSON.stringify(state);
    } else {
      try { raw = localStorage.getItem(mapKeyForTab(tab)); } catch (e) {}
    }
    if (raw == null) raw = JSON.stringify({ elements: [], connections: [], view: { x: 0, y: 0, zoom: 1 } });
    var fileName = String(i + 1).padStart(2, '0') + '-' + zipSafeName(tab.name) + '.json';
    files.push({ name: fileName, data: utf8Bytes(prettyJson(raw)) });
    manifest.tabs.push({
      id: tab.id,
      name: tab.name,
      file: fileName,
      active: tab.id === activeTabId,
      legacy: !!tab.legacy
    });
  }

  files.unshift({ name: 'manifest.json', data: utf8Bytes(JSON.stringify(manifest, null, 2)) });
  var blob = makeZip(files);
  downloadBlob(blob, 'mapa-mental-projetos-' + timestamp() + '.zip');
  toast('Projeto exportado em ZIP');
}

function importZipFile(file) {
  var reader = new FileReader();
  reader.onload = function () {
    extractZipEntries(reader.result).then(function (entries) {
      applyZipImport(entries);
    }).catch(function (err) {
      toast('ZIP inválido: ' + (err && err.message ? err.message : 'erro ao ler'));
    });
  };
  reader.onerror = function () { toast('Não foi possível ler o ZIP'); };
  reader.readAsArrayBuffer(file);
}

function decompressZipEntry(name, compData) {
  if (typeof DecompressionStream === 'undefined') {
    return Promise.reject(new Error('ZIP comprimido não suportado neste navegador'));
  }
  try {
    var stream = new Blob([compData]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Response(stream).arrayBuffer().then(function (buf) {
      return { name: name, data: new Uint8Array(buf) };
    });
  } catch (err) {
    return Promise.reject(err);
  }
}

function extractZipEntries(buffer) {
  return new Promise(function (resolve, reject) {
    try {
      if (typeof TextDecoder === 'undefined') {
        reject(new Error('navegador sem suporte a TextDecoder'));
        return;
      }
      var bytes = new Uint8Array(buffer);
      var view = new DataView(buffer);
      var eocd = -1;
      var min = Math.max(0, view.byteLength - 22 - 65535);
      for (var i = view.byteLength - 22; i >= min; i--) {
        if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
      }
      if (eocd < 0) { reject(new Error('estrutura ZIP não encontrada')); return; }

      var count = view.getUint16(eocd + 10, true);
      var cdOffset = view.getUint32(eocd + 16, true);
      var decoder = new TextDecoder('utf-8');
      var entries = [];
      var tasks = [];
      var pos = cdOffset;

      for (var e = 0; e < count; e++) {
        if (view.getUint32(pos, true) !== 0x02014b50) break;
        var method = view.getUint16(pos + 10, true);
        var compSize = view.getUint32(pos + 20, true);
        var nameLen = view.getUint16(pos + 28, true);
        var extraLen = view.getUint16(pos + 30, true);
        var commentLen = view.getUint16(pos + 32, true);
        var localOffset = view.getUint32(pos + 42, true);
        var entryName = decoder.decode(bytes.subarray(pos + 46, pos + 46 + nameLen));
        var localNameLen = view.getUint16(localOffset + 26, true);
        var localExtraLen = view.getUint16(localOffset + 28, true);
        var dataStart = localOffset + 30 + localNameLen + localExtraLen;
        var compData = bytes.subarray(dataStart, dataStart + compSize);

        if (entryName.charAt(entryName.length - 1) !== '/') {
          if (method === 0) entries.push({ name: entryName, data: compData });
          else if (method === 8) tasks.push(decompressZipEntry(entryName, compData));
        }
        pos += 46 + nameLen + extraLen + commentLen;
      }

      if (!tasks.length) { resolve(entries); return; }
      Promise.all(tasks).then(function (extra) {
        resolve(entries.concat(extra));
      }).catch(reject);
    } catch (err) {
      reject(err);
    }
  });
}

function uniqueTabName(base) {
  var name = String(base == null ? '' : base).trim().slice(0, 40) || 'Projeto';
  var candidate = name;
  var n = 2;
  while (tabs.some(function (t) { return t.name === candidate; })) {
    candidate = name + ' (' + n + ')';
    n++;
  }
  return candidate;
}

function applyZipImport(entries) {
  var byName = {};
  for (var i = 0; i < entries.length; i++) byName[entries[i].name] = entries[i];
  var decoder = new TextDecoder('utf-8');

  var manifest = null;
  if (byName['manifest.json']) {
    try { manifest = JSON.parse(decoder.decode(byName['manifest.json'].data)); } catch (e) {}
  }

  var specs = [];
  if (manifest && Array.isArray(manifest.tabs)) {
    for (var j = 0; j < manifest.tabs.length; j++) {
      var mt = manifest.tabs[j];
      if (!mt || !mt.file) continue;
      var entry = byName[mt.file];
      if (!entry) continue;
      specs.push({ name: mt.name || mt.file, data: entry.data, active: !!mt.active });
    }
  } else {
    for (var k = 0; k < entries.length; k++) {
      var en = entries[k];
      if (!/\.json$/i.test(en.name) || en.name === 'manifest.json') continue;
      specs.push({
        name: en.name.replace(/\.json$/i, '').replace(/^\d+[-_]?/, ''),
        data: en.data,
        active: false
      });
    }
  }

  if (!specs.length) { toast('Nenhuma aba encontrada no ZIP'); return; }

  var available = MAX_TABS - tabs.length;
  if (available <= 0) {
    toast('Limite de ' + MAX_TABS + ' abas. Exclua algumas antes de importar.');
    return;
  }
  var toImport = Math.min(available, specs.length);
  var msg = 'Importar ' + toImport + ' aba(s) do ZIP? As abas atuais serão mantidas.';
  if (toImport < specs.length) {
    msg += '\n\nO ZIP tem ' + specs.length + ' abas, mas só cabem ' + toImport + ' (limite de ' + MAX_TABS + ').';
  }
  if (!window.confirm(msg)) return;

  syncAllTexts(true);
  saveNow();

  var imported = [];
  for (var m = 0; m < toImport; m++) {
    var spec = specs[m];
    var data;
    try {
      data = JSON.parse(decoder.decode(spec.data));
      if (!data || !Array.isArray(data.elements)) throw new Error('estrutura inválida');
    } catch (err) {
      continue;
    }
    var id = uid('tab');
    var name = uniqueTabName(spec.name);
    try {
      localStorage.setItem(TAB_PREFIX + id, JSON.stringify(data));
    } catch (err) {
      toast('Armazenamento cheio ao importar uma aba');
      continue;
    }
    tabs.push({ id: id, name: name, legacy: false });
    imported.push({ id: id, active: !!spec.active });
  }

  if (!imported.length) {
    toast('Nenhuma aba válida encontrada no ZIP');
    saveTabRegistry();
    renderTabs();
    return;
  }

  var activeImported = null;
  for (var n = 0; n < imported.length; n++) {
    if (imported[n].active) { activeImported = imported[n].id; break; }
  }
  if (!activeImported) activeImported = imported[0].id;

  activeTabId = activeImported;
  saveTabRegistry();
  renderTabs();
  loadActiveTab();
  toast('Importadas ' + imported.length + ' aba(s) do ZIP');
}
