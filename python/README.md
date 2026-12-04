# FolioPDF — Python Desktop PDF Splitter & Merger

Two native desktop implementations powered by **PyMuPDF (`fitz`)**:

1. `pdf_studio_ctk.py` — Built with **CustomTkinter** (supports System/Light/Dark themes).
2. `pdf_studio_pyqt6.py` — Built with **PyQt6** (QSS styling + QThread background workers).

## Setup

```bash
python -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
```

## Run

CustomTkinter version:
```bash
python pdf_studio_ctk.py
```

PyQt6 version:
```bash
python pdf_studio_pyqt6.py
```
