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
DOCS_DIR = REPO_ROOT / "docs"
TIME_FILE = DOCS_DIR / "time.json"
TIME_ARCHIVE_DIR = DOCS_DIR / "time"
CONFIG_FILE = DOCS_DIR / "config.json"
INDEX_FILE = BASE_DIR / "index.html"


def _load_json_tasks(path: Path) -> tuple[dict, list[dict]]:
    raw = path.read_text(encoding="utf-8").strip()
    if not raw:
        return {}, []
    data = json.loads(raw)
    if not isinstance(data, dict) or not isinstance(data.get("tasks"), list):
        raise ValueError(f"{path.relative_to(REPO_ROOT).as_posix()} 格式无效：根节点必须是包含 tasks 数组的对象。")
    return data, data["tasks"]


def read_time_payload() -> tuple[int, dict]:
    project_name = REPO_ROOT.name
    version = "1.0"
    merged_tasks: list[dict] = []
    seen_ids: set[str] = set()
    warnings: list[str] = []
    archive_files = sorted(TIME_ARCHIVE_DIR.glob("*.json")) if TIME_ARCHIVE_DIR.exists() else []

    def append_tasks(items: list[dict]) -> None:
        for task in items:
            if not isinstance(task, dict):
                continue
            tid = task.get("id")
            if isinstance(tid, str) and tid:
                if tid in seen_ids:
                    continue
                seen_ids.add(tid)
            merged_tasks.append(task)

    for archive_path in archive_files:
        try:
            data, tasks = _load_json_tasks(archive_path)
            if data.get("project"):
                project_name = data["project"]
            append_tasks(tasks)
        except (json.JSONDecodeError, ValueError, OSError) as exc:
            warnings.append(f"跳过损坏的归档文件 {archive_path.name}：{exc}")

    if TIME_FILE.exists():
        try:
            data, tasks = _load_json_tasks(TIME_FILE)
            project_name = data.get("project", project_name)
            version = data.get("version", version)
            append_tasks(tasks)
        except json.JSONDecodeError as exc:
            return HTTPStatus.INTERNAL_SERVER_ERROR, {
                "error": f"docs/time.json JSON 解析失败：{exc}"
            }
        except ValueError as exc:
            return HTTPStatus.BAD_REQUEST, {"error": str(exc)}
        except OSError as exc:
            return HTTPStatus.INTERNAL_SERVER_ERROR, {
                "error": f"读取 docs/time.json 失败：{exc}"
            }
    elif not archive_files:
        warnings.append(f"未找到 {TIME_FILE.relative_to(REPO_ROOT).as_posix()}，当前为空数据。")

    merged_tasks.sort(key=lambda t: str(t.get("start_time") or ""))

    time_update = ""
    if CONFIG_FILE.exists():
        try:
            cfg = json.loads(CONFIG_FILE.read_text(encoding="utf-8").strip() or "{}")
            if isinstance(cfg, dict):
                time_update = str(cfg.get("time_update") or "")
        except (json.JSONDecodeError, OSError):
            pass

    source_label = "docs/time.json"
    if archive_files:
        source_label = f"docs/time.json + docs/time/*.json（{len(archive_files)} 个历史归档）"

    payload: dict = {
        "project": project_name,
        "version": version,
        "tasks": merged_tasks,
        "_source": source_label,
        "_archive_count": len(archive_files),
        "_time_update": time_update,
    }
    if warnings:
        payload["_warning"] = "；".join(warnings)
    return HTTPStatus.OK, payload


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
