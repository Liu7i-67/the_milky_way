# 项目级 Agent 约束（the_milky_way）

本文件对 `the_milky_way` 仓库内**每一次 Agent 任务派发**始终生效（仅限当前项目，非全局）。

## 强制要求：任务工时记录

每次接收并开始执行一个任务时，**必须**激活并遵循项目技能 [task-time-tracker](.agents/skills/task-time-tracker/SKILL.md)，在 [docs/time.json](docs/time.json) 中记录任务的：

1. **开始时间** (`start_time`，ISO 8601 格式，含本地时区)
2. **完成时间** (`end_time`，ISO 8601 格式，含本地时区)
3. **耗时（秒）** (`duration_seconds`，数值类型，精确到秒或两位小数)

### 执行流程

- **任务开始时**（收到任务、开始动手前）：
  ```powershell
  python .agents/skills/task-time-tracker/scripts/record_time.py start --task "<简短任务名称>" --agent "<agent名称>"
  ```
  记住脚本输出的 `id`（例如 `20261221-113600-a1b2`）。
- **任务完成时**（向用户输出最终答复前）：
  ```powershell
  python .agents/skills/task-time-tracker/scripts/record_time.py finish --id "<id>" --summary "<可选备注>"
  ```
  若未保存 `id`，可省略 `--id`，脚本会自动结束最近一条 `in_progress` 记录。

### 约束细则

- 不得跳过记录，也不得伪造或手动心算耗时；一律通过上述脚本读写 `docs/time.json`。
- 子任务/子 Agent 若被独立派发执行实质性工作，同样需传入对应的 `--agent` 名称分别记录。
- 严禁删除或覆盖 `docs/time.json` 中已有的历史任务记录。
