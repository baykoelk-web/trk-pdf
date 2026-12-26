import './polyfills';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import pdfWorkerUrl from './pdfWorkerBootstrap?worker&url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export { pdfjsLib };
export {
  TextLayer,
  setLayerDimensions,
  type PDFDocumentProxy,
  type PDFPageProxy,
  type RenderTask,
} from 'pdfjs-dist/legacy/build/pdf.mjs';

/**
 * Generates a crisp thumbnail data URL from the first page of a PDF buffer.
 */
export async function generatePdfThumbnailAndInfo(
  data: Uint8Array
): Promise<{ pageCount: number; thumbnailDataUrl?: string }> {
  // Pass a copy so pdf.js worker transfer does not detach the caller's buffer
  const copy = new Uint8Array(data.byteLength);
  copy.set(data);

  const loadingTask = pdfjsLib.getDocument({ data: copy });
  const pdfDoc = await loadingTask.promise;

  try {
    const pageCount = pdfDoc.numPages;
    const page = await pdfDoc.getPage(1);
    const baseViewport = page.getViewport({ scale: 1 });
    const targetWidth = 320;
    const scale = targetWidth / baseViewport.width;
    const viewport = page.getViewport({ scale });

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.floor(viewport.width));
    canvas.height = Math.max(1, Math.floor(viewport.height));

    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }

    await page.render({
      canvas,
      viewport,
    }).promise;

    const thumbnailDataUrl = canvas.toDataURL('image/jpeg', 0.82);
    page.cleanup();
    return { pageCount, thumbnailDataUrl };
  } finally {
    await loadingTask.destroy();
  }
}
