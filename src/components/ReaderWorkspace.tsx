import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PDFDocumentProxy } from '../lib/pdfWorker';
import {
  ArrowLeft,
  Bookmark,
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Columns2,
  Download,
  File as FileIcon,
  Keyboard,
  Lock,
  Maximize2,
  Minimize2,
  Moon,
  PanelLeft,
  Printer,
  RotateCw,
  ScrollText,
  Search,
  Sun,
  SunMedium,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { pdfjsLib } from '../lib/pdfWorker';
import type {
  OutlineNode,
  ReaderPreferences,
  ReadingTheme,
  SearchMatch,
  StoredPdfMeta,
  ViewLayout,
  ZoomMode,
} from '../types/pdf';
import { PdfPageCanvas } from './PdfPageCanvas';
import { ReaderSidebar } from './ReaderSidebar';

interface ReaderWorkspaceProps {
  docMeta: StoredPdfMeta;
  pdfBytes: Uint8Array;
  preferences: ReaderPreferences;
  onUpdatePreferences: (patch: Partial<ReaderPreferences>) => void;
  onUpdateDocMeta: (docId: string, updater: (prev: StoredPdfMeta) => StoredPdfMeta) => void;
  onClose: () => void;
}

const ZOOM_PRESETS = [0.5, 0.75, 1, 1.25, 1.5, 2, 2.5];

async function resolveOutlineItems(
  pdfDoc: PDFDocumentProxy,
  items: Awaited<ReturnType<PDFDocumentProxy['getOutline']>>
): Promise<OutlineNode[]> {
  if (!items || items.length === 0) return [];
  const result: OutlineNode[] = [];

  for (const item of items) {
    let pageNumber: number | null = null;
    try {
      let dest: unknown = item.dest;
      if (typeof dest === 'string') {
        dest = await pdfDoc.getDestination(dest);
      }
      if (Array.isArray(dest) && dest[0]) {
        const pageIndex = await pdfDoc.getPageIndex(dest[0]);
        pageNumber = pageIndex + 1;
      }
    } catch {
      pageNumber = null;
    }

    const children =
      item.items && item.items.length > 0
        ? await resolveOutlineItems(pdfDoc, item.items)
        : [];

    result.push({
      title: item.title || 'Başlıksız Bölüm',
      pageNumber,
      items: children,
    });
  }

  return result;
}

export function ReaderWorkspace({
  docMeta,
  pdfBytes,
  preferences,
  onUpdatePreferences,
  onUpdateDocMeta,
  onClose,
}: ReaderWorkspaceProps) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const visibilityMapRef = useRef<Map<number, number>>(new Map());
  const pageTextCacheRef = useRef<Map<number, string>>(new Map());
  const passwordCallbackRef = useRef<((password: string) => void) | null>(null);

  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isLoadingDoc, setIsLoadingDoc] = useState(true);

  const [passwordPromptOpen, setPasswordPromptOpen] = useState(false);
  const [passwordError, setPasswordError] = useState(false);
  const [passwordValue, setPasswordValue] = useState('');

  const [pageCount, setPageCount] = useState(docMeta.pageCount || 1);
  const [currentPage, setCurrentPage] = useState(
    Math.max(1, Math.min(docMeta.lastPage || 1, docMeta.pageCount || 1))
  );
  const [pageInput, setPageInput] = useState(String(docMeta.lastPage || 1));
  const [rotation, setRotation] = useState(0);
  const [basePageSize, setBasePageSize] = useState({ width: 595, height: 842 });
  const [containerSize, setContainerSize] = useState({ width: 960, height: 760 });
  const [outline, setOutline] = useState<OutlineNode[]>([]);

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchMatches, setSearchMatches] = useState<SearchMatch[]>([]);
  const [activeMatchIdx, setActiveMatchIdx] = useState(0);
  const [isSearching, setIsSearching] = useState(false);

  const [zoomMenuOpen, setZoomMenuOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [focusMode, setFocusMode] = useState(false);

  const { theme, layout, zoomMode, customScale, sidebarOpen } = preferences;

  // Observe viewport container size for fit-width / fit-page calculations
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;

    const updateSize = () => {
      setContainerSize({
        width: el.clientWidth,
        height: el.clientHeight,
      });
    };
    updateSize();

    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Load PDF document via pdf.js
  useEffect(() => {
    let cancelled = false;
    let activeDoc: PDFDocumentProxy | null = null;
    pageTextCacheRef.current.clear();

    setIsLoadingDoc(true);
    setLoadError(null);
    setPdfDoc(null);
    setOutline([]);

    const dataCopy = new Uint8Array(pdfBytes.byteLength);
    dataCopy.set(pdfBytes);

    const loadingTask = pdfjsLib.getDocument({ data: dataCopy });

    loadingTask.onPassword = (
      updatePassword: (password: string) => void,
      reason: number
    ) => {
      passwordCallbackRef.current = updatePassword;
      setPasswordError(reason === pdfjsLib.PasswordResponses.INCORRECT_PASSWORD);
      setPasswordPromptOpen(true);
    };

    loadingTask.promise
      .then(async (doc) => {
        if (cancelled) {
          await loadingTask.destroy();
          return;
        }
        activeDoc = doc;
        setPasswordPromptOpen(false);
        setPasswordError(false);
        setPasswordValue('');
        setPdfDoc(doc);
        setPageCount(doc.numPages);

        const safeInitialPage = Math.max(1, Math.min(docMeta.lastPage || 1, doc.numPages));
        setCurrentPage(safeInitialPage);
        setPageInput(String(safeInitialPage));

        if (doc.numPages !== docMeta.pageCount) {
          onUpdateDocMeta(docMeta.id, (prev) => ({ ...prev, pageCount: doc.numPages }));
        }

        try {
          const firstPage = await doc.getPage(1);
          if (!cancelled) {
            const vp = firstPage.getViewport({ scale: 1 });
            setBasePageSize({ width: vp.width, height: vp.height });
          }
        } catch {
          // Keep default A4 dimensions
        }

        try {
          const rawOutline = await doc.getOutline();
          if (!cancelled && rawOutline) {
            const parsed = await resolveOutlineItems(doc, rawOutline);
            if (!cancelled) setOutline(parsed);
          }
        } catch {
          // Document has no readable outline
        }

        if (!cancelled) {
          setIsLoadingDoc(false);
          // Scroll to saved page on open when in continuous mode
          if (safeInitialPage > 1) {
            requestAnimationFrame(() => {
              const target = viewportRef.current?.querySelector(
                `[data-page-number="${safeInitialPage}"]`
              );
              target?.scrollIntoView({ behavior: 'auto', block: 'start' });
            });
          }
        }
      })
      .catch((err) => {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : 'PDF dosyası açılamadı.';
        setLoadError(
          msg.includes('Invalid PDF')
            ? 'Bu dosya geçerli bir PDF belgesi değil veya bozuk görünüyor.'
            : 'PDF yüklenirken bir sorun oluştu. Lütfen başka bir dosya deneyin.'
        );
        setIsLoadingDoc(false);
      });

    return () => {
      cancelled = true;
      passwordCallbackRef.current = null;
      activeDoc?.cleanup().catch(() => {});
      loadingTask.destroy().catch(() => {});
    };
  }, [docMeta.id, pdfBytes]);

  // Persist last read page
  useEffect(() => {
    setPageInput(String(currentPage));
    onUpdateDocMeta(docMeta.id, (prev) =>
      prev.lastPage === currentPage ? prev : { ...prev, lastPage: currentPage }
    );
  }, [currentPage, docMeta.id]);

  // Compute effective scale based on zoom mode, container size, rotation, and layout
  const effectiveScale = useMemo(() => {
    const isQuarterTurn = rotation % 180 !== 0;
    const pageW = isQuarterTurn ? basePageSize.height : basePageSize.width;
    const pageH = isQuarterTurn ? basePageSize.width : basePageSize.height;

    const horizontalPadding = layout === 'double' ? 80 : 64;
    const verticalPadding = 56;
    const availW = Math.max(280, containerSize.width - horizontalPadding);
    const availH = Math.max(300, containerSize.height - verticalPadding);

    if (zoomMode === 'fit-width') {
      const targetW = layout === 'double' ? (availW - 20) / 2 : availW;
      return Math.max(0.4, Math.min(2.4, targetW / pageW));
    }

    if (zoomMode === 'fit-page') {
      const targetW = layout === 'double' ? (availW - 20) / 2 : availW;
      const scaleW = targetW / pageW;
      const scaleH = availH / pageH;
      return Math.max(0.4, Math.min(2.4, Math.min(scaleW, scaleH)));
    }

    return customScale;
  }, [zoomMode, customScale, containerSize, basePageSize, rotation, layout]);

  const estimatedPageDimensions = useMemo(() => {
    const isQuarterTurn = rotation % 180 !== 0;
    const w = (isQuarterTurn ? basePageSize.height : basePageSize.width) * effectiveScale;
    const h = (isQuarterTurn ? basePageSize.width : basePageSize.height) * effectiveScale;
    return { width: Math.round(w), height: Math.round(h) };
  }, [basePageSize, effectiveScale, rotation]);

  const jumpToPage = useCallback(
    (targetPage: number, smooth = true) => {
      const clamped = Math.max(1, Math.min(pageCount, targetPage));
      setCurrentPage(clamped);
      if (layout === 'continuous') {
        const node = viewportRef.current?.querySelector(
          `[data-page-number="${clamped}"]`
        );
        if (node) {
          node.scrollIntoView({
            behavior: smooth ? 'smooth' : 'auto',
            block: 'start',
          });
        }
      } else {
        viewportRef.current?.scrollTo({ top: 0, behavior: 'auto' });
      }
    },
    [pageCount, layout]
  );

  const goPrevPage = useCallback(() => {
    const step = layout === 'double' ? 2 : 1;
    jumpToPage(Math.max(1, currentPage - step));
  }, [currentPage, layout, jumpToPage]);

  const goNextPage = useCallback(() => {
    const step = layout === 'double' ? 2 : 1;
    jumpToPage(Math.min(pageCount, currentPage + step));
  }, [currentPage, pageCount, layout, jumpToPage]);

  const zoomIn = useCallback(() => {
    const next = Math.min(2.5, Math.round((effectiveScale + 0.15) * 100) / 100);
    onUpdatePreferences({ zoomMode: 'custom', customScale: next });
  }, [effectiveScale, onUpdatePreferences]);

  const zoomOut = useCallback(() => {
    const next = Math.max(0.4, Math.round((effectiveScale - 0.15) * 100) / 100);
    onUpdatePreferences({ zoomMode: 'custom', customScale: next });
  }, [effectiveScale, onUpdatePreferences]);

  const toggleBookmark = useCallback(
    (page: number) => {
      onUpdateDocMeta(docMeta.id, (prev) => {
        const exists = prev.bookmarks.some((b) => b.page === page);
        if (exists) {
          return {
            ...prev,
            bookmarks: prev.bookmarks.filter((b) => b.page !== page),
          };
        }
        return {
          ...prev,
          bookmarks: [
            ...prev.bookmarks,
            {
              id: `bm_${Date.now()}_${page}`,
              page,
              label: `Sayfa ${page}`,
              createdAt: Date.now(),
            },
          ],
        };
      });
    },
    [docMeta.id, onUpdateDocMeta]
  );

  const handleAddNote = useCallback(
    (page: number, content: string) => {
      const now = Date.now();
      onUpdateDocMeta(docMeta.id, (prev) => ({
        ...prev,
        notes: [
          ...prev.notes,
          {
            id: `note_${now}_${Math.random().toString(36).slice(2, 6)}`,
            page,
            content,
            createdAt: now,
            updatedAt: now,
          },
        ],
      }));
    },
    [docMeta.id, onUpdateDocMeta]
  );

  const handleDeleteNote = useCallback(
    (noteId: string) => {
      onUpdateDocMeta(docMeta.id, (prev) => ({
        ...prev,
        notes: prev.notes.filter((n) => n.id !== noteId),
      }));
    },
    [docMeta.id, onUpdateDocMeta]
  );

  // Track most visible page in continuous mode
  const handlePageVisible = useCallback((pageNum: number, ratio: number) => {
    const map = visibilityMapRef.current;
    if (ratio <= 0) {
      map.delete(pageNum);
    } else {
      map.set(pageNum, ratio);
    }

    let bestPage = -1;
    let bestRatio = 0;
    for (const [p, r] of map.entries()) {
      if (r > bestRatio) {
        bestRatio = r;
        bestPage = p;
      }
    }
    if (bestPage > 0) {
      setCurrentPage(bestPage);
    }
  }, []);

  // Full-text search across all pages
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!pdfDoc || !trimmed) {
      setSearchMatches([]);
      setActiveMatchIdx(0);
      setIsSearching(false);
      return;
    }

    let cancelled = false;
    setIsSearching(true);

    const timer = setTimeout(async () => {
      const lowerQuery = trimmed.toLowerCase();
      const found: SearchMatch[] = [];

      for (let p = 1; p <= pdfDoc.numPages; p++) {
        if (cancelled) return;
        let fullText = pageTextCacheRef.current.get(p);
        if (fullText === undefined) {
          try {
            const page = await pdfDoc.getPage(p);
            const content = await page.getTextContent();
            fullText = content.items
              .map((item) => ('str' in item ? item.str : ''))
              .join(' ');
            pageTextCacheRef.current.set(p, fullText);
          } catch {
            fullText = '';
          }
        }

        const lowerText = fullText.toLowerCase();
        let searchFrom = 0;
        let matchIndexInPage = 0;

        while (true) {
          const idx = lowerText.indexOf(lowerQuery, searchFrom);
          if (idx === -1) break;
          const start = Math.max(0, idx - 24);
          const end = Math.min(fullText.length, idx + trimmed.length + 24);
          found.push({
            pageNumber: p,
            matchIndexInPage,
            snippet: fullText.slice(start, end).trim(),
          });
          matchIndexInPage += 1;
          searchFrom = idx + Math.max(1, lowerQuery.length);
        }
      }

      if (!cancelled) {
        setSearchMatches(found);
        setActiveMatchIdx(0);
        setIsSearching(false);
        if (found.length > 0) {
          jumpToPage(found[0].pageNumber, true);
        }
      }
    }, 180);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [pdfDoc, searchQuery]);

  const cycleMatch = useCallback(
    (delta: number) => {
      if (searchMatches.length === 0) return;
      const nextIdx = (activeMatchIdx + delta + searchMatches.length) % searchMatches.length;
      setActiveMatchIdx(nextIdx);
      const match = searchMatches[nextIdx];
      if (match) {
        jumpToPage(match.pageNumber, true);
      }
    },
    [searchMatches, activeMatchIdx, jumpToPage]
  );

  // Download & Print handlers (no window.open / window.alert)
  const handleDownload = useCallback(() => {
    const safeBytes = new Uint8Array(pdfBytes.byteLength);
    safeBytes.set(pdfBytes);
    const blob = new Blob([safeBytes], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = docMeta.name.endsWith('.pdf') ? docMeta.name : `${docMeta.name}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, [pdfBytes, docMeta.name]);

  const handlePrint = useCallback(() => {
    const safeBytes = new Uint8Array(pdfBytes.byteLength);
    safeBytes.set(pdfBytes);
    const blob = new Blob([safeBytes], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.src = url;
    document.body.appendChild(iframe);
    iframe.onload = () => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } catch {
        window.print();
      }
      setTimeout(() => {
        iframe.remove();
        URL.revokeObjectURL(url);
      }, 60000);
    };
  }, [pdfBytes]);

  // Global keyboard shortcuts inside reader
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.isContentEditable;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setSearchOpen(true);
        requestAnimationFrame(() => searchInputRef.current?.focus());
        return;
      }

      if (e.key === 'Escape') {
        if (searchOpen) {
          setSearchOpen(false);
          setSearchQuery('');
        } else if (shortcutsOpen) {
          setShortcutsOpen(false);
        } else if (zoomMenuOpen) {
          setZoomMenuOpen(false);
        } else if (focusMode) {
          setFocusMode(false);
        }
        return;
      }

      if (isTyping) return;

      if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        e.preventDefault();
        goNextPage();
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        goPrevPage();
      } else if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        zoomIn();
      } else if (e.key === '-') {
        e.preventDefault();
        zoomOut();
      } else if (e.key === '0') {
        e.preventDefault();
        onUpdatePreferences({ zoomMode: 'fit-width' });
      } else if (e.key.toLowerCase() === 'b') {
        e.preventDefault();
        toggleBookmark(currentPage);
      } else if (e.key.toLowerCase() === 'r') {
        e.preventDefault();
        setRotation((prev) => (prev + 90) % 360);
      } else if (e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setFocusMode((prev) => !prev);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    searchOpen,
    shortcutsOpen,
    zoomMenuOpen,
    focusMode,
    currentPage,
    goNextPage,
    goPrevPage,
    zoomIn,
    zoomOut,
    toggleBookmark,
    onUpdatePreferences,
  ]);

  const bookmarkedPages = useMemo(
    () => new Set(docMeta.bookmarks.map((b) => b.page)),
    [docMeta.bookmarks]
  );

  const activeMatch = searchMatches[activeMatchIdx] ?? null;

  const visiblePages = useMemo(() => {
    if (layout === 'continuous') {
      return Array.from({ length: pageCount }, (_, i) => i + 1);
    }
    if (layout === 'single') {
      return [currentPage];
    }
    // Double page spread
    const leftPage = currentPage % 2 === 0 && currentPage > 1 ? currentPage - 1 : currentPage;
    return leftPage + 1 <= pageCount ? [leftPage, leftPage + 1] : [leftPage];
  }, [layout, pageCount, currentPage]);

  const canvasBgClass =
    theme === 'night'
      ? 'bg-slate-950'
      : theme === 'sepia'
        ? 'bg-[#EFE8DB]'
        : 'bg-[#EEF1F5]';

  const toolbarBgClass =
    theme === 'sepia'
      ? 'border-[#E2D9C9] bg-[#F7F2E9] text-stone-800'
      : 'border-slate-200 bg-white text-slate-800 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100';

  const iconBtnClass =
    theme === 'sepia'
      ? 'flex h-8 w-8 items-center justify-center rounded-md text-stone-600 transition-colors hover:bg-stone-200/70 hover:text-stone-900 disabled:opacity-35'
      : 'flex h-8 w-8 items-center justify-center rounded-md text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:opacity-35 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100';

  const handlePasswordSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordValue || !passwordCallbackRef.current) return;
    passwordCallbackRef.current(passwordValue);
  };

  return (
    <div className={`flex h-full flex-col overflow-hidden ${canvasBgClass}`}>
      {/* Reader Top Toolbar */}
      {!focusMode && (
        <header
          className={`z-30 flex h-13 shrink-0 items-center justify-between gap-3 border-b px-3 transition-colors ${toolbarBgClass}`}
        >
          {/* Left: Back, Sidebar Toggle, Document Title */}
          <div className="flex min-w-0 items-center gap-1.5">
            <button
              type="button"
              onClick={onClose}
              title="Kütüphaneye dön"
              className="flex h-8 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-slate-600 whitespace-nowrap transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              <ArrowLeft className="h-4 w-4 shrink-0" />
              <span className="hidden sm:inline">Kütüphane</span>
            </button>

            <span className="h-4 w-px bg-slate-200 dark:bg-slate-800" aria-hidden="true" />

            <button
              type="button"
              aria-label={sidebarOpen ? 'Kenar çubuğunu gizle' : 'Kenar çubuğunu göster'}
              title={sidebarOpen ? 'Kenar çubuğunu gizle' : 'Kenar çubuğunu göster'}
              onClick={() => onUpdatePreferences({ sidebarOpen: !sidebarOpen })}
              className={`${iconBtnClass} ${
                sidebarOpen ? 'bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-white' : ''
              }`}
            >
              <PanelLeft className="h-4 w-4" />
            </button>

            <h1
              title={docMeta.name}
              className="ml-1 hidden max-w-[200px] truncate text-sm font-semibold lg:block xl:max-w-[280px]"
            >
              {docMeta.name}
            </h1>
          </div>

          {/* Center: Page Controls & Zoom Controls */}
          <div className="flex items-center gap-1 sm:gap-2">
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                aria-label="Önceki sayfa"
                title="Önceki sayfa (←)"
                disabled={currentPage <= 1}
                onClick={goPrevPage}
                className={iconBtnClass}
              >
                <ChevronLeft className="h-4 w-4" />
              </button>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const parsed = parseInt(pageInput, 10);
                  if (!Number.isNaN(parsed)) {
                    jumpToPage(parsed);
                  } else {
                    setPageInput(String(currentPage));
                  }
                }}
                className="flex items-center gap-1.5 px-1"
              >
                <input
                  type="text"
                  inputMode="numeric"
                  aria-label="Sayfa numarası"
                  value={pageInput}
                  onChange={(e) => setPageInput(e.target.value.replace(/[^0-9]/g, ''))}
                  onBlur={() => {
                    const parsed = parseInt(pageInput, 10);
                    if (!Number.isNaN(parsed) && parsed !== currentPage) {
                      jumpToPage(parsed);
                    } else {
                      setPageInput(String(currentPage));
                    }
                  }}
                  className="h-7 w-11 rounded border border-slate-200 bg-slate-50 text-center font-mono text-xs tabular-nums focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:focus:border-blue-400"
                />
                <span className="font-mono text-xs tabular-nums text-slate-400 dark:text-slate-500">
                  / {pageCount}
                </span>
              </form>

              <button
                type="button"
                aria-label="Sonraki sayfa"
                title="Sonraki sayfa (→)"
                disabled={currentPage >= pageCount}
                onClick={goNextPage}
                className={iconBtnClass}
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <span className="hidden h-4 w-px bg-slate-200 sm:block dark:bg-slate-800" aria-hidden="true" />

            {/* Zoom Controls */}
            <div className="relative hidden items-center gap-0.5 sm:flex">
              <button
                type="button"
                aria-label="Uzaklaştır"
                title="Uzaklaştır (-)"
                onClick={zoomOut}
                className={iconBtnClass}
              >
                <ZoomOut className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => setZoomMenuOpen((prev) => !prev)}
                className="flex h-8 min-w-[66px] items-center justify-center gap-1 rounded-md px-2 font-mono text-xs font-medium tabular-nums whitespace-nowrap transition-colors hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <span>%{Math.round(effectiveScale * 100)}</span>
                <ChevronDown className="h-3 w-3 opacity-60" />
              </button>

              <button
                type="button"
                aria-label="Yakınlaştır"
                title="Yakınlaştır (+)"
                onClick={zoomIn}
                className={iconBtnClass}
              >
                <ZoomIn className="h-4 w-4" />
              </button>

              {zoomMenuOpen && (
                <div
                  className="absolute top-10 left-1/2 z-40 w-44 -translate-x-1/2 rounded-lg border border-slate-200 bg-white py-1.5 shadow-lg dark:border-slate-700 dark:bg-slate-900"
                  onMouseLeave={() => setZoomMenuOpen(false)}
                >
                  {(
                    [
                      { mode: 'fit-width' as ZoomMode, label: 'Genişliğe Sığdır' },
                      { mode: 'fit-page' as ZoomMode, label: 'Sayfaya Sığdır' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.mode}
                      type="button"
                      onClick={() => {
                        onUpdatePreferences({ zoomMode: item.mode });
                        setZoomMenuOpen(false);
                      }}
                      className={`flex w-full items-center justify-between px-3 py-1.5 text-left text-xs transition-colors hover:bg-slate-100 dark:hover:bg-slate-800 ${
                        zoomMode === item.mode
                          ? 'font-semibold text-blue-600 dark:text-blue-400'
                          : 'text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      <span>{item.label}</span>
                    </button>
                  ))}
                  <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                  {ZOOM_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        onUpdatePreferences({ zoomMode: 'custom', customScale: preset });
                        setZoomMenuOpen(false);
                      }}
                      className={`flex w-full items-center justify-between px-3 py-1.5 text-left font-mono text-xs tabular-nums transition-colors hover:bg-slate-100 dark:hover:bg-slate-800 ${
                        zoomMode === 'custom' && Math.abs(customScale - preset) < 0.02
                          ? 'font-semibold text-blue-600 dark:text-blue-400'
                          : 'text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      <span>%{Math.round(preset * 100)}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right: Search, View Layout, Reading Theme, Utilities */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label="Belge içinde ara"
              title="Belge içinde ara (Ctrl+F)"
              onClick={() => {
                setSearchOpen((prev) => {
                  const next = !prev;
                  if (next) requestAnimationFrame(() => searchInputRef.current?.focus());
                  else setSearchQuery('');
                  return next;
                });
              }}
              className={`${iconBtnClass} ${
                searchOpen ? 'bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400' : ''
              }`}
            >
              <Search className="h-4 w-4" />
            </button>

            <button
              type="button"
              aria-label="Yer imi ekle veya kaldır"
              title="Sayfaya yer imi ekle (B)"
              onClick={() => toggleBookmark(currentPage)}
              className={`${iconBtnClass} ${
                bookmarkedPages.has(currentPage)
                  ? 'text-blue-600 dark:text-blue-400'
                  : ''
              }`}
            >
              <Bookmark
                className={`h-4 w-4 ${bookmarkedPages.has(currentPage) ? 'fill-current' : ''}`}
              />
            </button>

            <span className="hidden h-4 w-px bg-slate-200 md:block dark:bg-slate-800" aria-hidden="true" />

            {/* View Layout Selector */}
            <div
              role="group"
              aria-label="Sayfa düzeni"
              className="hidden items-center rounded-md bg-slate-100/90 p-0.5 md:flex dark:bg-slate-800"
            >
              {(
                [
                  { id: 'continuous' as ViewLayout, title: 'Sürekli Kaydırma', icon: ScrollText },
                  { id: 'single' as ViewLayout, title: 'Tek Sayfa', icon: FileIcon },
                  { id: 'double' as ViewLayout, title: 'Çift Sayfa', icon: Columns2 },
                ] as const
              ).map(({ id, title, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  title={title}
                  aria-label={title}
                  onClick={() => onUpdatePreferences({ layout: id })}
                  className={`flex h-7 w-7 items-center justify-center rounded transition-colors ${
                    layout === id
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                      : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                </button>
              ))}
            </div>

            {/* Reading Paper Theme Selector */}
            <div
              role="group"
              aria-label="Okuma teması"
              className="hidden items-center rounded-md bg-slate-100/90 p-0.5 sm:flex dark:bg-slate-800"
            >
              {(
                [
                  { id: 'light' as ReadingTheme, title: 'Aydınlık Mod', icon: Sun },
                  { id: 'sepia' as ReadingTheme, title: 'Sepya Kağıt Modu', icon: SunMedium },
                  { id: 'night' as ReadingTheme, title: 'Gece Okuma Modu', icon: Moon },
                ] as const
              ).map(({ id, title, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  title={title}
                  aria-label={title}
                  onClick={() => onUpdatePreferences({ theme: id })}
                  className={`flex h-7 w-7 items-center justify-center rounded transition-colors ${
                    theme === id
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                      : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                </button>
              ))}
            </div>

            <button
              type="button"
              aria-label="Saat yönünde 90 derece döndür"
              title="Döndür (R)"
              onClick={() => setRotation((prev) => (prev + 90) % 360)}
              className={`hidden lg:flex ${iconBtnClass}`}
            >
              <RotateCw className="h-4 w-4" />
            </button>

            <button
              type="button"
              aria-label="PDF İndir"
              title="İndir"
              onClick={handleDownload}
              className={`hidden xl:flex ${iconBtnClass}`}
            >
              <Download className="h-4 w-4" />
            </button>

            <button
              type="button"
              aria-label="Yazdır"
              title="Yazdır"
              onClick={handlePrint}
              className={`hidden xl:flex ${iconBtnClass}`}
            >
              <Printer className="h-4 w-4" />
            </button>

            <button
              type="button"
              aria-label="Klavye kısayolları"
              title="Klavye kısayolları"
              onClick={() => setShortcutsOpen((prev) => !prev)}
              className={`hidden lg:flex ${iconBtnClass}`}
            >
              <Keyboard className="h-4 w-4" />
            </button>

            <button
              type="button"
              aria-label="Odak okuma modu"
              title="Odak modu (F)"
              onClick={() => setFocusMode(true)}
              className={iconBtnClass}
            >
              <Maximize2 className="h-4 w-4" />
            </button>
          </div>
        </header>
      )}

      {/* Floating Focus Mode Exit Pill */}
      {focusMode && (
        <div className="fixed top-4 right-5 z-40 flex items-center gap-2 rounded-lg border border-slate-200 bg-white/95 px-3 py-1.5 text-xs shadow-md backdrop-blur-xs dark:border-slate-700 dark:bg-slate-900/95 dark:text-slate-100">
          <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {currentPage} / {pageCount}
          </span>
          <span className="h-3.5 w-px bg-slate-200 dark:bg-slate-700" aria-hidden="true" />
          <button
            type="button"
            onClick={() => setFocusMode(false)}
            className="inline-flex items-center gap-1.5 font-medium text-slate-700 hover:text-blue-600 dark:text-slate-200 dark:hover:text-blue-400"
          >
            <Minimize2 className="h-3.5 w-3.5" />
            <span>Odak Modundan Çık</span>
          </button>
        </div>
      )}

      {/* Floating In-Document Search Bar */}
      {searchOpen && (
        <div className="fixed top-15 right-3 left-3 z-40 flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 shadow-lg sm:top-16 sm:right-6 sm:left-auto dark:border-slate-700 dark:bg-slate-900">
          <Search className="h-4 w-4 shrink-0 text-slate-400" />
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                cycleMatch(e.shiftKey ? -1 : 1);
              }
            }}
            placeholder="Belgede ara..."
            className="w-48 bg-transparent text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none sm:w-56 dark:text-slate-100"
          />

          <span className="min-w-[54px] text-right font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
            {isSearching
              ? 'Aranıyor...'
              : searchQuery.trim()
                ? searchMatches.length > 0
                  ? `${activeMatchIdx + 1} / ${searchMatches.length}`
                  : '0 sonuç'
                : ''}
          </span>

          <div className="flex items-center border-l border-slate-200 pl-1.5 dark:border-slate-700">
            <button
              type="button"
              disabled={searchMatches.length === 0}
              aria-label="Önceki eşleşme"
              onClick={() => cycleMatch(-1)}
              className="flex h-7 w-7 items-center justify-center rounded text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-35 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              <ChevronUp className="h-4 w-4" />
            </button>
            <button
              type="button"
              disabled={searchMatches.length === 0}
              aria-label="Sonraki eşleşme"
              onClick={() => cycleMatch(1)}
              className="flex h-7 w-7 items-center justify-center rounded text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-35 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              <ChevronDown className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label="Aramayı kapat"
              onClick={() => {
                setSearchOpen(false);
                setSearchQuery('');
              }}
              className="ml-0.5 flex h-7 w-7 items-center justify-center rounded text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Main Split Workspace: Sidebar + PDF Canvas */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {!focusMode && sidebarOpen && pdfDoc && (
          <>
            {/* Mobile backdrop for overlay drawer */}
            <div
              aria-hidden="true"
              onClick={() => onUpdatePreferences({ sidebarOpen: false })}
              className="fixed inset-0 z-30 bg-slate-950/40 backdrop-blur-[1px] md:hidden"
            />
            <div className="fixed inset-y-0 left-0 z-40 h-full shadow-xl md:static md:z-auto md:shadow-none">
              <ReaderSidebar
                pdfDoc={pdfDoc}
                pageCount={pageCount}
                currentPage={currentPage}
                outline={outline}
                bookmarks={docMeta.bookmarks}
                notes={docMeta.notes}
                theme={theme}
                onJumpToPage={(p) => {
                  jumpToPage(p);
                  if (window.innerWidth < 768) {
                    onUpdatePreferences({ sidebarOpen: false });
                  }
                }}
                onToggleBookmark={toggleBookmark}
                onAddNote={handleAddNote}
                onDeleteNote={handleDeleteNote}
              />
            </div>
          </>
        )}

        {/* Scrollable Document Viewport */}
        <main
          ref={viewportRef}
          className={`reader-scroll relative flex-1 overflow-auto ${canvasBgClass}`}
        >
          {isLoadingDoc && !passwordPromptOpen && (
            <div className="flex h-full min-h-[420px] flex-col items-center justify-center gap-3 p-8 text-center">
              <BookOpen className="h-8 w-8 animate-pulse text-blue-600 dark:text-blue-400" />
              <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                Belge hazırlanıyor...
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">{docMeta.name}</p>
            </div>
          )}

          {loadError && (
            <div className="flex h-full min-h-[420px] flex-col items-center justify-center p-8 text-center">
              <div className="max-w-md rounded-xl border border-rose-200 bg-white p-6 dark:border-rose-900/60 dark:bg-slate-900">
                <p className="text-sm font-semibold text-rose-700 dark:text-rose-400">
                  Belge Açılamadı
                </p>
                <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  {loadError}
                </p>
                <button
                  type="button"
                  onClick={onClose}
                  className="mt-4 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900"
                >
                  Kütüphaneye Dön
                </button>
              </div>
            </div>
          )}

          {!isLoadingDoc && !loadError && pdfDoc && (
            <div
              className={`mx-auto flex min-h-full px-6 py-7 ${
                layout === 'double'
                  ? 'flex-row flex-wrap items-start justify-center gap-5'
                  : 'flex-col items-center gap-6'
              }`}
            >
              {visiblePages.map((pageNum) => (
                <PdfPageCanvas
                  key={`${docMeta.id}-${pageNum}`}
                  pdfDoc={pdfDoc}
                  pageNumber={pageNum}
                  scale={effectiveScale}
                  rotation={rotation}
                  theme={theme}
                  searchQuery={searchQuery}
                  activeMatchIndexInPage={
                    activeMatch && activeMatch.pageNumber === pageNum
                      ? activeMatch.matchIndexInPage
                      : null
                  }
                  isBookmarked={bookmarkedPages.has(pageNum)}
                  estimatedWidth={estimatedPageDimensions.width}
                  estimatedHeight={estimatedPageDimensions.height}
                  lazy={layout === 'continuous'}
                  onPageVisible={layout === 'continuous' ? handlePageVisible : undefined}
                />
              ))}
            </div>
          )}
        </main>
      </div>

      {/* Compact Mobile Bottom Toolbar (Zoom, Rotate & Paper Theme) */}
      {!focusMode && (
        <footer
          aria-label="Mobil okuma kontrolleri"
          className={`z-30 flex shrink-0 items-center justify-between gap-2 border-t px-3 py-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] sm:hidden ${toolbarBgClass}`}
        >
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              aria-label="Uzaklaştır"
              onClick={zoomOut}
              className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-600 active:bg-slate-100 dark:text-slate-300 dark:active:bg-slate-800"
            >
              <ZoomOut className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => onUpdatePreferences({ zoomMode: 'fit-width' })}
              className="flex h-10 min-w-[52px] items-center justify-center rounded-lg px-1.5 font-mono text-xs font-medium tabular-nums active:bg-slate-100 dark:active:bg-slate-800"
            >
              %{Math.round(effectiveScale * 100)}
            </button>
            <button
              type="button"
              aria-label="Yakınlaştır"
              onClick={zoomIn}
              className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-600 active:bg-slate-100 dark:text-slate-300 dark:active:bg-slate-800"
            >
              <ZoomIn className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label="Döndür"
              onClick={() => setRotation((prev) => (prev + 90) % 360)}
              className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-600 active:bg-slate-100 dark:text-slate-300 dark:active:bg-slate-800"
            >
              <RotateCw className="h-4 w-4" />
            </button>
          </div>

          <div
            role="group"
            aria-label="Okuma teması"
            className="flex items-center rounded-lg bg-slate-100/90 p-0.5 dark:bg-slate-800"
          >
            {(
              [
                { id: 'light' as ReadingTheme, title: 'Aydınlık Mod', icon: Sun },
                { id: 'sepia' as ReadingTheme, title: 'Sepya Modu', icon: SunMedium },
                { id: 'night' as ReadingTheme, title: 'Gece Modu', icon: Moon },
              ] as const
            ).map(({ id, title, icon: Icon }) => (
              <button
                key={id}
                type="button"
                aria-label={title}
                onClick={() => onUpdatePreferences({ theme: id })}
                className={`flex h-9 w-9 items-center justify-center rounded-md transition-colors ${
                  theme === id
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Icon className="h-4 w-4" />
              </button>
            ))}
          </div>
        </footer>
      )}

      {/* Password Modal for Encrypted PDFs */}
      {passwordPromptOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-700 dark:bg-slate-900">
            <div className="flex items-center gap-2.5 text-slate-900 dark:text-white">
              <Lock className="h-5 w-5 text-blue-600 dark:text-blue-400" />
              <h2 className="text-base font-semibold">Şifre Korumalı PDF</h2>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              <span className="font-medium text-slate-800 dark:text-slate-200">{docMeta.name}</span>{' '}
              dosyasını görüntülemek için belge şifresini girin.
            </p>
            <form onSubmit={handlePasswordSubmit} className="mt-4 space-y-3">
              <input
                type="password"
                autoFocus
                value={passwordValue}
                onChange={(e) => setPasswordValue(e.target.value)}
                placeholder="Belge şifresi"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              {passwordError && (
                <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
                  Şifre hatalı. Lütfen tekrar deneyin.
                </p>
              )}
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  İptal
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700"
                >
                  Kilidi Aç
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Keyboard Shortcuts Modal */}
      {shortcutsOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4 backdrop-blur-xs"
          onClick={() => setShortcutsOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-700 dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Klavye Kısayolları
              </h2>
              <button
                type="button"
                aria-label="Kapat"
                onClick={() => setShortcutsOpen(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <dl className="mt-4 divide-y divide-slate-100 text-xs dark:divide-slate-800">
              {[
                ['Önceki / Sonraki sayfa', '←  /  →'],
                ['Yakınlaştır / Uzaklaştır', '+  /  -'],
                ['Genişliğe sığdır', '0'],
                ['Belge içinde ara', 'Ctrl + F'],
                ['Sayfaya yer imi ekle', 'B'],
                ['Sayfayı 90° döndür', 'R'],
                ['Odak modu', 'F'],
                ['Açık paneli kapat', 'Esc'],
              ].map(([action, keyLabel]) => (
                <div key={action} className="flex items-center justify-between py-2.5">
                  <dt className="text-slate-600 dark:text-slate-300">{action}</dt>
                  <dd className="font-mono font-medium text-slate-900 dark:text-slate-100">
                    {keyLabel}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      )}
    </div>
  );
}
