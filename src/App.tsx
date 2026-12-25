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
  Moon,
  PenTool,
  Plus,
  Printer,
  Redo2,
  Search,
  Settings,
  Sparkles,
  Square,
  Sun,
  Trash2,
  Type,
  Undo2,
  Volume2,
  VolumeX,
  X
} from 'lucide-react';
import { BookPage } from './components/BookPage';
import { HomeDashboard } from './components/HomeDashboard';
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

const THEME_KEY = 'folio_studio_theme';

export default function App() {
  const store = useFolioStore();
  const { activeNotebook, state, openTabs, syncStatus, workspaceId } = store;

  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    try {
      const saved = localStorage.getItem(THEME_KEY);
      if (saved === 'light' || saved === 'dark') return saved;
    } catch {
      /* ignore */
    }
    return 'dark';
  });
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [view, setView] = useState<'home' | 'editor'>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('notebook') ? 'editor' : 'home';
  });
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [tool, setTool] = useState<DrawTool>('type');
  const [readMode, setReadMode] = useState(false);
  const [inkColor, setInkColor] = useState('#29231d');
  const [brushSize, setBrushSize] = useState(2.6);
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
    document.documentElement.setAttribute('data-theme', theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'light' ? '#f3f0ea' : '#131210');
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      /* ignore */
    }
  }, [theme]);

  useEffect(() => {
    const onResize = () => setWinWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    document.body.classList.toggle('focus-mode', focusMode);
  }, [focusMode]);

  const isSpread = state.spreadMode !== false && winWidth >= 1024;
  const soundEnabled = state.soundEnabled !== false;

  const leftIdx =
    isSpread && state.currentPageIndex % 2 !== 0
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

  const handlePaperTintChange = (tint: PaperTint) => {
    store.updateNotebookMeta({ paperTint: tint });
    if (tint === 'midnight' && (inkColor === '#29231d' || inkColor === '#2b2520' || inkColor === '#18181b')) {
      setInkColor('#ebe5da');
    } else if (tint !== 'midnight' && (inkColor === '#ebe5da' || inkColor === '#e9e4d8')) {
      setInkColor('#29231d');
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
    window.setTimeout(() => setFlipAnim(null), 520);
  };

  const goPrevPage = () => {
    if (leftIdx <= 0) return;
    triggerFlip('prev', isSpread ? leftIdx - 2 : leftIdx - 1);
  };

  const goNextPage = () => {
    const step = isSpread ? 2 : 1;
    triggerFlip('next', leftIdx + step);
  };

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

  const totalBookmarks = useMemo(
    () => activeNotebook.pages.filter((p) => p.bookmarked).length,
    [activeNotebook.pages]
  );

  const handleExportBackup = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `folio-studio-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportBackup = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'));
        if (store.replaceAllState(parsed)) {
          setSelectedFolderId(null);
          setView('home');
        } else {
          alert('Invalid backup file.');
        }
      } catch {
        alert('Could not read backup file.');
      }
    };
    reader.readAsText(file);
  };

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
      cream: '#f6f0e1',
      sage: '#ebf0e7',
      sepia: '#efe3cc',
      blush: '#f5ebe8',
      sky: '#e9f0f5',
      midnight: '#1c1b1f'
    };
    ctx.fillStyle = tintColors[activeNotebook.paperTint] || '#f6f0e1';
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.drawImage(c, 0, 0);
    const a = document.createElement('a');
    a.href = out.toDataURL('image/png');
    a.download = `${activeNotebook.name.replace(/\s+/g, '-')}-p${focusedPageIdx + 1}.png`;
    a.click();
  };

  const handleCreateNotebook = (folderOverride?: string | null) => {
    const targetFolder = typeof folderOverride === 'undefined' ? selectedFolderId : folderOverride;
    const name = prompt('Notebook name:', 'Untitled Notebook');
    if (name) {
      store.createNotebook(name, targetFolder);
      setView('editor');
      setSidebarOpen(false);
    }
  };

  const handleCreateFolder = () => {
    const name = prompt('Folder name:', 'New Folder');
    if (name) store.createFolder(name, selectedFolderId);
  };

  const statusBadge = {
    synced: { color: 'var(--status-synced)', label: 'Synced', pulse: false },
    syncing: { color: 'var(--status-syncing)', label: 'Syncing…', pulse: true },
    local: { color: 'var(--status-local)', label: 'Local', pulse: false },
    error: { color: 'var(--status-error)', label: 'Retry sync', pulse: false }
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
    <div className="flex h-[100dvh] w-screen overflow-hidden" style={{ color: 'var(--ink-primary)' }}>
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="folio-backdrop fixed inset-0 z-30 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Quiet Warm Sidebar */}
      <aside
        className={`folio-sidebar fixed lg:static inset-y-0 left-0 z-40 w-[250px] shrink-0 flex flex-col transition-transform duration-200 ease-out ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        {/* Brand */}
        <div
          className="flex items-center justify-between px-4 h-12 border-b shrink-0"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          <button
            onClick={() => {
              setView('home');
              setSidebarOpen(false);
            }}
            className="flex items-center gap-2.5 text-left"
          >
            <div
              className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
              style={{
                background: 'var(--accent)',
                color: 'var(--accent-ink)',
                boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.2)'
              }}
            >
              <BookOpen className="w-3.5 h-3.5" strokeWidth={2} />
            </div>
            <span
              className="folio-serif font-medium text-[16px] tracking-[-0.01em]"
              style={{ color: 'var(--ink-primary)' }}
            >
              Folio Studio
            </span>
          </button>
          <button
            className="lg:hidden folio-btn-quiet p-1.5 rounded-lg"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close sidebar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search & Quiet Quick Actions */}
        <div className="p-3 space-y-2 border-b" style={{ borderColor: 'var(--border-hairline)' }}>
          <div className="relative">
            <Search
              className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ color: 'var(--ink-faint)' }}
            />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search library…"
              className="folio-input w-full pl-8 pr-3 py-1.5 rounded-lg text-xs"
            />
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              onClick={() => handleCreateNotebook()}
              className="folio-btn-primary flex items-center justify-center gap-1 py-1.5 rounded-lg text-xs font-medium"
            >
              <Plus className="w-3.5 h-3.5" /> New Book
            </button>
            <button
              onClick={handleCreateFolder}
              className="folio-btn-secondary flex items-center justify-center gap-1 py-1.5 rounded-lg text-xs font-medium"
            >
              <FolderPlus className="w-3.5 h-3.5" style={{ color: 'var(--ink-muted)' }} /> Folder
            </button>
          </div>
        </div>

        {/* Navigation Tree */}
        <div className="flex-1 overflow-y-auto px-2.5 py-3 space-y-0.5">
          <button
            onClick={() => {
              setSelectedFolderId(null);
              setView('home');
              setSidebarOpen(false);
            }}
            className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[12.5px] transition ${
              view === 'home' && selectedFolderId === null ? 'folio-chip-active' : 'folio-btn-quiet'
            }`}
          >
            <span className="flex items-center gap-2">
              <Home className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>Library</span>
            </span>
            <span className="text-[11px] tabular-nums opacity-65">{state.notebooks.length}</span>
          </button>

          <div
            className="text-[10px] font-medium uppercase tracking-[0.09em] px-2.5 pt-5 pb-1.5"
            style={{ color: 'var(--ink-faint)' }}
          >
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
                className={`group flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[12.5px] cursor-pointer transition ${
                  isSel ? 'folio-chip-active' : 'folio-btn-quiet'
                }`}
              >
                <span className="flex items-center gap-2 truncate">
                  <Folder
                    className="w-3.5 h-3.5 shrink-0"
                    style={{ color: folder.color, fill: `${folder.color}26` }}
                    strokeWidth={1.75}
                  />
                  <span className="truncate">{folder.name}</span>
                </span>
                <div className="flex items-center gap-1 shrink-0">
                  <span className="text-[11px] tabular-nums opacity-60">{count}</span>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      if (confirm(`Delete folder "${folder.name}"? (Notebooks stay in Library)`)) {
                        store.deleteFolder(folder.id);
                        if (isSel) setSelectedFolderId(null);
                      }
                    }}
                    className="reveal-on-hover p-0.5 rounded hover:opacity-100"
                    style={{ color: 'var(--ink-muted)' }}
                    onMouseEnter={(e) => (e.currentTarget.style.color = 'var(--danger-text)')}
                    onMouseLeave={(e) => (e.currentTarget.style.color = 'var(--ink-muted)')}
                    title="Delete folder"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            );
          })}

          <div
            className="text-[10px] font-medium uppercase tracking-[0.09em] px-2.5 pt-5 pb-1.5"
            style={{ color: 'var(--ink-faint)' }}
          >
            Notebooks · {filteredNotebooks.length}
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
                className={`group flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[12.5px] cursor-pointer transition ${
                  active ? 'font-medium' : 'folio-btn-quiet'
                }`}
                style={
                  active
                    ? { background: 'var(--surface-3)', color: 'var(--ink-primary)' }
                    : undefined
                }
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2.5 h-3.5 rounded-[2px] shrink-0 relative overflow-hidden"
                    style={{ background: nb.coverColor, boxShadow: '0 1px 2px rgba(0,0,0,0.2)' }}
                  >
                    <span className="absolute inset-y-0 left-0 w-[2px] bg-black/25" />
                  </span>
                  <span className="truncate">{nb.name}</span>
                </div>
                <div className="reveal-on-hover flex items-center gap-0.5 shrink-0">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      openInNewBrowserTab(nb.id);
                    }}
                    className="p-1 rounded hover:opacity-100"
                    style={{ color: 'var(--ink-muted)' }}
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
                      className="p-1 rounded hover:opacity-100"
                      style={{ color: 'var(--ink-muted)' }}
                      onMouseEnter={(e) => (e.currentTarget.style.color = 'var(--danger-text)')}
                      onMouseLeave={(e) => (e.currentTarget.style.color = 'var(--ink-muted)')}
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
          className="folio-btn-secondary m-3 px-3 py-2 rounded-xl flex items-center justify-between text-[12px]"
        >
          <span className="flex items-center gap-2" style={{ color: 'var(--ink-secondary)' }}>
            <span
              className={`w-2 h-2 rounded-full ${statusBadge.pulse ? 'animate-pulse' : ''}`}
              style={{ background: statusBadge.color }}
            />
            <span>{statusBadge.label}</span>
          </span>
          <Cloud className="w-3.5 h-3.5" style={{ color: 'var(--ink-muted)' }} />
        </button>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col min-w-0 h-full">
        {/* Discreet Multi-Tab Top Bar */}
        <header className="folio-header shrink-0 flex items-center gap-1 px-2.5 h-12 overflow-x-auto">
          <button
            className="lg:hidden folio-btn-quiet p-1.5 rounded-lg shrink-0"
            onClick={() => setSidebarOpen(true)}
            title="Menu"
          >
            <Menu className="w-4 h-4" />
          </button>

          <button
            onClick={() => setView('home')}
            className={`shrink-0 flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs transition ${
              view === 'home' ? 'folio-chip-active' : 'folio-btn-quiet'
            }`}
          >
            <Home className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>Home</span>
          </button>

          <div className="w-px h-4 folio-divider mx-1 shrink-0" />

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
                className="group relative shrink-0 flex items-center gap-1.5 pl-2.5 pr-1 py-1.5 rounded-lg text-xs cursor-pointer max-w-[190px] transition"
                style={{
                  background: active ? 'var(--surface-3)' : 'transparent',
                  color: active ? 'var(--ink-primary)' : 'var(--ink-muted)',
                  fontWeight: active ? 500 : 400
                }}
              >
                <span
                  className="w-2 h-2.5 rounded-[2px] shrink-0"
                  style={{ background: nb.coverColor, boxShadow: '0 0 0 1px rgba(0,0,0,0.12)' }}
                />
                <span className="truncate">{nb.name}</span>
                <div className={`flex items-center gap-0.5 shrink-0 ${active ? 'opacity-70 hover:opacity-100' : 'reveal-on-hover'}`}>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      openInNewBrowserTab(nb.id);
                    }}
                    className="p-0.5 rounded hover:opacity-100"
                    title="Open in new tab"
                  >
                    <ExternalLink className="w-2.5 h-2.5" />
                  </button>
                  {openTabs.length > 1 && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        store.closeTab(nb.id);
                      }}
                      className="p-0.5 rounded hover:opacity-100"
                      title="Close tab"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
                {active && (
                  <span
                    className="absolute bottom-0 left-2.5 right-2.5 h-[1.5px] rounded-full"
                    style={{ background: 'var(--accent)' }}
                  />
                )}
              </div>
            );
          })}

          <div className="ml-auto flex items-center gap-0.5 pl-2 shrink-0">
            <button
              onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
              className="folio-btn-quiet p-1.5 rounded-lg"
              title={`Switch to ${theme === 'dark' ? 'Warm Linen light' : 'Espresso dark'} theme`}
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </button>
            <button
              onClick={store.toggleSound}
              className="folio-btn-quiet p-1.5 rounded-lg"
              title={`Page flip sound: ${soundEnabled ? 'On' : 'Muted'}`}
            >
              {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            </button>
            <button
              onClick={() => setFocusMode((v) => !v)}
              className="hidden sm:inline-flex folio-btn-quiet p-1.5 rounded-lg"
              title="Toggle Zen Focus Mode"
            >
              {focusMode ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </button>
          </div>
        </header>

        {/* HOME FILE MANAGER */}
        {view === 'home' ? (
          <HomeDashboard
            folders={state.folders}
            notebooks={state.notebooks}
            selectedFolderId={selectedFolderId}
            search={search}
            statusLabel={statusBadge.label}
            onSelectFolder={setSelectedFolderId}
            onOpenNotebook={(nbId) => {
              store.openNotebook(nbId);
              setView('editor');
            }}
            onOpenInNewTab={openInNewBrowserTab}
            onCreateNotebook={handleCreateNotebook}
            onDuplicateNotebook={store.duplicateNotebook}
            onDeleteNotebook={store.deleteNotebook}
            onMoveNotebook={store.moveNotebookToFolder}
            onCreateFolder={store.createFolder}
            onUpdateFolder={store.updateFolder}
            onDeleteFolder={store.deleteFolder}
            onExportBackup={handleExportBackup}
            onImportBackup={handleImportBackup}
          />
        ) : (
          /* OPEN NOTEBOOK SPREAD STAGE */
          <div className="flex-1 flex flex-col min-h-0 animate-folio-in">
            {/* Calm Uncluttered Tool Strip */}
            <div className="folio-toolbar no-print shrink-0 flex items-center gap-1.5 px-3 py-1.5 overflow-x-auto">
              <div className="folio-segmented flex items-center gap-0.5 p-0.5 rounded-lg shrink-0">
                {tools.map((t) => {
                  const isActive = tool === t.id;
                  return (
                    <button
                      key={t.id}
                      onClick={() => setTool(t.id)}
                      className="flex items-center gap-1 px-2 py-1 rounded-md text-[11.5px] transition"
                      style={
                        isActive
                          ? { background: 'var(--accent)', color: 'var(--accent-ink)', fontWeight: 500 }
                          : { color: 'var(--ink-muted)' }
                      }
                      title={t.label}
                    >
                      {t.icon}
                      <span className="hidden xl:inline">{t.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="w-px h-4 folio-divider mx-0.5 shrink-0" />

              <div className="flex items-center gap-1.5 shrink-0">
                <input
                  type="range"
                  min={1}
                  max={14}
                  value={brushSize}
                  onChange={(e) => setBrushSize(Number(e.target.value))}
                  className="w-12 sm:w-14 cursor-pointer"
                  style={{ accentColor: 'var(--accent)' }}
                  title="Brush size"
                />
                <input
                  type="color"
                  value={inkColor}
                  onChange={(e) => setInkColor(e.target.value)}
                  className="w-5 h-5 rounded-md bg-transparent border-0 cursor-pointer"
                  title="Ink color"
                />
                <button onClick={handleUndo} className="folio-btn-quiet p-1.5 rounded-md" title="Undo stroke">
                  <Undo2 className="w-3.5 h-3.5" />
                </button>
                <button onClick={handleRedo} className="folio-btn-quiet p-1.5 rounded-md" title="Redo stroke">
                  <Redo2 className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={handleClearDrawings}
                  className="p-1.5 rounded-md transition"
                  style={{ color: 'var(--danger-text)' }}
                  onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--danger-soft)')}
                  onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                  title="Clear drawings on active page"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
                <button onClick={exportPng} className="folio-btn-quiet p-1.5 rounded-md" title="Download page drawing as PNG">
                  <ImageDown className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="w-px h-4 folio-divider mx-0.5 shrink-0" />

              <button
                onClick={() => {
                  const { text } = autoArrangeText(focusedPage.content);
                  store.updatePageByIndex(focusedPageIdx, { content: text });
                }}
                className="folio-btn-quiet flex items-center gap-1 px-2 py-1 rounded-md text-[11.5px] shrink-0"
                style={{ color: 'var(--accent-text)' }}
                title="Auto-arrange tables & lists"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Arrange</span>
              </button>

              <button
                onClick={() => setReadMode((v) => !v)}
                className={`flex items-center gap-1 px-2 py-1 rounded-md text-[11.5px] shrink-0 transition ${
                  readMode ? 'folio-chip-active' : 'folio-btn-quiet'
                }`}
                title="Toggle clickable links inline"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{readMode ? 'Edit' : 'Links'}</span>
              </button>

              <div className="ml-auto flex items-center gap-1.5 shrink-0">
                <select
                  value={activeNotebook.font}
                  onChange={(e) => store.updateNotebookMeta({ font: e.target.value })}
                  className="folio-select hidden md:block text-[11.5px] rounded-md px-2 py-1 shrink-0 cursor-pointer"
                  title="Notebook font"
                >
                  {NOTEBOOK_FONTS.map((f) => (
                    <option key={f.value} value={f.value}>
                      {f.label}
                    </option>
                  ))}
                </select>

                <select
                  value={activeNotebook.paperStyle}
                  onChange={(e) => store.updateNotebookMeta({ paperStyle: e.target.value as PaperStyle })}
                  className="folio-select text-[11.5px] rounded-md px-2 py-1 shrink-0 cursor-pointer"
                  title="Paper ruling"
                >
                  {PAPER_STYLES.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>

                <select
                  value={activeNotebook.paperTint}
                  onChange={(e) => handlePaperTintChange(e.target.value as PaperTint)}
                  className="folio-select text-[11.5px] rounded-md px-2 py-1 shrink-0 cursor-pointer"
                  title="Paper tint"
                >
                  {PAPER_TINTS.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>

                <button
                  onClick={store.toggleSpreadMode}
                  className={`hidden lg:flex items-center gap-1 px-2 py-1 rounded-md text-[11.5px] shrink-0 transition ${
                    isSpread ? 'folio-chip-active' : 'folio-btn-quiet'
                  }`}
                  title="Toggle 2-Page Spread / Single Page"
                >
                  <Columns2 className="w-3.5 h-3.5" />
                  <span>{isSpread ? 'Spread' : 'Single'}</span>
                </button>

                <button
                  onClick={() => setPagesDrawerOpen(true)}
                  className="folio-btn-quiet flex items-center gap-1 px-2 py-1 rounded-md text-[11.5px] shrink-0"
                  title="Pages & Bookmarks"
                >
                  <List className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Pages</span>
                </button>

                <button
                  onClick={() => window.print()}
                  className="folio-btn-quiet p-1.5 rounded-md shrink-0"
                  title="Print / Save as PDF"
                >
                  <Printer className="w-3.5 h-3.5" />
                </button>

                <button
                  onClick={() => setSettingsModalOpen(true)}
                  className="folio-btn-quiet p-1.5 rounded-md shrink-0"
                  title="Book Settings (Rename, Cover Color, Binding, Font, Folder)"
                >
                  <Settings className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* PHYSICAL HARDCOVER BOOK STAGE */}
            <div className={`book-stage paper-${activeNotebook.paperTint}`}>
              <div
                className={`book-cover ${isSpread ? '' : 'single-mode'}`}
                data-paper-style={activeNotebook.paperStyle}
                style={
                  {
                    '--cover-color': activeNotebook.coverColor,
                    '--page-font': activeNotebook.font || "'Newsreader', 'Lora', Georgia, serif"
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
                  <div
                    className={`flip-overlay ${
                      flipAnim === 'next' ? 'flip-next' : flipAnim === 'prev' ? 'flip-prev' : ''
                    }`}
                  >
                    <div className="flip-sheet" />
                  </div>
                </div>
              </div>
            </div>

            {/* Calm Bottom Page-Turn Strip */}
            <div className="no-print shrink-0 flex items-center justify-center gap-2.5 px-4 py-2.5 text-xs">
              <button
                disabled={leftIdx <= 0}
                onClick={goPrevPage}
                className="folio-btn-secondary flex items-center gap-1 px-3 py-1 rounded-full disabled:opacity-30 font-medium"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Prev</span>
              </button>

              <div className="folio-bar flex items-center gap-1.5 px-3 py-1 rounded-full tabular-nums">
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
                  className="w-9 text-center bg-transparent focus:outline-none font-medium"
                  style={{ color: 'var(--ink-primary)' }}
                />
                <span style={{ color: 'var(--ink-muted)' }}>of {activeNotebook.pages.length}</span>
                {totalBookmarks > 0 && (
                  <button
                    onClick={() => {
                      setIndexFilter('bookmarked');
                      setPagesDrawerOpen(true);
                    }}
                    className="ml-1 inline-flex items-center gap-0.5 transition hover:opacity-80"
                    style={{ color: 'var(--accent-text)' }}
                    title="View bookmarked pages"
                  >
                    <Bookmark className="w-3 h-3 fill-current" />
                    <span>{totalBookmarks}</span>
                  </button>
                )}
              </div>

              <button
                onClick={goNextPage}
                className="folio-btn-primary flex items-center gap-1 px-3 py-1 rounded-full font-medium"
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
          className="folio-backdrop fixed inset-0 z-50 flex justify-end"
          onClick={() => setPagesDrawerOpen(false)}
        >
          <div
            className="folio-drawer w-full max-w-xs h-full flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="flex items-center justify-between px-4 py-3.5 border-b"
              style={{ borderColor: 'var(--border-hairline)' }}
            >
              <h2 className="folio-serif font-medium text-base">Pages & Bookmarks</h2>
              <button onClick={() => setPagesDrawerOpen(false)} className="folio-btn-quiet p-1 rounded-lg">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 border-b" style={{ borderColor: 'var(--border-hairline)' }}>
              <div className="folio-segmented grid grid-cols-2 p-0.5 rounded-lg text-xs">
                <button
                  onClick={() => setIndexFilter('all')}
                  className={`py-1.5 rounded-md transition ${indexFilter === 'all' ? 'folio-seg-active font-medium' : ''}`}
                  style={indexFilter === 'all' ? undefined : { color: 'var(--ink-muted)' }}
                >
                  All ({activeNotebook.pages.length})
                </button>
                <button
                  onClick={() => setIndexFilter('bookmarked')}
                  className={`py-1.5 rounded-md transition ${
                    indexFilter === 'bookmarked' ? 'folio-seg-active font-medium' : ''
                  }`}
                  style={indexFilter === 'bookmarked' ? undefined : { color: 'var(--ink-muted)' }}
                >
                  Bookmarked ({totalBookmarks})
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-2.5 space-y-1">
              {indexedPages.length === 0 ? (
                <div className="text-xs text-center py-10" style={{ color: 'var(--ink-muted)' }}>
                  No pages match this filter.
                </div>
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
                      className={`group flex items-center justify-between gap-2 px-3 py-2 rounded-lg cursor-pointer transition ${
                        isCurrent ? 'folio-chip-active' : 'folio-btn-quiet'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-medium flex items-center gap-1.5 truncate">
                          {p.bookmarked && (
                            <Bookmark
                              className="w-3 h-3 fill-current shrink-0"
                              style={{ color: 'var(--accent)' }}
                            />
                          )}
                          <span className="truncate">
                            Page {idx + 1}
                            {p.title ? ` — ${p.title}` : ''}
                          </span>
                        </div>
                        <div className="text-[10.5px] opacity-60 truncate mt-0.5">{p.date}</div>
                      </div>
                      {activeNotebook.pages.length > 1 && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            if (confirm(`Delete Page ${idx + 1}?`)) store.deletePage(idx);
                          }}
                          className="reveal-on-hover p-1 rounded shrink-0"
                          style={{ color: 'var(--ink-muted)' }}
                          onMouseEnter={(e) => (e.currentTarget.style.color = 'var(--danger-text)')}
                          onMouseLeave={(e) => (e.currentTarget.style.color = 'var(--ink-muted)')}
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

            <div className="p-3 border-t" style={{ borderColor: 'var(--border-hairline)' }}>
              <button
                onClick={() => {
                  store.addPage(true);
                  setPagesDrawerOpen(false);
                }}
                className="folio-btn-primary w-full flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-medium"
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
          className="folio-backdrop fixed inset-0 z-50 flex items-center justify-center p-4"
          onClick={() => setSettingsModalOpen(false)}
        >
          <div
            className="folio-modal w-full max-w-md rounded-2xl p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="folio-serif font-medium text-lg">Book Settings & Binding</h2>
              <button onClick={() => setSettingsModalOpen(false)} className="folio-btn-quiet p-1 rounded-lg">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label
                className="block text-[10.5px] uppercase tracking-[0.08em] font-medium mb-1.5"
                style={{ color: 'var(--ink-muted)' }}
              >
                Notebook Title
              </label>
              <input
                value={activeNotebook.name}
                onChange={(e) => store.updateNotebookMeta({ name: e.target.value })}
                className="folio-input w-full px-3 py-2 rounded-lg text-xs"
              />
            </div>

            <div>
              <label
                className="block text-[10.5px] uppercase tracking-[0.08em] font-medium mb-2"
                style={{ color: 'var(--ink-muted)' }}
              >
                Hardcover Cloth Color
              </label>
              <div className="flex items-center gap-2 flex-wrap">
                {COVER_SWATCHES.map((s) => (
                  <button
                    key={s.hex}
                    onClick={() => store.updateNotebookMeta({ coverColor: s.hex })}
                    className={`w-6 h-6 rounded-full transition ${
                      activeNotebook.coverColor === s.hex ? 'scale-110 ring-2 ring-offset-2' : 'opacity-85 hover:opacity-100'
                    }`}
                    style={
                      {
                        background: s.hex,
                        '--tw-ring-color': 'var(--ink-primary)',
                        '--tw-ring-offset-color': 'var(--surface-elevated)'
                      } as React.CSSProperties
                    }
                    title={s.name}
                  />
                ))}
                <input
                  type="color"
                  value={activeNotebook.coverColor}
                  onChange={(e) => store.updateNotebookMeta({ coverColor: e.target.value })}
                  className="w-6 h-6 rounded-full cursor-pointer bg-transparent border-0"
                  title="Custom cover color"
                />
              </div>
            </div>

            <div>
              <label
                className="block text-[10.5px] uppercase tracking-[0.08em] font-medium mb-1.5"
                style={{ color: 'var(--ink-muted)' }}
              >
                Binding Style
              </label>
              <div className="grid grid-cols-2 gap-2">
                {(['stitched', 'spiral'] as BindingStyle[]).map((b) => {
                  const active = activeNotebook.binding === b;
                  return (
                    <button
                      key={b}
                      onClick={() => store.updateNotebookMeta({ binding: b })}
                      className={`py-2 px-3 rounded-lg text-xs border transition ${
                        active ? 'folio-chip-active' : 'folio-btn-secondary'
                      }`}
                      style={active ? { borderColor: 'var(--accent-border)' } : undefined}
                    >
                      {b === 'stitched' ? 'Stitched Spine' : 'Spiral Wire Rings'}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  className="block text-[10.5px] uppercase tracking-[0.08em] font-medium mb-1.5"
                  style={{ color: 'var(--ink-muted)' }}
                >
                  Writing Font
                </label>
                <select
                  value={activeNotebook.font}
                  onChange={(e) => store.updateNotebookMeta({ font: e.target.value })}
                  className="folio-select w-full px-2.5 py-2 rounded-lg text-xs"
                >
                  {NOTEBOOK_FONTS.map((f) => (
                    <option key={f.value} value={f.value}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  className="block text-[10.5px] uppercase tracking-[0.08em] font-medium mb-1.5"
                  style={{ color: 'var(--ink-muted)' }}
                >
                  Folder
                </label>
                <select
                  value={activeNotebook.folderId || ''}
                  onChange={(e) => store.updateNotebookMeta({ folderId: e.target.value || null })}
                  className="folio-select w-full px-2.5 py-2 rounded-lg text-xs"
                >
                  <option value="">Library (Unfiled)</option>
                  {state.folders.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex justify-end pt-1">
              <button
                onClick={() => setSettingsModalOpen(false)}
                className="folio-btn-primary px-4 py-1.5 rounded-lg text-xs font-medium"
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
          className="folio-backdrop fixed inset-0 z-50 flex items-center justify-center p-4"
          onClick={() => setCloudModalOpen(false)}
        >
          <div
            className="folio-modal w-full max-w-md rounded-2xl p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="folio-serif font-medium text-lg">Cloudflare D1 Sync</h2>
              <button onClick={() => setCloudModalOpen(false)} className="folio-btn-quiet p-1 rounded-lg">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--ink-muted)' }}>
              Every notebook, page, bookmark, cover style, and vector drawing auto-saves to your live{' '}
              <span className="font-medium" style={{ color: 'var(--ink-primary)' }}>
                Cloudflare D1
              </span>{' '}
              database. Use the same Workspace ID on any device to access everything seamlessly.
            </p>
            <div>
              <label
                className="block text-[10.5px] uppercase tracking-[0.08em] font-medium mb-1.5"
                style={{ color: 'var(--ink-muted)' }}
              >
                Workspace ID
              </label>
              <input
                value={wsInput}
                onChange={(e) => setWsInput(e.target.value)}
                className="folio-input w-full px-3 py-2 rounded-lg text-xs"
              />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                onClick={() => setCloudModalOpen(false)}
                className="folio-btn-secondary px-3.5 py-1.5 rounded-lg text-xs font-medium"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  const id = wsInput.trim() || 'default';
                  store.setWorkspaceId(id);
                  setCloudModalOpen(false);
                }}
                className="folio-btn-primary px-4 py-1.5 rounded-lg text-xs font-medium"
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
