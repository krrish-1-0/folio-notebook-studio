/* Folio Studio — Multi-Tab Notebook Opener & URL Tab Routing */
window.Folio = window.Folio || {};

(function (F) {
  'use strict';

  const TABS_KEY = 'folio_studio_open_tabs_v1';

  F.openTabs = [];

  function loadTabs() {
    try {
      const saved = JSON.parse(sessionStorage.getItem(TABS_KEY) || '[]');
      if (Array.isArray(saved)) F.openTabs = saved;
    } catch (e) {
      F.openTabs = [];
    }
  }

  function saveTabs() {
    try {
      sessionStorage.setItem(TABS_KEY, JSON.stringify(F.openTabs));
    } catch (e) { /* ignore */ }
  }

  F.registerOpenTab = function (nbId) {
    if (!nbId) return;
    if (!F.openTabs.includes(nbId)) {
      F.openTabs.push(nbId);
      if (F.openTabs.length > 12) F.openTabs.shift();
      saveTabs();
    }
    F.renderTabs();
  };

  F.closeTab = function (nbId) {
    const idx = F.openTabs.indexOf(nbId);
    if (idx === -1) return;
    F.openTabs.splice(idx, 1);
    saveTabs();

    if (F.state.settings.view === 'notebook' && F.state.activeNotebookId === nbId) {
      const nextId = F.openTabs[Math.min(idx, F.openTabs.length - 1)];
      if (nextId && F.state.notebooks.some(n => n.id === nextId)) {
        F.openNotebook(nextId, 0);
      } else {
        F.state.settings.view = 'explorer';
        F.persistState();
        F.renderAll();
      }
    } else {
      F.renderTabs();
    }
  };

  F.openNotebookInNewBrowserTab = function (nbId, pageIdx = 0) {
    if (!nbId) return;
    const url = new URL(window.location.href);
    url.searchParams.set('notebook', nbId);
    if (pageIdx > 0) url.searchParams.set('page', String(pageIdx));
    else url.searchParams.delete('page');
    if (F.cloudConfig && F.cloudConfig.workspaceId && F.cloudConfig.workspaceId !== 'default') {
      url.searchParams.set('ws', F.cloudConfig.workspaceId);
    }
    window.open(url.toString(), '_blank', 'noopener');
    F.showToast('Opened notebook in a new tab');
  };

  F.renderTabs = function () {
    const bar = document.getElementById('notebook-tabs-bar');
    if (!bar) return;

    // Clean deleted notebooks from tabs
    F.openTabs = F.openTabs.filter(id => F.state.notebooks.some(n => n.id === id));
    saveTabs();

    bar.innerHTML = '';

    // Always show quick Library tab
    const libBtn = document.createElement('button');
    const isExp = F.state.settings.view === 'explorer';
    libBtn.className = `shrink-0 flex items-center gap-1.5 px-2.5 py-1 rounded-t-md text-xs transition border-b-2 ${
      isExp
        ? 'bg-[#2a221c] text-[#f5db9f] border-[#c9a25e]'
        : 'bg-transparent text-[#bcae9b] hover:bg-white/5 border-transparent'
    }`;
    libBtn.innerHTML = `<i data-lucide="folder-open" class="w-3 h-3"></i><span>Library</span>`;
    libBtn.addEventListener('click', () => {
      F.state.settings.view = 'explorer';
      F.persistState();
      F.renderAll();
    });
    bar.appendChild(libBtn);

    F.openTabs.forEach(nbId => {
      const nb = F.state.notebooks.find(n => n.id === nbId);
      if (!nb) return;
      const isActive = F.state.settings.view === 'notebook' && F.state.activeNotebookId === nb.id;

      const tab = document.createElement('div');
      tab.className = `group shrink-0 flex items-center gap-1.5 pl-2.5 pr-1 py-1 rounded-t-md text-xs cursor-pointer transition border-b-2 max-w-[190px] ${
        isActive
          ? 'bg-[#2a221c] text-[#f5ebd8] border-[#c9a25e] font-medium'
          : 'bg-white/[0.03] text-[#c7baa7] hover:bg-white/[0.08] border-transparent'
      }`;
      tab.innerHTML = `
        <span class="w-2 h-2.5 rounded-[1px] shrink-0 border border-white/25" style="background:${nb.coverColor}"></span>
        <span class="truncate">${F.escapeHtml(nb.name)}</span>
        <button class="tab-popout p-0.5 rounded opacity-0 group-hover:opacity-80 hover:bg-white/15" title="Open in new browser tab">
          <i data-lucide="external-link" class="w-3 h-3"></i>
        </button>
        <button class="tab-close p-0.5 rounded opacity-60 hover:opacity-100 hover:bg-white/15" title="Close tab">
          <i data-lucide="x" class="w-3 h-3"></i>
        </button>
      `;

      tab.addEventListener('click', () => {
        F.openNotebook(nb.id);
      });
      tab.querySelector('.tab-popout').addEventListener('click', (e) => {
        e.stopPropagation();
        F.openNotebookInNewBrowserTab(nb.id, F.state.activeNotebookId === nb.id ? F.state.currentPageIndex : 0);
      });
      tab.querySelector('.tab-close').addEventListener('click', (e) => {
        e.stopPropagation();
        F.closeTab(nb.id);
      });

      bar.appendChild(tab);
    });

    // Quick "+ New Tab / Open Notebook" button
    const addBtn = document.createElement('button');
    addBtn.className = 'shrink-0 p-1 ml-1 rounded hover:bg-white/10 text-[#bcae9b] hover:text-[#f5db9f] transition';
    addBtn.title = 'Create new notebook in a tab';
    addBtn.innerHTML = `<i data-lucide="plus" class="w-3.5 h-3.5"></i>`;
    addBtn.addEventListener('click', () => F.openNotebookModal(null));
    bar.appendChild(addBtn);

    if (window.lucide) lucide.createIcons();
  };

  F.applyUrlNotebookRoute = function () {
    const params = new URLSearchParams(window.location.search);
    const nbId = params.get('notebook');
    if (nbId && F.state.notebooks.some(n => n.id === nbId)) {
      F.state.activeNotebookId = nbId;
      F.state.currentPageIndex = Math.max(0, parseInt(params.get('page') || '0', 10) || 0);
      F.state.settings.view = 'notebook';
      F.registerOpenTab(nbId);
    }
  };

  loadTabs();
})(window.Folio);
