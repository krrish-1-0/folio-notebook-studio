import { useCallback, useEffect, useRef, useState } from 'react';
import { CLOUD_WORKER_URL, FolioState, Notebook, Page, Stroke, SyncStatus } from '../types';

const STORAGE_KEY = 'folio_studio_v2_state';
const WS_KEY = 'folio_studio_v2_ws';

const uid = () => 'id_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
const today = () => new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });

export function createBlankPage(title = ''): Page {
  return { id: uid(), title, date: today(), content: '', strokes: [] };
}

function createDefaultState(): FolioState {
  const f1 = uid();
  const f2 = uid();
  const nb1 = uid();
  const nb2 = uid();
  return {
    _updatedAt: Date.now(),
    activeNotebookId: nb1,
    currentPageIndex: 0,
    folders: [
      { id: f1, parentId: null, name: 'Personal Journals', color: '#d4a857', updatedAt: Date.now() },
      { id: f2, parentId: null, name: 'Study & Sketch', color: '#5d9b79', updatedAt: Date.now() }
    ],
    notebooks: [
      {
        id: nb1,
        folderId: f1,
        name: 'Daily Reflections',
        coverColor: '#2f5241',
        paperTint: 'cream',
        paperStyle: 'ruled',
        updatedAt: Date.now(),
        pages: [
          {
            id: uid(),
            title: 'Welcome to Folio Studio v2',
            date: today(),
            content:
              'Built with React + TypeScript + Vite + Tailwind CSS.\n\n• Switch to Pen, Highlighter, Line, Rectangle, Circle, or Arrow to draw directly on this page.\n• Works smoothly on phones with full touch-action precision.\n• Open any notebook in a new tab using the ↗ button.\n• Everything auto-saves directly to your Cloudflare D1 database!',
            strokes: []
          },
          createBlankPage('Quick Notes & Sketches')
        ]
      },
      {
        id: nb2,
        folderId: f2,
        name: 'Idea Sketchpad',
        coverColor: '#2d3f63',
        paperTint: 'sage',
        paperStyle: 'dots',
        updatedAt: Date.now(),
        pages: [createBlankPage('Diagram Canvas')]
      }
    ]
  };
}

