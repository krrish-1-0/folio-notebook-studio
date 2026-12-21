/* Folio Studio — Cloudflare Backend Auto-Save & Cross-Device Sync */
window.Folio = window.Folio || {};

(function (F) {
  'use strict';

  const CLOUD_CFG_KEY = 'folio_studio_cloud_cfg_v1';
  const DEFAULT_WORKSPACE = 'default';

  const channel = ('BroadcastChannel' in window) ? new BroadcastChannel('folio_studio_sync') : null;
  let syncTimer = null;
  let isSyncing = false;
  let pendingSync = false;

  F.cloudConfig = (function loadCloudConfig() {
    try {
      const saved = JSON.parse(localStorage.getItem(CLOUD_CFG_KEY) || '{}');
      return {
        apiUrl: (saved.apiUrl || window.FOLIO_CLOUD_URL || '').replace(/\/+$/, ''),
        workspaceId: (saved.workspaceId || new URLSearchParams(window.location.search).get('ws') || DEFAULT_WORKSPACE).trim() || DEFAULT_WORKSPACE,
        autoSync: saved.autoSync !== false
      };
    } catch (e) {
      return { apiUrl: '', workspaceId: DEFAULT_WORKSPACE, autoSync: true };
    }
  })();

  function saveCloudConfig() {
    try {
      localStorage.setItem(CLOUD_CFG_KEY, JSON.stringify(F.cloudConfig));
    } catch (e) { /* ignore */ }
  }

  function setSyncBadge(status, label) {
    const els = [
      document.getElementById('save-indicator'),
      document.getElementById('cloud-sync-pill')
    ];
    els.forEach(el => {
      if (!el) return;
      let dot = 'bg-emerald-400';
      if (status === 'syncing') dot = 'bg-amber-300 animate-pulse';
      if (status === 'offline') dot = 'bg-sky-400';
      if (status === 'error') dot = 'bg-rose-400';
      el.innerHTML = `<span class="w-1.5 h-1.5 rounded-full ${dot}"></span> <span>${F.escapeHtml(label)}</span>`;
    });
  }

  F.cloudPullState = async function (silent = true) {
    if (!F.cloudConfig.apiUrl) {
      if (!silent) F.showToast('Cloud URL not set — saved locally');
      setSyncBadge('offline', 'Local Auto-Save');
      return false;
    }
    try {
      setSyncBadge('syncing', 'Syncing...');
      const url = `${F.cloudConfig.apiUrl}/api/state?workspace=${encodeURIComponent(F.cloudConfig.workspaceId)}`;
      const res = await fetch(url, { method: 'GET', headers: { 'Accept': 'application/json' } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (data && data.state && Array.isArray(data.state.folders) && Array.isArray(data.state.notebooks)) {
        const localTs = F.state && F.state._updatedAt ? F.state._updatedAt : 0;
        const remoteTs = data.updatedAt || data.state._updatedAt || 0;
        if (!silent || remoteTs >= localTs) {
          const keepView = F.state && F.state.settings ? F.state.settings.view : 'explorer';
          const keepNb = F.state ? F.state.activeNotebookId : null;
          F.state = data.state;
          F.state._updatedAt = remoteTs;
          // Preserve active URL notebook if opened in a dedicated tab
          const params = new URLSearchParams(window.location.search);
          if (params.get('notebook')) {
            F.state.activeNotebookId = params.get('notebook');
            F.state.settings.view = 'notebook';
          } else if (silent && keepNb) {
            F.state.activeNotebookId = keepNb;
            F.state.settings.view = keepView;
          }
          try {
            localStorage.setItem('folio_studio_project_v2', JSON.stringify(F.state));
          } catch (e) { /* ignore */ }
          F.renderAll();
          if (!silent) F.showToast('Loaded latest notebooks from Cloudflare');
        }
      }
      setSyncBadge('synced', 'Cloud Synced');
      return true;
    } catch (e) {
      setSyncBadge('error', 'Saved Locally');
      if (!silent) F.showToast('Cloud sync failed — using local copy');
      return false;
    }
  };

  F.cloudPushState = async function () {
    if (!F.cloudConfig.apiUrl || !F.cloudConfig.autoSync) {
      setSyncBadge('offline', 'Saved Locally');
      return;
    }
    if (isSyncing) {
      pendingSync = true;
      return;
    }
    isSyncing = true;
    setSyncBadge('syncing', 'Saving to Cloud...');
    try {
      const payload = {
        workspace: F.cloudConfig.workspaceId,
        updatedAt: F.state._updatedAt || Date.now(),
        state: F.state
      };
      const url = `${F.cloudConfig.apiUrl}/api/state?workspace=${encodeURIComponent(F.cloudConfig.workspaceId)}`;
      const res = await fetch(url, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setSyncBadge('synced', 'Cloud Synced');
    } catch (e) {
      setSyncBadge('error', 'Saved Locally');
    } finally {
      isSyncing = false;
      if (pendingSync) {
        pendingSync = false;
        F.cloudPushState();
      }
    }
  };

  F.scheduleCloudPush = function () {
    if (!F.cloudConfig.apiUrl || !F.cloudConfig.autoSync) return;
    clearTimeout(syncTimer);
    syncTimer = setTimeout(F.cloudPushState, 700);
  };

  F.broadcastStateUpdate = function () {
    if (channel) {
      try {
        channel.postMessage({ type: 'state-updated', updatedAt: F.state._updatedAt || Date.now() });
      } catch (e) { /* ignore */ }
    }
  };

  if (channel) {
    channel.addEventListener('message', (evt) => {
      if (evt.data && evt.data.type === 'state-updated') {
        try {
          const raw = localStorage.getItem('folio_studio_project_v2');
          if (!raw) return;
          const parsed = JSON.parse(raw);
          if (parsed && Array.isArray(parsed.folders) && Array.isArray(parsed.notebooks)) {
            const curView = F.state.settings.view;
            const curNb = F.state.activeNotebookId;
            const curPage = F.state.currentPageIndex;
            F.state = parsed;
            F.state.settings.view = curView;
            if (curNb && F.state.notebooks.some(n => n.id === curNb)) {
              F.state.activeNotebookId = curNb;
              F.state.currentPageIndex = curPage;
            }
            if (F.renderTabs) F.renderTabs();
            if (F.renderSidebarTree) F.renderSidebarTree();
            if (F.state.settings.view === 'explorer' && F.renderFileManager) F.renderFileManager();
          }
        } catch (e) { /* ignore */ }
      }
    });
  }

  F.openCloudSyncModal = function () {
    const shareUrl = new URL(window.location.href);
    shareUrl.searchParams.set('ws', F.cloudConfig.workspaceId);

    const html = `
      <div class="space-y-4 text-xs text-[#e5dac9]">
        <p class="opacity-80 leading-relaxed">
          Connect your <b>Cloudflare Worker</b> backend URL so every notebook auto-saves to the internet and can be opened on <b>any device</b> using the same Workspace ID.
        </p>
        <div>
          <label class="block text-[11px] uppercase tracking-wider opacity-70 mb-1">Cloudflare Worker API URL</label>
          <input id="cloud-api-url" type="text" value="${F.escapeHtml(F.cloudConfig.apiUrl)}"
                 placeholder="https://folio-backend.your-name.workers.dev"
                 class="w-full px-3 py-2 rounded-lg bg-black/30 border border-white/15 text-[#f5ebd8] focus:outline-none focus:border-[#c9a25e]" />
        </div>
        <div>
          <label class="block text-[11px] uppercase tracking-wider opacity-70 mb-1">Workspace ID (Access from any device)</label>
          <input id="cloud-workspace-id" type="text" value="${F.escapeHtml(F.cloudConfig.workspaceId)}"
                 placeholder="my-notebooks"
                 class="w-full px-3 py-2 rounded-lg bg-black/30 border border-white/15 text-[#f5ebd8] focus:outline-none focus:border-[#c9a25e]" />
        </div>
        <label class="flex items-center gap-2 cursor-pointer">
          <input id="cloud-auto-sync" type="checkbox" ${F.cloudConfig.autoSync ? 'checked' : ''} class="accent-[#c9a25e]" />
          <span>Auto-save every change to Cloudflare automatically</span>
        </label>
        <div class="p-2.5 rounded-lg bg-black/25 border border-white/10">
          <div class="text-[11px] opacity-70 mb-1">Cross-Device Link:</div>
          <div class="flex items-center gap-2">
            <code class="flex-1 truncate text-[11px] text-[#f2d69b]">${F.escapeHtml(shareUrl.toString())}</code>
            <button id="btn-copy-ws-link" type="button" class="px-2 py-1 rounded bg-white/10 hover:bg-white/20 text-[11px]">Copy</button>
          </div>
        </div>
      </div>
    `;

    F.openModal('Cloud Auto-Save & Sync (Cloudflare)', html, [
      {
        label: 'Pull from Cloud',
        className: 'px-3 py-1.5 rounded-lg text-xs bg-white/10 hover:bg-white/20 text-[#f3ead8] transition',
        onClick: async () => {
          F.cloudConfig.apiUrl = document.getElementById('cloud-api-url').value.trim().replace(/\/+$/, '');
          F.cloudConfig.workspaceId = document.getElementById('cloud-workspace-id').value.trim() || DEFAULT_WORKSPACE;
          F.cloudConfig.autoSync = document.getElementById('cloud-auto-sync').checked;
          saveCloudConfig();
          await F.cloudPullState(false);
          F.closeModal();
        }
      },
      {
        label: 'Save & Sync Now',
        className: 'px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-[#c9a25e] hover:bg-[#d8b26e] text-[#1f1913] transition',
        onClick: async () => {
          F.cloudConfig.apiUrl = document.getElementById('cloud-api-url').value.trim().replace(/\/+$/, '');
          F.cloudConfig.workspaceId = document.getElementById('cloud-workspace-id').value.trim() || DEFAULT_WORKSPACE;
          F.cloudConfig.autoSync = document.getElementById('cloud-auto-sync').checked;
          saveCloudConfig();
          await F.cloudPushState();
          F.showToast(F.cloudConfig.apiUrl ? 'Cloudflare sync enabled & saved' : 'Saved locally (no Cloud URL set)');
          F.closeModal();
        }
      }
    ]);

    setTimeout(() => {
      const copyBtn = document.getElementById('btn-copy-ws-link');
      if (copyBtn) {
        copyBtn.addEventListener('click', () => {
          navigator.clipboard?.writeText(shareUrl.toString()).then(() => {
            F.showToast('Workspace link copied!');
          });
        });
      }
    }, 30);
  };
})(window.Folio);
