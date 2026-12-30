import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import sharp from 'sharp';
import { executeCli } from '../../scripts/cli/runner';
import { EXIT_CODES } from '../../scripts/cli/exitCodes';
import { startPreviewServer } from '../../scripts/cli/serve';
import { buildStoryScenes, STORY_SCENE_SPECS } from '../../src/lib/story';
import { isSafeStoryPhotoSrc, validateYearbookData } from '../../src/lib/import';
import type { MonthlyMemory, Project, YearbookData } from '../../src/types/yearbook';

const ROOT = resolve(import.meta.dirname, '../..');
const CLI_ENTRY = join(ROOT, 'scripts/cli/index.ts');
const SAMPLE_DIR = join(ROOT, 'public/samples');
const CURRENT_SCENE_KEYS = STORY_SCENE_SPECS.map((spec) => spec.key);
const tempDirs: string[] = [];

function makeTempDir(prefix = 'yearbook-cli-'): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

async function initWorkspace(year = 2026): Promise<{ dir: string; dataPath: string }> {
  const dir = makeTempDir();
  const res = await executeCli(['init', '--year', String(year), '--dir', dir, '--json']);
  expect(res.exitCode).toBe(EXIT_CODES.OK);
  expect(res.json.ok).toBe(true);
  return { dir, dataPath: join(dir, 'yearbook.json') };
}

function readWorkspace(dataPath: string): YearbookData {
  return JSON.parse(readFileSync(dataPath, 'utf8')) as YearbookData;
}

function sha256(buf: Buffer | string): string {
  return createHash('sha256').update(buf).digest('hex');
}

function runNodeCli(args: string[], cwd = ROOT) {
  return spawnSync(process.execPath, ['--import', 'tsx', CLI_ENTRY, ...args], {
    cwd,
    encoding: 'utf8',
    timeout: 60_000,
    env: { ...process.env, NO_COLOR: '1' },
  });
}

function sampleProject(id: string, name = '侧项目'): Project {
  return {
    id,
    name,
    repoId: `repo-${id}`,
    createdAt: '2026-02-01T10:00:00+08:00',
    lastActiveAt: '2026-11-01T10:00:00+08:00',
    evidenceIds: [`ev-${id}`],
  };
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    rmSync(dir, { recursive: true, force: true });
  }
});

