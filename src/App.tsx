import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Bookmark,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Circle,
  Cloud,
  Columns2,
  Eraser,
  ExternalLink,
  Folder,
  FolderPlus,
  Highlighter,
  Home,
  ImageDown,
  List,
  Maximize2,
  Menu,
  Minimize2,
  Minus,
  PenTool,
  Plus,
  Printer,
  Redo2,
  Search,
  Settings,
  Sparkles,
  Square,
  Trash2,
  Type,
  Undo2,
  Volume2,
  VolumeX,
  X
} from 'lucide-react';
import { BookPage } from './components/BookPage';
import { createBlankPage, useFolioStore } from './store/useFolioStore';
import {
  BindingStyle,
  COVER_SWATCHES,
  DrawTool,
  NOTEBOOK_FONTS,
  PAPER_STYLES,
  PAPER_TINTS,
  PaperStyle,
  PaperTint,
  Stroke
} from './types';
import { playPageFlipSound } from './utils/audio';
import { autoArrangeText } from './utils/autoArrange';

export default function App() {
  const store = useFolioStore();
  const { activeNotebook, state, openTabs, syncStatus, workspaceId } = store;

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [view, setView] = useState<'home' | 'editor'>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('notebook') ? 'editor' : 'home';
  });
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [tool, setTool] = useState<DrawTool>('type');
  const [readMode, setReadMode] = useState(false);
  const [inkColor, setInkColor] = useState('#2b2520');
  const [brushSize, setBrushSize] = useState(2.8);
  const [activeSide, setActiveSide] = useState<'left' | 'right'>('left');
  const [redoStacks, setRedoStacks] = useState<Record<number, Stroke[]>>({});
  const [flipAnim, setFlipAnim] = useState<'next' | 'prev' | null>(null);
  const [focusMode, setFocusMode] = useState(false);
  const [pagesDrawerOpen, setPagesDrawerOpen] = useState(false);
  const [indexFilter, setIndexFilter] = useState<'all' | 'bookmarked'>('all');
  const [cloudModalOpen, setCloudModalOpen] = useState(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [wsInput, setWsInput] = useState(workspaceId);
  const [winWidth, setWinWidth] = useState(() => (typeof window !== 'undefined' ? window.innerWidth : 1280));
  const [jumpInput, setJumpInput] = useState('1');

  const leftCanvasRef = useRef<HTMLCanvasElement>(null);
  const rightCanvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const onResize = () => setWinWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    document.body.classList.toggle('focus-mode', focusMode);
  }, [focusMode]);

  const isSpread = (state.spreadMode !== false) && winWidth >= 1024;
  const soundEnabled = state.soundEnabled !== false;

  // Normalize left index cleanly when spread mode is active
  const leftIdx = isSpread && state.currentPageIndex % 2 !== 0
    ? Math.max(0, state.currentPageIndex - 1)
    : Math.min(state.currentPageIndex, Math.max(0, activeNotebook.pages.length - 1));
  const rightIdx = leftIdx + 1;
  const focusedPageIdx = isSpread && activeSide === 'right' ? rightIdx : leftIdx;

  const leftPage = activeNotebook.pages[leftIdx] || createBlankPage();
  const rightPage = activeNotebook.pages[rightIdx] || createBlankPage();
  const focusedPage = activeNotebook.pages[focusedPageIdx] || leftPage;

  useEffect(() => {
    setJumpInput(String(leftIdx + 1));
  }, [leftIdx, activeNotebook.id]);

  // Adapt default ink color when toggling between dark Midnight paper and light paper
  const handlePaperTintChange = (tint: PaperTint) => {
    store.updateNotebookMeta({ paperTint: tint });
    if (tint === 'midnight' && (inkColor === '#2b2520' || inkColor === '#18181b')) {
      setInkColor('#e9e4d8');
    } else if (tint !== 'midnight' && inkColor === '#e9e4d8') {
      setInkColor('#2b2520');
    }
  };

  const triggerFlip = (dir: 'next' | 'prev', targetIdx: number) => {
    playPageFlipSound(soundEnabled);
    setFlipAnim(dir);
    window.setTimeout(() => {
      if (isSpread) {
        const evenTarget = targetIdx % 2 !== 0 ? Math.max(0, targetIdx - 1) : Math.max(0, targetIdx);
        store.ensureSpreadPages(evenTarget);
        store.setPageIndex(evenTarget);
      } else {
        store.setPageIndex(Math.max(0, targetIdx));
      }
    }, 110);
    window.setTimeout(() => setFlipAnim(null), 540);
  };

  const goPrevPage = () => {
    if (leftIdx <= 0) return;
    triggerFlip('prev', isSpread ? leftIdx - 2 : leftIdx - 1);
  };

  const goNextPage = () => {
    const step = isSpread ? 2 : 1;
    triggerFlip('next', leftIdx + step);
  };

  // Keyboard shortcuts: Alt+Left / Alt+Right page turn
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (view !== 'editor') return;
      if (e.altKey && e.key === 'ArrowRight') {
        e.preventDefault();
        goNextPage();
      } else if (e.altKey && e.key === 'ArrowLeft') {
        e.preventDefault();
        goPrevPage();
      } else if (e.key === 'Escape') {
        setPagesDrawerOpen(false);
        setSettingsModalOpen(false);
        setCloudModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const filteredNotebooks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.notebooks.filter((n) => {
      if (selectedFolderId && n.folderId !== selectedFolderId) return false;
      if (!q) return true;
      return (
        n.name.toLowerCase().includes(q) ||
        n.pages.some((p) => p.title.toLowerCase().includes(q) || p.content.toLowerCase().includes(q))
      );
    });
  }, [search, selectedFolderId, state.notebooks]);

  const totalPages = useMemo(
    () => state.notebooks.reduce((sum, n) => sum + n.pages.length, 0),
    [state.notebooks]
  );

  const totalBookmarks = useMemo(
    () => activeNotebook.pages.filter((p) => p.bookmarked).length,
    [activeNotebook.pages]
  );

  const openInNewBrowserTab = (nbId: string) => {
    const url = new URL(window.location.href);
    url.searchParams.set('notebook', nbId);
    if (workspaceId !== 'default') url.searchParams.set('ws', workspaceId);
    window.open(url.toString(), '_blank', 'noopener');
  };

  const handleUndo = () => {
    const cur = focusedPage.strokes || [];
    if (!cur.length) return;
    const next = [...cur];
    const popped = next.pop()!;
    setRedoStacks((prev) => ({ ...prev, [focusedPageIdx]: [...(prev[focusedPageIdx] || []), popped] }));
    store.updatePageByIndex(focusedPageIdx, { strokes: next });
  };

  const handleRedo = () => {
    const stack = redoStacks[focusedPageIdx] || [];
    if (!stack.length) return;
    const nextRedo = [...stack];
    const popped = nextRedo.pop()!;
    setRedoStacks((prev) => ({ ...prev, [focusedPageIdx]: nextRedo }));
    store.updatePageByIndex(focusedPageIdx, { strokes: [...(focusedPage.strokes || []), popped] });
  };

  const handleClearDrawings = () => {
    setRedoStacks((prev) => ({ ...prev, [focusedPageIdx]: [] }));
    store.updatePageByIndex(focusedPageIdx, { strokes: [] });
  };

  const exportPng = () => {
    const c = (isSpread && activeSide === 'right' ? rightCanvasRef : leftCanvasRef).current;
    if (!c) return;
    const out = document.createElement('canvas');
    out.width = c.width;
    out.height = c.height;
    const ctx = out.getContext('2d');
    if (!ctx) return;
    const tintColors: Record<PaperTint, string> = {
      cream: '#f4edd9',
      sage: '#e7efe4',
      sepia: '#ecdfc6',
      blush: '#f3e8e5',
      sky: '#e6eef4',
      midnight: '#1c1f26'
    };
    ctx.fillStyle = tintColors[activeNotebook.paperTint] || '#f4edd9';
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.drawImage(c, 0, 0);
    const a = document.createElement('a');
    a.href = out.toDataURL('image/png');
    a.download = `${activeNotebook.name.replace(/\s+/g, '-')}-p${focusedPageIdx + 1}.png`;
    a.click();
  };

  const handleCreateNotebook = () => {
    const name = prompt('Notebook name:', 'Untitled Notebook');
    if (name) {
      store.createNotebook(name, selectedFolderId);
      setView('editor');
      setSidebarOpen(false);
    }
  };

  const handleCreateFolder = () => {
    const name = prompt('Folder name:', 'New Folder');
    if (name) store.createFolder(name);
  };

  const statusBadge = {
    synced: { dot: 'bg-emerald-400', label: 'Cloud Synced' },
    syncing: { dot: 'bg-amber-300 animate-pulse', label: 'Syncing...' },
    local: { dot: 'bg-sky-400', label: 'Saved Locally' },
    error: { dot: 'bg-rose-400', label: 'Sync Retry' }
  }[syncStatus];

  const tools: { id: DrawTool; label: string; icon: React.ReactNode }[] = [
    { id: 'type', label: 'Type', icon: <Type className="w-3.5 h-3.5" /> },
    { id: 'pen', label: 'Pen', icon: <PenTool className="w-3.5 h-3.5" /> },
    { id: 'highlighter', label: 'Mark', icon: <Highlighter className="w-3.5 h-3.5" /> },
    { id: 'eraser', label: 'Erase', icon: <Eraser className="w-3.5 h-3.5" /> },
    { id: 'line', label: 'Line', icon: <Minus className="w-3.5 h-3.5" /> },
    { id: 'rect', label: 'Box', icon: <Square className="w-3.5 h-3.5" /> },
    { id: 'circle', label: 'Oval', icon: <Circle className="w-3.5 h-3.5" /> },
    { id: 'arrow', label: 'Arrow', icon: <ArrowUpRight className="w-3.5 h-3.5" /> }
  ];

  const isAtEnd = isSpread ? leftIdx + 2 >= activeNotebook.pages.length : leftIdx + 1 >= activeNotebook.pages.length;

  const indexedPages = activeNotebook.pages
    .map((p, idx) => ({ p, idx }))
    .filter(({ p }) => (indexFilter === 'bookmarked' ? !!p.bookmarked : true));

  return (
    <div className="flex h-[100dvh] w-screen overflow-hidden text-zinc-100">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/60 backdrop-blur-sm z-30 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Minimal Dark Sidebar */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-40 w-[264px] shrink-0 bg-[#141417]/95 border-r border-white/[0.07] flex flex-col transition-transform duration-200 ease-out ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        {/* Brand */}
        <div className="flex items-center justify-between px-4 py-3.5 border-b border-white/[0.06]">
          <button
            onClick={() => {
              setView('home');
              setSidebarOpen(false);
            }}
            className="flex items-center gap-2.5 text-left"
          >
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#c9a25e] to-[#9b7232] text-[#1a140f] flex items-center justify-center shadow-md">
              <BookOpen className="w-4 h-4" />
            </div>
            <div>
              <div className="font-semibold text-sm tracking-tight text-zinc-100" style={{ fontFamily: "'Lora', Georgia, serif" }}>
                Folio Studio
              </div>
              <div className="text-[10px] text-zinc-500">Hardcover Notes & Cloud Sync</div>
            </div>
          </button>
          <button
            className="lg:hidden p-1.5 rounded-lg hover:bg-white/[0.06] text-zinc-400"
            onClick={() => setSidebarOpen(false)}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search & Quick Actions */}
        <div className="p-3 space-y-2.5 border-b border-white/[0.06]">
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-500" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search notebooks & pages..."
              className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-white/[0.04] border border-white/[0.08] text-xs text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-[#c9a25e]/60"
            />
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              onClick={handleCreateNotebook}
              className="flex items-center justify-center gap-1 py-1.5 rounded-lg text-xs font-semibold bg-[#c9a25e] text-[#1a140f] hover:bg-[#d8b26e] shadow-sm"
            >
              <Plus className="w-3.5 h-3.5" /> New Book
            </button>
            <button
              onClick={handleCreateFolder}
              className="flex items-center justify-center gap-1 py-1.5 rounded-lg text-xs font-medium bg-white/[0.06] text-zinc-200 hover:bg-white/[0.1]"
            >
              <FolderPlus className="w-3.5 h-3.5 text-[#c9a25e]" /> Folder
            </button>
          </div>
        </div>

        {/* Folders & Notebooks Tree */}
        <div className="flex-1 overflow-y-auto p-2.5 space-y-0.5">
          <button
            onClick={() => {
              setSelectedFolderId(null);
              setView('home');
              setSidebarOpen(false);
            }}
            className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs ${
              view === 'home' && selectedFolderId === null
                ? 'bg-[#c9a25e]/20 text-[#f5db9f] font-medium'
                : 'text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-200'
            }`}
          >
            <span className="flex items-center gap-2">
              <Home className="w-3.5 h-3.5" /> Library Shelf
            </span>
            <span className="text-[11px] opacity-65">{state.notebooks.length}</span>
          </button>

          <div className="text-[10px] font-medium uppercase tracking-wider text-zinc-500 px-2.5 pt-4 pb-1">
            Folders
          </div>
          {state.folders.map((folder) => {
            const count = state.notebooks.filter((n) => n.folderId === folder.id).length;
            const isSel = selectedFolderId === folder.id;
            return (
              <div
                key={folder.id}
                onClick={() => {
                  setSelectedFolderId(folder.id);
                  setView('home');
                  setSidebarOpen(false);
                }}
                className={`group flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs cursor-pointer ${
                  isSel ? 'bg-[#c9a25e]/20 text-[#f5db9f] font-medium' : 'text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-200'
                }`}
              >
                <span className="flex items-center gap-2 truncate">
                  <Folder className="w-3.5 h-3.5 shrink-0" style={{ color: folder.color }} />
                  <span className="truncate">{folder.name}</span>
                </span>
                <div className="flex items-center gap-1 shrink-0">
                  <span className="text-[11px] opacity-60">{count}</span>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      if (confirm(`Delete folder "${folder.name}"? (Notebooks stay on Library Shelf)`)) {
                        store.deleteFolder(folder.id);
                        if (isSel) setSelectedFolderId(null);
                      }
                    }}
                    className="p-0.5 rounded opacity-0 group-hover:opacity-80 hover:text-rose-400"
                    title="Delete folder"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            );
          })}

          <div className="text-[10px] font-medium uppercase tracking-wider text-zinc-500 px-2.5 pt-4 pb-1">
            Notebooks ({filteredNotebooks.length})
          </div>
          {filteredNotebooks.map((nb) => {
            const active = view === 'editor' && nb.id === activeNotebook.id;
            return (
              <div
                key={nb.id}
                onClick={() => {
                  store.openNotebook(nb.id);
                  setView('editor');
                  setSidebarOpen(false);
                }}
                className={`group flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs cursor-pointer ${
                  active ? 'bg-white/[0.1] text-white font-medium' : 'text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-200'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2.5 h-3.5 rounded-[2px] shrink-0 border border-white/20 shadow-sm"
                    style={{ background: nb.coverColor }}
                  />
                  <span className="truncate">{nb.name}</span>
                </div>
                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      openInNewBrowserTab(nb.id);
                    }}
                    className="p-1 rounded opacity-0 group-hover:opacity-80 hover:bg-white/10"
                    title="Open in new tab"
                  >
                    <ExternalLink className="w-3 h-3" />
                  </button>
                  {state.notebooks.length > 1 && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        if (confirm(`Delete "${nb.name}"?`)) store.deleteNotebook(nb.id);
                      }}
                      className="p-1 rounded opacity-0 group-hover:opacity-80 hover:text-rose-400"
                      title="Delete notebook"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Cloud Sync Pill */}
        <button
          onClick={() => {
            setWsInput(workspaceId);
            setCloudModalOpen(true);
          }}
          className="m-3 px-3 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.07] flex items-center justify-between text-xs text-zinc-300"
        >
          <span className="flex items-center gap-2">
            <span className={`w-2 h-2 rounded-full ${statusBadge.dot}`} />
            {statusBadge.label}
          </span>
          <Cloud className="w-3.5 h-3.5 text-[#c9a25e]" />
        </button>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col min-w-0 h-full">
        {/* Clean Multi-Tab Top Bar */}
        <header className="shrink-0 flex items-center gap-1 px-2.5 h-11 bg-[#111114]/95 border-b border-white/[0.07] overflow-x-auto">
          <button
            className="lg:hidden p-1.5 rounded-lg hover:bg-white/[0.07] text-zinc-300 shrink-0"
            onClick={() => setSidebarOpen(true)}
            title="Menu"
          >
            <Menu className="w-4 h-4" />
          </button>

          <button
            onClick={() => setView('home')}
            className={`shrink-0 flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs ${
              view === 'home'
                ? 'bg-[#c9a25e]/20 text-[#f5db9f] font-medium'
                : 'text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-200'
            }`}
          >
            <Home className="w-3.5 h-3.5" />
            <span>Home</span>
          </button>

          <div className="w-px h-4 bg-white/[0.08] mx-1 shrink-0" />

          {openTabs.map((id) => {
            const nb = state.notebooks.find((n) => n.id === id);
            if (!nb) return null;
            const active = view === 'editor' && nb.id === activeNotebook.id;
            return (
              <div
                key={nb.id}
                onClick={() => {
                  store.openNotebook(nb.id);
                  setView('editor');
                }}
                className={`group shrink-0 flex items-center gap-1.5 pl-2.5 pr-1 py-1.5 rounded-lg text-xs cursor-pointer max-w-[185px] ${
                  active ? 'bg-white/[0.1] text-white font-medium' : 'text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-200'
                }`}
              >
                <span className="w-2 h-2.5 rounded-[2px] shrink-0 border border-white/25" style={{ background: nb.coverColor }} />
                <span className="truncate">{nb.name}</span>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    openInNewBrowserTab(nb.id);
                  }}
                  className="p-0.5 rounded opacity-60 hover:opacity-100 hover:bg-white/10"
                  title="Open in new tab"
                >
                  <ExternalLink className="w-3 h-3" />
                </button>
                {openTabs.length > 1 && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      store.closeTab(nb.id);
                    }}
                    className="p-0.5 rounded opacity-50 hover:opacity-100 hover:bg-white/10"
                    title="Close tab"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            );
          })}

          <div className="ml-auto flex items-center gap-1 pl-2 shrink-0">
            <button
              onClick={store.toggleSound}
              className="p-1.5 rounded-lg hover:bg-white/[0.07] text-zinc-400 hover:text-zinc-100"
              title={`Page flip sound: ${soundEnabled ? 'On' : 'Muted'}`}
            >
              {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            </button>
            <button
              onClick={() => setFocusMode((v) => !v)}
              className="hidden sm:inline-flex p-1.5 rounded-lg hover:bg-white/[0.07] text-zinc-400 hover:text-zinc-100"
              title="Toggle Zen Focus Mode"
            >
              {focusMode ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </button>
          </div>
        </header>

        {/* HOME DASHBOARD: REAL MINI HARDCOVER BOOKSHELF */}
        {view === 'home' ? (
          <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-8 sm:py-8 animate-folio-in">
            <div className="max-w-5xl mx-auto space-y-6">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h1
                    className="text-2xl sm:text-3xl font-semibold tracking-tight text-white"
                    style={{ fontFamily: "'Lora', Georgia, serif" }}
                  >
                    {selectedFolderId
                      ? state.folders.find((f) => f.id === selectedFolderId)?.name || 'Folder'
                      : 'Your Bookshelf'}
                  </h1>
                  <p className="text-xs text-zinc-400 mt-1">
                    {state.notebooks.length} notebook{state.notebooks.length === 1 ? '' : 's'} · {totalPages} pages ·{' '}
                    {statusBadge.label}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={handleCreateNotebook}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-[#c9a25e] text-[#1a140f] hover:bg-[#d8b26e] shadow-md"
                  >
                    <Plus className="w-4 h-4" /> New Notebook
                  </button>
                  <button
                    onClick={handleCreateFolder}
                    className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium bg-white/[0.06] hover:bg-white/[0.1] text-zinc-200 border border-white/[0.08]"
                  >
                    <FolderPlus className="w-4 h-4 text-[#c9a25e]" /> Folder
                  </button>
                </div>
              </div>

              {/* Folder Filter Pills */}
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                <button
                  onClick={() => setSelectedFolderId(null)}
                  className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-medium border ${
                    selectedFolderId === null
                      ? 'bg-[#c9a25e] text-[#1a140f] border-[#c9a25e]'
                      : 'bg-white/[0.04] text-zinc-400 border-white/[0.08] hover:text-zinc-100'
                  }`}
                >
                  All ({state.notebooks.length})
                </button>
                {state.folders.map((folder) => {
                  const active = selectedFolderId === folder.id;
                  const count = state.notebooks.filter((n) => n.folderId === folder.id).length;
                  return (
                    <button
                      key={folder.id}
                      onClick={() => setSelectedFolderId(folder.id)}
                      className={`shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border ${
                        active
                          ? 'bg-[#c9a25e] text-[#1a140f] border-[#c9a25e]'
                          : 'bg-white/[0.04] text-zinc-400 border-white/[0.08] hover:text-zinc-100'
                      }`}
                    >
                      <Folder className="w-3 h-3" /> {folder.name} ({count})
                    </button>
                  );
                })}
              </div>

              {/* Mini Hardcover Book Cards Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 pr-2">
                {filteredNotebooks.map((nb) => {
                  const preview = (nb.pages[0]?.content || '').trim().slice(0, 72);
                  const hasBookmark = nb.pages.some((p) => p.bookmarked);
                  const styleName = PAPER_STYLES.find((s) => s.id === nb.paperStyle)?.name || 'Ruled';
                  return (
                    <div
                      key={nb.id}
                      onClick={() => {
                        store.openNotebook(nb.id);
                        setView('editor');
                      }}
                      className="book-card group cursor-pointer p-5 pl-7 flex flex-col justify-between min-h-[195px]"
                      style={{ '--card-cover': nb.coverColor } as React.CSSProperties}
                    >
                      {/* Ribbon peek on bookmarked notebooks */}
                      {hasBookmark && (
                        <div
                          className="absolute top-0 right-5 w-4 h-7 pointer-events-none"
                          style={{
                            clipPath: 'polygon(0 0, 100% 0, 100% 100%, 50% 76%, 0 100%)',
                            background: 'linear-gradient(180deg, #d14d3d, #a93224)',
                            boxShadow: '0 2px 6px rgba(0,0,0,0.35)'
                          }}
                          title="Contains bookmarked pages"
                        />
                      )}

                      <div>
                        <div className="flex items-start justify-between gap-2 pr-4">
                          <span className="text-[10px] uppercase tracking-widest text-[#f5ebd8]/70 font-medium">
                            {nb.binding === 'spiral' ? 'Spiral Bound' : 'Stitched Hardcover'}
                          </span>
                          <div className="flex items-center gap-0.5 shrink-0">
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                openInNewBrowserTab(nb.id);
                              }}
                              className="p-1.5 rounded-lg bg-black/20 hover:bg-black/40 text-[#f5ebd8]"
                              title="Open in new browser tab"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </button>
                            {state.notebooks.length > 1 && (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (confirm(`Delete "${nb.name}"?`)) store.deleteNotebook(nb.id);
                                }}
                                className="p-1.5 rounded-lg bg-black/20 hover:bg-rose-600/80 text-[#f5ebd8] opacity-75 hover:opacity-100"
                                title="Delete notebook"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        <h3
                          className="mt-3 font-semibold text-lg leading-snug text-[#fdf8ee] drop-shadow-sm line-clamp-2"
                          style={{ fontFamily: "'Lora', Georgia, serif" }}
                        >
                          {nb.name}
                        </h3>
                        <p className="text-xs text-[#f5ebd8]/70 mt-2 line-clamp-2 leading-relaxed">
                          {preview || 'Open this hardcover notebook to write or sketch.'}
                        </p>
                      </div>

                      <div className="flex items-center justify-between text-[11px] text-[#f5ebd8]/80 mt-4 pt-2.5 border-t border-white/15">
                        <span>{nb.pages.length} page{nb.pages.length === 1 ? '' : 's'}</span>
                        <span>{styleName} · {nb.paperTint}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          /* EDITOR VIEW: REAL PHYSICAL HARDCOVER BOOK STAGE */
          <div className="flex-1 flex flex-col min-h-0 animate-folio-in">
            {/* Compact Studio Toolbar */}
            <div className="no-print shrink-0 flex items-center gap-1.5 px-3 py-1.5 bg-[#111114]/95 border-b border-white/[0.07] overflow-x-auto">
              <div className="flex items-center gap-0.5 bg-white/[0.04] p-0.5 rounded-xl border border-white/[0.07] shrink-0">
                {tools.map((t) => (
                  <button
                    key={t.id}
                    onClick={() => setTool(t.id)}
                    className={`flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs ${
                      tool === t.id ? 'bg-[#c9a25e] text-[#1a140f] font-semibold shadow-sm' : 'text-zinc-400 hover:text-zinc-100'
                    }`}
                    title={t.label}
                  >
                    {t.icon}
                    <span className="hidden xl:inline">{t.label}</span>
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5 px-2 border-l border-r border-white/[0.08] shrink-0">
                <input
                  type="range"
                  min={1}
                  max={14}
                  value={brushSize}
                  onChange={(e) => setBrushSize(Number(e.target.value))}
                  className="w-12 sm:w-14 accent-[#c9a25e] cursor-pointer"
                  title="Brush size"
                />
                <input
                  type="color"
                  value={inkColor}
                  onChange={(e) => setInkColor(e.target.value)}
                  className="w-5 h-5 rounded bg-transparent border-0 cursor-pointer"
                  title="Pen color"
                />
                <button onClick={handleUndo} className="p-1.5 rounded-lg hover:bg-white/[0.07] text-zinc-300" title="Undo stroke">
                  <Undo2 className="w-3.5 h-3.5" />
                </button>
                <button onClick={handleRedo} className="p-1.5 rounded-lg hover:bg-white/[0.07] text-zinc-300" title="Redo stroke">
                  <Redo2 className="w-3.5 h-3.5" />
                </button>
                <button onClick={handleClearDrawings} className="p-1.5 rounded-lg hover:bg-rose-500/20 text-rose-400" title="Clear drawings on active page">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
                <button onClick={exportPng} className="p-1.5 rounded-lg hover:bg-white/[0.07] text-emerald-400" title="Download page drawing as PNG">
                  <ImageDown className="w-3.5 h-3.5" />
                </button>
              </div>

              <button
                onClick={() => {
                  const { text } = autoArrangeText(focusedPage.content);
                  store.updatePageByIndex(focusedPageIdx, { content: text });
                }}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#c9a25e]/15 hover:bg-[#c9a25e]/25 text-[#f5db9f] text-xs shrink-0"
                title="Auto-arrange tables & lists"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Arrange</span>
              </button>

              <button
                onClick={() => setReadMode((v) => !v)}
                className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs shrink-0 ${
                  readMode ? 'bg-blue-500 text-white font-medium' : 'bg-white/[0.06] hover:bg-white/[0.1] text-zinc-200'
                }`}
                title="Toggle clickable links inline"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{readMode ? 'Edit' : 'Links'}</span>
              </button>

              <select
                value={activeNotebook.font}
                onChange={(e) => store.updateNotebookMeta({ font: e.target.value })}
                className="hidden md:block text-xs rounded-lg px-2 py-1.5 bg-white/[0.06] border border-white/[0.08] text-zinc-200 shrink-0"
                title="Notebook font"
              >
                {NOTEBOOK_FONTS.map((f) => (
                  <option key={f.value} value={f.value} className="bg-zinc-900">
                    {f.label}
                  </option>
                ))}
              </select>

              <select
                value={activeNotebook.paperStyle}
                onChange={(e) => store.updateNotebookMeta({ paperStyle: e.target.value as PaperStyle })}
                className="text-xs rounded-lg px-2 py-1.5 bg-white/[0.06] border border-white/[0.08] text-zinc-200 shrink-0"
                title="Paper ruling"
              >
                {PAPER_STYLES.map((s) => (
                  <option key={s.id} value={s.id} className="bg-zinc-900">
                    {s.name}
                  </option>
                ))}
              </select>

              <select
                value={activeNotebook.paperTint}
                onChange={(e) => handlePaperTintChange(e.target.value as PaperTint)}
                className="text-xs rounded-lg px-2 py-1.5 bg-white/[0.06] border border-white/[0.08] text-zinc-200 shrink-0"
                title="Paper tint"
              >
                {PAPER_TINTS.map((t) => (
                  <option key={t.id} value={t.id} className="bg-zinc-900">
                    {t.name}
                  </option>
                ))}
              </select>

              <button
                onClick={store.toggleSpreadMode}
                className={`hidden lg:flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs shrink-0 ${
                  isSpread ? 'bg-white/[0.12] text-white' : 'bg-white/[0.05] text-zinc-400 hover:text-zinc-100'
                }`}
                title="Toggle 2-Page Spread / Single Page"
              >
                <Columns2 className="w-3.5 h-3.5" />
                <span>{isSpread ? 'Spread' : 'Single'}</span>
              </button>

              <button
                onClick={() => setPagesDrawerOpen(true)}
                className="flex items-center gap-1 px-2 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.1] text-zinc-200 text-xs shrink-0"
                title="Pages & Bookmarks"
              >
                <List className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Pages</span>
              </button>

              <button
                onClick={() => window.print()}
                className="p-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.1] text-zinc-200 shrink-0"
                title="Print / Save as PDF"
              >
                <Printer className="w-3.5 h-3.5" />
              </button>

              <button
                onClick={() => setSettingsModalOpen(true)}
                className="p-1.5 rounded-lg bg-[#c9a25e]/20 hover:bg-[#c9a25e]/30 text-[#f5db9f] shrink-0"
                title="Book Settings (Rename, Cover Color, Binding, Font, Folder)"
              >
                <Settings className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* PHYSICAL HARDCOVER BOOK STAGE */}
            <div className={`book-stage paper-${activeNotebook.paperTint}`}>
              <div
                className={`book-cover ${isSpread ? '' : 'single-mode'}`}
                data-paper-style={activeNotebook.paperStyle}
                style={
                  {
                    '--cover-color': activeNotebook.coverColor,
                    '--page-font': activeNotebook.font || "'Lora', Georgia, serif"
                  } as React.CSSProperties
                }
              >
                <div className="pages-shell">
                  {/* Left / Solo Page */}
                  <BookPage
                    sideClass={isSpread ? 'left-page' : 'solo-page'}
                    notebook={activeNotebook}
                    page={leftPage}
                    pageIndex={leftIdx}
                    tool={tool}
                    readMode={readMode}
                    inkColor={inkColor}
                    brushSize={brushSize}
                    canvasRef={leftCanvasRef}
                    onFocusPage={() => setActiveSide('left')}
                    onUpdatePage={(patch) => store.updatePageByIndex(leftIdx, patch)}
                    onToggleBookmark={() => store.toggleBookmark(leftIdx)}
                    onStrokesChange={(strokes) => {
                      setRedoStacks((prev) => ({ ...prev, [leftIdx]: [] }));
                      store.updatePageByIndex(leftIdx, { strokes });
                    }}
                  />

                  {/* Center or Left Spine Binding */}
                  <div className={`spine-gutter ${activeNotebook.binding === 'spiral' ? '' : 'spine-stitched'}`}>
                    {activeNotebook.binding === 'spiral' &&
                      Array.from({ length: 14 }).map((_, i) => <div key={i} className="spiral-ring" />)}
                  </div>

                  {/* Right Page (Desktop 2-Page Spread) */}
                  {isSpread && (
                    <BookPage
                      sideClass="right-page"
                      notebook={activeNotebook}
                      page={rightPage}
                      pageIndex={rightIdx}
                      tool={tool}
                      readMode={readMode}
                      inkColor={inkColor}
                      brushSize={brushSize}
                      canvasRef={rightCanvasRef}
                      onFocusPage={() => setActiveSide('right')}
                      onUpdatePage={(patch) => store.updatePageByIndex(rightIdx, patch)}
                      onToggleBookmark={() => store.toggleBookmark(rightIdx)}
                      onStrokesChange={(strokes) => {
                        setRedoStacks((prev) => ({ ...prev, [rightIdx]: [] }));
                        store.updatePageByIndex(rightIdx, { strokes });
                      }}
                    />
                  )}

                  {/* 3D Page Flip Sheet Overlay */}
                  <div className={`flip-overlay ${flipAnim === 'next' ? 'flip-next' : flipAnim === 'prev' ? 'flip-prev' : ''}`}>
                    <div className="flip-sheet" />
                  </div>
                </div>
              </div>
            </div>

            {/* Bottom Book Page-Turn Controls */}
            <div className="no-print shrink-0 flex items-center justify-center gap-3 px-4 py-2 text-xs">
              <button
                disabled={leftIdx <= 0}
                onClick={goPrevPage}
                className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.08] disabled:opacity-30 text-zinc-200"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Prev</span>
              </button>

              <div className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white/[0.04] border border-white/[0.08] text-zinc-300">
                <input
                  type="number"
                  min={1}
                  max={activeNotebook.pages.length}
                  value={jumpInput}
                  onChange={(e) => setJumpInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      const n = Math.max(1, Math.min(activeNotebook.pages.length, parseInt(jumpInput, 10) || 1));
                      triggerFlip(n - 1 >= leftIdx ? 'next' : 'prev', n - 1);
                    }
                  }}
                  className="w-10 text-center bg-transparent focus:outline-none font-medium text-white"
                />
                <span className="text-zinc-500">of {activeNotebook.pages.length}</span>
                {totalBookmarks > 0 && (
                  <button
                    onClick={() => {
                      setIndexFilter('bookmarked');
                      setPagesDrawerOpen(true);
                    }}
                    className="ml-1 inline-flex items-center gap-0.5 text-rose-400 hover:text-rose-300"
                    title="View bookmarked pages"
                  >
                    <Bookmark className="w-3 h-3 fill-current" />
                    <span>{totalBookmarks}</span>
                  </button>
                )}
              </div>

              <button
                onClick={goNextPage}
                className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#c9a25e]/20 hover:bg-[#c9a25e]/30 border border-[#c9a25e]/35 text-[#f5db9f] font-medium"
              >
                <span>{isAtEnd ? 'New Page' : 'Next'}</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </main>

      {/* Pages & Bookmarks Drawer */}
      {pagesDrawerOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex justify-end"
          onClick={() => setPagesDrawerOpen(false)}
        >
          <div
            className="w-full max-w-xs h-full bg-[#151519] border-l border-white/10 flex flex-col shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3.5 border-b border-white/[0.08]">
              <h2 className="font-semibold text-sm text-white" style={{ fontFamily: "'Lora', Georgia, serif" }}>
                Pages & Bookmarks
              </h2>
              <button onClick={() => setPagesDrawerOpen(false)} className="p-1 rounded-lg hover:bg-white/10 text-zinc-400">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 flex items-center gap-1.5 border-b border-white/[0.07]">
              <button
                onClick={() => setIndexFilter('all')}
                className={`flex-1 py-1.5 rounded-lg text-xs ${
                  indexFilter === 'all' ? 'bg-[#c9a25e] text-[#1a140f] font-semibold' : 'bg-white/[0.05] text-zinc-300'
                }`}
              >
                All ({activeNotebook.pages.length})
              </button>
              <button
                onClick={() => setIndexFilter('bookmarked')}
                className={`flex-1 py-1.5 rounded-lg text-xs ${
                  indexFilter === 'bookmarked' ? 'bg-rose-500 text-white font-semibold' : 'bg-white/[0.05] text-zinc-300'
                }`}
              >
                Bookmarked ({totalBookmarks})
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
              {indexedPages.length === 0 ? (
                <div className="text-xs text-center text-zinc-500 py-8">No pages match this filter.</div>
              ) : (
                indexedPages.map(({ p, idx }) => {
                  const isCurrent = idx === leftIdx || (isSpread && idx === rightIdx);
                  return (
                    <div
                      key={p.id}
                      onClick={() => {
                        triggerFlip(idx >= leftIdx ? 'next' : 'prev', idx);
                        setPagesDrawerOpen(false);
                      }}
                      className={`group flex items-center justify-between gap-2 px-3 py-2 rounded-xl cursor-pointer border ${
                        isCurrent
                          ? 'bg-[#c9a25e]/15 border-[#c9a25e]/40 text-[#f5db9f]'
                          : 'bg-white/[0.03] border-white/[0.06] text-zinc-300 hover:bg-white/[0.07]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-medium flex items-center gap-1.5 truncate">
                          {p.bookmarked && <Bookmark className="w-3 h-3 text-rose-400 fill-current shrink-0" />}
                          <span className="truncate">
                            Page {idx + 1}
                            {p.title ? ` — ${p.title}` : ''}
                          </span>
                        </div>
                        <div className="text-[10px] opacity-55 truncate mt-0.5">{p.date}</div>
                      </div>
                      {activeNotebook.pages.length > 1 && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            if (confirm(`Delete Page ${idx + 1}?`)) store.deletePage(idx);
                          }}
                          className="p-1 rounded opacity-0 group-hover:opacity-80 hover:text-rose-400 shrink-0"
                          title="Delete page"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            <div className="p-3 border-t border-white/[0.08]">
              <button
                onClick={() => {
                  store.addPage(true);
                  setPagesDrawerOpen(false);
                }}
                className="w-full flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-semibold bg-[#c9a25e] text-[#1a140f] hover:bg-[#d8b26e]"
              >
                <Plus className="w-3.5 h-3.5" /> Add New Page
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Notebook Settings Modal */}
      {settingsModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setSettingsModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-[#18181c] border border-white/10 p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-base text-white" style={{ fontFamily: "'Lora', Georgia, serif" }}>
                Book Settings & Appearance
              </h2>
              <button onClick={() => setSettingsModalOpen(false)} className="p-1 rounded-lg hover:bg-white/10 text-zinc-400">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-[11px] uppercase tracking-wider text-zinc-500 mb-1">Notebook Title</label>
              <input
                value={activeNotebook.name}
                onChange={(e) => store.updateNotebookMeta({ name: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-black/40 border border-white/10 text-xs text-zinc-100 focus:outline-none focus:border-[#c9a25e]"
              />
            </div>

            <div>
              <label className="block text-[11px] uppercase tracking-wider text-zinc-500 mb-1.5">Hardcover Color</label>
              <div className="flex items-center gap-2 flex-wrap">
                {COVER_SWATCHES.map((s) => (
                  <button
                    key={s.hex}
                    onClick={() => store.updateNotebookMeta({ coverColor: s.hex })}
                    className={`w-7 h-7 rounded-full border-2 transition ${
                      activeNotebook.coverColor === s.hex ? 'border-white scale-110' : 'border-transparent hover:scale-105'
                    }`}
                    style={{ background: s.hex }}
                    title={s.name}
                  />
                ))}
                <input
                  type="color"
                  value={activeNotebook.coverColor}
                  onChange={(e) => store.updateNotebookMeta({ coverColor: e.target.value })}
                  className="w-7 h-7 rounded-full cursor-pointer bg-transparent border-0"
                  title="Custom cover color"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] uppercase tracking-wider text-zinc-500 mb-1.5">Binding Style</label>
              <div className="grid grid-cols-2 gap-2">
                {(['stitched', 'spiral'] as BindingStyle[]).map((b) => (
                  <button
                    key={b}
                    onClick={() => store.updateNotebookMeta({ binding: b })}
                    className={`py-2 px-3 rounded-xl text-xs border capitalize ${
                      activeNotebook.binding === b
                        ? 'bg-[#c9a25e]/20 border-[#c9a25e] text-[#f5db9f] font-semibold'
                        : 'bg-white/[0.04] border-white/[0.08] text-zinc-300 hover:bg-white/[0.08]'
                    }`}
                  >
                    {b === 'stitched' ? 'Stitched Spine' : 'Spiral Wire Rings'}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] uppercase tracking-wider text-zinc-500 mb-1">Writing Font</label>
                <select
                  value={activeNotebook.font}
                  onChange={(e) => store.updateNotebookMeta({ font: e.target.value })}
                  className="w-full px-2.5 py-2 rounded-lg bg-black/40 border border-white/10 text-xs text-zinc-100 focus:outline-none"
                >
                  {NOTEBOOK_FONTS.map((f) => (
                    <option key={f.value} value={f.value} className="bg-zinc-900">
                      {f.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] uppercase tracking-wider text-zinc-500 mb-1">Folder</label>
                <select
                  value={activeNotebook.folderId || ''}
                  onChange={(e) => store.updateNotebookMeta({ folderId: e.target.value || null })}
                  className="w-full px-2.5 py-2 rounded-lg bg-black/40 border border-white/10 text-xs text-zinc-100 focus:outline-none"
                >
                  <option value="" className="bg-zinc-900">No Folder (Shelf)</option>
                  {state.folders.map((f) => (
                    <option key={f.id} value={f.id} className="bg-zinc-900">
                      {f.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex justify-end pt-1">
              <button
                onClick={() => setSettingsModalOpen(false)}
                className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-[#c9a25e] text-[#1a140f] hover:bg-[#d8b26e]"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cloud Sync Modal */}
      {cloudModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setCloudModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-[#18181c] border border-white/10 p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-base text-white">Cloudflare D1 Sync</h2>
              <button onClick={() => setCloudModalOpen(false)} className="p-1 rounded-lg hover:bg-white/10 text-zinc-400">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Every notebook, page, bookmark, cover style, and vector drawing auto-saves to your live{' '}
              <b className="text-zinc-200">Cloudflare D1</b> database. Use the same Workspace ID on any device to access everything anywhere.
            </p>
            <div>
              <label className="block text-[11px] uppercase tracking-wider text-zinc-500 mb-1">Workspace ID</label>
              <input
                value={wsInput}
                onChange={(e) => setWsInput(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-black/40 border border-white/10 text-xs text-zinc-100 focus:outline-none focus:border-[#c9a25e]"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => {
                  const id = wsInput.trim() || 'default';
                  store.setWorkspaceId(id);
                  setCloudModalOpen(false);
                }}
                className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-[#c9a25e] text-[#1a140f] hover:bg-[#d8b26e]"
              >
                Save & Sync
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
