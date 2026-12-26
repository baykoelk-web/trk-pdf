import { useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy, RenderTask } from '../lib/pdfWorker';
import {
  Bookmark,
  ChevronDown,
  ChevronRight,
  FileText,
  ListTree,
  Plus,
  StickyNote,
  Trash2,
} from 'lucide-react';
import type { OutlineNode, PdfBookmark, PdfNote, ReadingTheme } from '../types/pdf';

type SidebarTab = 'thumbnails' | 'outline' | 'notes';

interface ReaderSidebarProps {
  pdfDoc: PDFDocumentProxy;
  pageCount: number;
  currentPage: number;
  outline: OutlineNode[];
  bookmarks: PdfBookmark[];
  notes: PdfNote[];
  theme: ReadingTheme;
  onJumpToPage: (page: number) => void;
  onToggleBookmark: (page: number) => void;
  onAddNote: (page: number, content: string) => void;
  onDeleteNote: (noteId: string) => void;
}

function PageThumbnail({
  pdfDoc,
  pageNumber,
  isActive,
  isBookmarked,
  theme,
  onSelect,
}: {
  pdfDoc: PDFDocumentProxy;
  pageNumber: number;
  isActive: boolean;
  isBookmarked: boolean;
  theme: ReadingTheme;
  onSelect: (page: number) => void;
}) {
  const containerRef = useRef<HTMLButtonElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [visible, setVisible] = useState(pageNumber <= 6);
  const [rendered, setRendered] = useState(false);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || visible) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: '250px 0px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [visible]);

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    let renderTask: RenderTask | null = null;

    const renderThumb = async () => {
      try {
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled) return;
        const baseViewport = page.getViewport({ scale: 1 });
        const targetWidth = 148;
        const scale = targetWidth / baseViewport.width;
        const viewport = page.getViewport({ scale });

        const canvas = canvasRef.current;
        if (!canvas || cancelled) return;

        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.max(1, Math.floor(viewport.width * dpr));
        canvas.height = Math.max(1, Math.floor(viewport.height * dpr));
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;

        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
        }

        renderTask = page.render({
          canvas,
          viewport,
          transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined,
        });
        await renderTask.promise;
        if (!cancelled) setRendered(true);
      } catch {
        // Ignore cancellation
      }
    };

    renderThumb();

    return () => {
      cancelled = true;
      try {
        renderTask?.cancel();
      } catch {
        // Ignore
      }
    };
  }, [pdfDoc, pageNumber, visible]);

  return (
    <button
      ref={containerRef}
      type="button"
      onClick={() => onSelect(pageNumber)}
      className={`group flex w-full flex-col items-center gap-2 rounded-lg p-2.5 transition-colors focus-visible:outline-2 focus-visible:outline-blue-600 ${
        isActive
          ? 'bg-blue-50/90 dark:bg-blue-950/50'
          : 'hover:bg-slate-100/80 dark:hover:bg-slate-800/60'
      }`}
    >
      <div
        className={`relative overflow-hidden rounded-[2px] border transition-colors ${
          isActive
            ? 'border-blue-600 ring-2 ring-blue-600/20'
            : 'border-slate-200 group-hover:border-slate-300 dark:border-slate-700 dark:group-hover:border-slate-600'
        } ${theme === 'night' ? 'bg-slate-900' : 'bg-white'}`}
        style={{ minWidth: 148, minHeight: 196 }}
      >
        <canvas
          ref={canvasRef}
          className={`block ${theme === 'night' ? 'pdf-canvas-night' : theme === 'sepia' ? 'pdf-canvas-sepia' : ''}`}
        />
        {!rendered && (
          <div className="absolute inset-0 flex items-center justify-center bg-slate-50 dark:bg-slate-900">
            <span className="font-mono text-[11px] tabular-nums text-slate-400">
              {pageNumber}
            </span>
          </div>
        )}
        {isBookmarked && (
          <div
            className="absolute top-0 right-2 h-4 w-2.5 bg-blue-600"
            style={{ clipPath: 'polygon(0 0, 100% 0, 100% 100%, 50% 72%, 0 100%)' }}
          />
        )}
      </div>
      <span
        className={`font-mono text-xs tabular-nums ${
          isActive
            ? 'font-semibold text-blue-700 dark:text-blue-400'
            : 'text-slate-500 dark:text-slate-400'
        }`}
      >
        {pageNumber}
      </span>
    </button>
  );
}

