"""
SmartATS — Resume PDF Text Extractor
Uses `pypdf` (recommended, handles Chrome/Word/Google Docs/Canva PDFs & Unicode CMaps),
with fallback support for `PyPDF2`, `pdfplumber`, and a lightweight stdlib zlib parser
for simple ASCII text-based PDFs.
"""

from __future__ import annotations

import io
import re
import zlib
from typing import Dict, List


def _clean_text(text: str) -> str:
    text = text.replace("\x00", " ")
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"\r\n?|\n{3,}", "\n\n", text)
    return text.strip()


def _extract_with_pypdf(data: bytes) -> Dict[str, object]:
    from pypdf import PdfReader  # type: ignore

    reader = PdfReader(io.BytesIO(data))
    pages = [page.extract_text() or "" for page in reader.pages]
    return {
        "text": _clean_text("\n\n".join(pages)),
        "pages": len(reader.pages),
        "parser": "pypdf",
    }


def _extract_with_pypdf2(data: bytes) -> Dict[str, object]:
    from PyPDF2 import PdfReader  # type: ignore

    reader = PdfReader(io.BytesIO(data))
    pages = [page.extract_text() or "" for page in reader.pages]
    return {
        "text": _clean_text("\n\n".join(pages)),
        "pages": len(reader.pages),
        "parser": "PyPDF2",
    }


def _extract_with_pdfplumber(data: bytes) -> Dict[str, object]:
    import pdfplumber  # type: ignore

    with pdfplumber.open(io.BytesIO(data)) as pdf:
        pages = [page.extract_text() or "" for page in pdf.pages]
        return {
            "text": _clean_text("\n\n".join(pages)),
            "pages": len(pdf.pages),
            "parser": "pdfplumber",
        }


def _unescape_pdf_literal(s: bytes) -> str:
    out = bytearray()
    i = 0
    n = len(s)
    while i < n:
        ch = s[i]
        if ch == 92 and i + 1 < n:  # backslash
            nxt = s[i + 1]
            if nxt == ord("n"):
                out.append(10)
            elif nxt == ord("r"):
                out.append(13)
            elif nxt == ord("t"):
                out.append(9)
            elif nxt == ord("b"):
                out.append(8)
            elif nxt == ord("f"):
                out.append(12)
            elif nxt in (ord("("), ord(")"), 92):
                out.append(nxt)
            elif 48 <= nxt <= 55:
                oct_digits = s[i + 1 : i + 4]
                m = re.match(rb"[0-7]{1,3}", oct_digits)
                if m:
                    out.append(int(m.group(0), 8) & 0xFF)
                    i += len(m.group(0))
            else:
                out.append(nxt)
            i += 2
        else:
            out.append(ch)
            i += 1
    return out.decode("latin-1", errors="ignore")


def _extract_strings_from_stream(stream_bytes: bytes) -> List[str]:
    parts: List[str] = []
    # Match TJ arrays and Tj literal strings inside PDF content streams
    for block in re.findall(rb"BT(.*?)ET", stream_bytes, flags=re.DOTALL):
        for token in re.finditer(rb"\[(.*?)\]\s*TJ|\((?:\\.|[^\\()])*\)\s*Tj", block, flags=re.DOTALL):
            seg = token.group(0)
            if seg.endswith(b"TJ"):
                inner = token.group(1) or b""
                line_chars = [
                    _unescape_pdf_literal(m.group(0)[1:-1])
                    for m in re.finditer(rb"\((?:\\.|[^\\()])*\)", inner)
                ]
                if line_chars:
                    parts.append("".join(line_chars))
            else:
                m = re.match(rb"\((.*)\)\s*Tj$", seg, flags=re.DOTALL)
                if m:
                    parts.append(_unescape_pdf_literal(m.group(1)))
        parts.append("\n")
    return parts


def _extract_with_stdlib_fallback(data: bytes) -> Dict[str, object]:
    """Best-effort pure Python extractor for uncompressed/FlateDecode ASCII PDFs."""
    chunks: List[str] = []
    for m in re.finditer(rb"stream\r?\n(.*?)\r?\nendstream", data, flags=re.DOTALL):
        raw = m.group(1)
        try:
            decoded = zlib.decompress(raw)
        except zlib.error:
            decoded = raw
        if b"BT" in decoded and (b"Tj" in decoded or b"TJ" in decoded):
            chunks.extend(_extract_strings_from_stream(decoded))

    page_count = max(1, len(re.findall(rb"/Type\s*/Page(?!s)\b", data)))
    text = _clean_text(" ".join(chunks))
    # Reject garbage output if PDF uses CID/ToUnicode fonts that need pypdf
    printable_ratio = (
        sum(1 for c in text if c.isprintable() or c in "\n\t") / max(len(text), 1)
    )
    if printable_ratio < 0.85:
        text = ""
    return {
        "text": text,
        "pages": page_count,
        "parser": "stdlib_fallback",
    }


def extract_pdf_text(data: bytes) -> Dict[str, object]:
    """Extract readable text from PDF bytes using the best available parser."""
    if not data or not data.startswith(b"%PDF"):
        raise ValueError("Invalid PDF file. Please upload a valid .pdf resume.")

    errors: List[str] = []
    for fn in (_extract_with_pypdf, _extract_with_pypdf2, _extract_with_pdfplumber):
        try:
            res = fn(data)
            if not res["text"]:
                raise ValueError(
                    "No selectable text found in this PDF. It may be a scanned image PDF — "
                    "please export your resume as a text-based PDF from Word, Google Docs, or Chrome."
                )
            return res
        except ImportError:
            continue
        except ValueError:
            raise
        except Exception as exc:
            errors.append(str(exc))

    # Fallback if no third-party PDF library is installed
    res = _extract_with_stdlib_fallback(data)
    if not res["text"]:
        hint = (
            "Install `pypdf` for full PDF support (`python -m pip install pypdf`) or run `start_ats.bat`."
        )
        detail = f" ({errors[0]})" if errors else ""
        raise ValueError(f"Could not extract text from this PDF{detail}. {hint}")
    return res
