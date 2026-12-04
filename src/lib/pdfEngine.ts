import JSZip from 'jszip';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

export type SplitMode = 'pages-per-file' | 'equal-parts';

export interface PdfDocumentInfo {
  id: string;
  name: string;
  stem: string;
  size: number;
  pageCount: number;
  dimensionsLabel: string;
  bytes: Uint8Array;
}

export interface SplitRange {
  partNumber: number;
  startPage: number; // 1-indexed inclusive
  endPage: number; // 1-indexed inclusive
  pageCount: number;
  outputName: string;
}

export interface SplitOutputFile {
  name: string;
  startPage: number;
  endPage: number;
  pageCount: number;
  size: number;
  bytes: Uint8Array;
}

export interface MergedOutputFile {
  name: string;
  pageCount: number;
  size: number;
  bytes: Uint8Array;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB'];
  let value = bytes / 1024;
  let unitIdx = 0;
  while (value >= 1024 && unitIdx < units.length - 1) {
    value /= 1024;
    unitIdx += 1;
  }
  return `${value.toFixed(1)} ${units[unitIdx]}`;
}

function getStem(filename: string): string {
  return filename.toLowerCase().endsWith('.pdf')
    ? filename.slice(0, -4)
    : filename;
}

export async function inspectPdf(file: File): Promise<PdfDocumentInfo> {
  if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
    throw new Error(`"${file.name}" is not a PDF file.`);
  }

  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);

  let doc: PDFDocument;
  try {
    doc = await PDFDocument.load(bytes, { ignoreEncryption: false });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (message.toLowerCase().includes('encrypted')) {
      throw new Error(`"${file.name}" is password-protected. Please unlock it first.`);
    }
    throw new Error(`Could not parse "${file.name}". Ensure it is a valid PDF document.`);
  }

  const pageCount = doc.getPageCount();
  if (pageCount === 0) {
    throw new Error(`"${file.name}" contains 0 pages.`);
  }

  const firstPage = doc.getPage(0);
  const { width, height } = firstPage.getSize();
  const widthIn = (width / 72).toFixed(1);
  const heightIn = (height / 72).toFixed(1);

  return {
    id: `${file.name}-${file.size}-${crypto.randomUUID()}`,
    name: file.name,
    stem: getStem(file.name),
    size: file.size,
    pageCount,
    dimensionsLabel: `${widthIn} × ${heightIn} in`,
    bytes,
  };
}

export function computeSplitRanges(
  totalPages: number,
  splitNumber: number,
  mode: SplitMode,
  stem: string,
): SplitRange[] {
  if (totalPages <= 0 || !Number.isInteger(splitNumber) || splitNumber <= 0) {
    return [];
  }

  const ranges: SplitRange[] = [];

  if (mode === 'pages-per-file') {
    let part = 1;
    for (let start = 1; start <= totalPages; start += splitNumber) {
      const end = Math.min(start + splitNumber - 1, totalPages);
      ranges.push({
        partNumber: part,
        startPage: start,
        endPage: end,
        pageCount: end - start + 1,
        outputName: `${stem}_part_${part}.pdf`,
      });
      part += 1;
    }
  } else {
    const parts = Math.min(splitNumber, totalPages);
    const baseSize = Math.floor(totalPages / parts);
    const remainder = totalPages % parts;
    let cursor = 1;

    for (let i = 0; i < parts; i += 1) {
      const size = baseSize + (i < remainder ? 1 : 0);
      const start = cursor;
      const end = cursor + size - 1;
      ranges.push({
        partNumber: i + 1,
        startPage: start,
        endPage: end,
        pageCount: size,
        outputName: `${stem}_part_${i + 1}.pdf`,
      });
      cursor += size;
    }
  }

  return ranges;
}

export async function splitPdf(
  docInfo: PdfDocumentInfo,
  ranges: SplitRange[],
  onProgress?: (ratio: number) => void,
): Promise<SplitOutputFile[]> {
  const srcDoc = await PDFDocument.load(docInfo.bytes);
  const outputs: SplitOutputFile[] = [];

  for (let i = 0; i < ranges.length; i += 1) {
    const range = ranges[i];
    const partDoc = await PDFDocument.create();
    const indices: number[] = [];
    for (let p = range.startPage - 1; p <= range.endPage - 1; p += 1) {
      indices.push(p);
    }

    const copiedPages = await partDoc.copyPages(srcDoc, indices);
    for (const page of copiedPages) {
      partDoc.addPage(page);
    }

    const bytes = await partDoc.save({ useObjectStreams: false });
    outputs.push({
      name: range.outputName,
      startPage: range.startPage,
      endPage: range.endPage,
      pageCount: range.pageCount,
      size: bytes.byteLength,
      bytes,
    });

    onProgress?.((i + 1) / ranges.length);
  }

  return outputs;
}

