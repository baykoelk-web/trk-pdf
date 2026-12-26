import { useCallback, useEffect, useRef, useState } from 'react';
import { Upload, X } from 'lucide-react';
import { LibraryView } from './components/LibraryView';
import { OfflineIndicator } from './components/OfflineIndicator';
import { ReaderWorkspace } from './components/ReaderWorkspace';
import {
  deletePdfBinary,
  loadLibraryMeta,
  loadPdfBinary,
  loadReaderPreferences,
  saveLibraryMeta,
  savePdfBinary,
  saveReaderPreferences,
} from './lib/pdfStorage';
import { generatePdfThumbnailAndInfo } from './lib/pdfWorker';
import { createSamplePdfBytes } from './lib/samplePdf';
import type { ReaderPreferences, StoredPdfMeta } from './types/pdf';

const SAMPLE_DOC_ID = 'sayfa_sample_handbook_v1';

interface DesktopPdfPayload {
  name: string;
  bytes: Uint8Array;
}

interface SayfaDesktopBridge {
  isElectron: boolean;
  consumePendingPdf: () => Promise<DesktopPdfPayload | null>;
  openPdfDialog: () => Promise<DesktopPdfPayload[]>;
  onOpenPdfFile: (callback: (payload: DesktopPdfPayload) => void) => () => void;
}

declare global {
  interface Window {
    sayfaDesktop?: SayfaDesktopBridge;
  }
}

