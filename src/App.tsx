import React, { useEffect, useState } from 'react';
import { Code2, Download, Layers, Menu, Moon, Scissors, Sun, X } from 'lucide-react';
import { MergeWorkspace } from './components/MergeWorkspace';
import { PythonDesktopView } from './components/PythonDesktopView';
import { SplitWorkspace } from './components/SplitWorkspace';
import { downloadPythonProjectZip } from './lib/pythonBundle';

type WorkspaceTab = 'split' | 'merge' | 'python';

const TAB_LABELS: Record<WorkspaceTab, string> = {
  split: 'Split PDF',
  merge: 'Merge PDFs',
  python: 'Python Desktop Code',
};

export default function App() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('split');
  const [isDark, setIsDark] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [isDark]);

  const selectTab = (tab: WorkspaceTab) => {
    setActiveTab(tab);
    setMobileMenuOpen(false);
  };

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden w-60 shrink-0 flex-col border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 lg:flex">
        <div className="flex h-16 items-center border-b border-slate-200 px-6 dark:border-slate-800">
          <span className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0">
            FolioPDF
          </span>
        </div>

        <nav className="flex-1 space-y-1 p-4" aria-label="Workspace tools">
          <button
            type="button"
            onClick={() => selectTab('split')}
            className={`flex h-10 w-full items-center gap-3 rounded-lg px-3.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'split'
                ? 'bg-blue-600 text-white'
                : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            <Scissors className="h-4 w-4 shrink-0" />
            Split PDF
          </button>

          <button
            type="button"
            onClick={() => selectTab('merge')}
            className={`flex h-10 w-full items-center gap-3 rounded-lg px-3.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'merge'
                ? 'bg-blue-600 text-white'
                : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            <Layers className="h-4 w-4 shrink-0" />
            Merge PDFs
          </button>

          <button
            type="button"
            onClick={() => selectTab('python')}
            className={`flex h-10 w-full items-center gap-3 rounded-lg px-3.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'python'
                ? 'bg-blue-600 text-white'
                : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            <Code2 className="h-4 w-4 shrink-0" />
            Python Desktop App
          </button>
        </nav>

        <div className="border-t border-slate-200 p-4 dark:border-slate-800">
          <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            Includes CustomTkinter and PyQt6 desktop source powered by PyMuPDF.
          </p>
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-50 flex w-64 flex-col border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <div className="flex h-16 items-center justify-between border-b border-slate-200 px-5 dark:border-slate-800">
              <span className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
                FolioPDF
              </span>
              <button
                type="button"
                aria-label="Close navigation menu"
                onClick={() => setMobileMenuOpen(false)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="space-y-1 p-4">
              <button
                type="button"
                onClick={() => selectTab('split')}
                className={`flex h-11 w-full items-center gap-3 rounded-lg px-3.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === 'split'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                <Scissors className="h-4 w-4" />
                Split PDF
              </button>
              <button
                type="button"
                onClick={() => selectTab('merge')}
                className={`flex h-11 w-full items-center gap-3 rounded-lg px-3.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === 'merge'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                <Layers className="h-4 w-4" />
                Merge PDFs
              </button>
              <button
                type="button"
                onClick={() => selectTab('python')}
                className={`flex h-11 w-full items-center gap-3 rounded-lg px-3.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === 'python'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                <Code2 className="h-4 w-4" />
                Python Desktop App
              </button>
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 sm:px-8 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileMenuOpen(true)}
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 lg:hidden dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400 truncate">
              <span className="font-semibold text-slate-900 dark:text-slate-100 lg:hidden">
                FolioPDF
              </span>
              <span className="lg:hidden" aria-hidden="true">
                /
              </span>
              <span className="hidden lg:inline">Workspace</span>
              <span className="hidden lg:inline" aria-hidden="true">
                /
              </span>
              <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                {TAB_LABELS[activeTab]}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              onClick={() => setIsDark((prev) => !prev)}
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={() => void downloadPythonProjectZip()}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-slate-900 px-4 text-xs font-medium text-white transition-colors hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-slate-200 whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Download Python App</span>
              <span className="sm:hidden">Python .zip</span>
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-8">
          {activeTab === 'split' && <SplitWorkspace />}
          {activeTab === 'merge' && <MergeWorkspace />}
          {activeTab === 'python' && <PythonDesktopView />}
        </main>
      </div>
    </div>
  );
}