function OutlineBranch({
  nodes,
  depth = 0,
  currentPage,
  onJumpToPage,
}: {
  nodes: OutlineNode[];
  depth?: number;
  currentPage: number;
  onJumpToPage: (page: number) => void;
}) {
  const [collapsed, setCollapsed] = useState<Record<number, boolean>>({});

  return (
    <ul className="space-y-0.5">
      {nodes.map((node, index) => {
        const hasChildren = node.items.length > 0;
        const isCollapsed = !!collapsed[index];
        const isActive = node.pageNumber === currentPage;

        return (
          <li key={`${depth}-${index}-${node.title}`}>
            <div
              className={`flex items-center gap-1 rounded-md pr-2 transition-colors ${
                isActive
                  ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                  : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800/70'
              }`}
              style={{ paddingLeft: `${8 + depth * 14}px` }}
            >
              {hasChildren ? (
                <button
                  type="button"
                  aria-label={isCollapsed ? 'Alt başlıkları aç' : 'Alt başlıkları kapat'}
                  onClick={() =>
                    setCollapsed((prev) => ({ ...prev, [index]: !prev[index] }))
                  }
                  className="flex h-7 w-6 shrink-0 items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  {isCollapsed ? (
                    <ChevronRight className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" />
                  )}
                </button>
              ) : (
                <span className="w-2 shrink-0" />
              )}

              <button
                type="button"
                disabled={node.pageNumber === null}
                onClick={() => {
                  if (node.pageNumber !== null) onJumpToPage(node.pageNumber);
                }}
                className="flex min-w-0 flex-1 items-center justify-between gap-2 py-2 text-left text-[13px] leading-snug disabled:cursor-default disabled:opacity-60"
              >
                <span className="truncate font-medium">{node.title}</span>
                {node.pageNumber !== null && (
                  <span className="shrink-0 font-mono text-[11px] tabular-nums text-slate-400 dark:text-slate-500">
                    {node.pageNumber}
                  </span>
                )}
              </button>
            </div>

            {hasChildren && !isCollapsed && (
              <OutlineBranch
                nodes={node.items}
                depth={depth + 1}
                currentPage={currentPage}
                onJumpToPage={onJumpToPage}
              />
            )}
          </li>
        );
      })}
    </ul>
  );
}

