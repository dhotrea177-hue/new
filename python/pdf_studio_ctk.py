"""
FolioPDF Desktop — Modern PDF Splitter & Merger
Built with CustomTkinter and PyMuPDF (fitz).
"""

import math
import os
import threading
from pathlib import Path
from tkinter import filedialog, messagebox
import customtkinter as ctk
import fitz  # PyMuPDF


ctk.set_appearance_mode("System")
ctk.set_default_color_theme("blue")


def compute_split_ranges(total_pages: int, value: int, mode: str) -> list[tuple[int, int]]:
    """Return 0-indexed inclusive (start, end) page ranges for splitting."""
    if total_pages <= 0 or value <= 0:
        return []

    ranges: list[tuple[int, int]] = []
    if mode == "Pages per file":
        step = value
        for start in range(0, total_pages, step):
            end = min(start + step - 1, total_pages - 1)
            ranges.append((start, end))
    else:
        parts = min(value, total_pages)
        base, remainder = divmod(total_pages, parts)
        cursor = 0
        for idx in range(parts):
            size = base + (1 if idx < remainder else 0)
            ranges.append((cursor, cursor + size - 1))
            cursor += size
    return ranges


def format_bytes(num_bytes: int) -> str:
    for unit in ("B", "KB", "MB", "GB"):
        if num_bytes < 1024:
            return f"{num_bytes:.1f} {unit}" if unit != "B" else f"{num_bytes} B"
        num_bytes /= 1024
    return f"{num_bytes:.1f} TB"


