import { readFileSync } from 'node:fs';
import { STORY_SCENE_KEYS } from '../../src/types/yearbook';
import { CSV_FORMAT_SPECS } from '../../src/lib/import';
import type { WorkspacePaths } from './workspace';
import { writeFileAtomic } from './workspace';

function readBasePrompt(): string {
  const url = new URL('../../public/agent-yearbook-prompt.md', import.meta.url);
  return readFileSync(url, 'utf8').trim();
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
- \`import --type project\`：JSON（数组、单个 Project 对象或 \`{"projects":[...]}\`），写入 \`projects\`，按 \`id\` 去重。必填字段：\`id, name, createdAt, evidenceIds\`；时间须带时区（如 \`2026-02-01T10:00:00+08:00\`），\`manualState\` 仅 \`hibernating\`/\`laid_down\`（须本人确认）。
- 去重口径：同一文件内重复键保留首条；与工作区已有记录同键的记录跳过。JSON 返回 \`received\`、\`added\`、\`skippedDuplicates\`（= received - added）。
- 失败原子性：任何一行/一条字段不合法（金额非正十进制、时间无时区、未知字段、\`null\` 出现在可选字段等）都会整批失败，退出码为 3，\`yearbook.json\` 保持不变。

${formatSpecLines()}

### \`YearbookData\` 常用字段与覆盖/照片约束

- 根字段：\`schemaVersion(=1), datasetId, year, title, timeZone(IANA), isFictionalDemo, createdAt, updatedAt, settings, sources, evidence, transactions, agentEvents, gitCommits, gitPullRequests, subscriptions, durableItems, projects, memories, links, cardOverrides\`，可选 \`storyPhotos, storyOverrides\`。
- \`storyOverrides\`：\`[{ sceneId, text }]\`，最多 12 条、场景不可重复，仅在 \`self\`（私享版）受众渲染时生效；\`story set\` 改它，\`story reset\` 删除它。
- \`storyPhotos\`：\`[{ id, src, sceneId?, caption? }]\`，**最多 3 张**（全工作区总数，不按场景各算 3 张）。12 个场景 \`sceneId\` 均可指定：\`${STORY_SCENE_KEYS.join('`, `')}\`。\`src\` 只接受 \`data:image/jpeg;base64,...\` 或 \`data:image/png;base64,...\`，禁止外链、SVG、本地绝对路径 URI。达到 3 张后再添加会以退出码 3（\`PHOTO_LIMIT\`）原子失败。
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

# 4. 查看 12 屏 ready/missing、缺口与下一步问题，把缺口逐项问本人
npm run yearbook -- inspect --dir ./work/yearbook --json

# 5. 本人确认后写改写句或添加本人显式选择的照片（≤3 张）
npm run yearbook -- story set --scene cover --text "今年，我先学会了停下来。" --dir ./work/yearbook --json
npm run yearbook -- story reset --scene cover --dir ./work/yearbook --json
npm run yearbook -- photo add --scene memory --file /path/to/pic.jpg --dir ./work/yearbook --json

# 6. 校验 schema、12 屏、覆盖、照片、隐私和目录文件
npm run yearbook -- validate --dir ./work/yearbook --json

# 7. 导出（audience 可选 self | trusted | public，默认 self）
npm run yearbook -- render --format html --audience self --dir ./work/yearbook --json
npm run yearbook -- render --format markdown --audience public --out ./out/public.md --dir ./work/yearbook --json
npm run yearbook -- render --format json --audience self --dir ./work/yearbook --json
npm run yearbook -- render --format png --audience self --dir ./work/yearbook --json
npm run yearbook -- render --format a5 --audience trusted --dir ./work/yearbook --json

# 8. 仅绑定 127.0.0.1 的本地预览（Ctrl+C 停止）
npm run yearbook -- serve --dir ./work/yearbook --port 4173 --json
\`\`\`

### 渲染依赖、JSON 输出与稳定退出码

- \`render --format html\` 复用 12 屏 \`renderStoryHtml\`（离线自包含，无外链图片/字体/脚本）；\`markdown\` 复用 \`renderMarkdownExport\`；\`json\` 复用 \`exportProjectJson\`（完整项目备份，不按 audience 裁剪敏感字段，故只允许 \`--audience self\`，传 \`public\`/\`trusted\` 直接以退出码 2 \`JSON_AUDIENCE_RESTRICTED\` 拒绝，勿公开分享）。
- \`render --format png\` 用 Playwright Chromium 生成 12 张 \`1080x1920\` PNG（默认写 \`<dir>/out/story-<audience>-png/01-cover.png\` … \`12-signature.png\`，\`--out\` 指定目录）。\`--format a5\` 生成 12 页 A5（148mm×210mm）PDF（\`--out\` 指定 \`.pdf\` 文件）。
- PNG/A5 需要本机已安装 Playwright 和 Chromium。若缺失会明确报错（退出码 5），绝不静默跳过或用假图代替：
  \`npm install\`（安装 sharp/playwright）并执行 \`npx playwright install chromium\`（Linux 系统依赖缺失时执行 \`npx playwright install-deps chromium\`）。
- \`--json\` 模式：stdout 只输出一个 JSON 文档（错误时也是 \`{"ok":false,"command":"...","error":{"code","message","issues?"}}\`，退出码非 0），适合直接 \`JSON.parse\`。项目根目录 \`.npmrc\` 已设 \`loglevel=silent\`，所以 \`npm run yearbook -- ... --json\` 不会混入 npm banner。
- 稳定退出码：
  - \`0\`：成功（\`init\` 遇到已有 \`yearbook.json\` 也返回 0 且 \`created:false\`）
  - \`1\`：一般执行失败（如找不到 \`yearbook.json\`、找不到输入文件、端口占用、IO 错误）
  - \`2\`：参数/用法错误（缺必填 flag、未知 flag、非法 scene/format/type/audience/port、\`--out\` 指向受保护源文件）
  - \`3\`：数据导入或数据约束失败（CSV/JSON 解析或 schema 失败且原子未写入、工作区 JSON 不合法、照片超过 3 张）
  - \`4\`：\`validate\` 检查未通过（\`ok:false, valid:false\`，详情见 \`issues\` 与 \`checks\`）
  - \`5\`：渲染依赖缺失（未安装 Playwright/Sharp 或缺少 Chromium/系统库）

Agent 执行顺序建议：\`init\` → \`agent-guide\` → 引导本人提供文件并用 \`import\` → \`inspect\` 逐项追问缺口与确认事项 → 本人确认后 \`story set\` / \`photo add\` / 手动补录记忆 → \`validate\` → 先导出 \`self\` 给本人审阅，确认后再按受众导出 \`trusted\`/\`public\`。全程不得调用外部 LLM 或网络服务。
`;
}

export function writeAgentGuide(paths: WorkspacePaths): void {
  writeFileAtomic(paths.guidePath, buildAgentGuide());
}
