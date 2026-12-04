"""
FolioPDF Desktop (PyQt6 Edition) — Modern PDF Splitter & Merger
Built with PyQt6 and PyMuPDF (fitz).
"""

import sys
from pathlib import Path
import fitz  # PyMuPDF
from PyQt6.QtCore import Qt, QThread, pyqtSignal
from PyQt6.QtWidgets import (
    QApplication,
    QButtonGroup,
    QFileDialog,
    QFrame,
    QHBoxLayout,
    QInputDialog,
    QLabel,
    QLineEdit,
    QListWidget,
    QListWidgetItem,
    QMainWindow,
    QMessageBox,
    QProgressBar,
    QPushButton,
    QRadioButton,
    QSpinBox,
    QStackedWidget,
    QTextEdit,
    QVBoxLayout,
    QWidget,
)


APP_QSS = """
QMainWindow, QWidget#Root {
    background-color: #F8FAFC;
    color: #0F172A;
    font-family: "Segoe UI", "Plus Jakarta Sans", sans-serif;
}
QFrame#Sidebar {
    background-color: #FFFFFF;
    border-right: 1px solid #E2E8F0;
}
QLabel#BrandTitle {
    font-size: 20px;
    font-weight: 700;
    color: #0F172A;
}
QLabel#BrandSub {
    font-size: 12px;
    color: #64748B;
}
QPushButton#NavBtn {
    text-align: left;
    padding: 10px 14px;
    border-radius: 8px;
    border: none;
    font-size: 13px;
    font-weight: 600;
    color: #334155;
    background-color: transparent;
}
QPushButton#NavBtn:checked {
    background-color: #2563EB;
    color: #FFFFFF;
}
QPushButton#NavBtn:hover:!checked {
    background-color: #F1F5F9;
}
QFrame#Card {
    background-color: #FFFFFF;
    border: 1px solid #E2E8F0;
    border-radius: 12px;
}
QPushButton#PrimaryBtn {
    background-color: #2563EB;
    color: #FFFFFF;
    border: none;
    border-radius: 8px;
    padding: 9px 18px;
    font-size: 13px;
    font-weight: 600;
}
QPushButton#PrimaryBtn:hover {
    background-color: #1D4ED8;
}
QPushButton#PrimaryBtn:disabled {
    background-color: #93C5FD;
}
QPushButton#SecondaryBtn {
    background-color: #F1F5F9;
    color: #0F172A;
    border: 1px solid #E2E8F0;
    border-radius: 8px;
    padding: 8px 14px;
    font-size: 13px;
    font-weight: 500;
}
QPushButton#SecondaryBtn:hover {
    background-color: #E2E8F0;
}
QSpinBox, QTextEdit, QListWidget {
    background-color: #FFFFFF;
    border: 1px solid #CBD5E1;
    border-radius: 8px;
    padding: 6px;
    font-size: 13px;
}
QProgressBar {
    border: 1px solid #E2E8F0;
    border-radius: 6px;
    background-color: #E2E8F0;
    height: 10px;
    text-align: center;
}
QProgressBar::chunk {
    background-color: #2563EB;
    border-radius: 5px;
}
"""


def compute_split_ranges(total_pages: int, value: int, by_pages_per_file: bool) -> list[tuple[int, int]]:
    if total_pages <= 0 or value <= 0:
        return []
    ranges: list[tuple[int, int]] = []
    if by_pages_per_file:
        for start in range(0, total_pages, value):
            end = min(start + value - 1, total_pages - 1)
            ranges.append((start, end))
    else:
        parts = min(value, total_pages)
        base, rem = divmod(total_pages, parts)
        cursor = 0
        for idx in range(parts):
            size = base + (1 if idx < rem else 0)
            ranges.append((cursor, cursor + size - 1))
            cursor += size
    return ranges


class SplitWorker(QThread):
    progress = pyqtSignal(int)
    finished_ok = pyqtSignal(str)
    failed = pyqtSignal(str)

    def __init__(
        self,
        src_path: Path,
        out_dir: Path,
        ranges: list[tuple[int, int]],
        password: str | None = None,
    ) -> None:
        super().__init__()
        self.src_path = src_path
        self.out_dir = out_dir
        self.ranges = ranges
        self.password = password

    def run(self) -> None:
        try:
            self.out_dir.mkdir(parents=True, exist_ok=True)
            with fitz.open(self.src_path) as src:
                if src.needs_pass:
                    if src.authenticate(self.password or "") == 0:
                        raise ValueError("Unable to authenticate PDF password.")
                elif src.is_encrypted:
                    src.authenticate("")
                total = len(self.ranges)
                for idx, (start, end) in enumerate(self.ranges, start=1):
                    out_doc = fitz.open()
                    out_doc.insert_pdf(src, from_page=start, to_page=end)
                    out_file = self.out_dir / f"{self.src_path.stem}_part_{idx}.pdf"
                    out_doc.save(
                        out_file,
                        encryption=fitz.PDF_ENCRYPT_NONE,
                        garbage=4,
                        deflate=True,
                    )
                    out_doc.close()
                    self.progress.emit(int((idx / total) * 100))
            self.finished_ok.emit(f"Created {len(self.ranges)} PDF files in:\n{self.out_dir}")
        except Exception as exc:
            self.failed.emit(str(exc))


