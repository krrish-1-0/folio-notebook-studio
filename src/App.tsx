import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Circle,
  Cloud,
  Eraser,
  ExternalLink,
  Folder,
  FolderPlus,
  Highlighter,
  Home,
  ImageDown,
  Menu,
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
  X
} from 'lucide-react';
import { DrawingCanvas } from './components/DrawingCanvas';
import { useFolioStore } from './store/useFolioStore';
import { DrawTool, PaperStyle, PaperTint, Stroke } from './types';
import { autoArrangeText } from './utils/autoArrange';

const URL_REGEX =
  /((?:https?:\/\/|www\.)[^\s<>)"']+|(?<![@\w])(?:[a-z0-9-]+\.)+(?:com|in|org|net|io|app|dev|co|ai|me|xyz|gov|edu|info|gg|tv)(?:\/[^\s<>)"']*)?)/gi;
const URL_TEST =
  /^(?:https?:\/\/|www\.)[^\s<>)"']+$|^(?:[a-z0-9-]+\.)+(?:com|in|org|net|io|app|dev|co|ai|me|xyz|gov|edu|info|gg|tv)(?:\/[^\s<>)"']*)?$/i;

export default function App() {
  const store = useFolioStore();
  const { activeNotebook, activePage, state, openTabs, syncStatus, workspaceId } = store;

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [view, setView] = useState<'home' | 'editor'>('home');
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [tool, setTool] = useState<DrawTool>('type');
  const [readMode, setReadMode] = useState(false);
  const [inkColor, setInkColor] = useState('#18181b');
  const [brushSize, setBrushSize] = useState(3);
  const [redoStack, setRedoStack] = useState<Stroke[]>([]);
  const [cloudModalOpen, setCloudModalOpen] = useState(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [wsInput, setWsInput] = useState(workspaceId);
  const canvasRef = useRef<HTMLCanvasElement>(null);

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

  const detectedLinks = useMemo(() => {
    const text = `${activePage.title || ''}\n${activePage.content || ''}`;
    const matches = text.match(URL_REGEX) || [];
    const seen = new Set<string>();
    return matches
      .map((raw) => raw.replace(/[.,;:!?]+$/, ''))
      .filter((u) => {
        const key = u.toLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .map((u) => ({
        label: u.replace(/^https?:\/\//i, ''),
        href: /^https?:\/\//i.test(u) ? u : `https://${u}`
      }));
  }, [activePage.title, activePage.content]);

  const totalPages = useMemo(
    () => state.notebooks.reduce((sum, n) => sum + n.pages.length, 0),
    [state.notebooks]
  );
  const wordCount = useMemo(() => {
    const t = (activePage.content || '').trim();
    return t ? t.split(/\s+/).length : 0;
  }, [activePage.content]);

  const openInNewBrowserTab = (nbId: string) => {
    const url = new URL(window.location.href);
    url.searchParams.set('notebook', nbId);
    if (workspaceId !== 'default') url.searchParams.set('ws', workspaceId);
    window.open(url.toString(), '_blank', 'noopener');
  };

  const handleUndo = () => {
    if (!activePage.strokes.length) return;
    const next = [...activePage.strokes];
    const popped = next.pop()!;
    setRedoStack((r) => [...r, popped]);
    store.setStrokes(next);
  };

  const handleRedo = () => {
    if (!redoStack.length) return;
    const nextRedo = [...redoStack];
    const popped = nextRedo.pop()!;
    setRedoStack(nextRedo);
    store.setStrokes([...activePage.strokes, popped]);
  };

  const exportPng = () => {
    const c = canvasRef.current;
    if (!c) return;
    const out = document.createElement('canvas');
    out.width = c.width;
    out.height = c.height;
    const ctx = out.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = activeNotebook.paperTint === 'midnight' ? '#18181b' : '#fafaf9';
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.drawImage(c, 0, 0);
    const a = document.createElement('a');
    a.href = out.toDataURL('image/png');
    a.download = `${activeNotebook.name.replace(/\s+/g, '-')}-p${state.currentPageIndex + 1}.png`;
    a.click();
  };

  const handleCreateNotebook = () => {
    const name = prompt('Notebook name:', 'Untitled Note');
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

  return (
    <div className="flex h-[100dvh] w-screen overflow-hidden bg-[#0d0d0f] text-zinc-100">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/60 backdrop-blur-sm z-30 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Minimal Sidebar */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-40 w-[264px] shrink-0 bg-[#141417] border-r border-white/[0.07] flex flex-col transition-transform duration-200 ease-out ${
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
            <div className="w-7 h-7 rounded-lg bg-zinc-100 text-zinc-900 flex items-center justify-center shadow-sm">
              <BookOpen className="w-4 h-4" />
            </div>
            <div>
              <div className="font-semibold text-sm tracking-tight text-zinc-100">Folio Studio</div>
              <div className="text-[10px] text-zinc-500">Cloud Notes & Canvas</div>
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
              placeholder="Search notes..."
              className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-white/[0.04] border border-white/[0.08] text-xs text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-white/25"
            />
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              onClick={handleCreateNotebook}
              className="flex items-center justify-center gap-1 py-1.5 rounded-lg text-xs font-medium bg-zinc-100 text-zinc-900 hover:bg-white shadow-sm"
            >
              <Plus className="w-3.5 h-3.5" /> New Note
            </button>
            <button
              onClick={handleCreateFolder}
              className="flex items-center justify-center gap-1 py-1.5 rounded-lg text-xs font-medium bg-white/[0.06] text-zinc-200 hover:bg-white/[0.1]"
            >
              <FolderPlus className="w-3.5 h-3.5" /> Folder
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
                ? 'bg-white/[0.09] text-white font-medium'
                : 'text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-200'
            }`}
          >
            <span className="flex items-center gap-2">
              <Home className="w-3.5 h-3.5" /> Home
            </span>
            <span className="text-[11px] text-zinc-500">{state.notebooks.length}</span>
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
                  isSel ? 'bg-white/[0.09] text-white font-medium' : 'text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-200'
                }`}
              >
                <span className="flex items-center gap-2 truncate">
                  <Folder className="w-3.5 h-3.5 shrink-0 opacity-75" />
                  <span className="truncate">{folder.name}</span>
                </span>
                <div className="flex items-center gap-1 shrink-0">
                  <span className="text-[11px] text-zinc-500">{count}</span>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      if (confirm(`Delete folder "${folder.name}"? (Notes will remain in Home)`)) {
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
                  active ? 'bg-white/[0.09] text-white font-medium' : 'text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-200'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-2 h-2 rounded-full shrink-0" style={{ background: nb.coverColor }} />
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
                      title="Delete"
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
          <Cloud className="w-3.5 h-3.5 text-zinc-400" />
        </button>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col min-w-0 h-full">
        {/* Clean Multi-Tab Top Bar */}
        <header className="shrink-0 flex items-center gap-1 px-2.5 h-11 bg-[#111114] border-b border-white/[0.07] overflow-x-auto">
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
              view === 'home' ? 'bg-white/[0.1] text-white font-medium' : 'text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-200'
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
                className={`group shrink-0 flex items-center gap-1.5 pl-2.5 pr-1 py-1.5 rounded-lg text-xs cursor-pointer max-w-[180px] ${
                  active ? 'bg-white/[0.1] text-white font-medium' : 'text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-200'
                }`}
              >
                <span className="w-2 h-2 rounded-full shrink-0" style={{ background: nb.coverColor }} />
                <span className="truncate">{nb.name}</span>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    openInNewBrowserTab(nb.id);
                  }}
                  className="p-0.5 rounded opacity-0 group-hover:opacity-80 hover:bg-white/10"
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
        </header>

        {/* HOME DASHBOARD VIEW */}
        {view === 'home' ? (
          <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-8 sm:py-8">
            <div className="max-w-5xl mx-auto space-y-6">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">
                    {selectedFolderId
                      ? state.folders.find((f) => f.id === selectedFolderId)?.name || 'Folder'
                      : 'All Notebooks'}
                  </h1>
                  <p className="text-xs text-zinc-400 mt-1">
                    {state.notebooks.length} notebooks · {totalPages} pages · {statusBadge.label}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={handleCreateNotebook}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-zinc-100 text-zinc-900 hover:bg-white shadow-sm"
                  >
                    <Plus className="w-4 h-4" /> New Notebook
                  </button>
                  <button
                    onClick={handleCreateFolder}
                    className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium bg-white/[0.06] hover:bg-white/[0.1] text-zinc-200 border border-white/[0.07]"
                  >
                    <FolderPlus className="w-4 h-4" /> Folder
                  </button>
                </div>
              </div>

              {/* Folder Filter Pills */}
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                <button
                  onClick={() => setSelectedFolderId(null)}
                  className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-medium border ${
                    selectedFolderId === null
                      ? 'bg-zinc-100 text-zinc-900 border-zinc-100'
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
                          ? 'bg-zinc-100 text-zinc-900 border-zinc-100'
                          : 'bg-white/[0.04] text-zinc-400 border-white/[0.08] hover:text-zinc-100'
                      }`}
                    >
                      <Folder className="w-3 h-3" /> {folder.name} ({count})
                    </button>
                  );
                })}
              </div>

              {/* Minimal Cards Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredNotebooks.map((nb) => {
                  const preview = (nb.pages[0]?.content || '').trim().slice(0, 90);
                  return (
                    <div
                      key={nb.id}
                      onClick={() => {
                        store.openNotebook(nb.id);
                        setView('editor');
                      }}
                      className="group rounded-2xl bg-[#16161a] border border-white/[0.08] hover:border-white/20 hover:-translate-y-0.5 hover:shadow-xl p-4 cursor-pointer flex flex-col justify-between min-h-[148px] transition-all duration-200"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: nb.coverColor }} />
                            <h3 className="font-semibold text-sm text-zinc-100 truncate">{nb.name}</h3>
                          </div>
                          <div className="flex items-center gap-0.5 shrink-0">
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                openInNewBrowserTab(nb.id);
                              }}
                              className="p-1.5 rounded-lg opacity-60 hover:opacity-100 hover:bg-white/10"
                              title="Open in new tab"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </button>
                            {state.notebooks.length > 1 && (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (confirm(`Delete "${nb.name}"?`)) store.deleteNotebook(nb.id);
                                }}
                                className="p-1.5 rounded-lg opacity-0 group-hover:opacity-80 hover:text-rose-400"
                                title="Delete"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                        <p className="text-xs text-zinc-400 mt-2.5 line-clamp-2 leading-relaxed">
                          {preview || 'Empty notebook — tap to write or draw.'}
                        </p>
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-zinc-500 mt-4 pt-3 border-t border-white/[0.06]">
                        <span>{nb.pages.length} page{nb.pages.length === 1 ? '' : 's'}</span>
                        <span className="capitalize">{nb.paperStyle} · {nb.paperTint}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          /* EDITOR VIEW */
          <>
            {/* Minimal Floating-Style Toolbar */}
            <div className="shrink-0 flex items-center gap-1.5 px-3 py-2 bg-[#111114] border-b border-white/[0.07] overflow-x-auto">
              <div className="flex items-center gap-0.5 bg-white/[0.04] p-0.5 rounded-xl border border-white/[0.07] shrink-0">
                {tools.map((t) => (
                  <button
                    key={t.id}
                    onClick={() => setTool(t.id)}
                    className={`flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs ${
                      tool === t.id ? 'bg-zinc-100 text-zinc-900 font-semibold shadow-sm' : 'text-zinc-400 hover:text-zinc-100'
                    }`}
                    title={t.label}
                  >
                    {t.icon}
                    <span className="hidden md:inline">{t.label}</span>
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
                  className="w-14 accent-zinc-200 cursor-pointer"
                  title="Brush size"
                />
                <input
                  type="color"
                  value={inkColor}
                  onChange={(e) => setInkColor(e.target.value)}
                  className="w-5 h-5 rounded bg-transparent border-0 cursor-pointer"
                  title="Color"
                />
                <button onClick={handleUndo} className="p-1.5 rounded-lg hover:bg-white/[0.07] text-zinc-300" title="Undo">
                  <Undo2 className="w-3.5 h-3.5" />
                </button>
                <button onClick={handleRedo} className="p-1.5 rounded-lg hover:bg-white/[0.07] text-zinc-300" title="Redo">
                  <Redo2 className="w-3.5 h-3.5" />
                </button>
                <button onClick={() => store.setStrokes([])} className="p-1.5 rounded-lg hover:bg-rose-500/20 text-rose-400" title="Clear drawings">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
                <button onClick={exportPng} className="p-1.5 rounded-lg hover:bg-white/[0.07] text-emerald-400" title="Save PNG">
                  <ImageDown className="w-3.5 h-3.5" />
                </button>
              </div>

              <button
                onClick={() => {
                  const { text } = autoArrangeText(activePage.content);
                  store.updateCurrentPage({ content: text });
                }}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.1] text-zinc-100 text-xs shrink-0"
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
                title="Toggle clickable links"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{readMode ? 'Edit' : 'Links'}</span>
              </button>

              <select
                value={activeNotebook.paperStyle}
                onChange={(e) => store.updateNotebookMeta({ paperStyle: e.target.value as PaperStyle })}
                className="text-xs rounded-lg px-2 py-1.5 bg-white/[0.06] border border-white/[0.08] text-zinc-200 shrink-0"
              >
                <option value="ruled" className="bg-zinc-900">Ruled</option>
                <option value="dots" className="bg-zinc-900">Dots</option>
                <option value="grid" className="bg-zinc-900">Grid</option>
                <option value="blank" className="bg-zinc-900">Blank</option>
              </select>

              <select
                value={activeNotebook.paperTint}
                onChange={(e) => store.updateNotebookMeta({ paperTint: e.target.value as PaperTint })}
                className="text-xs rounded-lg px-2 py-1.5 bg-white/[0.06] border border-white/[0.08] text-zinc-200 shrink-0"
              >
                <option value="cream" className="bg-zinc-900">Light</option>
                <option value="sage" className="bg-zinc-900">Sage</option>
                <option value="sepia" className="bg-zinc-900">Warm</option>
                <option value="midnight" className="bg-zinc-900">Dark</option>
              </select>

              <button
                onClick={() => window.print()}
                className="p-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.1] text-zinc-200 shrink-0"
                title="Print / Save as PDF"
              >
                <Printer className="w-3.5 h-3.5" />
              </button>

              <button
                onClick={() => setSettingsModalOpen(true)}
                className="p-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.1] text-zinc-200 shrink-0"
                title="Notebook settings (Rename, Cover Color, Folder)"
              >
                <Settings className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Minimal Book Sheet with Real Cover Border & Spine */}
            <div className="flex-1 min-h-0 p-2 sm:p-5 flex justify-center overflow-hidden">
              <div
                className={`relative w-full max-w-4xl flex-1 min-h-0 rounded-2xl shadow-[0_24px_60px_rgba(0,0,0,0.55)] overflow-hidden flex flex-col border-[5px] paper-${activeNotebook.paperTint}`}
                style={{
                  borderColor: activeNotebook.coverColor,
                  boxShadow: '0 24px 60px rgba(0,0,0,0.55), inset 14px 0 24px -18px rgba(0,0,0,0.45)'
                }}
              >
                {/* Page Header */}
                <div className="paper-surface flex items-center justify-between gap-2 px-5 py-3 border-b border-black/[0.07] z-10">
                  <input
                    value={activePage.title}
                    onChange={(e) => store.updateCurrentPage({ title: e.target.value })}
                    placeholder="Untitled Page"
                    className="flex-1 bg-transparent font-semibold text-lg sm:text-xl tracking-tight focus:outline-none min-w-0"
                  />
                  <span className="text-[11px] opacity-55 shrink-0">{activePage.date}</span>
                </div>

                {/* Write / Links / Draw Canvas */}
                <div className={`relative flex-1 min-h-0 paper-surface paper-${activeNotebook.paperStyle}`}>
                  {readMode ? (
                    <div className="absolute inset-0 w-full h-full overflow-y-auto p-5 sm:p-6 font-mono text-[13.5px] sm:text-sm leading-[28px] whitespace-pre-wrap break-words z-10">
                      {(activePage.content || 'Nothing written yet. Tap Edit to start writing.').split(URL_REGEX).map((part, i) => {
                        if (!URL_TEST.test(part)) return <React.Fragment key={i}>{part}</React.Fragment>;
                        const clean = part.replace(/[.,;:!?]+$/, '');
                        const trail = part.slice(clean.length);
                        const href = /^https?:\/\//i.test(clean) ? clean : `https://${clean}`;
                        return (
                          <React.Fragment key={i}>
                            <a
                              href={href}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-blue-500 underline decoration-blue-500/60 hover:opacity-80 font-medium"
                            >
                              {clean}
                            </a>
                            {trail}
                          </React.Fragment>
                        );
                      })}
                    </div>
                  ) : (
                    <textarea
                      value={activePage.content}
                      onChange={(e) => store.updateCurrentPage({ content: e.target.value })}
                      onPaste={(e) => {
                        const pasted = e.clipboardData.getData('text/plain');
                        if (!pasted) return;
                        const result = autoArrangeText(pasted);
                        if (result.kind === 'table' || result.kind === 'list') {
                          e.preventDefault();
                          const el = e.currentTarget;
                          const start = el.selectionStart;
                          const end = el.selectionEnd;
                          const before = activePage.content.slice(0, start);
                          const after = activePage.content.slice(end);
                          const next = `${before}${before && !before.endsWith('\n') ? '\n' : ''}${result.text}${after && !after.startsWith('\n') ? '\n' : ''}${after}`;
                          store.updateCurrentPage({ content: next });
                        }
                      }}
                      placeholder="Start writing, paste tables/lists to auto-arrange, or pick a drawing tool above..."
                      className={`absolute inset-0 w-full h-full bg-transparent resize-none p-5 sm:p-6 font-mono text-[13.5px] sm:text-sm leading-[28px] focus:outline-none z-10 ${
                        tool !== 'type' ? 'pointer-events-none select-none' : ''
                      }`}
                    />
                  )}
                  <DrawingCanvas
                    strokes={activePage.strokes || []}
                    tool={tool}
                    color={inkColor}
                    brushSize={brushSize}
                    onChange={(next) => {
                      setRedoStack([]);
                      store.setStrokes(next);
                    }}
                    canvasRef={canvasRef}
                  />
                </div>

                {/* Quick Clickable Links Bar */}
                {detectedLinks.length > 0 && (
                  <div className="paper-surface flex items-center gap-1.5 px-4 py-1.5 border-t border-black/[0.07] overflow-x-auto z-10">
                    <span className="text-[10px] uppercase tracking-wider opacity-50 shrink-0">Links</span>
                    {detectedLinks.map((lnk) => (
                      <a
                        key={lnk.href}
                        href={lnk.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium bg-blue-500/15 text-blue-600 hover:bg-blue-500/25 max-w-[220px]"
                      >
                        <span className="truncate">{lnk.label}</span>
                        <ExternalLink className="w-3 h-3 shrink-0" />
                      </a>
                    ))}
                  </div>
                )}

                {/* Minimal Page Footer */}
                <div className="paper-surface flex items-center justify-between px-4 py-2 border-t border-black/[0.07] text-xs z-10">
                  <button
                    disabled={state.currentPageIndex <= 0}
                    onClick={() => store.setPageIndex(state.currentPageIndex - 1)}
                    className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-black/[0.06] hover:bg-black/[0.12] disabled:opacity-30"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" /> Prev
                  </button>
                  <span className="opacity-65 font-medium">
                    Page {state.currentPageIndex + 1} / {activeNotebook.pages.length}
                    <span className="hidden sm:inline"> · {wordCount} words</span>
                  </span>
                  <button
                    onClick={() =>
                      state.currentPageIndex + 1 < activeNotebook.pages.length
                        ? store.setPageIndex(state.currentPageIndex + 1)
                        : store.addPage()
                    }
                    className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-black/[0.06] hover:bg-black/[0.12]"
                  >
                    {state.currentPageIndex + 1 < activeNotebook.pages.length ? 'Next' : 'New Page'}
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </>
        )}
      </main>

      {/* Notebook Settings Modal */}
      {settingsModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setSettingsModalOpen(false)}>
          <div className="w-full max-w-md rounded-2xl bg-[#18181b] border border-white/10 p-5 space-y-4 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-base text-white">Notebook Settings</h2>
              <button onClick={() => setSettingsModalOpen(false)} className="p-1 rounded-lg hover:bg-white/10 text-zinc-400">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-[11px] uppercase tracking-wider text-zinc-500 mb-1">Notebook Name</label>
              <input
                value={activeNotebook.name}
                onChange={(e) => store.updateNotebookMeta({ name: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-black/40 border border-white/10 text-xs text-zinc-100 focus:outline-none focus:border-white/30"
              />
            </div>

            <div>
              <label className="block text-[11px] uppercase tracking-wider text-zinc-500 mb-1.5">Book Cover Color</label>
              <div className="flex items-center gap-2 flex-wrap">
                {['#2f5241', '#2d3f63', '#944334', '#63324f', '#255259', '#4a3529', '#3f3f46', '#9c7129'].map((hex) => (
                  <button
                    key={hex}
                    onClick={() => store.updateNotebookMeta({ coverColor: hex })}
                    className={`w-7 h-7 rounded-full border-2 transition ${
                      activeNotebook.coverColor === hex ? 'border-white scale-110' : 'border-transparent hover:scale-105'
                    }`}
                    style={{ background: hex }}
                    title={hex}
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
              <label className="block text-[11px] uppercase tracking-wider text-zinc-500 mb-1">Folder</label>
              <select
                value={activeNotebook.folderId || ''}
                onChange={(e) => store.updateNotebookMeta({ folderId: e.target.value || null })}
                className="w-full px-3 py-2 rounded-lg bg-black/40 border border-white/10 text-xs text-zinc-100 focus:outline-none"
              >
                <option value="" className="bg-zinc-900">No Folder (Home)</option>
                {state.folders.map((f) => (
                  <option key={f.id} value={f.id} className="bg-zinc-900">
                    {f.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex justify-end">
              <button
                onClick={() => setSettingsModalOpen(false)}
                className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-zinc-100 text-zinc-900 hover:bg-white"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cloud Sync Modal */}
      {cloudModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setCloudModalOpen(false)}>
          <div className="w-full max-w-md rounded-2xl bg-[#18181b] border border-white/10 p-5 space-y-4 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-base text-white">Cloudflare D1 Sync</h2>
              <button onClick={() => setCloudModalOpen(false)} className="p-1 rounded-lg hover:bg-white/10 text-zinc-400">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Every notebook, page, and drawing auto-saves to your live <b className="text-zinc-200">Cloudflare D1</b> database. Use the same Workspace ID on any device to access everything anywhere.
            </p>
            <div>
              <label className="block text-[11px] uppercase tracking-wider text-zinc-500 mb-1">Workspace ID</label>
              <input
                value={wsInput}
                onChange={(e) => setWsInput(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-black/40 border border-white/10 text-xs text-zinc-100 focus:outline-none focus:border-white/30"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => {
                  const id = wsInput.trim() || 'default';
                  store.setWorkspaceId(id);
                  setCloudModalOpen(false);
                }}
                className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-zinc-100 text-zinc-900 hover:bg-white"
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
