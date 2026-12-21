/* Folio Studio — Real File Manager (Nested Folders, Grid/List, Drag & Drop, Context Menu) */
window.Folio = window.Folio || {};

(function (F) {
  'use strict';

  let dragPayload = null;

  F.navigateToFolder = function (folderId, pushHistory = true) {
    if (pushHistory && F.state.currentFolderId !== folderId) {
      F.state.folderHistory.push(F.state.currentFolderId);
      if (F.state.folderHistory.length > 30) F.state.folderHistory.shift();
    }
    F.state.currentFolderId = folderId;
    F.state.settings.view = 'explorer';
    if (folderId) {
      const f = F.getFolderById(folderId);
      if (f) f.expanded = true;
    }
    F.persistState();
    F.renderAll();
  };

  F.goFolderBack = function () {
    if (!F.state.folderHistory.length) return;
    const prev = F.state.folderHistory.pop();
    F.navigateToFolder(prev, false);
  };

  F.goFolderUp = function () {
    if (!F.state.currentFolderId) return;
    const cur = F.getFolderById(F.state.currentFolderId);
    F.navigateToFolder(cur ? cur.parentId : null, true);
  };

  /* Sidebar Recursive Directory Tree */
  F.renderSidebarTree = function () {
    const container = document.getElementById('explorer-tree');
    container.innerHTML = '';

    // Root "My Library" row
    const rootRow = document.createElement('div');
    const isRootActive = F.state.settings.view === 'explorer' && F.state.currentFolderId === null;
    rootRow.className = `tree-folder-row flex items-center justify-between px-2 py-1.5 rounded-lg cursor-pointer text-xs transition ${
      isRootActive ? 'bg-[#c9a25e]/20 text-[#f8e6bd] font-medium' : 'hover:bg-white/5 text-[#e2d6c4]'
    }`;
    rootRow.innerHTML = `
      <div class="flex items-center gap-2 min-w-0">
        <i data-lucide="hard-drive" class="w-3.5 h-3.5 text-[#c9a25e] shrink-0"></i>
        <span class="truncate">My Library</span>
      </div>
      <span class="text-[10px] opacity-60">${F.state.notebooks.length}</span>
    `;
    rootRow.addEventListener('click', () => {
      F.navigateToFolder(null);
      F.closeMobileSidebar();
    });
    attachDropTarget(rootRow, null);
    container.appendChild(rootRow);

    function renderBranch(parentId, depth) {
      const kids = F.state.folders
        .filter(f => (f.parentId || null) === parentId)
        .sort((a, b) => a.name.localeCompare(b.name));

      kids.forEach(folder => {
        const subFolders = F.state.folders.filter(f => f.parentId === folder.id);
        const nbs = F.state.notebooks.filter(n => n.folderId === folder.id);
        const isActive = F.state.settings.view === 'explorer' && F.state.currentFolderId === folder.id;

        const row = document.createElement('div');
        row.className = `tree-folder-row group flex items-center justify-between pr-1.5 py-1.5 rounded-lg cursor-pointer text-xs transition ${
          isActive ? 'bg-[#c9a25e]/20 text-[#f8e6bd] font-medium' : 'hover:bg-white/5 text-[#d7cbb9]'
        }`;
        row.style.paddingLeft = `${10 + depth * 14}px`;

        row.innerHTML = `
          <div class="flex items-center gap-1.5 min-w-0 flex-1">
            <button class="tree-chev p-0.5 rounded hover:bg-white/10 opacity-70" title="Expand/Collapse">
              <i data-lucide="${folder.expanded ? 'chevron-down' : 'chevron-right'}" class="w-3 h-3"></i>
            </button>
            <i data-lucide="folder" class="w-3.5 h-3.5 shrink-0" style="color:${folder.color}; fill:${folder.color}33;"></i>
            <span class="truncate">${F.escapeHtml(folder.name)}</span>
          </div>
          <span class="text-[10px] opacity-55 ml-1">${nbs.length + subFolders.length}</span>
        `;

        row.querySelector('.tree-chev').addEventListener('click', (e) => {
          e.stopPropagation();
          folder.expanded = !folder.expanded;
          F.persistState();
          F.renderSidebarTree();
          if (window.lucide) lucide.createIcons();
        });

        row.addEventListener('click', () => {
          F.navigateToFolder(folder.id);
          F.closeMobileSidebar();
        });

        row.addEventListener('contextmenu', (e) => {
          e.preventDefault();
          F.showContextMenu(e.clientX, e.clientY, 'folder', folder);
        });

        attachDropTarget(row, folder.id);
        container.appendChild(row);

        if (folder.expanded) {
          renderBranch(folder.id, depth + 1);
          // Show notebooks neatly indented inside expanded folder
          nbs.sort((a, b) => a.name.localeCompare(b.name)).forEach(nb => {
            const isNbActive = F.state.settings.view === 'notebook' && F.state.activeNotebookId === nb.id;
            const nbRow = document.createElement('div');
            nbRow.className = `flex items-center justify-between pr-2 py-1 rounded-lg cursor-pointer text-[11.5px] transition ${
              isNbActive ? 'bg-[#c9a25e]/20 text-[#f8e6bd]' : 'hover:bg-white/5 text-[#bcae9b]'
            }`;
            nbRow.style.paddingLeft = `${28 + depth * 14}px`;
            nbRow.innerHTML = `
              <div class="flex items-center gap-2 min-w-0">
                <span class="w-2.5 h-3.5 rounded-[2px] shrink-0 border border-white/20" style="background:${nb.coverColor}"></span>
                <span class="truncate">${F.escapeHtml(nb.name)}</span>
              </div>
              <span class="text-[10px] opacity-50">${nb.pages.length}p</span>
            `;
            nbRow.addEventListener('click', () => {
              F.openNotebook(nb.id);
              F.closeMobileSidebar();
            });
            nbRow.addEventListener('contextmenu', (e) => {
              e.preventDefault();
              F.showContextMenu(e.clientX, e.clientY, 'notebook', nb);
            });
            container.appendChild(nbRow);
          });
        }
      });
    }

    renderBranch(null, 0);

    document.getElementById('library-stats').textContent =
      `${F.state.folders.length} folder${F.state.folders.length === 1 ? '' : 's'} · ${F.state.notebooks.length} notebook${F.state.notebooks.length === 1 ? '' : 's'}`;
  };

  /* Main File Explorer Pane */
  F.renderFileManager = function () {
    const curId = F.state.currentFolderId || null;

    // Back & Up button states
    document.getElementById('fm-btn-back').disabled = F.state.folderHistory.length === 0;
    document.getElementById('fm-btn-up').disabled = curId === null;

    // View toggle button styles
    const gridBtn = document.getElementById('fm-view-grid');
    const listBtn = document.getElementById('fm-view-list');
    const isGrid = F.state.settings.fmViewMode !== 'list';
    gridBtn.className = `p-1.5 rounded-md transition ${isGrid ? 'bg-[#c9a25e]/25 text-[#f5db9f]' : 'opacity-65 hover:opacity-100'}`;
    listBtn.className = `p-1.5 rounded-md transition ${!isGrid ? 'bg-[#c9a25e]/25 text-[#f5db9f]' : 'opacity-65 hover:opacity-100'}`;
    document.getElementById('fm-sort-select').value = F.state.settings.fmSortBy || 'name';

    // Breadcrumbs
    const bc = document.getElementById('fm-breadcrumbs');
    bc.innerHTML = '';
    const rootCrumb = document.createElement('button');
    rootCrumb.className = `flex items-center gap-1 px-1.5 py-0.5 rounded hover:bg-white/10 transition shrink-0 ${curId === null ? 'text-[#f5db9f] font-semibold' : 'opacity-80'}`;
    rootCrumb.innerHTML = `<i data-lucide="hard-drive" class="w-3.5 h-3.5"></i><span>My Library</span>`;
    rootCrumb.addEventListener('click', () => F.navigateToFolder(null));
    attachDropTarget(rootCrumb, null);
    bc.appendChild(rootCrumb);

    const path = F.getFolderPath(curId);
    path.forEach((f, i) => {
      const sep = document.createElement('span');
      sep.className = 'opacity-40 px-0.5';
      sep.textContent = '/';
      bc.appendChild(sep);

      const btn = document.createElement('button');
      const isLast = i === path.length - 1;
      btn.className = `px-1.5 py-0.5 rounded hover:bg-white/10 transition truncate max-w-[140px] shrink-0 ${isLast ? 'text-[#f5db9f] font-semibold' : 'opacity-80'}`;
      btn.textContent = f.name;
      btn.addEventListener('click', () => F.navigateToFolder(f.id));
      attachDropTarget(btn, f.id);
      bc.appendChild(btn);
    });

    // Collect items inside current folder
    let folders = F.state.folders.filter(f => (f.parentId || null) === curId);
    let notebooks = F.state.notebooks.filter(n => (n.folderId || null) === curId);

    const sortBy = F.state.settings.fmSortBy || 'name';
    folders.sort((a, b) => sortBy === 'updated' ? (b.updatedAt || 0) - (a.updatedAt || 0) : a.name.localeCompare(b.name));
    notebooks.sort((a, b) => {
      if (sortBy === 'updated') return (b.updatedAt || 0) - (a.updatedAt || 0);
      if (sortBy === 'pages') return b.pages.length - a.pages.length;
      return a.name.localeCompare(b.name);
    });

    const total = folders.length + notebooks.length;
    document.getElementById('fm-item-count').textContent =
      `${folders.length} folder${folders.length === 1 ? '' : 's'}, ${notebooks.length} notebook${notebooks.length === 1 ? '' : 's'}`;

    const area = document.getElementById('fm-content-area');
    area.innerHTML = '';

    if (total === 0) {
      area.innerHTML = `
        <div class="h-full flex flex-col items-center justify-center text-center py-16">
          <div class="w-16 h-16 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-center mb-4">
            <i data-lucide="folder-open" class="w-8 h-8 text-[#c9a25e] opacity-80"></i>
          </div>
          <h3 class="text-base font-semibold text-[#f5ebd8]" style="font-family:'Lora',serif;">This folder is empty</h3>
          <p class="text-xs opacity-65 mt-1 max-w-xs">Create a subfolder or add as many custom-named notebooks as you want right inside this folder.</p>
          <div class="flex items-center gap-2 mt-5">
            <button id="empty-new-folder" class="px-3.5 py-2 rounded-lg text-xs bg-white/10 hover:bg-white/15 transition">+ New Folder</button>
            <button id="empty-new-nb" class="px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#c9a25e] hover:bg-[#d8b26e] text-[#1f1913] transition">+ New Notebook</button>
          </div>
        </div>
      `;
      area.querySelector('#empty-new-folder').addEventListener('click', () => F.openFolderModal(null, curId));
      area.querySelector('#empty-new-nb').addEventListener('click', () => F.openNotebookModal(null, curId));
      return;
    }

    if (isGrid) {
      const grid = document.createElement('div');
      grid.className = 'fm-grid';

      // Render Folder Tiles
      folders.forEach(folder => {
        const counts = F.countFolderItems(folder.id);
        const card = document.createElement('div');
        card.className = 'fm-folder-card group';
        card.draggable = true;
        card.innerHTML = `
          <button class="fm-more-btn absolute top-2 right-2 p-1 rounded-md opacity-0 group-hover:opacity-100 hover:bg-white/10 transition" title="Folder Actions">
            <i data-lucide="more-vertical" class="w-3.5 h-3.5"></i>
          </button>
          <div class="folder-icon-wrap">
            <div class="folder-tab" style="background:${folder.color}"></div>
            <div class="folder-back" style="background:${folder.color}"></div>
            <div class="folder-paper-peek"></div>
            <div class="folder-front" style="background:${folder.color}">
              <span class="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-black/25 text-white/95">${counts.total}</span>
            </div>
          </div>
          <div class="text-center">
            <div class="text-xs font-semibold text-[#f5ebd8] truncate">${F.escapeHtml(folder.name)}</div>
            <div class="text-[11px] opacity-60 mt-0.5">${counts.nbCount} notebook${counts.nbCount === 1 ? '' : 's'}${counts.subCount ? ` · ${counts.subCount} sub` : ''}</div>
          </div>
        `;
        card.addEventListener('click', () => F.navigateToFolder(folder.id));
        card.addEventListener('contextmenu', (e) => {
          e.preventDefault();
          F.showContextMenu(e.clientX, e.clientY, 'folder', folder);
        });
        card.querySelector('.fm-more-btn').addEventListener('click', (e) => {
          e.stopPropagation();
          const r = e.currentTarget.getBoundingClientRect();
          F.showContextMenu(r.left, r.bottom + 4, 'folder', folder);
        });
        card.addEventListener('dragstart', (e) => {
          dragPayload = { type: 'folder', id: folder.id };
          e.dataTransfer.effectAllowed = 'move';
        });
        attachDropTarget(card, folder.id);
        grid.appendChild(card);
      });

      // Render Notebook Tiles
      notebooks.forEach(nb => {
        const paperLabel = (F.PAPER_STYLES.find(p => p.id === nb.paperStyle) || { name: 'Ruled' }).name;
        const card = document.createElement('div');
        card.className = 'fm-notebook-card group';
        card.draggable = true;
        card.innerHTML = `
          <button class="fm-more-btn absolute top-2 right-2 p-1 rounded-md opacity-0 group-hover:opacity-100 hover:bg-white/10 transition" title="Notebook Actions">
            <i data-lucide="more-vertical" class="w-3.5 h-3.5"></i>
          </button>
          <div class="mini-book-visual" style="background:${nb.coverColor}">
            <span class="text-[9px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-black/25 text-white/85 self-start">${paperLabel}</span>
            <div class="mini-book-label">${F.escapeHtml(nb.name)}</div>
            <span class="text-[9.5px] text-white/80">${nb.pages.length}p · ${nb.binding === 'spiral' ? 'Spiral' : 'Stitched'}</span>
          </div>
          <div class="text-center">
            <div class="text-xs font-semibold text-[#f5ebd8] truncate">${F.escapeHtml(nb.name)}</div>
            <div class="text-[11px] opacity-60 mt-0.5">${nb.pages.length} page${nb.pages.length === 1 ? '' : 's'}</div>
          </div>
        `;
        card.addEventListener('click', () => F.openNotebook(nb.id));
        card.addEventListener('contextmenu', (e) => {
          e.preventDefault();
          F.showContextMenu(e.clientX, e.clientY, 'notebook', nb);
        });
        card.querySelector('.fm-more-btn').addEventListener('click', (e) => {
          e.stopPropagation();
          const r = e.currentTarget.getBoundingClientRect();
          F.showContextMenu(r.left, r.bottom + 4, 'notebook', nb);
        });
        card.addEventListener('dragstart', (e) => {
          dragPayload = { type: 'notebook', id: nb.id };
          e.dataTransfer.effectAllowed = 'move';
        });
        grid.appendChild(card);
      });

      area.appendChild(grid);
    } else {
      // Details List View (Real OS File Manager Table)
      const table = document.createElement('table');
      table.className = 'fm-list-table';
      table.innerHTML = `
        <thead>
          <tr>
            <th>Name</th>
            <th>Type</th>
            <th>Size / Pages</th>
            <th class="hidden sm:table-cell">Paper</th>
            <th class="text-right">Actions</th>
          </tr>
        </thead>
        <tbody></tbody>
      `;
      const tbody = table.querySelector('tbody');

      folders.forEach(folder => {
        const counts = F.countFolderItems(folder.id);
        const tr = document.createElement('tr');
        tr.className = 'fm-list-row';
        tr.draggable = true;
        tr.innerHTML = `
          <td>
            <div class="flex items-center gap-2.5">
              <i data-lucide="folder" class="w-4 h-4 shrink-0" style="color:${folder.color}; fill:${folder.color}44;"></i>
              <span class="font-medium text-[#f5ebd8]">${F.escapeHtml(folder.name)}</span>
            </div>
          </td>
          <td class="opacity-70 text-xs">Folder</td>
          <td class="opacity-70 text-xs">${counts.total} item${counts.total === 1 ? '' : 's'}</td>
          <td class="hidden sm:table-cell opacity-50 text-xs">—</td>
          <td class="text-right">
            <button class="list-more p-1 rounded hover:bg-white/10"><i data-lucide="more-horizontal" class="w-4 h-4"></i></button>
          </td>
        `;
        tr.addEventListener('click', () => F.navigateToFolder(folder.id));
        tr.addEventListener('contextmenu', (e) => { e.preventDefault(); F.showContextMenu(e.clientX, e.clientY, 'folder', folder); });
        tr.querySelector('.list-more').addEventListener('click', (e) => {
          e.stopPropagation();
          const r = e.currentTarget.getBoundingClientRect();
          F.showContextMenu(r.left - 140, r.bottom + 4, 'folder', folder);
        });
        tr.addEventListener('dragstart', () => { dragPayload = { type: 'folder', id: folder.id }; });
        attachDropTarget(tr, folder.id);
        tbody.appendChild(tr);
      });

      notebooks.forEach(nb => {
        const paperLabel = (F.PAPER_STYLES.find(p => p.id === nb.paperStyle) || { name: 'Ruled' }).name;
        const tr = document.createElement('tr');
        tr.className = 'fm-list-row';
        tr.draggable = true;
        tr.innerHTML = `
          <td>
            <div class="flex items-center gap-2.5">
              <span class="w-3.5 h-4 rounded-[3px] shrink-0 border border-white/20" style="background:${nb.coverColor}"></span>
              <span class="font-medium text-[#f5ebd8]">${F.escapeHtml(nb.name)}</span>
            </div>
          </td>
          <td class="opacity-70 text-xs">Notebook</td>
          <td class="opacity-70 text-xs">${nb.pages.length} page${nb.pages.length === 1 ? '' : 's'}</td>
          <td class="hidden sm:table-cell opacity-70 text-xs">${paperLabel}</td>
          <td class="text-right">
            <button class="list-more p-1 rounded hover:bg-white/10"><i data-lucide="more-horizontal" class="w-4 h-4"></i></button>
          </td>
        `;
        tr.addEventListener('click', () => F.openNotebook(nb.id));
        tr.addEventListener('contextmenu', (e) => { e.preventDefault(); F.showContextMenu(e.clientX, e.clientY, 'notebook', nb); });
        tr.querySelector('.list-more').addEventListener('click', (e) => {
          e.stopPropagation();
          const r = e.currentTarget.getBoundingClientRect();
          F.showContextMenu(r.left - 140, r.bottom + 4, 'notebook', nb);
        });
        tr.addEventListener('dragstart', () => { dragPayload = { type: 'notebook', id: nb.id }; });
        tbody.appendChild(tr);
      });

      area.appendChild(table);
    }
  };

  /* Drag & Drop Onto Folders */
  function attachDropTarget(el, targetFolderId) {
    el.addEventListener('dragover', (e) => {
      if (!dragPayload) return;
      if (dragPayload.type === 'folder' && F.isDescendantFolder(targetFolderId, dragPayload.id)) return;
      e.preventDefault();
      el.classList.add('drag-over');
    });
    el.addEventListener('dragleave', () => el.classList.remove('drag-over'));
    el.addEventListener('drop', (e) => {
      e.preventDefault();
      el.classList.remove('drag-over');
      if (!dragPayload) return;

      if (dragPayload.type === 'notebook') {
        const nb = F.getNotebookById(dragPayload.id);
        if (nb && nb.folderId !== targetFolderId) {
          nb.folderId = targetFolderId;
          nb.updatedAt = Date.now();
          F.persistState();
          F.renderAll();
          const destName = targetFolderId ? (F.getFolderById(targetFolderId)?.name || 'Folder') : 'My Library';
          F.showToast(`Moved "${nb.name}" to ${destName}`);
        }
      } else if (dragPayload.type === 'folder') {
        const f = F.getFolderById(dragPayload.id);
        if (f && f.id !== targetFolderId && !F.isDescendantFolder(targetFolderId, f.id)) {
          f.parentId = targetFolderId;
          f.updatedAt = Date.now();
          F.persistState();
          F.renderAll();
          F.showToast(`Moved folder "${f.name}"`);
        }
      }
      dragPayload = null;
    });
  }

  /* Right-Click Context Menu */
  F.showContextMenu = function (x, y, type, item) {
    const menu = document.getElementById('context-menu');
    menu.innerHTML = '';

    const actions = type === 'folder'
      ? [
          { label: 'Open Folder', icon: 'folder-open', fn: () => F.navigateToFolder(item.id) },
          { label: 'New Notebook Here', icon: 'book-plus', fn: () => F.openNotebookModal(null, item.id) },
          { label: 'New Subfolder Here', icon: 'folder-plus', fn: () => F.openFolderModal(null, item.id) },
          { hr: true },
          { label: 'Rename / Color', icon: 'pencil', fn: () => F.openFolderModal(item) },
          { label: 'Delete Folder', icon: 'trash-2', danger: true, fn: () => deleteFolder(item) }
        ]
      : [
          { label: 'Open Notebook', icon: 'book-open', fn: () => F.openNotebook(item.id) },
          { label: 'Open in New Browser Tab', icon: 'external-link', fn: () => F.openNotebookInNewBrowserTab && F.openNotebookInNewBrowserTab(item.id, 0) },
          { label: 'Rename / Move / Cover', icon: 'pencil', fn: () => F.openNotebookModal(item) },
          { label: 'Duplicate Notebook', icon: 'copy', fn: () => duplicateNotebook(item) },
          { hr: true },
          { label: 'Delete Notebook', icon: 'trash-2', danger: true, fn: () => deleteNotebook(item) }
        ];

    actions.forEach(a => {
      if (a.hr) {
        menu.appendChild(document.createElement('hr'));
        return;
      }
      const btn = document.createElement('button');
      if (a.danger) btn.className = 'danger';
      btn.innerHTML = `<i data-lucide="${a.icon}" class="w-3.5 h-3.5"></i><span>${a.label}</span>`;
      btn.addEventListener('click', () => {
        F.hideContextMenu();
        a.fn();
      });
      menu.appendChild(btn);
    });

    menu.classList.remove('hidden');
    if (window.lucide) lucide.createIcons();

    const maxX = window.innerWidth - menu.offsetWidth - 10;
    const maxY = window.innerHeight - menu.offsetHeight - 10;
    menu.style.left = Math.max(8, Math.min(x, maxX)) + 'px';
    menu.style.top = Math.max(8, Math.min(y, maxY)) + 'px';
  };

  F.hideContextMenu = () => document.getElementById('context-menu').classList.add('hidden');

  function duplicateNotebook(nb) {
    const copy = JSON.parse(JSON.stringify(nb));
    copy.id = F.uid();
    copy.name = nb.name + ' (Copy)';
    copy.updatedAt = Date.now();
    copy.pages.forEach(p => { p.id = F.uid(); });
    F.state.notebooks.push(copy);
    F.persistState();
    F.renderAll();
    F.showToast(`Duplicated "${nb.name}"`);
  }

  function deleteNotebook(nb) {
    F.state.notebooks = F.state.notebooks.filter(n => n.id !== nb.id);
    if (F.state.activeNotebookId === nb.id) {
      F.state.activeNotebookId = F.state.notebooks[0] ? F.state.notebooks[0].id : null;
      F.state.currentPageIndex = 0;
      if (!F.state.activeNotebookId) F.state.settings.view = 'explorer';
    }
    F.persistState();
    F.renderAll();
    F.showToast(`Deleted "${nb.name}"`);
  }

  function deleteFolder(folder) {
    const parentId = folder.parentId || null;
    // Move child folders & notebooks safely up to parent folder
    F.state.folders.forEach(f => { if (f.parentId === folder.id) f.parentId = parentId; });
    F.state.notebooks.forEach(n => { if (n.folderId === folder.id) n.folderId = parentId; });
    F.state.folders = F.state.folders.filter(f => f.id !== folder.id);
    if (F.state.currentFolderId === folder.id) F.state.currentFolderId = parentId;
    F.persistState();
    F.renderAll();
    F.showToast(`Deleted folder "${folder.name}" (contents moved up)`);
  }

  /* Modals for Folder & Notebook */
  F.openFolderModal = function (existingFolder = null, defaultParentId = undefined) {
    const parentId = existingFolder ? (existingFolder.parentId || null) : (defaultParentId !== undefined ? defaultParentId : F.state.currentFolderId);
    let selectedColor = existingFolder ? existingFolder.color : F.FOLDER_COLORS[0];

    const folderOptions = [{ id: '', label: 'My Library (Root)' }]
      .concat(F.state.folders
        .filter(f => !existingFolder || (f.id !== existingFolder.id && !F.isDescendantFolder(f.id, existingFolder.id)))
        .map(f => ({ id: f.id, label: F.getFolderPath(f.id).map(x => x.name).join(' / ') })));

    const bodyHtml = `
      <div>
        <label class="block text-xs mb-1.5 opacity-80">Folder Name</label>
        <input id="mf-name" type="text" value="${F.escapeHtml(existingFolder ? existingFolder.name : '')}" placeholder="e.g. Semester 4, Personal, Client Work..."
               class="w-full px-3 py-2 rounded-lg bg-white/5 border border-white/15 text-[#f5ebd8] focus:outline-none focus:border-[#c9a25e]" />
      </div>
      <div>
        <label class="block text-xs mb-1.5 opacity-80">Location (Parent Folder)</label>
        <select id="mf-parent" class="w-full px-3 py-2 rounded-lg bg-[#1d1712] border border-white/15 text-xs text-[#f5ebd8]">
          ${folderOptions.map(o => `<option value="${o.id}" ${(o.id || null) === parentId ? 'selected' : ''}>${F.escapeHtml(o.label)}</option>`).join('')}
        </select>
      </div>
      <div>
        <label class="block text-xs mb-1.5 opacity-80">Folder Color</label>
        <div class="flex items-center gap-2 flex-wrap">
          ${F.FOLDER_COLORS.map(c => `<button type="button" data-c="${c}" class="mf-c w-7 h-7 rounded-full border-2 transition ${c === selectedColor ? 'border-white scale-110' : 'border-transparent'}" style="background:${c}"></button>`).join('')}
        </div>
      </div>
    `;

    F.openModal(existingFolder ? 'Edit Folder' : 'Create New Folder', bodyHtml, [
      { label: 'Cancel', className: 'px-3.5 py-1.5 rounded-lg text-xs bg-white/5 hover:bg-white/10 transition', onClick: F.closeModal },
      {
        label: existingFolder ? 'Save Folder' : 'Create Folder',
        className: 'px-4 py-1.5 rounded-lg text-xs font-semibold bg-[#c9a25e] hover:bg-[#d8b26e] text-[#1f1913] transition',
        onClick: () => {
          const name = document.getElementById('mf-name').value.trim();
          if (!name) return F.showToast('Please enter a folder name');
          const chosenParent = document.getElementById('mf-parent').value || null;
          if (existingFolder) {
            existingFolder.name = name;
            existingFolder.color = selectedColor;
            existingFolder.parentId = chosenParent;
            existingFolder.updatedAt = Date.now();
            F.showToast('Folder updated');
          } else {
            F.state.folders.push({ id: F.uid(), parentId: chosenParent, name, color: selectedColor, expanded: true, updatedAt: Date.now() });
            F.showToast(`Created folder "${name}"`);
          }
          F.persistState();
          F.closeModal();
          F.renderAll();
        }
      }
    ]);

    document.querySelectorAll('.mf-c').forEach(btn => {
      btn.addEventListener('click', () => {
        selectedColor = btn.dataset.c;
        document.querySelectorAll('.mf-c').forEach(b => b.classList.remove('border-white', 'scale-110'));
        btn.classList.add('border-white', 'scale-110');
      });
    });
  };

  F.openNotebookModal = function (existingNb = null, defaultFolderId = undefined) {
    const folderId = existingNb ? (existingNb.folderId || null) : (defaultFolderId !== undefined ? defaultFolderId : F.state.currentFolderId);
    let selectedCover = existingNb ? existingNb.coverColor : F.COVER_COLORS[Math.floor(Math.random() * F.COVER_COLORS.length)].hex;
    const selectedTint = existingNb ? existingNb.paperTint : 'cream';
    const selectedStyle = existingNb ? existingNb.paperStyle : 'ruled';

    const folderOptions = [{ id: '', label: 'My Library (Root)' }]
      .concat(F.state.folders.map(f => ({ id: f.id, label: F.getFolderPath(f.id).map(x => x.name).join(' / ') })));

    const bodyHtml = `
      <div>
        <label class="block text-xs mb-1.5 opacity-80">Notebook Name</label>
        <input id="mnb-name" type="text" value="${F.escapeHtml(existingNb ? existingNb.name : '')}" placeholder="e.g. Organic Chemistry, Daily Diary..."
               class="w-full px-3 py-2 rounded-lg bg-white/5 border border-white/15 text-[#f5ebd8] focus:outline-none focus:border-[#c9a25e]" />
      </div>
      <div>
        <label class="block text-xs mb-1.5 opacity-80">Save Inside Folder</label>
        <select id="mnb-folder" class="w-full px-3 py-2 rounded-lg bg-[#1d1712] border border-white/15 text-xs text-[#f5ebd8]">
          ${folderOptions.map(o => `<option value="${o.id}" ${(o.id || null) === folderId ? 'selected' : ''}>${F.escapeHtml(o.label)}</option>`).join('')}
        </select>
      </div>
      <div>
        <label class="block text-xs mb-1.5 opacity-80">Cover Color</label>
        <div class="grid grid-cols-5 gap-2">
          ${F.COVER_COLORS.map(c => `<button type="button" data-c="${c.hex}" class="mnb-c h-7 rounded-md border-2 transition ${c.hex === selectedCover ? 'border-[#f5db9f] scale-105' : 'border-white/15'}" style="background:${c.hex}" title="${c.name}"></button>`).join('')}
        </div>
      </div>
      <div class="grid grid-cols-2 gap-3">
        <div>
          <label class="block text-xs mb-1.5 opacity-80">Eye-Comfort Paper</label>
          <select id="mnb-tint" class="w-full px-2.5 py-2 rounded-lg bg-[#1d1712] border border-white/15 text-xs text-[#f5ebd8]">
            ${F.PAPER_TINTS.map(t => `<option value="${t.id}" ${t.id === selectedTint ? 'selected' : ''}>${t.name}</option>`).join('')}
          </select>
        </div>
        <div>
          <label class="block text-xs mb-1.5 opacity-80">Paper Lines</label>
          <select id="mnb-style" class="w-full px-2.5 py-2 rounded-lg bg-[#1d1712] border border-white/15 text-xs text-[#f5ebd8]">
            ${F.PAPER_STYLES.map(s => `<option value="${s.id}" ${s.id === selectedStyle ? 'selected' : ''}>${s.name}</option>`).join('')}
          </select>
        </div>
      </div>
    `;

    F.openModal(existingNb ? 'Edit Notebook' : 'Create New Notebook', bodyHtml, [
      { label: 'Cancel', className: 'px-3.5 py-1.5 rounded-lg text-xs bg-white/5 hover:bg-white/10 transition', onClick: F.closeModal },
      {
        label: existingNb ? 'Save Changes' : 'Create & Open',
        className: 'px-4 py-1.5 rounded-lg text-xs font-semibold bg-[#c9a25e] hover:bg-[#d8b26e] text-[#1f1913] transition',
        onClick: () => {
          const name = document.getElementById('mnb-name').value.trim();
          if (!name) return F.showToast('Please enter a notebook name');
          const targetFolder = document.getElementById('mnb-folder').value || null;
          const tint = document.getElementById('mnb-tint').value;
          const style = document.getElementById('mnb-style').value;

          if (existingNb) {
            existingNb.name = name;
            existingNb.folderId = targetFolder;
            existingNb.coverColor = selectedCover;
            existingNb.paperTint = tint;
            existingNb.paperStyle = style;
            existingNb.updatedAt = Date.now();
            F.showToast('Notebook updated');
          } else {
            const newNb = {
              id: F.uid(),
              folderId: targetFolder,
              name,
              coverColor: selectedCover,
              paperTint: tint,
              paperStyle: style,
              binding: 'stitched',
              font: "'Lora', Georgia, serif",
              updatedAt: Date.now(),
              pages: [F.createBlankPage(name), F.createBlankPage()]
            };
            F.state.notebooks.push(newNb);
            F.state.activeNotebookId = newNb.id;
            F.state.currentPageIndex = 0;
            F.state.settings.view = 'notebook';
            F.showToast(`Created "${name}"`);
          }
          F.persistState();
          F.closeModal();
          F.renderAll();
        }
      }
    ]);

    document.querySelectorAll('.mnb-c').forEach(btn => {
      btn.addEventListener('click', () => {
        selectedCover = btn.dataset.c;
        document.querySelectorAll('.mnb-c').forEach(b => b.classList.remove('border-[#f5db9f]', 'scale-105'));
        btn.classList.add('border-[#f5db9f]', 'scale-105');
      });
    });
  };
})(window.Folio);
