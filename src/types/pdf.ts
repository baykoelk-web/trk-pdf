export type ReadingTheme = 'light' | 'sepia' | 'night';

export type ViewLayout = 'continuous' | 'single' | 'double';

export type ZoomMode = 'fit-width' | 'fit-page' | 'custom';

export interface PdfBookmark {
  id: string;
  page: number;
  label: string;
  createdAt: number;
}

export interface PdfNote {
  id: string;
  page: number;
  content: string;
  createdAt: number;
  updatedAt: number;
}

export interface StoredPdfMeta {
  id: string;
  name: string;
  size: number;
  pageCount: number;
  lastPage: number;
  lastOpenedAt: number;
  addedAt: number;
  thumbnailDataUrl?: string;
  bookmarks: PdfBookmark[];
  notes: PdfNote[];
  isSample?: boolean;
}

export interface OutlineNode {
  title: string;
  pageNumber: number | null;
  items: OutlineNode[];
}

export interface SearchMatch {
  pageNumber: number;
  matchIndexInPage: number;
  snippet: string;
}

export interface ReaderPreferences {
  theme: ReadingTheme;
  layout: ViewLayout;
  zoomMode: ZoomMode;
  customScale: number;
  sidebarOpen: boolean;
}
