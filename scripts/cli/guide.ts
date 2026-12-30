import { readFileSync } from 'node:fs';
import { STORY_SCENE_SPECS } from '../../src/lib/story';
import { CSV_FORMAT_SPECS } from '../../src/lib/import';
import type { WorkspacePaths } from './workspace';
import { writeFileAtomic } from './workspace';

function readBasePrompt(): string {
  const url = new URL('../../public/agent-yearbook-prompt.md', import.meta.url);
  return readFileSync(url, 'utf8')
    .replace(
      /图片主导的默认 \d+ 屏已内置本地示例配图\/意象图，不需要你提供图片补齐版面。/,
      `图片主导的动态年度故事会按数据生成 2–${STORY_SCENE_SPECS.length} 页，并内置本地馆藏意象图，不需要你提供图片补齐版面。`,
    )
    .replace(
      /^  - 默认 \d+ 屏视觉是.*$/m,
      '  - 默认视觉是本地馆藏意象图，只作情绪意象，**不是本人实拍、不代表本人真实经历**。不要把任何 AI 图冒充本人照片写入 `storyPhotos`；本人照片放入某页后会替换该页默认视觉。',
    )
    .trim();
}

function formatSpecLines(): string {
  return Object.entries(CSV_FORMAT_SPECS)
    .map(([key, spec]) => {
      return `- \`${key}\`（文件名示例 \`${spec.filename}\`）：必需列 \`${spec.requiredColumns.join(', ')}\`；全部列：\`${spec.headers.join(', ')}\`。${spec.amountRule}`;
    })
    .join('\n');
}

