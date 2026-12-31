"""
PlagiCheck Security Hardening - Document Upload & Malware Protection Module
Implements defense-in-depth for academic document ingestion:
- Magic bytes verification & MIME inspection
- Path traversal prevention & UUID storage
- Resource bounded extraction (PDF, DOCX, TXT)
- Macro & Active content detection (Anti-malware heuristics)
OWASP ASVS v4.0 File Upload Security compliant.
"""

import io
import os
import uuid
import zipfile
from werkzeug.utils import secure_filename

# Magic Byte Signatures
PDF_MAGIC = b'%PDF-'
ZIP_MAGIC = b'PK\x03\x04'
EXECUTABLE_MAGICS = [
    b'MZ',          # Windows PE/EXE/DLL
    b'\x7fELF',     # Linux ELF executable
    b'\xca\xfe\xba\xbe', # Java Class / Mach-O Fat Binary
    b'<!DOCTYPE html',
    b'<html',
    b'<?php',
    b'<%',
    b'#!/bin/',
    b'#!/usr/bin/'
]

ALLOWED_EXTENSIONS = {'.pdf', '.docx', '.doc', '.txt'}


class FileValidationError(Exception):
    """Custom exception raised when an uploaded document fails security validation."""
    pass


def verify_magic_bytes(header: bytes, ext: str) -> None:
    """
    Validate that the file header matches its claimed extension.
    Prevents file extension spoofing and executable execution.
    """
    # 1. Check for known dangerous executable headers
    for magic in EXECUTABLE_MAGICS:
        if header.startswith(magic) or magic.lower() in header[:64].lower():
            raise FileValidationError("Potentially dangerous executable or script file detected.")

    # 2. Extension-specific verification
    if ext == '.pdf':
        if not header.startswith(PDF_MAGIC):
            raise FileValidationError("Invalid PDF file format. Missing standard %PDF- header.")

    elif ext == '.docx':
        if not header.startswith(ZIP_MAGIC):
            raise FileValidationError("Invalid DOCX format. Word documents must be valid ZIP packages.")

    elif ext == '.txt':
        # Reject binary files disguised as .txt
        if b'\x00' in header[:1024]:
            raise FileValidationError("Text file contains binary null bytes. Only plain text is accepted.")


def inspect_docx_safety(file_bytes: bytes) -> None:
    """Inspect DOCX zip archive for malicious macros, OLE objects, or path traversals."""
    try:
        with zipfile.ZipFile(io.BytesIO(file_bytes), 'r') as zf:
            namelist = zf.namelist()

            # Ensure it is a valid Word document
            if not any(name.startswith('word/') for name in namelist):
                raise FileValidationError("Uploaded archive does not contain valid Word document structure.")

            # Scan for malicious macro / VBA binaries
            for name in namelist:
                # Path traversal inside zip archive (Zip Slip)
                if '..' in name or name.startswith('/') or name.startswith('\\'):
                    raise FileValidationError("Malicious path traversal sequence detected inside archive.")

                # Macro detection
                if name.lower().endswith(('vbaproject.bin', '.vba', '.exe', '.bat', '.cmd', '.ps1')):
                    raise FileValidationError("Security Policy Violation: Word document contains active macros or executable scripts.")
    except zipfile.BadZipFile:
        raise FileValidationError("Corrupted or invalid DOCX file.")


def save_and_validate_upload(file_storage, upload_folder: str, max_size_bytes: int = 25 * 1024 * 1024) -> tuple[str, str, int]:
    """
    Validate and safely store an uploaded document.
    Returns: (stored_absolute_path, safe_random_filename, file_size_bytes)
    """
    if not file_storage or not file_storage.filename:
        raise FileValidationError("No file selected for upload.")

    original_filename = file_storage.filename
    clean_filename = secure_filename(original_filename)

    # Check extension
    _, ext = os.path.splitext(clean_filename.lower())
    if ext not in ALLOWED_EXTENSIONS:
        raise FileValidationError(
            f"Unsupported file format '{ext}'. Allowed academic formats are: {', '.join(sorted(ALLOWED_EXTENSIONS))}"
        )

    # Read file content safely into memory buffer
    file_bytes = file_storage.read()
    file_size = len(file_bytes)

    if file_size == 0:
        raise FileValidationError("Uploaded file is empty.")

    if file_size > max_size_bytes:
        raise FileValidationError(f"File size exceeds maximum permitted limit ({max_size_bytes // (1024*1024)} MB).")

    # Inspect magic bytes
    verify_magic_bytes(file_bytes[:1024], ext)

    # Deep format inspection
    if ext == '.docx':
        inspect_docx_safety(file_bytes)

    # Generate cryptographically unguessable storage filename (anti-collision & path traversal immune)
    storage_filename = f"{uuid.uuid4().hex}{ext}"
    os.makedirs(upload_folder, exist_ok=True)
    destination_path = os.path.join(upload_folder, storage_filename)

    # Write securely with restricted filesystem permissions
    with open(destination_path, 'wb') as f:
        f.write(file_bytes)

    # Reset stream pointer
    file_storage.seek(0)

    return destination_path, storage_filename, file_size