class MergeWorker(QThread):
    progress = pyqtSignal(int)
    finished_ok = pyqtSignal(str)
    failed = pyqtSignal(str)

    def __init__(self, entries: list[tuple[Path, str | None]], out_path: Path) -> None:
        super().__init__()
        self.entries = entries
        self.out_path = out_path

    def run(self) -> None:
        try:
            merged = fitz.open()
            total = len(self.entries)
            for idx, (p, pwd) in enumerate(self.entries, start=1):
                with fitz.open(p) as src:
                    if src.needs_pass:
                        src.authenticate(pwd or "")
                    elif src.is_encrypted:
                        src.authenticate("")
                    merged.insert_pdf(src)
                self.progress.emit(int((idx / total) * 100))
            merged.save(
                self.out_path,
                encryption=fitz.PDF_ENCRYPT_NONE,
                garbage=4,
                deflate=True,
            )
            merged.close()
            self.finished_ok.emit(f"Merged {total} PDFs into:\n{self.out_path}")
        except Exception as exc:
            self.failed.emit(str(exc))


class FolioPyQtWindow(QMainWindow):
    def __init__(self) -> None:
        super().__init__()
        self.setWindowTitle("FolioPDF — Split & Merge Studio (PyQt6)")
        self.resize(960, 640)

        self.split_path: Path | None = None
        self.split_pages: int = 0
        self.split_out_dir: Path | None = None
        self.split_password: str | None = None
        self.merge_entries: list[tuple[Path, int, str | None]] = []
        self.worker: QThread | None = None

        root = QWidget(objectName="Root")
        self.setCentralWidget(root)
        layout = QHBoxLayout(root)
        layout.setContentsMargins(0, 0, 0, 0)
        layout.setSpacing(0)

        # Sidebar
        sidebar = QFrame(objectName="Sidebar")
        sidebar.setFixedWidth(230)
        side_layout = QVBoxLayout(sidebar)
        side_layout.setContentsMargins(18, 24, 18, 24)
        side_layout.setSpacing(8)

        side_layout.addWidget(QLabel("FolioPDF", objectName="BrandTitle"))
        side_layout.addWidget(QLabel("PyQt6 + PyMuPDF Studio", objectName="BrandSub"))
        side_layout.addSpacing(18)

        self.nav_group = QButtonGroup(self)
        self.btn_nav_split = QPushButton("Split PDF", objectName="NavBtn")
        self.btn_nav_split.setCheckable(True)
        self.btn_nav_split.setChecked(True)
        self.btn_nav_merge = QPushButton("Merge PDFs", objectName="NavBtn")
        self.btn_nav_merge.setCheckable(True)
        self.nav_group.addButton(self.btn_nav_split, 0)
        self.nav_group.addButton(self.btn_nav_merge, 1)

        side_layout.addWidget(self.btn_nav_split)
        side_layout.addWidget(self.btn_nav_merge)
        side_layout.addStretch()

        self.stack = QStackedWidget()
        self.stack.addWidget(self._build_split_page())
        self.stack.addWidget(self._build_merge_page())

        self.nav_group.idClicked.connect(self.stack.setCurrentIndex)

        layout.addWidget(sidebar)
        layout.addWidget(self.stack, 1)

    def _build_split_page(self) -> QWidget:
        page = QWidget()
        vbox = QVBoxLayout(page)
        vbox.setContentsMargins(28, 24, 28, 24)
        vbox.setSpacing(14)

        title = QLabel("Split PDF by Number")
        title.setStyleSheet("font-size: 22px; font-weight: 700;")
        vbox.addWidget(title)

        file_card = QFrame(objectName="Card")
        file_row = QHBoxLayout(file_card)
        file_row.setContentsMargins(18, 16, 18, 16)
        self.lbl_split_file = QLabel("No PDF selected")
        self.lbl_split_file.setStyleSheet("font-weight: 600;")
        btn_pick = QPushButton("Choose PDF", objectName="PrimaryBtn")
        btn_pick.clicked.connect(self._pick_split_pdf)
        file_row.addWidget(self.lbl_split_file, 1)
        file_row.addWidget(btn_pick)
        vbox.addWidget(file_card)

        opts_card = QFrame(objectName="Card")
        opts_layout = QVBoxLayout(opts_card)
        opts_layout.setContentsMargins(18, 16, 18, 16)
        opts_layout.setSpacing(12)

        mode_row = QHBoxLayout()
        self.rb_per_file = QRadioButton("Pages per file")
        self.rb_per_file.setChecked(True)
        self.rb_equal_parts = QRadioButton("Equal parts")
        self.rb_per_file.toggled.connect(self._refresh_split_preview)
        mode_row.addWidget(QLabel("Split Method:"))
        mode_row.addWidget(self.rb_per_file)
        mode_row.addWidget(self.rb_equal_parts)
        mode_row.addStretch()
        opts_layout.addLayout(mode_row)

        num_row = QHBoxLayout()
        num_row.addWidget(QLabel("Split Number:"))
        self.spin_split_num = QSpinBox()
        self.spin_split_num.setRange(1, 9999)
        self.spin_split_num.setValue(2)
        self.spin_split_num.valueChanged.connect(self._refresh_split_preview)
        num_row.addWidget(self.spin_split_num)
        num_row.addStretch()
        opts_layout.addLayout(num_row)

        self.txt_split_preview = QTextEdit()
        self.txt_split_preview.setReadOnly(True)
        self.txt_split_preview.setPlainText("Select a PDF file to preview output files.")
        opts_layout.addWidget(self.txt_split_preview, 1)
        vbox.addWidget(opts_card, 1)

        bottom = QHBoxLayout()
        self.bar_split = QProgressBar()
        self.btn_run_split = QPushButton("Split PDF", objectName="PrimaryBtn")
        self.btn_run_split.clicked.connect(self._start_split)
        bottom.addWidget(self.bar_split, 1)
        bottom.addWidget(self.btn_run_split)
        vbox.addLayout(bottom)
        return page

    def _open_pdf_with_auth(self, path: Path) -> tuple[fitz.Document, str | None]:
        doc = fitz.open(path)
        password: str | None = None
        if doc.needs_pass:
            if doc.authenticate("") > 0:
                return doc, ""
            entered, ok = QInputDialog.getText(
                self,
                "PDF Password Required",
                f"Enter password for {path.name}:",
                QLineEdit.EchoMode.Password,
            )
            if not ok or doc.authenticate(entered) == 0:
                doc.close()
                raise ValueError("Incorrect or missing PDF password.")
            password = entered
        elif doc.is_encrypted:
            doc.authenticate("")
        return doc, password

    def _pick_split_pdf(self) -> None:
        path_str, _ = QFileDialog.getOpenFileName(self, "Select PDF", "", "PDF Files (*.pdf)")
        if not path_str:
            return
        path = Path(path_str)
        try:
            doc, pwd = self._open_pdf_with_auth(path)
            with doc:
                self.split_pages = len(doc)
        except Exception as exc:
            QMessageBox.critical(self, "Cannot Open PDF", str(exc))
            return
        self.split_path = path
        self.split_password = pwd
        self.split_out_dir = path.parent / f"{path.stem}_split"
        self.lbl_split_file.setText(f"{path.name}  ({self.split_pages} pages)")
        self._refresh_split_preview()

    def _refresh_split_preview(self) -> None:
        if not self.split_path or self.split_pages <= 0:
            return
        ranges = compute_split_ranges(
            self.split_pages,
            self.spin_split_num.value(),
            self.rb_per_file.isChecked(),
        )
        lines = [f"Output folder: {self.split_out_dir}\nFiles to generate: {len(ranges)}\n"]
        for i, (s, e) in enumerate(ranges, start=1):
            lines.append(f"{i:02d}. {self.split_path.stem}_part_{i}.pdf — pages {s + 1}–{e + 1}")
        self.txt_split_preview.setPlainText("\n".join(lines))

    def _start_split(self) -> None:
        if not self.split_path or self.split_pages <= 0:
            QMessageBox.warning(self, "No PDF", "Choose a PDF file first.")
            return
        ranges = compute_split_ranges(
            self.split_pages,
            self.spin_split_num.value(),
            self.rb_per_file.isChecked(),
        )
        out_dir = self.split_out_dir or (self.split_path.parent / f"{self.split_path.stem}_split")
        self.btn_run_split.setEnabled(False)
        self.bar_split.setValue(0)
        self.worker = SplitWorker(self.split_path, out_dir, ranges, self.split_password)
        self.worker.progress.connect(self.bar_split.setValue)
        self.worker.finished_ok.connect(lambda msg: self._on_done(msg, self.btn_run_split))
        self.worker.failed.connect(lambda err: self._on_fail(err, self.btn_run_split))
        self.worker.start()

    def _build_merge_page(self) -> QWidget:
        page = QWidget()
        vbox = QVBoxLayout(page)
        vbox.setContentsMargins(28, 24, 28, 24)
        vbox.setSpacing(14)

        title = QLabel("Merge Two or More PDFs")
        title.setStyleSheet("font-size: 22px; font-weight: 700;")
        vbox.addWidget(title)

        tools = QHBoxLayout()
        btn_add = QPushButton("Add PDFs", objectName="PrimaryBtn")
        btn_add.clicked.connect(self._add_merge_pdfs)
        btn_up = QPushButton("Move Up", objectName="SecondaryBtn")
        btn_up.clicked.connect(lambda: self._move_merge(-1))
        btn_down = QPushButton("Move Down", objectName="SecondaryBtn")
        btn_down.clicked.connect(lambda: self._move_merge(1))
        btn_rm = QPushButton("Remove", objectName="SecondaryBtn")
        btn_rm.clicked.connect(self._remove_merge)
        tools.addWidget(btn_add)
        tools.addWidget(btn_up)
        tools.addWidget(btn_down)
        tools.addWidget(btn_rm)
        tools.addStretch()
        vbox.addLayout(tools)

        self.list_merge = QListWidget()
        vbox.addWidget(self.list_merge, 1)

        bottom = QHBoxLayout()
        self.bar_merge = QProgressBar()
        self.btn_run_merge = QPushButton("Merge PDFs", objectName="PrimaryBtn")
        self.btn_run_merge.clicked.connect(self._start_merge)
        bottom.addWidget(self.bar_merge, 1)
        bottom.addWidget(self.btn_run_merge)
        vbox.addLayout(bottom)
        return page

    def _add_merge_pdfs(self) -> None:
        paths, _ = QFileDialog.getOpenFileNames(self, "Select PDFs", "", "PDF Files (*.pdf)")
        for p_str in paths:
            p = Path(p_str)
            try:
                doc, pwd = self._open_pdf_with_auth(p)
                with doc:
                    pages = len(doc)
                self.merge_entries.append((p, pages, pwd))
            except Exception as exc:
                QMessageBox.warning(self, "Skipped PDF", f"{p.name}: {exc}")
        self._refresh_merge_list()

    def _refresh_merge_list(self) -> None:
        self.list_merge.clear()
        for idx, (p, pages, _) in enumerate(self.merge_entries, start=1):
            self.list_merge.addItem(QListWidgetItem(f"{idx:02d}. {p.name} ({pages} pages)"))

    def _move_merge(self, delta: int) -> None:
        row = self.list_merge.currentRow()
        target = row + delta
        if 0 <= row < len(self.merge_entries) and 0 <= target < len(self.merge_entries):
            self.merge_entries[row], self.merge_entries[target] = (
                self.merge_entries[target],
                self.merge_entries[row],
            )
            self._refresh_merge_list()
            self.list_merge.setCurrentRow(target)

    def _remove_merge(self) -> None:
        row = self.list_merge.currentRow()
        if 0 <= row < len(self.merge_entries):
            self.merge_entries.pop(row)
            self._refresh_merge_list()

    def _start_merge(self) -> None:
        if len(self.merge_entries) < 2:
            QMessageBox.warning(self, "Need More Files", "Add at least two PDF files to merge.")
            return
        save_str, _ = QFileDialog.getSaveFileName(
            self, "Save Merged PDF", "merged_document.pdf", "PDF Files (*.pdf)"
        )
        if not save_str:
            return
        self.btn_run_merge.setEnabled(False)
        self.bar_merge.setValue(0)
        self.worker = MergeWorker([(p, pwd) for p, _, pwd in self.merge_entries], Path(save_str))
        self.worker.progress.connect(self.bar_merge.setValue)
        self.worker.finished_ok.connect(lambda msg: self._on_done(msg, self.btn_run_merge))
        self.worker.failed.connect(lambda err: self._on_fail(err, self.btn_run_merge))
        self.worker.start()

    def _on_done(self, msg: str, btn: QPushButton) -> None:
        btn.setEnabled(True)
        QMessageBox.information(self, "Success", msg)

    def _on_fail(self, err: str, btn: QPushButton) -> None:
        btn.setEnabled(True)
        QMessageBox.critical(self, "Error", err)


if __name__ == "__main__":
    app = QApplication(sys.argv)
    app.setStyleSheet(APP_QSS)
    win = FolioPyQtWindow()
    win.show()
    sys.exit(app.exec())