export function buildAgentGuide(): string {
  const base = readBasePrompt();
  const sceneKeys = STORY_SCENE_SPECS.map((spec) => spec.key);
  const maxSceneCount = STORY_SCENE_SPECS.length;
  const lastSceneNumber = String(maxSceneCount).padStart(2, '0');
  return `${base}

---

## 工作目录约定（CLI workspace）

每个目录是一份独立的年度故事工作区：

- \`yearbook.json\`：唯一数据源，\`schemaVersion=1\` 的 \`YearbookData\`。初始化用 \`init --year\`，已存在时绝不覆盖。
- \`data/\`：放置原始 CSV/JSON 草稿。CLI 导入时只读源文件（不修改、不删除、不覆盖原文件），解析、去重、schema 校验全部在内存中通过后，才原子替换 \`yearbook.json\`。
- \`photos/\`：\`photo add\` 处理后输出的 JPEG（自动旋转、去除 EXIF 等元数据、最长边不超过 1600），原图不动；同时把 \`data:image/jpeg;base64,...\` 写入 \`storyPhotos[].src\`。
- \`agent-guide.md\`：本指南，由 \`init\` 或 \`agent-guide\` 写入。
- \`out/\`：\`render\` 默认输出目录（也可用 \`--out\` 指定其他路径，但不能指向 \`yearbook.json\`、\`data/\`、\`photos/\`、\`agent-guide.md\` 或任何已导入/照片源文件；大小写变体与路径穿越同样拒绝，退出码 2 \`UNSAFE_OUT_PATH\`，PNG 目标目录也执行同样检查）。

## 导入字段与 CSV/JSON 规则

- \`import --type transactions\`：CSV 或 JSON 数组（或 \`{"transactions":[...]}\`），写入 \`transactions\`，按 \`id\` 去重。
- \`import --type agent\`：CSV 或 JSON 数组（或 \`{"agentEvents":[...]}\`），写入 \`agentEvents\`，按 \`id\` 去重。
- \`import --type commits\`：CSV 或 JSON 数组（或 \`{"gitCommits":[...]}\`），写入 \`gitCommits\`，按 \`sha\` 去重。
- \`import --type project\`：JSON（数组、单个 Project 对象或 \`{"projects":[...]}\`），写入 \`projects\` 项目档案数组，按 \`id\` 去重。**注意：它合并的是 \`projects\` 子集，不是浏览器导出的整份 \`YearbookData\` 项目备份 JSON**；整份备份恢复请用该 JSON 替换工作区 \`yearbook.json\` 文件后运行 \`validate\` 检查（或用网页界面导入）。必填字段：\`id, name, createdAt, evidenceIds\`；时间须带时区（如 \`2026-02-01T10:00:00+08:00\`），\`manualState\` 仅 \`hibernating\`/\`laid_down\`（须本人确认）。CLI \`import\` 不会拦截 \`isFictionalDemo: true\` 工作区，正式数据务必导入 \`init\` 新建的空白真实工作区（\`isFictionalDemo: false\`），不要把真实记录混进虚构演示。
- 去重口径：同一文件内重复键保留首条；与工作区已有记录同键的记录跳过。JSON 返回 \`received\`、\`added\`、\`skippedDuplicates\`（= received - added）。
- 失败原子性：任何一行/一条字段不合法（金额非正十进制、时间无时区、未知字段、\`null\` 出现在可选字段等）都会整批失败，退出码为 3，\`yearbook.json\` 保持不变。

${formatSpecLines()}

### \`YearbookData\` 常用字段与覆盖/照片约束

- 根字段：\`schemaVersion(=1), datasetId, year, title, timeZone(IANA), isFictionalDemo, createdAt, updatedAt, settings, sources, evidence, transactions, agentEvents, gitCommits, gitPullRequests, subscriptions, durableItems, projects, memories, links, cardOverrides\`，可选 \`storyPhotos, storyOverrides\`。
- \`storyOverrides\`：\`[{ sceneId, text }]\`，最多 12 条、场景不可重复，仅在 \`self\`（私享版）受众渲染时生效；\`story set\` 改它（\`--text\` 去空白后不能为空，否则退出码 2；渲染时会压缩空白并截到 120 字，超长补 \`…\`），\`story reset\` 删除它。12 条上限用于兼容旧工作区；CLI 当前可写场景以 \`${sceneKeys.join('`, `')}\` 为准。
- \`storyPhotos\`：\`[{ id, src, sceneId?, caption? }]\`，**最多 3 张**（全工作区总数，不按场景各算 3 张）。当前 ${maxSceneCount} 个候选场景 \`sceneId\` 均可指定：\`${sceneKeys.join('`, `')}\`（网页照片面板只提供 \`cover\`/\`footprint\`/\`memory\` 三个固定槽位，CLI \`photo add\` 支持全部当前候选场景）。\`src\` 只接受 \`data:image/jpeg;base64,...\` 或 \`data:image/png;base64,...\`，禁止外链、SVG、本地绝对路径 URI。达到 3 张后再添加会以退出码 3（\`PHOTO_LIMIT\`）原子失败；更换需先从 \`yearbook.json\` 的 \`storyPhotos\` 移除旧项再加新图。\`photo add\` 用 Sharp 按 EXIF 方向旋转、剥离 EXIF 元数据、等比缩到最长边 ≤1600 后存 JPEG（质量 85）到 \`photos/\`，原图不动。
- 年度报告默认视觉：每个候选场景各有一张统一的高饱和平面彩绘（透明底 WebP，AI 辅助生成，图内不含文字，数字与文案由前端渲染），属于示例配图 / 意象图，**不是用户本人实拍，也不代表用户真实经历**；实际报告只渲染有数据资格的 2–${maxSceneCount} 页。某页放了本人照片时会同时展示该页第一张本人照片，图注仅在私享版显示。
- 隐私规则：暗卡（\`isDarkCard=true\` 或 \`allowEvidenceLink=false\`）必须 \`visibility='self'\`；有 \`whoAlias\` 的记忆进入非 \`self\` 档位前须 \`bystanderConsent=true\`。\`storyPhotos\` 在 \`public\` 版不出现，\`caption\` 仅 \`self\` 版出现。

## 非交互 CLI 流程（所有命令支持 \`--json\`）

推荐在仓库根目录执行（也可用 \`npm --prefix <仓库根> run yearbook -- ...\` 从其他目录调用；路径类参数建议用绝对路径）：

\`\`\`bash
# 1. 初始化工作区（不覆盖已有 yearbook.json）
npm run yearbook -- init --year 2026 --dir ./work/yearbook --json

# 2. 生成/刷新本指南（提取规则、字段、null、本人确认、命令说明）
npm run yearbook -- agent-guide --dir ./work/yearbook --json

# 3. 把原始 CSV/JSON 放进 data/ 后导入（源文件只读，自动去重）
npm run yearbook -- import --type transactions --file ./work/yearbook/data/transactions.csv --dir ./work/yearbook --json
npm run yearbook -- import --type agent --file ./work/yearbook/data/agent-events.csv --dir ./work/yearbook --json
npm run yearbook -- import --type commits --file ./work/yearbook/data/commits.csv --dir ./work/yearbook --json
npm run yearbook -- import --type project --file ./work/yearbook/data/projects.json --dir ./work/yearbook --json

# 4. 查看实际 2–${maxSceneCount} 页 ready/missing、缺口与下一步问题，把缺口逐项问本人
npm run yearbook -- inspect --dir ./work/yearbook --json

# 5. 本人确认后写改写句或添加本人显式选择的照片（≤3 张）
npm run yearbook -- story set --scene cover --text "今年，我先学会了停下来。" --dir ./work/yearbook --json
npm run yearbook -- story reset --scene cover --dir ./work/yearbook --json
npm run yearbook -- photo add --scene memory --file /path/to/pic.jpg --dir ./work/yearbook --json

# 6. 校验 schema、动态场景顺序与编号、覆盖、照片、隐私和目录文件
npm run yearbook -- validate --dir ./work/yearbook --json

# 7. 导出（audience 可选 self | trusted | public，默认 self）
npm run yearbook -- render --format html --audience self --dir ./work/yearbook --json
npm run yearbook -- render --format markdown --audience public --out ./out/public.md --dir ./work/yearbook --json
npm run yearbook -- render --format json --audience self --dir ./work/yearbook --json
npm run yearbook -- render --format png --audience self --dir ./work/yearbook --json
npm run yearbook -- render --format a5 --audience trusted --dir ./work/yearbook --json

# 8. 仅绑定 127.0.0.1 的本地预览（Ctrl+C 停止；--help 只打印帮助并立即退出）
npm run yearbook -- serve --help
npm run yearbook -- serve --dir ./work/yearbook --port 4173 --json
\`\`\`

路径解析规则：\`--file\` 相对路径先按当前终端 cwd 解析，找不到时再按 \`--dir\` 解析；\`--out\` 相对路径始终按当前终端 cwd 解析（不是相对 \`--dir\`）。文本类格式（\`html\`/\`markdown\`/\`json\`/\`a5\`）的 \`--out\` 若指向已存在的目录，会把默认文件名写进该目录；\`png\` 的 \`--out\` 必须是目录路径，且不能与 \`data/\`、\`photos/\` 或工作区根目录本身重叠。

\`serve\` 只绑定本机回环 \`127.0.0.1\`（不监听局域网/公网地址）：\`/\`（及 \`/index.html\`、\`/story.html\`）每次请求实时渲染当前 \`yearbook.json\`（\`?audience=self|trusted|public\`，默认 \`self\`，非法值回退 \`self\`），\`/out/...\` 只提供 \`out/\` 内白名单扩展名的静态文件，不提供 \`yearbook.json\` 或 \`data/\`。它是前台长驻进程：\`--json\` 启动成功时先输出一行启动 JSON（含 \`host/port/url\`），随后保持运行直到 \`Ctrl+C\`（退出码 0）；\`serve --help\` 只输出帮助立即退出，不占用端口。

### 渲染依赖、JSON 输出与稳定退出码

- \`render --format html\` 复用图片主导的动态 \`renderStoryHtml\`（默认 \`out/<year>-story-<audience>.html\`；离线自包含单文件：实际 2–${maxSceneCount} 页的默认视觉以压缩 WebP \`data:image/webp;base64,...\` 内联、本人照片以 JPEG/PNG data URI 内联，无 \`<script>\`，严格 CSP 只允许 \`data:\` 图片）。
- \`render --format markdown\` 复用 \`renderMarkdownExport\`（默认 \`out/<year>-story-<audience>.md\`）：内容是**四幕 12 张卡片**按受众投影后的 Markdown 年结（不是动态故事页的逐页文本）。
- \`render --format json\` 复用 \`exportProjectJson\`（默认 \`out/<year>-project.json\`）：完整未删减项目备份（含暗卡、全部记忆、隐藏卡覆盖、照片 base64、内部证据），**只允许 \`--audience self\`（默认）**，传 \`public\`/\`trusted\` 在写文件前直接以退出码 2 \`JSON_AUDIENCE_RESTRICTED\` 拒绝。注意浏览器界面的「导出项目 JSON」不做受众限制，CLI 这里额外收紧了。
- \`render --format png\` 用 Playwright Chromium 对实际场景逐页截图，生成相同数量的 \`1080x1920\` PNG（2–${maxSceneCount} 张，默认写 \`<dir>/out/story-<audience>-png/01-cover.png\` … \`${lastSceneNumber}-signature.png\`，中间缺数据的候选页会跳过并连续重编号，\`--out\` 指定目录）。\`--format a5\` 生成**实际故事逐页一页**的 2–${maxSceneCount} 页 A5（148mm×210mm）PDF（默认 \`out/<year>-story-<audience>-A5.pdf\`，\`--out\` 指定 \`.pdf\` 文件；不同于网页工作台的四幕卡 A5 打印小册）。这两种格式的打印/截图 CSS 会隐藏底部 \`.demo-notice\` 声明段落，但器物图上的「馆藏意象」标注仍保留。
- PNG/A5 需要本机已安装 Playwright 和 Chromium。若缺失会明确报错（退出码 5，\`PLAYWRIGHT_UNAVAILABLE\`），绝不静默跳过或用假图代替：
  \`npm install\`（安装 sharp/playwright）并执行 \`npx playwright install chromium\`（Linux 系统依赖缺失时执行 \`npx playwright install-deps chromium\`）。\`photo add\` 缺 Sharp 时同样报退出码 5（\`SHARP_UNAVAILABLE\`）。
- \`--json\` 模式：stdout 只输出一个 JSON 文档（错误时也是 \`{"ok":false,"command":"...","error":{"code","message","issues?"}}\`，退出码非 0），适合直接 \`JSON.parse\`。项目根目录 \`.npmrc\` 已设 \`loglevel=silent\`，所以 \`npm run yearbook -- ... --json\` 不会混入 npm banner。
- 稳定退出码：
  - \`0\`：成功（\`init\` 遇到已有 \`yearbook.json\` 也返回 0 且 \`created:false\`）
  - \`1\`：一般执行失败（如找不到 \`yearbook.json\`、找不到输入文件、端口占用、IO 错误）
  - \`2\`：参数/用法错误（缺必填 flag、未知 flag、非法 scene/format/type/audience/port、\`--out\` 指向受保护源文件或目录、\`render --format json\` 指定了非 \`self\` 受众即 \`JSON_AUDIENCE_RESTRICTED\`）
  - \`3\`：数据导入或数据约束失败（CSV/JSON 解析或 schema 失败且原子未写入、工作区 JSON 不合法、照片超过 3 张）
  - \`4\`：\`validate\` 检查未通过（\`ok:false, valid:false\`，详情见 \`issues\` 与 \`checks\`）
  - \`5\`：渲染依赖缺失（未安装 Playwright/Sharp 或缺少 Chromium/系统库）

Agent 执行顺序建议：\`init\` → \`agent-guide\` → 引导本人提供文件并用 \`import\` → \`inspect\` 逐项追问缺口与确认事项 → 本人确认后 \`story set\` / \`photo add\` / 手动补录记忆 → \`validate\` → 先导出 \`self\` 给本人审阅，确认后再按受众导出 \`trusted\`/\`public\`。全程不得调用外部 LLM 或网络服务。
`;
}

export function writeAgentGuide(paths: WorkspacePaths): void {
  writeFileAtomic(paths.guidePath, buildAgentGuide());
}
