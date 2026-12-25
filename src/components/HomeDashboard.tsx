import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowUp,
  BookPlus,
  ChevronRight,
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

const FOLDER_COLORS = ['#c96f43', '#5c8a6c', '#b88b4a', '#5b7899', '#8e6580', '#4c8686', '#9e6246', '#768259'];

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
    folderId ? folders.find((f) => f.id === folderId)?.name || 'Library' : 'Library';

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
    <div className="flex-1 overflow-y-auto px-5 py-6 sm:px-10 sm:py-8 animate-folio-in">
      <div className="max-w-5xl mx-auto space-y-7">
        {/* Quiet Editorial Header */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <h1
              className="folio-serif text-3xl sm:text-[34px] font-medium tracking-tight leading-tight flex items-center gap-3 truncate"
              style={{ color: 'var(--ink-primary)' }}
            >
              {curFolder ? (
                <>
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ background: curFolder.color }}
                  />
                  <span className="truncate">{curFolder.name}</span>
                </>
              ) : (
                'Library'
              )}
            </h1>
            <p className="text-[12.5px] mt-1.5" style={{ color: 'var(--ink-muted)' }}>
              {folders.length} {folders.length === 1 ? 'folder' : 'folders'}
              <span className="mx-1.5 opacity-45">·</span>
              {notebooks.length} {notebooks.length === 1 ? 'notebook' : 'notebooks'}
              <span className="mx-1.5 opacity-45">·</span>
              {totalPages} {totalPages === 1 ? 'page' : 'pages'}
              <span className="mx-1.5 opacity-45">·</span>
              {statusLabel}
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
              className="folio-btn-secondary flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium"
            >
              <FolderPlus className="w-3.5 h-3.5" style={{ color: 'var(--ink-muted)' }} />
              <span>{curFolder ? 'New Subfolder' : 'New Folder'}</span>
            </button>

            <button
              onClick={() => onCreateNotebook(selectedFolderId)}
              className="folio-btn-primary flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{curFolder ? 'New Book' : 'New Notebook'}</span>
            </button>

            <div className="flex items-center gap-0.5 pl-1 ml-0.5 border-l" style={{ borderColor: 'var(--border-hairline)' }}>
              <button
                onClick={onExportBackup}
                className="folio-btn-quiet p-1.5 rounded-lg"
                title="Export full library backup (.json)"
              >
                <Download className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => fileRef.current?.click()}
                className="folio-btn-quiet p-1.5 rounded-lg"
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

        {/* Calm Breadcrumb & View Controls Bar */}
        <div className="folio-bar flex flex-wrap items-center justify-between gap-2.5 px-2.5 py-1.5 rounded-xl">
          <div className="flex items-center gap-1 min-w-0 overflow-x-auto">
            <button
              disabled={!history.length}
              onClick={goBack}
              className="folio-btn-quiet p-1.5 rounded-lg disabled:opacity-25 shrink-0"
              title="Back"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
            </button>
            <button
              disabled={!curFolder}
              onClick={() => navigateFolder(curFolder?.parentId || null)}
              className="folio-btn-quiet p-1.5 rounded-lg disabled:opacity-25 shrink-0"
              title="Up One Folder"
            >
              <ArrowUp className="w-3.5 h-3.5" />
            </button>

            <div className="w-px h-4 folio-divider mx-1 shrink-0" />

            <nav className="flex items-center gap-0.5 text-xs min-w-0">
              <button
                onClick={() => navigateFolder(null)}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDropTarget('root');
                }}
                onDragLeave={() => setDropTarget(null)}
                onDrop={(e) => handleDropOnFolder(e, null)}
                className={`px-2 py-1 rounded-md shrink-0 transition ${
                  selectedFolderId === null
                    ? 'font-medium'
                    : 'hover:opacity-100 opacity-70'
                }`}
                style={{
                  color: selectedFolderId === null ? 'var(--ink-primary)' : 'var(--ink-muted)',
                  background: selectedFolderId === null ? 'var(--surface-3)' : 'transparent',
                  boxShadow: dropTarget === 'root' ? '0 0 0 2px var(--accent)' : undefined
                }}
              >
                Library
              </button>
              {breadcrumbs.map((f, idx) => {
                const isLast = idx === breadcrumbs.length - 1;
                return (
                  <React.Fragment key={f.id}>
                    <ChevronRight className="w-3 h-3 shrink-0" style={{ color: 'var(--ink-faint)' }} />
                    <button
                      onClick={() => navigateFolder(f.id)}
                      onDragOver={(e) => {
                        e.preventDefault();
                        setDropTarget(f.id);
                      }}
                      onDragLeave={() => setDropTarget(null)}
                      onDrop={(e) => handleDropOnFolder(e, f.id)}
                      className="px-2 py-1 rounded-md truncate max-w-[160px] shrink-0 transition"
                      style={{
                        color: isLast ? 'var(--ink-primary)' : 'var(--ink-muted)',
                        fontWeight: isLast ? 500 : 400,
                        background: isLast ? 'var(--surface-3)' : 'transparent',
                        boxShadow: dropTarget === f.id ? '0 0 0 2px var(--accent)' : undefined
                      }}
                    >
                      {f.name}
                    </button>
                  </React.Fragment>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {selectedFolderId === null && !q && (
              <div className="folio-segmented flex items-center rounded-lg p-0.5 text-[11px]">
                <button
                  onClick={() => setShowAllBooks(false)}
                  className={`px-2.5 py-1 rounded-md transition ${!showAllBooks ? 'folio-seg-active font-medium' : ''}`}
                  style={!showAllBooks ? undefined : { color: 'var(--ink-muted)' }}
                >
                  Folders
                </button>
                <button
                  onClick={() => setShowAllBooks(true)}
                  className={`px-2.5 py-1 rounded-md transition ${showAllBooks ? 'folio-seg-active font-medium' : ''}`}
                  style={showAllBooks ? undefined : { color: 'var(--ink-muted)' }}
                >
                  All ({notebooks.length})
                </button>
              </div>
            )}

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortMode)}
              className="folio-select text-[11.5px] rounded-lg px-2 py-1 cursor-pointer"
              title="Sort items"
            >
              <option value="updated">Recent</option>
              <option value="name">Name (A–Z)</option>
              <option value="pages">Most Pages</option>
            </select>

            <div className="folio-segmented flex items-center rounded-lg p-0.5">
              <button
                onClick={() => setViewMode('grid')}
                className={`p-1 rounded-md ${viewMode === 'grid' ? 'folio-seg-active' : ''}`}
                style={viewMode === 'grid' ? undefined : { color: 'var(--ink-muted)' }}
                title="Grid view"
              >
                <LayoutGrid className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => setViewMode('list')}
                className={`p-1 rounded-md ${viewMode === 'list' ? 'folio-seg-active' : ''}`}
                style={viewMode === 'list' ? undefined : { color: 'var(--ink-muted)' }}
                title="Details list view"
              >
                <List className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* =======================================================
            FOLDERS SECTION
        ======================================================= */}
        {(visibleFolders.length > 0 || (!q && !showAllBooks)) && (
          <section className="space-y-3.5">
            <div className="flex items-center justify-between">
              <h2
                className="text-[11px] uppercase tracking-[0.08em] font-medium flex items-center gap-2"
                style={{ color: 'var(--ink-muted)' }}
              >
                <span>{curFolder ? 'Subfolders' : 'Folders'}</span>
                <span className="tabular-nums opacity-65">{visibleFolders.length}</span>
              </h2>
              <span className="hidden sm:inline text-[11px]" style={{ color: 'var(--ink-faint)' }}>
                Drag a notebook onto any folder to file it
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
                className="w-full py-5 rounded-xl border border-dashed text-xs flex items-center justify-center gap-2 transition hover:opacity-100 opacity-80"
                style={{
                  borderColor: 'var(--border-strong)',
                  color: 'var(--ink-muted)',
                  background: 'transparent'
                }}
              >
                <FolderPlus className="w-4 h-4" />
                <span>Create {curFolder ? `a subfolder inside ${curFolder.name}` : 'your first folder'}</span>
              </button>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 pt-1">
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
                      className="folio-card folder-card group rounded-xl p-4 cursor-pointer"
                      style={
                        {
                          '--folder-accent': folder.color,
                          borderColor: isDrop ? 'var(--accent)' : undefined,
                          background: isDrop ? 'var(--accent-soft)' : undefined,
                          transform: isDrop ? 'translateY(-2px) scale(1.015)' : undefined
                        } as React.CSSProperties
                      }
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <FolderIcon
                            className="w-5 h-5 shrink-0"
                            style={{ color: folder.color, fill: `${folder.color}28` }}
                            strokeWidth={1.6}
                          />
                        </div>

                        <div className="reveal-on-hover flex items-center gap-0.5 shrink-0 -mr-1 -mt-1">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              onCreateNotebook(folder.id);
                            }}
                            className="folio-btn-quiet p-1.5 rounded-md"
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
                            className="folio-btn-quiet p-1.5 rounded-md"
                            title="Rename or change color"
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
                            className="p-1.5 rounded-md transition hover:opacity-100 opacity-75"
                            style={{ color: 'var(--ink-muted)' }}
                            onMouseEnter={(e) => (e.currentTarget.style.color = 'var(--danger-text)')}
                            onMouseLeave={(e) => (e.currentTarget.style.color = 'var(--ink-muted)')}
                            title="Delete folder"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="mt-4">
                        <h3
                          className="font-medium text-[14px] truncate tracking-tight"
                          style={{ color: 'var(--ink-primary)' }}
                        >
                          {folder.name}
                        </h3>
                        <p className="text-[11.5px] mt-0.5 tabular-nums" style={{ color: 'var(--ink-muted)' }}>
                          {counts.bookCount} {counts.bookCount === 1 ? 'book' : 'books'}
                          {counts.subCount > 0 ? ` · ${counts.subCount} sub` : ''}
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
            HARDCOVER NOTEBOOKS SHELF
        ======================================================= */}
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2
              className="text-[11px] uppercase tracking-[0.08em] font-medium flex items-center gap-2"
              style={{ color: 'var(--ink-muted)' }}
            >
              <span>
                {q
                  ? 'Matching Notebooks'
                  : curFolder
                  ? `Notebooks in ${curFolder.name}`
                  : showAllBooks
                  ? 'All Notebooks'
                  : 'Loose Notebooks'}
              </span>
              <span className="tabular-nums opacity-65">
                {!curFolder && !q && !showAllBooks ? unfiledCount : visibleNotebooks.length}
              </span>
            </h2>
            {!curFolder && !q && !showAllBooks && notebooks.length > unfiledCount && (
              <button
                onClick={() => setShowAllBooks(true)}
                className="text-[12px] font-medium hover:underline"
                style={{ color: 'var(--accent-text)' }}
              >
                Show all {notebooks.length} notebooks
              </button>
            )}
          </div>

          {visibleNotebooks.length === 0 ? (
            <div
              className="rounded-xl border border-dashed py-11 px-5 text-center space-y-3"
              style={{ borderColor: 'var(--border-strong)' }}
            >
              <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
                {q
                  ? `No notebooks matched "${search}".`
                  : curFolder
                  ? `No notebooks inside "${curFolder.name}" yet. Start one or drag a book here.`
                  : 'Every notebook is neatly filed inside your folders above.'}
              </p>
              <button
                onClick={() => onCreateNotebook(selectedFolderId)}
                className="folio-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium"
              >
                <Plus className="w-3.5 h-3.5" /> New Notebook{curFolder ? ` in ${curFolder.name}` : ''}
              </button>
            </div>
          ) : viewMode === 'grid' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 pr-2.5">
              {visibleNotebooks.map((nb) => {
                const preview = (nb.pages[0]?.content || '').trim().replace(/\s+/g, ' ').slice(0, 78);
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
                    className={`book-card group cursor-pointer p-5 pl-8 flex flex-col justify-between min-h-[214px] ${
                      nb.binding === 'spiral' ? 'is-spiral' : ''
                    }`}
                    style={{ '--card-cover': nb.coverColor } as React.CSSProperties}
                  >
                    {/* Subtle satin ribbon peek for bookmarked books */}
                    {hasBookmark && (
                      <div
                        className="absolute top-0 right-5 w-3.5 h-6 pointer-events-none"
                        style={{
                          clipPath: 'polygon(0 0, 100% 0, 100% 100%, 50% 74%, 0 100%)',
                          background: 'linear-gradient(180deg, #bf4f3a, #8d3323)',
                          boxShadow: '0 2px 5px rgba(0,0,0,0.32)'
                        }}
                      />
                    )}

                    <div>
                      {/* Quiet top row: discreet label + hover-only action pill */}
                      <div className="flex items-center justify-between gap-2 min-h-[26px]">
                        <span className="text-[10px] uppercase tracking-[0.12em] text-[#f3eadb]/65 font-medium truncate">
                          {showAllBooks || q
                            ? getFolderName(nb.folderId)
                            : nb.binding === 'spiral'
                            ? 'Spiral'
                            : 'Hardcover'}
                        </span>

                        <div
                          className="reveal-on-hover flex items-center gap-0.5 px-1 py-0.5 rounded-lg backdrop-blur-sm shrink-0"
                          style={{ background: 'rgba(18, 14, 11, 0.42)' }}
                        >
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setMoveModalNb(nb);
                            }}
                            className="p-1 rounded-md text-[#f3eadb]/85 hover:text-white hover:bg-white/15"
                            title="Move to folder"
                          >
                            <FolderIcon className="w-3 h-3" />
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              onDuplicateNotebook(nb.id);
                            }}
                            className="p-1 rounded-md text-[#f3eadb]/85 hover:text-white hover:bg-white/15"
                            title="Duplicate notebook"
                          >
                            <Copy className="w-3 h-3" />
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenInNewTab(nb.id);
                            }}
                            className="p-1 rounded-md text-[#f3eadb]/85 hover:text-white hover:bg-white/15"
                            title="Open in new browser tab"
                          >
                            <ExternalLink className="w-3 h-3" />
                          </button>
                          {notebooks.length > 1 && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                if (confirm(`Delete "${nb.name}"?`)) onDeleteNotebook(nb.id);
                              }}
                              className="p-1 rounded-md text-[#f3eadb]/85 hover:text-white hover:bg-rose-700/70"
                              title="Delete notebook"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Embossed-style Newsreader Book Title */}
                      <h3 className="folio-serif mt-4 font-medium text-[20px] leading-snug text-[#f7f2e8] line-clamp-2 tracking-[-0.01em]">
                        {nb.name}
                      </h3>
                      <p className="text-[12px] text-[#f3eadb]/65 mt-2 line-clamp-2 leading-relaxed">
                        {preview || 'Blank pages ready for writing or sketching.'}
                      </p>
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-[#f3eadb]/70 mt-5 pt-2.5 border-t border-white/[0.12] tabular-nums">
                      <span>
                        {nb.pages.length} {nb.pages.length === 1 ? 'page' : 'pages'}
                      </span>
                      <span className="capitalize">
                        {styleName} · {nb.paperTint}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="folio-bar rounded-xl overflow-hidden divide-y" style={{ borderColor: 'var(--border-hairline)' }}>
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
                    className="group flex items-center justify-between gap-4 px-4 py-3 cursor-pointer transition-colors"
                    style={{ borderColor: 'var(--border-hairline)' }}
                    onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--surface-3)')}
                    onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <span
                        className="w-3.5 h-5 rounded-[2px] shrink-0 shadow-sm relative overflow-hidden"
                        style={{ background: nb.coverColor }}
                      >
                        <span className="absolute inset-y-0 left-0 w-[3px] bg-black/25" />
                      </span>
                      <div className="min-w-0">
                        <div
                          className="folio-serif text-[15px] font-medium truncate leading-tight"
                          style={{ color: 'var(--ink-primary)' }}
                        >
                          {nb.name}
                        </div>
                        <div className="text-[11px] truncate mt-0.5 tabular-nums" style={{ color: 'var(--ink-muted)' }}>
                          {getFolderName(nb.folderId)}
                          <span className="mx-1.5 opacity-45">·</span>
                          {nb.pages.length} {nb.pages.length === 1 ? 'page' : 'pages'}
                          <span className="mx-1.5 opacity-45">·</span>
                          {styleName}
                        </div>
                      </div>
                    </div>

                    <div className="reveal-on-hover flex items-center gap-0.5 shrink-0">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setMoveModalNb(nb);
                        }}
                        className="folio-btn-quiet p-1.5 rounded-md"
                        title="Move to folder"
                      >
                        <FolderIcon className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onDuplicateNotebook(nb.id);
                        }}
                        className="folio-btn-quiet p-1.5 rounded-md"
                        title="Duplicate"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenInNewTab(nb.id);
                        }}
                        className="folio-btn-quiet p-1.5 rounded-md"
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
                          className="p-1.5 rounded-md transition"
                          style={{ color: 'var(--ink-muted)' }}
                          onMouseEnter={(e) => (e.currentTarget.style.color = 'var(--danger-text)')}
                          onMouseLeave={(e) => (e.currentTarget.style.color = 'var(--ink-muted)')}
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
          )}
        </section>
      </div>

      {/* Create / Edit Folder Modal */}
      {folderModal && (
        <div
          className="folio-backdrop fixed inset-0 z-50 flex items-center justify-center p-4"
          onClick={() => setFolderModal(null)}
        >
          <div
            className="folio-modal w-full max-w-sm rounded-2xl p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="folio-serif font-medium text-lg">
                {folderModal.mode === 'create' ? (curFolder ? 'New Subfolder' : 'New Folder') : 'Edit Folder'}
              </h2>
              <button onClick={() => setFolderModal(null)} className="folio-btn-quiet p-1 rounded-lg">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label
                className="block text-[10.5px] uppercase tracking-[0.08em] font-medium mb-1.5"
                style={{ color: 'var(--ink-muted)' }}
              >
                Folder Name
              </label>
              <input
                autoFocus
                value={folderModal.name}
                onChange={(e) => setFolderModal({ ...folderModal, name: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') submitFolderModal();
                }}
                placeholder="e.g. Journals, Research, Studio"
                className="folio-input w-full px-3 py-2 rounded-lg text-xs"
              />
            </div>
            <div>
              <label
                className="block text-[10.5px] uppercase tracking-[0.08em] font-medium mb-2"
                style={{ color: 'var(--ink-muted)' }}
              >
                Tab Color
              </label>
              <div className="flex items-center gap-2 flex-wrap">
                {FOLDER_COLORS.map((hex) => (
                  <button
                    key={hex}
                    onClick={() => setFolderModal({ ...folderModal, color: hex })}
                    className={`w-6 h-6 rounded-full transition ${
                      folderModal.color === hex ? 'scale-110 ring-2 ring-offset-2' : 'opacity-80 hover:opacity-100'
                    }`}
                    style={
                      {
                        background: hex,
                        '--tw-ring-color': 'var(--ink-primary)',
                        '--tw-ring-offset-color': 'var(--surface-elevated)'
                      } as React.CSSProperties
                    }
                  />
                ))}
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                onClick={() => setFolderModal(null)}
                className="folio-btn-secondary px-3.5 py-1.5 rounded-lg text-xs font-medium"
              >
                Cancel
              </button>
              <button
                onClick={submitFolderModal}
                className="folio-btn-primary px-4 py-1.5 rounded-lg text-xs font-medium"
              >
                {folderModal.mode === 'create' ? 'Create Folder' : 'Save'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Move Notebook Modal */}
      {moveModalNb && (
        <div
          className="folio-backdrop fixed inset-0 z-50 flex items-center justify-center p-4"
          onClick={() => setMoveModalNb(null)}
        >
          <div
            className="folio-modal w-full max-w-sm rounded-2xl p-5 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="folio-serif font-medium text-base truncate">
                Move “{moveModalNb.name}”
              </h2>
              <button onClick={() => setMoveModalNb(null)} className="folio-btn-quiet p-1 rounded-lg shrink-0">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="max-h-64 overflow-y-auto space-y-1">
              <button
                onClick={() => {
                  onMoveNotebook(moveModalNb.id, null);
                  setMoveModalNb(null);
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs text-left transition ${
                  !moveModalNb.folderId ? 'folio-chip-active' : 'folio-btn-quiet'
                }`}
              >
                <FolderOpen className="w-4 h-4 opacity-70" />
                <span>Library (Unfiled)</span>
              </button>
              {folders.map((f) => (
                <button
                  key={f.id}
                  onClick={() => {
                    onMoveNotebook(moveModalNb.id, f.id);
                    setMoveModalNb(null);
                  }}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs text-left transition ${
                    moveModalNb.folderId === f.id ? 'folio-chip-active' : 'folio-btn-quiet'
                  }`}
                >
                  <FolderIcon className="w-4 h-4 shrink-0" style={{ color: f.color, fill: `${f.color}28` }} />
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
