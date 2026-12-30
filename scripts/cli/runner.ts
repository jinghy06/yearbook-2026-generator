import { existsSync } from 'node:fs';
import { createEmptyYearbook } from '../../src/data/empty';
import { validateYearbookData } from '../../src/lib/import';
import { STORY_SCENE_SPECS } from '../../src/lib/story';
import type { StoryOverride, StorySceneKey } from '../../src/types/yearbook';
import { EXIT_CODES, CliError } from './exitCodes';
import { runImportCommand } from './importCommand';
import { buildInspectReport, buildValidateReport } from './inspectValidate';
import { writeAgentGuide } from './guide';
import { runPhotoAddCommand } from './photo';
import { runRenderCommand } from './render';
import {
  ensureWorkspaceDirs,
  getWorkspacePaths,
  readYearbookData,
  resolveWorkspaceInputFile,
  writeYearbookAtomic,
  type WorkspacePaths,
} from './workspace';

export interface ParsedArgs {
  positionals: string[];
  flags: Record<string, string | boolean>;
  json: boolean;
}

export interface CliExecution {
  exitCode: number;
  command: string;
  json: Record<string, unknown>;
  human: string;
}

export interface ExecuteOptions {
  cwd?: string;
}

const COMMON_FLAGS = ['dir', 'json'];
const COMMAND_FLAGS: Record<string, string[]> = {
  init: ['year'],
  'agent-guide': [],
  import: ['type', 'file'],
  inspect: [],
  'story set': ['scene', 'text'],
  'story reset': ['scene'],
  'photo add': ['scene', 'file'],
  validate: [],
  render: ['format', 'audience', 'out'],
  serve: ['port'],
};

export function parseArgs(argv: string[]): ParsedArgs {
  const positionals: string[] = [];
  const flags: Record<string, string | boolean> = {};
  let json = false;

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === '--') {
      positionals.push(...argv.slice(i + 1));
      break;
    }
    if (token === '--help' || token === '-h') {
      flags.help = true;
      continue;
    }
    if (!token.startsWith('--')) {
      positionals.push(token);
      continue;
    }
    const body = token.slice(2);
    const eq = body.indexOf('=');
    const key = eq >= 0 ? body.slice(0, eq) : body;
    if (!key) throw new CliError(EXIT_CODES.USAGE, 'INVALID_ARGUMENT', `无效参数：${token}`);
    if (key === 'json') {
      if (eq >= 0) {
        const value = body.slice(eq + 1);
        if (value !== 'true' && value !== 'false') {
          throw new CliError(EXIT_CODES.USAGE, 'INVALID_ARGUMENT', `--json 只接受 true/false 或单独使用`);
        }
        json = value === 'true';
      } else {
        json = true;
      }
      flags.json = json;
      continue;
    }
    if (eq >= 0) {
      flags[key] = body.slice(eq + 1);
    } else {
      const next = argv[i + 1];
      if (next === undefined || next === '--' || next.startsWith('--')) {
        throw new CliError(EXIT_CODES.USAGE, 'MISSING_FLAG_VALUE', `参数 --${key} 缺少值`);
      }
      flags[key] = next;
      i += 1;
    }
  }
  return { positionals, flags, json };
}

export function commandLabelFromPositionals(positionals: string[]): string {
  if (positionals[0] === 'story' && (positionals[1] === 'set' || positionals[1] === 'reset')) {
    return `story ${positionals[1]}`;
  }
  if (positionals[0] === 'photo' && positionals[1] === 'add') return 'photo add';
  return positionals[0] || 'cli';
}

function validateCommandShape(parsed: ParsedArgs): string {
  const command = commandLabelFromPositionals(parsed.positionals);
  if (parsed.flags.help === true) return command;
  const expected = COMMAND_FLAGS[command];
  if (!expected) {
    throw new CliError(
      EXIT_CODES.USAGE,
      'UNKNOWN_COMMAND',
      `未知命令：${parsed.positionals.join(' ') || '(空)'}；可用命令：${Object.keys(COMMAND_FLAGS).join(', ')}`,
    );
  }
  const expectedPositionalLength = command === 'story set' || command === 'story reset' || command === 'photo add' ? 2 : 1;
  if (parsed.positionals.length !== expectedPositionalLength || commandLabelFromPositionals(parsed.positionals) !== command) {
    throw new CliError(EXIT_CODES.USAGE, 'INVALID_SUBCOMMAND', `命令参数位置不正确：${parsed.positionals.join(' ')}`);
  }
  const allowed = new Set([...COMMON_FLAGS, ...expected, 'help']);
  for (const key of Object.keys(parsed.flags)) {
    if (!allowed.has(key)) {
      throw new CliError(EXIT_CODES.USAGE, 'UNKNOWN_FLAG', `命令 ${command} 不支持参数 --${key}`);
    }
  }
  return command;
}