describe('CLI init / agent-guide / workspace layout', () => {
  it('init creates yearbook.json, data/photos/out dirs and guide, and never overwrites existing yearbook.json', async () => {
    const dir = makeTempDir();
    const first = await executeCli(['init', '--year', '2025', '--dir', dir, '--json']);
    expect(first.exitCode).toBe(EXIT_CODES.OK);
    expect(first.json).toMatchObject({ ok: true, command: 'init', created: true, year: 2025 });
    for (const sub of ['data', 'photos', 'out']) {
      expect(statSync(join(dir, sub)).isDirectory()).toBe(true);
    }
    expect(existsSync(join(dir, 'agent-guide.md'))).toBe(true);
    const dataPath = join(dir, 'yearbook.json');
    const before = readFileSync(dataPath, 'utf8');
    const data = readWorkspace(dataPath);
    expect(data.year).toBe(2025);
    expect(data.storyPhotos).toEqual([]);
    expect(data.storyOverrides).toEqual([]);

    const second = await executeCli(['init', '--year', '2027', '--dir', dir, '--json']);
    expect(second.exitCode).toBe(EXIT_CODES.OK);
    expect(second.json.created).toBe(false);
    expect(readFileSync(dataPath, 'utf8')).toBe(before);
  });

  it('init rejects invalid or missing year with usage exit code and JSON error', async () => {
    const dir = makeTempDir();
    for (const args of [
      ['init', '--dir', dir, '--json'],
      ['init', '--year', 'not-a-year', '--dir', dir, '--json'],
      ['init', '--year', '1800', '--dir', dir, '--json'],
    ]) {
      const res = await executeCli(args);
      expect(res.exitCode).toBe(EXIT_CODES.USAGE);
      expect(res.json.ok).toBe(false);
      expect(res.json.error).toBeTruthy();
      expect(existsSync(join(dir, 'yearbook.json'))).toBe(false);
    }
  });

  it('agent-guide writes extraction rules, null/owner-confirmation rules, schema fields and full CLI workflow', async () => {
    const dir = makeTempDir();
    const res = await executeCli(['agent-guide', '--dir', dir, '--json']);
    expect(res.exitCode).toBe(EXIT_CODES.OK);
    expect(res.json.written).toBe(true);
    const guide = readFileSync(join(dir, 'agent-guide.md'), 'utf8');
    for (const token of [
      '提取 8 类数据',
      'null',
      '本人确认',
      'amountCents',
      'storyOverrides',
      'storyPhotos',
      'data:image/jpeg;base64',
      '最多 3 张',
      'yearbook.json',
      'data/',
      'photos/',
      'out/',
      'npm run yearbook -- init',
      'npm run yearbook -- import',
      'npm run yearbook -- inspect',
      'npm run yearbook -- story set',
      'npm run yearbook -- photo add',
      'npm run yearbook -- validate',
      'npm run yearbook -- render',
      'npm run yearbook -- serve',
      '--json',
      'npx playwright install chromium',
      `2–${STORY_SCENE_SPECS.length} 页`,
      ...STORY_SCENE_SPECS.map((spec) => spec.key),
    ]) {
      expect(guide).toContain(token);
    }
    expect(guide).not.toContain('默认 12 屏');
    expect(guide).not.toContain('查看 12 屏');
    expect(guide).not.toContain('生成 12 张');
  });
});

