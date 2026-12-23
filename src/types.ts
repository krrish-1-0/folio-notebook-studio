export type PaperStyle = 'ruled' | 'dots' | 'grid' | 'blank';
export type PaperTint = 'cream' | 'sage' | 'sepia' | 'midnight';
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
}

export type SyncStatus = 'synced' | 'syncing' | 'local' | 'error';

export const CLOUD_WORKER_URL = 'https://folio-studio-backend.krrishkaptan.workers.dev';