export async function mergePdfs(
  docs: PdfDocumentInfo[],
  outputName: string,
  onProgress?: (ratio: number) => void,
): Promise<MergedOutputFile> {
  if (docs.length < 2) {
    throw new Error('Select at least two PDF files to merge.');
  }

  const mergedDoc = await PDFDocument.create();
  let totalPages = 0;

  for (let i = 0; i < docs.length; i += 1) {
    const srcDoc = await PDFDocument.load(docs[i].bytes);
    const copiedPages = await mergedDoc.copyPages(srcDoc, srcDoc.getPageIndices());
    for (const page of copiedPages) {
      mergedDoc.addPage(page);
      totalPages += 1;
    }
    onProgress?.((i + 1) / docs.length);
  }

  const cleanName = outputName.trim() || 'merged_document.pdf';
  const finalName = cleanName.toLowerCase().endsWith('.pdf')
    ? cleanName
    : `${cleanName}.pdf`;

  const bytes = await mergedDoc.save({ useObjectStreams: false });

  return {
    name: finalName,
    pageCount: totalPages,
    size: bytes.byteLength,
    bytes,
  };
}

export async function createZipArchive(
  files: { name: string; bytes: Uint8Array | string }[],
): Promise<Blob> {
  const zip = new JSZip();
  for (const item of files) {
    zip.file(item.name, item.bytes);
  }
  return zip.generateAsync({ type: 'blob' });
}

export function createPdfObjectUrl(bytes: Uint8Array): string {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], { type: 'application/pdf' });
  return URL.createObjectURL(blob);
}

export function triggerDownload(bytes: Uint8Array | Blob, filename: string, mime = 'application/pdf'): void {
  const blob =
    bytes instanceof Blob
      ? bytes
      : new Blob([bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer], {
          type: mime,
        });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export async function generateSamplePdf(
  filename: string,
  title: string,
  pageCount: number,
  accent: [number, number, number] = [0.145, 0.388, 0.922],
): Promise<File> {
  const doc = await PDFDocument.create();
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await doc.embedFont(StandardFonts.Helvetica);

  for (let i = 1; i <= pageCount; i += 1) {
    const page = doc.addPage([595.28, 841.89]); // A4
    const { width, height } = page.getSize();

    page.drawRectangle({
      x: 48,
      y: height - 96,
      width: width - 96,
      height: 4,
      color: rgb(accent[0], accent[1], accent[2]),
    });

    page.drawText(title, {
      x: 48,
      y: height - 74,
      size: 20,
      font: fontBold,
      color: rgb(0.06, 0.09, 0.16),
    });

    page.drawText(`Page ${i} of ${pageCount}`, {
      x: 48,
      y: height - 134,
      size: 13,
      font: fontBold,
      color: rgb(accent[0], accent[1], accent[2]),
    });

    page.drawText(
      `Sample document page generated for testing PDF split and merge workflows.`,
      {
        x: 48,
        y: height - 166,
        size: 11,
        font: fontRegular,
        color: rgb(0.28, 0.33, 0.41),
      },
    );

    // Subtle geometric placeholder lines representing document body blocks
    for (let row = 0; row < 6; row += 1) {
      const yPos = height - 220 - row * 56;
      page.drawRectangle({
        x: 48,
        y: yPos,
        width: width - 96,
        height: 32,
        color: rgb(0.95, 0.96, 0.98),
        borderColor: rgb(0.88, 0.91, 0.94),
        borderWidth: 1,
      });
    }

    page.drawText(`${filename} — Page ${i}`, {
      x: 48,
      y: 42,
      size: 10,
      font: fontRegular,
      color: rgb(0.45, 0.5, 0.58),
    });
  }

  const bytes = await doc.save();
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new File([copy.buffer], filename, { type: 'application/pdf' });
}