describe('CLI import (CSV/JSON, dedupe, atomic failure, read-only sources)', () => {
  it('imports transactions, agent events and commits from real sample CSVs, deduplicating repeated imports', async () => {
    const { dir, dataPath } = await initWorkspace();
    const cases = [
      { type: 'transactions', file: join(SAMPLE_DIR, 'transactions.csv'), key: 'transactions' },
      { type: 'agent', file: join(SAMPLE_DIR, 'agent-events.csv'), key: 'agentEvents' },
      { type: 'commits', file: join(SAMPLE_DIR, 'commits.csv'), key: 'gitCommits' },
    ] as const;

    for (const item of cases) {
      const sourceBefore = readFileSync(item.file, 'utf8');
      const res1 = await executeCli(['import', '--type', item.type, '--file', item.file, '--dir', dir, '--json']);
      expect(res1.exitCode, JSON.stringify(res1.json)).toBe(EXIT_CODES.OK);
      expect(res1.json.added).toBeGreaterThan(0);
      expect(readFileSync(item.file, 'utf8')).toBe(sourceBefore);
      const countAfterFirst = readWorkspace(dataPath)[item.key].length;
      expect(countAfterFirst).toBe(res1.json.added);

      const res2 = await executeCli(['import', '--type', item.type, '--file', item.file, '--dir', dir, '--json']);
      expect(res2.exitCode).toBe(EXIT_CODES.OK);
      expect(res2.json.added).toBe(0);
      expect(res2.json.skippedDuplicates).toBe(countAfterFirst);
      expect(readWorkspace(dataPath)[item.key]).toHaveLength(countAfterFirst);
    }

    const txCsv = join(SAMPLE_DIR, 'transactions.csv');
    const lines = readFileSync(txCsv, 'utf8').trim().split(/\r?\n/);
    const dupFile = join(dir, 'data', 'dup-transactions.csv');
    writeFileSync(dupFile, [lines[0], lines[1], lines[1]].join('\n'), 'utf8');
    const dupRes = await executeCli(['import', '--type', 'transactions', '--file', dupFile, '--dir', dir, '--json']);
    expect(dupRes.exitCode).toBe(EXIT_CODES.OK);
    expect(dupRes.json.added).toBe(0);
    expect(dupRes.json.skippedDuplicates).toBe(2);
  });

  it('imports project JSON (array, single object or {projects}), validates and deduplicates by id', async () => {
    const { dir, dataPath } = await initWorkspace();
    const p1 = sampleProject('proj-a', '项目甲');
    const p2 = sampleProject('proj-b', '项目乙');
    const fileA = join(dir, 'data', 'projects.json');
    writeFileSync(fileA, JSON.stringify({ projects: [p1, p2, p1] }), 'utf8');

    const r1 = await executeCli(['import', '--type', 'project', '--file', fileA, '--dir', dir, '--json']);
    expect(r1.exitCode, JSON.stringify(r1.json)).toBe(EXIT_CODES.OK);
    expect(r1.json).toMatchObject({ added: 2, skippedDuplicates: 1 });
    expect(readWorkspace(dataPath).projects.map((p) => p.id)).toEqual(['proj-a', 'proj-b']);

    const fileB = join(dir, 'data', 'project-single.json');
    writeFileSync(fileB, JSON.stringify(p2), 'utf8');
    const r2 = await executeCli(['import', '--type', 'project', '--file', fileB, '--dir', dir, '--json']);
    expect(r2.exitCode).toBe(EXIT_CODES.OK);
    expect(r2.json).toMatchObject({ added: 0, skippedDuplicates: 1 });
  });

  it('keeps yearbook.json byte-identical on partial or schema-invalid import failure', async () => {
    const { dir, dataPath } = await initWorkspace();
    const validTx = 'id,kind,amount,currency,tsAuth,localTz,category,accountId\nok_1,purchase,12.30,CNY,2026-03-01T10:00:00+08:00,Asia/Shanghai,餐饮,acct\n';
    const badTx = 'id,kind,amount,currency,tsAuth,localTz,category,accountId\nbad_2,purchase,-9.99,CNY,2026-03-01T10:00:00+08:00,Asia/Shanghai,餐饮,acct\n';
    const file = join(dir, 'data', 'partial.csv');
    writeFileSync(file, `${validTx.trim()}\n${badTx.slice(badTx.indexOf('bad_2'))}`, 'utf8');
    const before = readFileSync(dataPath, 'utf8');

    const res = await executeCli(['import', '--type', 'transactions', '--file', file, '--dir', dir, '--json']);
    expect(res.exitCode).toBe(EXIT_CODES.DATA);
    expect(res.json.ok).toBe(false);
    expect(res.json.error).toBeTruthy();
    expect(readFileSync(dataPath, 'utf8')).toBe(before);

    const badProjectFile = join(dir, 'data', 'bad-projects.json');
    writeFileSync(badProjectFile, JSON.stringify([{ ...sampleProject('p-bad'), createdAt: 'not-a-date' }]), 'utf8');
    const badProj = await executeCli(['import', '--type', 'project', '--file', badProjectFile, '--dir', dir, '--json']);
    expect(badProj.exitCode).toBe(EXIT_CODES.DATA);
    expect(readFileSync(dataPath, 'utf8')).toBe(before);
  });

  it('rejects unsupported --type and missing --file with exit code 2', async () => {
    const { dir } = await initWorkspace();
    const badType = await executeCli(['import', '--type', 'memory', '--file', 'x.csv', '--dir', dir, '--json']);
    expect(badType.exitCode).toBe(EXIT_CODES.USAGE);
    const missingFile = await executeCli(['import', '--type', 'transactions', '--dir', dir, '--json']);
    expect(missingFile.exitCode).toBe(EXIT_CODES.USAGE);
  });
});

