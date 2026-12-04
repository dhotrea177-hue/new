import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Download,
  FilePlus2,
  FileText,
  Layers,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  MergedOutputFile,
  PdfDocumentInfo,
  formatBytes,
  generateSamplePdf,
  inspectPdf,
  mergePdfs,
  triggerDownload,
} from '../lib/pdfEngine';

export function MergeWorkspace() {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [files, setFiles] = useState<PdfDocumentInfo[]>([]);
  const [outputName, setOutputName] = useState('merged_document.pdf');
  const [isDragging, setIsDragging] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isMerging, setIsMerging] = useState(false);
  const [progress, setProgress] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [mergedOutput, setMergedOutput] = useState<MergedOutputFile | null>(null);

  const totals = useMemo(() => {
    return files.reduce(
      (acc, doc) => ({
        pages: acc.pages + doc.pageCount,
        bytes: acc.bytes + doc.size,
      }),
      { pages: 0, bytes: 0 },
    );
  }, [files]);

  const handleAddFiles = async (incoming: FileList | File[]) => {
    const list = Array.from(incoming);
    if (list.length === 0) return;

    setErrorMsg(null);
    setMergedOutput(null);
    setIsLoading(true);
    const loaded: PdfDocumentInfo[] = [];

    try {
      for (const file of list) {
        const info = await inspectPdf(file);
        loaded.push(info);
      }
      setFiles((prev) => [...prev, ...loaded]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to read one of the selected PDFs.');
      if (loaded.length > 0) {
        setFiles((prev) => [...prev, ...loaded]);
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleLoadTwoSamples = async () => {
    setErrorMsg(null);
    setMergedOutput(null);
    setIsLoading(true);
    try {
      const partA = await generateSamplePdf('contract_part_1.pdf', 'Service Agreement — Part I', 4, [
        0.145,
        0.388,
        0.922,
      ]);
      const partB = await generateSamplePdf('appendix_part_2.pdf', 'Technical Appendix — Part II', 3, [
        0.059,
        0.463,
        0.431,
      ]);
      const [infoA, infoB] = await Promise.all([inspectPdf(partA), inspectPdf(partB)]);
      setFiles([infoA, infoB]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to generate sample PDFs.');
    } finally {
      setIsLoading(false);
    }
  };

  const moveItem = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= files.length) return;
    setMergedOutput(null);
    setFiles((prev) => {
      const next = [...prev];
      const temp = next[index];
      next[index] = next[target];
      next[target] = temp;
      return next;
    });
  };

  const removeItem = (id: string) => {
    setMergedOutput(null);
    setFiles((prev) => prev.filter((item) => item.id !== id));
  };

  const handleRunMerge = async () => {
    if (files.length < 2 || isMerging) return;
    setErrorMsg(null);
    setIsMerging(true);
    setProgress(0);
    try {
      const result = await mergePdfs(files, outputName, (ratio) => {
        setProgress(Math.round(ratio * 100));
      });
      setMergedOutput(result);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to merge PDFs.');
    } finally {
      setIsMerging(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Merge PDFs into One
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Combine two or more PDF documents in your chosen order into a single clean PDF file.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={isLoading}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-blue-600 px-4 text-xs font-medium text-white transition-colors hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            Add PDFs
          </button>
          {files.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setFiles([]);
                setMergedOutput(null);
                setErrorMsg(null);
              }}
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              Clear List
            </button>
          )}
        </div>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".pdf,application/pdf"
        className="hidden"
        onChange={(e) => {
          if (e.target.files) void handleAddFiles(e.target.files);
          e.target.value = '';
        }}
      />

      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
        >
          {errorMsg}
        </div>
      )}

      {files.length === 0 ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            if (e.dataTransfer.files.length > 0) void handleAddFiles(e.dataTransfer.files);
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
            {isLoading ? 'Inspecting PDFs...' : 'Drop two or more PDFs here'}
          </h2>
          <p className="mt-1 max-w-md text-sm text-slate-500 dark:text-slate-400">
            Select multiple PDFs at once or add them one by one, then arrange their merge order.
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              disabled={isLoading}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-blue-600 px-4 text-sm font-medium text-white transition-colors hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <FileText className="h-4 w-4" />
              Choose PDFs
            </button>
            <button
              type="button"
              disabled={isLoading}
              onClick={() => void handleLoadTwoSamples()}
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-4 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
            >
              <FilePlus2 className="h-4 w-4" />
              Load 2 Sample PDFs
            </button>
          </div>
        </div>
      ) : (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            if (e.dataTransfer.files.length > 0) void handleAddFiles(e.dataTransfer.files);
          }}
          className={`rounded-xl border bg-white transition-colors dark:bg-slate-900 ${
            isDragging
              ? 'border-blue-600 dark:border-blue-500'
              : 'border-slate-200 dark:border-slate-800'
          }`}
        >
          {/* Queue Header */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Merge Order
            </h2>
            <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {files.length} {files.length === 1 ? 'file' : 'files'} · {totals.pages} total pages ·{' '}
              {formatBytes(totals.bytes)}
            </span>
          </div>

          {/* File Rows */}
          <div className="divide-y divide-slate-200 border-t border-slate-200 dark:divide-slate-800 dark:border-slate-800">
            {files.map((doc, idx) => (
              <div
                key={doc.id}
                className="flex flex-col gap-3 px-6 py-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="w-6 shrink-0 font-mono text-xs font-semibold text-slate-400 tabular-nums">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <FileText className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                      {doc.name}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {doc.pageCount} {doc.pageCount === 1 ? 'page' : 'pages'} ·{' '}
                      {formatBytes(doc.size)} · {doc.dimensionsLabel}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 self-end sm:self-auto">
                  <button
                    type="button"
                    aria-label={`Move ${doc.name} up`}
                    disabled={idx === 0}
                    onClick={() => moveItem(idx, -1)}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 disabled:opacity-35 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                  >
                    <ArrowUp className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Move ${doc.name} down`}
                    disabled={idx === files.length - 1}
                    onClick={() => moveItem(idx, 1)}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 disabled:opacity-35 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                  >
                    <ArrowDown className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Remove ${doc.name}`}
                    onClick={() => removeItem(doc.id)}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-red-600 transition-colors hover:bg-red-50 dark:border-slate-700 dark:bg-slate-800 dark:text-red-400 dark:hover:bg-red-950/40"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Merge Controls */}
          <div className="border-t border-slate-200 px-6 py-5 dark:border-slate-800">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div className="flex-1 max-w-sm">
                <label
                  htmlFor="merged-filename-input"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Output Filename
                </label>
                <input
                  id="merged-filename-input"
                  type="text"
                  value={outputName}
                  onChange={(e) => {
                    setOutputName(e.target.value);
                    setMergedOutput(null);
                  }}
                  placeholder="merged_document.pdf"
                  className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>

              <button
                type="button"
                disabled={files.length < 2 || isMerging}
                onClick={() => void handleRunMerge()}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 text-sm font-medium text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Layers className="h-4 w-4" />
                {isMerging ? 'Merging PDFs...' : 'Merge PDFs'}
              </button>
            </div>

            {files.length === 1 && (
              <p className="mt-3 text-xs text-amber-700 dark:text-amber-400">
                Add at least one more PDF file to merge.
              </p>
            )}

            {isMerging && (
              <div className="mt-4 space-y-1.5">
                <div className="flex justify-between text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                  <span>Combining documents...</span>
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

          {/* Merged Result */}
          {mergedOutput && (
            <div className="flex flex-col gap-3 border-t border-slate-200 bg-slate-50/70 px-6 py-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-800/40">
              <div>
                <p className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {mergedOutput.name}
                </p>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  Merged successfully · {mergedOutput.pageCount} pages ·{' '}
                  {formatBytes(mergedOutput.size)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => triggerDownload(mergedOutput.bytes, mergedOutput.name)}
                className="inline-flex h-10 items-center gap-2 self-start rounded-lg bg-slate-900 px-4 text-xs font-medium text-white transition-colors hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-slate-200 whitespace-nowrap shrink-0"
              >
                <Download className="h-4 w-4" />
                Download Merged PDF
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
