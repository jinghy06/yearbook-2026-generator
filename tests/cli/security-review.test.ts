import { createHash } from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, relative, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import sharp from 'sharp';
import { executeCli } from '../../scripts/cli/runner';
import { EXIT_CODES } from '../../scripts/cli/exitCodes';
import type { Project, Transaction, YearbookData } from '../../src/types/yearbook';

const ROOT = resolve(import.meta.dirname, '../..');
const CLI_ENTRY = join(ROOT, 'scripts/cli/index.ts');
const tempDirs: string[] = [];

function makeTempDir(prefix = 'yearbook-review-'): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function sha(filePath: string): string {
  return createHash('sha256').update(readFileSync(filePath)).digest('hex');
}

async function initWorkspace(): Promise<{ dir: string; dataPath: string }> {
  const dir = makeTempDir();
  const res = await executeCli(['init', '--year', '2026', '--dir', dir, '--json']);
  expect(res.exitCode).toBe(EXIT_CODES.OK);
  return { dir, dataPath: join(dir, 'yearbook.json') };
}

function sampleTx(id: string): Transaction {
  return {
    id,
    kind: 'purchase',
    amountCents: 1280,
    currency: 'CNY',
    tsAuth: '2026-05-01T09:00:00+08:00',
    localTz: 'Asia/Shanghai',
    merchant: '测试商户',
    category: '餐饮',
    accountId: 'acct',
    evidenceIds: [`ev-${id}`],
  };
}

function sampleProject(id: string): Project {
  return {
    id,
    name: `项目${id}`,
    createdAt: '2026-03-01T10:00:00+08:00',
    evidenceIds: [`ev-${id}`],
  };
}

async function withEmptyBrowserPath<T>(fn: () => Promise<T>): Promise<T> {
  const prev = process.env.PLAYWRIGHT_BROWSERS_PATH;
  const emptyDir = makeTempDir('empty-browsers-');
  process.env.PLAYWRIGHT_BROWSERS_PATH = emptyDir;
  try {
    return await fn();
  } finally {
    if (prev === undefined) delete process.env.PLAYWRIGHT_BROWSERS_PATH;
    else process.env.PLAYWRIGHT_BROWSERS_PATH = prev;
  }
}

afterEach(() => {
  while (tempDirs.length) rmSync(tempDirs.pop()!, { recursive: true, force: true });
});

