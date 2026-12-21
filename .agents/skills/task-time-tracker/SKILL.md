---
name: task-time-tracker
description: >-
  Records start time, completion time, and elapsed duration in seconds to
  docs/time.json for every agent task dispatched in the_milky_way. Always
  activate at the start and end of every task in this repository.
---

# Task Time Tracker（项目任务工时记录）

本技能**仅对 `the_milky_way` 项目生效**，用于在每次 Agent 任务派发时自动记录工时至 `docs/time.json`。

## 数据格式 (`docs/time.json`)

```json
{
  "project": "the_milky_way",
  "version": "1.0",
  "tasks": [
    {
      "id": "20261221-113600-a1b2",
      "task": "新增任务工时记录技能与工时面板",
      "agent": "main",
      "start_time": "2026-12-21T11:36:00+08:00",
      "end_time": "2026-12-21T11:38:30+08:00",
      "duration_seconds": 150,
      "status": "completed",
      "summary": "完成 AGENTS.md、task-time-tracker 技能及 script/time 工时面板"
    }
  ]
}
```

字段说明：
- `id`: 任务唯一标识（脚本自动生成）
- `task`: 任务简短描述
- `agent`: 执行该任务的 Agent 标识（默认 `main`）
- `start_time`: 开始时间（ISO 8601，含本地时区）
- `end_time`: 完成时间（ISO 8601，含本地时区；进行中为 `null`）
- `duration_seconds`: 任务耗时，转换为**秒**保存（数值；进行中为 `null`）
- `status`: `in_progress` 或 `completed`
- `summary`: 可选的任务完成备注

## 操作步骤

1. **任务开始时**运行：
   ```powershell
   python .agents/skills/task-time-tracker/scripts/record_time.py start --task "<任务名称>" --agent "<agent名称>"
   ```
   记录命令返回的任务 `id`。

2. **任务完成时**运行：
   ```powershell
   python .agents/skills/task-time-tracker/scripts/record_time.py finish --id "<id>" --summary "<可选备注>"
   ```
   脚本会自动写入当前 `end_time` 并计算 `duration_seconds`（秒）。

3. **校验**（可选）：
   ```powershell
   python .agents/skills/task-time-tracker/scripts/record_time.py list
   ```
   确认记录已成功持久化到 `docs/time.json`。

## 注意事项

- 脚本使用原子写（临时文件 + `os.replace`），避免并发或异常中断损坏 `docs/time.json`。
- 如需查看项目累计工时，可启动 `script/time/` 下的工时面板：
  ```powershell
  python script/time/server.py
  ```
  或双击运行 `script/time/start.bat`。
