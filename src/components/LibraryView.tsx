import { useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  FileText,
  FolderOpen,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import type { StoredPdfMeta } from '../types/pdf';
import { formatFileSize, formatRelativeDate } from '../lib/pdfStorage';
import { PWAInstallButton } from './PWAInstallButton';

type LibraryFilter = 'all' | 'recent' | 'bookmarked';

interface LibraryViewProps {
  documents: StoredPdfMeta[];
  isImporting: boolean;
  onSelectFiles: (files: FileList | File[]) => void;
  onOpenDocument: (doc: StoredPdfMeta) => void;
  onDeleteDocument: (docId: string) => void;
  onOpenSample: () => void;
}

export function LibraryView({
  documents,
  isImporting,
  onSelectFiles,
  onOpenDocument,
  onDeleteDocument,
  onOpenSample,
}: LibraryViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [filter, setFilter] = useState<LibraryFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const filteredDocs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return documents.filter((doc) => {
      if (filter === 'bookmarked' && doc.bookmarks.length === 0 && doc.notes.length === 0) {
        return false;
      }
      if (q && !doc.name.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [documents, filter, searchQuery]);

  const displayedDocs =
    filter === 'recent' ? filteredDocs.slice(0, 6) : filteredDocs;

  const triggerFilePicker = () => {
    fileInputRef.current?.click();
  };

  return (
    <div className="flex min-h-full flex-col bg-[#F8F9FA] text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <input
        ref={fileInputRef}
        type="file"
        accept="application/pdf,.pdf"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onSelectFiles(e.target.files);
            e.target.value = '';
          }
        }}
      />

      {/* Strict 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur-xs dark:border-slate-800 dark:bg-slate-900/95">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-8 px-6">
          {/* Zone 1: Single text element wordmark */}
          <button
            type="button"
            onClick={() => {
              setFilter('all');
              setSearchQuery('');
            }}
            className="font-serif text-xl font-semibold tracking-tight text-slate-900 whitespace-nowrap shrink-0 dark:text-white"
          >
            Sayfa
          </button>

          {/* Zone 2: Clean single-line text navigation links */}
          <nav
            aria-label="Kütüphane görünümleri"
            className="hidden items-center gap-7 text-sm font-medium md:flex"
          >
            {(
              [
                { id: 'all', label: 'Kütüphane' },
                { id: 'recent', label: 'Son Okunanlar' },
                { id: 'bookmarked', label: 'Yer İmliler' },
              ] as const
            ).map((item) => {
              const active = filter === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setFilter(item.id)}
                  className={`relative py-1 whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'text-slate-900 dark:text-white'
                      : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  {item.label}
                  {active && (
                    <span className="absolute right-0 -bottom-[21px] left-0 h-0.5 bg-blue-600 dark:bg-blue-400" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              disabled={isImporting}
              onClick={triggerFilePicker}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white whitespace-nowrap shrink-0 transition-colors hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:opacity-60"
            >
              <FolderOpen className="h-4 w-4 shrink-0" />
              <span>{isImporting ? 'Yükleniyor...' : 'PDF Aç'}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-6 py-10">
        {/* Hero / Upload Focal Anchor */}
        <section className="grid items-stretch gap-8 border-b border-slate-200 pb-10 lg:grid-cols-12 dark:border-slate-800">
          <div className="flex flex-col justify-center lg:col-span-6">
            <h1 className="max-w-xl font-serif text-3xl font-semibold leading-tight tracking-tight text-slate-900 text-balance sm:text-4xl dark:text-white">
              PDF belgelerinizi sade, hızlı ve göz yormayan bir alanda okuyun.
            </h1>
            <p className="mt-4 max-w-lg text-[15px] leading-relaxed text-slate-600 dark:text-slate-400">
              Dosyalarınız tarayıcınızdan dışarı çıkmadan cihazınızda işlenir. Metin seçimi, belge içi arama, yer imleri, sayfa notları ve gece okuma moduyla kaldığınız yerden devam edin.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={isImporting}
                onClick={triggerFilePicker}
                className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-medium text-white whitespace-nowrap transition-colors hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200"
              >
                <Upload className="h-4 w-4" />
                <span>PDF Seç</span>
              </button>
              <button
                type="button"
                disabled={isImporting}
                onClick={onOpenSample}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-medium text-slate-700 whitespace-nowrap transition-colors hover:border-slate-400 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-slate-600 dark:hover:text-white"
              >
                <BookOpen className="h-4 w-4" />
                <span>Örnek Belgeyi Aç</span>
              </button>
              <PWAInstallButton />
            </div>
          </div>

          {/* Interactive Dropzone */}
          <div className="lg:col-span-6">
            <button
              type="button"
              onClick={triggerFilePicker}
              className="group flex h-full min-h-[210px] w-full flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-8 text-center transition-colors hover:border-blue-500 hover:bg-blue-50/30 focus-visible:outline-2 focus-visible:outline-blue-600 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-blue-400 dark:hover:bg-blue-950/20"
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600 transition-colors group-hover:border-blue-200 group-hover:bg-blue-50 group-hover:text-blue-600 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-300 dark:group-hover:border-blue-900 dark:group-hover:bg-blue-950 dark:group-hover:text-blue-400">
                <FileText className="h-5 w-5" />
              </div>
              <p className="mt-4 text-sm font-semibold text-slate-800 dark:text-slate-100">
                PDF dosyanızı buraya sürükleyip bırakın
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                veya dosya seçiciyi açmak için tıklayın · Birden fazla PDF desteklenir
              </p>
            </button>
          </div>
        </section>

        {/* Local Library Section */}
        <section className="mt-10 flex-1">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-white">
                {filter === 'recent'
                  ? 'Son Okunan Belgeler'
                  : filter === 'bookmarked'
                    ? 'Yer İmli ve Notlu Belgeler'
                    : 'Yerel Kütüphaneniz'}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                <span className="font-mono tabular-nums">{displayedDocs.length}</span> belge listeleniyor · Tarayıcınızda yerel olarak saklanır
              </p>
            </div>

            <div className="flex items-center gap-3">
              {/* Mobile view selector */}
              <div className="flex items-center gap-1 rounded-lg bg-slate-200/70 p-1 md:hidden dark:bg-slate-800">
                {(
                  [
                    { id: 'all', label: 'Tümü' },
                    { id: 'recent', label: 'Son' },
                    { id: 'bookmarked', label: 'Notlu' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilter(tab.id)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
                      filter === tab.id
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {documents.length > 0 && (
                <div className="relative w-full sm:w-64">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Kütüphanede ara..."
                    className="w-full rounded-lg border border-slate-200 bg-white py-2 pr-3 pl-9 text-sm text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500"
                  />
                </div>
              )}
            </div>
          </div>

          {displayedDocs.length === 0 ? (
            <div className="mt-8 rounded-xl border border-slate-200 bg-white px-6 py-14 text-center dark:border-slate-800 dark:bg-slate-900">
              <FileText className="mx-auto h-8 w-8 text-slate-300 dark:text-slate-600" />
              <p className="mt-3 text-sm font-semibold text-slate-800 dark:text-slate-200">
                {documents.length === 0
                  ? 'Kütüphanenizde henüz PDF yok'
                  : 'Bu filtreyle eşleşen belge bulunamadı'}
              </p>
              <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                {documents.length === 0
                  ? 'Okumaya başlamak için bilgisayarınızdan bir PDF seçin veya tüm özellikleri denemek için örnek belgeyi açın.'
                  : 'Arama terimini temizleyebilir ya da tüm belgeleri görüntüleyebilirsiniz.'}
              </p>
              {documents.length === 0 && (
                <button
                  type="button"
                  onClick={onOpenSample}
                  className="mt-5 inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:border-slate-400 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  <span>Örnek Belgeyle Dene</span>
                </button>
              )}
            </div>
          ) : (
            <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {displayedDocs.map((doc) => {
                const progressPct =
                  doc.pageCount > 0
                    ? Math.min(100, Math.round((doc.lastPage / doc.pageCount) * 100))
                    : 0;
                const isConfirmingDelete = confirmDeleteId === doc.id;

                return (
                  <article
                    key={doc.id}
                    className="group flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white transition-colors hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700"
                  >
                    {/* Preview area */}
                    <button
                      type="button"
                      onClick={() => onOpenDocument(doc)}
                      className="relative flex h-52 w-full items-center justify-center overflow-hidden border-b border-slate-100 bg-slate-100/70 p-4 text-left focus-visible:outline-2 focus-visible:outline-blue-600 dark:border-slate-800 dark:bg-slate-950/60"
                    >
                      {doc.thumbnailDataUrl ? (
                        <img
                          src={doc.thumbnailDataUrl}
                          alt={`${doc.name} ilk sayfa önizlemesi`}
                          className="h-full w-auto max-w-full rounded-[2px] border border-slate-200/80 object-contain shadow-sm transition-transform duration-200 group-hover:scale-[1.02] dark:border-slate-700"
                        />
                      ) : (
                        <div className="flex h-36 w-28 flex-col items-center justify-center rounded border border-slate-200 bg-white text-slate-400 dark:border-slate-700 dark:bg-slate-900">
                          <FileText className="h-7 w-7" />
                          <span className="mt-2 font-mono text-[10px] uppercase">PDF</span>
                        </div>
                      )}
                    </button>

                    {/* Content area */}
                    <div className="flex flex-1 flex-col p-4">
                      <button
                        type="button"
                        onClick={() => onOpenDocument(doc)}
                        className="text-left text-sm font-semibold leading-snug text-slate-900 hover:text-blue-600 line-clamp-2 dark:text-slate-100 dark:hover:text-blue-400"
                      >
                        {doc.name}
                      </button>

                      {/* Zero-pill quiet inline metadata */}
                      <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-mono tabular-nums">{doc.pageCount} sayfa</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{formatFileSize(doc.size)}</span>
                        <span aria-hidden="true">·</span>
                        <span>{formatRelativeDate(doc.lastOpenedAt)}</span>
                      </div>

                      {(doc.bookmarks.length > 0 || doc.notes.length > 0) && (
                        <div className="mt-1.5 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                          {doc.bookmarks.length > 0 && (
                            <span className="tabular-nums">{doc.bookmarks.length} yer imi</span>
                          )}
                          {doc.bookmarks.length > 0 && doc.notes.length > 0 && (
                            <span aria-hidden="true">·</span>
                          )}
                          {doc.notes.length > 0 && (
                            <span className="tabular-nums">{doc.notes.length} not</span>
                          )}
                        </div>
                      )}

                      {/* Progress bar + Actions */}
                      <div className="mt-auto pt-4">
                        <div className="mb-1.5 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                          <span className="font-mono tabular-nums">
                            Sayfa {doc.lastPage} / {doc.pageCount}
                          </span>
                          <span className="font-mono tabular-nums">%{progressPct}</span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                          <div
                            className="h-full rounded-full bg-blue-600 transition-all dark:bg-blue-500"
                            style={{ width: `${progressPct}%` }}
                          />
                        </div>

                        <div className="mt-3.5 flex items-center justify-between border-t border-slate-100 pt-3 dark:border-slate-800">
                          <button
                            type="button"
                            onClick={() => onOpenDocument(doc)}
                            className="text-xs font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
                          >
                            {doc.lastPage > 1 ? 'Okumaya Devam Et' : 'Belgeyi Aç'}
                          </button>

                          {isConfirmingDelete ? (
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteDocument(doc.id);
                                  setConfirmDeleteId(null);
                                }}
                                className="text-xs font-semibold text-rose-600 hover:text-rose-700 dark:text-rose-400"
                              >
                                Silmeyi Onayla
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="text-xs text-slate-500 hover:text-slate-700 dark:text-slate-400"
                              >
                                Vazgeç
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              aria-label={`${doc.name} belgesini kütüphaneden kaldır`}
                              onClick={() => setConfirmDeleteId(doc.id)}
                              className="rounded p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-rose-600 dark:hover:bg-slate-800 dark:hover:text-rose-400"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