class FolioPDFApp(ctk.CTk):
    def __init__(self) -> None:
        super().__init__()

        self.title("FolioPDF — Split & Merge Studio")
        self.geometry("980x660")
        self.minsize(860, 580)

        self.split_file_path: Path | None = None
        self.split_total_pages: int = 0
        self.split_output_dir: Path | None = None
        self.split_password: str | None = None

        self.merge_files: list[dict] = []
        self.is_busy: bool = False

        self.grid_columnconfigure(1, weight=1)
        self.grid_rowconfigure(0, weight=1)

        self._build_sidebar()
        self._build_main_container()
        self._show_view("split")

    def _build_sidebar(self) -> None:
        self.sidebar = ctk.CTkFrame(self, width=230, corner_radius=0)
        self.sidebar.grid(row=0, column=0, sticky="nsew")
        self.sidebar.grid_rowconfigure(4, weight=1)

        brand = ctk.CTkLabel(
            self.sidebar,
            text="FolioPDF",
            font=ctk.CTkFont(size=22, weight="bold"),
        )
        brand.grid(row=0, column=0, padx=24, pady=(28, 4), sticky="w")

        subtitle = ctk.CTkLabel(
            self.sidebar,
            text="PyMuPDF Desktop Studio",
            font=ctk.CTkFont(size=12),
            text_color=("gray45", "gray65"),
        )
        subtitle.grid(row=1, column=0, padx=24, pady=(0, 24), sticky="w")

        self.nav_split_btn = ctk.CTkButton(
            self.sidebar,
            text="Split PDF",
            height=40,
            anchor="w",
            corner_radius=8,
            command=lambda: self._show_view("split"),
        )
        self.nav_split_btn.grid(row=2, column=0, padx=16, pady=6, sticky="ew")

        self.nav_merge_btn = ctk.CTkButton(
            self.sidebar,
            text="Merge PDFs",
            height=40,
            anchor="w",
            corner_radius=8,
            command=lambda: self._show_view("merge"),
        )
        self.nav_merge_btn.grid(row=3, column=0, padx=16, pady=6, sticky="ew")

        theme_label = ctk.CTkLabel(
            self.sidebar,
            text="Appearance",
            font=ctk.CTkFont(size=12),
            text_color=("gray45", "gray65"),
        )
        theme_label.grid(row=5, column=0, padx=24, pady=(12, 4), sticky="w")

        self.theme_menu = ctk.CTkOptionMenu(
            self.sidebar,
            values=["System", "Light", "Dark"],
            command=ctk.set_appearance_mode,
        )
        self.theme_menu.grid(row=6, column=0, padx=16, pady=(0, 24), sticky="ew")

    def _build_main_container(self) -> None:
        self.main_area = ctk.CTkFrame(self, fg_color="transparent")
        self.main_area.grid(row=0, column=1, sticky="nsew", padx=28, pady=24)
        self.main_area.grid_columnconfigure(0, weight=1)
        self.main_area.grid_rowconfigure(0, weight=1)

        self.split_frame = self._create_split_view()
        self.merge_frame = self._create_merge_view()

    def _show_view(self, name: str) -> None:
        active_fg = ("#2563EB", "#2563EB")
        inactive_fg = ("transparent", "transparent")
        active_text = ("#FFFFFF", "#FFFFFF")
        inactive_text = ("#1E293B", "#E2E8F0")

        if name == "split":
            self.merge_frame.grid_forget()
            self.split_frame.grid(row=0, column=0, sticky="nsew")
            self.nav_split_btn.configure(fg_color=active_fg, text_color=active_text)
            self.nav_merge_btn.configure(fg_color=inactive_fg, text_color=inactive_text)
        else:
            self.split_frame.grid_forget()
            self.merge_frame.grid(row=0, column=0, sticky="nsew")
            self.nav_merge_btn.configure(fg_color=active_fg, text_color=active_text)
            self.nav_split_btn.configure(fg_color=inactive_fg, text_color=inactive_text)

    # ------------------------------------------------------------------
    # Split PDF View
    # ------------------------------------------------------------------
    def _create_split_view(self) -> ctk.CTkFrame:
        frame = ctk.CTkFrame(self.main_area, fg_color="transparent")
        frame.grid_columnconfigure(0, weight=1)
        frame.grid_rowconfigure(3, weight=1)

        header = ctk.CTkLabel(
            frame,
            text="Split PDF by Number",
            font=ctk.CTkFont(size=24, weight="bold"),
        )
        header.grid(row=0, column=0, sticky="w")

        desc = ctk.CTkLabel(
            frame,
            text="Select a source PDF, enter a split number, and generate smaller PDF files.",
            font=ctk.CTkFont(size=13),
            text_color=("gray45", "gray65"),
        )
        desc.grid(row=1, column=0, pady=(4, 20), sticky="w")

        # File Selection Card
        file_card = ctk.CTkFrame(frame, corner_radius=12)
        file_card.grid(row=2, column=0, sticky="ew", pady=(0, 16))
        file_card.grid_columnconfigure(0, weight=1)

        self.split_file_label = ctk.CTkLabel(
            file_card,
            text="No PDF selected",
            font=ctk.CTkFont(size=14, weight="bold"),
            anchor="w",
        )
        self.split_file_label.grid(row=0, column=0, padx=20, pady=(16, 2), sticky="ew")

        self.split_meta_label = ctk.CTkLabel(
            file_card,
            text="Choose a .pdf file to inspect its page count and split plan.",
            font=ctk.CTkFont(size=12),
            text_color=("gray45", "gray65"),
            anchor="w",
        )
        self.split_meta_label.grid(row=1, column=0, padx=20, pady=(0, 16), sticky="ew")

        select_btn = ctk.CTkButton(
            file_card,
            text="Choose PDF",
            width=130,
            height=36,
            command=self._choose_split_pdf,
        )
        select_btn.grid(row=0, column=1, rowspan=2, padx=20, pady=16)

        # Settings & Preview Card
        config_card = ctk.CTkFrame(frame, corner_radius=12)
        config_card.grid(row=3, column=0, sticky="nsew", pady=(0, 16))
        config_card.grid_columnconfigure(1, weight=1)
        config_card.grid_rowconfigure(3, weight=1)

        ctk.CTkLabel(
            config_card,
            text="Split Method",
            font=ctk.CTkFont(size=13, weight="bold"),
        ).grid(row=0, column=0, padx=20, pady=(18, 8), sticky="w")

        self.split_mode_var = ctk.StringVar(value="Pages per file")
        self.split_mode_seg = ctk.CTkSegmentedButton(
            config_card,
            values=["Pages per file", "Equal parts"],
            variable=self.split_mode_var,
            command=lambda _: self._update_split_preview(),
        )
        self.split_mode_seg.grid(row=0, column=1, padx=20, pady=(18, 8), sticky="w")

        ctk.CTkLabel(
            config_card,
            text="Split Number",
            font=ctk.CTkFont(size=13, weight="bold"),
        ).grid(row=1, column=0, padx=20, pady=8, sticky="w")

        self.split_number_var = ctk.StringVar(value="2")
        self.split_number_var.trace_add("write", lambda *_: self._update_split_preview())
        self.split_number_entry = ctk.CTkEntry(
            config_card,
            width=120,
            textvariable=self.split_number_var,
            placeholder_text="e.g. 2",
        )
        self.split_number_entry.grid(row=1, column=1, padx=20, pady=8, sticky="w")

        ctk.CTkLabel(
            config_card,
            text="Output Folder",
            font=ctk.CTkFont(size=13, weight="bold"),
        ).grid(row=2, column=0, padx=20, pady=8, sticky="w")

        folder_row = ctk.CTkFrame(config_card, fg_color="transparent")
        folder_row.grid(row=2, column=1, padx=20, pady=8, sticky="ew")
        folder_row.grid_columnconfigure(0, weight=1)

        self.split_dir_label = ctk.CTkLabel(
            folder_row,
            text="Same folder as source PDF",
            font=ctk.CTkFont(size=12),
            text_color=("gray45", "gray65"),
            anchor="w",
        )
        self.split_dir_label.grid(row=0, column=0, sticky="ew")

        ctk.CTkButton(
            folder_row,
            text="Change Folder",
            width=120,
            height=30,
            fg_color=("gray82", "gray28"),
            text_color=("gray10", "gray90"),
            hover_color=("gray75", "gray35"),
            command=self._choose_split_output_dir,
        ).grid(row=0, column=1, padx=(12, 0))

        self.split_preview_box = ctk.CTkTextbox(config_card, corner_radius=8, state="disabled")
        self.split_preview_box.grid(row=3, column=0, columnspan=2, padx=20, pady=(10, 18), sticky="nsew")

        # Footer Action Bar
        footer = ctk.CTkFrame(frame, fg_color="transparent")
        footer.grid(row=4, column=0, sticky="ew")
        footer.grid_columnconfigure(0, weight=1)

        self.split_progress = ctk.CTkProgressBar(footer)
        self.split_progress.grid(row=0, column=0, sticky="ew", padx=(0, 16))
        self.split_progress.set(0)

        self.split_run_btn = ctk.CTkButton(
            footer,
            text="Split PDF",
            width=150,
            height=40,
            font=ctk.CTkFont(size=14, weight="bold"),
            command=self._run_split,
        )
        self.split_run_btn.grid(row=0, column=1)

        self._set_split_preview_text("Select a PDF file to preview the resulting split files.")
        return frame

    def _open_pdf_with_auth(self, path: Path) -> tuple[fitz.Document, str | None]:
        """Open a PDF, unlocking owner restrictions or prompting for a user password."""
        doc = fitz.open(path)
        password: str | None = None
        if doc.needs_pass:
            if doc.authenticate("") > 0:
                return doc, ""
            dialog = ctk.CTkInputDialog(
                text=f"'{path.name}' is password-protected.\nEnter password to unlock:",
                title="PDF Password Required",
            )
            entered = dialog.get_input()
            if entered is None or doc.authenticate(entered) == 0:
                doc.close()
                raise ValueError("Incorrect or missing PDF password.")
            password = entered
        elif doc.is_encrypted:
            doc.authenticate("")
        return doc, password

    def _choose_split_pdf(self) -> None:
        path_str = filedialog.askopenfilename(
            title="Select PDF to Split",
            filetypes=[("PDF files", "*.pdf")],
        )
        if not path_str:
            return
        path = Path(path_str)
        try:
            doc, password = self._open_pdf_with_auth(path)
            with doc:
                total_pages = len(doc)
        except Exception as exc:
            messagebox.showerror("Cannot Open PDF", f"Could not open PDF:\n{exc}")
            return

        self.split_file_path = path
        self.split_total_pages = total_pages
        self.split_password = password
        self.split_output_dir = path.parent / f"{path.stem}_split"

        self.split_file_label.configure(text=path.name)
        self.split_meta_label.configure(
            text=f"{total_pages} pages · {format_bytes(path.stat().st_size)}"
        )
        self.split_dir_label.configure(text=str(self.split_output_dir))
        self._update_split_preview()

    def _choose_split_output_dir(self) -> None:
        folder = filedialog.askdirectory(title="Select Output Folder")
        if folder:
            self.split_output_dir = Path(folder)
            self.split_dir_label.configure(text=str(self.split_output_dir))

    def _set_split_preview_text(self, text: str) -> None:
        self.split_preview_box.configure(state="normal")
        self.split_preview_box.delete("1.0", "end")
        self.split_preview_box.insert("1.0", text)
        self.split_preview_box.configure(state="disabled")

    def _update_split_preview(self) -> None:
        if not self.split_file_path or self.split_total_pages == 0:
            return
        raw = self.split_number_var.get().strip()
        if not raw.isdigit() or int(raw) <= 0:
            self._set_split_preview_text("Enter a positive whole number greater than 0.")
            return

        number = int(raw)
        mode = self.split_mode_var.get()
        ranges = compute_split_ranges(self.split_total_pages, number, mode)
        lines = [
            f"Source: {self.split_file_path.name} ({self.split_total_pages} pages)",
            f"Output: {len(ranges)} PDF file(s)\n",
        ]
        stem = self.split_file_path.stem
        for idx, (start, end) in enumerate(ranges, start=1):
            count = end - start + 1
            lines.append(
                f"  {idx:02d}. {stem}_part_{idx}.pdf  —  pages {start + 1}–{end + 1} ({count} page{'s' if count != 1 else ''})"
            )
        self._set_split_preview_text("\n".join(lines))

    def _run_split(self) -> None:
        if self.is_busy:
            return
        if not self.split_file_path or self.split_total_pages == 0:
            messagebox.showwarning("No PDF Selected", "Please select a PDF file first.")
            return

        raw = self.split_number_var.get().strip()
        if not raw.isdigit() or int(raw) <= 0:
            messagebox.showwarning("Invalid Number", "Please enter a positive integer.")
            return

        number = int(raw)
        mode = self.split_mode_var.get()
        ranges = compute_split_ranges(self.split_total_pages, number, mode)
        out_dir = self.split_output_dir or (self.split_file_path.parent / f"{self.split_file_path.stem}_split")

        self.is_busy = True
        self.split_run_btn.configure(state="disabled", text="Splitting...")
        self.split_progress.set(0)

        password = self.split_password

        def worker() -> None:
            try:
                out_dir.mkdir(parents=True, exist_ok=True)
                with fitz.open(self.split_file_path) as src:
                    if src.needs_pass:
                        if src.authenticate(password or "") == 0:
                            raise ValueError("Unable to authenticate PDF password.")
                    elif src.is_encrypted:
                        src.authenticate("")
                    total = len(ranges)
                    for idx, (start, end) in enumerate(ranges, start=1):
                        part_doc = fitz.open()
                        part_doc.insert_pdf(src, from_page=start, to_page=end)
                        out_file = out_dir / f"{self.split_file_path.stem}_part_{idx}.pdf"
                        part_doc.save(
                            out_file,
                            encryption=fitz.PDF_ENCRYPT_NONE,
                            garbage=4,
                            deflate=True,
                        )
                        part_doc.close()
                        self.after(0, lambda p=idx / total: self.split_progress.set(p))

                self.after(
                    0,
                    lambda: messagebox.showinfo(
                        "Split Complete",
                        f"Created {len(ranges)} PDF files in:\n{out_dir}",
                    ),
                )
            except Exception as exc:
                self.after(0, lambda e=exc: messagebox.showerror("Split Failed", str(e)))
            finally:
                self.after(0, self._reset_split_ui)

        threading.Thread(target=worker, daemon=True).start()

    def _reset_split_ui(self) -> None:
        self.is_busy = False
        self.split_run_btn.configure(state="normal", text="Split PDF")

    # ------------------------------------------------------------------
    # Merge PDFs View
    # ------------------------------------------------------------------
    def _create_merge_view(self) -> ctk.CTkFrame:
        frame = ctk.CTkFrame(self.main_area, fg_color="transparent")
        frame.grid_columnconfigure(0, weight=1)
        frame.grid_rowconfigure(3, weight=1)

        header = ctk.CTkLabel(
            frame,
            text="Merge Two or More PDFs",
            font=ctk.CTkFont(size=24, weight="bold"),
        )
        header.grid(row=0, column=0, sticky="w")

        desc = ctk.CTkLabel(
            frame,
            text="Add PDF files, arrange their order, and combine them into a single PDF.",
            font=ctk.CTkFont(size=13),
            text_color=("gray45", "gray65"),
        )
        desc.grid(row=1, column=0, pady=(4, 20), sticky="w")

        toolbar = ctk.CTkFrame(frame, fg_color="transparent")
        toolbar.grid(row=2, column=0, sticky="ew", pady=(0, 12))
        toolbar.grid_columnconfigure(2, weight=1)

        ctk.CTkButton(
            toolbar,
            text="Add PDFs",
            width=120,
            height=36,
            command=self._add_merge_pdfs,
        ).grid(row=0, column=0, padx=(0, 8))

        ctk.CTkButton(
            toolbar,
            text="Clear List",
            width=100,
            height=36,
            fg_color=("gray82", "gray28"),
            text_color=("gray10", "gray90"),
            hover_color=("gray75", "gray35"),
            command=self._clear_merge_list,
        ).grid(row=0, column=1)

        self.merge_summary_label = ctk.CTkLabel(
            toolbar,
            text="0 files · 0 total pages",
            font=ctk.CTkFont(size=12),
            text_color=("gray45", "gray65"),
            anchor="e",
        )
        self.merge_summary_label.grid(row=0, column=2, sticky="e")

        self.merge_scroll = ctk.CTkScrollableFrame(frame, corner_radius=12)
        self.merge_scroll.grid(row=3, column=0, sticky="nsew", pady=(0, 16))
        self.merge_scroll.grid_columnconfigure(0, weight=1)

        footer = ctk.CTkFrame(frame, fg_color="transparent")
        footer.grid(row=4, column=0, sticky="ew")
        footer.grid_columnconfigure(0, weight=1)

        self.merge_progress = ctk.CTkProgressBar(footer)
        self.merge_progress.grid(row=0, column=0, sticky="ew", padx=(0, 16))
        self.merge_progress.set(0)

        self.merge_run_btn = ctk.CTkButton(
            footer,
            text="Merge PDFs",
            width=150,
            height=40,
            font=ctk.CTkFont(size=14, weight="bold"),
            command=self._run_merge,
        )
        self.merge_run_btn.grid(row=0, column=1)

        self._render_merge_list()
        return frame

    def _add_merge_pdfs(self) -> None:
        paths = filedialog.askopenfilenames(
            title="Select PDFs to Merge",
            filetypes=[("PDF files", "*.pdf")],
        )
        if not paths:
            return
        for path_str in paths:
            path = Path(path_str)
            try:
                doc, password = self._open_pdf_with_auth(path)
                with doc:
                    pages = len(doc)
                self.merge_files.append({
                    "path": path,
                    "pages": pages,
                    "size": path.stat().st_size,
                    "password": password,
                })
            except Exception as exc:
                messagebox.showerror("Cannot Open PDF", f"Could not read {path.name}:\n{exc}")
        self._render_merge_list()

    def _clear_merge_list(self) -> None:
        self.merge_files.clear()
        self._render_merge_list()

    def _move_merge_item(self, index: int, direction: int) -> None:
        target = index + direction
        if 0 <= target < len(self.merge_files):
            self.merge_files[index], self.merge_files[target] = (
                self.merge_files[target],
                self.merge_files[index],
            )
            self._render_merge_list()

    def _remove_merge_item(self, index: int) -> None:
        if 0 <= index < len(self.merge_files):
            self.merge_files.pop(index)
            self._render_merge_list()

    def _render_merge_list(self) -> None:
        for widget in self.merge_scroll.winfo_children():
            widget.destroy()

        total_pages = sum(item["pages"] for item in self.merge_files)
        self.merge_summary_label.configure(
            text=f"{len(self.merge_files)} file(s) · {total_pages} total pages"
        )

        if not self.merge_files:
            empty = ctk.CTkLabel(
                self.merge_scroll,
                text="Add at least two PDF files to merge them in order.",
                font=ctk.CTkFont(size=13),
                text_color=("gray45", "gray65"),
            )
            empty.grid(row=0, column=0, pady=60)
            return

        for idx, item in enumerate(self.merge_files):
            row = ctk.CTkFrame(self.merge_scroll, corner_radius=8)
            row.grid(row=idx, column=0, sticky="ew", padx=6, pady=4)
            row.grid_columnconfigure(1, weight=1)

            ctk.CTkLabel(
                row,
                text=f"{idx + 1:02d}",
                width=32,
                font=ctk.CTkFont(size=13, weight="bold"),
                text_color=("gray45", "gray65"),
            ).grid(row=0, column=0, padx=(12, 8), pady=10)

            info = ctk.CTkLabel(
                row,
                text=f"{item['path'].name}   ({item['pages']} pages · {format_bytes(item['size'])})",
                anchor="w",
                font=ctk.CTkFont(size=13),
            )
            info.grid(row=0, column=1, sticky="ew", padx=4, pady=10)

            ctk.CTkButton(
                row,
                text="Up",
                width=50,
                height=28,
                fg_color=("gray82", "gray28"),
                text_color=("gray10", "gray90"),
                state="normal" if idx > 0 else "disabled",
                command=lambda i=idx: self._move_merge_item(i, -1),
            ).grid(row=0, column=2, padx=3, pady=8)

            ctk.CTkButton(
                row,
                text="Down",
                width=56,
                height=28,
                fg_color=("gray82", "gray28"),
                text_color=("gray10", "gray90"),
                state="normal" if idx < len(self.merge_files) - 1 else "disabled",
                command=lambda i=idx: self._move_merge_item(i, 1),
            ).grid(row=0, column=3, padx=3, pady=8)

            ctk.CTkButton(
                row,
                text="Remove",
                width=70,
                height=28,
                fg_color=("#DC2626", "#991B1B"),
                hover_color=("#B91C1C", "#7F1D1D"),
                command=lambda i=idx: self._remove_merge_item(i),
            ).grid(row=0, column=4, padx=(3, 10), pady=8)

    def _run_merge(self) -> None:
        if self.is_busy:
            return
        if len(self.merge_files) < 2:
            messagebox.showwarning("Need More Files", "Please add at least two PDF files to merge.")
            return

        save_path_str = filedialog.asksaveasfilename(
            title="Save Merged PDF",
            defaultextension=".pdf",
            initialfile="merged_document.pdf",
            filetypes=[("PDF files", "*.pdf")],
        )
        if not save_path_str:
            return

        output_path = Path(save_path_str)
        files_snapshot = [(item["path"], item.get("password")) for item in self.merge_files]

        self.is_busy = True
        self.merge_run_btn.configure(state="disabled", text="Merging...")
        self.merge_progress.set(0)

        def worker() -> None:
            try:
                merged = fitz.open()
                total = len(files_snapshot)
                for idx, (file_path, pwd) in enumerate(files_snapshot, start=1):
                    with fitz.open(file_path) as src:
                        if src.needs_pass:
                            src.authenticate(pwd or "")
                        elif src.is_encrypted:
                            src.authenticate("")
                        merged.insert_pdf(src)
                    self.after(0, lambda p=idx / total: self.merge_progress.set(p))
                merged.save(
                    output_path,
                    encryption=fitz.PDF_ENCRYPT_NONE,
                    garbage=4,
                    deflate=True,
                )
                merged.close()
                self.after(
                    0,
                    lambda: messagebox.showinfo(
                        "Merge Complete",
                        f"Merged {total} PDFs into:\n{output_path}",
                    ),
                )
            except Exception as exc:
                self.after(0, lambda e=exc: messagebox.showerror("Merge Failed", str(e)))
            finally:
                self.after(0, self._reset_merge_ui)

        threading.Thread(target=worker, daemon=True).start()

    def _reset_merge_ui(self) -> None:
        self.is_busy = False
        self.merge_run_btn.configure(state="normal", text="Merge PDFs")


if __name__ == "__main__":
    app = FolioPDFApp()
    app.mainloop()
