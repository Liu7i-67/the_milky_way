#!/usr/bin/env python3
"""Local HTTP server for the_milky_way task time dashboard."""

from __future__ import annotations

import argparse
import json
import socket
import sys
import threading
import webbrowser
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
REPO_ROOT = BASE_DIR.parents[1]
TIME_FILE = REPO_ROOT / "docs" / "time.json"
INDEX_FILE = BASE_DIR / "index.html"


def read_time_payload() -> tuple[int, dict]:
    if not TIME_FILE.exists():
        return HTTPStatus.OK, {
            "project": REPO_ROOT.name,
            "version": "1.0",
            "tasks": [],
            "_warning": f"未找到 {TIME_FILE.relative_to(REPO_ROOT).as_posix()}，当前为空数据。",
        }
    try:
        raw = TIME_FILE.read_text(encoding="utf-8").strip()
        if not raw:
            return HTTPStatus.OK, {"project": REPO_ROOT.name, "version": "1.0", "tasks": []}
        data = json.loads(raw)
        if not isinstance(data, dict) or not isinstance(data.get("tasks"), list):
            return HTTPStatus.BAD_REQUEST, {
                "error": "docs/time.json 格式无效：根节点必须是包含 tasks 数组的对象。"
            }
        data["_source"] = TIME_FILE.relative_to(REPO_ROOT).as_posix()
        return HTTPStatus.OK, data
    except json.JSONDecodeError as exc:
        return HTTPStatus.INTERNAL_SERVER_ERROR, {
            "error": f"docs/time.json JSON 解析失败：{exc}"
        }
    except OSError as exc:
        return HTTPStatus.INTERNAL_SERVER_ERROR, {
            "error": f"读取 docs/time.json 失败：{exc}"
        }


class TimeDashboardHandler(BaseHTTPRequestHandler):
    def log_message(self, format: str, *args) -> None:  # noqa: A002
        # Keep console output clean; only log errors or API requests if needed.
        return

    def _send_bytes(self, status: int, content: bytes, content_type: str) -> None:
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(content)))
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate")
        self.end_headers()
        self.wfile.write(content)

    def do_GET(self) -> None:  # noqa: N802
        path = self.path.split("?", 1)[0]
        if path in ("/", "/index.html"):
            if not INDEX_FILE.exists():
                self._send_bytes(
                    HTTPStatus.NOT_FOUND,
                    "index.html not found".encode("utf-8"),
                    "text/plain; charset=utf-8",
                )
                return
            self._send_bytes(
                HTTPStatus.OK,
                INDEX_FILE.read_bytes(),
                "text/html; charset=utf-8",
            )
            return

        if path == "/api/time":
            status, payload = read_time_payload()
            body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
            self._send_bytes(status, body, "application/json; charset=utf-8")
            return

        if path == "/api/health":
            body = json.dumps({"ok": True}).encode("utf-8")
            self._send_bytes(HTTPStatus.OK, body, "application/json; charset=utf-8")
            return

        self._send_bytes(
            HTTPStatus.NOT_FOUND,
            b'{"error":"Not Found"}',
            "application/json; charset=utf-8",
        )


def find_available_port(host: str, preferred_port: int, tries: int = 20) -> int:
    for offset in range(tries):
        port = preferred_port + offset
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            try:
                s.bind((host, port))
                return port
            except OSError:
                continue
    raise RuntimeError(f"无法找到可用端口（从 {preferred_port} 开始尝试了 {tries} 个端口）。")


def main() -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    if hasattr(sys.stderr, "reconfigure"):
        sys.stderr.reconfigure(encoding="utf-8")

    parser = argparse.ArgumentParser(description="Start the_milky_way task time dashboard")
    parser.add_argument("--host", default="127.0.0.1", help="Bind host (default: 127.0.0.1)")
    parser.add_argument("--port", type=int, default=8765, help="Preferred port (default: 8765)")
    parser.add_argument("--no-open", action="store_true", help="Do not open browser automatically")
    args = parser.parse_args()

    port = find_available_port(args.host, args.port)
    url = f"http://{args.host}:{port}"
    server = ThreadingHTTPServer((args.host, port), TimeDashboardHandler)

    print(f"the_milky_way 工时面板已启动: {url}")
    print(f"数据来源: {TIME_FILE}")
    print("按 Ctrl+C 停止服务。")

    if not args.no_open:
        threading.Timer(0.4, lambda: webbrowser.open(url)).start()

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n正在关闭工时面板...")
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
