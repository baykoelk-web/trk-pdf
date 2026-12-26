/**
 * Builds a clean, valid, multi-page PDF document in memory with selectable text
 * and an embedded Table of Contents (/Outlines) so users can test every reader
 * capability immediately without uploading a file first.
 */

interface PageSpec {
  kicker: string;
  title: string;
  subtitle: string;
  sections: Array<{
    heading: string;
    paragraphs: string[];
  }>;
  footerNote: string;
}

const SAMPLE_PAGES: PageSpec[] = [
  {
    kicker: 'DIGITAL READING HANDBOOK  -  CHAPTER 01',
    title: 'The Architecture of Comfortable Reading',
    subtitle: 'How typography, margins, and rhythm transform long-form PDF documents into calm reading experiences.',
    sections: [
      {
        heading: '1. Why Paper Geometry Still Matters on Screen',
        paragraphs: [
          'For more than five centuries, book designers have refined page proportions to match human eye movement. When reading dense technical reports, academic papers, or essays on a display, generous whitespace around text columns reduces visual fatigue and keeps attention anchored on ideas rather than interface chrome.',
          'A well-balanced PDF reader treats the document as the quiet focal point. Navigation controls should remain immediately reachable yet visually recessive, allowing the reader to move fluidly between continuous scrolling, single-page focus, and two-page spreads.'
        ],
      },
      {
        heading: '2. Lighting, Contrast, and Eye Comfort',
        paragraphs: [
          'Pure white pages work best in bright daylight environments, while extended evening study benefits from softer luminance. Switching to a warm sepia tone lowers harsh blue glare, and night reading mode gently inverts document contrast so dark rooms never feel blinding.',
          'Try testing the theme buttons in the toolbar above to compare Light, Sepia, and Night paper modes on this very page.'
        ],
      },
    ],
    footerNote: 'Sayfa Sample Document  |  Page 1 of 4',
  },
  {
    kicker: 'DIGITAL READING HANDBOOK  -  CHAPTER 02',
    title: 'Active Reading: Search, Bookmarks & Notes',
    subtitle: 'Turning passive scrolling into structured comprehension with fast lookup and personal marginalia.',
    sections: [
      {
        heading: '1. Instant Full-Text Search',
        paragraphs: [
          'Long manuals and research papers are rarely read strictly from cover to cover. Press Ctrl+F (or Cmd+F on Mac) to search across every page simultaneously. Matches are counted and highlighted directly on the page canvas so you can jump to the exact paragraph you need.',
          'Try searching for words like "typography", "bookmarks", "keyboard", or "margins" to watch real-time highlighting in action.'
        ],
      },
      {
        heading: '2. Marginalia and Page Bookmarks',
        paragraphs: [
          'Readers retain significantly more detail when they summarize arguments in their own words. Use the Bookmarks and Notes tab in the left sidebar to mark key pages with a single click (or press the B key) and attach personal notes that remain saved in your local browser library.',
          'Every time you return to a document, Sayfa remembers the exact page where you stopped so your reading flow picks up effortlessly.'
        ],
      },
    ],
    footerNote: 'Sayfa Sample Document  |  Page 2 of 4',
  },
  {
    kicker: 'DIGITAL READING HANDBOOK  -  CHAPTER 03',
    title: 'Visual Hierarchy & Document Outlines',
    subtitle: 'Navigating complex multi-chapter publications using thumbnails and structured outlines.',
    sections: [
      {
        heading: '1. Navigating with the Outline Tree',
        paragraphs: [
          'Most published books, thesis drafts, and technical specifications embed a structured outline inside the PDF file. Open the Contents tab in the sidebar to inspect all four chapters of this handbook and jump directly to any section without scrolling manually.',
          'When a PDF does not include an embedded outline, the visual page thumbnails panel gives you an instant bird-eye overview of figures, diagrams, and section breaks.'
        ],
      },
      {
        heading: '2. Text Selection and Research Workflows',
        paragraphs: [
          'Because pages are rendered alongside a synchronized invisible text layer, you can highlight sentences directly on the page and copy quotes into your notes or writing tools with standard keyboard copy commands.',
          'Combined with page rotation for landscape tables and custom zoom levels up to 250%, even complex engineering diagrams stay razor-sharp on high-DPI displays.'
        ],
      },
    ],
    footerNote: 'Sayfa Sample Document  |  Page 3 of 4',
  },
  {
    kicker: 'DIGITAL READING HANDBOOK  -  CHAPTER 04',
    title: 'Keyboard Shortcuts & Local Privacy',
    subtitle: 'Fast hands-on-keyboard navigation paired with completely private on-device processing.',
    sections: [
      {
        heading: '1. Essential Keyboard Controls',
        paragraphs: [
          'Arrow Left / Arrow Right (or PageUp / PageDown): Move smoothly to the previous or next page. Plus (+) and Minus (-) adjust document zoom, while pressing 0 fits the page cleanly to the available width.',
          'Press B to bookmark the current page, R to rotate pages 90 degrees clockwise, Ctrl+F to search inside the PDF, and Esc to close panels or exit focus mode.'
        ],
      },
      {
        heading: '2. 100% Local On-Device Reading',
        paragraphs: [
          'Every PDF you open is decoded and rendered directly inside your browser. Your documents are stored locally on your own device using IndexedDB so your library stays available across reloads without ever uploading private files to external servers.',
          'Drop any PDF file anywhere onto this window to add it to your personal library and start reading right away.'
        ],
      },
    ],
    footerNote: 'Sayfa Sample Document  |  Page 4 of 4',
  },
];

