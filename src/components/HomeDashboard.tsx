import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowUp,
  BookPlus,
  Copy,
  Download,
  ExternalLink,
  Folder as FolderIcon,
  FolderOpen,
  FolderPlus,
  LayoutGrid,
  List,
  Pencil,
  Plus,
  Trash2,
  Upload,
  X
} from 'lucide-react';
import { Folder, Notebook, PAPER_STYLES } from '../types';

const FOLDER_COLORS = ['#d4a857', '#5d9b79', '#d1735a', '#6b8ec2', '#b074a8', '#52a3a3', '#c9884c', '#8a9a5b'];

type SortMode = 'updated' | 'name' | 'pages';
type ViewMode = 'grid' | 'list';

interface Props {
  folders: Folder[];
  notebooks: Notebook[];
  selectedFolderId: string | null;
  search: string;
  statusLabel: string;
  onSelectFolder: (folderId: string | null) => void;
  onOpenNotebook: (nbId: string) => void;
  onOpenInNewTab: (nbId: string) => void;
  onCreateNotebook: (folderId: string | null) => void;
  onDuplicateNotebook: (nbId: string) => void;
  onDeleteNotebook: (nbId: string) => void;
  onMoveNotebook: (nbId: string, folderId: string | null) => void;
  onCreateFolder: (name: string, parentId: string | null, color?: string) => void;
  onUpdateFolder: (folderId: string, patch: Partial<Pick<Folder, 'name' | 'color'>>) => void;
  onDeleteFolder: (folderId: string) => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
}

