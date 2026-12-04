import React, { useMemo, useState } from 'react';
import { Check, Copy, Download, Terminal } from 'lucide-react';
import { PYTHON_ASSETS, PythonAsset, downloadPythonProjectZip } from '../lib/pythonBundle';

export function PythonDesktopView() {
  const [selectedId, setSelectedId] = useState<PythonAsset['id']>('ctk');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const activeAsset = useMemo(
    () => PYTHON_ASSETS.find((item) => item.id === selectedId) ?? PYTHON_ASSETS[0],
    [selectedId],
  );

  const runCommand =
    selectedId === 'pyqt6'
      ? 'pip install -r requirements.txt && python pdf_studio_pyqt6.py'
      : 'pip install -r requirements.txt && python pdf_studio_ctk.py';

  const handleCopy = async (text: string, id: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 1600);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Python Desktop Applications
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Run locally on Windows, macOS, or Linux using PyMuPDF (fitz) with either CustomTkinter or PyQt6.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void downloadPythonProjectZip()}
          className="inline-flex h-10 items-center gap-2 self-start rounded-lg bg-blue-600 px-4 text-xs font-medium text-white transition-colors hover:bg-blue-700 whitespace-nowrap shrink-0"
        >
          <Download className="h-4 w-4" />
          Download Python Project (.zip)
        </button>
      </div>

      {/* Quick Launch Command */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white px-5 py-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-900">
        <div className="flex min-w-0 items-center gap-3">
          <Terminal className="h-4 w-4 shrink-0 text-slate-500 dark:text-slate-400" />
          <code className="truncate font-mono text-xs text-slate-800 dark:text-slate-200">
            {runCommand}
          </code>
        </div>
        <button
          type="button"
          onClick={() => void handleCopy(runCommand, 'cmd')}
          className="inline-flex h-9 items-center gap-1.5 self-start rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
        >
          {copiedId === 'cmd' ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
          {copiedId === 'cmd' ? 'Copied' : 'Copy Command'}
        </button>
      </div>

      {/* Code Explorer Container */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        {/* File Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
            {PYTHON_ASSETS.map((asset) => (
              <button
                key={asset.id}
                type="button"
                onClick={() => setSelectedId(asset.id)}
                className={`rounded-md px-3 py-1.5 font-mono text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  selectedId === asset.id
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                {asset.filename}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => void handleCopy(activeAsset.content, activeAsset.id)}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
          >
            {copiedId === activeAsset.id ? (
              <Check className="h-3.5 w-3.5 text-emerald-600" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            {copiedId === activeAsset.id ? 'Copied File' : 'Copy File'}
          </button>
        </div>

        {/* File Description Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/70 px-5 py-2.5 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-300">
          <span>
            <strong className="font-semibold text-slate-900 dark:text-slate-100">
              {activeAsset.label}
            </strong>{' '}
            — {activeAsset.summary}
          </span>
          <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
            {activeAsset.content.split('\n').length} lines
          </span>
        </div>

        {/* Source Viewer */}
        <div className="max-h-[540px] overflow-auto bg-slate-950 p-5 text-slate-100">
          <pre className="font-mono text-xs leading-6">
            <code>{activeAsset.content}</code>
          </pre>
        </div>
      </div>
    </div>
  );
}
