"""Single-user loopback server. Only built assets and named learning operations are exposed."""

import json
import logging
import mimetypes
import re
import sqlite3
from contextlib import closing
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from . import assistant, storage, study
from .bank import Problem

DIST = Path(__file__).resolve().parents[1] / "frontend" / "dist"
MAX_BODY = 6 * 1024 * 1024


class Handler(BaseHTTPRequestHandler):
    timeout = 10

    def log_message(self, *args):
        pass

    def send(self, code, body, kind="application/json; charset=utf-8"):
        self.send_response(code)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header(
            "Content-Security-Policy",
            "default-src 'self'; style-src 'self' 'unsafe-inline'; "
            "img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
        )
        self.end_headers()
        self.wfile.write(body)

    def trusted(self):
        host = self.headers.get("Host")
        port = self.server.server_port
        return (
            host in {f"127.0.0.1:{port}", f"localhost:{port}"}
            and self.headers.get("Origin", f"http://{host}") == f"http://{host}"
        )

    def do_GET(self):
        if not self.trusted():
            return self.send(403, b"{}")
        path = self.path.partition("?")[0]
        if not re.fullmatch(
            r"/(?:index\.html|licenses\.md|assets/[\w.-]+\.(?:js|css))?", path
        ):
            return self.send(404, b"{}")
        target = DIST / (path.strip("/") or "index.html")
        if not target.is_file() or not target.resolve().is_relative_to(DIST):
            return self.send(404, b"{}")
        kind = {".js": "text/javascript", ".css": "text/css", ".md": "text/plain"}.get(
            target.suffix, mimetypes.guess_type(target.name)[0] or "text/html"
        )
        self.send(200, target.read_bytes(), kind + "; charset=utf-8")

    def do_POST(self):
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if not 0 < length <= MAX_BODY:
                raise Problem("请求过大，请拆分导入")
            raw = self.rfile.read(length)
            if not self.trusted() or self.headers.get("X-FlowLaw") != "1":
                return self.send(403, b"{}")
            if (
                self.headers.get_content_type() != "application/json"
                or not self.path.startswith("/api/")
            ):
                return self.send(400, b"{}")
            data = json.loads(raw)
            op = self.path[5:]
            with closing(storage.connect(self.server.db_path)) as db:
                result = study.handle(db, "open" if op == "ask" else op, data)
            if op == "ask":
                result = assistant.ask(result["item"], data.get("question"))
            elif op == "home":
                result["provider"] = assistant.provider()
            self.send(200, json.dumps(result).encode())
        except Problem as exc:
            self.send(400, json.dumps({"error": str(exc)}).encode())
        except (ValueError, RecursionError):
            self.send(400, b"{}")
        except (BrokenPipeError, ConnectionResetError):
            return
        except (sqlite3.Error, OSError) as exc:
            logging.getLogger(__name__).error("request failed (%s)", type(exc).__name__)
            self.send(500, b"{}")


def create(path, port):
    with closing(storage.connect(path)) as db:
        storage.initialize(db)
    return LocalServer(path, port)


class LocalServer(ThreadingHTTPServer):
    def __init__(self, path, port):
        self.db_path = path
        super().__init__(("127.0.0.1", port), Handler)