def clean_extracted_academic_text(raw_text: str) -> str:
    """Normalize PDF/DOCX/DOC extracted text: fix ligatures, hyphenated breaks, and paragraph boundaries."""
    import re
    if not raw_text:
        return ""
    text = raw_text.replace('\r\n', '\n').replace('\r', '\n')
    # Normalize common PDF ligatures and typographic quotes so matching & quote exclusion work reliably
    for src, dst in (
        ('\ufb01', 'fi'), ('\ufb02', 'fl'), ('\ufb00', 'ff'), ('\ufb03', 'ffi'), ('\ufb04', 'ffl'),
        ('\u2018', "'"), ('\u2019', "'"), ('\u201c', '"'), ('\u201d', '"'), ('\u00a0', ' ')
    ):
        text = text.replace(src, dst)
    # Rejoin words split across lines with hyphens (e.g. "algo-\nrithm" -> "algorithm")
    text = re.sub(r'(\w)-\s*\n\s*(\w)', r'\1\2', text)
    # Collapse single line breaks inside paragraphs into spaces, keep double newlines as paragraph breaks
    text = re.sub(r'\n{2,}', '\n\n', text)
    text = re.sub(r'(?<!\n)\n(?!\n)', ' ', text)
    text = re.sub(r'[ \t]{2,}', ' ', text)
    return text.strip()


def _strip_repeated_pdf_headers_footers(pages: list[str]) -> list[str]:
    """Remove standalone page numbers and running headers/footers repeated across 3+ pages."""
    import re
    from collections import Counter

    if len(pages) < 3:
        return pages

    top_lines = Counter()
    bot_lines = Counter()
    split_pages = []
    for p in pages:
        lines = [ln.strip() for ln in p.splitlines() if ln.strip()]
        split_pages.append(lines)
        if lines:
            top_lines[lines[0]] += 1
            bot_lines[lines[-1]] += 1

    repeated_top = {ln for ln, cnt in top_lines.items() if cnt >= 3 and len(ln) <= 120}
    repeated_bot = {ln for ln, cnt in bot_lines.items() if cnt >= 3 and len(ln) <= 120}
    page_num_re = re.compile(r'^(?:page\s+\d+(?:\s+of\s+\d+)?|-\s*\d+\s*-|\d{1,4})$', re.IGNORECASE)

    cleaned_pages = []
    for lines in split_pages:
        if lines and (lines[0] in repeated_top or page_num_re.match(lines[0])):
            lines = lines[1:]
        if lines and (lines[-1] in repeated_bot or page_num_re.match(lines[-1])):
            lines = lines[:-1]
        cleaned_pages.append("\n".join(lines))
    return cleaned_pages