export const HomeDashboard: React.FC<Props> = ({
  folders,
  notebooks,
  selectedFolderId,
  search,
  statusLabel,
  onSelectFolder,
  onOpenNotebook,
  onOpenInNewTab,
  onCreateNotebook,
  onDuplicateNotebook,
  onDeleteNotebook,
  onMoveNotebook,
  onCreateFolder,
  onUpdateFolder,
  onDeleteFolder,
  onExportBackup,
  onImportBackup
}) => {
  const [sortBy, setSortBy] = useState<SortMode>('updated');
  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [showAllBooks, setShowAllBooks] = useState(false);
  const [dragNbId, setDragNbId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const [folderModal, setFolderModal] = useState<{
    mode: 'create' | 'edit';
    folderId?: string;
    name: string;
    color: string;
  } | null>(null);
  const [moveModalNb, setMoveModalNb] = useState<Notebook | null>(null);
  const [history, setHistory] = useState<(string | null)[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);

  const navigateFolder = (id: string | null) => {
    if (id !== selectedFolderId) {
      setHistory((prev) => [...prev.slice(-20), selectedFolderId]);
    }
    setShowAllBooks(false);
    onSelectFolder(id);
  };

  const goBack = () => {
    if (!history.length) return;
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setShowAllBooks(false);
    onSelectFolder(prev);
  };

  const curFolder = useMemo(
    () => (selectedFolderId ? folders.find((f) => f.id === selectedFolderId) || null : null),
    [folders, selectedFolderId]
  );

  // Build breadcrumb path
  const breadcrumbs = useMemo(() => {
    const path: Folder[] = [];
    let cur = curFolder;
    let guard = 0;
    while (cur && guard < 30) {
      path.unshift(cur);
      cur = cur.parentId ? folders.find((f) => f.id === cur!.parentId) || null : null;
      guard++;
    }
    return path;
  }, [curFolder, folders]);

  const q = search.trim().toLowerCase();

  // Folders visible in current directory (or matching search across all levels)
  const visibleFolders = useMemo(() => {
    const list = q
      ? folders.filter((f) => f.name.toLowerCase().includes(q))
      : showAllBooks && selectedFolderId === null
      ? folders
      : folders.filter((f) => (f.parentId || null) === selectedFolderId);

    return [...list].sort((a, b) =>
      sortBy === 'updated' ? (b.updatedAt || 0) - (a.updatedAt || 0) : a.name.localeCompare(b.name)
    );
  }, [folders, q, selectedFolderId, showAllBooks, sortBy]);

  // Notebooks visible in current directory (or matching search / "All Books")
  const visibleNotebooks = useMemo(() => {
    const list = notebooks.filter((n) => {
      if (q) {
        return (
          n.name.toLowerCase().includes(q) ||
          n.pages.some((p) => p.title.toLowerCase().includes(q) || p.content.toLowerCase().includes(q))
        );
      }
      if (selectedFolderId === null && showAllBooks) return true;
      return (n.folderId || null) === selectedFolderId;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'name') return a.name.localeCompare(b.name);
      if (sortBy === 'pages') return b.pages.length - a.pages.length;
      return (b.updatedAt || 0) - (a.updatedAt || 0);
    });
  }, [notebooks, q, selectedFolderId, showAllBooks, sortBy]);

  const totalPages = useMemo(() => notebooks.reduce((s, n) => s + n.pages.length, 0), [notebooks]);
  const unfiledCount = useMemo(() => notebooks.filter((n) => !n.folderId).length, [notebooks]);

  const countFolderContents = (folderId: string) => {
    const subCount = folders.filter((f) => f.parentId === folderId).length;
    const directBooks = notebooks.filter((n) => n.folderId === folderId);
    const pageTotal = directBooks.reduce((s, n) => s + n.pages.length, 0);
    return { subCount, bookCount: directBooks.length, pageTotal };
  };

  const getFolderName = (folderId: string | null) =>
    folderId ? folders.find((f) => f.id === folderId)?.name || 'Unknown' : 'Home';

  const handleDropOnFolder = (e: React.DragEvent, targetFolderId: string | null) => {
    e.preventDefault();
    const id = dragNbId || e.dataTransfer.getData('text/plain');
    setDropTarget(null);
    setDragNbId(null);
    if (id && notebooks.some((n) => n.id === id)) {
      onMoveNotebook(id, targetFolderId);
    }
  };

  const submitFolderModal = () => {
    if (!folderModal) return;
    const name = folderModal.name.trim();
    if (!name) return;
    if (folderModal.mode === 'create') {
      onCreateFolder(name, selectedFolderId, folderModal.color);
    } else if (folderModal.folderId) {
      onUpdateFolder(folderModal.folderId, { name, color: folderModal.color });
    }
    setFolderModal(null);
  };

  return (
    <div className="flex-1 overflow-y-auto px-4 py-5 sm:px-8 sm:py-7 animate-folio-in">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header Row */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <h1
              className="text-2xl sm:text-3xl font-semibold tracking-tight text-white flex items-center gap-2.5 truncate"
              style={{ fontFamily: "'Lora', Georgia, serif" }}
            >
              {curFolder ? (
                <>
                  <FolderOpen className="w-7 h-7 shrink-0" style={{ color: curFolder.color }} />
                  <span className="truncate">{curFolder.name}</span>
                </>
              ) : (
                'Your Library & Folders'
              )}
            </h1>
            <p className="text-xs text-zinc-400 mt-1">
              {folders.length} folder{folders.length === 1 ? '' : 's'} · {notebooks.length} notebook
              {notebooks.length === 1 ? '' : 's'} · {totalPages} pages · {statusLabel}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() =>
                setFolderModal({
                  mode: 'create',
                  name: '',
                  color: FOLDER_COLORS[folders.length % FOLDER_COLORS.length]
                })
              }
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium bg-white/[0.06] hover:bg-white/[0.11] text-zinc-100 border border-white/[0.09]"
            >
              <FolderPlus className="w-4 h-4 text-[#c9a25e]" />
              <span>{curFolder ? 'New Subfolder' : 'New Folder'}</span>
            </button>

            <button
              onClick={() => onCreateNotebook(selectedFolderId)}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-[#c9a25e] text-[#1a140f] hover:bg-[#d8b26e] shadow-md"
            >
              <Plus className="w-4 h-4" />
              <span>{curFolder ? 'New Book Here' : 'New Notebook'}</span>
            </button>

            <div className="flex items-center gap-1 ml-0.5">
              <button
                onClick={onExportBackup}
                className="p-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-zinc-300"
                title="Export full library backup (.json)"
              >
                <Download className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => fileRef.current?.click()}
                className="p-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-zinc-300"
                title="Import library backup (.json)"
              >
                <Upload className="w-3.5 h-3.5" />
              </button>
              <input
                ref={fileRef}
                type="file"
                accept=".json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) onImportBackup(file);
                  e.target.value = '';
                }}
              />
            </div>
          </div>
        </div>

        {/* File Manager Breadcrumb + Controls Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 p-2 rounded-2xl bg-[#141418]/90 border border-white/[0.07]">
          <div className="flex items-center gap-1.5 min-w-0 overflow-x-auto">
            <button
              disabled={!history.length}
              onClick={goBack}
              className="p-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] disabled:opacity-30 text-zinc-300 shrink-0"
              title="Back"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
            </button>
            <button
              disabled={!curFolder}
              onClick={() => navigateFolder(curFolder?.parentId || null)}
              className="p-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] disabled:opacity-30 text-zinc-300 shrink-0"
              title="Up One Folder"
            >
              <ArrowUp className="w-3.5 h-3.5" />
            </button>

            <nav className="flex items-center gap-1 text-xs px-1 min-w-0">
              <button
                onClick={() => navigateFolder(null)}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDropTarget('root');
                }}
                onDragLeave={() => setDropTarget(null)}
                onDrop={(e) => handleDropOnFolder(e, null)}
                className={`px-2 py-1 rounded-lg shrink-0 transition ${
                  selectedFolderId === null ? 'text-[#f5db9f] font-semibold bg-[#c9a25e]/15' : 'text-zinc-400 hover:text-white hover:bg-white/[0.06]'
                } ${dropTarget === 'root' ? 'ring-2 ring-[#c9a25e]' : ''}`}
              >
                Home
              </button>
              {breadcrumbs.map((f, idx) => (
                <React.Fragment key={f.id}>
                  <span className="text-zinc-600">/</span>
                  <button
                    onClick={() => navigateFolder(f.id)}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDropTarget(f.id);
                    }}
                    onDragLeave={() => setDropTarget(null)}
                    onDrop={(e) => handleDropOnFolder(e, f.id)}
                    className={`px-2 py-1 rounded-lg truncate max-w-[150px] shrink-0 transition ${
                      idx === breadcrumbs.length - 1
                        ? 'text-[#f5db9f] font-semibold bg-[#c9a25e]/15'
                        : 'text-zinc-400 hover:text-white hover:bg-white/[0.06]'
                    } ${dropTarget === f.id ? 'ring-2 ring-[#c9a25e]' : ''}`}
                  >
                    {f.name}
                  </button>
                </React.Fragment>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {selectedFolderId === null && !q && (
              <div className="flex items-center rounded-xl bg-white/[0.04] p-0.5 border border-white/[0.07] text-[11px]">
                <button
                  onClick={() => setShowAllBooks(false)}
                  className={`px-2.5 py-1 rounded-lg transition ${
                    !showAllBooks ? 'bg-[#c9a25e] text-[#1a140f] font-semibold' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  Folders
                </button>
                <button
                  onClick={() => setShowAllBooks(true)}
                  className={`px-2.5 py-1 rounded-lg transition ${
                    showAllBooks ? 'bg-[#c9a25e] text-[#1a140f] font-semibold' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  All Books ({notebooks.length})
                </button>
              </div>
            )}

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortMode)}
              className="text-xs rounded-lg px-2 py-1.5 bg-white/[0.06] border border-white/[0.08] text-zinc-200 focus:outline-none cursor-pointer"
              title="Sort items"
            >
              <option value="updated" className="bg-zinc-900">Recent</option>
              <option value="name" className="bg-zinc-900">Name (A–Z)</option>
              <option value="pages" className="bg-zinc-900">Most Pages</option>
            </select>

            <div className="flex items-center rounded-lg bg-white/[0.04] p-0.5 border border-white/[0.07]">
              <button
                onClick={() => setViewMode('grid')}
                className={`p-1.5 rounded-md ${
                  viewMode === 'grid' ? 'bg-white/[0.14] text-white' : 'text-zinc-400 hover:text-zinc-200'
                }`}
                title="Grid view"
              >
                <LayoutGrid className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => setViewMode('list')}
                className={`p-1.5 rounded-md ${
                  viewMode === 'list' ? 'bg-white/[0.14] text-white' : 'text-zinc-400 hover:text-zinc-200'
                }`}
                title="Details list view"
              >
                <List className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* =======================================================
            FOLDERS SECTION (Clearly visible right on Home!)
        ======================================================= */}
        {(visibleFolders.length > 0 || (!q && !showAllBooks)) && (
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs uppercase tracking-wider font-semibold text-zinc-400 flex items-center gap-2">
                <FolderIcon className="w-3.5 h-3.5 text-[#c9a25e]" />
                <span>{curFolder ? 'Subfolders' : 'Folders'} ({visibleFolders.length})</span>
              </h2>
              <span className="hidden sm:inline text-[11px] text-zinc-500">
                Drag any notebook onto a folder to organize
              </span>
            </div>

            {visibleFolders.length === 0 ? (
              <button
                onClick={() =>
                  setFolderModal({
                    mode: 'create',
                    name: '',
                    color: FOLDER_COLORS[folders.length % FOLDER_COLORS.length]
                  })
                }
                className="w-full py-5 rounded-2xl border border-dashed border-white/[0.12] hover:border-[#c9a25e]/50 bg-white/[0.02] hover:bg-white/[0.04] text-xs text-zinc-400 hover:text-[#f5db9f] flex items-center justify-center gap-2 transition"
              >
                <FolderPlus className="w-4 h-4" /> Create {curFolder ? 'a subfolder inside ' + curFolder.name : 'your first folder'}
              </button>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
                {visibleFolders.map((folder) => {
                  const counts = countFolderContents(folder.id);
                  const isDrop = dropTarget === folder.id;
                  return (
                    <div
                      key={folder.id}
                      onClick={() => navigateFolder(folder.id)}
                      onDragOver={(e) => {
                        e.preventDefault();
                        setDropTarget(folder.id);
                      }}
                      onDragLeave={() => setDropTarget(null)}
                      onDrop={(e) => handleDropOnFolder(e, folder.id)}
                      className={`group relative rounded-2xl p-4 cursor-pointer border transition-all duration-200 ${
                        isDrop
                          ? 'bg-[#c9a25e]/20 border-[#c9a25e] scale-[1.02] shadow-lg'
                          : 'bg-[#17171c] border-white/[0.08] hover:border-white/20 hover:-translate-y-0.5 hover:shadow-xl'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div
                          className="w-11 h-10 rounded-xl flex items-center justify-center shrink-0"
                          style={{ background: `${folder.color}22`, border: `1px solid ${folder.color}55` }}
                        >
                          <FolderIcon
                            className="w-5 h-5"
                            style={{ color: folder.color, fill: `${folder.color}40` }}
                          />
                        </div>

                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              onCreateNotebook(folder.id);
                            }}
                            className="p-1.5 rounded-lg text-zinc-400 hover:text-[#f5db9f] hover:bg-white/[0.08]"
                            title={`New notebook inside "${folder.name}"`}
                          >
                            <BookPlus className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setFolderModal({
                                mode: 'edit',
                                folderId: folder.id,
                                name: folder.name,
                                color: folder.color
                              });
                            }}
                            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.08]"
                            title="Rename / Color"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              if (
                                confirm(
                                  `Delete folder "${folder.name}"? Any notebooks inside will be safely moved up.`
                                )
                              ) {
                                onDeleteFolder(folder.id);
                                if (selectedFolderId === folder.id) navigateFolder(folder.parentId || null);
                              }
                            }}
                            className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-400 hover:bg-rose-500/15"
                            title="Delete folder"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="mt-3.5">
                        <h3 className="font-semibold text-sm text-zinc-100 truncate">{folder.name}</h3>
                        <p className="text-[11px] text-zinc-400 mt-0.5">
                          {counts.bookCount} book{counts.bookCount === 1 ? '' : 's'}
                          {counts.subCount > 0 ? ` · ${counts.subCount} subfolder${counts.subCount === 1 ? '' : 's'}` : ''}
                          {counts.pageTotal > 0 ? ` · ${counts.pageTotal}p` : ''}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* =======================================================
            NOTEBOOKS SECTION (Hardcover Books Grid or Details List)
        ======================================================= */}
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs uppercase tracking-wider font-semibold text-zinc-400">
              {q
                ? `Matching Notebooks (${visibleNotebooks.length})`
                : curFolder
                ? `Notebooks in ${curFolder.name} (${visibleNotebooks.length})`
                : showAllBooks
                ? `All Notebooks (${visibleNotebooks.length})`
                : `Unfiled Notebooks (${unfiledCount})`}
            </h2>
            {!curFolder && !q && !showAllBooks && notebooks.length > unfiledCount && (
              <button
                onClick={() => setShowAllBooks(true)}
                className="text-[11px] text-[#f5db9f] hover:underline"
              >
                View all {notebooks.length} notebooks →
              </button>
            )}
          </div>

          {visibleNotebooks.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/[0.1] bg-white/[0.02] py-10 px-4 text-center space-y-3">
              <p className="text-xs text-zinc-400">
                {q
                  ? `No notebooks matched "${search}".`
                  : curFolder
                  ? `This folder is empty. Create a notebook inside "${curFolder.name}" or drag one here!`
                  : 'All your notebooks are neatly organized inside your folders above!'}
              </p>
              <button
                onClick={() => onCreateNotebook(selectedFolderId)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-[#c9a25e] text-[#1a140f] hover:bg-[#d8b26e]"
              >
                <Plus className="w-3.5 h-3.5" /> New Notebook{curFolder ? ` in ${curFolder.name}` : ''}
              </button>
            </div>
          ) : viewMode === 'grid' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 pr-2">
              {visibleNotebooks.map((nb) => {
                const preview = (nb.pages[0]?.content || '').trim().slice(0, 72);
                const hasBookmark = nb.pages.some((p) => p.bookmarked);
                const styleName = PAPER_STYLES.find((s) => s.id === nb.paperStyle)?.name || 'Ruled';
                return (
                  <div
                    key={nb.id}
                    draggable
                    onDragStart={(e) => {
                      setDragNbId(nb.id);
                      e.dataTransfer.setData('text/plain', nb.id);
                    }}
                    onDragEnd={() => {
                      setDragNbId(null);
                      setDropTarget(null);
                    }}
                    onClick={() => onOpenNotebook(nb.id)}
                    className="book-card group cursor-pointer p-5 pl-7 flex flex-col justify-between min-h-[200px]"
                    style={{ '--card-cover': nb.coverColor } as React.CSSProperties}
                  >
                    {hasBookmark && (
                      <div
                        className="absolute top-0 right-5 w-4 h-7 pointer-events-none"
                        style={{
                          clipPath: 'polygon(0 0, 100% 0, 100% 100%, 50% 76%, 0 100%)',
                          background: 'linear-gradient(180deg, #d14d3d, #a93224)',
                          boxShadow: '0 2px 6px rgba(0,0,0,0.35)'
                        }}
                      />
                    )}

                    <div>
                      <div className="flex items-start justify-between gap-2 pr-3">
                        <span className="text-[10px] uppercase tracking-widest text-[#f5ebd8]/75 font-medium truncate">
                          {showAllBooks || q ? `📁 ${getFolderName(nb.folderId)}` : nb.binding === 'spiral' ? 'Spiral Bound' : 'Hardcover'}
                        </span>
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setMoveModalNb(nb);
                            }}
                            className="p-1.5 rounded-lg bg-black/25 hover:bg-black/45 text-[#f5ebd8]"
                            title="Move to folder"
                          >
                            <FolderIcon className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              onDuplicateNotebook(nb.id);
                            }}
                            className="p-1.5 rounded-lg bg-black/25 hover:bg-black/45 text-[#f5ebd8]"
                            title="Duplicate notebook"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenInNewTab(nb.id);
                            }}
                            className="p-1.5 rounded-lg bg-black/25 hover:bg-black/45 text-[#f5ebd8]"
                            title="Open in new browser tab"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </button>
                          {notebooks.length > 1 && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                if (confirm(`Delete "${nb.name}"?`)) onDeleteNotebook(nb.id);
                              }}
                              className="p-1.5 rounded-lg bg-black/25 hover:bg-rose-600/80 text-[#f5ebd8]"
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
                      <p className="text-xs text-[#f5ebd8]/75 mt-2 line-clamp-2 leading-relaxed">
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
          ) : (
            <div className="rounded-2xl bg-[#15151a] border border-white/[0.08] overflow-hidden">
              <div className="divide-y divide-white/[0.06]">
                {visibleNotebooks.map((nb) => {
                  const styleName = PAPER_STYLES.find((s) => s.id === nb.paperStyle)?.name || 'Ruled';
                  return (
                    <div
                      key={nb.id}
                      draggable
                      onDragStart={(e) => {
                        setDragNbId(nb.id);
                        e.dataTransfer.setData('text/plain', nb.id);
                      }}
                      onClick={() => onOpenNotebook(nb.id)}
                      className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-white/[0.04] cursor-pointer transition"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className="w-3.5 h-5 rounded-[3px] shrink-0 border border-white/25"
                          style={{ background: nb.coverColor }}
                        />
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-zinc-100 truncate">{nb.name}</div>
                          <div className="text-[11px] text-zinc-500 truncate">
                            📁 {getFolderName(nb.folderId)} · {nb.pages.length} pages · {styleName}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setMoveModalNb(nb);
                          }}
                          className="p-1.5 rounded-lg hover:bg-white/10 text-zinc-400 hover:text-white"
                          title="Move to folder"
                        >
                          <FolderIcon className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onDuplicateNotebook(nb.id);
                          }}
                          className="p-1.5 rounded-lg hover:bg-white/10 text-zinc-400 hover:text-white"
                          title="Duplicate"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenInNewTab(nb.id);
                          }}
                          className="p-1.5 rounded-lg hover:bg-white/10 text-zinc-400 hover:text-white"
                          title="Open in new tab"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </button>
                        {notebooks.length > 1 && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              if (confirm(`Delete "${nb.name}"?`)) onDeleteNotebook(nb.id);
                            }}
                            className="p-1.5 rounded-lg hover:bg-rose-500/20 text-zinc-400 hover:text-rose-400"
                            title="Delete"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Create / Edit Folder Modal */}
      {folderModal && (
        <div
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setFolderModal(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-[#18181c] border border-white/10 p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-base text-white" style={{ fontFamily: "'Lora', Georgia, serif" }}>
                {folderModal.mode === 'create' ? (curFolder ? 'New Subfolder' : 'New Folder') : 'Edit Folder'}
              </h2>
              <button onClick={() => setFolderModal(null)} className="p-1 rounded-lg hover:bg-white/10 text-zinc-400">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-[11px] uppercase tracking-wider text-zinc-500 mb-1">Folder Name</label>
              <input
                autoFocus
                value={folderModal.name}
                onChange={(e) => setFolderModal({ ...folderModal, name: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') submitFolderModal();
                }}
                placeholder="e.g. College Notes, Work, Journals"
                className="w-full px-3 py-2 rounded-lg bg-black/40 border border-white/10 text-xs text-zinc-100 focus:outline-none focus:border-[#c9a25e]"
              />
            </div>
            <div>
              <label className="block text-[11px] uppercase tracking-wider text-zinc-500 mb-1.5">Folder Color</label>
              <div className="flex items-center gap-2 flex-wrap">
                {FOLDER_COLORS.map((hex) => (
                  <button
                    key={hex}
                    onClick={() => setFolderModal({ ...folderModal, color: hex })}
                    className={`w-7 h-7 rounded-full border-2 transition ${
                      folderModal.color === hex ? 'border-white scale-110' : 'border-transparent hover:scale-105'
                    }`}
                    style={{ background: hex }}
                  />
                ))}
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setFolderModal(null)}
                className="px-3.5 py-1.5 rounded-lg text-xs bg-white/[0.06] text-zinc-300 hover:bg-white/[0.1]"
              >
                Cancel
              </button>
              <button
                onClick={submitFolderModal}
                className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-[#c9a25e] text-[#1a140f] hover:bg-[#d8b26e]"
              >
                {folderModal.mode === 'create' ? 'Create Folder' : 'Save'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Move Notebook to Folder Modal */}
      {moveModalNb && (
        <div
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setMoveModalNb(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-[#18181c] border border-white/10 p-5 space-y-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-sm text-white truncate pr-2">
                Move "{moveModalNb.name}"
              </h2>
              <button onClick={() => setMoveModalNb(null)} className="p-1 rounded-lg hover:bg-white/10 text-zinc-400">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="max-h-64 overflow-y-auto space-y-1">
              <button
                onClick={() => {
                  onMoveNotebook(moveModalNb.id, null);
                  setMoveModalNb(null);
                }}
                className={`w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs text-left ${
                  !moveModalNb.folderId
                    ? 'bg-[#c9a25e]/20 text-[#f5db9f] font-medium'
                    : 'bg-white/[0.04] hover:bg-white/[0.09] text-zinc-200'
                }`}
              >
                <FolderOpen className="w-4 h-4 text-zinc-400" /> Home (No Folder)
              </button>
              {folders.map((f) => (
                <button
                  key={f.id}
                  onClick={() => {
                    onMoveNotebook(moveModalNb.id, f.id);
                    setMoveModalNb(null);
                  }}
                  className={`w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs text-left ${
                    moveModalNb.folderId === f.id
                      ? 'bg-[#c9a25e]/20 text-[#f5db9f] font-medium'
                      : 'bg-white/[0.04] hover:bg-white/[0.09] text-zinc-200'
                  }`}
                >
                  <FolderIcon className="w-4 h-4 shrink-0" style={{ color: f.color, fill: `${f.color}33` }} />
                  <span className="truncate">{f.name}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
