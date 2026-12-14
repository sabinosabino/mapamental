'use strict';

function readTabRegistry() {
  try {
    var raw = localStorage.getItem(TAB_INDEX_KEY);
    if (!raw) return null;
    var data = JSON.parse(raw);
    if (!data || !Array.isArray(data.tabs) || !data.tabs.length) return null;
    var list = [];
    for (var i = 0; i < data.tabs.length && list.length < MAX_TABS; i++) {
      var t = data.tabs[i];
      if (!t || !t.id) continue;
      list.push({
        id: String(t.id),
        name: String(t.name || ('Projeto ' + (list.length + 1))),
        legacy: !!t.legacy
      });
    }
    if (!list.length) return null;
    var active = data.activeId;
    if (!active || !list.some(function (t) { return t.id === active; })) active = list[0].id;
    return { tabs: list, activeId: active };
  } catch (e) {
    return null;
  }
}

function saveTabRegistry() {
  try {
    localStorage.setItem(TAB_INDEX_KEY, JSON.stringify({ activeId: activeTabId, tabs: tabs }));
  } catch (e) {}
}

function currentTabRecord() {
  for (var i = 0; i < tabs.length; i++) {
    if (tabs[i].id === activeTabId) return tabs[i];
  }
  return null;
}

function mapKeyForTab(tab) {
  if (!tab) return TAB_PREFIX + activeTabId;
  return tab.legacy ? STORAGE_KEY : TAB_PREFIX + tab.id;
}

function currentMapKey() {
  return mapKeyForTab(currentTabRecord());
}

function initTabs() {
  var reg = readTabRegistry();
  if (!reg) {
    var firstId = uid('tab');
    tabs = [{ id: firstId, name: 'Projeto 1', legacy: true }];
    activeTabId = firstId;
    saveTabRegistry();
  } else {
    tabs = reg.tabs;
    activeTabId = reg.activeId;
  }
}

function nextTabName() {
  for (var n = 1; n <= MAX_TABS; n++) {
    var name = 'Projeto ' + n;
    if (!tabs.some(function (t) { return t.name === name; })) return name;
  }
  return 'Projeto ' + (tabs.length + 1);
}

function renderTabs() {
  tabList.textContent = '';
  for (var i = 0; i < tabs.length; i++) {
    (function (tab) {
      var item = document.createElement('div');
      item.className = 'tab' + (tab.id === activeTabId ? ' active' : '');
      item.dataset.tabId = tab.id;

      var name = document.createElement('span');
      name.className = 'tab-name';
      name.textContent = tab.name;
      name.title = 'Duplo clique para renomear';
      name.addEventListener('dblclick', function (e) {
        e.stopPropagation();
        renameTab(tab.id);
      });

      var close = document.createElement('button');
      close.type = 'button';
      close.className = 'tab-close';
      close.textContent = '✕';
      close.title = 'Excluir aba';
      close.addEventListener('click', function (e) {
        e.stopPropagation();
        closeTab(tab.id);
      });

      item.appendChild(name);
      item.appendChild(close);
      item.addEventListener('click', function () { activateTab(tab.id); });
      tabList.appendChild(item);
    })(tabs[i]);
  }
  tabCounter.textContent = tabs.length + '/' + MAX_TABS;
  addTabBtn.classList.toggle('limit', tabs.length >= MAX_TABS);
}

function addTab() {
  if (tabs.length >= MAX_TABS) {
    toast('Limite de ' + MAX_TABS + ' abas atingido');
    return;
  }
  syncAllTexts(true);
  saveNow();
  clearTimeout(saveTimer);
  var id = uid('tab');
  tabs.push({ id: id, name: nextTabName(), legacy: false });
  activeTabId = id;
  saveTabRegistry();
  var empty = { elements: [], connections: [], view: { x: 0, y: 0, zoom: 1 } };
  try { localStorage.setItem(TAB_PREFIX + id, JSON.stringify(empty)); } catch (e) {}
  applyMapData(empty);
  renderTabs();
  toast('Nova aba criada');
}

function renameTab(id) {
  var tab = null;
  for (var i = 0; i < tabs.length; i++) {
    if (tabs[i].id === id) { tab = tabs[i]; break; }
  }
  if (!tab) return;
  var name = window.prompt('Nome da aba', tab.name);
  if (name == null) return;
  name = String(name).trim().slice(0, 40);
  if (!name) return;
  tab.name = name;
  saveTabRegistry();
  renderTabs();
}

function closeTab(id) {
  if (tabs.length <= 1) {
    toast('Mantenha pelo menos uma aba');
    return;
  }
  var idx = -1;
  for (var i = 0; i < tabs.length; i++) {
    if (tabs[i].id === id) { idx = i; break; }
  }
  if (idx < 0) return;
  var tab = tabs[idx];
  if (!window.confirm('Excluir a aba "' + tab.name + '"? O conteúdo dela será apagado.')) return;

  var wasActive = tab.id === activeTabId;
  if (wasActive) clearTimeout(saveTimer);
  try { localStorage.removeItem(mapKeyForTab(tab)); } catch (e) {}
  tabs.splice(idx, 1);
  if (wasActive) {
    activeTabId = tabs[Math.max(0, idx - 1)].id;
    saveTabRegistry();
    loadActiveTab();
  } else {
    saveTabRegistry();
  }
  renderTabs();
}

function activateTab(id) {
  if (!id || id === activeTabId) return;
  if (!tabs.some(function (t) { return t.id === id; })) return;
  syncAllTexts(true);
  saveNow();
  clearTimeout(saveTimer);
  activeTabId = id;
  saveTabRegistry();
  loadActiveTab();
  renderTabs();
}

function loadActiveTab() {
  var raw = null;
  try { raw = localStorage.getItem(currentMapKey()); } catch (e) {}
  if (raw === null) { seed(); return; }
  var data;
  try { data = JSON.parse(raw); } catch (e) { seed(); return; }
  if (!data || !Array.isArray(data.elements)) { seed(); return; }
  applyMapData(data);
}
