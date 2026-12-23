/* Folio Studio — Main Application Controller & Bootstrap */
window.Folio = window.Folio || {};

(function (F) {
  'use strict';

  F.showToast = function (msg) {
    const t = document.getElementById('toast');
    t.textContent = msg;
    t.classList.remove('opacity-0', 'translate-y-3', 'pointer-events-none');
    clearTimeout(t._timer);
    t._timer = setTimeout(() => {
      t.classList.add('opacity-0', 'translate-y-3', 'pointer-events-none');
    }, 2400);
  };

  F.openModal = function (title, bodyHtml, footerButtons) {
    const overlay = document.getElementById('modal-overlay');
    document.getElementById('modal-title').textContent = title;
    const body = document.getElementById('modal-body');
    const footer = document.getElementById('modal-footer');
    body.innerHTML = bodyHtml;
    footer.innerHTML = '';

    footerButtons.forEach(b => {
      const btn = document.createElement('button');
      btn.textContent = b.label;
      btn.className = b.className;
      btn.addEventListener('click', b.onClick);
      footer.appendChild(btn);
    });

    overlay.classList.remove('hidden');
    overlay.classList.add('flex');
    if (window.lucide) lucide.createIcons();
    const firstInput = body.querySelector('input[type="text"]');
    if (firstInput) setTimeout(() => firstInput.focus(), 40);
  };

  F.closeModal = function () {
    const overlay = document.getElementById('modal-overlay');
    overlay.classList.add('hidden');
    overlay.classList.remove('flex');
  };

  F.toggleDrawer = function (id, forceOpen) {
    const el = document.getElementById(id);
    const other = id === 'customize-drawer' ? 'page-index-drawer' : 'customize-drawer';
    document.getElementById(other).classList.add('translate-x-full');
    const shouldOpen = typeof forceOpen === 'boolean' ? forceOpen : el.classList.contains('translate-x-full');
    el.classList.toggle('translate-x-full', !shouldOpen);
  };

  F.openMobileSidebar = function () {
    document.getElementById('sidebar').classList.remove('-translate-x-full');
    document.getElementById('sidebar-backdrop').classList.remove('hidden');
  };
  F.closeMobileSidebar = function () {
    document.getElementById('sidebar').classList.add('-translate-x-full');
    document.getElementById('sidebar-backdrop').classList.add('hidden');
  };

  F.renderAll = function () {
    document.body.setAttribute('data-desk', F.state.settings.desk || 'walnut');
    F.renderSidebarTree();

    const expView = document.getElementById('explorer-view');
    const nbView = document.getElementById('notebook-view');
    const btnExp = document.getElementById('nav-btn-explorer');
    const btnNb = document.getElementById('nav-btn-notebook');

    const activeCls = 'flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg text-xs font-medium transition bg-[#c9a25e]/20 text-[#f2d69b] border border-[#c9a25e]/35';
    const idleCls = 'flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg text-xs font-medium transition bg-white/5 text-[#cfc3b2] hover:bg-white/10 border border-transparent';

    if (F.state.settings.view === 'notebook' && F.getActiveNotebook()) {
      expView.classList.add('hidden');
      nbView.classList.remove('hidden');
      btnNb.className = activeCls;
      btnExp.className = idleCls;
      F.renderNotebook();
      F.renderCustomizePanel();
    } else {
      nbView.classList.add('hidden');
      expView.classList.remove('hidden');
      btnExp.className = activeCls;
      btnNb.className = idleCls;
      F.renderFileManager();
    }

    // Main Workspace Multi-Tab Bar
    if (F.renderTabs) F.renderTabs();

    const soundBtn = document.getElementById('btn-sound-toggle');
    if (soundBtn) {
      soundBtn.title = `Page Flip Sound: ${F.state.settings.sound ? 'On' : 'Muted'}`;
      soundBtn.innerHTML = `<i data-lucide="${F.state.settings.sound ? 'volume-2' : 'volume-x'}" class="w-3.5 h-3.5"></i>`;
    }

    if (window.lucide) lucide.createIcons();
  };

  function handleGlobalSearch(query) {
    const q = query.trim().toLowerCase();
    const box = document.getElementById('search-results-box');
    const treeWrap = document.getElementById('sidebar-tree-container');

    if (!q) {
      box.classList.add('hidden');
      treeWrap.classList.remove('hidden');
      return;
    }

    treeWrap.classList.add('hidden');
    box.classList.remove('hidden');
    box.innerHTML = '';

    const hits = [];
    F.state.folders.forEach(f => {
      if (f.name.toLowerCase().includes(q)) {
        hits.push({ type: 'folder', id: f.id, title: f.name, sub: 'Folder' });
      }
    });

    const tmp = document.createElement('div');
    F.state.notebooks.forEach(nb => {
      if (nb.name.toLowerCase().includes(q)) {
        hits.push({ type: 'nb', id: nb.id, pageIdx: 0, title: nb.name, sub: `Notebook · ${nb.pages.length} pages` });
      }
      nb.pages.forEach((p, idx) => {
        let plain = '';
        (p.blocks || []).forEach(b => { tmp.innerHTML = b.html || ''; plain += ' ' + (tmp.textContent || ''); });
        if ((p.title || '').toLowerCase().includes(q) || plain.toLowerCase().includes(q)) {
          hits.push({
            type: 'nb', id: nb.id, pageIdx: idx,
            title: `${nb.name} · Page ${idx + 1}`,
            sub: (p.title ? p.title + ' — ' : '') + plain.trim().slice(0, 60)
          });
        }
      });
    });

    if (!hits.length) {
      box.innerHTML = `<div class="text-xs text-center py-6 opacity-60">No matches for "${F.escapeHtml(query)}"</div>`;
      return;
    }

    hits.slice(0, 30).forEach(h => {
      const btn = document.createElement('button');
      btn.className = 'w-full text-left p-2.5 rounded-lg bg-white/5 hover:bg-white/10 transition block';
      btn.innerHTML = `
        <div class="text-xs font-medium text-[#f5db9f] truncate">${F.escapeHtml(h.title)}</div>
        <div class="text-[11px] opacity-70 truncate mt-0.5">${F.escapeHtml(h.sub)}</div>
      `;
      btn.addEventListener('click', () => {
        if (h.type === 'folder') F.navigateToFolder(h.id);
        else F.openNotebook(h.id, h.pageIdx);
        document.getElementById('global-search-input').value = '';
        handleGlobalSearch('');
        F.closeMobileSidebar();
      });
      box.appendChild(btn);
    });
  }

  function bindGlobalEvents() {
    document.getElementById('btn-open-sidebar-fm').addEventListener('click', F.openMobileSidebar);
    document.getElementById('btn-open-sidebar-nb').addEventListener('click', F.openMobileSidebar);
    document.getElementById('btn-close-sidebar').addEventListener('click', F.closeMobileSidebar);
    document.getElementById('sidebar-backdrop').addEventListener('click', F.closeMobileSidebar);

    document.getElementById('brand-home-btn').addEventListener('click', () => F.navigateToFolder(null));
    document.getElementById('nav-btn-explorer').addEventListener('click', () => {
      F.state.settings.view = 'explorer';
      F.persistState();
      F.renderAll();
    });
    document.getElementById('nav-btn-notebook').addEventListener('click', () => {
      if (!F.getActiveNotebook()) return F.showToast('Create a notebook first');
      F.state.settings.view = 'notebook';
      F.persistState();
      F.renderAll();
    });

    document.getElementById('btn-back-to-folder').addEventListener('click', () => {
      const nb = F.getActiveNotebook();
      F.navigateToFolder(nb ? (nb.folderId || null) : null);
    });
    document.getElementById('crumb-notebook').addEventListener('click', () => {
      const nb = F.getActiveNotebook();
      if (nb) F.openNotebookModal(nb);
    });

    // File Manager toolbar buttons
    document.getElementById('fm-btn-back').addEventListener('click', F.goFolderBack);
    document.getElementById('fm-btn-up').addEventListener('click', F.goFolderUp);
    document.getElementById('fm-new-folder').addEventListener('click', () => F.openFolderModal(null));
    document.getElementById('sidebar-new-folder').addEventListener('click', () => F.openFolderModal(null));
    document.getElementById('fm-new-notebook').addEventListener('click', () => F.openNotebookModal(null));
    document.getElementById('fm-view-grid').addEventListener('click', () => {
      F.state.settings.fmViewMode = 'grid';
      F.persistState();
      F.renderFileManager();
      if (window.lucide) lucide.createIcons();
    });
    document.getElementById('fm-view-list').addEventListener('click', () => {
      F.state.settings.fmViewMode = 'list';
      F.persistState();
      F.renderFileManager();
      if (window.lucide) lucide.createIcons();
    });
    document.getElementById('fm-sort-select').addEventListener('change', (e) => {
      F.state.settings.fmSortBy = e.target.value;
      F.persistState();
      F.renderFileManager();
      if (window.lucide) lucide.createIcons();
    });

    // Drawers & Modals
    document.getElementById('btn-customize').addEventListener('click', () => F.toggleDrawer('customize-drawer'));
    document.getElementById('btn-close-customize').addEventListener('click', () => F.toggleDrawer('customize-drawer', false));
    document.getElementById('btn-page-index').addEventListener('click', () => {
      F.renderPageIndexDrawer();
      F.toggleDrawer('page-index-drawer');
    });
    document.getElementById('btn-close-index').addEventListener('click', () => F.toggleDrawer('page-index-drawer', false));

    document.getElementById('modal-close').addEventListener('click', F.closeModal);
    document.getElementById('modal-overlay').addEventListener('click', (e) => { if (e.target.id === 'modal-overlay') F.closeModal(); });
    document.addEventListener('click', (e) => { if (!e.target.closest('#context-menu')) F.hideContextMenu(); });

    // Notebook utility controls
    document.getElementById('btn-toggle-spread').addEventListener('click', () => {
      F.state.settings.spreadMode = !F.state.settings.spreadMode;
      F.persistState();
      F.renderNotebook();
    });
    document.getElementById('btn-sound-toggle').addEventListener('click', () => {
      F.state.settings.sound = !F.state.settings.sound;
      F.persistState();
      F.renderAll();
      F.showToast(F.state.settings.sound ? 'Page flip sound on' : 'Page flip sound muted');
    });
    document.getElementById('btn-print').addEventListener('click', () => window.print());
    document.getElementById('btn-focus-mode').addEventListener('click', () => {
      document.body.classList.toggle('focus-mode');
      const focused = document.body.classList.contains('focus-mode');
      document.getElementById('btn-focus-mode').innerHTML = `<i data-lucide="${focused ? 'minimize-2' : 'maximize-2'}" class="w-3.5 h-3.5"></i>`;
      if (window.lucide) lucide.createIcons();
    });

    // Open active notebook in a brand new browser tab
    const openNewTabBtn = document.getElementById('btn-open-new-tab');
    if (openNewTabBtn) {
      openNewTabBtn.addEventListener('click', () => {
        const nb = F.getActiveNotebook();
        if (nb && F.openNotebookInNewBrowserTab) {
          F.openNotebookInNewBrowserTab(nb.id, F.state.currentPageIndex || 0);
        }
      });
    }

    // Cloud Sync modal triggers
    ['btn-cloud-sync-fm', 'btn-cloud-sync-nb', 'cloud-sync-pill'].forEach(id => {
      const el = document.getElementById(id);
      if (el && F.openCloudSyncModal) {
        el.addEventListener('click', F.openCloudSyncModal);
      }
    });

    // Enhanced Drawing Studio controls
    const brushRange = document.getElementById('brush-size-range');
    if (brushRange && F.setBrushSize) {
      brushRange.addEventListener('input', (e) => F.setBrushSize(e.target.value));
    }
    const customColor = document.getElementById('custom-ink-color');
    if (customColor && F.setCustomInkColor) {
      customColor.addEventListener('input', (e) => F.setCustomInkColor(e.target.value));
    }
    const undoBtn = document.getElementById('btn-ink-undo');
    if (undoBtn && F.undoInk) undoBtn.addEventListener('click', F.undoInk);
    const redoBtn = document.getElementById('btn-ink-redo');
    if (redoBtn && F.redoInk) redoBtn.addEventListener('click', F.redoInk);
    const clearBtn = document.getElementById('btn-ink-clear');
    if (clearBtn && F.clearPageInk) clearBtn.addEventListener('click', F.clearPageInk);
    const pngBtn = document.getElementById('btn-ink-png');
    if (pngBtn && F.exportDrawingPng) pngBtn.addEventListener('click', F.exportDrawingPng);

    // Global Search
    document.getElementById('global-search-input').addEventListener('input', (e) => handleGlobalSearch(e.target.value));

    // Export / Import Backup
    document.getElementById('btn-export-backup').addEventListener('click', () => {
      const blob = new Blob([JSON.stringify(F.state, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `folio-studio-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      F.showToast('Full library backup exported');
    });
    document.getElementById('btn-import-backup').addEventListener('click', () => document.getElementById('import-file-input').click());
    document.getElementById('import-file-input').addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(reader.result);
          if (parsed && Array.isArray(parsed.folders) && Array.isArray(parsed.notebooks)) {
            F.state = parsed;
            F.persistState();
            F.renderAll();
            F.showToast('Library restored from backup');
          } else {
            F.showToast('Invalid backup file');
          }
        } catch (err) {
          F.showToast('Could not read backup file');
        }
      };
      reader.readAsText(file);
      e.target.value = '';
    });

    // Keyboard shortcuts
    window.addEventListener('keydown', (e) => {
      if (e.altKey && e.key === 'ArrowRight' && F.state.settings.view === 'notebook') {
        e.preventDefault();
        F.goNextPage();
      } else if (e.altKey && e.key === 'ArrowLeft' && F.state.settings.view === 'notebook') {
        e.preventDefault();
        F.goPrevPage();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        document.getElementById('global-search-input').focus();
      } else if (e.key === 'Escape') {
        F.closeModal();
        F.hideContextMenu();
        F.toggleDrawer('customize-drawer', false);
        F.toggleDrawer('page-index-drawer', false);
      }
    });

    window.addEventListener('resize', () => {
      if (F.state.settings.view === 'notebook') F.renderNotebook();
    });
  }

  // Boot
  F.loadState();
  if (F.applyUrlNotebookRoute) F.applyUrlNotebookRoute();
  bindGlobalEvents();
  F.bindNotebookEvents();
  F.renderAll();
  if (F.cloudConfig && F.cloudConfig.apiUrl && F.cloudPullState) {
    F.cloudPullState(true);
  }
})(window.Folio);
