"""
SmartATS — Zero-Dependency Python Web Server
Serves the interactive ATS Resume Checker web app and JSON REST API
using only Python's built-in standard library (no pip install needed!).

Run:
    python app.py
"""

from __future__ import annotations

import base64
import json
import mimetypes
import os
import sys
import threading
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Tuple
from urllib.parse import urlparse

BASE_DIR = Path(__file__).resolve().parent
STATIC_DIR = BASE_DIR / "static"
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

from analyzer import analyze_resume
from pdf_parser import extract_pdf_text

MAX_UPLOAD_BYTES = 12 * 1024 * 1024  # 12 MB safety cap


def detect_pdf_engine() -> str:
    for mod in ("pypdf", "PyPDF2", "pdfplumber"):
        try:
            __import__(mod)
            return mod
        except ImportError:
            continue
    return "stdlib_fallback"


class ATSRequestHandler(BaseHTTPRequestHandler):
    def log_message(self, format: str, *args) -> None:  # noqa: A002
        print(f"[SmartATS] {self.address_string()} - {format % args}")

    def _send_json(self, payload: dict, status: int = 200) -> None:
        data = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()
        self.wfile.write(data)

    def _serve_file(self, target: Path) -> None:
        try:
            content = target.read_bytes()
        except OSError:
            self._send_json({"error": "File not found"}, status=404)
            return
        mime, _ = mimetypes.guess_type(str(target))
        mime = mime or "application/octet-stream"
        if mime.startswith("text/") or mime == "application/javascript":
            mime += "; charset=utf-8"
        self.send_response(200)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(content)))
        self.end_headers()
        self.wfile.write(content)

    def do_OPTIONS(self) -> None:
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()

    def do_GET(self) -> None:
        path = urlparse(self.path).path
        if path == "/api/health":
            self._send_json(
                {
                    "status": "ok",
                    "engine": "python_stdlib_tfidf",
                    "pdf_parser": detect_pdf_engine(),
                }
            )
            return

        if path == "/" or path == "":
            self._serve_file(STATIC_DIR / "index.html")
            return

        candidate = (STATIC_DIR / path.lstrip("/")).resolve()
        if candidate.parent == STATIC_DIR.resolve() and candidate.is_file():
            self._serve_file(candidate)
            return

        self._send_json({"error": f"Unknown path: {path}"}, status=404)

    def do_POST(self) -> None:
        path = urlparse(self.path).path
        if path not in ("/api/analyze", "/api/extract-pdf", "/api/analyze-pdf"):
            self._send_json({"error": "Endpoint not found"}, status=404)
            return

        try:
            length = int(self.headers.get("Content-Length", "0"))
            if length > MAX_UPLOAD_BYTES:
                self._send_json({"error": "File is too large (max 10 MB PDF)."}, status=413)
                return
            raw_body = self.rfile.read(length).decode("utf-8") if length > 0 else "{}"
            data = json.loads(raw_body)
        except (ValueError, UnicodeDecodeError):
            self._send_json({"error": "Invalid JSON request body."}, status=400)
            return

        if path in ("/api/extract-pdf", "/api/analyze-pdf"):
            filename = str(data.get("filename", "resume.pdf"))
            file_b64 = str(data.get("file_base64", ""))
            if not file_b64:
                self._send_json({"error": "No PDF file data received."}, status=400)
                return
            try:
                if "," in file_b64 and file_b64.startswith("data:"):
                    file_b64 = file_b64.split(",", 1)[1]
                pdf_bytes = base64.b64decode(file_b64)
                extracted = extract_pdf_text(pdf_bytes)
            except Exception as exc:
                self._send_json({"error": str(exc)}, status=400)
                return

            if path == "/api/extract-pdf":
                self._send_json(
                    {
                        "filename": filename,
                        "text": extracted["text"],
                        "pages": extracted["pages"],
                        "parser": extracted["parser"],
                        "chars": len(str(extracted["text"])),
                    }
                )
                return

            # /api/analyze-pdf
            resume_text = str(extracted["text"])
            jd_text = str(data.get("jd_text", ""))
            job_role = str(data.get("job_role", ""))
            company_name = str(data.get("company_name", ""))
            result = analyze_resume(resume_text, jd_text, job_role=job_role, company_name=company_name)
            if "error" in result:
                self._send_json(result, status=400)
                return
            result["extracted_text"] = resume_text
            result["pdf_info"] = {
                "filename": filename,
                "pages": extracted["pages"],
                "parser": extracted["parser"],
                "chars": len(resume_text),
            }
            self._send_json(result, status=200)
            return

        resume_text = str(data.get("resume_text", ""))
        jd_text = str(data.get("jd_text", ""))
        job_role = str(data.get("job_role", ""))
        company_name = str(data.get("company_name", ""))
        result = analyze_resume(resume_text, jd_text, job_role=job_role, company_name=company_name)
        status = 400 if "error" in result else 200
        self._send_json(result, status=status)


def create_server(host: str = "127.0.0.1", start_port: int = 5000) -> Tuple[ThreadingHTTPServer, int]:
    """Bind to the first available port starting at 5000."""
    for port in range(start_port, start_port + 11):
        try:
            server = ThreadingHTTPServer((host, port), ATSRequestHandler)
            return server, port
        except OSError:
            continue
    raise RuntimeError(f"Could not bind to any port from {start_port} to {start_port + 10}.")


def main() -> None:
    env_port = os.environ.get("PORT")
    if env_port:
        port = int(env_port)
        server = ThreadingHTTPServer(("0.0.0.0", port), ATSRequestHandler)
        print(f"SmartATS running on 0.0.0.0:{port}")
    else:
        server, port = create_server()
        url = f"http://127.0.0.1:{port}"
        print("=" * 56)
        print("  SmartATS — Resume Keyword & ATS Score Checker")
        print(f"  Running at: {url}")
        print("  Keep this window OPEN. Press Ctrl+C to stop.")
        print("=" * 56)
        # Open browser automatically only in local mode
        threading.Timer(0.8, lambda: webbrowser.open(url)).start()

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopping SmartATS server...")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