describe('CLI inspect / story overrides / validate', () => {
  it('inspect reports exactly the data-eligible scenes with ready, missing and next-question fields', async () => {
    const { dir, dataPath } = await initWorkspace();
    const expectedScenes = buildStoryScenes(readWorkspace(dataPath), 'self');
    const res = await executeCli(['inspect', '--dir', dir, '--json']);
    expect(res.exitCode).toBe(EXIT_CODES.OK);
    const payload = res.json as unknown as {
      scenes: Array<{ id: string; number: number; status: string; ready: boolean; missing: string[]; nextQuestion: string }>;
      summary: { total: number; ready: number };
      nextQuestions: string[];
      photoCount: number;
      overrideCount: number;
    };
    expect(payload.scenes.map((s) => s.id)).toEqual(expectedScenes.map((scene) => scene.id));
    expect(payload.scenes.map((s) => s.number)).toEqual(expectedScenes.map((scene) => scene.number));
    expect(payload.summary.total).toBe(expectedScenes.length);
    expect(payload.photoCount).toBe(0);
    expect(payload.overrideCount).toBe(0);
    expect(payload.scenes[0].ready).toBe(expectedScenes[0].status === 'ready');
    expect(payload.scenes[0].missing).toHaveLength(0);
    expect(payload.nextQuestions).toHaveLength(payload.scenes.filter((scene) => scene.missing.length > 0).length);
    for (const scene of payload.scenes) {
      expect(typeof scene.ready).toBe('boolean');
      expect(Array.isArray(scene.missing)).toBe(true);
      expect(typeof scene.nextQuestion).toBe('string');
      expect(scene.nextQuestion.length).toBeGreaterThan(0);
    }

    await executeCli(['import', '--type', 'transactions', '--file', join(SAMPLE_DIR, 'transactions.csv'), '--dir', dir]);
    const after = await executeCli(['inspect', '--dir', dir, '--json']);
    expect(after.json.summary).not.toEqual(payload.summary);
  });

  it('story set and story reset update only storyOverrides for all valid scenes and reject invalid scenes', async () => {
    const { dir, dataPath } = await initWorkspace();
    for (const scene of CURRENT_SCENE_KEYS) {
      const res = await executeCli(['story', 'set', '--scene', scene, '--text', `${scene} 的本人短句`, '--dir', dir, '--json']);
      expect(res.exitCode).toBe(EXIT_CODES.OK);
    }
    const withOverrides = readWorkspace(dataPath);
    expect(withOverrides.storyOverrides).toHaveLength(CURRENT_SCENE_KEYS.length);
    const scenes = buildStoryScenes(withOverrides, 'self');
    expect(scenes[0].headline).toBe('cover 的本人短句');
    expect(buildStoryScenes(withOverrides, 'public')[0].headline).not.toBe('cover 的本人短句');

    const beforeInvalid = readFileSync(dataPath, 'utf8');
    for (const invalidScene of ['not-scene', 'night', 'objects']) {
      const bad = await executeCli(['story', 'set', '--scene', invalidScene, '--text', 'x', '--dir', dir, '--json']);
      expect(bad.exitCode, invalidScene).toBe(EXIT_CODES.USAGE);
      expect(bad.json.error).toMatchObject({ code: 'INVALID_SCENE' });
      expect(readFileSync(dataPath, 'utf8')).toBe(beforeInvalid);
    }

    const reset = await executeCli(['story', 'reset', '--scene', 'cover', '--dir', dir, '--json']);
    expect(reset.exitCode).toBe(EXIT_CODES.OK);
    expect(readWorkspace(dataPath).storyOverrides?.some((o) => o.sceneId === 'cover')).toBe(false);
    const resetAgain = await executeCli(['story', 'reset', '--scene', 'cover', '--dir', dir, '--json']);
    expect(resetAgain.exitCode).toBe(EXIT_CODES.OK);
    expect(resetAgain.json.removed).toBe(false);
  });

  it('validate passes clean initialized workspace and fails schema, override, photo, privacy and file issues', async () => {
    const { dir, dataPath } = await initWorkspace();
    const clean = await executeCli(['validate', '--dir', dir, '--json']);
    expect(clean.exitCode, JSON.stringify(clean.json)).toBe(EXIT_CODES.OK);
    expect(clean.json).toMatchObject({
      ok: true,
      valid: true,
      sceneCount: buildStoryScenes(readWorkspace(dataPath), 'self').length,
      photoCount: 0,
      overrideCount: 0,
    });
    expect(clean.json.checks).toMatchObject({ scenes12: 'pass' });
    expect(clean.human).toContain(`${String(clean.json.sceneCount)} 页`);

    const goodData = readWorkspace(dataPath);
    const darkPublicMemory: MonthlyMemory = {
      id: 'mem-dark',
      month: 5,
      datePrecision: 'month',
      text: '只属于自己的暗卡',
      linkedIds: [],
      visibility: 'trusted',
      allowEvidenceLink: false,
      bystanderConsent: false,
      isDarkCard: true,
    };
    const badConsentMemory: MonthlyMemory = {
      id: 'mem-consent',
      month: 6,
      datePrecision: 'month',
      text: '和朋友的一段回忆',
      whoAlias: '朋友甲',
      linkedIds: [],
      visibility: 'trusted',
      allowEvidenceLink: true,
      bystanderConsent: false,
    };
    writeFileSync(
      dataPath,
      JSON.stringify({
        ...goodData,
        memories: [darkPublicMemory, badConsentMemory],
      }),
      'utf8',
    );
    const privacyRes = await executeCli(['validate', '--dir', dir, '--json']);
    expect(privacyRes.exitCode).toBe(EXIT_CODES.VALIDATION);
    expect(privacyRes.json.valid).toBe(false);
    expect(JSON.stringify(privacyRes.json.issues)).toContain('privacy');

    const schemaBad = { ...goodData, storyPhotos: [1, 2, 3, 4] };
    writeFileSync(dataPath, JSON.stringify(schemaBad), 'utf8');
    const schemaRes = await executeCli(['validate', '--dir', dir, '--json']);
    expect(schemaRes.exitCode).toBe(EXIT_CODES.VALIDATION);
    expect(schemaRes.json.ok).toBe(false);

    writeFileSync(dataPath, JSON.stringify(goodData), 'utf8');
    const beforeDirCheck = await executeCli(['validate', '--dir', dir, '--json']);
    expect(beforeDirCheck.exitCode).toBe(EXIT_CODES.OK);
    rmSync(join(dir, 'photos'), { recursive: true });
    writeFileSync(join(dir, 'photos'), 'not a directory');
    const fileRes = await executeCli(['validate', '--dir', dir, '--json']);
    expect(fileRes.exitCode).toBe(EXIT_CODES.VALIDATION);
    expect((fileRes.json.checks as Record<string, string>).files).toBe('fail');
  });
});

