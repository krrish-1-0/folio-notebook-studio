export type PaperStyle = 'ruled' | 'wide' | 'dots' | 'grid' | 'blank';
export type PaperTint = 'cream' | 'sage' | 'sepia' | 'blush' | 'sky' | 'midnight';
export type BindingStyle = 'stitched' | 'spiral';
export type DrawTool = 'type' | 'pen' | 'highlighter' | 'eraser' | 'line' | 'rect' | 'circle' | 'arrow';

export interface Point {
  x: number;
  y: number;
}

export interface Stroke {
  id: string;
  shape: 'freehand' | 'line' | 'rect' | 'circle' | 'arrow';
  color: string;
  size: number;
  alpha: number;
  points: Point[];
}

export interface Page {
  id: string;
  title: string;
  date: string;
  bookmarked?: boolean;
  content: string;
  strokes: Stroke[];
}

export interface Notebook {
  id: string;
  folderId: string | null;
  name: string;
  coverColor: string;
  paperTint: PaperTint;
  paperStyle: PaperStyle;
  binding: BindingStyle;
  font: string;
  updatedAt: number;
  pages: Page[];
}

export interface Folder {
  id: string;
  parentId: string | null;
  name: string;
  color: string;
  updatedAt: number;
}

export interface FolioState {
  _updatedAt: number;
  folders: Folder[];
  notebooks: Notebook[];
  activeNotebookId: string;
  currentPageIndex: number;
  spreadMode?: boolean;
  soundEnabled?: boolean;
}

export type SyncStatus = 'synced' | 'syncing' | 'local' | 'error';

export const CLOUD_WORKER_URL = 'https://folio-studio-backend.krrishkaptan.workers.dev';

export const COVER_SWATCHES = [
  { name: 'Forest Emerald', hex: '#2f5241' },
  { name: 'Royal Indigo', hex: '#2d3f63' },
  { name: 'Terracotta', hex: '#944334' },
  { name: 'Plum Berry', hex: '#63324f' },
  { name: 'Deep Teal', hex: '#255259' },
  { name: 'Espresso', hex: '#4a3529' },
  { name: 'Ochre Gold', hex: '#9c7129' },
  { name: 'Dusty Rose', hex: '#8c4c58' },
  { name: 'Olive Sage', hex: '#4f5d3b' },
  { name: 'Charcoal', hex: '#33363c' }
];

export const PAPER_TINTS: { id: PaperTint; name: string; swatch: string }[] = [
  { id: 'cream', name: 'Warm Cream', swatch: '#f4edd9' },
  { id: 'sage', name: 'Sage Mist', swatch: '#e7efe4' },
  { id: 'sepia', name: 'Parchment', swatch: '#ecdfc6' },
  { id: 'blush', name: 'Blush Cotton', swatch: '#f3e8e5' },
  { id: 'sky', name: 'Sky Mist', swatch: '#e6eef4' },
  { id: 'midnight', name: 'Midnight Ink', swatch: '#1e2127' }
];

export const PAPER_STYLES: { id: PaperStyle; name: string }[] = [
  { id: 'ruled', name: 'Ruled' },
  { id: 'wide', name: 'Wide Ruled' },
  { id: 'dots', name: 'Dot Grid' },
  { id: 'grid', name: 'Graph' },
  { id: 'blank', name: 'Blank' }
];

export const NOTEBOOK_FONTS: { label: string; value: string }[] = [
  { label: 'Newsreader Serif', value: "'Newsreader', 'Lora', Georgia, serif" },
  { label: 'Editorial Serif', value: "'Lora', Georgia, serif" },
  { label: 'Handwriting', value: "'Caveat', cursive" },
  { label: 'Pen Script', value: "'Kalam', cursive" },
  { label: 'Clean Sans', value: "'Inter', system-ui, sans-serif" },
  { label: 'Typewriter', value: "'JetBrains Mono', monospace" }
];
