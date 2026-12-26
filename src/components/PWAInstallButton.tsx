import { useState } from 'react';
import { Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  // Hide when already installed as standalone app or running inside Electron desktop
  if (isInstalled) {
    return null;
  }

  // Native Chromium / Android Chrome one-tap install
  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="inline-flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm font-medium text-blue-700 whitespace-nowrap transition-colors hover:border-blue-300 hover:bg-blue-100 dark:border-blue-900 dark:bg-blue-950/60 dark:text-blue-300 dark:hover:bg-blue-950"
      >
        <Smartphone className="h-4 w-4 shrink-0" />
        <span>Telefona Kur</span>
      </button>
    );
  }

  // Guided installation fallback on mobile browsers when beforeinstallprompt hasn't fired yet
  if (isAndroid || isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowGuide(true)}
          className="inline-flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm font-medium text-blue-700 whitespace-nowrap transition-colors hover:border-blue-300 hover:bg-blue-100 dark:border-blue-900 dark:bg-blue-950/60 dark:text-blue-300 dark:hover:bg-blue-950"
        >
          <Smartphone className="h-4 w-4 shrink-0" />
          <span>Telefona Kur</span>
        </button>

        {showGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
            onClick={() => setShowGuide(false)}
          >
            <div
              className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-700 dark:bg-slate-900"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                  {isIOS ? "iPhone / iPad'e Kur" : "Android'e Uygulama Olarak Kur"}
                </h3>
                <button
                  type="button"
                  aria-label="Kapat"
                  onClick={() => setShowGuide(false)}
                  className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {isIOS ? (
                <ol className="mt-3 space-y-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  <li>1. Safari alt çubuğundaki <strong>Paylaş</strong> simgesine dokunun.</li>
                  <li>2. Aşağı kaydırıp <strong>Ana Ekrana Ekle</strong> seçeneğine basın.</li>
                  <li>3. Sağ üstten <strong>Ekle</strong> diyerek Sayfa&apos;yı uygulama olarak açın.</li>
                </ol>
              ) : (
                <ol className="mt-3 space-y-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  <li>1. Chrome sağ üst köşedeki <strong>üç nokta (⋮)</strong> menüsüne dokunun.</li>
                  <li>2. <strong>Uygulamayı yükle</strong> veya <strong>Ana ekrana ekle</strong> seçeneğine basın.</li>
                  <li>3. Onayladığınızda Sayfa telefonunuza tam ekran ve çevrimdışı çalışan bir uygulama olarak eklenir.</li>
                </ol>
              )}

              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="mt-5 w-full rounded-lg bg-slate-900 py-2.5 text-sm font-medium text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900"
              >
                Anladım
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