describe('CLI photo add (Sharp EXIF/orientation, max 3, all scenes, non-overwrite)', () => {
  it('auto-rotates, strips EXIF, resizes longest edge to 1600, writes JPEG to photos and safe data URI without touching source', async () => {
    const { dir, dataPath } = await initWorkspace();
    const sourceDir = makeTempDir('yearbook-src-photo-');
    const srcFile = join(sourceDir, 'original-exif.jpg');
    await sharp({
      create: { width: 1200, height: 2400, channels: 3, background: { r: 200, g: 80, b: 40 } },
    })
      .jpeg({ quality: 95 })
      .withMetadata({ orientation: 6 })
      .toFile(srcFile);
    const sourceBefore = readFileSync(srcFile);
    const srcMeta = await sharp(srcFile).metadata();
    expect(srcMeta.exif).toBeTruthy();

    const res = await executeCli(['photo', 'add', '--scene', 'ritual', '--file', srcFile, '--dir', dir, '--json']);
    expect(res.exitCode, JSON.stringify(res.json)).toBe(EXIT_CODES.OK);
    expect(res.json.scene).toBe('ritual');
    expect(sha256(readFileSync(srcFile))).toBe(sha256(sourceBefore));

    const outPath = join(dir, String(res.json.file));
    expect(outPath.startsWith(join(dir, 'photos'))).toBe(true);
    expect(existsSync(outPath)).toBe(true);
    const outMeta = await sharp(outPath).metadata();
    expect(outMeta.format).toBe('jpeg');
    expect(outMeta.exif).toBeUndefined();
    expect(Math.max(outMeta.width ?? 0, outMeta.height ?? 0)).toBe(1600);
    expect(outMeta.width).toBeGreaterThan(outMeta.height!);

    const data = readWorkspace(dataPath);
    expect(data.storyPhotos).toHaveLength(1);
    expect(data.storyPhotos![0].sceneId).toBe('ritual');
    expect(isSafeStoryPhotoSrc(data.storyPhotos![0].src)).toBe(true);
    expect(data.storyPhotos![0].src.startsWith('data:image/jpeg;base64,')).toBe(true);
  });

  it('supports every current scene key for assignment, enforces max 3 total photos atomically', async () => {
    for (const scene of CURRENT_SCENE_KEYS) {
      const { dir, dataPath } = await initWorkspace();
      const src = join(dir, 'data', `src-${scene}.png`);
      await sharp({ create: { width: 40, height: 30, channels: 3, background: '#446688' } }).png().toFile(src);
      const res = await executeCli(['photo', 'add', '--scene', scene, '--file', src, '--dir', dir, '--json']);
      expect(res.exitCode, `${scene}: ${JSON.stringify(res.json)}`).toBe(EXIT_CODES.OK);
      expect(readWorkspace(dataPath).storyPhotos![0].sceneId).toBe(scene);
    }

    const { dir, dataPath } = await initWorkspace();
    for (let i = 0; i < 3; i += 1) {
      const src = join(dir, 'data', `photo-${i}.png`);
      await sharp({ create: { width: 80, height: 60, channels: 3, background: { r: i * 40, g: 100, b: 50 } } }).png().toFile(src);
      const res = await executeCli(['photo', 'add', '--scene', CURRENT_SCENE_KEYS[i], '--file', src, '--dir', dir, '--json']);
      expect(res.exitCode).toBe(EXIT_CODES.OK);
    }
    const before = readFileSync(dataPath, 'utf8');
    const photoDirCountBefore = readdirSync(join(dir, 'photos')).length;
    const extraSrc = join(dir, 'data', 'fourth.png');
    await sharp({ create: { width: 80, height: 60, channels: 3, background: '#112233' } }).png().toFile(extraSrc);
    const fourth = await executeCli(['photo', 'add', '--scene', 'memory', '--file', extraSrc, '--dir', dir, '--json']);
    expect(fourth.exitCode).toBe(EXIT_CODES.DATA);
    expect(fourth.json.error).toMatchObject({ code: 'PHOTO_LIMIT' });
    expect(readFileSync(dataPath, 'utf8')).toBe(before);
    expect(readdirSync(join(dir, 'photos'))).toHaveLength(photoDirCountBefore);
    expect(existsSync(extraSrc)).toBe(true);

    const badScene = await executeCli(['photo', 'add', '--scene', 'scene-13', '--file', extraSrc, '--dir', dir, '--json']);
    expect(badScene.exitCode).toBe(EXIT_CODES.USAGE);
  });
});