function normalizeRemoteState(raw: any): FolioState | null {
  if (!raw || !Array.isArray(raw.notebooks) || !raw.notebooks.length) return null;
  const notebooks: Notebook[] = raw.notebooks.map((nb: any) => ({
    id: nb.id || uid(),
    folderId: nb.folderId || null,
    name: nb.name || 'Untitled Notebook',
    coverColor: nb.coverColor || '#2f5241',
    paperTint: ['cream', 'sage', 'sepia', 'midnight'].includes(nb.paperTint) ? nb.paperTint : 'cream',
    paperStyle: ['ruled', 'dots', 'grid', 'blank'].includes(nb.paperStyle) ? nb.paperStyle : 'ruled',
    updatedAt: nb.updatedAt || Date.now(),
    pages: Array.isArray(nb.pages) && nb.pages.length
      ? nb.pages.map((p: any) => ({
          id: p.id || uid(),
          title: p.title || '',
          date: p.date || today(),
          content:
            typeof p.content === 'string'
              ? p.content
              : Array.isArray(p.blocks)
              ? p.blocks
                  .map((b: any) => String(b.html || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim())
                  .filter(Boolean)
                  .join('\n\n')
              : '',
          strokes: Array.isArray(p.strokes) ? p.strokes : []
        }))
      : [createBlankPage()]
  }));
  const params = new URLSearchParams(window.location.search);
  const urlNb = params.get('notebook');
  const activeNotebookId =
    urlNb && notebooks.some((n) => n.id === urlNb)
      ? urlNb
      : notebooks.some((n) => n.id === raw.activeNotebookId)
      ? raw.activeNotebookId
      : notebooks[0].id;
  return {
    _updatedAt: raw._updatedAt || Date.now(),
    folders: Array.isArray(raw.folders) ? raw.folders : [],
    notebooks,
    activeNotebookId,
    currentPageIndex: Math.max(0, Number(raw.currentPageIndex) || 0)
  };
}

export function useFolioStore() {
  const [workspaceId, setWorkspaceId] = useState<string>(() => {
    const params = new URLSearchParams(window.location.search);
    return (params.get('ws') || localStorage.getItem(WS_KEY) || 'default').trim() || 'default';
  });

  const [state, setState] = useState<FolioState>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const norm = normalizeRemoteState(JSON.parse(saved));
        if (norm) return norm;
      }
    } catch {
      /* fallback */
    }
    return createDefaultState();
  });

  const [openTabs, setOpenTabs] = useState<string[]>(() => {
    const params = new URLSearchParams(window.location.search);
    const nb = params.get('notebook');
    return nb ? [nb] : [state.activeNotebookId];
  });

  const [syncStatus, setSyncStatus] = useState<SyncStatus>('local');
  const saveTimer = useRef<number | null>(null);
  const channelRef = useRef<BroadcastChannel | null>(null);

  const pushToCloud = useCallback(
    async (next: FolioState, ws: string) => {
      try {
        setSyncStatus('syncing');
        const res = await fetch(`${CLOUD_WORKER_URL}/api/state?workspace=${encodeURIComponent(ws)}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ workspace: ws, updatedAt: next._updatedAt, state: next })
        });
        setSyncStatus(res.ok ? 'synced' : 'error');
      } catch {
        setSyncStatus('local');
      }
    },
    []
  );

  const pullFromCloud = useCallback(async (ws: string) => {
    try {
      setSyncStatus('syncing');
      const res = await fetch(`${CLOUD_WORKER_URL}/api/state?workspace=${encodeURIComponent(ws)}`);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      const norm = normalizeRemoteState(data?.state);
      if (norm) {
        setState(norm);
        setOpenTabs((prev) => Array.from(new Set([...prev.filter((id) => norm.notebooks.some((n) => n.id === id)), norm.activeNotebookId])));
        localStorage.setItem(STORAGE_KEY, JSON.stringify(norm));
      }
      setSyncStatus('synced');
    } catch {
      setSyncStatus('local');
    }
  }, []);

  useEffect(() => {
    localStorage.setItem(WS_KEY, workspaceId);
    pullFromCloud(workspaceId);
  }, [workspaceId, pullFromCloud]);

  useEffect(() => {
    if (!('BroadcastChannel' in window)) return;
    const ch = new BroadcastChannel('folio_studio_v2_sync');
    channelRef.current = ch;
    ch.onmessage = (e) => {
      if (e.data?.type === 'updated') {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return;
        const norm = normalizeRemoteState(JSON.parse(raw));
        if (norm) setState(norm);
      }
    };
    return () => ch.close();
  }, []);

  const updateState = useCallback(
    (updater: (prev: FolioState) => FolioState) => {
      setState((prev) => {
        const next = { ...updater(prev), _updatedAt: Date.now() };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        channelRef.current?.postMessage({ type: 'updated' });
        if (saveTimer.current) window.clearTimeout(saveTimer.current);
        saveTimer.current = window.setTimeout(() => pushToCloud(next, workspaceId), 650);
        return next;
      });
    },
    [pushToCloud, workspaceId]
  );

  const openNotebook = useCallback(
    (nbId: string) => {
      setOpenTabs((prev) => (prev.includes(nbId) ? prev : [...prev.slice(-9), nbId]));
      updateState((prev) => ({ ...prev, activeNotebookId: nbId, currentPageIndex: 0 }));
    },
    [updateState]
  );

  const closeTab = useCallback(
    (nbId: string) => {
      setOpenTabs((prev) => {
        if (prev.length <= 1) return prev;
        const next = prev.filter((id) => id !== nbId);
        if (state.activeNotebookId === nbId && next[0]) {
          updateState((s) => ({ ...s, activeNotebookId: next[0], currentPageIndex: 0 }));
        }
        return next;
      });
    },
    [state.activeNotebookId, updateState]
  );

  const createNotebook = useCallback(
    (name: string, folderId: string | null = null) => {
      const nb: Notebook = {
        id: uid(),
        folderId,
        name: name.trim() || 'Untitled Notebook',
        coverColor: ['#2f5241', '#2d3f63', '#944334', '#63324f', '#255259'][Math.floor(Math.random() * 5)],
        paperTint: 'cream',
        paperStyle: 'ruled',
        updatedAt: Date.now(),
        pages: [createBlankPage('Page 1')]
      };
      setOpenTabs((prev) => [...prev.slice(-9), nb.id]);
      updateState((prev) => ({
        ...prev,
        notebooks: [nb, ...prev.notebooks],
        activeNotebookId: nb.id,
        currentPageIndex: 0
      }));
    },
    [updateState]
  );

  const deleteNotebook = useCallback(
    (nbId: string) => {
      updateState((prev) => {
        const remaining = prev.notebooks.filter((n) => n.id !== nbId);
        if (!remaining.length) return prev;
        const nextActive = prev.activeNotebookId === nbId ? remaining[0].id : prev.activeNotebookId;
        return { ...prev, notebooks: remaining, activeNotebookId: nextActive, currentPageIndex: 0 };
      });
      setOpenTabs((prev) => prev.filter((id) => id !== nbId));
    },
    [updateState]
  );

  const createFolder = useCallback(
    (name: string) => {
      updateState((prev) => ({
        ...prev,
        folders: [
          ...prev.folders,
          { id: uid(), parentId: null, name: name.trim() || 'New Folder', color: '#d4a857', updatedAt: Date.now() }
        ]
      }));
    },
    [updateState]
  );

  const deleteFolder = useCallback(
    (folderId: string) => {
      updateState((prev) => ({
        ...prev,
        folders: prev.folders.filter((f) => f.id !== folderId),
        notebooks: prev.notebooks.map((n) => (n.folderId === folderId ? { ...n, folderId: null } : n))
      }));
    },
    [updateState]
  );

  const updateCurrentPage = useCallback(
    (patch: Partial<Page>) => {
      updateState((prev) => ({
        ...prev,
        notebooks: prev.notebooks.map((nb) => {
          if (nb.id !== prev.activeNotebookId) return nb;
          const pages = [...nb.pages];
          const idx = Math.min(prev.currentPageIndex, pages.length - 1);
          pages[idx] = { ...pages[idx], ...patch };
          return { ...nb, pages, updatedAt: Date.now() };
        })
      }));
    },
    [updateState]
  );

  const updateNotebookMeta = useCallback(
    (patch: Partial<Notebook>) => {
      updateState((prev) => ({
        ...prev,
        notebooks: prev.notebooks.map((nb) =>
          nb.id === prev.activeNotebookId ? { ...nb, ...patch, updatedAt: Date.now() } : nb
        )
      }));
    },
    [updateState]
  );

  const addPage = useCallback(() => {
    updateState((prev) => ({
      ...prev,
      notebooks: prev.notebooks.map((nb) =>
        nb.id === prev.activeNotebookId
          ? { ...nb, pages: [...nb.pages, createBlankPage(`Page ${nb.pages.length + 1}`)], updatedAt: Date.now() }
          : nb
      ),
      currentPageIndex:
        (prev.notebooks.find((n) => n.id === prev.activeNotebookId)?.pages.length || 1)
    }));
  }, [updateState]);

  const setPageIndex = useCallback(
    (idx: number) => updateState((prev) => ({ ...prev, currentPageIndex: Math.max(0, idx) })),
    [updateState]
  );

  const setStrokes = useCallback((strokes: Stroke[]) => updateCurrentPage({ strokes }), [updateCurrentPage]);

  const activeNotebook = state.notebooks.find((n) => n.id === state.activeNotebookId) || state.notebooks[0];
  const activePage = activeNotebook?.pages[Math.min(state.currentPageIndex, activeNotebook.pages.length - 1)] || createBlankPage();

  return {
    state,
    activeNotebook,
    activePage,
    openTabs,
    syncStatus,
    workspaceId,
    setWorkspaceId,
    pullFromCloud,
    openNotebook,
    closeTab,
    createNotebook,
    deleteNotebook,
    createFolder,
    deleteFolder,
    updateCurrentPage,
    updateNotebookMeta,
    addPage,
    setPageIndex,
    setStrokes
  };
}
