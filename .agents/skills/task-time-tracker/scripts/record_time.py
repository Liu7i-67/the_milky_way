#!/usr/bin/env python3
"""Record agent task start/end timestamps and duration (in seconds) to docs/time.json."""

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
TIME_FILE = REPO_ROOT / "docs" / "time.json"


def now_local() -> datetime:
    return datetime.now().astimezone()


def load_data() -> dict:
    if not TIME_FILE.exists():
        return {"project": REPO_ROOT.name, "version": "1.0", "tasks": []}
    raw = TIME_FILE.read_text(encoding="utf-8").strip()
    if not raw:
        return {"project": REPO_ROOT.name, "version": "1.0", "tasks": []}
    data = json.loads(raw)
    if not isinstance(data, dict) or not isinstance(data.get("tasks"), list):
        raise ValueError(f"Invalid format in {TIME_FILE}: expected object with 'tasks' array.")
    return data


def save_data(data: dict) -> None:
    TIME_FILE.parent.mkdir(parents=True, exist_ok=True)
    payload = json.dumps(data, ensure_ascii=False, indent=2) + "\n"
    fd, tmp_path = tempfile.mkstemp(prefix="time_", suffix=".tmp", dir=str(TIME_FILE.parent))
    try:
        with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as f:
            f.write(payload)
        os.replace(tmp_path, TIME_FILE)
    except Exception:
        if os.path.exists(tmp_path):
            os.unlink(tmp_path)
        raise


def cmd_start(args: argparse.Namespace) -> int:
    data = load_data()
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
    save_data(data)
    print(task_id)
    return 0


def cmd_finish(args: argparse.Namespace) -> int:
    data = load_data()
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

    save_data(data)
    print(json.dumps(target, ensure_ascii=False))
    return 0


def cmd_list(_args: argparse.Namespace) -> int:
    data = load_data()
    tasks = data.get("tasks", [])
    total = sum(t.get("duration_seconds") or 0 for t in tasks)
    print(f"Project: {data.get('project', REPO_ROOT.name)} | Tasks: {len(tasks)} | Total: {total}s")
    for t in tasks:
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

    p_list = sub.add_parser("list", help="Print recorded tasks and total seconds")
    p_list.set_defaults(func=cmd_list)

    args = parser.parse_args()
    return args.func(args)


if __name__ == "__main__":
    raise SystemExit(main())