describe('CLI render (html/markdown/json), errors and machine output exit codes', () => {
  it('renders real html (data-eligible scenes + self-only overrides), markdown and json exports', async () => {
    const { dir, dataPath } = await initWorkspace();
    await executeCli(['story', 'set', '--scene', 'cover', '--text', '只属于我的封面改写', '--dir', dir]);
    const originalData = readFileSync(dataPath, 'utf8');

    const htmlOut = join(dir, 'out', 'story.html');
    const htmlRes = await executeCli(['render', '--format', 'html', '--audience', 'self', '--out', htmlOut, '--dir', dir, '--json']);
    expect(htmlRes.exitCode, JSON.stringify(htmlRes.json)).toBe(EXIT_CODES.OK);
    expect(htmlRes.json.files).toHaveLength(1);
    const html = readFileSync(htmlOut, 'utf8');
    const expectedScenes = buildStoryScenes(readWorkspace(dataPath), 'self');
    expect(html.match(/<section[^>]*data-scene-key=/g)).toHaveLength(expectedScenes.length);
    for (const scene of expectedScenes) {
      expect(html).toContain(`id="scene-${scene.indexLabel}"`);
      expect(html).toContain(`data-scene-key="${scene.id}"`);
    }
    expect(html).toContain('只属于我的封面改写');
    expect(html).not.toContain('src="http');

    const publicHtmlOut = join(dir, 'out', 'public.html');
    const pubRes = await executeCli(['render', '--format', 'html', '--audience', 'public', '--out', publicHtmlOut, '--dir', dir]);
    expect(pubRes.exitCode).toBe(EXIT_CODES.OK);
    expect(readFileSync(publicHtmlOut, 'utf8')).not.toContain('只属于我的封面改写');

    const mdOut = join(dir, 'out', 'yearbook.md');
    const mdRes = await executeCli(['render', '--format', 'markdown', '--audience', 'trusted', '--out', mdOut, '--dir', dir]);
    expect(mdRes.exitCode).toBe(EXIT_CODES.OK);
    const md = readFileSync(mdOut, 'utf8');
    expect(md.startsWith('# ')).toBe(true);
    expect(md).toContain('指定朋友版');

    const jsonOut = join(dir, 'out', 'project.json');
    const jsonRes = await executeCli(['render', '--format', 'json', '--audience', 'self', '--out', jsonOut, '--dir', dir]);
    expect(jsonRes.exitCode).toBe(EXIT_CODES.OK);
    const exported = JSON.parse(readFileSync(jsonOut, 'utf8')) as YearbookData;
    expect(exported.storyOverrides).toEqual([{ sceneId: 'cover', text: '只属于我的封面改写' }]);
    expect(validateYearbookData(exported).ok).toBe(true);

    expect(readFileSync(dataPath, 'utf8')).toBe(originalData);
    const badFormat = await executeCli(['render', '--format', 'pdf', '--dir', dir, '--json']);
    expect(badFormat.exitCode).toBe(EXIT_CODES.USAGE);
    const badAudience = await executeCli(['render', '--format', 'html', '--audience', 'stranger', '--dir', dir, '--json']);
    expect(badAudience.exitCode).toBe(EXIT_CODES.USAGE);
  });

  it('emits pure machine-readable JSON and stable exit codes from node and npm run entrypoints', () => {
    const { dir } = (() => {
      const dir = makeTempDir();
      return { dir };
    })();
    const npmExecPath = process.env.npm_execpath;
    expect(npmExecPath).toBeTruthy();
    const initProc = spawnSync(process.execPath, [npmExecPath!, 'run', 'yearbook', '--', 'init', '--year', '2026', '--dir', dir, '--json'], {
      cwd: ROOT,
      encoding: 'utf8',
      timeout: 60_000,
    });
    expect(initProc.status, initProc.stderr).toBe(0);
    expect(() => JSON.parse(initProc.stdout)).not.toThrow();
    expect(JSON.parse(initProc.stdout).command).toBe('init');

    const inspectProc = runNodeCli(['inspect', '--dir', dir, '--json']);
    expect(inspectProc.status).toBe(0);
    const inspectJson = JSON.parse(inspectProc.stdout);
    const expectedScenes = buildStoryScenes(readWorkspace(join(dir, 'yearbook.json')), 'self');
    expect(inspectJson.scenes.map((scene: { id: string }) => scene.id)).toEqual(expectedScenes.map((scene) => scene.id));

    const badSceneProc = runNodeCli(['story', 'set', '--scene', 'bad', '--text', 'x', '--dir', dir, '--json']);
    expect(badSceneProc.status).toBe(EXIT_CODES.USAGE);
    const badSceneJson = JSON.parse(badSceneProc.stdout);
    expect(badSceneJson.ok).toBe(false);
    expect(badSceneJson.error.code).toBeTruthy();
    expect(badSceneProc.stderr).toBe('');

    const unknownProc = runNodeCli(['unknown-command', '--json']);
    expect(unknownProc.status).toBe(EXIT_CODES.USAGE);
    expect(JSON.parse(unknownProc.stdout).ok).toBe(false);

    const flagsFirstError = runNodeCli(['--dir', dir, 'story', 'set', '--scene', 'cover', '--bad-flag', '1', '--json']);
    expect(flagsFirstError.status).toBe(EXIT_CODES.USAGE);
    expect(JSON.parse(flagsFirstError.stdout).command).toBe('story set');

    const humanErrorProc = runNodeCli(['inspect', '--dir', makeTempDir()]);
    expect(humanErrorProc.status).toBe(EXIT_CODES.FAILURE);
    expect(humanErrorProc.stderr.length).toBeGreaterThan(0);
  });
});