function stringFlag(flags: Record<string, string | boolean>, key: string): string | undefined {
  const value = flags[key];
  if (value === undefined || value === true || value === false) return undefined;
  return value;
}

function requiredStringFlag(flags: Record<string, string | boolean>, key: string): string {
  const value = stringFlag(flags, key);
  if (value === undefined || value.trim() === '') {
    throw new CliError(EXIT_CODES.USAGE, 'MISSING_FLAG', `缺少必填参数 --${key}`);
  }
  return value;
}

const CURRENT_SCENE_KEYS = STORY_SCENE_SPECS.map((spec) => spec.key);
const sceneOrder = (scene: StorySceneKey): number => {
  const index = CURRENT_SCENE_KEYS.findIndex((key) => key === scene);
  return index < 0 ? CURRENT_SCENE_KEYS.length : index;
};

function assertScene(scene: string): StorySceneKey {
  if (!(CURRENT_SCENE_KEYS as readonly string[]).includes(scene)) {
    throw new CliError(EXIT_CODES.USAGE, 'INVALID_SCENE', `未知场景：${scene}；可选 ${CURRENT_SCENE_KEYS.join(' | ')}`);
  }
  return scene as StorySceneKey;
}

export function getServeHelpText(): string {
  return [
    'yearbook serve — 仅绑定 127.0.0.1 的本地故事预览（不访问外网）',
    '',
    '用法：npm run yearbook -- serve --dir <工作区目录> [--port 4173] [--json]',
    '',
    '参数：',
    '  --dir <目录>   yearbook.json 所在工作区（默认当前目录）',
    '  --port <端口>  监听端口 0–65535（默认 4173；0 由系统分配空闲端口）',
    '  --help, -h     显示本帮助并立即退出，不启动服务器',
    '  --json         启动成功后输出单行 JSON（含 url/port/host），或输出 help 的 JSON',
    '',
    `路由：/ 实时渲染按数据生成的 2–${STORY_SCENE_SPECS.length} 页故事（?audience=self|trusted|public），/out/... 提供已导出的静态文件；不暴露原始 yearbook.json。`,
    '停止：Ctrl+C（SIGINT/SIGTERM），进程退出码 0。',
  ].join('\n');
}

export function detectCommandFromArgv(argv: string[]): string {
  try {
    const parsed = parseArgs(argv);
    return commandLabelFromPositionals(parsed.positionals);
  } catch {
    return argv.includes('serve') ? 'serve' : 'cli';
  }
}

export function resolveServeOptions(argv: string[], cwd = process.cwd()): { paths: WorkspacePaths; port: number } {
  const parsed = parseArgs(argv);
  const command = validateCommandShape(parsed);
  if (command !== 'serve') throw new CliError(EXIT_CODES.USAGE, 'UNKNOWN_COMMAND', '需要 serve 命令');
  const paths = getWorkspacePaths(stringFlag(parsed.flags, 'dir'), cwd);
  const portRaw = stringFlag(parsed.flags, 'port');
  const port = portRaw === undefined ? 4173 : Number(portRaw);
  if (!Number.isInteger(port) || port < 0 || port > 65535 || (portRaw !== undefined && !/^\d+$/.test(portRaw))) {
    throw new CliError(EXIT_CODES.USAGE, 'INVALID_PORT', `--port 须为 0–65535 的整数，收到：${portRaw}`);
  }
  return { paths, port };
}

function buildHumanSummary(command: string, json: Record<string, unknown>): string {
  if (json.ok === false) return `${command} 失败`;
  switch (command) {
    case 'init':
      return json.created
        ? `已初始化工作区：${String(json.dir)}（year=${String(json.year)}）`
        : `yearbook.json 已存在，未覆盖：${String(json.dir)}`;
    case 'agent-guide':
      return `已写入提取与 CLI 指南：${String(json.path)}`;
    case 'import':
      return `导入完成：新增 ${String(json.added)} 条，跳过重复 ${String(json.skippedDuplicates)} 条，当前共 ${String(json.total)} 条`;
    case 'story set':
      return `已写入 ${String(json.scene)} 的本人改写（仅 self 版生效）`;
    case 'story reset':
      return json.removed ? `已移除 ${String(json.scene)} 的改写` : `${String(json.scene)} 原本没有改写`;
    case 'photo add':
      return `已处理并添加照片（共 ${String(json.photoCount)}/3 张）：${String(json.file)}`;
    case 'validate':
      return `校验通过：${String(json.sceneCount)} 页、${String(json.photoCount)} 张照片、${String(json.overrideCount)} 条改写`;
    case 'render':
      return `已导出 ${String(json.format)}（${String(json.audience)}）：\n${((json.files as string[]) ?? []).map((f) => `- ${f}`).join('\n')}`;
    default:
      return `${command} 完成`;
  }
}