describe('C1: --out protection (case, normalization, PNG, external sources, realpath)', () => {
  it('blocks case-variant YEARBOOK.JSON, agent-guide.md, data/ and photos/ for text and browser formats before Playwright or writes', async () => {
    const { dir, dataPath } = await initWorkspace();
    const guidePath = join(dir, 'agent-guide.md');
    const yearHash = sha(dataPath);
    const guideHash = sha(guidePath);

    const protectedTargets = [
      join(dir, 'YEARBOOK.JSON'),
      join(dir, 'data', '..', 'YearBook.Json'),
      join(dir, 'agent-guide.MD'),
      join(dir, 'DATA', 'nested', 'tx.csv'),
      join(dir, 'Photos', 'out.jpg'),
    ];
    const formats = [
      { format: 'html', audience: 'self' },
      { format: 'markdown', audience: 'public' },
      { format: 'json', audience: 'self' },
      { format: 'a5', audience: 'trusted' },
    ];

    for (const target of protectedTargets) {
      for (const { format, audience } of formats) {
        const res = await withEmptyBrowserPath(() =>
          executeCli(['render', '--format', format, '--audience', audience, '--out', target, '--dir', dir, '--json']),
        );
        expect(res.exitCode, `${format} -> ${target}: ${JSON.stringify(res.json)}`).toBe(EXIT_CODES.USAGE);
        expect(res.json.error).toMatchObject({ code: 'UNSAFE_OUT_PATH' });
      }
    }

    expect(sha(dataPath)).toBe(yearHash);
    expect(sha(guidePath)).toBe(guideHash);
    expect(readdirSync(dir)).not.toContain('DATA');
    expect(readdirSync(dir)).not.toContain('Photos');
    expect(readdirSync(join(dir, 'data'))).toEqual([]);
    expect(readdirSync(join(dir, 'photos'))).toEqual([]);
  });

  it('checks PNG target directories with the same protection and never launches Chromium or writes files on violation', async () => {
    const { dir, dataPath } = await initWorkspace();
    const yearHash = sha(dataPath);
    const pngTargets = [
      dataPath,
      join(dir, 'YEARBOOK.JSON'),
      join(dir, 'photos'),
      join(dir, 'PHOTOS', 'png-subdir'),
      join(dir, 'data'),
      join(dir, 'DATA'),
      dir,
    ];
    for (const target of pngTargets) {
      const res = await withEmptyBrowserPath(() =>
        executeCli(['render', '--format', 'png', '--audience', 'self', '--out', target, '--dir', dir, '--json']),
      );
      expect(res.exitCode, `${target}: ${JSON.stringify(res.json)}`).toBe(EXIT_CODES.USAGE);
      expect(res.json.error).toMatchObject({ code: 'UNSAFE_OUT_PATH' });
    }
    expect(sha(dataPath)).toBe(yearHash);
    expect(readdirSync(join(dir, 'data'))).toEqual([]);
    expect(readdirSync(join(dir, 'photos'))).toEqual([]);
  });

  it('protects imported external CSV/JSON source files from overwrite by any render format, including case variants and symlinks', async () => {
    const { dir, dataPath } = await initWorkspace();
    const sourceDir = makeTempDir('external-sources-');
    const csvSource = join(sourceDir, 'external-transactions.csv');
    writeFileSync(
      csvSource,
      'id,kind,amount,currency,tsAuth,localTz,category,accountId\ntx_ext_1,purchase,18.50,CNY,2026-04-02T08:00:00+08:00,Asia/Shanghai,咖啡,acct\n',
      'utf8',
    );
    const projSource = join(sourceDir, 'external-projects.json');
    writeFileSync(projSource, JSON.stringify([sampleProject('ext-p1')]), 'utf8');

    const impCsv = await executeCli(['import', '--type', 'transactions', '--file', csvSource, '--dir', dir, '--json']);
    const impProj = await executeCli(['import', '--type', 'project', '--file', projSource, '--dir', dir, '--json']);
    expect(impCsv.exitCode).toBe(EXIT_CODES.OK);
    expect(impProj.exitCode).toBe(EXIT_CODES.OK);

    const csvHash = sha(csvSource);
    const projHash = sha(projSource);
    const yearHash = sha(dataPath);
    const aliasCsv = join(sourceDir, 'alias-transactions.csv');
    let symlinkCreated = false;
    try {
      symlinkSync(csvSource, aliasCsv, 'file');
      symlinkCreated = true;
    } catch {
      symlinkCreated = false;
    }

    const candidates = [csvSource, join(sourceDir, csvSource.replace(sourceDir, sourceDir.toUpperCase()).slice(sourceDir.length)), projSource];
    if (symlinkCreated) candidates.push(aliasCsv);
    const upperCsvName = join(sourceDir, 'EXTERNAL-TRANSACTIONS.CSV');
    candidates.push(upperCsvName);

    for (const target of candidates) {
      for (const [format, audience] of [
        ['html', 'self'],
        ['markdown', 'self'],
        ['json', 'self'],
        ['a5', 'self'],
        ['png', 'self'],
      ] as const) {
        const res = await withEmptyBrowserPath(() =>
          executeCli(['render', '--format', format, '--audience', audience, '--out', target, '--dir', dir, '--json']),
        );
        expect(res.exitCode, `${format} -> ${target}: ${JSON.stringify(res.json)}`).toBe(EXIT_CODES.USAGE);
        expect(res.json.error).toMatchObject({ code: 'UNSAFE_OUT_PATH' });
      }
    }

    expect(sha(csvSource)).toBe(csvHash);
    expect(sha(projSource)).toBe(projHash);
    expect(sha(dataPath)).toBe(yearHash);
  });
});

