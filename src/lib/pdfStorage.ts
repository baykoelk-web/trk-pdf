import type { ReaderPreferences, StoredPdfMeta } from '../types/pdf';

const DB_NAME = 'sayfa_pdf_reader_db';
const DB_VERSION = 1;
const FILE_STORE = 'pdf_files';
const META_KEY = 'sayfa_pdf_library_meta_v1';
const PREFS_KEY = 'sayfa_reader_prefs_v1';

// In-memory fallback when IndexedDB is restricted
const memoryBlobs = new Map<string, Uint8Array>();

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(FILE_STORE)) {
        db.createObjectStore(FILE_STORE);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open IndexedDB'));
  });
}

export async function savePdfBinary(id: string, data: Uint8Array): Promise<void> {
  const copy = new Uint8Array(data.byteLength);
  copy.set(data);
  memoryBlobs.set(id, copy);

  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(FILE_STORE, 'readwrite');
      const store = tx.objectStore(FILE_STORE);
      store.put(copy.buffer, id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Keep working seamlessly using memory fallback
  }
}

export async function loadPdfBinary(id: string): Promise<Uint8Array | null> {
  const cached = memoryBlobs.get(id);
  if (cached) {
    const copy = new Uint8Array(cached.byteLength);
    copy.set(cached);
    return copy;
  }

  try {
    const db = await openDatabase();
    const result = await new Promise<ArrayBuffer | Uint8Array | undefined>((resolve, reject) => {
      const tx = db.transaction(FILE_STORE, 'readonly');
      const store = tx.objectStore(FILE_STORE);
      const req = store.get(id);
      req.onsuccess = () => resolve(req.result as ArrayBuffer | Uint8Array | undefined);
      req.onerror = () => reject(req.error);
    });
    db.close();

    if (!result) return null;
    const bytes = result instanceof Uint8Array ? new Uint8Array(result) : new Uint8Array(result);
    memoryBlobs.set(id, bytes);
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    return copy;
  } catch {
    return null;
  }
}

export async function deletePdfBinary(id: string): Promise<void> {
  memoryBlobs.delete(id);
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(FILE_STORE, 'readwrite');
      const store = tx.objectStore(FILE_STORE);
      store.delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore storage cleanup errors
  }
}

export function loadLibraryMeta(): StoredPdfMeta[] {
  try {
    const raw = localStorage.getItem(META_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as StoredPdfMeta[];
    if (!Array.isArray(parsed)) return [];
    return parsed.sort((a, b) => b.lastOpenedAt - a.lastOpenedAt);
  } catch {
    return [];
  }
}

export function saveLibraryMeta(items: StoredPdfMeta[]): void {
  try {
    localStorage.setItem(META_KEY, JSON.stringify(items));
  } catch {
    // If localStorage quota is hit because of thumbnails, retry without thumbnails
    try {
      const compact = items.map(({ thumbnailDataUrl: _thumb, ...rest }) => rest);
      localStorage.setItem(META_KEY, JSON.stringify(compact));
    } catch {
      // Ignore if still unable to write
    }
  }
}

const DEFAULT_PREFS: ReaderPreferences = {
  theme: 'light',
  layout: 'continuous',
  zoomMode: 'fit-width',
  customScale: 1.15,
  sidebarOpen: true,
};

export function loadReaderPreferences(): ReaderPreferences {
  const isWideViewport =
    typeof window === 'undefined' ? true : window.innerWidth >= 768;
  const fallback: ReaderPreferences = {
    ...DEFAULT_PREFS,
    sidebarOpen: isWideViewport,
  };
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<ReaderPreferences>;
    return {
      theme: parsed.theme === 'sepia' || parsed.theme === 'night' ? parsed.theme : 'light',
      layout: parsed.layout === 'single' || parsed.layout === 'double' ? parsed.layout : 'continuous',
      zoomMode: parsed.zoomMode === 'fit-page' || parsed.zoomMode === 'custom' ? parsed.zoomMode : 'fit-width',
      customScale: typeof parsed.customScale === 'number' && parsed.customScale >= 0.4 && parsed.customScale <= 3 ? parsed.customScale : 1.15,
      sidebarOpen: typeof parsed.sidebarOpen === 'boolean' ? (isWideViewport ? parsed.sidebarOpen : false) : isWideViewport,
    };
  } catch {
    return fallback;
  }
}

export function saveReaderPreferences(prefs: ReaderPreferences): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore
  }
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatRelativeDate(timestamp: number): string {
  const diffMs = Date.now() - timestamp;
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return 'Az önce';
  if (diffMin < 60) return `${diffMin} dk önce`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours} saat önce`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays} gün önce`;
  return new Intl.DateTimeFormat('tr-TR', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(timestamp));
}