export default function App() {
  const [documents, setDocuments] = useState<StoredPdfMeta[]>(() => loadLibraryMeta());
  const [preferences, setPreferences] = useState<ReaderPreferences>(() =>
    loadReaderPreferences()
  );

  const [activeDocId, setActiveDocId] = useState<string | null>(null);
  const [activePdfBytes, setActivePdfBytes] = useState<Uint8Array | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const dragCounterRef = useRef(0);

  // Sync Tailwind v4 .dark class with Night reading theme
  useEffect(() => {
    const root = document.documentElement;
    if (preferences.theme === 'night') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [preferences.theme]);

  // Persist library metadata whenever documents change
  useEffect(() => {
    saveLibraryMeta(documents);
  }, [documents]);

  // Auto-dismiss transient toast feedback
  useEffect(() => {
    if (!toastMessage) return;
    const t = setTimeout(() => setToastMessage(null), 4200);
    return () => clearTimeout(t);
  }, [toastMessage]);

  const handleUpdatePreferences = useCallback((patch: Partial<ReaderPreferences>) => {
    setPreferences((prev) => {
      const next = { ...prev, ...patch };
      saveReaderPreferences(next);
      return next;
    });
  }, []);

  const handleUpdateDocMeta = useCallback(
    (docId: string, updater: (prev: StoredPdfMeta) => StoredPdfMeta) => {
      setDocuments((prev) => prev.map((d) => (d.id === docId ? updater(d) : d)));
    },
    []
  );

  const handleOpenDocument = useCallback(async (doc: StoredPdfMeta) => {
    let bytes = await loadPdfBinary(doc.id);

    // Regenerate sample bytes automatically if cleared from browser storage
    if (!bytes && doc.isSample) {
      bytes = createSamplePdfBytes();
      await savePdfBinary(doc.id, bytes);
    }

    if (!bytes) {
      setToastMessage(
        `"${doc.name}" dosyasının önbelleği bulunamadı. Lütfen PDF dosyasını tekrar seçin.`
      );
      return;
    }

    const now = Date.now();
    setDocuments((prev) =>
      prev
        .map((d) => (d.id === doc.id ? { ...d, lastOpenedAt: now } : d))
        .sort((a, b) => b.lastOpenedAt - a.lastOpenedAt)
    );
    setActivePdfBytes(bytes);
    setActiveDocId(doc.id);
  }, []);

  const handleOpenSample = useCallback(async () => {
    setIsImporting(true);
    try {
      const existing = documents.find((d) => d.id === SAMPLE_DOC_ID);
      if (existing) {
        await handleOpenDocument(existing);
        return;
      }

      const bytes = createSamplePdfBytes();
      const { pageCount, thumbnailDataUrl } = await generatePdfThumbnailAndInfo(bytes);
      await savePdfBinary(SAMPLE_DOC_ID, bytes);

      const now = Date.now();
      const sampleMeta: StoredPdfMeta = {
        id: SAMPLE_DOC_ID,
        name: 'Dijital Okuma ve Tipografi Rehberi (Örnek).pdf',
        size: bytes.byteLength,
        pageCount,
        lastPage: 1,
        lastOpenedAt: now,
        addedAt: now,
        thumbnailDataUrl,
        bookmarks: [{ id: 'bm_sample_1', page: 2, label: 'Sayfa 2', createdAt: now }],
        notes: [
          {
            id: 'note_sample_1',
            page: 1,
            content: 'Araç çubuğundaki Sepya ve Gece modlarını bu sayfa üzerinde test edebilirsiniz.',
            createdAt: now,
            updatedAt: now,
          },
        ],
        isSample: true,
      };

      setDocuments((prev) => [sampleMeta, ...prev]);
      setActivePdfBytes(bytes);
      setActiveDocId(sampleMeta.id);
    } catch {
      setToastMessage('Örnek PDF oluşturulurken bir hata meydana geldi.');
    } finally {
      setIsImporting(false);
    }
  }, [documents, handleOpenDocument]);

  const handleImportFiles = useCallback(async (fileList: FileList | File[]) => {
    const files = Array.from(fileList).filter(
      (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
    );

    if (files.length === 0) {
      setToastMessage('Lütfen geçerli bir PDF (.pdf) dosyası seçin.');
      return;
    }

    setIsImporting(true);
    let firstOpened: { meta: StoredPdfMeta; bytes: Uint8Array } | null = null;

    try {
      const addedMetas: StoredPdfMeta[] = [];

      for (const file of files) {
        const buffer = await file.arrayBuffer();
        const bytes = new Uint8Array(buffer);

        let pageCount = 1;
        let thumbnailDataUrl: string | undefined;

        try {
          const info = await generatePdfThumbnailAndInfo(bytes);
          pageCount = info.pageCount;
          thumbnailDataUrl = info.thumbnailDataUrl;
        } catch {
          // Password-protected PDFs fail thumbnail generation before password entry;
          // still import so the reader can prompt the user for the password.
          pageCount = 1;
        }

        const now = Date.now();
        const id = `pdf_${now}_${Math.random().toString(36).slice(2, 8)}`;
        await savePdfBinary(id, bytes);

        const meta: StoredPdfMeta = {
          id,
          name: file.name,
          size: file.size,
          pageCount,
          lastPage: 1,
          lastOpenedAt: now,
          addedAt: now,
          thumbnailDataUrl,
          bookmarks: [],
          notes: [],
        };

        addedMetas.push(meta);
        if (!firstOpened) {
          firstOpened = { meta, bytes };
        }
      }

      setDocuments((prev) =>
        [...addedMetas, ...prev].sort((a, b) => b.lastOpenedAt - a.lastOpenedAt)
      );

      if (firstOpened) {
        setActivePdfBytes(firstOpened.bytes);
        setActiveDocId(firstOpened.meta.id);
      }
    } catch {
      setToastMessage('PDF dosyası okunurken bir hata oluştu.');
    } finally {
      setIsImporting(false);
    }
  }, []);

  const handleDeleteDocument = useCallback(
    async (docId: string) => {
      await deletePdfBinary(docId);
      setDocuments((prev) => prev.filter((d) => d.id !== docId));
      if (activeDocId === docId) {
        setActiveDocId(null);
        setActivePdfBytes(null);
      }
    },
    [activeDocId]
  );

  const handleImportBytes = useCallback(
    async (payload: DesktopPdfPayload) => {
      const safeBytes = new Uint8Array(payload.bytes.byteLength);
      safeBytes.set(payload.bytes);
      const file = new File([safeBytes], payload.name, { type: 'application/pdf' });
      await handleImportFiles([file]);
    },
    [handleImportFiles]
  );

  // Listen for PDFs opened via Windows File Explorer ("Birlikte Aç") or native menu when running in Electron
  useEffect(() => {
    const desktop = window.sayfaDesktop;
    if (!desktop?.isElectron) return;

    desktop.consumePendingPdf().then((pending) => {
      if (pending) {
        handleImportBytes(pending);
      }
    });

    const unsubscribe = desktop.onOpenPdfFile((payload) => {
      handleImportBytes(payload);
    });

    return () => {
      unsubscribe();
    };
  }, [handleImportBytes]);

  // Global window drag & drop support
  useEffect(() => {
    const onDragEnter = (e: DragEvent) => {
      if (!e.dataTransfer?.types.includes('Files')) return;
      e.preventDefault();
      dragCounterRef.current += 1;
      setIsDragOver(true);
    };

    const onDragOver = (e: DragEvent) => {
      if (!e.dataTransfer?.types.includes('Files')) return;
      e.preventDefault();
    };

    const onDragLeave = (e: DragEvent) => {
      if (!e.dataTransfer?.types.includes('Files')) return;
      e.preventDefault();
      dragCounterRef.current = Math.max(0, dragCounterRef.current - 1);
      if (dragCounterRef.current === 0) {
        setIsDragOver(false);
      }
    };

    const onDrop = (e: DragEvent) => {
      e.preventDefault();
      dragCounterRef.current = 0;
      setIsDragOver(false);
      if (e.dataTransfer?.files && e.dataTransfer.files.length > 0) {
        handleImportFiles(e.dataTransfer.files);
      }
    };

    window.addEventListener('dragenter', onDragEnter);
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);

    return () => {
      window.removeEventListener('dragenter', onDragEnter);
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
    };
  }, [handleImportFiles]);

  const activeDoc = activeDocId
    ? documents.find((d) => d.id === activeDocId) ?? null
    : null;

  return (
    <div className="relative h-full w-full">
      {activeDoc && activePdfBytes ? (
        <ReaderWorkspace
          docMeta={activeDoc}
          pdfBytes={activePdfBytes}
          preferences={preferences}
          onUpdatePreferences={handleUpdatePreferences}
          onUpdateDocMeta={handleUpdateDocMeta}
          onClose={() => {
            setActiveDocId(null);
            setActivePdfBytes(null);
          }}
        />
      ) : (
        <LibraryView
          documents={documents}
          isImporting={isImporting}
          onSelectFiles={handleImportFiles}
          onOpenDocument={handleOpenDocument}
          onDeleteDocument={handleDeleteDocument}
          onOpenSample={handleOpenSample}
        />
      )}

      {/* Global Drag & Drop Overlay */}
      {isDragOver && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-6 backdrop-blur-xs">
          <div className="flex max-w-md flex-col items-center rounded-2xl border-2 border-dashed border-blue-500 bg-white px-10 py-10 text-center shadow-2xl dark:bg-slate-900">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950 dark:text-blue-400">
              <Upload className="h-6 w-6" />
            </div>
            <p className="mt-4 text-base font-semibold text-slate-900 dark:text-white">
              PDF dosyasını bırakın
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Belgeniz anında yerel kütüphanenize eklenecek ve açılacaktır.
            </p>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toastMessage && (
        <div
          role="status"
          className="fixed right-5 bottom-5 z-50 flex max-w-sm items-center gap-3 rounded-lg border border-slate-200 bg-slate-900 px-4 py-3 text-xs font-medium text-white shadow-lg dark:border-slate-700 dark:bg-slate-800"
        >
          <span className="leading-relaxed">{toastMessage}</span>
          <button
            type="button"
            aria-label="Bildirimi kapat"
            onClick={() => setToastMessage(null)}
            className="shrink-0 rounded p-0.5 text-slate-400 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
}
