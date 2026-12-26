// Ensures Promise.withResolvers and other polyfills are installed in the Web Worker
// before pdfjs-dist's worker module executes.
import './polyfills';
import 'pdfjs-dist/legacy/build/pdf.worker.min.mjs';