function errorExecution(command: string, error: unknown): CliExecution {
  const cliErr =
    error instanceof CliError
      ? error
      : new CliError(
          EXIT_CODES.FAILURE,
          'EXECUTION_FAILED',
          error instanceof Error ? error.message : String(error),
        );
  const payload: Record<string, unknown> = {
    ok: false,
    command,
    error: {
      code: cliErr.code,
      message: cliErr.message,
      ...(cliErr.issues ? { issues: cliErr.issues } : {}),
    },
  };
  const issueLines = cliErr.issues?.slice(0, 20).map((i) => `  - ${i.path}: ${i.message}`).join('\n');
  const human = `错误 [${cliErr.code}]：${cliErr.message}${issueLines ? `\n${issueLines}` : ''}`;
  return { exitCode: cliErr.exitCode, command, json: payload, human };
}

export async function executeCli(argv: string[], options: ExecuteOptions = {}): Promise<CliExecution> {
  const cwd = options.cwd ?? process.cwd();
  let command = 'cli';
  try {
    const parsed = parseArgs(argv);
    command = commandLabelFromPositionals(parsed.positionals);
    command = validateCommandShape(parsed);
    const flags = parsed.flags;

    if (flags.help === true || command === 'help') {
      const lines = [
        'yearbook CLI (Node >=20.19.0；npm run yearbook -- <命令> [参数])',
        '命令与必填/常用参数（--dir 默认当前目录）：',
        '  init --year <1900-2200>',
        '  agent-guide',
        '  import --type transactions|agent|commits|project --file <路径>',
        '  inspect',
        '  story set --scene <sceneId> --text <短句>  |  story reset --scene <sceneId>',
        '  photo add --scene <sceneId> --file <图片路径>（全工作区最多 3 张）',
        '  validate（退出码 0/4）',
        '  render --format html|markdown|json|png|a5 [--audience self|trusted|public] [--out <路径>]（json 仅允许 self）',
        '  serve [--port 4173]（仅 127.0.0.1 长驻预览，Ctrl+C 停止；serve --help 立即退出）',
        '所有命令支持 --json 与 --dir；退出码：0 成功，1 执行/IO，2 参数，3 数据，4 validate 未过，5 依赖缺失。',
      ];
      const text = lines.join('\n');
      return { exitCode: EXIT_CODES.OK, command: 'help', json: { ok: true, command: 'help', help: text }, human: text };
    }

    const paths = getWorkspacePaths(stringFlag(flags, 'dir'), cwd);

    if (command === 'serve') {
      throw new CliError(EXIT_CODES.USAGE, 'USE_SERVE_RUNNER', 'serve 为长驻命令，请通过 scripts/cli/index.ts 运行');
    }

    if (command === 'init') {
      const yearRaw = requiredStringFlag(flags, 'year');
      if (!/^\d{4}$/.test(yearRaw) || Number(yearRaw) < 1900 || Number(yearRaw) > 2200) {
        throw new CliError(EXIT_CODES.USAGE, 'INVALID_YEAR', `--year 须为 1900–2200 的 4 位年份，收到：${yearRaw}`);
      }
      const year = Number(yearRaw);
      ensureWorkspaceDirs(paths);
      writeAgentGuideIfMissing(paths);
      if (existsSync(paths.dataPath)) {
        const existing = readYearbookData(paths);
        return {
          exitCode: EXIT_CODES.OK,
          command,
          json: { ok: true, command, created: false, dir: paths.dir, year: existing.year, yearbook: paths.dataPath },
          human: buildHumanSummary(command, { created: false, dir: paths.dir, year: existing.year }),
        };
      }
      const data = createEmptyYearbook(year, new Date().toISOString());
      writeYearbookAtomic(paths, data);
      const payload: Record<string, unknown> = { ok: true, command, created: true, dir: paths.dir, year, yearbook: paths.dataPath };
      return { exitCode: EXIT_CODES.OK, command, json: payload, human: buildHumanSummary(command, payload) };
    }

    if (command === 'agent-guide') {
      writeAgentGuide(paths);
      const payload: Record<string, unknown> = { ok: true, command, written: true, path: 'agent-guide.md', dir: paths.dir };
      return { exitCode: EXIT_CODES.OK, command, json: payload, human: buildHumanSummary(command, payload) };
    }

    if (command === 'validate') {
      const { ok, report } = buildValidateReport(paths);
      return {
        exitCode: ok ? EXIT_CODES.OK : EXIT_CODES.VALIDATION,
        command,
        json: report,
        human: ok ? buildHumanSummary(command, report) : `校验未通过：\n${(report.errors as string[]).map((e) => `  - ${e}`).join('\n')}`,
      };
    }

    const data = readYearbookData(paths);

    if (command === 'inspect') {
      const report = buildInspectReport(data);
      const summary = report.summary as { ready: number; total: number };
      return {
        exitCode: EXIT_CODES.OK,
        command,
        json: { ok: true, command, ...report },
        human: `${summary.total} 页概览：ready ${summary.ready}/${summary.total}；照片 ${String(report.photoCount)}/3；改写 ${String(report.overrideCount)} 条。\n下一步问题：\n${(report.nextQuestions as string[]).slice(0, 8).map((q) => `  - ${q}`).join('\n') || '  - 全部场景已就绪，可运行 validate 与 render。'}`,
      };
    }

    if (command === 'import') {
      const type = requiredStringFlag(flags, 'type');
      const fileFlag = requiredStringFlag(flags, 'file');
      const filePath = resolveWorkspaceInputFile(cwd, paths.dir, fileFlag);
      const result = runImportCommand(paths, type, filePath, data);
      const payload: Record<string, unknown> = { ok: true, command, ...result };
      return { exitCode: EXIT_CODES.OK, command, json: payload, human: buildHumanSummary(command, payload) };
    }

    if (command === 'story set') {
      const scene = assertScene(requiredStringFlag(flags, 'scene'));
      const text = requiredStringFlag(flags, 'text');
      const before = data.storyOverrides ?? [];
      const previous = before.find((o) => o.sceneId === scene);
      const filtered = before.filter((o) => o.sceneId !== scene);
      const overrides: StoryOverride[] = [...filtered, { sceneId: scene, text: text.trim() }].sort(
        (a, b) => sceneOrder(a.sceneId) - sceneOrder(b.sceneId),
      );
      const candidate = { ...data, updatedAt: new Date().toISOString(), storyOverrides: overrides };
      const check = validateYearbookData(candidate);
      if (!check.ok) throw new CliError(EXIT_CODES.DATA, 'OVERRIDE_VALIDATION_FAILED', 'storyOverrides 校验失败', check.issues);
      writeYearbookAtomic(paths, check.data);
      const payload: Record<string, unknown> = {
        ok: true,
        command,
        scene,
        text: text.trim(),
        changed: previous?.text !== text.trim(),
        overrideCount: overrides.length,
        audienceNote: 'storyOverrides 仅在 self 受众导出时生效',
      };
      return { exitCode: EXIT_CODES.OK, command, json: payload, human: buildHumanSummary(command, payload) };
    }

    if (command === 'story reset') {
      const scene = assertScene(requiredStringFlag(flags, 'scene'));
      const before = data.storyOverrides ?? [];
      const overrides = before.filter((o) => o.sceneId !== scene);
      const removed = overrides.length !== before.length;
      if (removed) {
        const candidate = { ...data, updatedAt: new Date().toISOString(), storyOverrides: overrides };
        const check = validateYearbookData(candidate);
        if (!check.ok) throw new CliError(EXIT_CODES.DATA, 'OVERRIDE_VALIDATION_FAILED', 'storyOverrides 校验失败', check.issues);
        writeYearbookAtomic(paths, check.data);
      }
      const payload: Record<string, unknown> = { ok: true, command, scene, removed, overrideCount: overrides.length };
      return { exitCode: EXIT_CODES.OK, command, json: payload, human: buildHumanSummary(command, payload) };
    }

    if (command === 'photo add') {
      const scene = requiredStringFlag(flags, 'scene');
      const fileFlag = requiredStringFlag(flags, 'file');
      const filePath = resolveWorkspaceInputFile(cwd, paths.dir, fileFlag);
      const result = await runPhotoAddCommand(paths, scene, filePath, data);
      const payload: Record<string, unknown> = { ok: true, command, ...result };
      return { exitCode: EXIT_CODES.OK, command, json: payload, human: buildHumanSummary(command, payload) };
    }

    if (command === 'render') {
      const format = requiredStringFlag(flags, 'format');
      const audience = stringFlag(flags, 'audience') ?? 'self';
      const out = stringFlag(flags, 'out');
      const result = await runRenderCommand(paths, format, audience, out, data, cwd);
      const payload: Record<string, unknown> = { ok: true, command, ...result };
      return { exitCode: EXIT_CODES.OK, command, json: payload, human: buildHumanSummary(command, payload) };
    }

    throw new CliError(EXIT_CODES.USAGE, 'UNKNOWN_COMMAND', `未处理命令：${command}`);
  } catch (error) {
    return errorExecution(command, error);
  }
}

function writeAgentGuideIfMissing(paths: WorkspacePaths): void {
  if (!existsSync(paths.guidePath)) writeAgentGuide(paths);
}

export function isJsonRequested(argv: string[]): boolean {
  return argv.some((arg) => arg === '--json' || arg === '--json=true');
}