function escapePdfString(input: string): string {
  return input
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function wrapText(text: string, maxChars: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= maxChars) {
      current += ` ${word}`;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function buildPageStream(spec: PageSpec): string {
  const cmds: string[] = [];
  const left = 64;
  const pageWidth = 595;
  const right = pageWidth - 64;
  let y = 768;

  // Subtle top rule
  cmds.push('0.86 0.88 0.91 RG 0.75 w');
  cmds.push(`${left} ${y + 18} m ${right} ${y + 18} l S`);

  // Kicker
  cmds.push('0.20 0.36 0.68 rg');
  cmds.push(`BT /F2 9 Tf ${left} ${y} Td (${escapePdfString(spec.kicker)}) Tj ET`);
  y -= 34;

  // Title
  cmds.push('0.07 0.09 0.13 rg');
  const titleLines = wrapText(spec.title, 34);
  for (const line of titleLines) {
    cmds.push(`BT /F2 22 Tf ${left} ${y} Td (${escapePdfString(line)}) Tj ET`);
    y -= 28;
  }
  y -= 4;

  // Subtitle
  cmds.push('0.35 0.39 0.46 rg');
  const subLines = wrapText(spec.subtitle, 66);
  for (const line of subLines) {
    cmds.push(`BT /F1 12 Tf ${left} ${y} Td (${escapePdfString(line)}) Tj ET`);
    y -= 18;
  }

  // Divider below header
  y -= 8;
  cmds.push('0.88 0.90 0.93 RG 0.75 w');
  cmds.push(`${left} ${y} m ${right} ${y} l S`);
  y -= 30;

  // Sections
  for (const section of spec.sections) {
    cmds.push('0.08 0.11 0.16 rg');
    cmds.push(`BT /F2 13.5 Tf ${left} ${y} Td (${escapePdfString(section.heading)}) Tj ET`);
    y -= 22;

    cmds.push('0.18 0.21 0.27 rg');
    for (const para of section.paragraphs) {
      const paraLines = wrapText(para, 76);
      for (const line of paraLines) {
        cmds.push(`BT /F1 10.8 Tf ${left} ${y} Td (${escapePdfString(line)}) Tj ET`);
        y -= 17;
      }
      y -= 12;
    }
    y -= 12;
  }

  // Footer rule & text
  cmds.push('0.88 0.90 0.93 RG 0.6 w');
  cmds.push(`${left} 68 m ${right} 68 l S`);
  cmds.push('0.45 0.49 0.56 rg');
  cmds.push(`BT /F1 9 Tf ${left} 50 Td (${escapePdfString(spec.footerNote)}) Tj ET`);

  return cmds.join('\n');
}

export function createSamplePdfBytes(): Uint8Array {
  const objects: string[] = [];

  // Object numbering plan:
  // 1: Catalog
  // 2: Pages
  // 3: Font F1 (Helvetica)
  // 4: Font F2 (Helvetica-Bold)
  // 5..(5 + 2*N - 1): Page obj & Content stream obj pairs
  // Next: Outlines root + outline items
  const pageCount = SAMPLE_PAGES.length;
  const firstPageObjId = 5;
  const pageIds: number[] = [];
  const contentIds: number[] = [];

  for (let i = 0; i < pageCount; i++) {
    pageIds.push(firstPageObjId + i * 2);
    contentIds.push(firstPageObjId + i * 2 + 1);
  }

  const outlinesRootId = firstPageObjId + pageCount * 2;
  const outlineItemIds = SAMPLE_PAGES.map((_, idx) => outlinesRootId + 1 + idx);

  // 1: Catalog
  objects.push(
    `1 0 obj\n<< /Type /Catalog /Pages 2 0 R /Outlines ${outlinesRootId} 0 R /PageMode /UseOutlines >>\nendobj\n`
  );

  // 2: Pages
  objects.push(
    `2 0 obj\n<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageCount} >>\nendobj\n`
  );

  // 3 & 4: Fonts
  objects.push(
    `3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n`
  );
  objects.push(
    `4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj\n`
  );

  // Page + Content objects
  for (let i = 0; i < pageCount; i++) {
    const pageId = pageIds[i];
    const contentId = contentIds[i];
    const stream = buildPageStream(SAMPLE_PAGES[i]);

    objects.push(
      `${pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>\nendobj\n`
    );
    objects.push(
      `${contentId} 0 obj\n<< /Length ${stream.length} >>\nstream\n${stream}\nendstream\nendobj\n`
    );
  }

  // Outlines root
  objects.push(
    `${outlinesRootId} 0 obj\n<< /Type /Outlines /First ${outlineItemIds[0]} 0 R /Last ${outlineItemIds[outlineItemIds.length - 1]} 0 R /Count ${pageCount} >>\nendobj\n`
  );

  // Outline items
  for (let i = 0; i < pageCount; i++) {
    const itemId = outlineItemIds[i];
    const prevPart = i > 0 ? `/Prev ${outlineItemIds[i - 1]} 0 R ` : '';
    const nextPart = i < pageCount - 1 ? `/Next ${outlineItemIds[i + 1]} 0 R ` : '';
    const title = escapePdfString(`${i + 1}. ${SAMPLE_PAGES[i].title}`);
    objects.push(
      `${itemId} 0 obj\n<< /Title (${title}) /Parent ${outlinesRootId} 0 R ${prevPart}${nextPart}/Dest [${pageIds[i]} 0 R /XYZ 0 842 0] >>\nendobj\n`
    );
  }

  // Assemble PDF with accurate xref byte offsets
  const encoder = new TextEncoder();
  const header = '%PDF-1.4\n';
  let pdfStr = header;
  const offsets: number[] = [0];

  for (const obj of objects) {
    offsets.push(encoder.encode(pdfStr).length);
    pdfStr += obj;
  }

  const xrefOffset = encoder.encode(pdfStr).length;
  pdfStr += `xref\n0 ${objects.length + 1}\n`;
  pdfStr += '0000000000 65535 f \n';
  for (let i = 1; i <= objects.length; i++) {
    pdfStr += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }

  pdfStr += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

  return encoder.encode(pdfStr);
}