describe('I1: non-self JSON backup must be refused', () => {
  it('rejects --format json with public or trusted audience (exit 2) and never writes private archive under non-self label', async () => {
    const { dir, dataPath } = await initWorkspace();
    await executeCli(['story', 'set', '--scene', 'cover', '--text', '私享封面秘密改写', '--dir', dir]);
    const data = JSON.parse(readFileSync(dataPath, 'utf8')) as YearbookData;
    const tinyJpeg = await sharp({ create: { width: 20, height: 20, channels: 3, background: '#884422' } }).jpeg().toBuffer();
    data.storyPhotos = [{ id: 'p-secret', src: `data:image/jpeg;base64,${tinyJpeg.toString('base64')}`, sceneId: 'memory' }];
    data.memories = [
      {
        id: 'dark-secret',
        month: 7,
        datePrecision: 'month',
        text: '暗卡绝密内容',
        linkedIds: [],
        visibility: 'self',
        allowEvidenceLink: false,
        bystanderConsent: false,
        isDarkCard: true,
      },
    ];
    writeFileSync(dataPath, `${JSON.stringify(data, null, 2)}\n`, 'utf8');

    for (const audience of ['public', 'trusted']) {
      const customOut = join(dir, 'out', `leak-${audience}.json`);
      const custom = await executeCli(['render', '--format', 'json', '--audience', audience, '--out', customOut, '--dir', dir, '--json']);
      expect(custom.exitCode).toBe(EXIT_CODES.USAGE);
      expect(custom.json.ok).toBe(false);
      expect(custom.json.error).toMatchObject({ code: 'JSON_AUDIENCE_RESTRICTED' });
      expect(JSON.stringify(custom.json)).not.toContain('暗卡绝密内容');
      expect(existsSync(customOut)).toBe(false);

      const def = await executeCli(['render', '--format', 'json', '--audience', audience, '--dir', dir, '--json']);
      expect(def.exitCode).toBe(EXIT_CODES.USAGE);
      expect(existsSync(join(dir, 'out', '2026-project.json'))).toBe(false);
    }

    const okSelf = await executeCli(['render', '--format', 'json', '--audience', 'self', '--dir', dir, '--json']);
    expect(okSelf.exitCode).toBe(EXIT_CODES.OK);
    expect(readFileSync(join(dir, 'out', '2026-project.json'), 'utf8')).toContain('暗卡绝密内容');
  });
});

describe('I2: serve --help and flags-before-command dispatch', () => {
  it('serve --help (with and without --json, and with flags before command) exits 0 promptly without hanging', () => {
    const { dir } = { dir: makeTempDir() };
    const variants = [
      ['serve', '--port', '0', '--help'],
      ['serve', '--port', '0', '--help', '--json'],
      ['--dir', dir, '--port', '0', 'serve', '--help'],
      ['--json', 'serve', '--port', '0', '--dir', dir, '--help'],
    ];
    for (const args of variants) {
      const res = spawnSync(process.execPath, ['--import', 'tsx', CLI_ENTRY, ...args], {
        cwd: ROOT,
        encoding: 'utf8',
        timeout: 8_000,
      });
      expect(res.error, `timed out or errored for ${args.join(' ')}: ${String(res.error)}`).toBeUndefined();
      expect(res.status, `stderr=${res.stderr} stdout=${res.stdout}`).toBe(0);
      if (args.includes('--json')) {
        const json = JSON.parse(res.stdout);
        expect(json).toMatchObject({ ok: true, command: 'serve' });
        expect(String(json.help)).toContain('127.0.0.1');
      } else {
        expect(res.stdout).toContain('serve');
        expect(res.stdout).toContain('127.0.0.1');
        expect(res.stdout).toContain('--port');
      }
    }
  });

  it('dispatches serve correctly when flags precede command, and invalid serve args exit promptly', async () => {
    const { dir } = await initWorkspace();
    const child = spawn(
      process.execPath,
      ['--import', 'tsx', CLI_ENTRY, '--json', '--dir', dir, '--port', '0', 'serve'],
      { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] },
    );
    try {
      const line = await new Promise<string>((resolveLine, rejectLine) => {
        let buf = '';
        const timer = setTimeout(() => rejectLine(new Error(`serve start timeout: ${buf}`)), 15_000);
        child.stdout.on('data', (chunk: Buffer) => {
          buf += chunk.toString('utf8');
          const idx = buf.indexOf('\n');
          if (idx >= 0) {
            clearTimeout(timer);
            resolveLine(buf.slice(0, idx));
          }
        });
        child.once('exit', (code) => {
          clearTimeout(timer);
          rejectLine(new Error(`serve exited early (${code}): ${buf}`));
        });
      });
      const info = JSON.parse(line);
      expect(info).toMatchObject({ ok: true, command: 'serve', host: '127.0.0.1' });
      const res = await fetch(info.url);
      expect(res.status).toBe(200);
    } finally {
      child.kill('SIGTERM');
      await new Promise<void>((resolveExit) => {
        if (child.exitCode !== null) return resolveExit();
        const timer = setTimeout(() => {
          child.kill('SIGKILL');
          resolveExit();
        }, 5000);
        child.once('exit', () => {
          clearTimeout(timer);
          resolveExit();
        });
      });
    }

    const badPort = spawnSync(
      process.execPath,
      ['--import', 'tsx', CLI_ENTRY, '--port', '70000', '--dir', dir, 'serve', '--json'],
      { cwd: ROOT, encoding: 'utf8', timeout: 8_000 },
    );
    expect(badPort.error).toBeUndefined();
    expect(badPort.status).toBe(EXIT_CODES.USAGE);
    expect(JSON.parse(badPort.stdout)).toMatchObject({ ok: false, command: 'serve' });
  }, 40_000);
});

