#!/usr/bin/env python3
"""Record agent task start/end timestamps and duration (in seconds) to docs/time.json.

Before each write (start/finish), checks docs/config.json's `time_update` field:
if it is not today's date (YYYY-MM-DD), archives completed historical tasks from
docs/time.json into docs/time/YYYY-MM-DD.json and updates `time_update`.
"""

from __future__ import annotations

import argparse
import json
import os
import secrets
import sys
import tempfile
from datetime import datetime
from pathlib import Path

# Resolve repository root: .agents/skills/task-time-tracker/scripts/record_time.py
REPO_ROOT = Path(__file__).resolve().parents[4]
DOCS_DIR = REPO_ROOT / "docs"
TIME_FILE = DOCS_DIR / "time.json"
TIME_ARCHIVE_DIR = DOCS_DIR / "time"
CONFIG_FILE = DOCS_DIR / "config.json"


def now_local() -> datetime:
    return datetime.now().astimezone()


def today_str() -> str:
    return now_local().strftime("%Y-%m-%d")


def atomic_write_json(path: Path, data: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    payload = json.dumps(data, ensure_ascii=False, indent=2) + "\n"
    fd, tmp_path = tempfile.mkstemp(prefix=f"{path.stem}_", suffix=".tmp", dir=str(path.parent))
    try:
        with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as f:
            f.write(payload)
        os.replace(tmp_path, path)
    except Exception:
        if os.path.exists(tmp_path):
            os.unlink(tmp_path)
        raise


def load_json_file(path: Path, default: dict) -> dict:
    if not path.exists():
        return default
    raw = path.read_text(encoding="utf-8").strip()
    if not raw:
        return default
    data = json.loads(raw)
    if not isinstance(data, dict):
        raise ValueError(f"Invalid JSON object in {path}")
    return data


def load_time_file(path: Path) -> dict:
    data = load_json_file(path, {"project": REPO_ROOT.name, "version": "1.0", "tasks": []})
    if not isinstance(data.get("tasks"), list):
        raise ValueError(f"Invalid format in {path}: expected object with 'tasks' array.")
    return data


def load_config() -> dict:
    return load_json_file(CONFIG_FILE, {})


def extract_task_date(task: dict, fallback_date: str) -> str:
    start_time = task.get("start_time")
    if isinstance(start_time, str) and len(start_time) >= 10:
        return start_time[:10]
    return fallback_date


def merge_tasks(existing: list[dict], incoming: list[dict]) -> list[dict]:
    seen_ids = {t.get("id") for t in existing if t.get("id")}
    merged = list(existing)
    for task in incoming:
        tid = task.get("id")
        if tid and tid in seen_ids:
            continue
        merged.append(task)
        if tid:
            seen_ids.add(tid)
    merged.sort(key=lambda t: str(t.get("start_time") or ""))
    return merged


def archive_if_needed(force: bool = False) -> dict:
    """Check docs/config.json `time_update`; archive prior-day completed tasks if outdated."""
    today = today_str()
    config = load_config()
    last_update = str(config.get("time_update") or "").strip()

    if not force and last_update == today:
        return {"archived": 0, "files": [], "time_update": today, "changed": False}

    data = load_time_file(TIME_FILE)
    tasks = data.get("tasks", [])
    fallback_date = last_update if len(last_update) == 10 else today

    keep: list[dict] = []
    buckets: dict[str, list[dict]] = {}

    for task in tasks:
        task_date = extract_task_date(task, fallback_date)
        status = task.get("status")
        # Keep today's tasks and any still-running task in docs/time.json.
        if task_date == today or status == "in_progress":
            keep.append(task)
        else:
            buckets.setdefault(task_date, []).append(task)

    written_files: list[str] = []
    archived_count = 0
    for date_key, bucket_tasks in sorted(buckets.items()):
        archive_path = TIME_ARCHIVE_DIR / f"{date_key}.json"
        archive_data = load_time_file(archive_path)
        archive_data["project"] = data.get("project", REPO_ROOT.name)
        archive_data["version"] = data.get("version", "1.0")
        archive_data["date"] = date_key
        archive_data["tasks"] = merge_tasks(archive_data.get("tasks", []), bucket_tasks)
        atomic_write_json(archive_path, archive_data)
        written_files.append(archive_path.relative_to(REPO_ROOT).as_posix())
        archived_count += len(bucket_tasks)

    if buckets or not TIME_FILE.exists():
        data["tasks"] = keep
        atomic_write_json(TIME_FILE, data)

    config["time_update"] = today
    atomic_write_json(CONFIG_FILE, config)

    return {
        "archived": archived_count,
        "files": written_files,
        "time_update": today,
        "changed": True,
    }


def cmd_start(args: argparse.Namespace) -> int:
    archive_if_needed()
    data = load_time_file(TIME_FILE)
    started = now_local()
    task_id = f"{started.strftime('%Y%m%d-%H%M%S')}-{secrets.token_hex(2)}"
    entry = {
        "id": task_id,
        "task": args.task.strip(),
        "agent": args.agent.strip() or "main",
        "start_time": started.isoformat(timespec="seconds"),
        "end_time": None,
        "duration_seconds": None,
        "status": "in_progress",
        "summary": "",
    }
    data["tasks"].append(entry)
    atomic_write_json(TIME_FILE, data)
    print(task_id)
    return 0


def cmd_finish(args: argparse.Namespace) -> int:
    archive_if_needed()
    data = load_time_file(TIME_FILE)
    tasks = data["tasks"]
    target = None

    if args.id:
        for item in reversed(tasks):
            if item.get("id") == args.id:
                target = item
                break
        if target is None:
            print(f"Error: task id '{args.id}' not found in {TIME_FILE}", file=sys.stderr)
            return 1
    else:
        for item in reversed(tasks):
            if item.get("status") == "in_progress":
                target = item
                break
        if target is None:
            print(f"Error: no in_progress task found in {TIME_FILE}", file=sys.stderr)
            return 1

    finished = now_local()
    start_dt = datetime.fromisoformat(target["start_time"])
    if start_dt.tzinfo is None:
        start_dt = start_dt.astimezone()
    duration = max(0, int(round((finished - start_dt).total_seconds())))

    target["end_time"] = finished.isoformat(timespec="seconds")
    target["duration_seconds"] = duration
    target["status"] = "completed"
    if args.summary:
        target["summary"] = args.summary.strip()

    atomic_write_json(TIME_FILE, data)
    print(json.dumps(target, ensure_ascii=False))
    return 0


def cmd_archive(args: argparse.Namespace) -> int:
    result = archive_if_needed(force=args.force)
    print(json.dumps(result, ensure_ascii=False))
    return 0


def cmd_list(_args: argparse.Namespace) -> int:
    today_data = load_time_file(TIME_FILE)
    today_tasks = today_data.get("tasks", [])
    archive_files = sorted(TIME_ARCHIVE_DIR.glob("*.json")) if TIME_ARCHIVE_DIR.exists() else []
    archived_tasks: list[dict] = []
    for path in archive_files:
        try:
            archived_tasks = merge_tasks(archived_tasks, load_time_file(path).get("tasks", []))
        except (ValueError, json.JSONDecodeError):
            continue

    all_tasks = merge_tasks(archived_tasks, today_tasks)
    total = sum(t.get("duration_seconds") or 0 for t in all_tasks)
    today_total = sum(t.get("duration_seconds") or 0 for t in today_tasks)
    config = load_config()
    print(
        f"Project: {today_data.get('project', REPO_ROOT.name)} | "
        f"time_update: {config.get('time_update', '未设置')} | "
        f"Archives: {len(archive_files)} | "
        f"Today: {len(today_tasks)} ({today_total}s) | "
        f"All: {len(all_tasks)} ({total}s)"
    )
    for t in today_tasks:
        dur = f"{t['duration_seconds']}s" if t.get("duration_seconds") is not None else "running"
        print(f"  - [{t.get('status')}] {t.get('id')} | {t.get('task')} ({t.get('agent')}) | {dur}")
    return 0


def main() -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    if hasattr(sys.stderr, "reconfigure"):
        sys.stderr.reconfigure(encoding="utf-8")

    parser = argparse.ArgumentParser(description="Track agent task time in docs/time.json")
    sub = parser.add_subparsers(dest="command", required=True)

    p_start = sub.add_parser("start", help="Record task start time")
    p_start.add_argument("--task", required=True, help="Brief task description")
    p_start.add_argument("--agent", default="main", help="Agent name (default: main)")
    p_start.set_defaults(func=cmd_start)

    p_finish = sub.add_parser("finish", help="Record task completion time and duration in seconds")
    p_finish.add_argument("--id", default="", help="Task ID returned by 'start' (defaults to latest in_progress)")
    p_finish.add_argument("--summary", default="", help="Optional completion summary")
    p_finish.set_defaults(func=cmd_finish)

    p_archive = sub.add_parser("archive", help="Archive prior-day completed tasks to docs/time/YYYY-MM-DD.json")
    p_archive.add_argument("--force", action="store_true", help="Run archive check even if time_update is today")
    p_archive.set_defaults(func=cmd_archive)

    p_list = sub.add_parser("list", help="Print recorded tasks and total seconds")
    p_list.set_defaults(func=cmd_list)

    args = parser.parse_args()
    return args.func(args)


if __name__ == "__main__":
    raise SystemExit(main())
