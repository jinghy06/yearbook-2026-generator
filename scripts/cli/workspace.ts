import { randomBytes } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import type { YearbookData } from '../../src/types/yearbook';
import { validateYearbookData } from '../../src/lib/import';
import { EXIT_CODES, CliError } from './exitCodes';

export interface WorkspacePaths {
  dir: string;
  dataPath: string;
  dataDir: string;
  photosDir: string;
  outDir: string;
  guidePath: string;
}

export function getWorkspacePaths(dirInput?: string, cwd = process.cwd()): WorkspacePaths {
  const dir = resolve(cwd, dirInput ?? '.');
  return {
    dir,
    dataPath: join(dir, 'yearbook.json'),
    dataDir: join(dir, 'data'),
    photosDir: join(dir, 'photos'),
    outDir: join(dir, 'out'),
    guidePath: join(dir, 'agent-guide.md'),
  };
}

export function ensureWorkspaceDirs(paths: WorkspacePaths): void {
  mkdirSync(paths.dir, { recursive: true });
  for (const sub of [paths.dataDir, paths.photosDir, paths.outDir]) {
    mkdirSync(sub, { recursive: true });
  }
}

export function writeFileAtomic(filePath: string, content: string | Buffer): void {
  mkdirSync(dirname(filePath), { recursive: true });
  const tmpPath = join(
    dirname(filePath),
    `.${Buffer.from(String(Date.now())).toString('hex')}-${process.pid}-${randomBytes(4).toString('hex')}.tmp`,
  );
  try {
    writeFileSync(tmpPath, content);
    renameSync(tmpPath, filePath);
  } catch (error) {
    if (existsSync(tmpPath)) {
      try {
        unlinkSync(tmpPath);
      } catch {
        // best-effort cleanup
      }
    }
    throw error;
  }
}

export function writeYearbookAtomic(paths: WorkspacePaths, data: YearbookData): void {
  writeFileAtomic(paths.dataPath, `${JSON.stringify(data, null, 2)}\n`);
}

export function readYearbookData(paths: WorkspacePaths): YearbookData {
  if (!existsSync(paths.dataPath) || !statSync(paths.dataPath).isFile()) {
    throw new CliError(
      EXIT_CODES.FAILURE,
      'YEARBOOK_NOT_FOUND',
      `未找到 ${paths.dataPath}；请先运行 npm run yearbook -- init --year 2026 --dir <目录>`,
    );
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(paths.dataPath, 'utf8'));
  } catch (error) {
    throw new CliError(
      EXIT_CODES.DATA,
      'INVALID_WORKSPACE_JSON',
      `yearbook.json 不是合法 JSON：${error instanceof Error ? error.message : String(error)}`,
    );
  }
  const result = validateYearbookData(parsed);
  if (!result.ok) {
    throw new CliError(
      EXIT_CODES.DATA,
      'INVALID_WORKSPACE',
      `yearbook.json schema 校验未通过（${result.issues.length} 项）；请先修复或运行 validate --json 查看详情`,
      result.issues,
    );
  }
  return result.data;
}
