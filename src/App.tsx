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
  FolderPlus,
  Highlighter,
  Home,
  ImageDown,
  Menu,
  Minus,
  PenTool,
  Plus,
  Redo2,
  Search,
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

export default function App() {
  const store = useFolioStore();
  const { activeNotebook, activePage, state, openTabs, syncStatus, workspaceId } = store;

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [view, setView] = useState<'home' | 'editor'>('editor');
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [tool, setTool] = useState<DrawTool>('type');
  const [readMode, setReadMode] = useState(false);
  const [inkColor, setInkColor] = useState('#2b2520');
  const [brushSize, setBrushSize] = useState(3);
  const [redoStack, setRedoStack] = useState<Stroke[]>([]);
  const [cloudModalOpen, setCloudModalOpen] = useState(false);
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
    const matches =
      text.match(/(?:https?:\/\/|www\.)[^\s<>)"']+|(?<![@\w])(?:[a-z0-9-]+\.)+(?:com|in|org|net|io|app|dev|co|ai|me|xyz|gov|edu|info|gg|tv)(?:\/[^\s<>)"']*)?/gi) || [];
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
    ctx.fillStyle = activeNotebook.paperTint === 'midnight' ? '#1e2228' : '#f5efe0';
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.drawImage(c, 0, 0);
    const a = document.createElement('a');
    a.href = out.toDataURL('image/png');
    a.download = `${activeNotebook.name.replace(/\s+/g, '-')}-p${state.currentPageIndex + 1}.png`;
    a.click();
  };

  const statusBadge = {
    synced: { dot: 'bg-emerald-400', label: 'Cloud Synced' },
    syncing: { dot: 'bg-amber-300 animate-pulse', label: 'Saving...' },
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
    <div className="flex h-[100dvh] w-screen overflow-hidden bg-[#1b1612] text-[#f3ead8]">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/60 z-30 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-40 w-64 shrink-0 bg-[#221c17] border-r border-white/10 flex flex-col transition-transform duration-200 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#c9a25e] to-[#9b7232] flex items-center justify-center text-[#1e1812]">
              <BookOpen className="w-4 h-4" />
            </div>
            <div>
              <div className="font-serif font-semibold text-sm text-[#f5ebd8]">Folio Studio v2</div>
              <div className="text-[10px] text-[#a99b87]">React · TS · Cloudflare D1</div>
            </div>
          </div>
          <button className="lg:hidden p-1 rounded hover:bg-white/10" onClick={() => setSidebarOpen(false)}>
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3 space-y-2 border-b border-white/10">
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 opacity-50" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search notebooks..."
              className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-white/5 border border-white/10 text-xs focus:outline-none focus:border-[#c9a25e]/70"
            />
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              onClick={() => {
                setView('home');
                setSidebarOpen(false);
              }}
              className={`col-span-2 flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-medium transition ${
                view === 'home' ? 'bg-[#c9a25e]/25 text-[#f8e6bd] border border-[#c9a25e]/40' : 'bg-white/5 hover:bg-white/10 text-[#d7cbb9]'
              }`}
            >
              <Home className="w-3.5 h-3.5" /> Home / All Notebooks
            </button>
            <button
              onClick={() => {
                const name = prompt('Notebook name:', 'New Notebook');
                if (name) {
                  store.createNotebook(name, selectedFolderId);
                  setView('editor');
                }
              }}
              className="flex items-center justify-center gap-1 py-1.5 rounded-lg text-xs font-semibold bg-[#c9a25e] text-[#1e1812] hover:bg-[#d8b26e] transition"
            >
              <Plus className="w-3.5 h-3.5" /> Notebook
            </button>
            <button
              onClick={() => {
                const name = prompt('Folder name:', 'New Folder');
                if (name) store.createFolder(name);
              }}
              className="flex items-center justify-center gap-1 py-1.5 rounded-lg text-xs bg-white/10 hover:bg-white/15 transition"
            >
              <FolderPlus className="w-3.5 h-3.5 text-[#c9a25e]" /> Folder
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-2.5 space-y-1">
          <div className="text-[10px] uppercase tracking-wider text-[#9c8f7d] px-2 mb-1">
            Folders ({state.folders.length})
          </div>
          <button
            onClick={() => setSelectedFolderId(null)}
            className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition ${
              selectedFolderId === null ? 'bg-white/10 text-[#f8e6bd] font-medium' : 'text-[#cbbda9] hover:bg-white/5'
            }`}
          >
            <span>All Notebooks</span>
            <span className="opacity-60">{state.notebooks.length}</span>
          </button>
          {state.folders.map((folder) => {
            const count = state.notebooks.filter((n) => n.folderId === folder.id).length;
            const isSel = selectedFolderId === folder.id;
            return (
              <div
                key={folder.id}
                onClick={() => {
                  setSelectedFolderId(folder.id);
                  setView('home');
                }}
                className={`group flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs cursor-pointer transition ${
                  isSel ? 'bg-[#c9a25e]/20 text-[#f8e6bd] font-medium' : 'text-[#cbbda9] hover:bg-white/5'
                }`}
              >
                <span className="truncate">📁 {folder.name}</span>
                <div className="flex items-center gap-1">
                  <span className="opacity-60">{count}</span>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      if (confirm(`Delete folder "${folder.name}"? (Notebooks will be kept)`)) {
                        store.deleteFolder(folder.id);
                        if (isSel) setSelectedFolderId(null);
                      }
                    }}
                    className="p-0.5 rounded opacity-0 group-hover:opacity-80 hover:text-rose-300"
                    title="Delete folder"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            );
          })}

          <div className="text-[10px] uppercase tracking-wider text-[#9c8f7d] px-2 pt-3 mb-1">
            Notebooks ({filteredNotebooks.length})
          </div>
          {filteredNotebooks.map((nb) => {
            const active = nb.id === activeNotebook.id;
            return (
              <div
                key={nb.id}
                onClick={() => {
                  store.openNotebook(nb.id);
                  setView('editor');
                  setSidebarOpen(false);
                }}
                className={`group flex items-center justify-between px-2.5 py-2 rounded-lg text-xs cursor-pointer transition ${
                  active ? 'bg-[#c9a25e]/20 text-[#f8e6bd] font-medium' : 'hover:bg-white/5 text-[#d7cbb9]'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-2.5 h-3.5 rounded-[2px] shrink-0 border border-white/25" style={{ background: nb.coverColor }} />
                  <span className="truncate">{nb.name}</span>
                </div>
                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      openInNewBrowserTab(nb.id);
                    }}
                    className="p-1 rounded opacity-70 hover:opacity-100 hover:bg-white/10"
                    title="Open in new browser tab"
                  >
                    <ExternalLink className="w-3 h-3" />
                  </button>
                  {state.notebooks.length > 1 && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        if (confirm(`Delete "${nb.name}"?`)) store.deleteNotebook(nb.id);
                      }}
                      className="p-1 rounded opacity-0 group-hover:opacity-80 hover:text-rose-300"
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

        <button
          onClick={() => {
            setWsInput(workspaceId);
            setCloudModalOpen(true);
          }}
          className="m-2.5 px-3 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 flex items-center justify-between text-xs transition"
        >
          <span className="flex items-center gap-2">
            <span className={`w-2 h-2 rounded-full ${statusBadge.dot}`} />
            {statusBadge.label}
          </span>
          <Cloud className="w-3.5 h-3.5 text-[#c9a25e]" />
        </button>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col min-w-0 h-full">
        {/* Multi-Tab Bar */}
        <div className="shrink-0 flex items-end gap-1 px-2 pt-1.5 bg-[#17120e] border-b border-white/10 overflow-x-auto">
          <button
            className="lg:hidden p-1.5 mb-1 rounded hover:bg-white/10 shrink-0"
            onClick={() => setSidebarOpen(true)}
            title="Open notebooks"
          >
            <Menu className="w-4 h-4" />
          </button>
          <button
            onClick={() => setView('home')}
            className={`shrink-0 flex items-center gap-1.5 px-2.5 py-1.5 rounded-t-lg text-xs border-b-2 transition ${
              view === 'home'
                ? 'bg-[#2a221c] text-[#f8e6bd] border-[#c9a25e] font-medium'
                : 'text-[#bcae9b] hover:bg-white/5 border-transparent'
            }`}
            title="Return to Home Page"
          >
            <Home className="w-3.5 h-3.5" />
            <span>Home</span>
          </button>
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
                className={`group shrink-0 flex items-center gap-1.5 pl-2.5 pr-1 py-1.5 rounded-t-lg text-xs cursor-pointer border-b-2 transition max-w-[180px] ${
                  active
                    ? 'bg-[#2a221c] text-[#f5ebd8] border-[#c9a25e] font-medium'
                    : 'text-[#bcae9b] hover:bg-white/5 border-transparent'
                }`}
              >
                <span className="w-2 h-2.5 rounded-[1px] shrink-0" style={{ background: nb.coverColor }} />
                <span className="truncate">{nb.name}</span>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    openInNewBrowserTab(nb.id);
                  }}
                  className="p-0.5 rounded opacity-60 hover:opacity-100 hover:bg-white/10"
                  title="Open in new browser tab"
                >
                  <ExternalLink className="w-3 h-3" />
                </button>
                {openTabs.length > 1 && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      store.closeTab(nb.id);
                    }}
                    className="p-0.5 rounded opacity-60 hover:opacity-100 hover:bg-white/10"
                    title="Close tab"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {/* Home Dashboard View vs Editor View */}
        {view === 'home' ? (
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="font-serif text-2xl font-semibold text-[#f5ebd8]">Folio Studio Home</h1>
                <p className="text-xs text-[#a99b87] mt-0.5">
                  {state.notebooks.length} notebook{state.notebooks.length === 1 ? '' : 's'} ·{' '}
                  {state.notebooks.reduce((sum, n) => sum + n.pages.length, 0)} pages · Synced with Cloudflare D1
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    const name = prompt('Notebook name:', 'New Notebook');
                    if (name) {
                      store.createNotebook(name, selectedFolderId);
                      setView('editor');
                    }
                  }}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#c9a25e] text-[#1e1812] hover:bg-[#d8b26e] transition"
                >
                  <Plus className="w-4 h-4" /> New Notebook
                </button>
                <button
                  onClick={() => {
                    const name = prompt('Folder name:', 'New Folder');
                    if (name) store.createFolder(name);
                  }}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs bg-white/10 hover:bg-white/15 transition"
                >
                  <FolderPlus className="w-4 h-4 text-[#c9a25e]" /> New Folder
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {filteredNotebooks.map((nb) => (
                <div
                  key={nb.id}
                  onClick={() => {
                    store.openNotebook(nb.id);
                    setView('editor');
                  }}
                  className="group rounded-xl overflow-hidden bg-[#241e19] border border-white/10 hover:border-[#c9a25e]/50 cursor-pointer transition shadow-lg flex flex-col"
                >
                  <div className="h-24 p-3 flex flex-col justify-between" style={{ background: nb.coverColor }}>
                    <div className="flex justify-end gap-1">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          openInNewBrowserTab(nb.id);
                        }}
                        className="p-1.5 rounded-md bg-black/25 hover:bg-black/45 text-white transition"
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
                          className="p-1.5 rounded-md bg-black/25 hover:bg-rose-600/80 text-white transition"
                          title="Delete notebook"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    <div className="font-serif font-semibold text-base text-white drop-shadow truncate">{nb.name}</div>
                  </div>
                  <div className="px-3.5 py-2.5 flex items-center justify-between text-[11px] text-[#cbbda9]">
                    <span>{nb.pages.length} page{nb.pages.length === 1 ? '' : 's'}</span>
                    <span className="capitalize">{nb.paperStyle} · {nb.paperTint}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
        <>
        {/* Drawing & Paper Toolbar */}
        <div className="shrink-0 flex items-center gap-1.5 px-2.5 py-2 bg-[#231d18] border-b border-white/10 overflow-x-auto">
          <div className="flex items-center gap-0.5 bg-black/30 p-0.5 rounded-lg border border-white/10 shrink-0">
            {tools.map((t) => (
              <button
                key={t.id}
                onClick={() => setTool(t.id)}
                className={`flex items-center gap-1 px-2 py-1.5 rounded-md text-xs transition ${
                  tool === t.id ? 'bg-[#c9a25e] text-[#1f1913] font-semibold' : 'text-[#d7cbb9] hover:bg-white/10'
                }`}
                title={t.label}
              >
                {t.icon}
                <span className="hidden md:inline">{t.label}</span>
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 px-2 border-l border-r border-white/10 shrink-0">
            <input
              type="range"
              min={1}
              max={14}
              value={brushSize}
              onChange={(e) => setBrushSize(Number(e.target.value))}
              className="w-14 accent-[#c9a25e] cursor-pointer"
              title="Brush thickness"
            />
            <input
              type="color"
              value={inkColor}
              onChange={(e) => setInkColor(e.target.value)}
              className="w-6 h-6 rounded bg-transparent border-0 cursor-pointer"
              title="Pen color"
            />
            <button onClick={handleUndo} className="p-1.5 rounded hover:bg-white/10" title="Undo stroke">
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button onClick={handleRedo} className="p-1.5 rounded hover:bg-white/10" title="Redo stroke">
              <Redo2 className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => store.setStrokes([])}
              className="p-1.5 rounded hover:bg-rose-500/20 text-rose-300"
              title="Clear drawings"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
            <button onClick={exportPng} className="p-1.5 rounded hover:bg-white/10 text-emerald-300" title="Save drawing as PNG">
              <ImageDown className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => {
                const { text } = autoArrangeText(activePage.content);
                store.updateCurrentPage({ content: text });
              }}
              className="flex items-center gap-1 px-2 py-1 rounded bg-[#c9a25e]/20 hover:bg-[#c9a25e]/30 text-[#f8e6bd] text-xs transition"
              title="Auto-arrange tables, lists & spacing"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Arrange</span>
            </button>
            <button
              onClick={() => setReadMode((v) => !v)}
              className={`flex items-center gap-1 px-2 py-1 rounded text-xs transition border ${
                readMode
                  ? 'bg-sky-500/25 text-sky-200 border-sky-400/50 font-semibold'
                  : 'bg-white/10 hover:bg-white/15 text-[#d7cbb9] border-white/10'
              }`}
              title="Toggle inline clickable links where you wrote them"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{readMode ? 'Edit' : 'Links'}</span>
            </button>
          </div>

          <select
            value={activeNotebook.paperStyle}
            onChange={(e) => store.updateNotebookMeta({ paperStyle: e.target.value as PaperStyle })}
            className="text-xs rounded-md px-2 py-1.5 bg-white/10 border border-white/10 text-[#f3ead8] shrink-0"
          >
            <option value="ruled" className="bg-[#231d18]">Ruled</option>
            <option value="dots" className="bg-[#231d18]">Dot Grid</option>
            <option value="grid" className="bg-[#231d18]">Graph</option>
            <option value="blank" className="bg-[#231d18]">Blank</option>
          </select>

          <select
            value={activeNotebook.paperTint}
            onChange={(e) => store.updateNotebookMeta({ paperTint: e.target.value as PaperTint })}
            className="text-xs rounded-md px-2 py-1.5 bg-white/10 border border-white/10 text-[#f3ead8] shrink-0"
          >
            <option value="cream" className="bg-[#231d18]">Warm Cream</option>
            <option value="sage" className="bg-[#231d18]">Sage Mist</option>
            <option value="sepia" className="bg-[#231d18]">Parchment</option>
            <option value="midnight" className="bg-[#231d18]">Midnight</option>
          </select>
        </div>

        {/* Paper Workspace */}
        <div className="flex-1 min-h-0 p-2 sm:p-4 flex flex-col">
          <div
            className={`relative flex-1 min-h-0 rounded-xl shadow-2xl overflow-hidden flex flex-col border-4 paper-${activeNotebook.paperTint}`}
            style={{ borderColor: activeNotebook.coverColor }}
          >
            {/* Page Header */}
            <div className="paper-surface flex items-center justify-between gap-2 px-4 py-2.5 border-b border-black/10 z-10">
              <input
                value={activePage.title}
                onChange={(e) => store.updateCurrentPage({ title: e.target.value })}
                placeholder="Page Title..."
                className="flex-1 bg-transparent font-serif font-semibold text-base sm:text-lg focus:outline-none min-w-0"
              />
              <span className="text-[11px] opacity-60 shrink-0">{activePage.date}</span>
            </div>

            {/* Interactive Write + Vector Draw Surface */}
            <div className={`relative flex-1 min-h-0 paper-surface paper-${activeNotebook.paperStyle}`}>
              {readMode ? (
                <div className="absolute inset-0 w-full h-full overflow-y-auto p-4 sm:p-6 font-mono text-[13.5px] sm:text-sm leading-[28px] whitespace-pre-wrap break-words z-10">
                  {(activePage.content || 'Nothing written yet. Tap Edit to start writing.').split(
                    /((?:https?:\/\/|www\.)[^\s<>)"']+|(?<![@\w])(?:[a-z0-9-]+\.)+(?:com|in|org|net|io|app|dev|co|ai|me|xyz|gov|edu|info|gg|tv)(?:\/[^\s<>)"']*)?)/gi
                  ).map((part, i) => {
                    const isUrl =
                      /^(?:https?:\/\/|www\.)[^\s<>)"']+$|^(?:[a-z0-9-]+\.)+(?:com|in|org|net|io|app|dev|co|ai|me|xyz|gov|edu|info|gg|tv)(?:\/[^\s<>)"']*)?$/i.test(
                        part
                      );
                    if (!isUrl) return <React.Fragment key={i}>{part}</React.Fragment>;
                    const clean = part.replace(/[.,;:!?]+$/, '');
                    const trail = part.slice(clean.length);
                    const href = /^https?:\/\//i.test(clean) ? clean : `https://${clean}`;
                    return (
                      <React.Fragment key={i}>
                        <a
                          href={href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-sky-600 dark:text-sky-400 underline decoration-sky-500/70 hover:opacity-80 font-medium"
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
                  placeholder="Write or paste anything (tables, Excel rows, lists auto-arrange automatically!)..."
                  className={`absolute inset-0 w-full h-full bg-transparent resize-none p-4 sm:p-6 font-mono text-[13.5px] sm:text-sm leading-[28px] focus:outline-none z-10 ${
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

            {/* Auto-Detected Clickable Links Bar */}
            {detectedLinks.length > 0 && (
              <div className="paper-surface flex items-center gap-1.5 px-3 py-1.5 border-t border-black/10 overflow-x-auto z-10">
                <span className="text-[10px] uppercase tracking-wider opacity-60 shrink-0">Links:</span>
                {detectedLinks.map((lnk) => (
                  <a
                    key={lnk.href}
                    href={lnk.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium bg-[#c9a25e]/20 hover:bg-[#c9a25e]/35 border border-[#c9a25e]/40 transition max-w-[240px]"
                    title={`Open ${lnk.href}`}
                  >
                    <span className="truncate">{lnk.label}</span>
                    <ExternalLink className="w-3 h-3 shrink-0" />
                  </a>
                ))}
              </div>
            )}

            {/* Bottom Page Navigation */}
            <div className="paper-surface flex items-center justify-between px-3 py-2 border-t border-black/10 text-xs z-10">
              <button
                disabled={state.currentPageIndex <= 0}
                onClick={() => store.setPageIndex(state.currentPageIndex - 1)}
                className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-black/10 hover:bg-black/20 disabled:opacity-30"
              >
                <ChevronLeft className="w-3.5 h-3.5" /> Prev
              </button>
              <span className="opacity-70 font-medium">
                Page {state.currentPageIndex + 1} of {activeNotebook.pages.length}
                <span className="hidden sm:inline opacity-65">
                  {' '}· {(activePage.content || '').trim() ? (activePage.content || '').trim().split(/\s+/).length : 0} words
                </span>
              </span>
              <button
                onClick={() =>
                  state.currentPageIndex + 1 < activeNotebook.pages.length
                    ? store.setPageIndex(state.currentPageIndex + 1)
                    : store.addPage()
                }
                className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-black/10 hover:bg-black/20"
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

      {/* Cloud Sync Modal */}
      {cloudModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4" onClick={() => setCloudModalOpen(false)}>
          <div className="w-full max-w-md rounded-2xl bg-[#241e19] border border-white/15 p-5 space-y-4 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h2 className="font-serif font-semibold text-base">Cloudflare D1 Cross-Device Sync</h2>
              <button onClick={() => setCloudModalOpen(false)} className="p-1 rounded hover:bg-white/10">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[#cbbda9] leading-relaxed">
              Every notebook, page, and vector drawing auto-saves to your live <b>Cloudflare D1</b> database. Use the same Workspace ID on any phone or laptop to sync instantly.
            </p>
            <div>
              <label className="block text-[11px] uppercase tracking-wider opacity-70 mb-1">Workspace ID</label>
              <input
                value={wsInput}
                onChange={(e) => setWsInput(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-black/30 border border-white/15 text-xs focus:outline-none focus:border-[#c9a25e]"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => {
                  const id = wsInput.trim() || 'default';
                  store.setWorkspaceId(id);
                  setCloudModalOpen(false);
                }}
                className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-[#c9a25e] text-[#1f1913]"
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
