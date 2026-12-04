import ctkSource from '../../python/pdf_studio_ctk.py?raw';
import pyqtSource from '../../python/pdf_studio_pyqt6.py?raw';
import requirementsTxt from '../../python/requirements.txt?raw';
import readmeMd from '../../python/README.md?raw';
import { createZipArchive, triggerDownload } from './pdfEngine';

export interface PythonAsset {
  id: 'ctk' | 'pyqt6' | 'requirements' | 'readme';
  filename: string;
  label: string;
  summary: string;
  content: string;
}

export const PYTHON_ASSETS: PythonAsset[] = [
  {
    id: 'ctk',
    filename: 'pdf_studio_ctk.py',
    label: 'CustomTkinter + PyMuPDF',
    summary: 'Modern native desktop UI with System/Light/Dark appearance mode, background worker threads, live split range preview, and PDF merge ordering.',
    content: ctkSource,
  },
  {
    id: 'pyqt6',
    filename: 'pdf_studio_pyqt6.py',
    label: 'PyQt6 + PyMuPDF',
    summary: 'Sleek QSS-styled Qt6 desktop interface using QStackedWidget navigation and non-blocking QThread split/merge workers.',
    content: pyqtSource,
  },
  {
    id: 'requirements',
    filename: 'requirements.txt',
    label: 'Dependencies',
    summary: 'Pinned minimum versions for PyMuPDF (fitz), CustomTkinter, and PyQt6.',
    content: requirementsTxt,
  },
  {
    id: 'readme',
    filename: 'README.md',
    label: 'Setup Guide',
    summary: 'Virtual environment setup and launch commands for Windows, macOS, and Linux.',
    content: readmeMd,
  },
];

export async function downloadPythonProjectZip(): Promise<void> {
  const blob = await createZipArchive(
    PYTHON_ASSETS.map((asset) => ({
      name: `folio_pdf_python/${asset.filename}`,
      bytes: asset.content,
    })),
  );
  triggerDownload(blob, 'folio_pdf_python_desktop.zip', 'application/zip');
}
