# 2026 个人合订本：钱、Agent 与手

> **机器留痕，人来署名。**

一个下载后即可在本地生成个人年终总结的网页工具。它把年度账单、AI Agent 工作记录、Git / GitHub 提交记录和本人手动补录放在同一张桌面上，整理成 **4 幕 12 张双面主卡**：

- **正面**：定制图形、关键数字，以及由你亲自修改或撰写的一句话。
- **背面**：图例、公式与分母、证据编号、数据覆盖范围、未接入来源和排除项。
- **三种固定标签**：`原始记录`（机器直接统计）、`候选关联`（机器猜测、待你确认）、`我的补录`（你写下的记忆与判断）。

它不是消费审判台，也不是绩效打分器。机器负责计算和提出线索，是否关联、如何解释、哪些可以给别人看，都由你决定。共现不等于因果；没有记录的日子不等于“低谷”或“没生活”。

---

## 目录

- [1. 环境要求与快速启动](#1-环境要求与快速启动)
- [2. 从导入到导出的完整流程](#2-从导入到导出的完整流程)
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

- **Node.js `20.19+` 或 `22.12+`**（Vite 对 Node 版本有最低要求；建议直接使用 22 LTS 的较新版本）。
- npm（安装 Node.js 时自带）。无需 Python、数据库、后端服务或 API Key。

先检查版本：

```bash
node -v
npm -v
```

如果 `node -v` 低于上述版本，请先升级 Node.js（Windows 可重新运行官方 LTS 安装包，或使用 nvm-windows / fnm 切换版本），再重新打开终端。

### 下载并启动

方式一：下载源码压缩包。解压后，在解压目录打开终端：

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

启动成功后，终端会打印本地访问地址（本项目配置为 `http://127.0.0.1:5173`，只监听本机回环地址；端口被占用时 Vite 会自动顺延到 `5174` 等端口，**以终端实际输出为准**）。用现代浏览器（Chrome / Edge / Firefox / Safari 的较新版本）打开该地址。

> `npm run dev` 启动的是本地开发服务器。请只在自己电脑上访问，不要把开发服务器暴露到公网或不可信局域网。不要把真实账单、Agent 日志或项目 JSON 放进 `public/` 目录——放进 `public/` 的文件会被原样打进构建产物并提供下载。

---

## 2. 从导入到导出的完整流程

所有解析、计算、编辑和导出都在你的浏览器标签页内完成。应用不使用 `localStorage` 或 `IndexedDB` 替你自动存档，因此**刷新或关闭页面前，请先导出项目 JSON**。

### 第一步：选择起点

首次打开可以按下面三条路任选其一：

1. **先体验：虚构演示默认就在页面上**
   - 首次打开页面时，应用默认就会载入内置虚构演示（`createFictionalSampleYearbook()`），顶部显示红框「虚构演示数据」横幅。点击工具栏的「**恢复虚构演示**」可随时重置回这份演示。
   - 也可以点击「**导入本地项目 JSON**」选择 [`public/samples/yearbook-demo.json`](public/samples/yearbook-demo.json)，它与内置演示同源，会生成相同的 12 张卡。
   - 演示数据的人物、商户、项目、仓库、金额和事件全部是虚构的，页面和导出物都会保留“虚构演示”标记，**不代表你的真实情况**。
2. **正式使用：导入 JSON 或 CSV**
   - **导入项目 JSON（整份替换）**：点「**导入本地项目 JSON**」，选择之前从本工具导出的 `2026-yearbook.json`（或任何符合第 5 节模型的项目 JSON）。导入是**整份替换当前数据集**，不是合并；它会恢复交易、Agent 事件、提交、项目、月度记忆、跨源关联和 `cardOverrides` 里的卡片文字与隐私设置。
     - 若 JSON 解析或字段校验失败，当前页面原有数据保持不变，工具栏下方出现红色错误提示框（`role="alert"`）列出原因；文件输入框会自动重置，改好后可以直接重新选择同一个文件。
   - **导入 CSV（分三类入口）**：在工作台的 CSV 导入区，按类型分别选择账单 `transactions.csv`、Agent 事件 `agent-events.csv`、Git 提交 `commits.csv`（不要把三种 CSV 混进同一个选择框）。三类文件按需导入，不必三类齐全。
     - **只导入 CSV 时的卡片状态（实测）**：CSV 只承载交易、Agent 事件和 Git 提交三类记录，不携带 `subscriptions`（订阅档案）、`projects`（项目档案）、`links`（跨源关联）和 `memories`（月度记忆）数组。因此实测把仓库附带的 3 份 CSV 合并进空白项目后：卡 01、02、04、05、06、09、11 能生成 `ready`（证据就绪），卡 03、08、10、12 会显示 `awaiting_input`（待本人补录），卡 07 若留存样本不足会显示 `degraded_cases`（样本不足 · 真实案例）。这是**刻意的口径降级，不是导入失败**。想补齐这些卡，在 JSON 里补上对应档案/关联/记忆，或在补录区手动填写。
     - 导入前先确认导入方式是替换还是追加，避免把演示记录混进本人年报。最稳妥做法是先导入 `yearbook-blank.json`（或点界面的空白/重置入口）再导正式数据。字段格式见 [5.3 CSV 通用规则](#53-csv-通用规则)。
3. **从零开始：空白手动填写**
   - 在界面的空白/新建入口开始，或点「导入本地项目 JSON」导入 [`public/samples/yearbook-blank.json`](public/samples/yearbook-blank.json)。导入空白项目后，页面 12 张卡都显示「待本人补录」。
   - 在工作台的手动补录区填写月度记忆（`memories`）、项目状态（`projects`）和卡片文字；也可以完全不导入机器数据，只做一本手写年报。

### 第二步：核对来源与清洗结果

- 查看各类记录的数量、时间覆盖范围和数据缺口。斜线或留白代表“未接入 / 无记录”，不是低分。
- 核对账单口径：内部转账、信用卡还款不计入日常消费；退款回原品类；现金提取和来源不明的代付保留“去向未知 / 待确认”。
- 查看 Agent 指标分母：API 等价估算与实际扣款分开看；权限模式快照不等于批准率；墙钟时长不等于专注工作时长。
- 查看 Git 归因：`ci_bot` 单独剔除；不命中本人 `humanLogins` / `humanEmails` 名单、也不属于 `agentLogins` 的提交保留为 `unknown`（协作尾标只作子统计，不改变四桶归属），不硬算“纯人类”或“AI 代码占比”。

### 第三步：处理候选关联与每月补录

- 跨源候选关联（例如“某笔订阅 ↔ 某段开发会话 ↔ 某个提交”）默认只是建议，虚线展示。你可以认领、改归属比例、标为“仅时间重合”或拒绝。
- 十二个月各有轻量补录问题，可跳过。没做完的项目可以选择继续、冬眠或正式放下；工具不提供“烂尾羞辱榜”。
- 第 12 卡支持无痕暗卡：关闭证据链接后，卡片只保留你写的文字，不挂原始凭证。涉及他人（`whoAlias` 等）的内容，公开前确认已获得当事人同意（`bystanderConsent`）。

### 第四步：编辑并翻转十二张卡

十二张主卡固定分为四幕，顺序与含义如下：

| 幕（代码中的 `actTitle`） | # | 卡名 | 主要回答的问题 |
|---|---|---|---|
| 第一幕 · 钱与日常（`act-1`） | 01 | 开门三笔 | 记录窗内最早的首笔非刚需消费、第一条非空人类 prompt、首个有效 commit 何时出现？（卡内另含消费概览） |
| 第一幕 · 钱与日常（`act-1`） | 02 | 仪式与变形 | 自选锚点（早餐 / 咖啡 / 通勤等）的频率与时段怎样变化？ |
| 第一幕 · 钱与日常（`act-1`） | 03 | 订阅解剖 | 哪些周期扣款还在续，对应活跃记录有几个月？ |
| 第一幕 · 钱与日常（`act-1`） | 04 | 小钱复议 + 物品年轮 | 手续费、闲置会员、耐用品的后续由你下判词（真浪费 / 买了安心 / 交了学费 / 说不清）。 |
| 第二幕 · 委托与协作（`act-2`） | 05 | 委托进化 | 连续工具调用长度、用户介入轮次、明确批准 / 拒绝与 compact 如何变化？ |
| 第二幕 · 委托与协作（`act-2`） | 06 | 翻车与救场 | 工具失败、连续同参失败、验证跟随与救场记录是什么（分母写清）？ |
| 第二幕 · 委托与协作（`act-2`） | 07 | 留下多少 | 相关改动在后续代码中近似留下多少，测试与文档 diff 占比多少？ |
| 第三幕 · 项目与归因（`act-3`） | 08 | 项目六态 | 每个项目处于新生、长跑、重启、冬眠、光荣放下还是在途？ |
| 第三幕 · 项目与归因（`act-3`） | 09 | 四桶归因与非绿格 | `human` / `agent` / `ci_bot` / `unknown` 四桶各占多少（附协作尾标子统计），留白与 review / 测试在哪里？ |
| 第三幕 · 项目与归因（`act-3`） | 10 | 跨源追踪链 | 订阅 / 硬件 → 配置或依赖 → 会话 → diff → 测试 / PR / Release 的证据链是否成立？ |
| 第四幕 · 同日与补录（`act-4`） | 11 | 同日卷宗 + 角色六态 | 自选 3–5 个普通或特别的日子并排看，角色标签是否有跨源证据与反例月？ |
| 第四幕 · 同日与补录（`act-4`） | 12 | 补录与无痕卡 | 哪些记忆不需要数据证明，哪些只留给自己？ |

`yearbook-demo.json` 实测 12 张卡全部为 `ready`；`yearbook-blank.json` 实测返回完整 12 张卡，状态均为 `awaiting_input`（等待你导入或补录数据）。

工作台界面勾选「**展开审计背面**」可查看每张卡的图例表，点开背面「公式、分母与排除项」能看到公式、分母、证据编号数量、排除项和边界。页面顶部摘要条会同时显示日常净消费（及已排除的转账/还款/理财本金）、API 等价估算与显式实付对比、非 Bot 提交归因分母。在卡片编辑区修改文字、判词、隐私档位后，这些修改保存在 `cardOverrides` 中，并随「导出项目 JSON」一起保存。

**通用编辑方法（界面或手改 JSON 都适用）**：所有卡片文字覆盖都走 `cardOverrides` 数组，卡片 ID 固定为 `card-01`–`card-12`。如果你愿意直接改 JSON，导出项目 JSON 后给 `cardOverrides` 填入下面的内容（注意每个 `cardId` 只能出现一次），再点「导入本地项目 JSON」即可生效：

```json
[
  { "cardId": "card-03", "userText": "这一年我为省心和顺手付过钱，也在七月重新看过账单。", "privacy": "trusted", "hidden": false },
  { "cardId": "card-12", "userText": "这句话只留给我自己。", "privacy": "self", "hidden": false }
]
```

注意：`privacy` 设成 `self` 不会让它从 `self` 受众导出里消失，只会在导出 `trusted` / `public` 受众时被过滤；想让卡片完全不生成，把 `hidden` 设为 `true`。模型不会替你预填“冲动消费”“懒”“抑郁”等结论；样本量太小（默认分母小于 10）时，卡片会降级为最多 3 个真实案例或待补录提示。

### 第五步：导出与保存

完成编辑后，按用途选择导出（在工具栏点对应导出按钮；当前版本下载文件名中 `{year}` 取年报年份，如 `2026`）：

| 导出物 | 用途与内容 | 注意事项 |
|---|---|---|
| **项目 JSON**（「导出项目 JSON」，默认 `{year}-yearbook.json`） | 完整保存当前数据与全部人工修改，供以后「导入本地项目 JSON」继续编辑 | **你的存档主文件**。含完整明细时按私享文件保管，建议另存备份如 `yearbook-2026-备份.json` |
| **独立 HTML**（「导出独立 HTML」，默认 `{year}-yearbook.html`） | 单文件离线年报（内联 CSS，无脚本，带严格 CSP `default-src 'none'`），双击即可离线打开 | 工具栏直接导出默认使用 `self` 私享受众（见下方规则）；**不要**把私享版传到公网 |
| **Markdown**（「导出 Markdown」，默认 `{year}-yearbook.md`） | 纯文本年结，含卡面短句、正面读数、图例表、公式、分母、覆盖范围与边界 | 工具栏直接导出默认使用 `self` 受众；粘贴到外部平台前通读一遍 |
| **9:16 PNG**（`drawShareCard` / 界面卡片 PNG 导出按钮） | 用 Canvas 绘制的 1080×1920 竖版分享卡（单张卡片：标题、正面读数、你的话、前 2 条图例、状态和“虚构演示”章） | 画布按单张正面短文本绘制，**不会自动按受众过滤卡片或洗掉金额数字**；导出前先核对卡片档位和文字 |
| **A5 打印 / PDF**（浏览器 `Ctrl+P` / `Cmd+P` 或界面打印按钮） | 打印或“另存为 PDF”；打印样式隐藏工具栏并尽量避免卡片跨页断开 | 打印目标选「另存为 PDF」、纸张尺寸手动选 **A5**、方向「纵向」、勾选「背景图形」；页边距选默认或「无」前先预览分页。先在页面里删改敏感文字，**不要只盖黑框遮挡** |

导出 HTML / Markdown 的受众档位（`audience`，工具栏直接导出默认 `self`；代码函数支持传入 `self` / `trusted` / `public`）规则如下：

| 受众档位 `audience` | 哪些卡会被导出 | 对每张卡做的处理 |
|---|---|---|
| `self`（默认） | 所有未被 `hidden: true` 移除的卡（含 `privacy: self`） | 保留证据编号等原始卡片内容；仅供本人本地查看 |
| `trusted` | 只导出卡片 `privacy` 为 `trusted` 或 `public` 的卡 | 清空 `evidenceIds` / `caseStudyIds`；正文中形如 `¥123` 的金额字符串替换为“金额档位（略）”；省略内部证据编号展示 |
| `public` | 只导出卡片 `privacy` 为 `public` 的卡 | 同 `trusted`：清空证据编号数组、省略内部证据编号，并替换 `¥数字` 模式文本 |

> **重要**：受众过滤只是“卡片级白名单 + 证据编号清理 + `¥数字` 模式替换”，**不是全自动匿名器**。如果卡片的正面读数写成了不带 `¥` 的精确金额、商户名、地名或私库名，受众过滤不会替你删掉它们。公开分享仍必须执行第 6.4 节逐卡检查。

PNG 绘图还有几处长度上限：正面读数最多绘 3 行、你的话最多绘 8 行（超出部分以 `…` 省略），下方只取图例前 2 条。长句在网页上完整显示，不代表在 1080×1920 票卡上完整显示，导出后务必看最终 PNG。

> 浏览器刷新后不会自动恢复内存中的修改。养成「改一轮 → 导出项目 JSON → 再导出 HTML / PNG / PDF」的习惯。

---

## 3. 常用命令、生产构建与测试

| 命令 | 作用 | 说明 |
|---|---|---|
| `npm install` | 安装锁定依赖 | 首次下载或 `package-lock.json` 更新后执行 |
| `npm run dev` | 启动开发服务器（HMR） | 日常编辑与预览用；终端显示实际本地 URL |
| `npm run build` | TypeScript 检查并构建静态产物 | 输出到 `dist/`；这是纯静态文件，没有后端服务 |
| `npm run preview` | 本地预览 `dist/` 构建结果 | 先执行 `npm run build`；用于检查生产包是否正常加载 |
| `npm test` | 运行 Vitest 单元与解析 / 指标测试 | 提交或改动数据逻辑后执行 |

生产构建步骤：

```bash
npm run build
npm run preview
```

- `dist/` 是纯静态目录，可放到任意静态文件服务器或离线本地静态服务下。不要把含真实私享数据的 `dist/` 直接部署到公开 Pages。
- 本应用**不内嵌任何你的真实数据**时才适合公开托管静态壳；公开壳 + 访客各自导入 JSON 是更安全的用法。若把个人数据打包进构建产物，则该数据会随网页公开下载。
- 测试无需联网访问外部服务。测试文件位于 `tests/`，覆盖 CSV 引号解析、金额与退款转账口径、Agent/Git 指标、十二卡生成、导入校验和导出转义。

---

## 4. 样例文件清单

仓库内所有公开样例都在 `public/samples/` 下，内容全部为虚构，可直接下载或通过应用的「导入」功能读取。开发或预览服务器启动后，也可以通过 `/samples/<文件名>` 访问（例如 `http://127.0.0.1:5173/samples/transactions.csv`）。

| 文件 | 性质 | 内容 |
|---|---|---|
| [`public/samples/yearbook-demo.json`](public/samples/yearbook-demo.json) | 完整虚构演示项目（与内置演示工厂 `createFictionalSampleYearbook()` 同源） | 112 笔交易、303 条 Agent 事件、132 条提交、3 个订阅、2 件耐用品、6 个项目、12 个月补录、9 条跨源关联和 12 条卡片文案覆盖；覆盖四幕十二卡。刻意未接入 `github_api`（`gitPullRequests` 为 `[]`），用来展示卡片背面的“未接入来源”缺口说明 |
| [`public/samples/yearbook-blank.json`](public/samples/yearbook-blank.json) | 空白项目模板（`createEmptyYearbook(2026)` 原样导出） | `schemaVersion: 1`、`isFictionalDemo: false`；`sources` 含 5 项 `connected: false` 的来源说明，其余 **11 个数据数组全部为 `[]`**，`settings` 完整，适合导入后手动填写或测试导入器 |
| [`public/samples/transactions.csv`](public/samples/transactions.csv) | 账单 CSV 可导入样例（36 行） | 含日常消费、非刚需标记、订阅扣款与调价、退款回原类、成对内部转账、信用卡还款、理财 / 押金 / 本金、现金提取、未知代付、四种判词等虚构记录 |
| [`public/samples/agent-events.csv`](public/samples/agent-events.csv) | Agent 事件 CSV 可导入样例（185 行） | 覆盖 12 个月的 24 个编码任务（含失败重试、同参循环、验证通过 / 失败、allow / deny、compact、token 与 API 等价估值）及探索问答、sidechain 样本 |
| [`public/samples/commits.csv`](public/samples/commits.csv) | Git 提交 CSV 可导入样例（19 行） | 含人类、协作尾标、Agent 作者、CI bot、未知归因及 merge、lockfile、generated、vendor、格式化、fork 非合并等排除场景 |

> `yearbook-demo.json` 是由代码生成器直接产出的完整演示包；三份 CSV 是独立组织的轻量可导入示例，ID 体系与 `yearbook-demo.json` 各自独立。导入 CSV 时请按下面说明选择替换或追加，不要把演示 CSV 混进本人正式数据。

CSV 样例本身就是按表头和格式要求填好的“带数据模板”：你可以先原样导入验证流程，再复制一份、删掉数据行只留首行表头，填入自己的记录。如果你希望下载纯表头空模板，也可以直接使用下列文件：

- [`public/samples/templates/transactions-template.csv`](public/samples/templates/transactions-template.csv)
- [`public/samples/templates/agent-events-template.csv`](public/samples/templates/agent-events-template.csv)
- [`public/samples/templates/commits-template.csv`](public/samples/templates/commits-template.csv)

---

## 5. 数据格式与字段参考

本节与代码中的 `src/types/yearbook.ts`、`src/lib/import.ts` 保持一致（当前 `schemaVersion = 1`）。

### 5.1 金额、时间、时区与通用约定

1. **JSON 金额一律是整数“分”**：
   - `amountCents`、`monthlyPriceCents`、`costCents`、`apiEquivalentCents`、`paidCents` 都是非负安全整数（如 12.30 元写成 `1230`），不能写小数，也不能直接填“元”。
   - 金额的方向由类型表达：退款 `kind: "refund"` 的 `amountCents` 仍是正数，不写成负数。币种 `currency` 是三位大写字母（如 `CNY`、`USD`）。
2. **CSV 的 `amount` 列填十进制“元”字符串**：如 `12.30`、`399`、`0.50`，最多两位小数，不带 `¥`、千分位逗号、正负号或空格；解析器精确换算成 `amountCents`。
   - 注意例外：Agent CSV 里的 `apiEquivalentCents` 和 `paidCents` 列名带 `Cents`，填的仍然是**整数分**（如 `15` 表示 0.15 元），不是元。
3. **时间格式**：所有 JSON 和 CSV 时间字段都必须是带时区的 ISO 8601 字符串：`YYYY-MM-DDTHH:mm:ss`（可带小数秒），末尾为 `Z` 或 `±HH:mm`（如 `2026-01-02T08:00:00+08:00`、`2026-01-02T00:00:00Z`）。**不接受** `2026-01-02 08:00` 这种无时区或缺秒的写法。
4. **IANA 时区**：`timeZone` 与 `localTz` 填 IANA 时区名（中国大陆填 `Asia/Shanghai`）。时间戳中的偏移量决定具体瞬间，`localTz` 说明该记录属于哪个本地日历日界；跨时区旅行或跨月清算时请分别核对 `tsAuth`、`tsPost` 和 `experienceStart` / `experienceEnd`。
5. **布尔与整数**：JSON 布尔写 `true` / `false`；CSV 布尔只能写小写 `true`、`false` 或留空（不写 `1`、`yes`、`TRUE`）。计数、token 数和毫秒时长都是非负整数。
6. **字符串数组与 CSV 列表**：JSON 中用字符串数组（如 `["a","b"]`，空数组为 `[]`）；CSV 中的 `evidenceIds`、`parents`、`trailers` 用英文分号 `;` 分隔（如 `ev1;ev2`），空单元格解析为空数组。

### 5.2 项目 JSON 顶层模型（`YearbookData`）

JSON 顶层必须是一个对象。所有 12 个数组字段（`sources` 加其余 11 个数据数组）都必须是数组（无数据写 `[]`；空白工厂的 `sources` 默认给出 5 项 `connected: false` 的来源说明），`settings` 必须是一个对象；顶层出现未定义的额外字段会被判为导入错误（防止拼错字段名被静默忽略）。

| 顶层字段 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `schemaVersion` | 数字字面量 `1` | 是 | 数据模型版本，只接受 `1` |
| `datasetId` | string | 是 | 数据集标识，非空字符串（如 `local-2026`） |
| `year` | number（整数） | 是 | 年报年份，`1900`–`2200` |
| `title` | string | 是 | 年报标题，非空 |
| `timeZone` | string | 是 | 全局默认 IANA 时区，如 `Asia/Shanghai` |
| `isFictionalDemo` | boolean | 是 | 是否虚构演示数据；本人真实数据应填 `false`，演示必须标 `true` |
| `demoNotice` | string | 否 | 演示数据声明文案；本人数据可省略 |
| `createdAt` | string | 是 | 创建时间，带时区 ISO 8601 |
| `updatedAt` | string | 是 | 最近修改时间，带时区 ISO 8601 |
| `sources` | `DataSourceInfo[]` | 是 | 各数据源连接与覆盖范围说明（见下表） |
| `evidence` | `Evidence[]` | 是 | 证据目录，供卡片背面追溯来源 |
| `transactions` | `Transaction[]` | 是 | 账单交易数组 |
| `agentEvents` | `AgentEvent[]` | 是 | Agent 事件数组 |
| `gitCommits` | `GitCommit[]` | 是 | Git 提交数组（`sha` 在同一数组内唯一） |
| `gitPullRequests` | `GitPullRequest[]` | 是 | Pull Request 数组 |
| `subscriptions` | `Subscription[]` | 是 | 订阅档案数组 |
| `durableItems` | `DurableItem[]` | 是 | 耐用品及其生命周期事件 |
| `projects` | `Project[]` | 是 | 项目档案与手动生命周期标记 |
| `memories` | `MonthlyMemory[]` | 是 | 每月补录与无痕暗卡 |
| `links` | `CrossSourceLink[]` | 是 | 跨源候选或已确认关联 |
| `cardOverrides` | `CardOverride[]` | 是 | 你对十二卡的自定义文字、隐私档和隐藏设置 |
| `settings` | `YearbookSettings` | 是 | 归因识别名单、静默阈值、最小样本分母等设置 |

#### `sources`（`DataSourceInfo`）与 `evidence`（`Evidence`）

| 对象.字段 | 类型 / 必填 | 枚举或说明 |
|---|---|---|
| `sources[].id` | string，必填 | 来源 ID，在 `sources` 内不重复 |
| `sources[].kind` | string，必填 | `bill` \| `agent` \| `git` \| `github_api` \| `memory` \| `manual` |
| `sources[].label` | string | 展示名称（空白工厂默认填好 5 项：`账单`、`Agent 日志`、`Git 本地仓库`、`GitHub API`、`手动补录`） |
| `sources[].connected` | boolean，必填 | 是否已接入该来源；空白模板全部为 `false` |
| `sources[].coverageStart` / `coverageEnd` | string，可选 | 数据覆盖起止时间（建议带时区 ISO 时间或月份说明，导入器未强制其 ISO 格式） |
| `sources[].notes` | string，可选 | 备注 |
| `evidence[].id` | string，必填 | 证据 ID，在 `evidence` 内唯一 |
| `evidence[].source` | string，必填 | `bill` \| `agent` \| `git` \| `github_api` \| `memory`（注意此处无 `manual`） |
| `evidence[].locator` | string，必填 | 内部定位信息（如文件哈希+行号、commit SHA、订单 ID）；**只供私享查看，公开展示前应脱敏** |
| `evidence[].parserVersion` | string，必填 | 解析器版本字符串，非空 |
| `evidence[].capturedAt` | string，必填 | 采集时间，带时区 ISO 8601 |
| `evidence[].note` | string，可选 | 备注 |

#### `transactions`（`Transaction`）字段与枚举

`kind` 允许 11 个值：
`purchase`（日常消费）｜`refund`（退款）｜`transfer`（账户互转）｜`credit_card_repayment`（信用卡还款）｜`investment`（理财申赎）｜`deposit`（押金）｜`loan_principal`（借还款本金）｜`cash_withdrawal`（现金提取）｜`income`（收入）｜`fee`（手续费）｜`adjustment`（调整项）。

`reviewVerdict` 只允许四个中文值之一：`真浪费`、`买了安心`、`交了学费`、`说不清`。

| 字段 | 类型 / 必填 | 说明 |
|---|---|---|
| `id` | string，必填 | 交易 ID，唯一，非空 |
| `kind` | TransactionKind，必填 | 上述 11 种之一 |
| `amountCents` | number，必填 | 非负整数，单位分；退款也写正整数 |
| `currency` | string，必填 | 三位大写字母，如 `CNY` |
| `tsAuth` | string，必填 | 刷卡 / 下单近似时间，带时区 ISO |
| `tsPost` | string，可选 | 清算入账时间（可能晚 1–3 天或跨月） |
| `experienceStart` / `experienceEnd` | string，可选 | 实际体验区间起止（年卡、机票、演出票等用它修正归属时间） |
| `localTz` | string，必填 | IANA 本地时区 |
| `merchant` | string，必填（JSON 中可为 `""`） | 商户名；现金提取等未知商户可空字符串 |
| `category` | string，必填 | 非空品类名（如 `餐饮`、`软件订阅`、`手续费`），退款应沿用原品类 |
| `essential` | boolean，可选 | 是否刚需；卡 01 只把**显式为 `false`** 的 `purchase` 计入非刚需，留空不计入 |
| `accountId` | string，必填 | 本方账户 ID，非空 |
| `counterAccountId` | string，可选 | 对手方账户 ID（互转、还款配对用） |
| `orderId` | string，可选 | 原订单号（退款配对辅助） |
| `refundOf` | string，可选 | 原消费交易的 `id`；不能等于本条交易自己的 `id` |
| `transferPairId` | string，可选 | 内部互转配对 ID；同一笔互转的两个方向记录使用同一个配对 ID |
| `subscriptionId` | string，可选 | 对应 `subscriptions[].id`，用于订阅解剖 |
| `itemId` | string，可选 | 对应耐用品 `id`，用于物品年轮 |
| `projectId` | string，可选 | 对应项目 `id`，用于项目归属 |
| `reviewVerdict` | string，可选 | `真浪费` / `买了安心` / `交了学费` / `说不清` |
| `unknownSource` | boolean，可选 | 现金去向、代付或归属未确认时标 `true`，工具不会替你猜用途 |
| `evidenceIds` | string[]，必填 | 关联证据 ID 数组 |
| `note` | string，可选 | 备注原文 |

#### `agentEvents`（`AgentEvent`）字段与枚举

`kind` 允许：`prompt`、`tool_call`、`verification`、`permission_decision`、`compact`、`session_start`、`session_end`、`usage`、`subagent`。

| 字段 | 类型 / 必填 | 说明 |
|---|---|---|
| `id` | string，必填 | 事件 ID，唯一 |
| `kind` | string，必填 | 上述 9 种事件类型之一 |
| `sessionId` | string，必填 | 会话 ID，非空 |
| `ts` / `endTs` | string，必填 / 可选 | 开始与结束时间（带时区 ISO） |
| `localTz` | string，必填 | IANA 本地时区 |
| `sourceTool` | string，必填 | Agent 工具名（如 `Kimi Code`、`Claude Code`），非空 |
| `taskId` | string，可选 | 任务分组 ID |
| `taskLayer` | string，可选 | `coding`（可验证编码任务）/ `exploration`（探索问答）/ `unknown` |
| `promptText` | string，可选 | 用户提示词原文；公开版默认隐藏或只引用逐句放行后的片段 |
| `inputKind` | string，可选 | `human` / `tool_result` / `system_reminder` / `command_metadata`；只有剔除后三类并排除 sidechain 后才算人类轮次 |
| `isSidechain` | boolean，可选 | 是否子 Agent / 分支链事件 |
| `toolName` | string，可选 | 工具名（如 `Bash`、`Edit`） |
| `callId` | string，可选 | 工具调用 ID |
| `argsFingerprint` | string，可选 | 参数指纹，用于识别“连续同参失败 ≥3”的循环 |
| `outcome` | string，可选 | `success` / `failure` / `unknown` |
| `durationMs` | number，可选 | 非负整数毫秒 |
| `permissionMode` | string，可选 | 权限模式快照（如 `default`、`auto`）；**不等于**用户批准结果 |
| `decision` | string，可选 | 明确的权限决策：`allow` 或 `deny`（配合 `permission_decision` 事件） |
| `verificationPassed` | boolean，可选 | 验证是否通过（用于验证跟随 / 救场口径） |
| `messageId` / `requestId` | string，可选 | 模型消息与请求 ID，用于跨文件归并重复 usage |
| `usage` | `AgentUsage` 对象，可选 | 见下方子字段；CSV 中任一 token 列非空即组装该对象 |
| `usage.inputTokens` | number（非负整数） | 输入 token |
| `usage.outputTokens` | number（非负整数） | 输出 token |
| `usage.cacheReadInputTokens` | number（非负整数） | 缓存读取 token（单列，不混进普通输入） |
| `usage.cacheCreationInputTokens` | number（非负整数） | 缓存创建 token |
| `usage.model` | string，可选 | 模型名（仅 JSON 模型字段；CSV 表头无 `model` 列） |
| `apiEquivalentCents` | number（非负整数分），可选 | **按 API 价目表折算的等价估值**，不是实际扣款 |
| `paidCents` | number（非负整数分），可选 | 实际扣款金额（分）；订阅内用量通常为 `0` |
| `evidenceIds` | string[]，必填 | 证据 ID 数组 |

#### `gitCommits`（`GitCommit`）与归因枚举

提交本身**不预存归因字段**。四桶归因由 `classifyCommit` 按固定优先级推导（大小写不敏感）：先判 `ci_bot`，再判 `agentLogins` → `agent`，再判 `humanLogins` 或 `humanEmails` → `human`，其余一律 `unknown`。`Co-authored-by:` / `Made-with:` 尾标**不改变四桶归属**，而是单独形成本地协作证据标签 `localCoauthEvidence`：有尾标但未经 `patchId` 交叉核验为 `trailer_only`（仅尾标），`patchId` 出现在已核验列表中为 `cross_verified`（已交叉验证），无尾标为 `null`。

| 归因桶枚举 | 中文含义 | 进入依据与处理 |
|---|---|---|
| `ci_bot` | CI / 平台机器人 | `authorLogin` 在 `settings.botLogins` 中，或 login/name 以 `[bot]` 结尾，或命中 `dependabot` / `renovate` / `github-actions` 特征；单独剔除，不计入非 Bot 分母 |
| `agent` | Agent 作者 | 非 bot 且 `authorLogin` 命中 `settings.agentLogins`；记为 Agent 执行 |
| `human` | 人类（含本地协作子统计） | 非 bot 且非 agent，且 `authorLogin` 命中 `humanLogins` 或 `authorEmail` 命中 `humanEmails`；其中的协作尾标另在 `localCoauth` 中统计 |
| `unknown` | 未知 | 以上名单均未匹配；保留未知（即使带协作尾标也不自动归入 human），不写成“纯人类” |

指标层在归因前还会做清洗：按 `authorTs` 和 `timeZone` 过滤年份；剔除 `isFork: true` 且 `parents.length < 2` 的 fork 非合并提交；按 `sha` 去重（保留 `authorTs` 较早的一条），再按非空 `patchId` 去重。占比 `shares` 的分母是**剔除 `ci_bot` 后的提交数** `nonBotCommitCount`。clean LOC 只统计非 Bot 且非 merge（`parents.length < 2`）的提交，并排除带排除标记的文件、常见 lockfile 文件名、`vendor/` 目录和 `.min.js` / `.bundle.js` 文件。

| 字段 | 类型 / 必填 | 说明 |
|---|---|---|
| `sha` | string，必填 | 提交哈希，在 `gitCommits` 内唯一（CSV 同） |
| `repoId` | string，必填 | 仓库 ID（卡片可只展示编号或白名单别名） |
| `isPrivateRepo` | boolean，可选 | 是否私库；私库名公开前默认隐藏 |
| `isFork` | boolean，可选 | 是否 fork 仓库内提交（fork 非合并提交按规则排除） |
| `authorName` | string，必填 | 作者显示名 |
| `authorEmail` | string，可选 | 作者邮箱，用于匹配 `settings.humanEmails` |
| `authorLogin` | string，可选 | 平台账号名，用于匹配 `humanLogins` / `agentLogins` / `botLogins` |
| `authorTs` | string，必填 | author date，带时区 ISO |
| `committerTs` | string，必填 | committer date，带时区 ISO |
| `pushTs` | string，可选 | push 时间，带时区 ISO |
| `parents` | string[]，必填 | 父提交 SHA 数组；长度 ≥2 视为 merge commit，clean LOC 统计排除 merge |
| `message` | string（类型字段） | 提交说明（CSV 可空；JSON 导入器未强制非空） |
| `trailers` | string[]，必填 | 尾标数组，如 `["Co-authored-by: ..."]` |
| `patchId` | string，可选 | 补丁 ID，辅助跨仓 / rebase 同补丁识别 |
| `files` | `GitFileChange[]`，必填 | 文件改动数组 |
| `files[].path` | string，必填 | 文件路径 |
| `files[].added` / `files[].deleted` | number，必填 | 非负整数行数 |
| `files[].lockfile` / `generated` / `vendor` / `minified` / `formattingOnly` | boolean，可选 | 各排除标记：`true` 时不计入 clean LOC |
| `retainedCleanLines` | number，可选 | 后续仍近似留存的 clean 行数（非负整数，用于卡 07；无快照时标近似） |
| `evidenceIds` | string[]，必填 | 证据 ID 数组 |

#### `gitPullRequests`（`GitPullRequest`）

| 字段 | 类型 / 必填 | 说明 |
|---|---|---|
| `id` | string，必填 | PR ID（在数组内唯一） |
| `repoId` | string | 所属仓库 ID |
| `authorLogin` | string，可选 | PR 作者登录名 |
| `createdTs` / `mergedTs` | string，必填 / 可选 | 创建与合并时间（带时区 ISO；`createdTs` 被校验器检查格式） |
| `state` | string，必填 | `open` / `merged` / `closed` |
| `kind` | string，可选 | `feature` / `fix` / `test` / `review` / `other` |
| `evidenceIds` | string[] | 证据 ID 数组 |

#### `subscriptions`（`Subscription`）

| 字段 | 类型 / 必填 | 说明 |
|---|---|---|
| `id` | string | 订阅 ID（在数组内唯一） |
| `name` / `category` / `currency` | string | 名称、品类、三位大写币种 |
| `startMonth` / `endMonth` | string，必填 / 可选 | 起止月份，格式 `YYYY-MM`（如 `2026-01`） |
| `monthlyPriceCents` | number | 当前或基准月费，非负整数分 |
| `priceChanges` | `Array<{ month: string; monthlyPriceCents: number }>` | 调价记录数组，如 `[{"month":"2026-07","monthlyPriceCents":8800}]` |
| `activeMonths` | string[] | 有对应活跃使用记录的月份列表（`"YYYY-MM"`），与扣款月份对照 |
| `linkedAgentTool` | string，可选 | 关联的 Agent 工具名 |
| `evidenceIds` | string[] | 证据 ID 数组 |

#### `durableItems`（`DurableItem`）与事件

| 字段 | 类型 / 必填 | 说明 |
|---|---|---|
| `id` | string | 物品 ID（在数组内唯一） |
| `name` | string | 物品名称 |
| `events` | `DurableItemEvent[]` | 生命周期事件数组 |
| `events[].kind` | string | `buy`（买）/ `repair`（修）/ `refund`（退）/ `transfer`（转出） |
| `events[].date` | string | 事件日期（建议 `YYYY-MM-DD` 或带时区 ISO） |
| `events[].costCents` | number，可选 | 花费，非负整数分 |
| `events[].note` | string，可选 | 备注 |
| `events[].evidenceIds` | string[] | 证据 ID 数组 |

#### `projects`（`Project`）与六态枚举

项目展示六态为：`newborn`（新生）、`long_running`（长跑）、`restarted`（重启）、`hibernating`（冬眠）、`laid_down`（光荣放下）、`in_progress`（在途）。前四种中的动态状态由创建/最后活跃时间、重启次数和 `settings.quietThresholdDays` 推导；**冬眠和光荣放下由本人手动指定**，`notPlanned` 也是合理的正式关闭，不是失败羞辱。

| 字段 | 类型 / 必填 | 说明 |
|---|---|---|
| `id` | string，必填 | 项目 ID（在数组内唯一） |
| `name` | string | 项目名；私库或公开版可改编号 |
| `repoId` | string，可选 | 关联仓库 ID |
| `isPrivateRepo` / `isFork` | boolean，可选 | 私库 / fork 标记 |
| `createdAt` | string，必填 | 创建时间，带时区 ISO |
| `lastActiveAt` / `endedAt` | string，可选 | 最近活跃 / 结束时间，带时区 ISO |
| `manualState` | string，可选 | 只能填 `hibernating` 或 `laid_down`（不能在这里直接写其他四态） |
| `notPlanned` | boolean，可选 | 是否正式“不再计划做”（合理关闭） |
| `restartCount` | number，可选 | 重启次数 |
| `evidenceIds` | string[]，必填 | 证据 ID 数组 |

#### `memories`（`MonthlyMemory`）字段

| 字段 | 类型 / 必填 | 说明 |
|---|---|---|
| `id` | string，必填 | 记忆 ID（在数组内唯一） |
| `month` | number，可选 | 1–12 的整数 |
| `dateText` | string，可选 | 用户写的日期描述（如 `初夏某个周日`） |
| `datePrecision` | string，必填 | `exact` / `month` / `season` / `unknown` |
| `text` | string，必填 | 记忆正文（允许空字符串；跳过的问题可配 `skipped: true`） |
| `sensory` | string，可选 | 气味、声音、触感等感官细节 |
| `whoAlias` | string，可选 | 涉及人物的昵称 / 代号 |
| `linkedIds` | string[]，必填 | 手动关联的交易 / 事件 / 提交等 ID |
| `visibility` | string，必填 | `self`（仅自己）/ `trusted`（指定朋友）/ `public`（公开） |
| `allowEvidenceLink` | boolean，必填 | `false` 表示无痕暗卡，不挂原始证据链接 |
| `bystanderConsent` | boolean，必填 | 是否获得旁人公开同意；未同意内容不要放进公开版 |
| `skipped` | boolean，可选 | 用户选择“跳过 / 不答” |
| `isDarkCard` | boolean，可选 | 显式标为暗卡；与 `allowEvidenceLink: false` 配合 |
| `theme` / `caption` | string，可选 | 月度微主题与正面短句 / 图注 |

#### `links`（`CrossSourceLink`）与 `cardOverrides`、`settings`

| 对象.字段 | 类型 / 必填 | 说明 |
|---|---|---|
| `links[].id` | string | 关联 ID（数组内唯一） |
| `links[].src` / `links[].dst` | string | 起点与终点对象 ID（如交易 ID → 会话 / 提交 ID） |
| `links[].method` | string，枚举 | `explicit_id`（显式 ID）/ `path`（代码路径）/ `time`（时间窗辅助）/ `semantic`（语义线索）/ `manual`（人工指定） |
| `links[].triageScore` | number，0–1 | **仅用于待确认队列排序的分值，不是概率** |
| `links[].evidenceIds` | string[] | 支撑证据 ID 数组 |
| `links[].status` | string，枚举 | `proposed`（候选，未确认）/ `confirmed`（本人认领）/ `rejected`（已拒绝）/ `partial`（部分或仅重合） |
| `links[].userShareRatio` | number，0–1，可选 | 人工分摊归属比例（如一笔费用 0.6 归某项目） |
| `links[].stage` | string，可选 | 卡 10 证据链阶段：`purchase` / `config` / `session` / `diff` / `verification` |
| `cardOverrides[].cardId` | string，必填 | 被编辑卡片 ID，固定格式 `card-01`–`card-12`（如 `"card-03"`）；在 `cardOverrides` 内不可重复 |
| `cardOverrides[].userText` | string，可选 | 你改写的卡面短句（渲染与 HTML 导出时会做文本转义） |
| `cardOverrides[].privacy` | string，可选 | `self` / `trusted` / `public` |
| `cardOverrides[].hidden` | boolean，可选 | 设为 `true` 时，该卡会从 `generateStoryCards` 的输出数组中**移除**（界面与导出都不再包含它，十二卡可能剩 11 张）；想恢复展示需把 `hidden` 改回 `false` 或删掉该覆盖项 |
| `settings.quietThresholdDays` | number，正整数 | 项目静默多少天视为重启/长跑分界的阈值（默认 `180`） |
| `settings.humanLogins` / `humanEmails` | string[] | 本人 GitHub 登录名 / 绑定邮箱列表 |
| `settings.agentLogins` | string[] | Agent 作者登录名列表 |
| `settings.botLogins` | string[] | Bot 登录名列表（空白模板默认含 `dependabot[bot]`、`renovate[bot]`、`github-actions[bot]`） |
| `settings.sampleMinDenominator` | number，正整数 | 最小样本分母（默认 `10`）；有效分母小于该值时比例/人设类指标降级为案例展示 |

#### `StoryCard`（卡片对象说明）

十二张卡是由 `generateStoryCards` 根据上述数据和 `cardOverrides` **计算出来**的视图对象（ID 为 `card-01`–`card-12`，含 `number` 1–12、`actId` `act-1`–`act-4`、`actTitle`、`title`、`primaryTag`（主标签，`tags` 数组的首项）与 `tags`（取自 `原始记录` / `候选关联` / `我的补录`）、`status`（`ready` / `degraded_cases` / `awaiting_input`）、`metricKey`（指标键名）、`metrics`（数值/字符串/空值指标字典）、`denominators`（分母字典）、`evidenceIds`、`caseStudyIds`（降级案例 ID 列表）、`front`（`symbol`、`headline`、`userText`、`visualNote`）、`back`（`legend`、`formula`、`denominatorNote`、`coverage`、`missingSources`、`exclusions`、`boundaries`）、`privacy` 和 `isDemo`（是否虚构演示卡））。图例项 `CardLegendItem` 含 `label`（标签名）、`value`（显示值）和 `shape`（`solid` 实心 / `hollow` 空心 / `hatch` 斜线纹理）。项目 JSON 里保存的是输入与 `cardOverrides`，不需要手工在 JSON 里维护 `StoryCard`。暗卡（`allowEvidenceLink: false`）即使填了 `linkedIds`，这些 ID 也不会被放进第 12 卡的 `evidenceIds`。

跨源关联的连线与排序规则（`src/lib/links.ts`）：

- **线型**：只有 `status: "confirmed"` **且** `method` 不是 `time` 的强证据边画**实线**；纯时间相邻（即使确认了）或未确认候选画**虚线**；`status: "partial"` 画虚线；`status: "rejected"` 隐藏不画。
- **候选排序分 `triageScore`**：由同仓（0.35）、路径重合（0.35）、时间重叠（0.20）、哈希匹配（0.10）加权相加；列表排序时 `proposed` 候选按分值降序排在前面，已确认或已拒绝的关联不混进待确认队列。分值只用于排队，**不是概率**。

### 5.3 CSV 通用规则

三类 CSV 解析器遵循同一套底层规则：

- **编码与换行**：UTF-8（可带或不带 UTF-8 BOM），换行支持 `LF` 或 `CRLF`。
- **引号与逗号**：按 RFC 4180 处理。字段含英文逗号、换行或双引号时，必须用英文双引号 `"` 包住整个字段；字段内的双引号写成两个 `""`。例如 `"街角咖啡, 南窗店"`、`"[{""path"":""src/a.ts"",""added"":12,""deleted"":3}]"`。
- **表头**：首行是英文表头。表头列数必须与每一数据行的列数一致（多一个尾逗号也会报“列数不一致”）。表头名前后空格会被去除，但**表头名拼写必须精确**（区分大小写），不能有重复表头。
- **必需列与可选列**：下表标“必需表头 + 必填值”的列必须在表头中出现且单元格非空；标“可选”的列可以整列省略（解析时按空值处理），也可以保留并留空单元的值。本仓库模板给出了**全部列的推荐顺序**，最稳妥是不要删列、不要改列名。多余未识别列会被忽略。
- **空行与说明行**：不要像支付宝 / 微信原始导出那样在文件开头放几行中文说明；第一行就是表头。文件末尾正常换行没问题。
- **纯表头空模板**：只含一行表头的模板文件是合法的，导入结果是 `0` 条记录（返回空数组）。
- **重复 ID**：同一个文件内 `id`（交易、Agent 事件）或 `sha`（提交）重复会被判为导入错误。

### 5.4 `transactions.csv` 逐列说明（24 列）

完整表头（顺序如下）：

```csv
id,kind,amount,currency,tsAuth,tsPost,experienceStart,experienceEnd,localTz,merchant,category,essential,accountId,counterAccountId,orderId,refundOf,transferPairId,subscriptionId,itemId,projectId,reviewVerdict,unknownSource,evidenceIds,note
```

| 列名 | 必填要求 | 格式 / 枚举 | 说明 |
|---|---|---|---|
| `id` | 必需表头，值必填 | 非空字符串，文件内唯一 | 交易 ID |
| `kind` | 必需表头，值必填 | 11 种 `TransactionKind` 之一（见 5.2） | 决定该笔钱是否进日常消费等口径 |
| `amount` | 必需表头，值必填 | 非负十进制元字符串，最多两位小数（如 `19.90`） | 退款也填正数；解析成整数分 |
| `currency` | 必需表头，值必填 | 三位大写字母，如 `CNY` | 小写 `cny` 会报错 |
| `tsAuth` | 必需表头，值必填 | 带时区 ISO 时间 | 下单 / 刷卡时间 |
| `tsPost` | 可选 | 带时区 ISO 时间或留空 | 清算入账时间 |
| `experienceStart` | 可选 | 带时区 ISO 时间或留空 | 体验开始时间 |
| `experienceEnd` | 可选 | 带时区 ISO 时间或留空 | 体验结束时间 |
| `localTz` | 必需表头，值必填 | IANA 时区名，如 `Asia/Shanghai` | 本地日界时区 |
| `merchant` | 可选（表头可省或值可空） | 字符串；含逗号需引号 | 现金提取可留空；缺列时默认 `""` |
| `category` | 必需表头，值必填 | 非空字符串 | 品类；退款建议与原购买保持一致 |
| `essential` | 可选 | `true` / `false` / 空 | 是否刚需 |
| `accountId` | 必需表头，值必填 | 非空账户 ID | 本方账户 |
| `counterAccountId` | 可选 | 账户 ID 或留空 | 对手账户（互转 / 还款用） |
| `orderId` | 可选 | 订单号或留空 | 商户订单号 |
| `refundOf` | 可选 | 原交易 `id` 或留空 | `refund` 应填原交易 ID，指向别的行，不能指向自身 |
| `transferPairId` | 可选 | 配对 ID 或留空 | 同一笔互转的两条记录共用一个 `transferPairId` |
| `subscriptionId` | 可选 | 订阅 ID 或留空 | 关联订阅档案 |
| `itemId` | 可选 | 耐用品 ID 或留空 | 关联物品年轮 |
| `projectId` | 可选 | 项目 ID 或留空 | 关联项目 |
| `reviewVerdict` | 可选 | `真浪费` / `买了安心` / `交了学费` / `说不清` 或留空 | 第 4 卡判词，工具不替你预填 |
| `unknownSource` | 可选 | `true` / `false` / 空 | 现金或代付去向未知时写 `true` |
| `evidenceIds` | 可选 | 分号分隔 ID，如 `ev1;ev2` | 留空得到 `[]` |
| `note` | 可选 | 文本（含逗号需引号） | 备注 |

### 5.5 `agent-events.csv` 逐列说明（29 列）

完整表头（顺序如下）：

```csv
id,kind,sessionId,ts,endTs,localTz,sourceTool,taskId,taskLayer,promptText,inputKind,isSidechain,toolName,callId,argsFingerprint,outcome,durationMs,permissionMode,decision,verificationPassed,messageId,requestId,inputTokens,outputTokens,cacheReadInputTokens,cacheCreationInputTokens,apiEquivalentCents,paidCents,evidenceIds
```

| 列名 | 必填要求 | 格式 / 枚举 | 说明 |
|---|---|---|---|
| `id` | 必需表头，值必填 | 非空字符串，文件内唯一 | 事件 ID |
| `kind` | 必需表头，值必填 | `prompt` / `tool_call` / `verification` / `permission_decision` / `compact` / `session_start` / `session_end` / `usage` / `subagent` | 事件类型 |
| `sessionId` | 必需表头，值必填 | 非空字符串 | 会话 ID |
| `ts` | 必需表头，值必填 | 带时区 ISO 时间 | 事件时间 |
| `endTs` | 可选 | 带时区 ISO 时间或留空 | 结束时间（用于墙钟区间） |
| `localTz` | 必需表头，值必填 | IANA 时区名 | 本地时区 |
| `sourceTool` | 必需表头，值必填 | 非空字符串 | 工具名称 |
| `taskId` | 可选 | 字符串 | 任务分组 |
| `taskLayer` | 可选 | `coding` / `exploration` / `unknown` | 编码任务与探索问答分层 |
| `promptText` | 可选 | 文本（引号需转义） | 提示词；非 `human` 或 sidechain 的不计入人类轮次 |
| `inputKind` | 可选 | `human` / `tool_result` / `system_reminder` / `command_metadata` | 输入来源类别 |
| `isSidechain` | 可选 | `true` / `false` / 空 | 子 Agent 或分支标记 |
| `toolName` | 可选 | 字符串 | 工具名 |
| `callId` | 可选 | 字符串 | 调用 ID |
| `argsFingerprint` | 可选 | 字符串 | 同参指纹；相同指纹连续失败可识别循环 |
| `outcome` | 可选 | `success` / `failure` / `unknown` | 工具或事件结果 |
| `durationMs` | 可选 | 非负整数字符串 | 毫秒耗时 |
| `permissionMode` | 可选 | 字符串 | 权限模式快照（不计作批准率） |
| `decision` | 可选 | `allow` / `deny` | 明确批准 / 拒绝（用于 `permission_decision`） |
| `verificationPassed` | 可选 | `true` / `false` / 空 | 验证是否通过 |
| `messageId` | 可选 | 字符串 | 消息 ID（usage 去重参考） |
| `requestId` | 可选 | 字符串 | 请求 ID（usage 去重参考） |
| `inputTokens` | 可选 | 非负整数或留空 | 非缓存输入 token |
| `outputTokens` | 可选 | 非负整数或留空 | 输出 token |
| `cacheReadInputTokens` | 可选 | 非负整数或留空 | 缓存读取 token |
| `cacheCreationInputTokens` | 可选 | 非负整数或留空 | 缓存创建 token |
| `apiEquivalentCents` | 可选 | **非负整数分**（不是元） | API 等价估值 |
| `paidCents` | 可选 | **非负整数分**（不是元） | 实付金额 |
| `evidenceIds` | 可选 | 分号分隔 ID | 证据列表 |

四个 token 列任意一个非空（或 JSON 中给了 `usage`）就会生成 `usage` 对象；CSV 中没填的那一项 token 默认按 `0` 计。API 等价估值、实付金额和 token 数都是分开统计的。

导入后指标层的 Agent 计算口径（与 `src/lib/agent.ts` 一致）：

- **年份过滤**：按事件 `ts` 在各自 `localTz` 下的年份筛选年报年份。
- **usage 去重**：凡带 `usage` 或成本字段的事件都算用量候选；有 `messageId` 或 `requestId` 时按 `messageId + requestId` 组合归并，否则按本条 `id` 归并。同一组里 token 取“总 token 最大的一条快照”（`cacheRead` 等四项之和比较），`apiEquivalentCents` 取组内最大值，`paidCents` 则对组内各条显式值求和——因此同一次扣款不要在重复快照里重复填 `paidCents`。
- **人类轮次**：`kind: "prompt"` 且 `isSidechain` 不为 `true`，并且 `inputKind` 显式为 `human`，或未填 `inputKind` 但 `promptText` 非空白。工具回显、系统提醒、命令元数据和 sidechain 会被排除。
- **时间三种口径**：会话墙钟取同 `sessionId` 所有事件首末时间的区间并集；机器活跃取 `tool_call` / `subagent` 区间并集；用户活跃把每条人类 prompt 向后计 15 分钟窗口再取并集，另算最大并发会话数。墙钟时间不等于你本人投入的工作时长。
- **失败率分母**：只看 `tool_call` 中 `outcome` 明确为 `success` 或 `failure` 的记录，分母为两者之和；`unknown` 或漏填结果的不进成败分母。
- **权限批准率**：只统计 `kind === "permission_decision"` 且 `decision` 为 `allow` / `deny` 的事件；带 `permissionMode` 的快照只计入“被忽略的模式快照数”。
- **任务与救场**：同一 `taskId` 下至少有 1 条 `kind: "verification"` 才算“可验证任务”。救场率分母是“曾出现 `tool_call` 失败且可验证”的任务数，分子是“首次失败时刻之后出现过 `verificationPassed: true`”的任务数。`passAt1` 在可验证任务数小于 `settings.sampleMinDenominator`（默认 10）时不计算（返回空），卡片降级展示最多 3 个真实案例。

### 5.6 `commits.csv` 逐列说明（17 列）

完整表头（顺序如下）：

```csv
sha,repoId,authorName,authorEmail,authorLogin,authorTs,committerTs,pushTs,parents,message,trailers,isFork,patchId,isPrivateRepo,filesJson,retainedCleanLines,evidenceIds
```

| 列名 | 必填要求 | 格式 / 枚举 | 说明 |
|---|---|---|---|
| `sha` | 必需表头，值必填 | 非空提交哈希，文件内唯一 | 提交唯一标识 |
| `repoId` | 必需表头，值必填 | 非空字符串 | 仓库标识 |
| `authorName` | 必需表头，值必填 | 非空字符串 | 作者显示名 |
| `authorEmail` | 可选 | 邮箱或留空 | 与 `settings.humanEmails` 对照 |
| `authorLogin` | 可选 | 平台登录名或留空 | 与四桶归因名单对照 |
| `authorTs` | 必需表头，值必填 | 带时区 ISO 时间 | author date |
| `committerTs` | 必需表头，值必填 | 带时区 ISO 时间 | committer date |
| `pushTs` | 可选 | 带时区 ISO 时间或留空 | push 时间 |
| `parents` | 可选 | 分号分隔 SHA（如 `sha1;sha2`） | 两个及以上父 SHA 表示 merge commit |
| `message` | 可选 | 字符串（含逗号/换行需引号） | 提交说明；公开版默认不直接引用原文 |
| `trailers` | 可选 | 分号分隔尾标，如 `Co-authored-by: A <a@b.com>` | 尾标含英文逗号时注意整体加引号 |
| `isFork` | 可选 | `true` / `false` / 空 | fork 非合并提交按规则排除 |
| `patchId` | 可选 | 字符串 | patch-id 辅助去重 |
| `isPrivateRepo` | 可选 | `true` / `false` / 空 | 私库标记 |
| `filesJson` | 可选（强烈建议填） | JSON 数组字符串，且整格按 CSV 规则加双引号并转义 | 解析后为 `GitFileChange[]`；每项含 `path`（非空 string）、`added` / `deleted`（非负整数）及可选布尔排除标记 `lockfile`、`generated`、`vendor`、`minified`、`formattingOnly` |
| `retainedCleanLines` | 可选 | 非负整数或留空 | 后续近似留存 clean 行数 |
| `evidenceIds` | 可选 | 分号分隔 ID | 证据列表 |

`filesJson` 单元格内容（JSON 本体）长这样：

```json
[{"path":"src/a.ts","added":12,"deleted":3,"lockfile":false}]
```

写进 CSV 单元格时，外层加双引号、内部每个双引号翻倍，因此在 `.csv` 文件里看到的是：

```csv
"[{""path"":""src/a.ts"",""added"":12,""deleted"":3,""lockfile"":false}]"
```

### 5.7 退款、转账与对账口径规则

以下规则与 `src/lib/finance.ts` 的实际计算保持一致：

- **退款**：`kind` 用 `refund`，金额填正整数分（CSV 填正十进制元）。当 `refundOf` 指向一条存在的 `purchase` 或 `fee` 交易时，退款**强制冲减原交易所在的品类**（即使退款记录自己填了别的 `category`），原交易品类净额减少，同时累计退款单独视图。找不到 `refundOf` 或原交易不是消费/手续费时，退款按自身 `category` 冲减，并进入 `refunds.unmatchedIds` 与待复核列表 `pendingReview.unpairedRefundIds`。JSON 校验明确拒绝 `refundOf === id`（自己退给自己）。CSV 解析器本身只检查格式，漏填 `refundOf` 不会报错，但会变成未配对退款，需人工补齐。
- **日常消费总额与手续费**：`purchase` 和 `fee` 都会进入品类总支出与消费合计（`fee` 同时单列到 `feeCents`），净消费 = 消费与手续费毛额 − 退款额。`income` 只计入收入，不进日常消费。
- **非刚需首笔**：卡 01 的“非刚需首笔”只统计 **`kind: "purchase"` 且 `essential` 显式为 `false`** 的交易；`essential` 留空 / 省略不算“非刚需”。时间排序受时间口径影响：默认按 `tsAuth`（下单/刷卡时间），也可选 `tsPost`（入账时间）或 `experience`（`experienceStart` 优先，无则回退 `tsAuth`）；归属年份和月份按每条记录的 `localTz` 换算。
- **内部互转**：用 `kind: "transfer"`。互转不计消费也不计收入，归入排除资金移动额 `excludedMoneyMovementCents`。同一 `transferPairId` 下有 **至少 2 条**记录才进入 `pairedGroupIds`；只有一条或没有 `transferPairId` 的 transfer 会进入 `transfers.unpairedIds` 待人工核对。另外，带 `transferPairId` 的 `credit_card_repayment` 也会参与配对分组检查。
- **信用卡还款 / 理财申赎 / 押金 / 借还款本金**：分别用 `credit_card_repayment`、`investment`、`deposit`、`loan_principal`，不要填成 `purchase` 或 `income`。注意 `adjustment` 不在这五类排除资金移动中，请只用于明确的调整项并核对结果。
- **现金与代付**：`cash_withdrawal` 单独计入 `cashWithdrawalCents`，标签固定为“现金提取，去向未知”，不计入净消费。`unknownSource: true` 或 `purchase` 但 `merchant` 为空字符串的交易会计入 `unknownSourceCents` 并进入 `unknownSourceIds` 待确认列表。
- **币种**：账务指标按指定主币种（默认 `CNY`）统计，其他币种记录不会自动按汇率折算混入人民币总额，而是计入 `currencyExcludedCount`。外币账单请先统一换算或单独按币种查看。
- **解析校验通过 ≠ 账务已经平账**：导入器负责 schema、类型、枚举和重复 ID 校验；账户对账使用 `期初 + 收入 − 支出 + 调整 = 期末`（全部整数分），未配对退款/转账和归属比例仍需在界面核对并人工认领。

### 5.8 导入错误处理

导入采用**先完整校验、后返回结果**的方式：任何一项校验失败，解析器会抛出 `DataImportError`（包含 `.issues` 数组），不会返回一半成功的数据。每个 issue 有 `path`（出错位置）和中文 `message`（具体原因及可选值）。

- **JSON 错误路径**：如 `schemaVersion`、`transactions[2].amountCents`、`memories[0].visibility`。
- **CSV 错误路径**：包含逻辑记录索引与 CSV 行号提示及列名，例如 `rows[1]（CSV 第2行）.amount`，消息里列出原因。
- **错误汇总**：一次导入通常会把能发现的多个字段问题一起列出来；按提示逐条改完后**重新选择文件导入**即可，不用只改第一处反复试。

常见报错与处理对照表：

| 报错关键词 / 场景 | 原因 | 修正办法 |
|---|---|---|
| `JSON 语法错误` | 文件不是合法 JSON（多余尾逗号、中文引号、少括号等） | 用编辑器或 `JSON.parse` 检查语法，确保 UTF-8 纯 JSON 文件 |
| `未定义顶层字段` | 顶层多了模型里没有的键（例如手写加了注释字段） | 删除多余顶层键，对照 `yearbook-demo.json` |
| `仅支持 schemaVersion=1` | 版本号不对或缺失 | 改为数字 `1`（不是字符串 `"1"`） |
| `必须是数组（无数据时填 []）` | 把空数组写成了 `null`、漏写数组键 | 给所有要求的顶层数组补 `[]` |
| `amountCents 必须是非负安全整数` | JSON 金额写了 `12.5`、负数或单位写成了元 | 换算为整数分，退款写正数 |
| `amount 必须为正十进制金额且最多两位小数` | CSV 金额写了 `1.234`、`12,00`、`-5`、`¥12` | 改为 `1.23` 这类无前缀十进制元字符串 |
| `时间格式无效` / `时区` | 写了 `2026-01-02 08:00` 或漏写 `Z` / `+08:00`，或月份日期非法 | 改为 `2026-01-02T08:00:00+08:00`；检查 `localTz` 是 `Asia/Shanghai` 等合法 IANA 名 |
| `枚举值无效` | 大小写错（如 `Purchase`、`Buy`）、写了中文 kind 或列表外枚举 | 按报错消息中 `可选 ...` 列出的值原样填写 |
| `ID 重复` / `sha` 重复 | 同一数组 / 文件内出现两条相同 `id`（或 `sha`、`cardId`） | 合并重复记录或改成唯一 ID |
| `退款不能指向自身` | `refundOf` 等于本条交易自己的 `id` | 把 `refundOf` 改为原购买记录的 `id` |
| `布尔值须为 true 或 false` | CSV 布尔写了 `yes`、`1`、`True` | 改为小写 `true`、`false` 或留空 |
| `filesJson 不是合法的 JSON 数组` / `filesJson` 其他错误 | JSON 字符串没转义双引号、不是数组、缺 `path` 或 `added`/`deleted` 不是非负整数 | 先单独构造合法 JSON 数组，再用 CSV 双引号转义填入 |
| `缺少必需列` | 第一行缺了某必需表头，或表头拼错 | 对照模板首行补齐必需表头 |
| `表头列重复` | 同一表头名出现两次 | 删除重复列 |
| `列数为 ... 与表头列数 ... 不一致` | 字段里的英文逗号没加引号，或行尾多打了逗号 | 给含逗号字段整体加 `"..."`，或修正尾逗号 |
| `未闭合引号` / `闭引号后存在意外字符` | 引号没配对，或闭引号后紧跟普通文字 | 字段内双引号写成 `""`，闭引号后只接 `,` 或换行 |
| `triageScore 须在 0–1` / `userShareRatio 须在 0–1` | 比例写成了百分数 `60` | 改成小数 `0.6` |

---

## 6. 隐私边界与公开分享检查清单

### 6.1 本地处理的真实边界

- 导入的 CSV 和项目 JSON 只在当前浏览器标签页的内存里解析和计算；本工具不上传文件、不请求外部 LLM 总结、不加载第三方统计脚本或远程字体。
- 应用**不使用 `localStorage` 或 `IndexedDB` 自动持久化**。这减少了本机浏览器残留副本，但也意味着：刷新、关闭标签页或浏览器崩溃后，未导出的修改会丢失。
- 显式保存方式只有一种主渠道：**导出项目 JSON**。请把它保存到仓库目录之外的位置（例如移动硬盘或私人同步盘），建议目录权限仅本人可读。
- 若导出了 `self` 私享版独立 HTML，它同样包含卡片里的明细与文字，只应在本地打开。验证是否真的“不联网”，可以在浏览器 DevTools → Network 面板刷新或重新导入，确认除本地静态资源外没有外部请求。

### 6.2 三档受众不要混用

| 档位 | 谁能看 | 发布方式 |
|---|---|---|
| `self` 私享 | 只有你自己 | 本地网页、本地文件，不部署到公网 |
| `trusted` 指定朋友 | 你逐个确认过的人 | 加密离线包（密码走另一渠道）或带访问控制的链接，**不要直接传公开 Pages** |
| `public` 公网陌生人 | 所有人、爬虫、未来的搜索引擎缓存 | 只放粗比例、宽时间区间和白名单节点名；按“全世界都会下载”来检查 |

`noindex`、`robots.txt`、私有仓库名或“前端开关隐藏字段”都不是访问控制。独立 HTML 或 JSON 里只要写入了字段，懂技术的人就能把它读出来。

### 6.3 假名化 ≠ 匿名化

把姓名、商户或仓库名替换成稳定代号（哈希或 HMAC 假名）**不等于匿名**。熟人和同事已经知道你的城市、单位、作息和圈子，稀有商户 + 精确时间 + 项目名组合，往往足以重新识别你。手机号等低熵字符串即使用哈希也可能被字典穷举。所以：

- 不要宣称“已哈希，所以绝对匿名”；
- 同一页里长期一致的假名仍然能串起你的轨迹，公开分享优先删掉或粗化，而不是换个名字保留细节；
- 公网分享前，**逐卡翻面检查正面、背面、证据列表和导出文件源码**，不要只看页面好不好看。

### 6.4 公开分享前逐卡检查清单

对每一张准备导出的卡（01–12）逐项打勾：

- [ ] **金额与收入**：精确金额、余额、收入、投资盈亏是否已按受众改成区间、指数或关闭？
- [ ] **精确时间**：秒级时间戳、深夜作息、固定通勤时段是否粗化到月份 / 季度 / 时段段？
- [ ] **地点与路线**：常住小区、公司地址、经纬度、通勤路线、行程票据是否已删除或粗化到大区？
- [ ] **商户与健康 / 敏感消费**：医疗、心理、宗教、政治、成人、约会、药房等敏感商户是否并入粗大类？不要用消费反推身体或精神状况。
- [ ] **私库与代码证据**：私有仓库名、分支名、issue / PR 标题、代码片段、内部域名是否替换或移除？
- [ ] **Prompt 与工具原文**：卡片引用的对话片段、工具参数、报错回显是否逐句由你本人放行？原文里有没有密钥（`sk-`、`ghp_`、PEM 私钥、JWT）、连接串密码、Cookie？
- [ ] **本机路径与用户名**：`/Users/...`、`C:\Users\...`、用户名、邮箱、电话、内网 IP 是否已清除？（卡片 JSON / HTML 源码里也要搜一遍。）
- [ ] **人物与旁人**：家人、同事、朋友的昵称或可推断关系是否经当事人同意？第 12 卡无痕暗卡的可见性是否仍是 `self`？
- [ ] **证据定位符与元数据**：证据编号、文件哈希、commit SHA、订单号是否可反查到你本人？图片是否由本工具重新绘制导出（无 EXIF / 截图角落信息）？PDF 用“全选复制”测试过没有隐藏文字吗？
- [ ] **文案语气**：是否把“同期出现”写成了“导致 / 因为”？是否把数据缺口写成了“低谷 / 摸鱼”？是否留下了只有熟人才懂但足以定位你的细节？

如果准备把文件发到 GitHub 或静态托管，构建目录里不应出现 `.env`、原始 CSV、个人项目 JSON 备份或 sourcemap 中的源码注释。一旦误发真实密钥，第一件事是**立即吊销并轮换密钥**，而不是只删页面或删 commit。

---

## 7. 目录结构

下载解压后的典型目录如下（`node_modules/` 和 `dist/` 分别是安装依赖与构建后生成的目录）：

```text
.
├── README.md                      # 本使用说明与字段参考
├── package.json                   # npm 脚本与依赖清单
├── package-lock.json              # 锁定依赖版本
├── tsconfig.json / tsconfig.node.json
├── vite.config.ts                 # Vite / Vitest 配置（dev 与 preview 绑定 127.0.0.1）
├── index.html
├── 2026个人年终总结项目计划.md      # 原始设计与口径来源
├── public/
│   └── samples/                   # 可直接下载 / 导入的虚构样例与空模板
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
│   ├── main.tsx                   # React 入口
│   ├── App.tsx                    # 工作台主界面与导入/编辑/导出流程
│   ├── styles.css                 # 暖纸油墨视觉与 @media print 打印样式
│   ├── types/                     # YearbookData、Transaction、StoryCard 等 TS 类型
│   ├── data/                      # 空白数据工厂、虚构演示数据等
│   └── lib/                       # CSV/JSON 导入、账务与指标、十二卡生成、导出与绘图工具
├── tests/                         # Vitest 测试（解析、口径、十二卡、隐私与导出等）
└── dist/                          # 运行 npm run build 后生成的静态构建产物（不入库）
```

---

## 8. 故障排查

### 安装与启动

**`npm install` 报 `EBADENGINE` 或 Node 版本不支持**：执行 `node -v` 确认是 20.19+ 或 22.12+。切换 Node 版本后删除 `node_modules`（和必要时重新生成锁文件前先确认团队约定）再运行 `npm install`。

**下载解压后运行命令提示找不到 `package.json`**：你当前终端目录不对。用 `cd` 进入同时包含 `package.json` 和 `index.html` 的那一层目录再执行命令。

**端口 5173 被占用 / 浏览器打不开**：看终端实际打印的端口号；也可以换端口启动，例如 `npm run dev -- --port 5175`。确认终端进程没有被关闭。

**`npm run preview` 打不开或内容很旧**：先重新运行 `npm run build`，再运行 `npm run preview`；确认 preview 进程使用的是最新生成的 `dist/`。

### 导入与数据

**JSON 导入失败，提示格式或字段错误**：用编辑器确认文件是 UTF-8、以 `{` 开头，能用 `JSON.parse` 解析；检查是否少逗号、多了尾逗号，或误把 CSV 文件当 JSON 导入。对照 `yearbook-demo.json` 检查必填字段、数组类型和枚举值。程序校验失败时不会把半截非法数据悄悄当成成功导入。

**CSV 导入报“缺少列 / 表头不匹配”**：第一行必须是精确英文表头（表头名区分大小写，拼写须一致），不要保留 Excel 或支付宝 / 微信原始导出文件前面的说明行。先打开样例 CSV 对照列名，详见 [5.3](#53-csv-通用规则)。

**CSV 金额对不上或报 `amount` 格式错误**：交易 CSV 的 `amount` 填**十进制元**（如 `12.34`，最多两位小数），而 JSON 的 `amountCents` 和 Agent CSV 的 `apiEquivalentCents` / `paidCents` 填**整数分**（如 `1234`）。不要在数字里夹带 `¥`、千分位逗号、正负号或空格。带逗号的文本必须用英文双引号包起来。

**日期没有算进 2026 年 / 月份错位**：优先使用带时区偏移的 ISO 8601 时间（如 `2026-03-08T09:30:00+08:00`），不要只写不带时区的本地字符串再跨时区打开。检查日期是否落在年报统计窗口内。

**退款或转账被算进了消费**：检查交易类型 / 分类枚举是否填对，退款是否填写了原交易关联字段（`refundOf` 或对应字段名，见字段表），内部转账双方是否使用了配对标识。未配对的转账 / 退款会进入财务指标的 `transfers.unpairedIds` / `refunds.unmatchedIds` 和 `pendingReview` 待复核列表。

**Agent 成本看起来很高 / 和信用卡扣款不一致**：Agent 事件里的 `apiEquivalentCents` 多数是按 API 价目表折算的**等价估算**，不是订阅套餐下的真实扣款；实付金额看 `paidCents` 并以账单为准。流式分块或 resume 重复记录若 `messageId` / `requestId` 没填对，会影响 usage 归并去重。

**刷新页面后数据没了**：这是设计使然——本工具不写 `localStorage` / `IndexedDB`。重新导入你刚才导出的项目 JSON 即可恢复；如果尚未导出，内存中的未保存修改无法找回。

### 导出、打印与分享

**导出的独立 HTML 双击后样式或字体和开发页略有差异**：独立 HTML 使用内联 CSS 和本机系统字体回退栈（如 Noto Sans SC / 苹方 / 微软雅黑 / 宋体），不加载外部字体文件，并通过 CSP `default-src 'none'` 禁止外部请求和脚本。不同电脑安装的中文字体不同，字形略有差异是正常的；可断网双击验证它能完整离线显示。

**独立 HTML / Markdown 导出后少了好几张卡**：检查导出受众档位是否为 `trusted` 或 `public`。`trusted` 只导出卡片隐私为 `trusted`/`public` 的卡，`public` 只导出 `public` 的卡；另外 `cardOverrides.hidden: true` 的卡也会从生成结果中移除。需要完整私享版时请选 `self`。

**PNG 上的话被截成了省略号**：Canvas 绘制有行数上限（正面读数 3 行、你的话 8 行）。把卡面短句改短、提炼成一句核心的话再导出，比把长段落硬塞进票卡更清晰。

**PNG 文字没显示全或截图截到动画中间**：导出前等页面字体加载和动画完成；逐个点击导出按钮，不要用系统截图工具截半屏代替。导出后用图片查看器看一遍 1080×1920 全图。

**打印出来没有底色 / 变成 A4 / 卡片被拦腰截断**：打印设置里手动选纸张 **A5**，勾选 **背景图形**；用打印预览翻页检查分页。浏览器打印对话框设置不会写进导出文件，需要另存为 PDF 时再核对一次页数和文字层。

**找不到导入后的样例按钮或下载链接**：README 里的链接是相对仓库源码的路径；如果你在网页里操作，使用页面上的导入文件选择框，或在浏览器地址栏访问开发服务器下的 `/samples/<文件名>` 验证静态样例是否存在（文件需位于 `public/samples/`，生产构建后在 `dist/samples/`）。

---

## 9. 口径与设计边界

为避免年报变成“数据审判”，阅读卡片时请记住几条固定口径：

1. **钱移动 ≠ 消费**：内部互转、信用卡还款、理财申赎、押金、借还款本金不计日常消费；退款回原品类并保留退款视图。
2. **记录时间 ≠ 体验时间**：下单 / 刷卡时间、清算入账时间和实际体验区间（年卡、机票、演出）是不同概念；跨年体验以实际体验区间理解。
3. **MCC / 商户类别 ≠ 商品用途**：在超市买了电器、在药房买了日用品，都不能只凭商户类别断定用途；现金和代付允许标“未知”。
4. **API 等价估值 ≠ 实付**：订阅套餐里折算出来的模型调用价值只是参考估算。
5. **权限模式 ≠ 批准结果**：`permissionMode` 只是模式快照；明确的 allow / deny 只认可验证事件。
6. **尾标 ≠ 完整归因**：`Co-authored-by` 可能漏写、手填或被 squash 丢弃；`ci_bot` 单独剔除，不命中本人身份名单的提交保留 `unknown`。不发布缺乏逐行链路的“AI 代码行占比”。
7. **不推断敏感人生事实**：不会由医院 / 药房 / 鲜花 / 房租 / 深夜提交推断疾病、怀孕、分手、丧亲、孝心、懒惰或 burnout。
8. **机器不写人生意义**：你可以改判词、改标题、删卡片文字、拒绝候选关联，也可以只留一本完全由自己书写的年报。
