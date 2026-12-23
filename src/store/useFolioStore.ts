import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BindingStyle,
  CLOUD_WORKER_URL,
  FolioState,
  Notebook,
  Page,
  PaperStyle,
  PaperTint,
  Stroke,
  SyncStatus
} from '../types';

const STORAGE_KEY = 'folio_studio_v2_state';
const WS_KEY = 'folio_studio_v2_ws';

const VALID_TINTS: PaperTint[] = ['cream', 'sage', 'sepia', 'blush', 'sky', 'midnight'];
const VALID_STYLES: PaperStyle[] = ['ruled', 'wide', 'dots', 'grid', 'blank'];

const uid = () => 'id_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
const today = () => new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });

export function createBlankPage(title = ''): Page {
  return { id: uid(), title, date: today(), bookmarked: false, content: '', strokes: [] };
}

function createDefaultState(): FolioState {
  const f1 = uid();
  const f2 = uid();
  const nb1 = uid();
  const nb2 = uid();
  const nb3 = uid();
  return {
    _updatedAt: Date.now(),
    activeNotebookId: nb1,
    currentPageIndex: 0,
    spreadMode: typeof window !== 'undefined' ? window.innerWidth >= 1024 : true,
    soundEnabled: true,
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
        binding: 'stitched',
        font: "'Lora', Georgia, serif",
        updatedAt: Date.now(),
        pages: [
          {
            id: uid(),
            title: 'Welcome to Folio Studio',
            date: today(),
            bookmarked: true,
            content:
              'A real hardcover notebook with modern cloud power.\n\n• Write directly on lined, wide-ruled, dot-grid, graph, or blank paper.\n• Switch to Pen, Highlighter, Line, Box, Oval, or Arrow to sketch smoothly on phone or desktop.\n• Tap the crimson ribbon at the top-right to bookmark any page.\n• Open any notebook in a new tab using ↗, and paste tables/lists to auto-arrange.\n• Every change auto-saves directly to Cloudflare D1.',
            strokes: []
          },
          {
            id: uid(),
            title: 'Goals & Notes',
            date: today(),
            bookmarked: false,
            content:
              '• Try toggling Spread / Single mode in the toolbar.\n• Open Notebook Settings (⚙) to switch between Stitched & Spiral binding, cover colors, and handwriting fonts.\n• Paste a URL like github.com/krrish-1-0 and tap Links to open it inline.',
            strokes: []
          }
        ]
      },
      {
        id: nb2,
        folderId: f2,
        name: 'Idea Sketchpad',
        coverColor: '#2d3f63',
        paperTint: 'sage',
        paperStyle: 'dots',
        binding: 'spiral',
        font: "'Caveat', cursive",
        updatedAt: Date.now() - 5000,
        pages: [createBlankPage('Sketches & Diagrams'), createBlankPage()]
      },
      {
        id: nb3,
        folderId: f2,
        name: 'Study Notes',
        coverColor: '#63324f',
        paperTint: 'midnight',
        paperStyle: 'grid',
        binding: 'spiral',
        font: "'Inter', system-ui, sans-serif",
        updatedAt: Date.now() - 10000,
        pages: [createBlankPage('Chapter 01'), createBlankPage()]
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
    paperTint: VALID_TINTS.includes(nb.paperTint) ? nb.paperTint : 'cream',
    paperStyle: VALID_STYLES.includes(nb.paperStyle) ? nb.paperStyle : 'ruled',
    binding: nb.binding === 'spiral' ? 'spiral' : 'stitched',
    font: typeof nb.font === 'string' && nb.font.trim() ? nb.font : "'Lora', Georgia, serif",
    updatedAt: nb.updatedAt || Date.now(),
    pages:
      Array.isArray(nb.pages) && nb.pages.length
        ? nb.pages.map((p: any) => ({
            id: p.id || uid(),
            title: p.title || '',
            date: p.date || today(),
            bookmarked: !!p.bookmarked,
            content:
              typeof p.content === 'string'
                ? p.content
                : Array.isArray(p.blocks)
                ? p.blocks
                    .map((b: any) =>
                      String(b.html || '')
                        .replace(/<[^>]+>/g, ' ')
                        .replace(/\s+/g, ' ')
                        .trim()
                    )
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
    currentPageIndex: Math.max(0, Number(raw.currentPageIndex) || 0),
    spreadMode:
      typeof raw.spreadMode === 'boolean'
        ? raw.spreadMode
        : typeof window !== 'undefined'
        ? window.innerWidth >= 1024
        : true,
    soundEnabled: typeof raw.soundEnabled === 'boolean' ? raw.soundEnabled : true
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

  const pushToCloud = useCallback(async (next: FolioState, ws: string) => {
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
  }, []);

  const pullFromCloud = useCallback(async (ws: string) => {
    try {
      setSyncStatus('syncing');
      const res = await fetch(`${CLOUD_WORKER_URL}/api/state?workspace=${encodeURIComponent(ws)}`);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      const norm = normalizeRemoteState(data?.state);
      if (norm) {
        setState(norm);
        setOpenTabs((prev) =>
          Array.from(
            new Set([...prev.filter((id) => norm.notebooks.some((n) => n.id === id)), norm.activeNotebookId])
          )
        );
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
    (nbId: string, pageIdx = 0) => {
      setOpenTabs((prev) => (prev.includes(nbId) ? prev : [...prev.slice(-9), nbId]));
      updateState((prev) => ({ ...prev, activeNotebookId: nbId, currentPageIndex: Math.max(0, pageIdx) }));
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
    (name: string, folderId: string | null = null, binding: BindingStyle = 'stitched') => {
      const nb: Notebook = {
        id: uid(),
        folderId,
        name: name.trim() || 'Untitled Notebook',
        coverColor: ['#2f5241', '#2d3f63', '#944334', '#63324f', '#255259'][Math.floor(Math.random() * 5)],
        paperTint: 'cream',
        paperStyle: 'ruled',
        binding,
        font: "'Lora', Georgia, serif",
        updatedAt: Date.now(),
        pages: [createBlankPage('Page 1'), createBlankPage()]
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
    (name: string, parentId: string | null = null, color?: string) => {
      const palette = ['#d4a857', '#5d9b79', '#d1735a', '#6b8ec2', '#b074a8', '#52a3a3', '#c9884c', '#8a9a5b'];
      updateState((prev) => ({
        ...prev,
        folders: [
          ...prev.folders,
          {
            id: uid(),
            parentId,
            name: name.trim() || 'New Folder',
            color: color || palette[prev.folders.length % palette.length],
            updatedAt: Date.now()
          }
        ]
      }));
    },
    [updateState]
  );

  const updateFolder = useCallback(
    (folderId: string, patch: Partial<Pick<FolioState['folders'][number], 'name' | 'color' | 'parentId'>>) => {
      updateState((prev) => ({
        ...prev,
        folders: prev.folders.map((f) => (f.id === folderId ? { ...f, ...patch, updatedAt: Date.now() } : f))
      }));
    },
    [updateState]
  );

  const deleteFolder = useCallback(
    (folderId: string) => {
      updateState((prev) => {
        const target = prev.folders.find((f) => f.id === folderId);
        const fallbackParent = target ? target.parentId : null;
        return {
          ...prev,
          folders: prev.folders
            .filter((f) => f.id !== folderId)
            .map((f) => (f.parentId === folderId ? { ...f, parentId: fallbackParent } : f)),
          notebooks: prev.notebooks.map((n) => (n.folderId === folderId ? { ...n, folderId: fallbackParent } : n))
        };
      });
    },
    [updateState]
  );

  const duplicateNotebook = useCallback(
    (nbId: string) => {
      updateState((prev) => {
        const orig = prev.notebooks.find((n) => n.id === nbId);
        if (!orig) return prev;
        const copy: Notebook = {
          ...JSON.parse(JSON.stringify(orig)),
          id: uid(),
          name: `${orig.name} (Copy)`,
          updatedAt: Date.now(),
          pages: orig.pages.map((p) => ({ ...JSON.parse(JSON.stringify(p)), id: uid() }))
        };
        return {
          ...prev,
          notebooks: [copy, ...prev.notebooks]
        };
      });
    },
    [updateState]
  );

  const moveNotebookToFolder = useCallback(
    (nbId: string, folderId: string | null) => {
      updateState((prev) => ({
        ...prev,
        notebooks: prev.notebooks.map((n) =>
          n.id === nbId ? { ...n, folderId, updatedAt: Date.now() } : n
        )
      }));
    },
    [updateState]
  );

  const replaceAllState = useCallback(
    (raw: any): boolean => {
      const norm = normalizeRemoteState(raw);
      if (!norm) return false;
      updateState(() => norm);
      setOpenTabs([norm.activeNotebookId]);
      return true;
    },
    [updateState]
  );

  const updatePageByIndex = useCallback(
    (pageIdx: number, patch: Partial<Page>) => {
      updateState((prev) => ({
        ...prev,
        notebooks: prev.notebooks.map((nb) => {
          if (nb.id !== prev.activeNotebookId) return nb;
          const pages = [...nb.pages];
          while (pages.length <= pageIdx) pages.push(createBlankPage());
          pages[pageIdx] = { ...pages[pageIdx], ...patch };
          return { ...nb, pages, updatedAt: Date.now() };
        })
      }));
    },
    [updateState]
  );

  const updateCurrentPage = useCallback(
    (patch: Partial<Page>) => updatePageByIndex(state.currentPageIndex, patch),
    [state.currentPageIndex, updatePageByIndex]
  );

  const toggleBookmark = useCallback(
    (pageIdx: number) => {
      updateState((prev) => ({
        ...prev,
        notebooks: prev.notebooks.map((nb) => {
          if (nb.id !== prev.activeNotebookId) return nb;
          const pages = [...nb.pages];
          while (pages.length <= pageIdx) pages.push(createBlankPage());
          pages[pageIdx] = { ...pages[pageIdx], bookmarked: !pages[pageIdx].bookmarked };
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

  const addPage = useCallback(
    (jumpTo = true) => {
      updateState((prev) => {
        const nb = prev.notebooks.find((n) => n.id === prev.activeNotebookId);
        if (!nb) return prev;
        const newIdx = nb.pages.length;
        return {
          ...prev,
          notebooks: prev.notebooks.map((n) =>
            n.id === nb.id
              ? { ...n, pages: [...n.pages, createBlankPage(`Page ${newIdx + 1}`)], updatedAt: Date.now() }
              : n
          ),
          currentPageIndex: jumpTo ? newIdx : prev.currentPageIndex
        };
      });
    },
    [updateState]
  );

  const deletePage = useCallback(
    (pageIdx: number) => {
      updateState((prev) => {
        const nb = prev.notebooks.find((n) => n.id === prev.activeNotebookId);
        if (!nb || nb.pages.length <= 1) return prev;
        const pages = nb.pages.filter((_, i) => i !== pageIdx);
        const nextIdx = Math.min(prev.currentPageIndex, pages.length - 1);
        return {
          ...prev,
          notebooks: prev.notebooks.map((n) => (n.id === nb.id ? { ...n, pages, updatedAt: Date.now() } : n)),
          currentPageIndex: nextIdx
        };
      });
    },
    [updateState]
  );

  const setPageIndex = useCallback(
    (idx: number) => {
      updateState((prev) => {
        const nb = prev.notebooks.find((n) => n.id === prev.activeNotebookId);
        if (!nb) return prev;
        const target = Math.max(0, idx);
        const pages = [...nb.pages];
        while (pages.length <= target) pages.push(createBlankPage());
        return {
          ...prev,
          notebooks: prev.notebooks.map((n) => (n.id === nb.id ? { ...n, pages } : n)),
          currentPageIndex: target
        };
      });
    },
    [updateState]
  );

  const ensureSpreadPages = useCallback(
    (leftIdx: number) => {
      updateState((prev) => {
        const nb = prev.notebooks.find((n) => n.id === prev.activeNotebookId);
        if (!nb || nb.pages.length > leftIdx + 1) return prev;
        const pages = [...nb.pages];
        while (pages.length <= leftIdx + 1) pages.push(createBlankPage());
        return {
          ...prev,
          notebooks: prev.notebooks.map((n) => (n.id === nb.id ? { ...n, pages } : n))
        };
      });
    },
    [updateState]
  );

  const setStrokes = useCallback((strokes: Stroke[]) => updateCurrentPage({ strokes }), [updateCurrentPage]);

  const toggleSpreadMode = useCallback(
    () => updateState((prev) => ({ ...prev, spreadMode: !(prev.spreadMode !== false) })),
    [updateState]
  );

  const toggleSound = useCallback(
    () => updateState((prev) => ({ ...prev, soundEnabled: !(prev.soundEnabled !== false) })),
    [updateState]
  );

  const activeNotebook = state.notebooks.find((n) => n.id === state.activeNotebookId) || state.notebooks[0];
  const activePage =
    activeNotebook?.pages[Math.min(state.currentPageIndex, activeNotebook.pages.length - 1)] || createBlankPage();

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
    duplicateNotebook,
    moveNotebookToFolder,
    createFolder,
    updateFolder,
    deleteFolder,
    replaceAllState,
    updateCurrentPage,
    updatePageByIndex,
    toggleBookmark,
    updateNotebookMeta,
    addPage,
    deletePage,
    setPageIndex,
    ensureSpreadPages,
    setStrokes,
    toggleSpreadMode,
    toggleSound
  };
}
