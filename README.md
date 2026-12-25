# 2026 个人合订本：钱、Agent 与手

> **机器留痕，人来署名。**

这是一个下载后即可在自己电脑上生成个人年终总结的本地网页工作台。它把年度账单、AI Agent 工作记录、Git / GitHub 记录和本人手动补录整理成 **4 幕 12 张双面票卡**：

- **正面**：几何符号、关键读数，以及由你修改或亲自写的一句话。
- **背面**：图例、公式与分母、核心指标读数、数据覆盖、未接入来源、排除项、边界与证据编号。
- **三种标签**：`原始记录`（机器直接统计）、`候选关联`（机器线索，未经确认不算定论）、`我的补录`（你写下的记忆与判断）。

所有解析、计算、编辑和导出都在当前浏览器标签页的内存里完成：不上传数据、不调用外部 LLM、不加载远程字体或统计脚本，**不使用 `localStorage` / `IndexedDB` 等浏览器持久化存储**。刷新或关闭页面即清空内存，唯一正式的保存与恢复方式是**导出项目 JSON → 重新导入项目 JSON**。

机器不替你写人生意义：共现不等于因果；没有数据不等于“低谷”；金额、时间和隐私档位都由你核对后再分享。

---

## 目录

- [1. 环境要求与快速启动](#1-环境要求与快速启动)
- [2. 界面地图与从导入到导出的完整流程](#2-界面地图与从导入到导出的完整流程)
- [3. 常用命令、生产构建与测试](#3-常用命令生产构建与测试)
- [4. 样例文件清单](#4-样例文件清单)
- [5. 数据格式与字段参考](#5-数据格式与字段参考)
- [6. 隐私边界与公开分享检查清单](#6-隐私边界与公开分享检查清单)
- [7. 目录结构](#7-目录结构)
- [8. 故障排查](#8-故障排查)
- [9. 口径与设计边界](#9-口径与设计边界)

---

## 1. 环境要求与快速启动

### 环境要求

- **Node.js `20.19+` 或 `22.12+`**（建议直接使用较新的 22 LTS 或更新 LTS；先运行 `node -v` 确认版本）。
- npm（随 Node.js 自带）。不需要 Python、数据库、后端服务、Docker 或任何 API Key。

如果 `node -v` 低于上述版本，请先升级 Node.js（Windows 可运行官方 LTS 安装包，或用 nvm-windows / fnm 切换），然后重新打开终端。

### 下载并启动开发服务器

方式一：下载源码压缩包（ZIP）。解压后在该目录打开终端：

```bash
cd 你的解压目录
npm install
npm run dev
```

方式二：使用 Git。

```bash
git clone <仓库地址>
cd <项目目录>
npm install
npm run dev
```

启动后终端会打印访问地址。本项目的 `dev` 脚本与 Vite 配置都绑定本机回环地址 `127.0.0.1`，默认是 **`http://127.0.0.1:5173`**（端口被占用时会顺延到 `5174` 等，**以终端实际输出为准**）。用较新的 Chrome / Edge / Firefox / Safari 打开。

> - 请只在本人电脑上使用，不要把开发服务器或 `vite preview` 暴露到公网。
> - 不要把本人的真实账单、Agent 日志或项目 JSON 放进 `public/` 目录：`public/` 下的所有文件会被 Vite 原样复制进 `dist/` 并提供公开下载。仓库自带的 `public/samples/` 全部是虚构数据，可以放心留在里面。
> - 第一次启动看到的是**首页（Landing Page）**，不是已经载入数据的卡片工作台。首页下方的「四幕十二卡 · 票面预览目录」只是用虚构样本画出的静态预览，需要你点击入口按钮后才会真正进入工作台。

---

## 2. 界面地图与从导入到导出的完整流程

### 2.1 首页、左侧主导航与顶栏

首页有三个入口卡片：

| 入口卡片标题 | 操作控件与按钮（原文） | 结果 |
|---|---|---|
| **加载虚构演示年结** | 按钮「**加载虚构演示进入工作台**」 | 载入 `createFictionalSampleYearbook()`，进入工作台「四幕十二卡目录」 |
| **新建空白年结** | 数字输入框「统计年份」（默认 `2026`，范围 1900–2200 整数）+ 按钮「**新建空白年结**」 | 调用 `createEmptyYearbook(年份)` 创建空白真实年结（`isFictionalDemo: false`），进入「数据工作台」 |
| **导入项目 JSON** | 文件选择框标签「选择本地项目 JSON 文件（仅本地读取）」 | 本地读取并严格校验项目 JSON，整份恢复后进入「四幕十二卡目录」 |

如果已经进入过工作台，点顶栏「**返回首页 / 切换数据源**」回到首页时，内存中的数据与未导出修改仍然保留；首页会出现恢复横幅和「**继续当前年结**」按钮。若存在未导出修改，横幅会提示“你有一份尚未导出的内存年结，修改仍保留”。

进入工作台后，界面由左侧五个主导航按钮和顶栏组成：

| 区域 | 按钮或标识（原文） | 功能 |
|---|---|---|
| 左侧主导航 | `四幕十二卡目录` | 按四幕浏览 12 张卡的就绪状态、隐私档位和隐藏状态；可直接隐藏 / 恢复卡片或点「编辑双面卡」进入编辑 |
| 左侧主导航 | `卡片预览与编辑` | 翻看正背面、键盘左右键切卡；右侧编辑本人正文、隐私档位、隐藏状态或重置覆盖 |
| 左侧主导航 | `数据工作台` | 改标题 / 年份 / 时区与归因参数；导入项目 JSON（整体覆盖）或三类 CSV（增量合并）；查看来源覆盖统计 |
| 左侧主导航 | `手动补录与认领` | 四个子分区：十二个月记忆与暗卡、项目六态认领、跨源候选确认、小钱复议判词 |
| 左侧主导航 | `导出中心` | 选导出受众；导出 HTML、Markdown、项目 JSON、单卡 1080×1920 PNG、A5 打印 / PDF 与屏幕预览；看逐卡隐私检查表 |
| 顶栏右侧按钮 | 「**导出项目 JSON 备份**」 | 立即下载 `${year}-yearbook-project.json`，并把当前未导出标记清为已保存 |
| 顶栏右侧按钮 | 「**返回首页 / 切换数据源**」 | 返回首页但保留当前内存会话（可用「继续当前年结」回来） |
| 顶栏状态胶囊 | `仅内存处理 · 刷新即清空` | 固定提示，提醒数据不写入浏览器存储 |
| 顶栏状态胶囊 | `● 有未导出修改` / `○ 当前已保存或未修改` | 即内部 `dirty` 标记；编辑数据、CSV 新增合并或补录保存后变为 `●` |

### 2.2 第一步：选择起点

#### A. 先体验：加载虚构演示

- 在首页点「**加载虚构演示进入工作台**」。
- 或点「导入项目 JSON」入口的文件选择框，选择仓库里的 [`public/samples/yearbook-demo.json`](public/samples/yearbook-demo.json)。它与代码里的 `createFictionalSampleYearbook()` 同源。
- 进入后页面顶部会出现红框「**虚构演示数据**」横幅，导出的 HTML、Markdown、PNG 和 A5 封面也都会自动带上“虚构演示”标注。
- 当前演示包含：112 笔交易、303 条 Agent 事件、132 条 Git 提交、3 个订阅、2 件耐用品、6 个项目、12 条月度补录槽位（**9 个月已补录 + 3 月与 9 月两张 `self` 暗卡 + 6 月 1 个月跳过**）、9 条跨源关联和 12 条卡片正文覆盖（`card-01`–`card-12` 各一条 `userText`）。
- 演示刻意**未接入 `github_api`**（`gitPullRequests` 为 `[]`，该来源 `connected: false`），用来展示卡片背面的“未接入来源”与数据缺口。实测十二卡状态为：**11 张 `ready`（证据就绪）+ 第 09 卡 `degraded_cases`（徽标显示「样本不足」）**；第 09 卡正面读数明确写出“PR 数据未接入（PR 四桶待补录）”，不是生成失败。
- 演示 JSON 的 12 条覆盖都没有写 `privacy`，因此演示十二卡**默认全部是 `privacy: self`（私享）**。在「导出中心」直接选 `trusted` 或 `public` 时，普通卡片默认不会放行（详见 [2.6 导出中心](#26-第五步导出中心保存恢复受众投影与-5-种成品)）。

#### B. 正式使用：导入项目 JSON 或三类 CSV

**路径 1：导入完整项目 JSON（整体覆盖，可完整恢复人工修改）**

- 入口一（首页）：「导入项目 JSON」卡片中的文件选择框「选择本地项目 JSON 文件（仅本地读取）」。
- 入口二（工作台）：左侧「数据工作台」→「导入项目 JSON（整体覆盖）」面板 → 文件选择框「选择项目 JSON 文件（覆盖当前年结）」。
- 行为：先经 `importYearbookJson` 做完整 schema 校验，再整体替换当前内存里的全部数据与 `cardOverrides`（不是追加合并），导入后默认回到「四幕十二卡目录」。
- **当前有未导出修改（`dirty = true`）时**：不会立刻覆盖，而是弹出原生模态确认框（见 [2.7 原生确认弹窗](#27-未导出修改保护与原生确认框)）。
- **校验失败时**：原有数据不变。首页显示红框「导入未完成」，工作台显示红框「操作未完成」（含「关闭提示」按钮），列出中文错误原因；文件输入框会自动重置，修好文件后可直接重选同一个文件。

**路径 2：导入三类 CSV（增量追加合并）**

在左侧「**数据工作台**」找到「**三类 CSV 增量导入**」。三张面板各自独立，不要把不同种类的 CSV 混进同一个框：

| 面板标题 | 对应 CSV 与样例 | 必需表头列数 | 主操作按钮（原文） |
|---|---|---|---|
| `交易账单 CSV` | `transactions.csv`（样例见 [`public/samples/transactions.csv`](public/samples/transactions.csv)） | 8 列 | `解析并合并 交易账单 CSV` |
| `Agent 事件 CSV` | `agent-events.csv`（样例见 [`public/samples/agent-events.csv`](public/samples/agent-events.csv)） | 6 列 | `解析并合并 Agent 事件 CSV` |
| `Git 提交 CSV` | `commits.csv`（样例见 [`public/samples/commits.csv`](public/samples/commits.csv)） | 5 列 | `解析并合并 Git 提交 CSV` |

每张 CSV 面板都包含：

1. 「**下载空表头模板 CSV**」按钮：直接下载只含首行表头的 `transactions.csv` / `agent-events.csv` / `commits.csv`（列名与仓库 `templates/` 下的空模板一致；浏览器重复下载可能自动改名加 `(1)`，不影响表头）。也可展开「查看完整列名与格式规范」在页面上核对必需列和全部支持列。
2. 文件选择框（只接受 `.csv`）：选好后文件内容先读入该面板的草稿文本框，**此时还没有合并进数据**。
3. 文本框「或直接粘贴 CSV 文本（已选 …）」：你也可以不选文件，直接把 CSV 文本粘贴进来。
4. 「**解析并合并 …**」按钮：点击后才真正解析、校验并合并。面板下方会出现导入报告（成功为 `role="status"`，失败为 `role="alert"`）。

**正式使用时的演示隔离铁律（重要）**：如果当前 `data.isFictionalDemo === true`（即你正坐在虚构演示里），系统会**禁止把 CSV 合并进虚构数据**：面板顶部出现警告「当前是虚构演示年结，已阻止把真实 CSV 混入虚构记录。」，三个「解析并合并 …」按钮全部处于禁用状态，即使绕过禁用点击，底层函数也会再次拦截并返回 `path: demo` 的错误。必须先显式点击警告框里的按钮：

- 「**清除演示并转为真实年结（清空虚构记录）**」（在「数据工作台」的黄色警告框中）。
- 如果你当前在「四幕十二卡目录」，演示横幅里也有一个跳转按钮「**去清除演示并准备导入真实数据**」，点它会带你到「数据工作台」再点上面的清除按钮。

清除后的结果：保留当前 `year` 和 `timeZone`，清空全部虚构交易、Agent 事件、提交、订阅、物品、项目、记忆、关联、证据与卡片覆盖，五个来源恢复 `connected: false`，标题重置为 `${year} 个人合订本`，`isFictionalDemo` 变为 `false`，停留当前分区并显示提示「已清除全部虚构演示记录并转为空白真实年结……现在可以导入你的真实 CSV」。如果你在演示上已有未导出的修改（例如刚改过卡片正文），点击清除按钮会先弹出原生确认框让你先备份。

**CSV 合并的具体语义（`mergeCsvIntoData`）**：

- **增量合并，不覆盖旧行**：新记录追加在现有记录之后；凡 `id`（交易、Agent 事件）或 `sha`（提交）已经存在于当前项目里的行会被跳过，已有行不被修改。
- **CSV 文件内部的重复 ID / SHA 会直接报错**：解析器在进入合并前检查文件内重复，所以文件内部有重复 `id` / `sha` 时整份 CSV 失败，不会只挑几条进去。
- **0 条新增时不改数据**：例如 CSV 只有表头、或所有行都与现有 ID 重复时，报告显示 `ok` 和 `importedCount: 0`（“CSV 只有表头，没有可导入的数据行”或“全部与现有……重复，未新增记录”），`data` 不变，`dirty` 不变。
- **有新增行时**：更新对应来源 `connected: true`、时间覆盖范围和备注（累计条数、本次新增与跳过数），为记录引用的未知 `evidenceIds` 自动生成 `evidence` 条目（locator 为 `csv-import://<文件名>#<证据ID>`），立即重算卡片并标 `dirty = true`。
- **报告查看**：成功报告显示“本次解析通过 / 实际新增合并 / 与现有数据重复而跳过”三行数字，有跳过重复时可点开「查看跳过的重复 ID / SHA（N 个）」，点「收起报告」关闭报告框。失败报告显示“本次有 N 项校验错误，未写入任何记录。请修正后重试。”并列出最多前 100 条 `path` + 中文原因；超过 100 条时末尾提示“其余 N 项错误已省略显示”（校验本身仍检查全部问题，建议修正首批后重新解析看剩余项）。

**只导入这三份 CSV 样例、不补档案时会怎样（实测）**：

把本仓库的三份示例 CSV 依次合并进一个非演示的空白年结后（未额外添加 `subscriptions` / `projects` / `links` / `memories` 数组，也未改归因名单）：

- 第 01、02、04、05、06、11 卡为 `ready`（证据就绪）；
- 第 03（订阅档案 `subscriptions` 为空）、08（项目档案 `projects` 为空）、10（跨源关联 `links` 为空）、12（补录 `memories` 为空）卡为 `awaiting_input`（待补录）；
- 第 07（近似留存样本未达门控）、09（默认 `settings` 里本人和 Agent 名单为空，非 Bot 提交大量落入 `unknown`，且未接 PR 数据）卡为 `degraded_cases`（样本不足）。

这是刻意的口径降级，**不是导入失败**。补齐方法：

- 在「手动补录与认领」里手动登记项目、写月度记忆、添加跨源关联，或导入包含这些数组的项目 JSON。
- 在「数据工作台」的「归因与样本门控参数」里填本人与 Agent 登录名后点「保存归因参数」。试用本仓库虚构 CSV 时，可填「本人 Git 登录名」为 `ahe-dev`、「Agent 登录名」为 `agent-runner`（这两个也是样例虚构账号），观察第 09 卡从全 `unknown` 变为按名单分桶。

#### C. 从零开始：空白手动填写

- 在首页「新建空白年结」里确认或修改「统计年份」（默认 2026），点击「**新建空白年结**」；或导入 [`public/samples/yearbook-blank.json`](public/samples/yearbook-blank.json)。
- `yearbook-blank.json` 的 `schemaVersion` 为 `1`、`isFictionalDemo` 为 `false`，`sources` 为 5 项 `connected: false` 的来源说明，其余 **11 个数据数组全部为 `[]`**，`settings` 完整。导入后 12 张卡全部生成且均为 `awaiting_input`（徽标「待补录」）。
- 不需要任何账单或代码记录也能做年报：直接在「手动补录与认领」里写 12 个月的记忆、登记项目、添加手动关联，再到「卡片预览与编辑」给每张卡写一句你自己的话即可。未填写的月份在卡片背面显示斜线「待补录」，不会画成零分或低谷。

### 2.3 第二步：数据工作台的设置与来源核对

在「数据工作台」上方两栏里可以完成基本设置与参数核对：

1. **基本设置（标题 / 年份 / 时区）**
   - 字段：`年结标题`、`统计年份`、`IANA 本地时区`（输入框带常用时区下拉建议，如 `Asia/Shanghai`、`UTC`）。
   - 按钮：「**保存并应用基本设置**」。
   - 校验：标题非空、年份为 1900–2200 整数、时区为合法 IANA 名称；不通过时字段下方显示红字提示，不会写入脏数据。保存后立即重算卡片。
2. **归因与样本门控参数**
   - 字段：`项目静默阈值（天）`（1–2000 整数，默认 180）、`样本最小分母`（1–1000 整数，默认 10）、`本人 Git 登录名（逗号分隔）`、`本人提交邮箱（逗号分隔）`、`Agent 登录名（逗号分隔）`、`CI Bot 登录名（逗号分隔）`。
   - 按钮：「**保存归因参数**」。分隔符支持中英文逗号、中英文分号和空白字符；保存后实时更新四桶归因和样本门控。
3. **来源覆盖统计表**
   - 列出五个来源（`bill`、`agent`、`git`、`github_api`、`memory`）的状态（`已接入` / `未接入`）、记录数、时间覆盖范围（由记录日期计算）和备注。
   - 未接入来源会在对应卡片背面的「未接入来源」中如实标出 `<来源标签>未接入`，不会用 0 去填补生活空白。
4. **核对口径**：回到「四幕十二卡目录」，顶部四格摘要显示：`日常净消费（CNY 口径）`（附已排除的转账/还款/理财等本金流动额）、`API 等价估算 ≠ 实付`、`非 Bot 提交归因分母`、`受众放行概览`（`public` 可出 / `trusted` 及以上可出，附隐藏张数）。卡片点击「编辑双面卡」可去编辑，「去手动补录与认领」和「去导出中心做隐私检查」可快速跳转。

退款、严格双腿转账配对、归因四桶和分母公式见 [5.7 退款与严格双腿转账规则](#57-退款严格双腿转账配对与对账口径) 与 [5.5](#55-agent-eventscsv-逐列说明29-列)–[5.6](#56-commitscsv-逐列说明17-列)。

### 2.4 第三步：手动补录与认领（四个子分区）

左侧主导航点「**手动补录与认领**」，上方有四个子分区按钮（括号里的数字是动态计数）：

- `十二个月记忆与暗卡`
- `项目六态认领（N）`
- `跨源候选确认（待确认 N）`
- `小钱复议判词（已标 N）`

#### 子分区 1：十二个月记忆与暗卡

左侧月份按钮列出 1–12 月及微主题，每月右上角状态为 `待补录`、`已补录`、`跳过` 或 `暗卡`（暗卡优先显示为暗卡）。右侧是当前月份的补录票表单：

| 字段或控件标签（原文） | 填写规则与作用 |
|---|---|
| `本月记忆正文（写给自己，机器不代写）` | 多行文本。非跳过、非暗卡时若正文空白，点保存会提示先写内容或标“不答 / 跳过” |
| `感官线索（气味 / 声音 / 触感 / 光线，可选）` | 可选字符串，随导出进入允许受众的记忆列表 |
| `日期精度` | 下拉：`精确到日`（`exact`）、`只记到月`（`month`）、`季节/季度`（`season`）、`时间记不清`（`unknown`） |
| `日期标注（按精度填写，记不清可留空）` | 非跳过且非空时：精度为 `exact` 必须是合法 `YYYY-MM-DD`，精度为 `month` 必须是 `YYYY-MM`；`season` 可写“2026 年春”等；留空也可以 |
| `可见范围` | 下拉：`self · 仅自己`、`trusted · 指定朋友`、`public · 公开陌生人` |
| `月度标题（票贴短标题，可选）` | 写入 `caption`；导出列表标题显示为“月份 · 月度标题”（无标题则用主题名） |
| `涉及他人昵称/代号（可选；留空表示不涉及具体他人）` | 写入 `whoAlias`；**留空或只填空格表示不涉及具体他人，不要求旁观者同意** |
| `关联证据编号（可选，逗号分隔）` | 非暗卡时显示，写入 `linkedIds`（逗号或空格分隔；也支持中文逗号） |
| 复选框 `设为无痕暗卡（不挂任何证据）` | 勾选时界面立即把 `visibility` 设为 `self` 并取消 `skipped`；保存时强制 `allowEvidenceLink: false`、`isDarkCard: true`、`linkedIds: []` |
| 复选框 `旁观者同意标记` | 写入 `bystanderConsent`；只有上面填了非空 `whoAlias` 时，`trusted` 导出才要求它为勾选状态 |
| 复选框 `本月不答 / 跳过` | 写入 `skipped`；保存时记为已跳过（不计“已补录月数”） |

底部三个按钮（按状态出现）：

- 「**保存本月记忆**」：保存该月条目（ID 默认 `mem-<年份>-<两位月份>`）。界面按“每月一张票”管理：同月再保存会替换该月旧条目，并自动把 `memory` 来源设为已接入（月份覆盖声明为当年 1 月至 12 月）。
- 「**直接标为“不答 / 跳过”**」：一键保存为 `skipped: true`、`text: ""`、`datePrecision: "unknown"`、`visibility: "self"`、非暗卡（`allowEvidenceLink: true`）。第 12 卡把它计为 `skippedMonths`，不是低谷。
- 「**删除本月条目（回到待补录）**」：仅在该月已有条目时出现；删除后该月恢复 `待补录`（第 12 卡计入 `pendingMonths`，不计入 `skippedMonths`）。

**第 12 卡的月度统计与证据规则**：12 个月固定槽位中，暗卡进入 `darkCardCount`（图例显示“暗卡（不挂证据）”）；非暗卡中 `skipped: true` 或正文为空算 `skippedMonths`（已跳过）；其余有记录的非暗非跳过项算 `recordedMonths`（已补录）；从未创建条目的月份算 `pendingMonths`（待补录）。第 12 卡 `evidenceIds` 只收集**非暗卡**的 `linkedIds`，暗卡的关联绝不会进第 12 卡证据列表；非暗卡时第 12 卡默认票面正文会取最近一条非跳过非暗卡的正文。

> **卡片 12 正文的默认回退**：所有卡片（含第 12 卡）的正面 `userText` 取值优先级都是：你在编辑器里填了非空白的覆盖正文 → 卡片自身默认文案（第 12 卡即最近一条有效补录正文）→ 固定提示 `待本人补写：机器只摆证据，不代写感受。`。

#### `whoAlias` 与旁观者同意门控（进入哪些导出的精确规则）

月度记忆是否出现在导出的「月度补录明细」中，由 `getMemoriesForAudience(memories, audience)` 统一决定：

- **`self`（私享导出 / 工作台第 12 卡本人预览）**：返回全部记忆（含 `self`、暗卡、已跳过、正文为空以及未同意项），方便你本人检查；已跳过的条目仍会标“已跳过 / 本月已跳过/不答”。暗卡的正文可出现在这个本人明细里，但**证据编号和链接绝不导出到暗卡上**，暗卡本身也不挂证据。
- **`trusted`（朋友版导出）**：一条记忆必须**同时**满足下面 5 个条件才会进入导出明细：
  1. `visibility` 为 `trusted` 或 `public`（`self` 直接排除）；
  2. **`consentOk`**：`whoAlias` 去空格后非空时，必须 `bystanderConsent === true`；**`whoAlias` 留空或纯空格时，即使 `bystanderConsent` 为 `false` 也不要求同意、直接视为满足此项**；
  3. `skipped` 不为 `true`；
  4. `text.trim()` 非空；
  5. 排序按月份升序。
  - 因此：**填写了 `whoAlias` 却没勾选「旁观者同意标记」的记忆会被拦截，不进入 trusted 导出**；它不会被从项目里删除，仍保留在项目 JSON 与 `self` 私享导出中，勾选同意或清空代号后保存即可放行（清空代号意味着你确认正文本身也不指向具体他人）。
  - 注意两点边界：一是 `getMemoriesForAudience` 本身不再单独按 `isDarkCard` 过滤，它依赖暗卡为 `self` 这一可见范围——界面勾选暗卡时会强制设为 `self`，**请不要手改 JSON 把暗卡提升到 `trusted`/`public`**；二是同意门控只看 `whoAlias` 字段，如果你把朋友真名直接写进了 `text` 正文却把 `whoAlias` 留空，程序会按“未填写他人代号”放行到 `trusted`，所以导出前一定要通读正文和感官线索。
- **`public`（公开版导出）**：**永远返回空数组**，即使某条记忆 `visibility` 是 `public` 也不会逐条输出正文。公开版第 12 卡只显示补录月份覆盖比例宽档（`0%–25%` 等）和“是否设有无痕暗卡”的粗档位，不输出任何单条记忆原文、标题或感官细节。

#### 子分区 2：项目六态认领

顶部六态计数条列出 `新生`、`长跑`、`重启`、`冬眠`、`光荣放下`、`在途` 的数量（`isFork` 项目不计入这个子页面顶部计数）。规则只判 `新生 / 长跑 / 重启 / 在途`，**冬眠与光荣放下只能由你手动指定**。

「登记新项目」表单：

- 字段：`项目名称`（必填非空）、`创建日期（{timeZone} 00:00 保存）`（日期选择框）、`最近活跃日期（{timeZone} 00:00 保存）`（日期选择框）、`关联仓库 ID（可选）`。
- 按钮：「**登记到项目六态**」。创建的项目 ID 为 `proj-manual-...`，初始 `restartCount: 0`、`evidenceIds: []`。

每个已登记项目卡片提供：

- 显示信息：仓库 ID 或项目 ID、`本人标注`（`manualState` 生效中）或`规则判定`徽标、当前状态、`创建 YYYY-MM-DD · 最近活跃 YYYY-MM-DD · 重启 N 次`（fork 项目另标“fork 不计入个人计数”，有 `notPlanned` 时另标“已标 not_planned（合理关闭）”）。
- 三个认领按钮：「**冬眠**」（设 `manualState: "hibernating"`）、「**光荣放下**」（设 `manualState: "laid_down"`，若原无 `endedAt` 则补设为当年 12-31 在当地时区 00:00 的时间戳）、「**交回规则判定**」（删除 `manualState`）。
- 重启区：日期输入框，标签为「重启日期（按 {timeZone} 当日 00:00 保存）」，旁边按钮「**重启 / 回来干活**」：清除 `manualState`，`restartCount` 加 1，并把 `lastActiveAt` 设为所选日期的当地 00:00。
- 复选框「**标记为 not_planned（合理放下）**」：切换 `notPlanned`（`true` / 移除），它作为合理关闭说明展示，不会把 `classifyProject` 的六态强行改掉。

**项目日期的时区规则（重要）**：

- 创建、最近活跃和重启日期都用 `zonedDateToIso` 按工作台 `data.timeZone` 的**当地午夜 00:00** 转成带真实 UTC 偏移的 ISO 时间，例如上海时区 `2026-05-01` 保存为 `2026-05-01T00:00:00+08:00`（有夏令时的地区会自动按该日实际偏移计算，不会一律写死 `+08:00` 或 UTC 午夜）。
- 非法日历日期（如 `2026-02-30`）会被拒绝。重启日期还必须是明确有效日期：留空或非法时点「重启 / 回来干活」不会保存，并在页面顶部「操作未完成」框提示“请先填写明确的项目重启日期（YYYY-MM-DD），工作台不会代填固定时刻”。
- 重启日期输入框的默认值是“当前时刻在工作台 `timeZone` 下的日历日期”，并夹在 `${year}-01-01` 到 `${year}-12-31` 之间（例如给过去的年份建项目时不会默认填未来日期）。
- 六态规则判定（`classifyProject`）：手动 `hibernating` / `laid_down` 优先；否则以年报年末参考时刻 `${year}-12-31T23:59:59+08:00` 计算 `ageDays`（距创建天数）和 `idleDays`（距 `lastActiveAt`，未填则用 `createdAt`）：`restartCount > 0` 且 `idleDays ≤ 静默阈值` → `restarted`（重启）；否则 `ageDays ≤ 30` 且 `idleDays ≤ 阈值` → `newborn`（新生）；否则 `ageDays ≥ 阈值` → `long_running`（长跑）；其余 → `in_progress`（在途）。

#### 子分区 3：跨源候选确认

- 「新增手动跨源候选（影响第 10 卡）」表单：填 `起点节点 ID（src）` 和 `终点节点 ID（dst）`（可填交易 ID、订阅 ID、会话 ID、提交 SHA 或自定义节点名，两端都不能空且不能相同），选择 `关联依据`（下拉中文标签：`显式 ID` / `路径重合` / `时间相邻` / `语义相似` / `手动指定`）和可选的 `证据链环节（可选）`（`不指定环节`、`订单/扣款`、`配置/依赖`、`会话`、`代码 diff`、`测试/PR/Release`），点「**添加候选关联**」。新增项状态为 `proposed`（待确认候选）。
- 筛选按钮：「**仅看待确认（N）**」「**查看全部与撤销（N）**」。列表排序：待确认候选按 `triageScore` 降序排在前面，其余关联按 ID 排列。
- 每条候选的操作按钮（原文）：
  - 「**同一事**」→ `status: confirmed`（确认同一事）；
  - 「**仅重合**」→ `status: partial`，并移除 `userShareRatio`；
  - 「**分摊或改归属**」→ 展开内嵌编辑区：输入「分摊比例（%，0–100）」和可选的「改归属到目标 ID（可选）」，点「**确认分摊 / 改归属**」（或「取消」收起）。比例转换为 0–1 的两位小数，越界会报错不写入；状态设为 `partial`，若填了目标 ID 同时改 `dst`；
  - 「**拒绝并隐藏**」→ `status: rejected`（卡片与连线中隐藏、不进入正面确定统计）；
  - 非 `proposed` 状态下方另有「**撤销判断，恢复为待确认**」按钮 → 恢复 `proposed` 并移除 `userShareRatio`。

连线样式：只有 `status: "confirmed"` 且 `method` 为 `explicit_id` / `path` / `manual`（强标识/手动认领）的边画**实线**；`time`（时间相邻）即使确认了也只画**虚线**；未确认候选和 `partial` 画**虚线**；`rejected` 隐藏不画。`triageScore` 权重为 `0.35 同仓 + 0.35 路径重合 + 0.20 时间重叠 + 0.10 哈希匹配`，只用于排队，不是概率。

#### 子分区 4：小钱复议判词

在「按商户、品类或交易 ID 筛选」框输入关键词，下方列出匹配的消费/手续费（或已被打词的交易，最多显示前 60 条）。每条右侧下拉框「复议判词」可选：`未判词`、`真浪费`、`买了安心`、`交了学费`、`说不清`。只有**你亲手选择**的判词才进入第 04 卡复议计数；工具绝不预填“冲动消费”。

### 2.5 第四步：卡片预览与编辑十二张卡

十二张卡固定分为四幕（`StoryCard` 里的 `actId` / `actTitle`）：

| 幕（`actTitle` / `actId`） | # | 卡名 | 主要回答的问题 |
|---|---|---|---|
| 第一幕 · 钱与日常（`act-1`） | 01 | 开门三笔 | 记录窗内首笔非刚需消费、第一条非空人类 prompt、首个有效提交的首次锚点（另给净消费等概览） |
| 第一幕 · 钱与日常（`act-1`） | 02 | 仪式与变形 | 自选锚点品类的周频/记录数、时段中位数与迁移趋势 |
| 第一幕 · 钱与日常（`act-1`） | 03 | 订阅解剖 | 订阅付费月份与有活跃记录月份的对照、调价与停扣 |
| 第一幕 · 钱与日常（`act-1`） | 04 | 小钱复议 + 物品年轮 | 本人勾选的四选判词与耐用品买/修/退/转节点 |
| 第二幕 · 委托与协作（`act-2`） | 05 | 委托进化 | 编码任务连续工具调用 P50/P90、人类轮次、allow/deny 与 compact（区分 coding / exploration 分层） |
| 第二幕 · 委托与协作（`act-2`） | 06 | 翻车与救场 | 工具失败率、连续同参失败循环、验证跟随与救场率（分母明确） |
| 第二幕 · 委托与协作（`act-2`） | 07 | 留下多少 | 非 merge Agent 相关提交近似留存与测试/文档 clean diff 占比 |
| 第三幕 · 项目与归因（`act-3`） | 08 | 项目六态 | 新生、长跑、重启、冬眠、光荣放下、在途项目计数与编号 |
| 第三幕 · 项目与归因（`act-3`） | 09 | 四桶归因与非绿格 | 非 Bot 提交 `human` / `agent` / `unknown` 比例、`ci_bot` 剔除数与 PR 归因（未接 PR 时明示缺口） |
| 第三幕 · 项目与归因（`act-3`） | 10 | 跨源追踪链 | 实线强边、虚线候选与五段跨源证据链 |
| 第四幕 · 同日与补录（`act-4`） | 11 | 同日卷宗 + 角色六态 | 自选候选日并排与角色候选标签（需 3 维分位阈值、跨 ≥2 源与反例月） |
| 第四幕 · 同日与补录（`act-4`） | 12 | 补录与无痕卡 | 12 个月补录、跳过、待补录与暗卡计数及月度记忆明细 |

就绪状态三种：`ready`（徽标「证据就绪」）、`degraded_cases`（徽标「样本不足」，降级展示少量真实案例或待补录说明）、`awaiting_input`（徽标「待补录」）。样本分母小于 `settings.sampleMinDenominator`（默认 10）时，Pass@1 和角色人设类标签不会硬算（角色显示「待本人命名」）。

**目录页（`四幕十二卡目录`）**：每张卡下方按钮为「**编辑双面卡**」（点击进入该卡编辑页）和「**隐藏此卡**」/「**恢复此卡**」。卡片标有 `已隐藏` 徽标，快捷条显示当前有几张参与导出、几张已隐藏。

**编辑页（`卡片预览与编辑`）**：

- **选卡与翻面**：顶部数字按钮 `01`–`12` 始终列出全部 12 张卡（被隐藏的卡标「隐」点，方便恢复）；也可以用「← 上一张」「下一张 →」按钮或键盘 `←` / `→` 切换（焦点在输入框、文本框或下拉框时不触发）。按钮「**翻到背面 · 看公式分母**」（翻面后文字变为「**翻回正面 · 看票面**」）切换正背面，勾选「**正背双面并排**」同时显示两面。
- **背面内容**：图例表（形状区分实心/空心/斜线）、公式、分母说明、核心指标读数、数据覆盖、未接入来源、排除项、边界与红线、证据编号列表（N 个）。
- **第 12 卡下方预览**：「十二个月补录明细（本人预览）」固定展示 `self` 视角的全部记忆（含未同意项、暗卡和跳过项），旁边注明导出时会按可见范围、旁观者同意和受众档位过滤。
- **右侧编辑器**（输入即写入内存并实时重算，不需要点“保存”，同时顶栏变为 `● 有未导出修改`）：
  - 文本框标签「**本人正文（一句话，替换票面签名句）**」：填入非空白文字后替换票面 `userText`；清空或只留空格会回退到该卡默认文案（不是强制变空白）。
  - 单选框组「隐私档位（决定进入哪些受众版本）」：`self · 仅自己`、`trusted · 指定朋友`、`public · 公开陌生人`（默认 `self · 仅自己`）。
  - 按钮「**隐藏此卡（不进导出）**」/「**恢复此卡（取消隐藏）**」：隐藏卡**仍然保留在内存、导出的项目 JSON 和工作台预览里**（隐藏时页面出现黄色提示框，框内另有快捷按钮「恢复此卡进入导出」），但不会进入独立 HTML、Markdown、PNG 候选列表和 A5 小册。
  - 按钮「**重置覆盖（恢复默认正文/隐私/显示）**」：删除该卡在 `cardOverrides` 中的覆盖项，恢复默认正文、`self` 隐私和显示状态（没有覆盖项时按钮禁用）。
  - 按钮「**去导出中心导出此卡 →**」：切换到「导出中心」，PNG 选择框默认定位到当前这张卡（前提是该卡在当前受众下放行）。

### 2.6 第五步：导出中心（保存恢复、受众投影与 5 种成品）

左侧主导航点「**导出中心**」。所有导出都在本地内存中生成 `Blob` 后触发浏览器下载，不向任何服务器发送内容。

#### 第 1 步：选择导出受众

面板「**第一步：选择导出受众**」里有三个单选项：

- `self · 仅自己`（刚进入导出中心时的默认值；App 初始受众为 `self`）
- `trusted · 指定朋友`
- `public · 公开陌生人`

摘要栏实时显示「放行 X 张 · 隐私档位拦截 Y 张 · 已隐藏排除 Z 张」，右上角显示「当前受众出卡 X / 12」。这里的受众选择只存在界面内存里，不会改变项目 JSON 中的原始数据，也不会触发 `dirty`。

#### 卡片放行规则（`prepareCardsForAudience` + 记忆壳补入）

- **卡片隐私过滤基准**：一张未隐藏卡要进入非 `self` 受众的普通卡列表，其 `privacy` 必须满足 `trusted` 受众要求 `trusted` 或 `public`、`public` 受众要求 `public`（即卡片隐私档位不低于目标受众）。`hidden: true` 的卡对所有受众都不导出，包括第 12 卡记忆壳也不会把隐藏的卡 12 加回来。
- **`self` 私享完整版**：导出所有未隐藏卡，不受各卡 `privacy` 是否为 `self` 的限制；保留原始生成的正面读数、本人 `userText`、指标图例、公式分母和内部证据编号，标题使用你的 `data.title`。
- **`trusted` / `public` 的白名单粗粒度投影（不是简单打码）**：非 `self` 受众对每张放行的卡**从零重建卡片对象**：
  - 图例换成预设的宽档/区间（计数如 `0–9`、`10–49`，比例如 `0%–25% 宽档`，时间粗化为季度和时段宽区间）；
  - 正面读数换成粗粒度模板句，**本人 `userText` 统一替换为固定说明句**（不输出你写的卡片正文原文）；
  - `metrics` 与 `denominators` 清空为 `{}`，`evidenceIds`、`caseStudyIds` 清空为 `[]`，公式、分母、覆盖、排除项和边界全部换成固定白名单文案；
  - 导出文档标题替换为 `${year} 个人合订本 · 指定朋友版` 或 `${year} 个人合订本 · 公开粗粒度版`（不输出自定义 `data.title`）；若 `isFictionalDemo` 为真，演示声明也换成固定短句，不输出原 `demoNotice`；
  - 第 12 卡候选标签只从固定安全枚举（守摊 / 开荒 / 亲手盯 / 放手委托 / 混合值守）中映射，其余显示「待本人命名」；第 12 卡公开图例只给覆盖比例和暗卡档位，不给任何记忆正文。
- **第 12 卡的 `trusted` 记忆壳补入**：选 `trusted` 受众时，即使第 12 卡本身 `privacy` 是 `self`（按普通规则会被拦掉），只要第 12 卡**未被隐藏**、且 `getMemoriesForAudience(memories, "trusted")` 至少有 1 条合格记忆，系统就会额外补入一张第 12 卡的 `trusted` 白名单外壳，让「月度补录明细」能随 HTML、Markdown、PNG 和 A5 一起导出（PNG 下拉框里也会出现 `NO.12 · 补录与无痕卡`）。`public` 受众不做这个补入。
- **演示默认值的实际结果（已实测）**：`yearbook-demo.json` 十二卡全是 `self` 隐私，但含 9 条符合 trusted 条件的记忆。因此在导出中心对演示默认选 `trusted` 时会放行 **1 张卡（第 12 卡壳）+ 9 条月度记忆**；直接选 `public` 时普通卡为 **0 张**（页面提示当前受众下没有已放行卡片）。想导出某张演示卡到 `trusted` / `public`，先去「卡片预览与编辑」把该卡隐私档位改为 `trusted` 或 `public`。

#### 第 2 步：五种导出成品与文件名

| 成品卡片标题 | 按钮原文与下载文件名 | 内容与月度补录行为 |
|---|---|---|
| `项目 JSON（完整备份）`（也见顶栏） | 顶栏按钮「**导出项目 JSON 备份**」；导出中心按钮「**导出项目 JSON 并标记已保存**」。文件名均为 **`{year}-yearbook-project.json`**（如 `2026-yearbook-project.json`） | 完整导出当前 `YearbookData`（含全部原始记录、未隐藏与隐藏的覆盖 `cardOverrides`、全部补录与暗卡、内部证据），**不受受众选择限制**。导出后清除 `dirty`（顶栏状态变 `○ 当前已保存或未修改`），是刷新前唯一完整的存档手段 |
| `独立离线 HTML` | 「**导出独立 HTML**」→ **`{year}-yearbook-{audience}.html`**（如 `2026-yearbook-self.html`） | 单文件自包含内联样式、无脚本、带严格 CSP（`default-src 'none'`，禁止外链脚本/图片/表单/基础 URL，`Referrer-Policy: no-referrer`），断网双击可开。按受众投影卡片；第 12 卡在 `self` 和 `trusted` 下附带过滤后的「月度补录明细」（标题、日期标签、正文、感官线索、暗卡/跳过说明），`public` 下不附明细 |
| `Markdown 年结` | 「**导出 Markdown**」→ **`{year}-yearbook-{audience}.md`** | 纯文本年结：标题、口号、演示声明（按受众处理）、各幕与卡片读数/图例表/公式/分母/覆盖/排除/边界；第 12 卡在 `self` 和 `trusted` 下有「月度补录明细」列表，`public` 下无明细。HTML 特殊符号和 Markdown 控制字符均转义，多行内联文本折成 ` / ` 连接 |
| `当前卡 1080 × 1920 PNG`（页面下方独立面板） | 下拉框「选择要绘制为分享图的卡片」+ 按钮「**导出当前卡 1080×1920 PNG**」（绘制中显示「正在绘制 PNG…」并禁用）→ **`{year}-NO{两位数卡号}-1080x1920.png`**（如 `2026-NO12-1080x1920.png`） | 使用 Canvas 原生绘制（不是网页截图），经 `canvas.toBlob` 生成 PNG，不含 EXIF 等相机元数据，尺寸固定 1080×1920（9:16）。候选下拉框只列**当前受众放行**的卡（含 trusted 第 12 卡壳），绘制传入投影后的卡与受众过滤后的记忆。常规卡绘标题、正面读数（最多 3 行，超出省略号）、一句话（最多 8 行）和前 2 条图例；**第 12 卡在该受众下有可见记忆时改为绘「月度补录明细」**：最多画前 5 条（每条标题日期 1 行、正文最多 2 行、感官 1 行），超过 5 条时底部提示「其余 N 个月补录请见 HTML / Markdown 完整版」；若第 12 卡在该受众下无可见记忆且受众非 `self`，引用区绘固定聚合说明句 |
| `A5 打印小册 / PDF` | 按钮「**打印 / 另存为 A5 PDF**」（调用浏览器 `window.print()`） | 见下方 A5 专节；PDF 文件名由浏览器“另存为 PDF”对话框决定 |

导出中心底部还有「**逐卡隐私检查清单**」表格：逐行列出 12 张卡的卡名、就绪状态、本人设定档位、在此受众下是「会导出」「因隐私档位排除」还是「因隐藏排除」，以及实际导出处理方式（私享为“完整原文与精确数值”，非私享为“白名单粗粒度投影，原文与金额省略”）。改完隐私档位后建议先看这张表，再点导出。

#### A5 屏幕预览与打印 / PDF 的细节

- 「**在屏幕上预览 A5 版式**」按钮：点击后在导出中心页面内显示一个带虚线框的「**A5 版式屏幕预览**」面板，里面渲染与打印完全相同的 `PrintBooklet` 组件（同样的受众投影、隐藏排除、分页组件和月度补录过滤）。按钮文字随即变为「**收起屏幕上的 A5 预览**」，再点一次收起。
- **屏幕预览只是网页预览，不会弹打印框**；要得到 PDF 请点「**打印 / 另存为 A5 PDF**」（或按键盘 `Ctrl+P` / `Cmd+P`——在任意工作台分区按快捷键也会打印同一个隐藏挂载的小册组件，使用的是你当前选择的受众，初始为 `self`）。
- 打印 CSS 已在代码里写死：`@page { size: A5 portrait; margin: 10mm; }`。打印时隐藏整个工作台界面（`.screen-app`）和所有弹窗，只显示小册：
  - **封面独占一页**（`break-after: page`）：小册标题（`self` 用你的标题，非 `self` 用带受众名的固定标题）、口号、受众版本说明、收录卡数说明（“隐藏卡与未通过该隐私档位的卡已物理排除”）、虚构演示声明（如有）；
  - **每张卡一个 `.a5-card`**（设置 `break-inside: avoid` 尽量避免拦腰截断）：正面读数、一句话（`self` 为原文，`trusted`/`public` 为白名单固定说明）、第 12 卡在 `audience !== 'public'` 时的完整过滤后「月度补录明细」（A5 不限制 5 条上限；显示标题、暗卡/跳过标记、日期标签、正文与感官，跳过项无正文则不绘正文行）、最多前 5 条图例、公式、分母以及“缺口与边界”。
- 浏览器打印对话框建议：目标选「**另存为 PDF**」时直接选它，或打印纸质小册选你的打印机；纸张尺寸确认 **A5**、方向**纵向**、页边距选**默认**（这样 Chromium 使用 CSS 的 10mm 页边距；若你的浏览器不继承 CSS 页边距，选“无”前先核对预览四周不裁字）；勾选「**背景图形**」以保留朱砂/深绿线条与封面标记。翻完预览每一页再保存。

#### 月度补录进入各导出的一览

| 导出物 | `self` 受众 | `trusted` 受众 | `public` 受众 |
|---|---|---|---|
| 项目 JSON | 全部 `memories` 原样写入（含未同意、跳过、暗卡 `linkedIds` 原值等完整数据） | 同左：项目 JSON 不受受众过滤 | 同左：项目 JSON 不受受众过滤 |
| 独立 HTML | 卡 12 明细：全部记忆（含暗卡、跳过标记），不列暗卡 `linkedIds` 证据 | 卡 12 明细：仅通过 trusted 五项条件（含 `whoAlias` 同意）的记忆；必要时补第 12 卡壳 | 无单条记忆明细；只有卡 12 聚合比例宽档与暗卡有无档位 |
| Markdown | 同 HTML 的筛选范围 | 同 HTML 的筛选范围 | 无单条记忆明细 |
| 单卡 PNG | 选中第 12 卡且有记忆时绘前 5 条过滤记忆（self 即全部），其余提示看完整版；其他卡绘一句话 | 选中第 12 卡且有合格记忆时绘前 5 条 trusted 记忆（不会画未同意 `whoAlias` 的记忆） | 卡 12 的 `card12Memories` 恒为空，绘固定聚合说明句与 2 条图例，不画记忆原文 |
| A5 屏幕预览 / 打印 PDF | 卡 12 内完整 self 记忆列表（无 5 条上限） | 卡 12 内完整 trusted 记忆列表（无 5 条上限；有合格记忆即补卡 12 壳） | 不渲染月度补录明细块 |

### 2.7 未导出修改保护与原生确认框

项目使用浏览器原生 `<dialog>` 元素并调用 `showModal()` 实现模态确认框（类名 `confirm-dialog`，深色半透明遮罩 `::backdrop`），不是自制 div 浮层，也不是简单的 `window.confirm`。它的原生行为包括：

- 打开时背景工作台根节点 `.screen-app` 被设为 `inert`（不可点击、不可 Tab 聚焦）；
- 焦点默认落在「取消」按钮上，`Tab` / `Shift+Tab` 只在弹窗内按钮间循环；
- 按 **`Escape`** 等同点「取消」（弹窗 `cancel` 事件阻止默认后直接执行取消逻辑）；关闭后焦点还给之前激活的元素。

**什么时候弹出**：只要顶栏 `dirty` 为 `true`（你改过卡片正文/隐私/隐藏、基本设置/归因参数、新增了 CSV 行、保存过补录/项目/关联/判词等），再执行任何“替换整个年结”的操作——包括首页加载演示、新建空白年结、导入项目 JSON，工作台导入项目 JSON，或在演示上点「清除演示并转为真实年结」——都会先弹出它。若 `dirty` 为 `false`，替换立即执行并给出提示。

弹窗标题固定为「**当前有尚未导出的修改**」，正文提示继续某操作会替换内存数据且无法找回。三个按钮（原文）：

1. 「**先导出项目 JSON 备份并继续**」：先触发下载 `${year}-yearbook-project.json`，再执行替换。若浏览器下载导出抛错，会取消替换并提示“备份导出失败，已取消替换：…”。
2. 「**不备份，直接替换**」：放弃旧内存数据，直接载入新数据或清空演示。
3. 「**取消，保留当前修改**」：关闭弹窗，原内存数据与未导出修改继续保留。

此外，当 `dirty` 为 `true` 时，刷新页面或关闭标签页会触发浏览器原生 `beforeunload` 提醒（具体文字由浏览器决定，通常只显示通用警告）。浏览器提醒能否拦住取决于浏览器策略，**最可靠的习惯仍是：改完一批 → 点「导出项目 JSON 备份」或「导出项目 JSON 并标记已保存」→ 需要分享时再导出 HTML / Markdown / PNG / A5**。

恢复项目时：点顶栏「导出项目 JSON 备份」保存的文件（如 `2026-yearbook-project.json`），在首页「导入项目 JSON」或「数据工作台 → 导入项目 JSON（整体覆盖）」重新选择即可完整恢复（含卡片覆盖、隐藏标记、月度记忆、暗卡、项目认领、判词、关联处理与归因设置）。如果手头只有 `self` 的 HTML 或 Markdown，它们是成品报告，不能再导入恢复数据。

---

## 3. 常用命令、生产构建与测试

### 项目脚本（与 `package.json` 一致）

| 命令 | `package.json` 中的实际脚本 | 作用与说明 |
|---|---|---|
| `npm install` | —（npm 内置命令） | 安装依赖；严格按锁文件重装可用 `npm ci` |
| `npm run dev` | `vite --host 127.0.0.1` | 启动开发服务器（支持热更新），默认 `http://127.0.0.1:5173` |
| `npm run build` | `tsc --noEmit && vite build` | 先做 TypeScript 类型检查（不产出 `.js`），再用 Vite 构建到 `dist/`，`sourcemap: false` |
| `npm run preview` | `vite preview --host 127.0.0.1` | 本地预览生产构建产物（需先 `npm run build`），默认 `http://127.0.0.1:4173` |
| `npm test` | `vitest run` | 一次性运行全部 Vitest 测试并退出（Node 环境 + React SSR/DOM 组件测试），适合验收与 CI |
| `npm run test:watch`（附加） | `vitest` | 开发时监听文件变化反复跑测试；验收请用上面的 `npm test` |

### 生产构建与预览

```bash
npm run build
npm run preview
```

- 构建成功后 `dist/` 是纯静态网站，包含 `index.html`、`assets/`（JS/CSS，不生成 sourcemap）以及从 `public/` 原样复制的 `samples/` 样例目录。
- 用 `npm run preview` 本地检查生产包；若 4173 被占用，Vite 会提示改用其他端口（或加参数指定端口，见故障排查），以终端输出为准。
- **不要把带有私人数据的构建产物部署到公网**。本项目构建出的静态壳本身只内嵌了 `src/data/sample.ts` 里的虚构演示代码，真实用户数据只在浏览器内存中由用户自己导入；但你若把私人 JSON 放进 `public/` 或写进代码，构建后就会随静态文件公开下载。即使只公开托管空壳，服务器若允许任何人访问，任何人都能下载 `public/samples/` 下的公开样例（它们本来就是虚构公开样例，无隐私风险）。
- `npm test` 覆盖：JSON/CSV 导入与严格类型校验、金额与严格双腿转账配对、Agent 与 Git 指标、十二卡生成与白名单受众投影、导出转义与离线 CSP、分享卡绘图、React 工作台交互、演示与真实 CSV 隔离、`whoAlias` 同意门控、月度补录各格式导出、原生确认框、零持久化存储/零网络 API/零外链与 A5 打印规则。

---

## 4. 样例文件清单

所有公开样例都在 `public/samples/` 下，全部为虚构内容。你可以从文件管理器直接选择导入，也可以在 dev / preview 服务器运行时通过下面的 URL 访问（`/` 开头路径在部署后的静态站点根目录下同样有效）。

| 仓库路径与链接 | 性质 | 内容与实测结果 | 本地预览 URL 示例 |
|---|---|---|---|
| [`public/samples/yearbook-demo.json`](public/samples/yearbook-demo.json) | 完整虚构演示项目（由最新 `createFictionalSampleYearbook()` 原样导出） | `schemaVersion: 1`、`isFictionalDemo: true`、固定时间戳 `2026-12-31T20:00:00+08:00`；112 笔交易、303 条 Agent 事件、132 条提交、3 订阅、2 耐用品、6 项目、12 条记忆（9 补录 + 2 `self` 暗卡 + 1 跳过）、9 关联、12 条 `cardOverrides`（只含 `userText`）；刻意未接 `github_api`。导入校验通过；生成 12 张卡（11 `ready` + 卡 09 `degraded_cases`），卡片默认全 `privacy: self` | `http://127.0.0.1:5173/samples/yearbook-demo.json`（preview 端口换成实际端口） |
| [`public/samples/yearbook-blank.json`](public/samples/yearbook-blank.json) | 空白真实项目模板（由最新 `createEmptyYearbook(2026)` 原样导出） | `schemaVersion: 1`、`isFictionalDemo: false`、默认时区 `Asia/Shanghai`、固定时间戳 `2026-12-31T23:59:59+08:00`；`sources` 为 5 项 `connected: false` 来源说明，其余 11 个数据数组均为 `[]`，`settings` 为默认六项完整配置；导入校验通过；生成 12 张 `awaiting_input` 卡 | `http://127.0.0.1:5173/samples/yearbook-blank.json` |
| [`public/samples/transactions.csv`](public/samples/transactions.csv) | 交易 CSV 可导入样例（36 行数据） | 表头与 `CSV_FORMAT_SPECS.transactions.headers` 24 列逐字一致；含非刚需咖啡、订阅月扣与调价、退款配对、严格双腿互转 `pair_jan_01`（已实测进入 `pairedGroupIds`）、还款/理财/押金/本金、取现、未知代付与四种判词 | `http://127.0.0.1:5173/samples/transactions.csv` |
| [`public/samples/agent-events.csv`](public/samples/agent-events.csv) | Agent 事件 CSV 可导入样例（185 行数据） | 表头与 `CSV_FORMAT_SPECS.agentEvents.headers` 29 列逐字一致；含 24 个编码任务（失败重试、连续同参失败循环、验证成败、allow/deny、compact、token 与 API 等价估值/显式 paidCents 分离）以及探索问答、系统提醒和 sidechain 样本 | `http://127.0.0.1:5173/samples/agent-events.csv` |
| [`public/samples/commits.csv`](public/samples/commits.csv) | Git 提交 CSV 可导入样例（19 行数据） | 表头与 `CSV_FORMAT_SPECS.gitCommits.headers` 17 列逐字一致；含人类、协作尾标、Agent 作者、CI bot、未知作者（`temp-device`）与 merge、lockfile、generated、vendor、格式化、fork 非合并排除场景 | `http://127.0.0.1:5173/samples/commits.csv` |

纯表头空模板（只含一行表头，导入合法、返回 0 条记录）也单独提供了一份，放在子目录以免和带数据的样例混淆：

- [`public/samples/templates/transactions-template.csv`](public/samples/templates/transactions-template.csv) → 预览 URL `/samples/templates/transactions-template.csv`
- [`public/samples/templates/agent-events-template.csv`](public/samples/templates/agent-events-template.csv) → 预览 URL `/samples/templates/agent-events-template.csv`
- [`public/samples/templates/commits-template.csv`](public/samples/templates/commits-template.csv) → 预览 URL `/samples/templates/commits-template.csv`

> - `yearbook-demo.json` 与三份 CSV 是两套各自完整的示例，ID 体系不同（例如演示里的提交哈希与 `commits.csv` 不同）。如果你先清空演示再导入这三份 CSV，它们会组成一个连贯的小型真实流程练习集；但不要把它们再追加进虚构演示——工作台本身也会阻止这种混用。
> - 上面写的 `5173` 是开发服务器默认端口；如果你正在运行 `npm run preview`，请把 URL 端口换成终端里 preview 实际打印的端口（默认 4173）。工作台的界面内没有“一键下载 README 文件”的按钮，样例文件通过上面链接或文件选择框本地读取。

---

## 5. 数据格式与字段参考

本节与当前 `src/types/yearbook.ts`、`src/lib/import.ts` 的 `ROOT_FIELDS` 递归 schema 以及 `CSV_FORMAT_SPECS` 一致（`schemaVersion = 1`）。导入界面就是调用这里的同一套解析器，不会放宽校验。

### 5.1 金额、时间、时区与严格校验通则

1. **JSON 金额一律是整数“分”**：`amountCents`、`monthlyPriceCents`、`costCents`、`apiEquivalentCents`、`paidCents` 都是非负安全整数（`0` 或正整数，最大不超过 `Number.MAX_SAFE_INTEGER`）。例如 12.30 元写 `1230`，不能写 `12.3`。退款 `kind: "refund"` 的金额也是正整数分，方向由 `kind` 表达。币种 `currency` 必须是三位大写字母正则 `^[A-Z]{3}$`（如 `CNY`、`USD`），小写 `cny` 报错。
2. **CSV 的 `amount` 列填十进制“元”字符串**：正则 `^\d+(?:\.\d{1,2})?$`，如 `12.30`、`399`、`0.5`，最多两位小数，不能带 `¥`、千分位逗号、正负号或首尾空格；解析器用整数运算换算成 `amountCents`（不做浮点乘除）。
   - **例外列名要看清**：Agent CSV 的 `apiEquivalentCents` 和 `paidCents` 列名里带 `Cents`，填的就是**非负整数字符串（分）**，不是元。
3. **三种时间/日期格式各管各的字段**：
   - 带时区 ISO 8601（代码称 `iso`）：`YYYY-MM-DDTHH:mm:ss`（可带 1–9 位小数秒），末尾必须接 `Z` 或 `±HH:mm`，并校验真实日历日期和时分秒范围（如 `2026-01-02T08:00:00+08:00`）。不接受 `2026-01-02 08:00`（缺 `T`、缺秒、无时区）。用于所有 `tsAuth`、`tsPost`、`ts`、`authorTs`、`createdAt` 等带 `Ts` / `At` 的时间字段。
   - 月份（`month`）：严格 `YYYY-MM` 且月份 `01`–`12`（如 `2026-07`）。用于 `Subscription` 的月份字段与 `activeMonths` 元素。不能写 `2026-7`。
   - 日期或 ISO 二选一（`dateOrIso`）：既接受真实日历日期 `YYYY-MM-DD`，也接受上面的带时区 ISO 时间。**不接受** `YYYY-MM`。只用于 `sources[].coverageStart` / `coverageEnd` 和 `durableItems[].events[].date`。
   - 特殊自由文本：`MonthlyMemory.dateText` 在 JSON schema 里只是可选字符串（导入器不按 `datePrecision` 检查它的格式）；只有工作台「手动补录」表单会在你保存时按“精确到日填 `YYYY-MM-DD`、只记到月填 `YYYY-MM`”校验。
4. **IANA 时区**：`timeZone` 与 `localTz` 必须是合法 IANA 时区名（如 `Asia/Shanghai`、`UTC`），不能写 `GMT+8`、`中国标准时间` 或首尾带空格的名字。时间戳里的偏移决定具体瞬间，`localTz` 用于本地日历日和月份的归属判断；财务指标的月份/年份归属按每条记录自己的 `localTz` 换算。工作台 `computeFinanceMetrics` 固定使用默认时间口径 `timeBasis: 'auth'`（即按 `tsAuth` 排序和归年归月；代码函数还支持 `'post'` 用 `tsPost` 回退 `tsAuth`、`'experience'` 用 `experienceStart` 回退 `tsAuth`，但界面目前没有切换时间口径的控件）。
5. **JSON 严格递归校验（全部嵌套对象生效）**：
   - **所有对象层级的未知键都会报错**：错误消息为 `未定义字段：xxx`，路径指向出错对象（不再只是顶层）。因此不要在 JSON 里加注释键 `_comment`、`note2` 等未在下方表里的键；注释键也不行。
   - **必需字段缺失报错** `缺少必需字段：xxx`。无数据的数组字段写 `[]`，不能写 `null` 或省略。
   - **类型严格**：布尔值必须是 JSON `true` / `false`（不能写字符串 `"true"`、`0`、`1` 或 `null`）；字符串数组的每个元素都必须是 `string`；整数必须满足 `Number.isSafeInteger` 及范围限制；普通数值必须 `Number.isFinite`；`triageScore`、`userShareRatio` 须在 `0`–`1`（含边界）。
   - 字符串分两种：非空字符串要求 `value.trim().length > 0`（不能是 `""` 或纯空格）；普通必填字符串（仅 `Transaction.merchant`、`GitCommit.message`、`MonthlyMemory.text`）要求键存在且类型为 string，**允许是 `""` 空串**。
6. **CSV 类型规则**：布尔列只能写小写 `true`、`false` 或留空；整数列只能写连续非负数字符或留空（如 `0`、`1200`），不接受负数或小数；`evidenceIds`、`parents`、`trailers` 用英文分号 `;` 分隔（每段会 `.trim()` 并丢弃空项）。

### 5.2 项目 JSON 顶层模型（`YearbookData`）

顶层必须是 JSON 对象。22 个顶层键中除 `demoNotice` 可选外，其余 **21 个全部必填**。12 个数组字段（`sources` + 11 个数据数组）都必须是数组，空数据写 `[]`；`settings` 是必填对象。

| 顶层键 | 类型 | 必填 | 说明与约束 |
|---|---|---|---|
| `schemaVersion` | 整数 | 是 | 只能是 `1`（写成 `"1"` 字符串也会失败） |
| `datasetId` | string | 是 | 非空数据集 ID（空白工厂为 `local-2026`） |
| `year` | 整数 | 是 | `1900`–`2200` |
| `title` | string | 是 | 非空年报标题；`self` 导出与打印封面使用它，非 `self` 导出用固定粗粒度标题替代 |
| `timeZone` | string | 是 | IANA 时区名，如 `Asia/Shanghai` |
| `isFictionalDemo` | boolean | 是 | `true` 时界面显示演示横幅、导出带虚构标记，且**CSV 合并被禁止**；本人真实数据必须为 `false` |
| `demoNotice` | string | 否 | 演示声明文案；`self` 导出使用它，`trusted`/`public` 导出替换为固定短句 |
| `createdAt` | string | 是 | 带时区 ISO 创建时间 |
| `updatedAt` | string | 是 | 带时区 ISO 修改时间（工作台每次编辑自动更新它） |
| `sources` | `DataSourceInfo[]` | 是 | 来源说明数组；导入器允许 `[]`，空白工厂默认给 5 项 `connected: false` |
| `evidence` | `Evidence[]` | 是 | 证据目录（`id` 在数组内唯一） |
| `transactions` | `Transaction[]` | 是 | 账单交易数组（`id` 唯一） |
| `agentEvents` | `AgentEvent[]` | 是 | Agent 事件数组（`id` 唯一） |
| `gitCommits` | `GitCommit[]` | 是 | Git 提交数组（`sha` 唯一） |
| `gitPullRequests` | `GitPullRequest[]` | 是 | PR 数组（`id` 唯一） |
| `subscriptions` | `Subscription[]` | 是 | 订阅档案数组（`id` 唯一） |
| `durableItems` | `DurableItem[]` | 是 | 耐用品数组（`id` 唯一） |
| `projects` | `Project[]` | 是 | 项目档案数组（`id` 唯一） |
| `memories` | `MonthlyMemory[]` | 是 | 月度记忆数组（`id` 唯一） |
| `links` | `CrossSourceLink[]` | 是 | 跨源关联数组（`id` 唯一） |
| `cardOverrides` | `CardOverride[]` | 是 | 卡片人工覆盖数组（`cardId` 唯一） |
| `settings` | `YearbookSettings` | 是 | 严格对象，6 个设置字段全部必填 |

下面所有嵌套表里的“必填”都指导入 JSON 时键必须存在；标“可选”的键如果不填就直接省略，不要写成 `null`（例如可选字符串不能传 `null`）。

#### `sources`（`DataSourceInfo`）与 `evidence`（`Evidence`）

| 字段路径 | 类型 / 必填 | 枚举或约束说明 |
|---|---|---|
| `sources[].id` | string，必填非空 | 在 `sources` 内唯一 |
| `sources[].kind` | enum，必填 | `bill` \| `agent` \| `git` \| `github_api` \| `memory` \| `manual` |
| `sources[].label` | string，必填非空 | 来源显示名；卡片背面用 `${label}未接入` 标缺失来源 |
| `sources[].connected` | boolean，必填 | 是否声明已接入；界面来源表还会把记录数 > 0 的项视为已接入显示 |
| `sources[].coverageStart` / `coverageEnd` | `dateOrIso`，可选 | 合法 `YYYY-MM-DD` 或带时区 ISO 时间 |
| `sources[].notes` | string，可选 | 备注 |
| `evidence[].id` | string，必填非空 | 在 `evidence` 内唯一 |
| `evidence[].source` | enum，必填 | `bill` \| `agent` \| `git` \| `github_api` \| `memory`（注意此处枚举没有 `manual`） |
| `evidence[].locator` | string，必填非空 | 内部定位符（如文件哈希+行号、commit SHA）；只供私享追溯，公开版不输出 |
| `evidence[].parserVersion` | string，必填非空 | 解析器版本 |
| `evidence[].capturedAt` | ISO 时间，必填 | 采集时间 |
| `evidence[].note` | string，可选 | 备注 |

#### `transactions`（`Transaction`）全部 24 字段

`kind` 枚举（11 种）：`purchase`（消费）｜`refund`（退款）｜`transfer`（互转）｜`credit_card_repayment`（信用卡还款）｜`investment`（投资/理财申赎）｜`deposit`（押金）｜`loan_principal`（借还本金）｜`cash_withdrawal`（现金提取）｜`income`（收入）｜`fee`（手续费）｜`adjustment`（调整项）。

`reviewVerdict` 枚举（4 种中文值）：`真浪费`、`买了安心`、`交了学费`、`说不清`。

| 字段 | 类型 / 必填 | 说明 |
|---|---|---|
| `id` | string，必填非空 | 交易 ID，唯一；退款 `refundOf` 指向它 |
| `kind` | enum，必填 | 上述 11 种 `TransactionKind` 之一 |
| `amountCents` | 整数，必填 | 非负安全整数（分） |
| `currency` | string，必填 | 三位大写字母，如 `CNY` |
| `tsAuth` | ISO 时间，必填 | 刷卡 / 下单近似时间 |
| `tsPost` | ISO 时间，可选 | 清算入账时间 |
| `experienceStart` / `experienceEnd` | ISO 时间，可选 | 实际体验起止区间（年卡、机票等） |
| `localTz` | string，必填 | IANA 本地时区 |
| `merchant` | string，必填（**允许 `""`**） | 商户名；未知商户或现金可写空字符串 |
| `category` | string，必填非空 | 品类（如 `餐饮`、`软件订阅`） |
| `essential` | boolean，可选 | 卡 01“非刚需首笔”只统计显式 `essential: false` 的 `purchase` |
| `accountId` | string，必填非空 | 本方账户 ID |
| `counterAccountId` | string，可选 | 对手方账户 ID；双腿互转要求两腿互指（见 5.7） |
| `orderId` | string，可选 | 商户订单号 |
| `refundOf` | string，可选 | 原消费交易 `id`；不允许等于本条自己的 `id` |
| `transferPairId` | string，可选 | 互转配对组 ID；空串或纯空白视为未提供配对 ID |
| `subscriptionId` | string，可选 | 关联 `subscriptions[].id` |
| `itemId` | string，可选 | 关联耐用品 `id` |
| `projectId` | string，可选 | 关联项目 `id` |
| `reviewVerdict` | enum，可选 | `真浪费` / `买了安心` / `交了学费` / `说不清` |
| `unknownSource` | boolean，可选 | `true` 时进入未知来源待复核统计 |
| `evidenceIds` | string[]，必填 | 每个元素均为字符串 |
| `note` | string，可选 | 备注 |

#### `agentEvents`（`AgentEvent`）与 `usage` 全部字段

`kind` 枚举（9 种）：`prompt`、`tool_call`、`verification`、`permission_decision`、`compact`、`session_start`、`session_end`、`usage`、`subagent`。

| 字段 | 类型 / 必填 | 说明 |
|---|---|---|
| `id` | string，必填非空 | 事件 ID，唯一 |
| `kind` | enum，必填 | 上述 9 种 `AgentEventKind` 之一 |
| `sessionId` | string，必填非空 | 会话 ID |
| `ts` / `endTs` | ISO 时间，必填 / 可选 | 事件时间与可选结束时间 |
| `localTz` | string，必填 | IANA 时区 |
| `sourceTool` | string，必填非空 | 来源工具名（如 `Kimi Code`） |
| `taskId` | string，可选 | 任务分组 ID（有 `taskId` 才进入任务与救场分组统计） |
| `taskLayer` | enum，可选 | `coding` / `exploration` / `unknown`；同一任务按 `ts` 排序后首个填了 `taskLayer` 的事件决定该任务在 `byTaskLayer` 中的分层，未填归 `unknown` |
| `promptText` | string，可选 | 提示词文本；`human` 轮次判断见下方指标说明 |
| `inputKind` | enum，可选 | `human` / `tool_result` / `system_reminder` / `command_metadata` |
| `isSidechain` | boolean，可选 | 子 Agent / 分支链标记 |
| `toolName` | string，可选 | 工具名（如 `Bash`、`Edit`） |
| `callId` | string，可选 | 工具调用 ID |
| `argsFingerprint` | string，可选 | 参数指纹；同 `sessionId` 内同 `toolName + argsFingerprint` 连续失败 ≥3 记为循环（未填指纹的调用不打断也无法组循环） |
| `outcome` | enum，可选 | `success` / `failure` / `unknown` |
| `durationMs` | 整数，可选 | 非负毫秒 |
| `permissionMode` | string，可选 | 权限模式快照，不计入批准率分母 |
| `decision` | enum，可选 | `allow` / `deny`；只在 `kind: permission_decision` 时进批准决策分母 |
| `verificationPassed` | boolean，可选 | 验证是否通过 |
| `messageId` / `requestId` | string，可选 | usage 去重键的一部分 |
| `usage` | 对象，可选 | 若提供，`usage` 本身也是严格对象，下面 4 个 token 键**全部必填**，`model` 可选 |
| `usage.inputTokens` | 整数，使用 usage 时必填 | 非负 token 数 |
| `usage.outputTokens` | 整数，使用 usage 时必填 | 非负输出 token 数 |
| `usage.cacheReadInputTokens` | 整数，使用 usage 时必填 | 非负缓存读取 token 数（单列） |
| `usage.cacheCreationInputTokens` | 整数，使用 usage 时必填 | 非负缓存创建 token 数 |
| `usage.model` | string，可选 | 模型名（仅 JSON 字段；CSV 无 `model` 列） |
| `apiEquivalentCents` | 整数，可选 | 非负整数分；API 价目表等价估值 |
| `paidCents` | 整数，可选 | 非负整数分；显式实付金额 |
| `evidenceIds` | string[]，必填 | 字符串数组 |

**Agent 指标层的重要口径（`src/lib/agent.ts`）**：

- **usage 去重**：带 `usage` 或成本字段的事件为候选。有 `messageId` 或 `requestId` 时按 `messageId + requestId` 组合归并，否则按本条 `id` 归并。组内 token 取总 token（四项之和）最大的那条快照；`apiEquivalentCents` 取组内最大值；`paidCents` 对组内各条显式值**求和**（所以重复快照不要重复填实付）。
- **人类轮次 `isHumanPromptEvent`**：`kind === "prompt"` 且 `isSidechain` 不为真，且满足以下之一：`inputKind === "human"`；或未填 `inputKind` 但 `promptText` 去空格后非空。`tool_result` / `system_reminder` / `command_metadata` 和 sidechain 会被排除（计入 `excludedSystemOrTool`）。
- **三种时间**：会话墙钟取同 `sessionId` 首末事件区间并集；机器活跃取 `tool_call` / `subagent` 区间（无 `endTs` 用 `ts + durationMs`）并集；用户活跃把每条人类 prompt 向后计 15 分钟再取并集，另算最大并发会话数。墙钟不等于本人工作时长。
- **失败率与权限分母**：工具失败率分母只含 `outcome` 为 `success` 或 `failure` 的 `tool_call`（`unknown` 另列）。权限允许率分母只含 `kind === "permission_decision"` 且 `decision` 为 `allow`/`deny` 的事件；权限快照只进 `modeSnapshotsIgnored`。
- **可验证任务、救场与 Pass@1**：同一 `taskId` 至少有 1 条 `verification` 才算可验证任务。救场率分母 = 曾发生 `tool_call` 失败且可验证的任务数；分子 = 首次失败时刻之后有 `verificationPassed: true` 的任务数。`passAt1` 要求可验证任务数 ≥ `sampleMinDenominator`（默认 10），否则为 `null` 并降级为最多 3 个真实案例；另输出 `byTaskLayer.coding / exploration / unknown` 分层统计（同样各自门控 Pass@1）。

#### `gitCommits`（`GitCommit`）、`GitFileChange` 与归因四桶

| 字段 | 类型 / 必填 | 说明 |
|---|---|---|
| `sha` | string，必填非空 | 提交哈希，在 `gitCommits` 内唯一 |
| `repoId` | string，必填非空 | 仓库 ID（公开档不输出私库名） |
| `isPrivateRepo` / `isFork` | boolean，可选 | 私库 / fork 标记 |
| `authorName` | string，必填非空 | 作者显示名 |
| `authorEmail` | string，可选 | 作者邮箱，匹配 `settings.humanEmails` |
| `authorLogin` | string，可选 | 登录名，匹配 `humanLogins` / `agentLogins` / `botLogins` |
| `authorTs` / `committerTs` | ISO 时间，必填 | author date 与 committer date |
| `pushTs` | ISO 时间，可选 | push 时间 |
| `parents` | string[]，必填 | 父 SHA 数组；`length >= 2` 视为 merge commit |
| `message` | string，必填（**允许 `""`**） | 提交说明；公开档默认不输出原文 |
| `trailers` | string[]，必填 | 尾标数组，如 `["Co-authored-by: ..."]` |
| `patchId` | string，可选 | 补丁 ID，辅助同补丁去重和交叉验证 |
| `files` | 对象数组，必填 | `GitFileChange[]`，每个元素为严格对象 |
| `files[].path` | string，必填非空 | 文件路径 |
| `files[].added` / `files[].deleted` | 整数，必填 | 非负整数行数 |
| `files[].lockfile` / `generated` / `vendor` / `minified` / `formattingOnly` | boolean，可选 | 为 `true` 时不计 clean LOC；CSV 的 `filesJson` 元素同样拒绝未定义键 |
| `retainedCleanLines` | 整数，可选 | 非负整数；后续快照中近似留存的 clean 行数（用于卡 07） |
| `evidenceIds` | string[]，必填 | 证据 ID 数组 |

**提交四桶归因（`classifyCommit`）**：`AttributionBucket` 为 `'human' | 'agent' | 'ci_bot' | 'unknown'`。计算时不读取提交上预存的桶字段，而是按以下顺序判定（登录名/邮箱比较转小写）：

1. **`ci_bot`**：`authorLogin` 在 `settings.botLogins` 中（忽略大小写），或 login / `authorName` 以 `[bot]` 结尾，或命中 `dependabot` / `renovate` / `github-actions` 特征。
2. **`agent`**：非 bot 且 `authorLogin` 在 `settings.agentLogins` 中。
3. **`human`**：非以上两类，且 `authorLogin` 在 `humanLogins` 中或 `authorEmail` 在 `humanEmails` 中。尾标不改变命运，而是单独计算 `localCoauthEvidence`：有 `Co-authored-by:` 或 `Made-with:` 尾标（不区分大小写）且 `patchId` 在已核验列表中为 `cross_verified`，仅有尾标为 `trailer_only`，无尾标为 `null`。
4. **`unknown`**：名单都没匹配上（即使带协作尾标也归 `unknown`，尾标另作子统计）。

Git 清洗与 LOC 口径：先按 `authorTs` 和 `timeZone` 过滤年份；排除 `isFork && parents.length < 2`；按 `sha` 去重（保留 `authorTs` 较早者），再按非空 `patchId` 去重（同样保留较早者）。占比分母 `nonBotCommitCount` 为剔除 `ci_bot` 后的提交数。clean LOC 只统计非 Bot 且非 merge 提交，并排除带排除标记的文件、常见 lockfile 文件名（如 `package-lock.json`、`pnpm-lock.yaml`、`Cargo.lock` 等）、`vendor/` 目录和 `.min.js` / `.bundle.js` 文件。卡 07 的 `agentRelated`（`agent` 桶或有协作尾标的提交）**已排除 merge 提交**；近似留存只统计其中有 `retainedCleanLines` 的提交，无快照不补算。

PR 口径（`gitPullRequests` 与 `github_api`）：`pullRequests.dataAvailable` 在传入的 `gitPullRequests` 非空或 `sources` 中有 `github_api` 且 `connected: true` 时为 `true`。PR 按 `createdTs` 在 `timeZone` 下属于 `year` 过滤并按 `id` 去重（保留首条）；PR 归因 `classifyPullRequest` 只看 `authorLogin` 是否命中 bot / agent / human 名单（不看邮箱），分 `human` / `agent` / `ci_bot` / `unknown`，`ci_bot` 单独排除。PR 数据未接入时，第 09 卡会标 `degraded_cases` 并明确显示“PR 数据未接入（PR 四桶待补录）”（演示数据就是这样设计的）。

#### `gitPullRequests`（`GitPullRequest`）字段

| 字段 | 类型 / 必填 | 说明 |
|---|---|---|
| `id` | string，必填非空 | PR ID，在数组内唯一 |
| `repoId` | string，必填非空 | 仓库 ID |
| `authorLogin` | string，可选 | 作者登录名 |
| `createdTs` / `mergedTs` | ISO 时间，必填 / 可选 | 创建与合并时间 |
| `state` | enum，必填 | `open` / `merged` / `closed` |
| `kind` | enum，可选 | `feature` / `fix` / `test` / `review` / `other` |
| `evidenceIds` | string[]，必填 | 证据 ID 数组 |

#### `subscriptions`（`Subscription`）字段

| 字段 | 类型 / 必填 | 说明 |
|---|---|---|
| `id` | string，必填非空 | 订阅 ID，唯一（与交易 `subscriptionId` 对应） |
| `name` | string，必填非空 | 订阅名称 |
| `category` | string，必填非空 | 订阅品类 |
| `currency` | string，必填 | 三位大写币种 |
| `startMonth` | `month`（`YYYY-MM`），必填 | 开始月份 |
| `endMonth` | `month`（`YYYY-MM`），可选 | 结束/停扣月份（扣款止不一定等于退订成功，见卡 03 边界） |
| `monthlyPriceCents` | 整数，必填 | 基准月费，非负整数分 |
| `priceChanges` | 对象数组，必填 | 每项严格为 `{ "month": "YYYY-MM", "monthlyPriceCents": 非负整数 }`（两键均必填、拒绝额外键） |
| `activeMonths` | string[]，必填 | 每个元素都是合法 `YYYY-MM`（有活跃使用记录的月份） |
| `linkedAgentTool` | string，可选 | 关联 Agent 工具名 |
| `evidenceIds` | string[]，必填 | 证据 ID 数组 |

#### `durableItems`（`DurableItem`）与事件字段

| 字段 | 类型 / 必填 | 说明 |
|---|---|---|
| `id` | string，必填非空 | 物品 ID，唯一（与交易 `itemId` 对应） |
| `name` | string，必填非空 | 物品名称 |
| `events` | 对象数组，必填 | `DurableItemEvent[]`，每项为严格对象 |
| `events[].kind` | enum，必填 | `buy` / `repair` / `refund` / `transfer` |
| `events[].date` | `dateOrIso`，必填 | 合法 `YYYY-MM-DD` 或带时区 ISO 时间 |
| `events[].costCents` | 整数，可选 | 非负整数分 |
| `events[].note` | string，可选 | 备注 |
| `events[].evidenceIds` | string[]，必填 | 证据 ID 数组（无则写 `[]`） |

#### `projects`（`Project`）字段与六态枚举

项目展示六态枚举：`newborn`（新生）、`long_running`（长跑）、`restarted`（重启）、`hibernating`（冬眠）、`laid_down`（光荣放下）、`in_progress`（在途）。注意 `projects[].manualState` **只允许** `hibernating` 或 `laid_down` 两个值；其余四态由规则计算（日期与时区算法见 [2.4 项目六态认领](#子分区-2项目六态认领)）。

| 字段 | 类型 / 必填 | 说明 |
|---|---|---|
| `id` | string，必填非空 | 项目 ID，唯一 |
| `name` | string，必填非空 | 项目名 |
| `repoId` | string，可选 | 关联仓库 ID |
| `isPrivateRepo` / `isFork` | boolean，可选 | 私库 / fork 标记 |
| `createdAt` | ISO 时间，必填 | 创建时间（工作台日期框存为当地时区 00:00 ISO） |
| `lastActiveAt` / `endedAt` | ISO 时间，可选 | 最近活跃 / 结束时间（带时区 ISO） |
| `manualState` | enum，可选 | 仅 `hibernating` 或 `laid_down` |
| `notPlanned` | boolean，可选 | 合理放下 / 不再计划标记 |
| `restartCount` | 整数，可选 | 非负重启次数 |
| `evidenceIds` | string[]，必填 | 证据 ID 数组 |

#### `memories`（`MonthlyMemory`）全部 15 字段

| 字段 | 类型 / 必填 | 说明 |
|---|---|---|
| `id` | string，必填非空 | 记忆 ID，唯一（界面每月默认 `mem-<年份>-<MM>`） |
| `month` | 整数，可选 | `1`–`12`；无月份的记忆可省略，但界面月份管理以 `month` 匹配 |
| `dateText` | string，可选 | 日期显示文本；JSON schema 不限制格式，工作台表单会按 `datePrecision` 校验非空值 |
| `datePrecision` | enum，必填 | `exact` / `month` / `season` / `unknown`（界面中文标签依次为精确到日 / 只记到月 / 季节/季度 / 时间记不清） |
| `text` | string，必填（**允许 `""`**） | 记忆正文；进入 `trusted` 明细时要求 `text.trim()` 非空且未 `skipped` |
| `sensory` | string，可选 | 感官线索文本 |
| `whoAlias` | string，可选 | 涉及他人昵称/代号；`trim()` 后非空才触发 `trusted` 的 `bystanderConsent` 要求 |
| `linkedIds` | string[]，必填 | 手工关联 ID 数组；对暗卡必须清空为 `[]`（工作台会自动清空），暗卡值也不会进入第 12 卡 `evidenceIds` |
| `visibility` | enum，必填 | `self` / `trusted` / `public` |
| `allowEvidenceLink` | boolean，必填 | 暗卡为 `false`；`isDarkMemory` 判定为 `isDarkCard` 为真或 `allowEvidenceLink` 为假 |
| `bystanderConsent` | boolean，必填 | 旁观者同意标记；仅在 `whoAlias` 非空时作为 `trusted` 放行的必要条件 |
| `skipped` | boolean，可选 | `true` 表示跳过 / 不答 |
| `isDarkCard` | boolean，可选 | 显式暗卡标记 |
| `theme` | string，可选 | 月度主题名 |
| `caption` | string，可选 | 月度票贴短标题（`memoryTitleLabel` 优先取非空白 `caption`，其次 `theme`，再默认 `本人月度记忆`） |

#### `links`、`cardOverrides` 与 `settings` 字段

| 字段路径 | 类型 / 必填 | 说明 |
|---|---|---|
| `links[].id` | string，必填非空 | 关联 ID，唯一 |
| `links[].src` / `links[].dst` | string，必填非空 | 起点与终点 ID（工作台新增手动关联禁止两者相等） |
| `links[].method` | enum，必填 | `explicit_id` / `path` / `time` / `semantic` / `manual` |
| `links[].triageScore` | number，必填 | 0–1 有限数值；仅排序用，不是概率 |
| `links[].evidenceIds` | string[]，必填 | 证据 ID 数组 |
| `links[].status` | enum，必填 | `proposed` / `confirmed` / `rejected` / `partial` |
| `links[].userShareRatio` | number，可选 | 0–1 归属比例（如 `0.5` 表示 50%） |
| `links[].stage` | enum，可选 | `purchase` / `config` / `session` / `diff` / `verification`（对应界面五段链环节标签） |
| `cardOverrides[].cardId` | string，必填非空 | 固定格式 `card-01`–`card-12`，在 `cardOverrides` 中唯一（重复会报错） |
| `cardOverrides[].userText` | string，可选 | 非空白 trim 后覆盖票面正文；空串/纯空格视为未覆盖而回退默认文案 |
| `cardOverrides[].privacy` | enum，可选 | `self` / `trusted` / `public`；缺省时卡片默认 `privacy: "self"` |
| `cardOverrides[].hidden` | boolean，可选 | 为 `true` 时该卡从 `generateStoryCards` 返回数组中剔除（即不进入导出）；工作台目录和编辑页使用保留隐藏卡的视图函数，所以隐藏卡仍可在工作台里被看见并恢复 |
| `settings.quietThresholdDays` | 整数，必填 | ≥1 天（默认 180；界面表单限制 1–2000） |
| `settings.humanLogins` | string[]，必填 | 本人 Git 登录名列表 |
| `settings.humanEmails` | string[]，必填 | 本人提交邮箱列表 |
| `settings.agentLogins` | string[]，必填 | Agent 作者登录名列表 |
| `settings.botLogins` | string[]，必填 | Bot 登录名列表（默认含 `dependabot[bot]`、`renovate[bot]`、`github-actions[bot]`） |
| `settings.sampleMinDenominator` | 整数，必填 | ≥1（默认 10；界面表单限制 1–1000），最小样本分母 |

#### `StoryCard`（派生卡片对象，不需要手工写进项目 JSON）

`generateStoryCards(data)` 根据输入和 `cardOverrides` 生成卡片对象（遇到 `override.hidden === true` 的卡片返回 `null` 并过滤掉）。每张卡的 28 个字段为：`id`（`card-01`–`card-12`）、`number`（1–12）、`actId`（`act-1`–`act-4`）、`actTitle`、`title`、`primaryTag`（主标签）、`tags`（`原始记录` / `候选关联` / `我的补录` 三标签）、`status`（`ready` / `degraded_cases` / `awaiting_input`）、`metricKey`（指标键）、`metrics`（指标字典，值为 `number | string | null`）、`denominators`（分母字典）、`evidenceIds`（证据 ID 数组）、`caseStudyIds`（真实案例 ID 数组）、`front`（含 `symbol`、`headline`、`userText`、`visualNote`）、`back`（含 `legend`、`formula`、`denominatorNote`、`coverage`、`missingSources`、`exclusions`、`boundaries`）、`privacy`（`self`/`trusted`/`public`）和 `isDemo`（是否演示卡）。图例项 `CardLegendItem` 的 3 个字段为 `label`、`value`、`shape`（`solid` 实心 / `hollow` 空心 / `hatch` 斜线）。项目 JSON 只保存输入和 `cardOverrides`。

### 5.3 CSV 通用规则与三份模板

三类 CSV 解析器遵循同一底层规则（`src/lib/csv.ts`）：

- **编码与换行**：UTF-8，首字符可有 UTF-8 BOM（`\uFEFF`，解析器自动剥掉）或没有；换行支持 `LF` 或 `CRLF`。
- **引号与逗号（RFC 4180）**：字段含英文逗号、换行或双引号时，必须用英文双引号 `"` 包住整格，内部双引号写成 `""`。支持字段内嵌换行。闭引号后只能接逗号、换行（或少量空白）直到换行，不能紧跟普通字符。
- **列数必须一致**：每一行解析出的单元格数都必须与表头列数完全一致（多打一个尾逗号也会报“列数不一致”）。完全空白的尾部行会被跳过。
- **表头规则**：首行必须是表头（不允许像银行原始导出那样在前几行放中文说明）。表头名前后空格会被 `.trim()` 去除，但去空格后的**名字拼写必须精确且区分大小写**；不允许重复表头（如 `id,id`）。
- **必需表头与可选表头**：`CSV_FORMAT_SPECS` 中 `requiredColumns` 列出的必需表头必须在首行存在，缺任一列即报 `缺少必需列：...`。其他支持列（可选列）允许整列不出现在首行——省略后按空单元格处理（例如 `merchant` 省略时 JSON 里填 `""`，`evidenceIds` 省略时填 `[]`）。推荐直接使用完整表头，不要删列。
- **多余列与单元格空格**：首行若有多出的自定义列名，只要每行列数一致就不会报“未知表头”， typed 解析器只读取已知键；但为了少出错，不建议加多余列。单元格**内容**不会自动 `.trim()` 后再校验（例如 `kind` 写成 `purchase ` 会判枚举无效），请避免首尾空格。
- **空模板**：只含一行表头的文件完全合法，三个 `parse*Csv` 函数都返回空数组 `[]`；在工作台点「解析并合并」时得到成功报告 `importedCount: 0`，不改动当前项目。

三类完整推荐表头（顺序与 `CSV_FORMAT_SPECS` 的 `headers` 完全一致）：

```csv
id,kind,amount,currency,tsAuth,tsPost,experienceStart,experienceEnd,localTz,merchant,category,essential,accountId,counterAccountId,orderId,refundOf,transferPairId,subscriptionId,itemId,projectId,reviewVerdict,unknownSource,evidenceIds,note
```

```csv
id,kind,sessionId,ts,endTs,localTz,sourceTool,taskId,taskLayer,promptText,inputKind,isSidechain,toolName,callId,argsFingerprint,outcome,durationMs,permissionMode,decision,verificationPassed,messageId,requestId,inputTokens,outputTokens,cacheReadInputTokens,cacheCreationInputTokens,apiEquivalentCents,paidCents,evidenceIds
```

```csv
sha,repoId,authorName,authorEmail,authorLogin,authorTs,committerTs,pushTs,parents,message,trailers,isFork,patchId,isPrivateRepo,filesJson,retainedCleanLines,evidenceIds
```

### 5.4 `transactions.csv` 逐列说明（24 列）

必需表头且单元格非空（8 列）：`id`、`kind`、`amount`、`currency`、`tsAuth`、`localTz`、`category`、`accountId`。其余为可选列或允许空值单元格。

| 列名 | 表头与值要求 | 格式 / 枚举 | 说明 |
|---|---|---|---|
| `id` | 必需表头，值必填非空 | 字符串，文件内唯一 | 交易 ID |
| `kind` | 必需表头，值必填 | 11 种 `TransactionKind`（见 5.2） | 决定消费/退款/互转等口径 |
| `amount` | 必需表头，值必填 | 十进制元字符串，最多两位小数，如 `19.90` | 退款也填正数；精确转 `amountCents` |
| `currency` | 必需表头，值必填 | 三位大写字母，如 `CNY` | 非默认币种（界面固定 CNY 口径）不计入人民币汇总，另计 `currencyExcludedCount` |
| `tsAuth` | 必需表头，值必填 | 带时区 ISO 时间 | 刷卡 / 下单时间 |
| `tsPost` | 可选 | 带时区 ISO 或留空 | 入账时间 |
| `experienceStart` | 可选 | 带时区 ISO 或留空 | 体验开始时间 |
| `experienceEnd` | 可选 | 带时区 ISO 或留空 | 体验结束时间 |
| `localTz` | 必需表头，值必填 | IANA 时区名 | 本地日界时区 |
| `merchant` | 可选（值可空） | 文本，含逗号须引号包裹 | 留空或缺列时输出 `merchant: ""` |
| `category` | 必需表头，值必填非空 | 品类文本 | 品类名 |
| `essential` | 可选 | `true` / `false` / 空 | `purchase` 且显式 `false` 才进非刚需首笔候选 |
| `accountId` | 必需表头，值必填非空 | 账户 ID | 本方账户 |
| `counterAccountId` | 可选 | 账户 ID 或空 | 互转配对时须与对方 `accountId` 互指 |
| `orderId` | 可选 | 订单号或空 | 订单标识 |
| `refundOf` | 可选 | 原交易 `id` 或空 | `refund` 关联原购买；导入器不检查“引用的 ID 是否在本批文件里存在”，匹配逻辑在指标层处理 |
| `transferPairId` | 可选 | 配对组 ID 或空 | 严格双腿配对组键（见 5.7）；空串不写入字段 |
| `subscriptionId` | 可选 | 订阅 ID 或空 | 关联订阅 |
| `itemId` | 可选 | 耐用品 ID 或空 | 关联耐用品 |
| `projectId` | 可选 | 项目 ID 或空 | 关联项目 |
| `reviewVerdict` | 可选 | `真浪费` / `买了安心` / `交了学费` / `说不清` 或空 | 卡 04 判词 |
| `unknownSource` | 可选 | `true` / `false` / 空 | 现金/代付归属未知标记 |
| `evidenceIds` | 可选 | 分号分隔 ID，如 `ev1;ev2` | 留空得 `[]` |
| `note` | 可选 | 文本（含逗号加引号） | 备注 |

### 5.5 `agent-events.csv` 逐列说明（29 列）

必需表头且单元格非空（6 列）：`id`、`kind`、`sessionId`、`ts`、`localTz`、`sourceTool`。

| 列名 | 表头与值要求 | 格式 / 枚举 | 说明 |
|---|---|---|---|
| `id` | 必需表头，值必填非空 | 字符串，文件内唯一 | 事件 ID |
| `kind` | 必需表头，值必填 | `prompt` / `tool_call` / `verification` / `permission_decision` / `compact` / `session_start` / `session_end` / `usage` / `subagent` | 事件类型 |
| `sessionId` | 必需表头，值必填非空 | 字符串 | 会话 ID |
| `ts` | 必需表头，值必填 | 带时区 ISO 时间 | 事件时间 |
| `endTs` | 可选 | 带时区 ISO 或空 | 结束时间 |
| `localTz` | 必需表头，值必填 | IANA 时区名 | 本地时区 |
| `sourceTool` | 必需表头，值必填非空 | 工具名 | 来源 Agent 工具 |
| `taskId` | 可选 | 字符串或空 | 任务分组；不填则不进任务/救场统计 |
| `taskLayer` | 可选 | `coding` / `exploration` / `unknown` 或空 | 编码/探索/未知分层 |
| `promptText` | 可选 | 文本（引号翻倍、含逗号加引号） | 提示词文本 |
| `inputKind` | 可选 | `human` / `tool_result` / `system_reminder` / `command_metadata` 或空 | 输入来源；与 `isSidechain`、`promptText` 一起决定人类轮次 |
| `isSidechain` | 可选 | `true` / `false` / 空 | 子链标记 |
| `toolName` | 可选 | 工具名字符串 | 工具调用名称 |
| `callId` | 可选 | 调用 ID 字符串 | 调用标识 |
| `argsFingerprint` | 可选 | 参数字符串/指纹 | 连续同参失败循环识别键的一部分 |
| `outcome` | 可选 | `success` / `failure` / `unknown` 或空 | 结果；失败率只算 `success`+`failure` 分母 |
| `durationMs` | 可选 | 非负整数字符串 | 毫秒耗时 |
| `permissionMode` | 可选 | 权限模式字符串 | 快照，不进批准率 |
| `decision` | 可选 | `allow` / `deny` 或空 | 明确权限决策（`permission_decision` 事件用） |
| `verificationPassed` | 可选 | `true` / `false` / 空 | 验证是否通过（用于救场与 Pass@1 计算） |
| `messageId` | 可选 | 字符串 | usage 归并键组成之一 |
| `requestId` | 可选 | 字符串 | usage 归并键组成之一 |
| `inputTokens` | 可选 | 非负整数或空 | 输入 token |
| `outputTokens` | 可选 | 非负整数或空 | 输出 token |
| `cacheReadInputTokens` | 可选 | 非负整数或空 | 缓存读 token |
| `cacheCreationInputTokens` | 可选 | 非负整数或空 | 缓存写 token |
| `apiEquivalentCents` | 可选 | **非负整数分** | API 等价估值（不是元，不是实付） |
| `paidCents` | 可选 | **非负整数分** | 显式实付金额 |
| `evidenceIds` | 可选 | 分号分隔 ID | 证据列表 |

四个 token 列中只要**任意一个填了非负整数**就会生成 `usage` 对象，未填的其他三个 token 补 `0`（CSV 没有 `model` 列，因此不会生成 `usage.model`）。

### 5.6 `commits.csv` 逐列说明（17 列）

必需表头且单元格非空（5 列）：`sha`、`repoId`、`authorName`、`authorTs`、`committerTs`。

| 列名 | 表头与值要求 | 格式 / 枚举 | 说明 |
|---|---|---|---|
| `sha` | 必需表头，值必填非空 | 提交哈希，文件内唯一 | 提交唯一键；与现有项目重复 SHA 的合入时跳过 |
| `repoId` | 必需表头，值必填非空 | 仓库 ID | 仓库标识 |
| `authorName` | 必需表头，值必填非空 | 作者名 | 作者显示名（`[bot]` 结尾也参与 bot 识别） |
| `authorEmail` | 可选 | 邮箱或空 | 匹配 `humanEmails` |
| `authorLogin` | 可选 | 登录名或空 | 四桶归因名单匹配依据 |
| `authorTs` | 必需表头，值必填 | 带时区 ISO 时间 | 提交年份筛选与月度归属依据 |
| `committerTs` | 必需表头，值必填 | 带时区 ISO 时间 | committer date |
| `pushTs` | 可选 | 带时区 ISO 或空 | push 时间 |
| `parents` | 可选 | 分号分隔 SHA，如 `p1;p2` | 留空得 `[]`；≥2 个元素按 merge 处理 |
| `message` | 可选 | 文本（含逗号/换行加引号） | 留空解析为 `""`（JSON 字段仍必填存在） |
| `trailers` | 可选 | 分号分隔尾标 | 尾标若含分号请避免；含英文逗号时整格加双引号 |
| `isFork` | 可选 | `true` / `false` / 空 | `true` 且非 merge 时指标层排除 |
| `patchId` | 可选 | 补丁 ID 或空 | 跨提交同补丁去重辅助 |
| `isPrivateRepo` | 可选 | `true` / `false` / 空 | 私库标记 |
| `filesJson` | 可选 | JSON 数组字符串，整格按 CSV 规则转义引号 | 留空得到 `files: []`；非空必须是 JSON 数组，且每个元素通过严格 `GitFileChange` 校验（只允许 `path`、`added`、`deleted` 和 5 个布尔排除标记键，`path` 非空，`added`/`deleted` 为非负整数，布尔标记若写不能是字符串） |
| `retainedCleanLines` | 可选 | 非负整数或空 | 近似留存行数 |
| `evidenceIds` | 可选 | 分号分隔 ID | 证据列表 |

`filesJson` 的 JSON 本体示例：

```json
[{"path":"src/a.ts","added":12,"deleted":3,"lockfile":false}]
```

放进 CSV 单元格时，外层包一对双引号，内部每个双引号写成两个双引号，因此 `.csv` 里实际文本是：

```csv
"[{""path"":""src/a.ts"",""added"":12,""deleted"":3,""lockfile"":false}]"
```

### 5.7 退款、严格双腿转账配对与对账口径

以下规则直接对应 `src/lib/finance.ts`：

- **日常消费与净额**：`purchase` 和 `fee` 都进入 `grossPurchaseCents` 和品类毛额（`fee` 另在 `feeCents` 单列汇总），`netConsumptionCents = grossPurchaseCents - refundCents`。`income` 只计入 `incomeCents`，不进日常消费。卡 01 非刚需首笔只取 `kind === 'purchase'` 且 `essential === false` 的记录按 `tsAuth` 升序第一条。
- **退款回原品类**：`kind: "refund"` 金额写正数。当 `refundOf` 指向一条存在的 `purchase` 或 `fee` 交易（原交易不要求币种/年份在同组，按传入 `transactions` 的 `byId` 找，但当前退款本身须落在年报年份与主币种统计范围内才计入合计）时，退款**强制冲减原交易的 `category`**（哪怕退款记录自己写了别的 `category`），原品类 `netCents` 减少，同时累计退款总额。匹配不上（无 `refundOf`、找不到原交易或原交易不是 purchase/fee）时，按退款自身 `category` 冲减，并把退款 ID 放进 `refunds.unmatchedIds` 与 `pendingReview.unpairedRefundIds`。JSON 导入明确拒绝 `refundOf === id`（自己退给自己）。
- **五类非消费资金移动**：`transfer`、`credit_card_repayment`、`investment`、`deposit`、`loan_principal` 不计入日常消费，而计入 `excludedMoneyMovementCents` 与 `excludedByKindCents`（注意：双腿互转的两条 `transfer` 各自金额都会加进这个“已排除本金流动总额”展示数，所以该展示数包含两条腿；内部对应的是“排除了多少资金流水”，不是单向资金净流出）。`adjustment` **不在**这五类排除名单里，只有明确核对口径时才用。
- **严格双腿转账配对（重点更新，不再是 `pairId` 下 ≥2 条就算配对）**：

  配对扫描范围为 `yearMatched`（按所选 `timeBasis` 在 `localTz` 下属于年报年份的全部交易，**先按年份取范围再做配对，而不是只在 CNY 子集里找配对**，这样跨币种两腿才会因币种不同而被识别为异常）。
  - **分组方式**：`kind === "transfer"` 的记录中，凡 `transferPairId` 是非空白字符串的，按该 `transferPairId` 归为一组（`hasExplicitPairId: true`）；没有 `transferPairId` 或只有空白字符的 `transfer` **每条单独成组**，其 `pairId` 记为 `""`（不会把两个都没填 `pairId` 的单腿误凑成一对）。`credit_card_repayment` **完全不参与这个互转双腿分组**（它始终按还款类排除出日常消费）。

  同一组要成为 `pairedGroupIds` 中的有效配对，必须**同时满足**下列条件（对应 `pairIssues[].reasons` 中的中文原因也一并列出）：
  1. 显式提供了非空白 `transferPairId`；否则原因：`未提供 transferPairId，无法成对核验，转入人工待办`。
  2. 组内 `transfer` 腿数**恰好等于 2**（缺腿 1 条、多腿 3 条都不行）；否则原因：`转账腿数须恰好为 2，当前为 <N>（缺腿、重复或歧义）`。
  3. 两腿 `currency` 完全相同（唯一币种集合大小为 1）；否则原因：`转账两腿币种不一致`。跨币种换汇不会自动折算配对。
  4. 两腿 `amountCents` 完全相等（唯一金额集合大小为 1）；否则原因：`转账两腿金额不等`。
  5. 两腿 `accountId` 都非空且互不相同；否则原因：`转账两腿须属于不同账户`（同一张卡转自己不算有效互转配对）。
  6. 两腿 `counterAccountId` 都非空且**互指对方账户**：`a.counterAccountId === b.accountId` 且 `b.counterAccountId === a.accountId`；否则原因：`counterAccountId 未与对腿 accountId 互指`。
  7. 不存在重复 ID 歧义：组内 `id` 互不重复，且这些腿 ID 在 `yearMatched` 全局的出现次数都不超过 1；否则原因：`存在重复交易 ID 或配对歧义`（正常 JSON 导入已拦截同数组重复 ID，这里是指标层的额外防线）。

  - **未通过检查时的输出**：该组进入 `transfers.pairIssues`，结构为 `{ "pairId": "<组ID或无ID时为空串>", "legIds": [...去重腿ID], "reasons": [...上述全部命中原因] }`；该组所有腿 ID 并入 `transfers.unpairedIds`（最终结果去重）和 `pendingReview.unpairedTransferIds`（与 `unpairedIds` 同一数组内容）。
  - **通过检查时的输出**：`pairId` 加入 `transfers.pairedGroupIds`（最终按字典序排序），不进入 `pairIssues` 和未配对列表。未配对与未配平本身**不会让 CSV 或 JSON 导入失败**（它们不属于 schema 类型错误），而是进入指标层的待复核结果，提醒你在清洗后补全或修正。
  - 本仓库 `transactions.csv` 中的 `tx_tr_a` / `tx_tr_b`（`pair_jan_01`，两腿金额 5000.00 元、币种 CNY、账户 `acct_bank` ↔ `acct_alipay` 互指）已实测进入 `pairedGroupIds` 且 `pairIssues` 为空。

- **现金与未知去向**：`cash_withdrawal` 单独计入 `cashWithdrawalCents`，固定标签“现金提取，去向未知”，不进净消费。`unknownSource: true` 或 `purchase` 但 `merchant.trim() === ""` 的交易金额计入 `unknownSourceCents` 并进入 `pendingReview.unknownSourceIds`。
- **账户平账公式**：`reconcileAccount` 使用整数分：`expectedClosingCents = openingCents + incomeCents - expenseCents + adjustmentCents`，`differenceCents = closingCents - expectedClosingCents`，差额为 0 才算 `balanced: true`。任何输入不是整数安全整数会直接抛错。解析通过不等于账务已平账。

### 5.8 导入错误处理与界面反馈

底层解析器（`parseTransactionsCsv`、`parseAgentEventsCsv`、`parseGitCommitsCsv`）和 JSON 导入器（`importYearbookJson`）都采用**先完整校验、后返回数据**：只要存在任何一项问题就抛出 `DataImportError`，**不返回部分解析结果**。`DataImportError` 的 `.issues` 是 `{ path, message }[]` 数组，`.message` 文本格式固定为：

```text
导入失败（3 项）：
- schemaVersion: 必须是安全整数（范围 1–1），收到 2
- transactions[0].amountCents: ...
- ...
```

**界面上的呈现方式与原子性**：

- **首页导入 JSON 失败**：首页入口区上方出现红框「导入未完成」（`role="alert"`，内嵌 `<pre>` 显示错误全文），当前会话数据不变。
- **工作台导入 JSON 失败**：主区域出现红框「操作未完成」（`role="alert"`，右侧有「关闭提示」按钮），`<pre>` 显示 `文件「xxx」未通过项目 JSON 校验：` 加错误全文；原数据不变。若 `dirty` 为真，只有在 JSON **先通过校验**后才会弹原生确认框询问是否替换——坏文件根本不会触发替换确认框。
- **工作台 CSV 解析或合并失败**：顶部出现「操作未完成」错误条，同时对应 CSV 面板下方出现红框报告（`role="alert"`），显示汇总消息、`本次有 N 项校验错误，未写入任何记录。请修正后重试。` 和最多 100 条 `path：message` 列表；原有交易/事件/提交、来源状态和 `dirty` 标记保持不变。可点报告旁「收起报告」或顶部「关闭提示」清理提示，修改 CSV 后重新选择文件或粘贴并点「解析并合并」。

**CSV 错误 `path` 示例**：`parseTransactionsCsv` / `parseAgentEventsCsv` / `parseGitCommitsCsv` 的字段级路径写作 `rows[<n>].<字段名>`（例如首条数据行 `id` 为空时常见 `rows[1].id`；具体请同时看消息文字定位），底层行列数错误的 `message` 会直接写明“第 X 行”。低层引号错误路径形如 `line[<行号>]` 或 `rows[<起始行号>]`。

常见报错与修正对照表（均取自当前源码消息模板）：

| 报错消息关键词或示例 | 原因 | 修正方法 |
|---|---|---|
| `JSON 语法错误：...` | JSON 本身无法 `JSON.parse`（尾逗号、中文引号、少括号、拿 CSV 当 JSON） | 用代码编辑器检查语法；确保是纯 UTF-8 JSON 对象，顶层以 `{` 开头 |
| `未定义字段：xxx`（带路径如 `transactions[0].foo` 或 `foo`） | **任意一层对象**多了 schema 未声明的键（包括嵌套对象、`settings`、`usage`、`priceChanges` 项、`filesJson` 元素） | 对照第 5 节字段表删掉多余键；不要在 JSON 里自造注释键 |
| `缺少必需字段：xxx` | 某个必填键没写（例如 `memories[0].bystanderConsent`、`settings.botLogins` 或顶层数组漏写） | 按字段表补齐必需键；无值数组补 `[]`，可选布尔不要传 `null` 而是直接省略键 |
| `schemaVersion` 相关 `必须是安全整数（范围 1–1）` | 版本写成 `2` 或字符串 `"1"` | 改为数字 `1` |
| `year` 范围错误 / `year` 表单提示 | 年份不在 1900–2200 或不是整数 | 改成合法整数年份；界面新建空白年份表单范围相同 |
| `必须是布尔值 true/false，收到 ...` | JSON 布尔写成了 `"false"`、`0` 或 `null` | 写成不带引号的 JSON 布尔 `false` / `true` |
| `必须是字符串数组（元素均须为 string）` | `linkedIds` / `evidenceIds` / `parents` 里混了数字或 null，或把字符串数组写成了单个字符串 | 改为字符串数组，如 `["e1"]` 或 `[]` |
| `必须是安全整数（范围 0–...）` | JSON 金额或计数写了小数（如 `12.5`）、负数或浮点溢出 | 换算为整数分（分不丢精度）或非负整数 |
| `amount 必须为正十进制金额且最多两位小数` | CSV `amount` 写了 `1.234`、`-5`、`¥12`、`1,000` 或首尾空格 | 改为 `1.23`、`12.00` 这类纯十进制元字符串 |
| `币种须为三位大写字母` / `currency 须为三位大写字母` | `currency` 写成 `cny`、`RMB`（不是三字母代码问题可另核 ISO 代码）、`rmb` | 改为 `CNY`、`USD` 等三位大写代码 |
| `时间格式无效` / `须为带时区的 ISO 8601 时间` | 时间缺秒、无时区偏移、写成空格分隔，或日期本身不存在（如 2 月 30 日） | 改为 `2026-03-08T09:30:00+08:00` 格式 |
| `月份须为 YYYY-MM` | `startMonth` / `endMonth` / `activeMonths` / `priceChanges[].month` 写了 `2026-7` 或完整日期 | 改为 `2026-07`（两位月份、仅年-月） |
| `须为 YYYY-MM-DD 日期或带时区 ISO 时间` | `coverageStart` / `events[].date` 写了 `2026-03` 或非法日期 | 补成完整日期 `2026-03-01` 或带时区 ISO 时间 |
| `IANA 时区无效` | `localTz` 或 `timeZone` 不是合法 IANA 名 | 改为 `Asia/Shanghai`、`UTC` 等 |
| `枚举值无效：...；可选 ...` | `kind` / `status` / `visibility` / `reviewVerdict` 等值不在枚举列表（大小写、中英文不对） | 直接照抄报错消息里 `可选` 后列出的合法值 |
| `ID 重复：xxx`（含 `gitCommits` 的 `sha` 或 `cardOverrides` 的 `cardId` 重复） | 同一 JSON 数组内 ID 重复；或同一 CSV 文件内 `id`/`sha` 重复 | 合并或重编重复记录，保证唯一（注意 CSV **跨文件**重复是在工作台合并时静默跳过并报告，而单文件内部重复是报错） |
| `退款不能指向自身` | `refundOf` 与本条交易 `id` 相同 | `refundOf` 改为原购买记录的 `id` |
| `布尔值须为 true 或 false，收到：...` | CSV 布尔写了 `yes`、`1`、`True` | 改小写 `true`、`false` 或留空 |
| `须为非负整数，收到：...` | CSV 整数列（token、成本分、时长、留存行数）写了小数或负数 | 改为非负整数字符串 |
| `filesJson 不是合法的 JSON 数组` / `filesJson 必须是数组` / `filesJson[...]` 字段错误 | `filesJson` 内 JSON 语法错、写了单个对象而非数组，或元素含多余键、`added` 非整数、布尔标志写字符串 | 先单独生成合法 JSON 数组，再按 RFC 4180 规则转义双引号放进单元格 |
| `缺少必需列：...` | 首行缺必需表头或拼错表头 | 对照 5.3 完整表头或点「下载空表头模板 CSV」重新填 |
| `表头列重复：...` | 同一表头名（去空格后）出现两次 | 删除重复列 |
| `第 X 行列数为 ...，与表头列数 ... 不一致` | 某行多/少单元格（含字段内逗号没加引号、末尾多打逗号） | 含逗号字段整体加 `"..."`；去掉多余尾逗号 |
| `未闭合引号` / `字段中间出现未转义引号` / `闭引号后存在意外字符` | 引号没配对、字段中间的 `"` 没翻倍、闭引号后紧跟文字 | 字段内 `"` 写成 `""`；含引号字段整格用 `"..."` 包住 |
| `triageScore` / `userShareRatio` 范围错误 | 比例写成了 `50` 而不是 `0.5` | 改为 0–1 之间的小数（如 `0.5`） |
| `当前数据为虚构演示。禁止把真实 CSV 追加进虚构记录...`（或界面提示已阻止导入） | 在 `isFictionalDemo: true` 的演示数据集里尝试合并 CSV | 点「清除演示并转为真实年结（清空虚构记录）」后再导入 |

---

## 6. 隐私边界与公开分享检查清单

### 6.1 本地处理的真实边界

- **纯内存计算**：导入的 CSV 和 JSON 通过浏览器本地 `File.text()` 读取，在当前标签页的 JS 内存里解析、校验、计算和渲染；下载时本地构造 `Blob` 和 `URL.createObjectURL` 触发浏览器保存，随后撤销 URL。
- **不使用浏览器持久化存储**：代码不写 `localStorage`、`IndexedDB`（也不写 `sessionStorage` 做自动存档）。这是为了减少浏览器残留副本，代价是**刷新、关闭标签页或浏览器崩溃后，未导出的修改全部丢失**。`dirty` 标记只是内存里的状态，刷新后不会替你找回文件。
- **零上传、零第三方请求**：代码里不调用网络上传 API、不接外部 LLM 总结、不加载外部字体或统计脚本；现有测试专门断言源码与产物不含持久化存储 API、网络请求 API、外部 URL 和原始 HTML 注入。字体使用本机系统字体回退栈（Noto Sans SC / 思源黑体 / 苹方 / 微软雅黑等），不同电脑字形略有差异属正常。
- **显式保存方式**：唯一完整的保存方式是把「**项目 JSON**」下载到本地（顶栏「导出项目 JSON 备份」或导出中心「导出项目 JSON 并标记已保存」，文件名 `${year}-yearbook-project.json`）。**项目 JSON 是未按受众删减的完整档案**，包含所有明细、内部证据定位符、隐藏卡覆盖和全部补录——请放在代码仓库目录之外（如私人移动硬盘或受限目录），不要提交进 Git，不要直接发给别人或传网盘公开链接。
- **独立 HTML 的离线安全边界**：导出的独立 HTML 使用内联 CSS、无 `<script>`，并带 CSP `default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'` 和 `referrer: no-referrer`。它断网双击能完整打开且不会向外发请求；但 **`self` 档独立 HTML 里印着精确金额、商户和证据编号**，只应在本机打开。你可以在浏览器 DevTools → Network 面板观察加载过程：除本机静态资源（dev/preview 模式下）外不应出现外部域请求。

### 6.2 三道门要分清：卡片 `privacy`、记忆 `visibility` 与导出 `audience`

| 控制项 | 存在哪里 | 取值 | 作用 |
|---|---|---|---|
| 卡片 `privacy` | 卡片覆盖 `cardOverrides[].privacy`（默认 `self`） | `self` / `trusted` / `public` | 决定这张卡能通过哪一档导出受众的过滤（非 `self` 受众下低档位卡被排除） |
| 记忆 `visibility` | `memories[].visibility`（界面默认 `self`，勾选暗卡强制 `self`） | `self` / `trusted` / `public` | 决定单条记忆能否进入 `trusted` 明细列表（`public` 导出明细恒为空） |
| 导出受众 `audience` | 导出中心的内存状态（进入时默认 `self`） | `self` / `trusted` / `public` | 决定本次构建哪一套成品；不写入项目 JSON |

由此得出三条容易误解的事实：

1. 把某张卡 `privacy` 设为 `self` **不代表**你在导出中心选 `self` 时看不到它——`self` 受众导出所有未隐藏卡。它的作用是挡住 `trusted` / `public` 受众的普通卡列表（第 12 卡在 `trusted` 下有记忆壳补入例外）。
2. 项目 JSON 的导出**永远不看 `audience`**，所以拿项目 JSON 发给朋友 = 把完整明细（含隐藏卡、全部原始记录和未同意记忆）发给了对方。给朋友或公网交付应该用按受众构建的 HTML / Markdown / PNG / A5 PDF，而不是项目 JSON。
3. 隐藏卡（`hidden: true`）不进入 HTML、Markdown、PNG 和 A5 打印，但**仍在项目 JSON 和工作台预览里**；它只在内存与工作台中保留以便恢复，并不从 `YearbookData` 中删除。

三档受众的发布方式建议：

| 档位 | 谁能看 | 安全交付方式 |
|---|---|---|
| `self` 私享 | 只有本人 | 本地文件；项目 JSON 与 `self` HTML / MD / PDF 均按私享保管，不部署到公网 |
| `trusted` 指定朋友 | 你逐个确认过的人 | 加密离线压缩包（密码走另一渠道）或带真实登录/短期签名访问控制的链接；**不要直接传公开 Pages 或公开网盘目录**。压缩包里放受众投影后的 HTML/MD/PDF，不要顺手塞项目 JSON |
| `public` 公网陌生人 | 所有人、爬虫、搜索引擎与存档服务 | 按“全世界和爬虫都会下载并永久缓存”的标准检查后，只发布粗粒度公开版 |

`noindex`、`robots.txt`、私有仓库名或“页面上把按钮藏起来”都不是访问控制。私有 GitHub 仓库连接的 GitHub Pages 站点本身仍可能公网可访问。

### 6.3 假名化 ≠ 匿名化，代号门控也不是保险箱

- **假名化 ≠ 匿名化**：把姓名、商户或仓库换成哈希或 HMAC 稳定代号，只是换了标识符。熟人、同事已经知道你的城市、单位、作息和圈子，“稀有商户 + 大致季度 + 项目组合”足以重新识别你；个人年度数据每一行都是同一个人，跨人的 k-匿名思想在这里不适用。手机号等低熵值即使哈希也能被字典穷举。
- 同一页里长期一致的假名能串起轨迹；公开分享应优先删除或粗化标识，而不是换个假名保留完整细节。不要对任何人宣称“已脱敏 / 已假名化，所以绝对匿名”。
- **本工具的 `trusted` / `public` 卡片投影做得很保守（重建固定模板、清空指标字典和证据数组、替换文档标题与正文），但有三个地方仍需人看**：
  1. **`trusted` 月度记忆正文是原文输出**：通过 `getMemoriesForAudience` 过滤后的 `m.text` 和 `m.sensory` 会逐字进入 `trusted` 的 HTML、Markdown、A5 和 PNG（前 5 条）。它们不经过卡片那套固定模板替换。
  2. **`whoAlias` 门控只看 `whoAlias` 字段**：`whoAlias` 留空时不要求 `bystanderConsent`。如果你把他人姓名、绰号或可推断身份的细节写进了正文 `text` 却忘了填 `whoAlias`，这些文字会随该记忆一起进入 `trusted`（前提是 `visibility` 允许且未跳过）。反过来，`whoAlias` 字段本身不会被单独打印成行，但熟人看正文细节照样能认出是谁。
  3. **粗粒度聚合仍可能被交叉识别**：`public` 投影里的季度首次锚点、时段宽区间、补录覆盖档位、角色候选标签等，虽然都是宽档，但在极小的熟人圈子里叠加仍可能指向你；暗卡“是否存在”也会在公开版显示为“设有无痕暗卡（数量从略）”或“未设暗卡”。如果这件事本身就不想让人知道，把卡 12 设为 `public` 之前也请先想清楚，或者干脆在导出中心把卡 12 设为 `hidden`（隐藏状态对三种受众都生效）。

### 6.4 公开分享前逐卡检查清单

先做界面内检查，再做导出文件检查，两步都不能省：

1. **打开「导出中心」→ 选好目标受众 → 看「逐卡隐私检查清单」表**：确认每一行「在此受众下」的结果（`会导出` / `因隐私档位排除` / `因隐藏排除`）符合你的本意。特别注意卡 12 是否因 `trusted` 记忆壳被补进来。
2. **逐张检查第 01–12 卡（尤其是会进入目标受众的卡）**：

- [ ] **金额与收入**：`self` 版精确金额、余额、收入是否确认只在本地留？非 `self` 卡片本身已不输出精确金额，但 `trusted` 记忆正文里有没有你亲手写进去的具体工资、借款或他人转账数字？
- [ ] **精确时间**：精确时刻、深夜作息、固定通勤时间是否不该让目标受众知道？非 `self` 卡片表面只有季度/时段宽档，但 `trusted` 记忆 `dateText`（如 `"2026-03-14 22:40"`）会原样显示日期标签！公开前检查 `dateText` 是否写得太细（公开版根本不显示记忆明细）。
- [ ] **地点与路线**：常住地址、公司、经纬度、通勤路线是否从记忆正文、感官线索和卡片词中删除或粗化？
- [ ] **商户与敏感语境**：医疗、心理、宗教、政治、成人、约会、药房等商户信息，以及由此联想到的身体或精神状态，是否未出现在自定义记忆与文字里？工具本身禁止预填此类推断，但挡不住人手写。
- [ ] **私库与代码证据**：私有仓库名、分支、issue / PR 标题、客户代号、内部域名是否未写进覆盖正文或补录正文？
- [ ] **Prompt / 日志与秘密**：你的自定义文字里有没有贴过终端回显、工具输出或错误日志？搜一遍有没有 API Key（`sk-`、JWT）、`ghp_` 令牌、`AKIA`、PEM 私钥、数据库密码、`Cookie` / `Set-Cookie`？一旦真秘密外泄，**第一步是吊销并轮换密钥，不是删文件或删 commit**。
- [ ] **本机路径与身份**：`/Users/...`、`C:\Users\...`、电脑用户名、真实姓名、手机号、邮箱、内网 IP 是否已清掉？在导出文件上用编辑器 `Ctrl+F` 搜索一遍（项目 JSON 不要分享，分享的是投影后的成品）。
- [ ] **他人代号与同意**：每一条准备给 `trusted` 看的记忆，若涉及具体他人，`whoAlias` 是否如实填写、`bystanderConsent` 是否已征得本人同意并勾选？`whoAlias` 留空的记忆，正文和 `sensory` 里是否真的没有指向具体人的描述？
- [ ] **暗卡与隐藏**：暗卡 `visibility` 是否保持 `self`？不想进任何导出的卡片是否在卡片编辑页设为「隐藏此卡（不进导出）」？（隐藏卡仍留在本地项目 JSON 里，再次备份项目 JSON 时记得这是私享档案。）
- [ ] **最终成品全检**：
  - **HTML**：浏览器离线打开通读正背面，并用文本编辑器打开 `.html` 源码搜索未放行关键词；确认里面没有你自己的秘密（即使有 CSP，也不能保护文件内写死的文本不被读取）。
  - **Markdown**：粘贴到笔记软件前先通读一遍。
  - **PNG**：用图片查看器看 1080×1920 全图（不是只看缩略图），确认没有文字截断到只剩半句隐私、没有误选错卡片；本工具用 Canvas 重绘导出，不携带原截图的 EXIF/截屏角标。
  - **PDF**：先在「A5 版式屏幕预览」里翻完，再另存为 PDF 翻一遍；用 PDF 阅读器“全选复制”粘贴到记事本，确认没有你以为删掉、实际仍藏在文字层里的敏感句，检查批注/附件属性。不要用截图黑框盖住文字冒充删除。

---

## 7. 目录结构

项目源码解压后的目录结构如下（`node_modules/` 是 `npm install` 后生成的依赖目录，`dist/` 是 `npm run build` 后生成的静态产物目录，两者都被 `.gitignore` 忽略）：

```text
.
├── README.md                         # 本使用说明、操作路径与字段参考
├── package.json / package-lock.json  # npm 脚本与锁定依赖
├── tsconfig.json / tsconfig.node.json
├── vite.config.ts                    # Vite / Vitest 配置（127.0.0.1、关闭 sourcemap）
├── index.html                        # 页面入口 HTML
├── 2026个人年终总结项目计划.md        # 原始设计计划与口径来源
├── .gitignore                        # 忽略 node_modules、dist、私人原始快照目录等
├── public/
│   └── samples/                      # 公开的虚构样例与纯表头模板（会被复制到 dist/samples）
│       ├── yearbook-demo.json
│       ├── yearbook-blank.json
│       ├── transactions.csv
│       ├── agent-events.csv
│       ├── commits.csv
│       └── templates/
│           ├── transactions-template.csv
│           ├── agent-events-template.csv
│           └── commits-template.csv
├── src/
│   ├── main.tsx                      # React 挂载入口
│   ├── App.tsx                       # 首页/工作台切换、主导航、顶栏、错误框、原生确认框与隐藏打印册挂载
│   ├── styles.css                    # 暖纸油墨票卡样式、原生 dialog 样式、响应式与 @page A5 打印样式
│   ├── components/
│   │   ├── LandingPage.tsx           # 首页三入口、本地隐私承诺、四幕预览目录与继续当前年结
│   │   ├── CatalogView.tsx           # 四幕十二卡目录、四格口径摘要、隐藏/恢复入口
│   │   ├── CardStudio.tsx            # 单卡正背面预览、翻卡与键盘切卡、本人正文/隐私/隐藏编辑
│   │   ├── DataWorkbench.tsx         # 标题年份时区、归因参数、项目 JSON 覆盖导入、三类 CSV 合并与来源表
│   │   ├── ManualEntry.tsx           # 记忆/暗卡、项目六态认领、跨源候选四动作、小钱判词四个子分区
│   │   ├── ExportCenter.tsx          # 受众选择、5 种导出、A5 屏幕预览开关与逐卡隐私检查清单
│   │   ├── PrintBooklet.tsx          # A5 封面与小册页组件（屏幕预览和打印共用）
│   │   └── common.tsx                # 徽标、记忆列表、本地文件选择器与原生 ConfirmDiscardDialog
│   ├── hooks/
│   │   ├── studioState.ts            # 工作台状态、reducer、CSV 增量合并、演示隔离、项目日期与认领逻辑
│   │   └── useYearbookStudio.ts      # React hook 封装、dirty 时 beforeunload 提醒、指标 memo 与 JSON 备份下载
│   ├── types/
│   │   ├── yearbook.ts               # YearbookData、Transaction、StoryCard 等全部 TypeScript 类型
│   │   └── index.ts                  # 类型重导出
│   ├── data/
│   │   ├── empty.ts                  # createEmptyYearbook 空白工厂与 DEFAULT_SETTINGS
│   │   └── sample.ts                 # createFictionalSampleYearbook 虚构演示工厂（固定时间戳、完全确定）
│   └── lib/
│       ├── csv.ts                    # RFC4180 引号/逗号/换行/BOM CSV 解析与表头检查
│       ├── import.ts                 # CSV_FORMAT_SPECS、三类 CSV 解析、严格递归 JSON schema 校验
│       ├── errors.ts                 # DataImportError 与 ImportIssue 格式
│       ├── finance.ts                # 整数分财务指标、退款配对、严格双腿互转配对与账户对账
│       ├── agent.ts                  # Agent 用量归并、人类轮次、时间并集、权限/失败/救场与任务分层指标
│       ├── git.ts                    # 提交去重、四桶归因、clean LOC、留存、PR 指标与留白
│       ├── links.ts                  # 跨源 triageScore 权重、候选排序、实虚线规则与证据链
│       ├── cards.ts                  # 四幕十二卡规格、项目六态、记忆同意过滤与卡片生成器
│       ├── export.ts                 # 受众白名单投影、HTML/Markdown 渲染与 JSON 导出、Blob 下载
│       └── shareCard.ts              # 1080×1920 Canvas 分享卡绘制与 PNG Blob 导出
├── tests/                            # 核心单元测试（import/finance/agent/git/cards/export/shareCard/factory/app）
│   └── ui/                           # 工作台交互、状态机、记忆导出、同意门控与组件测试
└── dist/                             # 运行 npm run build 后生成（不入库），含 index.html、assets 和 samples
```

`.gitignore` 已经帮你忽略了 `inbox/`、`work/`、`normalized/`、`private-facts/`、`out/`、`*.sqlite`、`*.sqlite3`、`.env` 等常见本地数据文件，但 `.gitignore` 只是防误提交的第一道线，不能代替你检查 `git status` 和仓库内容。

---

## 8. 故障排查

### 8.1 安装、启动与构建

- **`npm install` 报 `EBADENGINE` 或 Node 版本不支持**：运行 `node -v`，确认是 20.19+ 或 22.12+。切换好 Node 版本后，删掉 `node_modules` 再执行 `npm install`（想严格按锁文件安装可用 `npm ci`）。
- **报错找不到 `package.json` / 当前目录不对**：用 `cd` 进入同时含有 `package.json`、`index.html` 和 `src/` 的那一层目录（解压 ZIP 后常多套了一层同名文件夹）。
- **端口 5173 被占用或打不开页面**：看终端实际打印的地址；也可显式换端口启动，例如 `npm run dev -- --port 5175`（Vite 参数通过 `--` 传给脚本）。确认运行命令的终端窗口没有被关掉。
- **`npm run preview` 提示 4173 被占用或打开的是旧页面**：先重新执行 `npm run build`，再执行 `npm run preview`；preview 默认监听 4173，若被占用加 `--port` 换端口，例如 `npm run preview -- --port 4180`，并按终端输出地址访问（preview 只服务 `dist/` 已构建的文件，改了源码不重新 build 不会生效）。
- **`npm test` 跑不完或想监听重跑**：验收标准命令是 `npm test`（即 `vitest run`，跑完自动退出）；`npm run test:watch` 是会一直挂着的开发监听模式，不要在验收脚本里用它。

### 8.2 导入、演示隔离与 CSV 报告

- **选的项目 JSON 提示 `未通过项目 JSON 校验` 或 `JSON 语法错误`**：先看「操作未完成」（工作台）或「导入未完成」（首页）框里的第一条路径。对照 `public/samples/yearbook-demo.json` 和第 5 节检查；常见原因是嵌套对象里多写了自定义键（`未定义字段`）、把可选字段写成 `null`、布尔写成了字符串或漏了必需数组/键。原数据没被改掉，改好文件后可直接重选。
- **想改卡片文字却只在 JSON 里加了一个顶层 `story` 字段**：schema 拒绝一切未定义顶层键（和嵌套键）。卡片文字请走工作台「卡片预览与编辑」右侧「本人正文」输入框，或写入 `cardOverrides`（`cardId` 为 `card-01`–`card-12`）后重新导入项目 JSON。
- **在演示里导入 CSV，发现「解析并合并」按钮是灰的**：这是刻意的保护。先去「数据工作台」点击黄色框里的「**清除演示并转为真实年结（清空虚构记录）**」，或在「四幕十二卡目录」演示横幅点「去清除演示并准备导入真实数据」跳转后再清除。清除后 `isFictionalDemo` 变为 `false`，按钮才会启用。若点清除弹出「当前有尚未导出的修改」确认框，不想丢修改就选「先导出项目 JSON 备份并继续」或「取消，保留当前修改」。
- **CSV 只有表头，点合并后没有新增数据**：这是正常结果。报告显示“CSV 只有表头，没有可导入的数据行”（`importedCount: 0`），状态为成功而不是错误。
- **导入 CSV 后提示“跳过 N 条重复 ID / SHA”**：工作台 CSV 是增量追加合并，凡当前项目里已经存在的交易/事件 `id` 或提交 `sha` 都会跳过、不覆盖旧行。想查看具体跳过了哪些，展开报告里的「查看跳过的重复 ID / SHA（N 个）」。如果文件名对应的行根本没出现在解析计数里，检查是不是文件选错了面板（例如把 `commits.csv` 选进了交易账单 CSV）。
- **CSV 报 `第 X 行列数 ... 不一致` 或 `未闭合引号`**：检查含英文逗号的商户名、备注、`message` 是否用英文双引号包住；`filesJson` 内部的 `"` 必须翻倍成 `""` 且整格再包一层 `"`。不要手工用空格或中文逗号代替 CSV 逗号分隔符。直接打开 `public/samples/` 下对应 CSV 照着格式写最稳。
- **CSV 报 `amount` 或 `Cents` 格式错误**：交易 CSV 的 `amount` 填**十进制元**（如 `32.00`，最多两位小数）；JSON 的 `amountCents` 与 Agent CSV 的 `apiEquivalentCents`/`paidCents` 填**整数分**。不要混单位。
- **导入后提示超过 100 条错误没显示全**：CSV 失败报告最多渲染前 100 个 `issues`，超出部分只显示“其余 N 项错误已省略显示”。先把前列出的表头/格式/整列性问题（如时区、金额格式）统一修好，再重新解析一次看剩余条目。
- **互转明明填了同一个 `transferPairId`，还是进了 `unpairedIds`**：按新版严格双腿规则核对 6 项——腿数恰好 2、`currency` 相同、`amountCents` 相等、`accountId` 不同、`counterAccountId` 互指对方 `accountId`、无重复 ID 歧义。想查具体哪项没过，可在浏览器控制台或 Node 测试里调用 `computeFinanceMetrics(transactions, { year: 2026 }).transfers.pairIssues`，每项 `reasons` 都写了中文原因；也可以在 JSON 里检查字段后重新导入。代码里的 `unpairedIds` 暂未直接铺在界面表格上，但目录指标与排除/待办口径会把未配对项隔离在确定结论之外。
- **退款没被算进预期的品类**：检查退款 `kind` 是否为 `refund`（不是负数 `purchase`），`refundOf` 是否填了原购买交易的 `id`；匹配成功后系统用**原交易的 `category`** 冲减。若 `refundOf` 指向的交易不在当前数据里，会落入未配对退款，按退款自己的 `category` 处理并记入 `unmatchedIds`。

### 8.3 补录、项目日期与隐私门控

- **保存月度记忆时报“请写下本月记得的小事……”**：非暗卡且非跳过时正文不能为空。如果这个月确实不想写，直接点「直接标为“不答 / 跳过”」；如果想留一张没有任何证据也不写长文的暗卡，勾选「设为无痕暗卡（不挂任何证据）」后即可保存（暗卡不强制非空 `text`，仍可留空）。
- **保存时提示日期格式不对**：看「日期精度」下拉是否选了 `精确到日` 或 `只记到月`：选 `精确到日` 时 `dateText` 非空必须写成 `YYYY-MM-DD`（如 `2026-03-14`），选 `只记到月` 时必须写成 `YYYY-MM`（如 `2026-03`）。记不清就改选「时间记不清」或把日期标注留空。
- **某条记忆没出现在 `trusted` 导出的 HTML / MD / A5 / PNG 里**：按 `getMemoriesForAudience` 五项条件逐项排查：① `visibility` 是否选成了 `self · 仅自己`（`self` 记忆不进 `trusted`）；② 若填了非空 `whoAlias`，是否勾选了「旁观者同意标记」（未勾选会拦截）；③ 是否勾了「本月不答 / 跳过」或正文 `text` 是空白；④ 这条是不是暗卡（暗卡保存时会被强制 `visibility: self`，自然不进 `trusted`）。如果该月本来有合格记忆但第 12 卡整张没导出，检查卡 12 是否被「隐藏」（隐藏卡连记忆壳补入也不放行）。相反，如果你想让一条记忆进 `self` 导出——`self` 导出对记忆不做上述拦截，全部列出，所以检查是否选错了导出受众或看错了文件。
- **以为在「项目六态」里点了「光荣放下」或「冬眠」会立刻消失**：`manualState` 是手动状态，会优先于规则判定显示在状态里；「冬眠」保留 `createdAt` / `lastActiveAt`，「交回规则判定」才清除手动标记。
- **点「重启 / 回来干活」报错要求明确日期**：下方日期输入框必须是有效的 `YYYY-MM-DD` 日历日期（浏览器 date 控件清空后就是空串，程序拒绝代填固定日期）。选好日期再点一次即可；保存时间会是所选日期在工作台 `IANA 本地时区` 下的 00:00，并带该日实际 UTC 偏移。
- **弹出的确认框里点背景没反应 / 按 Esc 弹窗关了但没替换**：这是原生 `<dialog>` 模态设计——背景设为 `inert` 防止误点，Escape 等同「取消，保留当前修改」。请明确点三个按钮之一来决定下一步。

### 8.4 导出、受众数量、PNG 与 A5 PDF

- **导出中心显示「当前受众出卡 0 / 12」或导出的 HTML 只有标题**：两张常见原因：① 所有卡 `privacy` 默认是 `self`（演示和所有新空白卡默认都是 `self`），而你选了 `public`；② 卡片被标了「隐藏」（`hidden: true`）。想导出到 `public`，去「卡片预览与编辑」把对应卡片「隐私档位」单选改为 `public · 公开陌生人`，并点「恢复此卡（取消隐藏）」。`trusted` 档同理需要卡片 `privacy` 为 `trusted` 或 `public`（例外：卡 12 在有合格 trusted 记忆且未隐藏时会自动补一张第 12 卡壳）。
- **为什么在 `trusted` 下第 12 卡也导出了，但里面看不到某条记忆**：第 12 卡壳出现是因为有合格记忆（哪怕只有 1 条），而明细列表严格按 `getMemoriesForAudience` 过滤，未同意 `whoAlias`、`self` 可见、跳过或空正文的记忆会被单独挡在列表外，不代表它们从本地项目里丢了。
- **PNG 下拉框里没有我想导出的那张卡**：下拉框「选择要绘制为分享图的卡片」只列当前受众放行的卡。先把受众切回 `self · 仅自己`，或提高那张卡的 `privacy` / 取消隐藏；按钮旁边若显示“当前受众下没有已放行的卡片”，也是同一个原因。如果当前卡在列表里但按钮置灰且文字是「正在绘制 PNG…」，稍等一两秒等 Canvas 绘制和 `toBlob` 完成。
- **PNG 上的长句以 `…` 结尾、或卡 12 只画了前 5 个月**：Canvas 绘制有固定版面行数上限（常规卡 headline 3 行、正文 8 行；卡 12 记忆块最多 5 条，每条正文 2 行、超出省略号），底部提示去看 HTML/Markdown 完整版是设计好的。需要完整长文就用 HTML、Markdown 或 A5 PDF（A5 卡 12 记忆列表无 5 条上限）。
- **点了「在屏幕上预览 A5 版式」没有弹出打印窗口**：这个按钮本来只负责在网页上显示/收起 A5 预览面板。要导出 PDF 请点同一张卡片上方的「**打印 / 另存为 A5 PDF**」（它调用 `window.print()`）。屏幕预览和打印用的是同一个组件与同一投影，内容一致。
- **打印出来是 A4、没背景色或卡片被切断**：① 打印对话框里确认纸张为 **A5**、方向**纵向**（代码 `@page` 已声明 `size: A5 portrait; margin: 10mm;`，但某些系统打印机对话框仍保留上次手动选的 A4）；② 页边距优先选「默认」让 CSS 的 10mm 生效；③ 勾选「背景图形」；④ 翻一遍打印预览。若某张卡内容（尤其是卡 12 塞满 12 条长记忆时）超过单页可用高度，`break-inside: avoid` 也无法阻止超高元素分页，适当精简该月正文或分次导出。

---

## 9. 口径与设计边界

为避免年报变成数据审判或人格测试，理解以下固定口径再下结论：

1. **钱移动 ≠ 消费**：`transfer`、`credit_card_repayment`、`investment`、`deposit`、`loan_principal` 不计日常消费；退款通过 `refundOf` 回原消费/手续费品类并单独汇总。严格双腿互转必须两腿齐备、等额、同币种、异账户且 `counterAccountId` 互指，未配对项进入 `pairIssues` 和待复核列表，不静默吞掉。
2. **金额与估值分开**：金额最小单位为整数分；JSON 与 CSV 单位规则不同（见 5.1）。Agent 的 `apiEquivalentCents` 是按 API 价目表折算的等价估值，不等于订阅下真实扣款，实付以 `paidCents` 和账单为准。
3. **时间分开理解**：`tsAuth`（下单/刷卡）、`tsPost`（清算入账）、`experienceStart`（体验开始）含义不同；工作台财务指标默认按 `tsAuth` 统计，所有记录按各自 `localTz` 决定归属日与月份。项目日期保存为当地 00:00 的带偏移 ISO 时间，重启必须给明确日历日期。
4. **MCC / 商户类别 ≠ 商品用途**：超市买电器、药房买日用品、综合电商混单不能只凭商户类目定性；现金与代付允许标 `unknownSource` / 商户空串，归入待确认而不猜用途。
5. **权限快照 ≠ 批准结果**：`permissionMode` 只记为模式快照；allow 比例只认 `permission_decision` 事件里的明确 `allow` / `deny`。墙钟时长是区间并集，不等于专注工作时长。
6. **尾标与名单决定证据强度，未知就保留未知**：`ci_bot` 剔除出归因分母；名单外的提交归 `unknown`，不写成“纯人类”；`Co-authored-by` 只影响协作尾标子统计（且尾标可漏写、可手填、可被 squash 丢弃）。不发布缺乏逐行可靠链路的“AI 代码行占比”。PR 未接入时明确标数据缺口，不把 0 个 PR 当成 0 贡献。
7. **不推断敏感事实、不做因果断言**：不从医院/药房、鲜花/殡葬、房租、转账金额或深夜提交推断疾病、怀孕、丧亲、分手、孝心、懒惰或 burnout；默认描述为“同期出现 / 记录相邻”，机器不替人写“因为 / 所以 / 导致”的人生故事。
8. **人是最后的署名者**：候选关联可「同一事」「仅重合」「分摊或改归属」「拒绝并隐藏」并可撤销；项目可冬眠、光荣放下或 `not_planned` 合理关闭，没有烂尾羞辱榜；月度记忆可写、可跳过（不画低谷）、可删除回待补录、可留不挂证据的暗卡；卡片正文、隐私和隐藏完全由你决定。
