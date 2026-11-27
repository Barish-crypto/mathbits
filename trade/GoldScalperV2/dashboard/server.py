"""Local dashboard for GOLD SCALPER V2. Run: python dashboard/server.py"""
import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from status import build_status

ROOT = Path(__file__).resolve().parent
HOST = "127.0.0.1"
PORT = 8780


class Handler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        return

    def _send(self, code, body, content_type):
        data = body if isinstance(body, bytes) else body.encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if self.path.startswith("/api/status"):
            self._send(200, json.dumps(build_status()), "application/json; charset=utf-8")
            return
        page = ROOT / "index.html"
        if self.path in ("/", "/index.html") and page.is_file():
            self._send(200, page.read_bytes(), "text/html; charset=utf-8")
            return
        self._send(404, "Not found", "text/plain; charset=utf-8")


def main():
    server = ThreadingHTTPServer((HOST, PORT), Handler)
    print(f"http://{HOST}:{PORT}")
    server.serve_forever()


if __name__ == "__main__":
    main()
