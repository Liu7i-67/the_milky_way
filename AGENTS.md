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

## 强制要求：数据库实体中文字段注释

在 `backend` 中新增或修改 TypeORM 实体（`backend/src/database/entities/*.entity.ts`）时，**必须**为实体类本身以及**每一个字段**（包括主键、业务列、外键列、时间戳列及关联关系字段）编写清晰的中文 JSDoc 注释（`/** ... */`），明确说明该字段的业务含义与作用。

### 约束细则

- 实体类上方应写明对应的数据库表名与整体业务用途。
- 每个字段上方必须使用中文 `/** ... */` 注释说明用途；枚举、状态、默认值、可空含义、唯一约束或特殊存储格式（如哈希、JSON 结构、UTC 时间等）需在注释中补充说明。
- 关联关系字段需说明关联对象及级联语义（如 `ON DELETE CASCADE` / `SET NULL`）。
- 不允许生成无注释或仅用英文单词重复字段名的实体字段。

## 强制要求：注释优先使用简体中文

在本仓库所有代码、配置文件、环境变量模板（如 `backend/.env.example`）、脚本及配置说明中编写注释时，**必须**优先使用清晰、准确的**简体中文**。

### 约束细则

- 行内注释、块注释、JSDoc 注释、配置文件注释（`.env.example`、`docker-compose.yml` 等）均应优先使用简体中文。
- 专有名词、技术标识符、环境变量名、类型名、命令示例、协议/标准名及库 API 名称（如 `JWT_SECRET`、`CORS`、`UUID`、`UTC`、`ON DELETE CASCADE`、`openssl rand -base64 48`）可保留英文原文，其余说明性文字统一使用简体中文。
- 修改或新增文件时，顺带将涉及区域的纯英文说明性注释改为简体中文，避免中英文说明混杂。

## 强制要求：前端选择框搜索匹配展示名称

在 `frontend` 中新增或修改任何可搜索的选择框（Ant Design `<Select>`，尤其是 `mode="multiple"`、`mode="tags"` 或开启 `showSearch` 的选择器）时，**必须**配置按**展示名称（`label`）**进行搜索过滤，严禁默认按 `value`/ID（如 UUID 或枚举编码）过滤导致中文名称无法搜索。

### 约束细则

- 所有支持搜索的 `<Select>` 必须显式设置 `optionFilterProp="label"`；若 `label` 为复杂 ReactNode 而非纯字符串，则必须提供自定义 `filterOption` 对可读展示文本进行大小写不敏感匹配。
- 下拉选项使用 `options={[{ value, label }]}` 结构时，`label` 应为清晰的中文展示名称。
- 修改或新增表单/筛选选择框时，必须自检在输入中文展示名称关键词时能够准确命中目标选项。

## 强制要求：前端少选项固定选择器平铺展示

在 `frontend` 中新增或修改任何选择器时，**对于选项数量固定且总数不超过 6 个（`<= 6`）的选择器，必须直接平铺展示所有选项**（例如使用 Ant Design `Radio.Group` / 分段按钮 `Segmented` / 标签按钮组等），避免使用下拉 `<Select>` 隐藏选项增加点击成本。

### 约束细则

- 单选场景优先使用 `Radio.Group`（如 `optionType="button"`）或 `Segmented` / 按钮组平铺；多选场景可使用 `Checkbox.Group` 或可切换标签（Tag/Button）组平铺。
- 选项动态加载、数量不固定或总数超过 6 个（`> 6`）时，继续使用 `<Select>`，并遵循「前端选择框搜索匹配展示名称」规则。
- 若因极窄空间或用户明确指定需使用下拉框，应按具体需求说明执行。

## 强制要求：APP 端筛选条件默认收进抽屉

在 `app`（Flutter 移动端）中新增或修改任何包含筛选/搜索条件的业务页面时，**无特殊要求情况下，必须将全部筛选项（包括关键字搜索框、下拉选择、状态/作用域/日期范围等）统一收进侧边抽屉（`endDrawer`）**，严禁在列表顶部常驻平铺筛选卡片挤占手机端可视区域。

### 约束细则

- 页面 `AppBar` 右侧提供筛选按钮（`Icons.filter_list_rounded`），并在存在生效筛选条件时显示高亮角标/圆点提示。
- 抽屉内提供「重置」与「应用筛选」操作按钮，确认后关闭抽屉并刷新列表；列表主体尽可能占满屏幕可视高度。
- 若存在极少数明确需要常驻展示的筛选控件（如用户明确要求或日历页顶部切月），应按需求说明执行。
