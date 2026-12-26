import { useEffect, useRef, useState } from 'react';
import {
  TextLayer,
  setLayerDimensions,
  type PDFDocumentProxy,
  type PDFPageProxy,
  type RenderTask,
} from '../lib/pdfWorker';
import type { ReadingTheme } from '../types/pdf';

interface PdfPageCanvasProps {
  pdfDoc: PDFDocumentProxy;
  pageNumber: number;
  scale: number;
  rotation: number;
  theme: ReadingTheme;
  searchQuery: string;
  activeMatchIndexInPage: number | null;
  isBookmarked: boolean;
  estimatedWidth: number;
  estimatedHeight: number;
  lazy?: boolean;
  onPageVisible?: (pageNumber: number, ratio: number) => void;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function applySearchHighlights(
  container: HTMLElement,
  query: string,
  activeMatchIndexInPage: number | null
) {
  const spans = Array.from(container.querySelectorAll('span'));
  // Restore any previous mark wrappers
  for (const span of spans) {
    if (span.dataset.originalText !== undefined) {
      span.textContent = span.dataset.originalText;
    }
  }

  const trimmed = query.trim();
  if (!trimmed) return;

  const regex = new RegExp(escapeRegExp(trimmed), 'gi');
  let runningMatchIndex = 0;

  for (const span of spans) {
    const text = span.textContent ?? '';
    if (!text) continue;
    regex.lastIndex = 0;
    if (!regex.test(text)) continue;

    if (span.dataset.originalText === undefined) {
      span.dataset.originalText = text;
    }

    regex.lastIndex = 0;
    const frag = document.createDocumentFragment();
    let lastIndex = 0;
    let match: RegExpExecArray | null;

    while ((match = regex.exec(text)) !== null) {
      if (match.index > lastIndex) {
        frag.appendChild(document.createTextNode(text.slice(lastIndex, match.index)));
      }
      const mark = document.createElement('mark');
      const isActive =
        activeMatchIndexInPage !== null && runningMatchIndex === activeMatchIndexInPage;
      mark.className = isActive ? 'pdf-search-hit-active' : 'pdf-search-hit';
      mark.textContent = match[0];
      frag.appendChild(mark);

      runningMatchIndex += 1;
      lastIndex = match.index + match[0].length;
      if (match[0].length === 0) break;
    }

    if (lastIndex < text.length) {
      frag.appendChild(document.createTextNode(text.slice(lastIndex)));
    }

    span.textContent = '';
    span.appendChild(frag);
  }
}

export function PdfPageCanvas({
  pdfDoc,
  pageNumber,
  scale,
  rotation,
  theme,
  searchQuery,
  activeMatchIndexInPage,
  isBookmarked,
  estimatedWidth,
  estimatedHeight,
  lazy = true,
  onPageVisible,
}: PdfPageCanvasProps) {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const textLayerRef = useRef<HTMLDivElement | null>(null);

  const [inRenderWindow, setInRenderWindow] = useState(!lazy);
  const [dimensions, setDimensions] = useState({
    width: Math.max(100, Math.round(estimatedWidth)),
    height: Math.max(140, Math.round(estimatedHeight)),
  });
  const [rendered, setRendered] = useState(false);

  // Sync estimated dimensions when scale/rotation changes before page renders
  useEffect(() => {
    setDimensions({
      width: Math.max(100, Math.round(estimatedWidth)),
      height: Math.max(140, Math.round(estimatedHeight)),
    });
  }, [estimatedWidth, estimatedHeight]);

  // Track visibility for lazy rendering & active page detection
  useEffect(() => {
    const el = wrapperRef.current;
    if (!el) return;

    const renderObserver = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry?.isIntersecting) {
          setInRenderWindow(true);
        }
      },
      { rootMargin: '650px 0px 650px 0px', threshold: 0 }
    );
    renderObserver.observe(el);