describe('CLI serve (loopback-only local preview)', () => {
  it('binds strictly 127.0.0.1, serves data-eligible local HTML and blocks path traversal / private files', async () => {
    const { dir, dataPath } = await initWorkspace();
    const running = await startPreviewServer({ dir, port: 0 });
    try {
      const address = running.server.address();
      expect(address).toBeTruthy();
      expect(address && typeof address === 'object' ? address.address : '').toBe('127.0.0.1');
      expect(running.url).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/$/);
      const res = await fetch(running.url);
      expect(res.status).toBe(200);
      expect(res.headers.get('content-type')).toContain('text/html');
      const html = await res.text();
      const expectedScenes = buildStoryScenes(readWorkspace(dataPath), 'self');
      expect(html.match(/<section[^>]*data-scene-key=/g)).toHaveLength(expectedScenes.length);

      const rawJson = await fetch(new URL('/yearbook.json', running.url));
      expect(rawJson.status).toBe(404);
      const traversal = await fetch(new URL('/out/%2e%2e/yearbook.json', running.url));
      expect([400, 404]).toContain(traversal.status);
    } finally {
      await running.close();
    }
  });

  it('serve CLI process starts on 127.0.0.1, reports JSON line and exits cleanly on SIGTERM', async () => {
    const { dir } = await initWorkspace();
    const child = spawn(process.execPath, ['--import', 'tsx', CLI_ENTRY, 'serve', '--dir', dir, '--port', '0', '--json'], {
      cwd: ROOT,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    try {
      const line = await new Promise<string>((resolvePromise, reject) => {
        let buf = '';
        const timer = setTimeout(() => reject(new Error(`serve start timeout: ${buf}`)), 20_000);
        child.stdout.on('data', (chunk: Buffer) => {
          buf += chunk.toString('utf8');
          const idx = buf.indexOf('\n');
          if (idx >= 0) {
            clearTimeout(timer);
            resolvePromise(buf.slice(0, idx));
          }
        });
        child.once('exit', (code) => {
          clearTimeout(timer);
          reject(new Error(`serve exited early (${code}): ${buf}`));
        });
      });
      const info = JSON.parse(line);
      expect(info).toMatchObject({ ok: true, command: 'serve', host: '127.0.0.1' });
      const res = await fetch(info.url);
      expect(res.status).toBe(200);
      expect(await res.text()).toContain('data-scene-key="cover"');
    } finally {
      child.kill('SIGTERM');
      await new Promise<void>((resolvePromise) => {
        if (child.exitCode !== null) return resolvePromise();
        const timer = setTimeout(() => {
          child.kill('SIGKILL');
          resolvePromise();
        }, 5000);
        child.once('exit', () => {
          clearTimeout(timer);
          resolvePromise();
        });
      });
    }
  }, 40_000);
});