export function ReaderSidebar({
  pdfDoc,
  pageCount,
  currentPage,
  outline,
  bookmarks,
  notes,
  theme,
  onJumpToPage,
  onToggleBookmark,
  onAddNote,
  onDeleteNote,
}: ReaderSidebarProps) {
  const [activeTab, setActiveTab] = useState<SidebarTab>('thumbnails');
  const [noteDraft, setNoteDraft] = useState('');

  const bookmarkedPages = new Set(bookmarks.map((b) => b.page));
  const isCurrentBookmarked = bookmarkedPages.has(currentPage);

  const handleNoteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = noteDraft.trim();
    if (!cleaned) return;
    onAddNote(currentPage, cleaned);
    setNoteDraft('');
  };

  return (
    <aside
      aria-label="Belge kenar çubuğu"
      className={`flex h-full w-[268px] shrink-0 flex-col border-r transition-colors ${
        theme === 'sepia'
          ? 'border-[#E2D9C9] bg-[#F7F2E9] text-stone-800'
          : 'border-slate-200 bg-white text-slate-800 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100'
      }`}
    >
      {/* Segmented tab bar */}
      <div
        className={`flex items-center gap-1 border-b p-2 ${
          theme === 'sepia'
            ? 'border-[#E2D9C9]'
            : 'border-slate-200 dark:border-slate-800'
        }`}
      >
        <button
          type="button"
          onClick={() => setActiveTab('thumbnails')}
          className={`flex flex-1 items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
            activeTab === 'thumbnails'
              ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100'
          }`}
        >
          <FileText className="h-3.5 w-3.5 shrink-0" />
          <span>Sayfalar</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('outline')}
          className={`flex flex-1 items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
            activeTab === 'outline'
              ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100'
          }`}
        >
          <ListTree className="h-3.5 w-3.5 shrink-0" />
          <span>İçerik</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('notes')}
          className={`flex flex-1 items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
            activeTab === 'notes'
              ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100'
          }`}
        >
          <Bookmark className="h-3.5 w-3.5 shrink-0" />
          <span>Notlar</span>
        </button>
      </div>

      {/* Tab Body */}
      <div className="reader-scroll flex-1 overflow-y-auto p-3">
        {activeTab === 'thumbnails' && (
          <div className="space-y-2">
            {Array.from({ length: pageCount }, (_, i) => i + 1).map((pageNum) => (
              <PageThumbnail
                key={pageNum}
                pdfDoc={pdfDoc}
                pageNumber={pageNum}
                isActive={pageNum === currentPage}
                isBookmarked={bookmarkedPages.has(pageNum)}
                theme={theme}
                onSelect={onJumpToPage}
              />
            ))}
          </div>
        )}

        {activeTab === 'outline' && (
          <div>
            {outline.length > 0 ? (
              <OutlineBranch
                nodes={outline}
                currentPage={currentPage}
                onJumpToPage={onJumpToPage}
              />
            ) : (
              <div className="px-3 py-10 text-center">
                <ListTree className="mx-auto mb-3 h-7 w-7 text-slate-300 dark:text-slate-600" />
                <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  İçindekiler tablosu yok
                </p>
                <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  Bu PDF dosyasında gömülü bölüm başlıkları bulunmuyor. Sayfalar sekmesinden hızlıca gezinebilirsiniz.
                </p>
              </div>
            )}
          </div>
        )}

        {activeTab === 'notes' && (
          <div className="space-y-5">
            {/* Quick bookmark button */}
            <div>
              <button
                type="button"
                onClick={() => onToggleBookmark(currentPage)}
                className={`flex w-full items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium whitespace-nowrap transition-colors ${
                  isCurrentBookmarked
                    ? 'border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100 dark:border-blue-900 dark:bg-blue-950/60 dark:text-blue-300'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                <Bookmark
                  className={`h-3.5 w-3.5 ${isCurrentBookmarked ? 'fill-current' : ''}`}
                />
                <span>
                  {isCurrentBookmarked
                    ? `Sayfa ${currentPage} yer imini kaldır`
                    : `Sayfa ${currentPage} için yer imi ekle`}
                </span>
              </button>
            </div>

            {/* Bookmarks list */}
            <div>
              <div className="mb-2 flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
                <span>Yer İmleri</span>
                <span className="font-mono tabular-nums">{bookmarks.length}</span>
              </div>

              {bookmarks.length === 0 ? (
                <p className="text-xs text-slate-400 dark:text-slate-500">
                  Henüz yer imi eklenmedi. Kısayol olarak B tuşunu kullanabilirsiniz.
                </p>
              ) : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                  {bookmarks
                    .slice()
                    .sort((a, b) => a.page - b.page)
                    .map((bm) => (
                      <li key={bm.id} className="flex items-center justify-between py-1.5">
                        <button
                          type="button"
                          onClick={() => onJumpToPage(bm.page)}
                          className={`flex min-w-0 flex-1 items-center gap-2 text-left text-xs transition-colors ${
                            bm.page === currentPage
                              ? 'font-semibold text-blue-600 dark:text-blue-400'
                              : 'text-slate-700 hover:text-blue-600 dark:text-slate-300 dark:hover:text-blue-400'
                          }`}
                        >
                          <Bookmark className="h-3.5 w-3.5 shrink-0 fill-current text-blue-600 dark:text-blue-400" />
                          <span className="truncate">{bm.label}</span>
                        </button>
                        <button
                          type="button"
                          aria-label={`Sayfa ${bm.page} yer imini sil`}
                          onClick={() => onToggleBookmark(bm.page)}
                          className="ml-2 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-rose-600 dark:hover:bg-slate-800"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </li>
                    ))}
                </ul>
              )}
            </div>

            {/* Add note form */}
            <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
              <div className="mb-2 flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
                <span>Sayfa {currentPage} Notu</span>
              </div>
              <form onSubmit={handleNoteSubmit} className="space-y-2">
                <textarea
                  value={noteDraft}
                  onChange={(e) => setNoteDraft(e.target.value)}
                  rows={3}
                  placeholder="Bu sayfayla ilgili notunuzu yazın..."
                  className="w-full resize-none rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-blue-400 dark:focus:bg-slate-900"
                />
                <button
                  type="submit"
                  disabled={!noteDraft.trim()}
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Notu Kaydet</span>
                </button>
              </form>
            </div>

            {/* Saved notes list */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
                <span>Kayıtlı Notlar</span>
                <span className="font-mono tabular-nums">{notes.length}</span>
              </div>

              {notes.length === 0 ? (
                <div className="py-4 text-center">
                  <StickyNote className="mx-auto mb-2 h-6 w-6 text-slate-300 dark:text-slate-600" />
                  <p className="text-xs text-slate-400 dark:text-slate-500">
                    Okurken aldığınız notlar burada saklanır.
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {notes
                    .slice()
                    .sort((a, b) => a.page - b.page || b.createdAt - a.createdAt)
                    .map((note) => (
                      <div
                        key={note.id}
                        className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 dark:border-slate-800 dark:bg-slate-800/50"
                      >
                        <div className="mb-1 flex items-center justify-between">
                          <button
                            type="button"
                            onClick={() => onJumpToPage(note.page)}
                            className="font-mono text-[11px] font-medium tabular-nums text-blue-600 hover:underline dark:text-blue-400"
                          >
                            Sayfa {note.page}
                          </button>
                          <button
                            type="button"
                            aria-label="Notu sil"
                            onClick={() => onDeleteNote(note.id)}
                            className="rounded p-0.5 text-slate-400 hover:text-rose-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <p className="whitespace-pre-wrap text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                          {note.content}
                        </p>
                      </div>
                    ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
