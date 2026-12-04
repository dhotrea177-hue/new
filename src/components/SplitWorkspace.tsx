import React, { useMemo, useRef, useState } from 'react';
import {
  Archive,
  Download,
  Eye,
  FilePlus2,
  FileText,
  Minus,
  Plus,
  RotateCcw,
  Scissors,
  Upload,
  X,
} from 'lucide-react';
import {
  PdfDocumentInfo,
  SplitMode,
  SplitOutputFile,
  computeSplitRanges,
  createPdfObjectUrl,
  createZipArchive,
  formatBytes,
  generateSamplePdf,
  inspectPdf,
  splitPdf,
  triggerDownload,
} from '../lib/pdfEngine';

export function SplitWorkspace() {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [sourceDoc, setSourceDoc] = useState<PdfDocumentInfo | null>(null);
  const [splitMode, setSplitMode] = useState<SplitMode>('pages-per-file');
  const [splitNumberInput, setSplitNumberInput] = useState<string>('3');
  const [isDragging, setIsDragging] = useState(false);
  const [isLoadingFile, setIsLoadingFile] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [outputs, setOutputs] = useState<SplitOutputFile[]>([]);
  const [previewItem, setPreviewItem] = useState<{ name: string; url: string } | null>(null);

  const openPreview = (file: SplitOutputFile) => {
    if (previewItem) URL.revokeObjectURL(previewItem.url);
    const url = createPdfObjectUrl(file.bytes);
    setPreviewItem({ name: file.name, url });
  };

  const closePreview = () => {
    if (previewItem) URL.revokeObjectURL(previewItem.url);
    setPreviewItem(null);
  };

  const parsedNumber = useMemo(() => {
    const n = Number.parseInt(splitNumberInput, 10);
    return Number.isFinite(n) && n > 0 ? n : 0;
  }, [splitNumberInput]);

  const splitRanges = useMemo(() => {
    if (!sourceDoc || parsedNumber <= 0) return [];
    return computeSplitRanges(sourceDoc.pageCount, parsedNumber, splitMode, sourceDoc.stem);
  }, [sourceDoc, parsedNumber, splitMode]);

  const handleFile = async (file: File) => {
    setErrorMsg(null);
    setOutputs([]);
    setIsLoadingFile(true);
    try {
      const info = await inspectPdf(file);
      setSourceDoc(info);
      if (parsedNumber > info.pageCount) {
        setSplitNumberInput(String(Math.max(1, Math.min(3, info.pageCount))));
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to read PDF file.');
    } finally {
      setIsLoadingFile(false);
    }
  };

  const handleLoadSample = async () => {
    setErrorMsg(null);
    setOutputs([]);
    setIsLoadingFile(true);
    try {
      const sampleFile = await generateSamplePdf(
        'quarterly_report.pdf',
        'Quarterly Financial Review',
        10,
      );
      const info = await inspectPdf(sampleFile);
      setSourceDoc(info);
      setSplitNumberInput('3');
      setSplitMode('pages-per-file');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to create sample PDF.');
    } finally {
      setIsLoadingFile(false);
    }
  };

  const handleRunSplit = async () => {
    if (!sourceDoc || splitRanges.length === 0 || isProcessing) return;
    setErrorMsg(null);
    setIsProcessing(true);
    setProgress(0);
    try {
      const files = await splitPdf(sourceDoc, splitRanges, (ratio) => {
        setProgress(Math.round(ratio * 100));
      });
      setOutputs(files);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to split PDF.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDownloadAllZip = async () => {
    if (outputs.length === 0 || !sourceDoc) return;
    const blob = await createZipArchive(
      outputs.map((item) => ({ name: item.name, bytes: item.bytes })),
    );
    triggerDownload(blob, `${sourceDoc.stem}_split_pdfs.zip`, 'application/zip');
  };

  const adjustNumber = (delta: number) => {
    const next = Math.max(1, (parsedNumber || 1) + delta);
    if (sourceDoc && splitMode === 'equal-parts') {
      setSplitNumberInput(String(Math.min(next, sourceDoc.pageCount)));
    } else {
      setSplitNumberInput(String(next));
    }
    setOutputs([]);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Split PDF by Number
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Upload a PDF and enter a number to divide it into smaller PDF files by pages per chunk or equal parts.
          </p>
        </div>
        {sourceDoc && (
          <button
            type="button"
            onClick={() => {
              setSourceDoc(null);
              setOutputs([]);
              setErrorMsg(null);
            }}
            className="inline-flex items-center gap-2 self-start rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Change PDF
          </button>
        )}
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
        >
          {errorMsg}
        </div>
      )}

      {!sourceDoc ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            const dropped = e.dataTransfer.files[0];
            if (dropped) void handleFile(dropped);
          }}
          className={`flex flex-col items-center justify-center rounded-xl border border-dashed px-6 py-16 text-center transition-colors ${
            isDragging
              ? 'border-blue-600 bg-blue-50/60 dark:border-blue-500 dark:bg-blue-950/30'
              : 'border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-900'
          }`}
        >
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
            <Upload className="h-5 w-5" />
          </div>
          <h2 className="mt-4 text-base font-semibold text-slate-900 dark:text-slate-100">
            {isLoadingFile ? 'Reading PDF structure...' : 'Select or drop a PDF file'}
          </h2>
          <p className="mt-1 max-w-md text-sm text-slate-500 dark:text-slate-400">
            Processing runs locally in your browser. Files never leave your device.
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              disabled={isLoadingFile}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-blue-600 px-4 text-sm font-medium text-white transition-colors hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <FileText className="h-4 w-4" />
              Choose PDF File
            </button>
            <button
              type="button"
              disabled={isLoadingFile}
              onClick={() => void handleLoadSample()}
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-4 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
            >
              <FilePlus2 className="h-4 w-4" />
              Load 10-Page Sample PDF
            </button>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,application/pdf"
            className="hidden"
            onChange={(e) => {
              const selected = e.target.files?.[0];
              if (selected) void handleFile(selected);
              e.target.value = '';
            }}
          />
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          {/* Source File Metadata Row */}
          <div className="flex flex-col gap-3 px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <div className="flex items-center gap-2.5">
                <FileText className="h-5 w-5 shrink-0 text-blue-600 dark:text-blue-400" />
                <span className="truncate text-base font-semibold text-slate-900 dark:text-slate-100">
                  {sourceDoc.name}
                </span>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                <span>{sourceDoc.pageCount} pages</span>
                <span aria-hidden="true">·</span>
                <span>{formatBytes(sourceDoc.size)}</span>
                <span aria-hidden="true">·</span>
                <span>{sourceDoc.dimensionsLabel}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex h-10 items-center gap-2 self-start rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
            >
              Replace File
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,application/pdf"
              className="hidden"
              onChange={(e) => {
                const selected = e.target.files?.[0];
                if (selected) void handleFile(selected);
                e.target.value = '';
              }}
            />
          </div>

          {/* Split Controls */}
          <div className="border-t border-slate-200 px-6 py-5 dark:border-slate-800">
            <div className="grid gap-6 md:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Split Method
                </label>
                <div className="mt-2 inline-flex rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
                  <button
                    type="button"
                    onClick={() => {
                      setSplitMode('pages-per-file');
                      setOutputs([]);
                    }}
                    className={`rounded-md px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      splitMode === 'pages-per-file'
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-slate-100'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                    }`}
                  >
                    Pages per file
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSplitMode('equal-parts');
                      setOutputs([]);
                    }}
                    className={`rounded-md px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      splitMode === 'equal-parts'
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-slate-100'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                    }`}
                  >
                    Equal parts
                  </button>
                </div>
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                  {splitMode === 'pages-per-file'
                    ? 'Creates smaller PDFs containing up to N pages each.'
                    : 'Divides the document evenly into N smaller PDF files.'}
                </p>
              </div>

              <div>
                <label
                  htmlFor="split-number-input"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  {splitMode === 'pages-per-file' ? 'Pages per Split PDF' : 'Number of Split PDFs'}
                </label>
                <div className="mt-2 flex items-center gap-2">
                  <button
                    type="button"
                    aria-label="Decrease split number"
                    onClick={() => adjustNumber(-1)}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <input
                    id="split-number-input"
                    type="number"
                    min={1}
                    max={splitMode === 'equal-parts' ? sourceDoc.pageCount : 9999}
                    value={splitNumberInput}
                    onChange={(e) => {
                      setSplitNumberInput(e.target.value);
                      setOutputs([]);
                    }}
                    className="h-10 w-24 rounded-lg border border-slate-200 bg-white px-3 text-center font-mono text-sm font-medium text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                  <button
                    type="button"
                    aria-label="Increase split number"
                    onClick={() => adjustNumber(1)}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {parsedNumber > 0
                    ? `Produces ${splitRanges.length} PDF file${splitRanges.length === 1 ? '' : 's'} from ${sourceDoc.pageCount} pages.`
                    : 'Enter a whole number of 1 or higher.'}
                </p>
              </div>
            </div>
          </div>

          {/* Live Split Plan Table */}
          <div className="border-t border-slate-200 px-6 py-5 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Split Output Plan
              </h2>
              <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {splitRanges.length} output {splitRanges.length === 1 ? 'file' : 'files'}
              </span>
            </div>

            {splitRanges.length === 0 ? (
              <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">
                Enter a positive integer above to preview the split pages.
              </p>
            ) : (
              <div className="mt-3 max-h-64 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-800">
                <table className="w-full text-left text-sm">
                  <thead className="sticky top-0 border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-800/80 dark:text-slate-400">
                    <tr>
                      <th className="px-4 py-2.5">Part</th>
                      <th className="px-4 py-2.5">Filename</th>
                      <th className="px-4 py-2.5 text-right">Page Range</th>
                      <th className="px-4 py-2.5 text-right">Pages</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {splitRanges.map((range) => (
                      <tr
                        key={range.partNumber}
                        className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                      >
                        <td className="px-4 py-2.5 font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          {String(range.partNumber).padStart(2, '0')}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-xs font-medium text-slate-900 dark:text-slate-100">
                          {range.outputName}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                          {range.startPage === range.endPage
                            ? `Page ${range.startPage}`
                            : `Pages ${range.startPage}–${range.endPage}`}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                          {range.pageCount}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex-1">
                {isProcessing && (
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                      <span>Splitting pages...</span>
                      <span>{progress}%</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div
                        className="h-full bg-blue-600 transition-all duration-150"
                        style={{ width: `${progress}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>

              <button
                type="button"
                disabled={splitRanges.length === 0 || isProcessing}
                onClick={() => void handleRunSplit()}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 text-sm font-medium text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Scissors className="h-4 w-4" />
                {isProcessing ? 'Splitting PDF...' : 'Split PDF'}
              </button>
            </div>
          </div>

          {/* Generated Split PDFs */}
          {outputs.length > 0 && (
            <div className="border-t border-slate-200 px-6 py-5 dark:border-slate-800">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Generated Split PDFs
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {outputs.length} files ready to download individually or as a single ZIP archive.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleDownloadAllZip()}
                  className="inline-flex h-10 items-center gap-2 self-start rounded-lg bg-slate-900 px-4 text-xs font-medium text-white transition-colors hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-slate-200 whitespace-nowrap shrink-0"
                >
                  <Archive className="h-4 w-4" />
                  Download All (.zip)
                </button>
              </div>

              <div className="mt-4 divide-y divide-slate-200 rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                {outputs.map((file) => (
                  <div
                    key={file.name}
                    className="flex items-center justify-between gap-4 px-4 py-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-mono text-xs font-medium text-slate-900 dark:text-slate-100">
                        {file.name}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        {file.startPage === file.endPage
                          ? `Page ${file.startPage}`
                          : `Pages ${file.startPage}–${file.endPage}`}{' '}
                        · {file.pageCount} {file.pageCount === 1 ? 'page' : 'pages'} ·{' '}
                        {formatBytes(file.size)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => openPreview(file)}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Preview
                      </button>
                      <button
                        type="button"
                        onClick={() => triggerDownload(file.bytes, file.name)}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Download
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {previewItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Preview of ${previewItem.name}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
        >
          <div className="flex h-[82vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3 dark:border-slate-800">
              <span className="truncate font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
                {previewItem.name}
              </span>
              <button
                type="button"
                aria-label="Close preview"
                onClick={closePreview}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <iframe
              title={previewItem.name}
              src={previewItem.url}
              className="h-full w-full flex-1 bg-slate-100 dark:bg-slate-950"
            />
          </div>
        </div>
      )}
    </div>
  );
}