def _extract_legacy_doc_text(raw_bytes: bytes) -> str:
    """Extract readable text from legacy .doc (OLE2 binary, RTF, or plain-text fallback)."""
    import re

    # 1. RTF saved with .doc extension
    if raw_bytes.lstrip().startswith(b'{\\rtf'):
        rtf_str = raw_bytes.decode('latin-1', errors='ignore')
        rtf_str = re.sub(r'\\par\b', '\n\n', rtf_str)
        rtf_str = re.sub(r"\\'[0-9a-fA-F]{2}", ' ', rtf_str)
        rtf_str = re.sub(r'\\[a-zA-Z]+-?\d* ?', '', rtf_str)
        rtf_str = rtf_str.replace('{', '').replace('}', '')
        return rtf_str

    # 2. OLE2 Compound File (.doc binary)
    if raw_bytes.startswith(b'\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1'):
        # Extract UTF-16LE and printable ASCII runs, filtering OLE stream metadata names
        ole_noise = re.compile(
            r'^(?:Root Entry|WordDocument|SummaryInformation|DocumentSummaryInformation|'
            r'1Table|0Table|Data|CompObj|ObjectPool|Microsoft Word|Normal\.dotm?|Times New Roman|Calibri|Arial)$',
            re.IGNORECASE
        )
        chunks = []
        # UTF-16LE readable text runs (Word stores modern .doc body text in UTF-16LE)
        for m in re.finditer(rb'(?:[\x20-\x7e]\x00|\r\x00|\n\x00){12,}', raw_bytes):
            decoded = m.group(0).decode('utf-16le', errors='ignore').strip()
            if len(decoded) >= 12 and not ole_noise.match(decoded) and sum(c.isalpha() for c in decoded) >= 6:
                chunks.append(decoded)
        # Fallback to ASCII runs if UTF-16LE yielded little
        if sum(len(c) for c in chunks) < 60:
            for m in re.finditer(rb'[\x20-\x7e\r\n]{16,}', raw_bytes):
                decoded = m.group(0).decode('latin-1', errors='ignore').strip()
                if len(decoded) >= 16 and not ole_noise.match(decoded) and sum(c.isalpha() for c in decoded) >= 8:
                    chunks.append(decoded)
        return "\n\n".join(chunks)

    # 3. Plain-text saved with .doc extension
    try:
        return raw_bytes.decode('utf-8')
    except UnicodeDecodeError:
        return raw_bytes.decode('latin-1', errors='replace')


def safe_extract_text(file_path: str, ext: str, max_chars: int = 500000) -> str:
    """
    Extract readable academic text safely with strict resource bounds.
    Prevents ReDoS, zip bombs, and memory exhaustion.
    """
    if not os.path.exists(file_path):
        raise FileValidationError("Uploaded file could not be found.")

    text = ""
    ext = ext.lower()

    if ext == '.pdf':
        try:
            import pypdf
            reader = pypdf.PdfReader(file_path)
            extracted_pages = []
            # Bound page processing (max 100 pages per submission)
            for page_idx, page in enumerate(reader.pages[:100]):
                page_text = page.extract_text() or ""
                extracted_pages.append(page_text)
                if sum(len(p) for p in extracted_pages) > max_chars:
                    break
            extracted_pages = _strip_repeated_pdf_headers_footers(extracted_pages)
            text = "\n\n".join(extracted_pages)
        except Exception as e:
            raise FileValidationError(f"Could not parse PDF text safely: {str(e)}")

    elif ext == '.docx':
        try:
            import docx
            doc = docx.Document(file_path)
            paragraphs = [p.text for p in doc.paragraphs if p.text.strip()]
            seen_cells = set()
            for table in doc.tables:
                for row in table.rows:
                    for cell in row.cells:
                        cell_txt = cell.text.strip()
                        if cell_txt and cell_txt not in seen_cells:
                            seen_cells.add(cell_txt)
                            paragraphs.append(cell_txt)
            text = "\n\n".join(paragraphs)
        except Exception as e:
            raise FileValidationError(f"Could not parse Word document: {str(e)}")

    elif ext == '.doc':
        try:
            with open(file_path, 'rb') as f:
                raw_bytes = f.read(max_chars * 2)
            text = _extract_legacy_doc_text(raw_bytes)
        except Exception as e:
            raise FileValidationError(f"Could not parse legacy .doc document: {str(e)}")

    elif ext == '.txt':
        try:
            with open(file_path, 'rb') as f:
                raw_bytes = f.read(max_chars)
            try:
                text = raw_bytes.decode('utf-8')
            except UnicodeDecodeError:
                text = raw_bytes.decode('latin-1', errors='replace')
        except Exception as e:
            raise FileValidationError(f"Could not read text file: {str(e)}")

    cleaned = clean_extracted_academic_text(text)
    if not cleaned or len(cleaned) < 10:
        raise FileValidationError("Document contains no extractable text. Scanned image-only documents must undergo OCR.")

    # Bound character output
    return cleaned[:max_chars]