describe('Low-risk fixes: BOM JSON, project git source flag, photo add dir/path/rollback', () => {
  it('imports UTF-8 BOM JSON for transactions and project, and project import does not mark git source connected', async () => {
    const { dir, dataPath } = await initWorkspace();
    const txFile = join(dir, 'data', 'bom-tx.json');
    writeFileSync(txFile, `\uFEFF${JSON.stringify([sampleTx('bom-tx-1')])}`, 'utf8');
    const txRes = await executeCli(['import', '--type', 'transactions', '--file', txFile, '--dir', dir, '--json']);
    expect(txRes.exitCode, JSON.stringify(txRes.json)).toBe(EXIT_CODES.OK);
    expect(txRes.json.added).toBe(1);

    const projFile = join(dir, 'data', 'bom-projects.json');
    writeFileSync(projFile, `\uFEFF${JSON.stringify([sampleProject('bom-p1')])}`, 'utf8');
    const projRes = await executeCli(['import', '--type', 'project', '--file', projFile, '--dir', dir, '--json']);
    expect(projRes.exitCode, JSON.stringify(projRes.json)).toBe(EXIT_CODES.OK);

    const saved = JSON.parse(readFileSync(dataPath, 'utf8')) as YearbookData;
    expect(saved.transactions).toHaveLength(1);
    expect(saved.projects).toHaveLength(1);
    expect(saved.sources.find((s) => s.kind === 'git')?.connected).toBe(false);
    expect(saved.sources.find((s) => s.kind === 'bill')?.connected).toBe(true);
  });

  it('photo add recreates missing photos dir, resolves relative source against relative --dir, and cleans up on failure', async () => {
    const baseDir = makeTempDir('photo-relative-base-');
    const wsName = 'ws-rel';
    const dir = join(baseDir, wsName);
    const init = await executeCli(['init', '--year', '2026', '--dir', wsName, '--json'], { cwd: baseDir });
    expect(init.exitCode).toBe(0);
    const photosDir = join(dir, 'photos');
    rmSync(photosDir, { recursive: true, force: true });

    const inbox = join(dir, 'inbox');
    mkdirSync(inbox, { recursive: true });
    const srcInDir = join(inbox, 'in-dir-source.png');
    await sharp({ create: { width: 900, height: 1800, channels: 3, background: '#335577' } }).png().toFile(srcInDir);
    const srcHash = sha(srcInDir);

    const relDir = relative(baseDir, dir);
    expect(basename(relDir)).toBe(wsName);
    const added = await executeCli(
      ['photo', 'add', '--scene', 'ritual', '--file', join('inbox', 'in-dir-source.png'), '--dir', relDir, '--json'],
      { cwd: baseDir },
    );
    expect(added.exitCode, JSON.stringify(added.json)).toBe(EXIT_CODES.OK);
    expect(existsSync(photosDir) && readdirSync(photosDir).length === 1).toBe(true);
    expect(sha(srcInDir)).toBe(srcHash);
    expect(readdirSync(photosDir)).not.toContain(basename(srcInDir));

    const relDataPath = join(dir, 'yearbook.json');
    const beforeBad = readFileSync(relDataPath, 'utf8');
    const listBefore = readdirSync(photosDir).sort();
    const badImage = join(inbox, 'corrupt.jpg');
    writeFileSync(badImage, 'this is definitely not a jpeg');
    const bad = await executeCli(
      ['photo', 'add', '--scene', 'ritual', '--file', join('inbox', 'corrupt.jpg'), '--dir', relDir, '--json'],
      { cwd: baseDir },
    );
    expect(bad.exitCode).toBe(EXIT_CODES.DATA);
    expect(bad.json.error).toMatchObject({ code: 'PHOTO_PROCESS_FAILED' });
    expect(readFileSync(relDataPath, 'utf8')).toBe(beforeBad);
    expect(readdirSync(photosDir).sort()).toEqual(listBefore);
    expect(sha(srcInDir)).toBe(srcHash);

    const renderOntoPhotoSource = await executeCli(
      ['render', '--format', 'html', '--out', srcInDir, '--dir', relDir, '--json'],
      { cwd: baseDir },
    );
    expect(renderOntoPhotoSource.exitCode).toBe(EXIT_CODES.USAGE);
    expect(renderOntoPhotoSource.json.error).toMatchObject({ code: 'UNSAFE_OUT_PATH' });
    expect(sha(srcInDir)).toBe(srcHash);
  });
});