    let activeObserver: IntersectionObserver | null = null;
    if (onPageVisible) {
      activeObserver = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          if (entry) {
            onPageVisible(pageNumber, entry.isIntersecting ? entry.intersectionRatio : 0);
          }
        },
        { threshold: [0, 0.15, 0.35, 0.55, 0.75, 1] }
      );
      activeObserver.observe(el);
    }

    return () => {
      renderObserver.disconnect();
      activeObserver?.disconnect();
    };
  }, [pageNumber, onPageVisible]);

  // Render canvas + TextLayer when inside render window
  useEffect(() => {
    if (!inRenderWindow) return;

    let cancelled = false;
    let renderTask: RenderTask | null = null;
    let textLayerInstance: TextLayer | null = null;
    let pageProxy: PDFPageProxy | null = null;

    const renderPage = async () => {
      try {
        pageProxy = await pdfDoc.getPage(pageNumber);
        if (cancelled) return;

        const effectiveRotation = (pageProxy.rotate + rotation) % 360;
        const viewport = pageProxy.getViewport({ scale, rotation: effectiveRotation });
        const cssWidth = Math.floor(viewport.width);
        const cssHeight = Math.floor(viewport.height);

        setDimensions({ width: cssWidth, height: cssHeight });

        const canvas = canvasRef.current;
        if (!canvas || cancelled) return;

        const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
        canvas.width = Math.max(1, Math.floor(viewport.width * dpr));
        canvas.height = Math.max(1, Math.floor(viewport.height * dpr));
        canvas.style.width = `${cssWidth}px`;
        canvas.style.height = `${cssHeight}px`;

        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
        }

        renderTask = pageProxy.render({
          canvas,
          viewport,
          transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined,
        });

        await renderTask.promise;
        if (cancelled) return;
        setRendered(true);

        // Render selectable text layer
        const textContainer = textLayerRef.current;
        if (textContainer && !cancelled) {
          textContainer.innerHTML = '';
          textContainer.style.setProperty('--total-scale-factor', String(viewport.scale));
          setLayerDimensions(textContainer, viewport);

          const textContent = await pageProxy.getTextContent();
          if (cancelled) return;

          textLayerInstance = new TextLayer({
            textContentSource: textContent,
            container: textContainer,
            viewport,
          });

          await textLayerInstance.render();
          if (!cancelled) {
            applySearchHighlights(textContainer, searchQuery, activeMatchIndexInPage);
          }
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : '';
        if (!cancelled && !message.includes('Rendering cancelled')) {
          // Non-cancellation render error handled quietly
        }
      }
    };

    renderPage();

    return () => {
      cancelled = true;
      try {
        renderTask?.cancel();
      } catch {
        // Ignore cancellation cleanup
      }
      try {
        textLayerInstance?.cancel();
      } catch {
        // Ignore
      }
    };
  }, [pdfDoc, pageNumber, scale, rotation, inRenderWindow]);

  // Re-apply search highlights without re-rendering canvas when search query changes
  useEffect(() => {
    const textContainer = textLayerRef.current;
    if (!textContainer || !rendered) return;
    applySearchHighlights(textContainer, searchQuery, activeMatchIndexInPage);
  }, [searchQuery, activeMatchIndexInPage, rendered]);

  const canvasFilterClass =
    theme === 'sepia'
      ? 'pdf-canvas-sepia'
      : theme === 'night'
        ? 'pdf-canvas-night'
        : '';

  return (
    <div
      ref={wrapperRef}
      data-page-number={pageNumber}
      className="relative mx-auto shrink-0 select-none transition-shadow duration-200"
      style={{ width: dimensions.width, height: dimensions.height }}
    >
      <div
        className={`relative h-full w-full overflow-hidden rounded-[2px] border transition-colors duration-200 ${
          theme === 'night'
            ? 'border-slate-800 bg-slate-900 shadow-lg shadow-black/40'
            : theme === 'sepia'
              ? 'border-[#DCD3C4] bg-[#FBF7F0] shadow-md shadow-stone-900/8'
              : 'border-slate-200/90 bg-white shadow-sm shadow-slate-900/6'
        }`}
      >
        <canvas
          ref={canvasRef}
          className={`block h-full w-full ${canvasFilterClass}`}
        />
        <div ref={textLayerRef} className="textLayer" />

        {!rendered && (
          <div className="absolute inset-0 flex items-center justify-center bg-slate-50/70 dark:bg-slate-900/70">
            <span className="font-mono text-xs tabular-nums text-slate-400 dark:text-slate-500">
              Sayfa {pageNumber}
            </span>
          </div>
        )}

        {isBookmarked && (
          <div
            title="Yer imi ekli sayfa"
            className="pointer-events-none absolute top-0 right-5 z-10 h-6 w-3.5 bg-blue-600 shadow-xs"
            style={{ clipPath: 'polygon(0 0, 100% 0, 100% 100%, 50% 74%, 0 100%)' }}
          />
        )}
      </div>
    </div>
  );
}
