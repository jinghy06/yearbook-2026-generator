import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import sharp from 'sharp';
import { executeCli } from '../../scripts/cli/runner';
import { EXIT_CODES } from '../../scripts/cli/exitCodes';
import { buildStoryScenes } from '../../src/lib/story';
import type { PrivacyLevel, YearbookData } from '../../src/types/yearbook';

const ROOT = resolve(import.meta.dirname, '../..');
const CLI_ENTRY = join(ROOT, 'scripts/cli/index.ts');
const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'yearbook-render-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length) {
    rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

async function initWorkspace(): Promise<string> {
  const dir = makeTempDir();
  const res = await executeCli(['init', '--year', '2026', '--dir', dir]);
  expect(res.exitCode).toBe(0);
  return dir;
}

function expectedScenes(dir: string, audience: PrivacyLevel) {
  const data = JSON.parse(readFileSync(join(dir, 'yearbook.json'), 'utf8')) as YearbookData;
  return buildStoryScenes(data, audience);
}

describe('render png / a5 with Playwright Chromium', () => {
  it(
    'renders one real 1080x1920 PNG per data-eligible story scene',
    async () => {
      const dir = await initWorkspace();
      const scenes = expectedScenes(dir, 'self');
      const outDir = join(dir, 'out', 'story-png');
      const res = await executeCli([
        'render', '--format', 'png', '--audience', 'self', '--out', outDir, '--dir', dir, '--json',
      ]);
      expect(res.exitCode, JSON.stringify(res.json)).toBe(EXIT_CODES.OK);
      expect(res.json.files).toHaveLength(scenes.length);
      expect(res.json.files).toEqual(scenes.map((scene) => join('out', 'story-png', `${scene.indexLabel}-${scene.id}.png`)));
      for (const file of res.json.files as string[]) {
        const abs = join(dir, file);
        expect(existsSync(abs), abs).toBe(true);
        const meta = await sharp(abs).metadata();
        expect(meta.format).toBe('png');
        expect(meta.width).toBe(1080);
        expect(meta.height).toBe(1920);
      }
    },
    180_000,
  );

  it(
    'renders a real A5 PDF document',
    async () => {
      const dir = await initWorkspace();
      const scenes = expectedScenes(dir, 'trusted');
      const outFile = join(dir, 'out', 'booklet-a5.pdf');
      const res = await executeCli([
        'render', '--format', 'a5', '--audience', 'trusted', '--out', outFile, '--dir', dir, '--json',
      ]);
      expect(res.exitCode, JSON.stringify(res.json)).toBe(EXIT_CODES.OK);
      expect(existsSync(outFile)).toBe(true);
      const pdf = readFileSync(outFile);
      expect(pdf.subarray(0, 5).toString('ascii')).toBe('%PDF-');
      expect(pdf.byteLength).toBeGreaterThan(20_000);
      const pageCount = (pdf.toString('latin1').match(/\/Type\s*\/Page\b/g) ?? []).length;
      expect(pageCount).toBe(scenes.length);
    },
    180_000,
  );

  it(
    'fails explicitly with install instructions when Chromium executable is missing (never silently skips)',
    () => {
      const dir = makeTempDir();
      const initRes = spawnSync(process.execPath, ['--import', 'tsx', CLI_ENTRY, 'init', '--year', '2026', '--dir', dir, '--json'], {
        cwd: ROOT,
        encoding: 'utf8',
        timeout: 60_000,
      });
      expect(initRes.status).toBe(0);

      const emptyBrowserPath = join(dir, 'empty-browsers');
      mkdirSync(emptyBrowserPath, { recursive: true });
      const outDir = join(dir, 'out', 'should-not-exist');
      const res = spawnSync(
        process.execPath,
        ['--import', 'tsx', CLI_ENTRY, 'render', '--format', 'png', '--out', outDir, '--dir', dir, '--json'],
        {
          cwd: ROOT,
          encoding: 'utf8',
          timeout: 60_000,
          env: { ...process.env, PLAYWRIGHT_BROWSERS_PATH: emptyBrowserPath },
        },
      );
      expect(res.status).toBe(EXIT_CODES.DEPENDENCY);
      const json = JSON.parse(res.stdout);
      expect(json.ok).toBe(false);
      expect(json.error.code).toBe('PLAYWRIGHT_UNAVAILABLE');
      expect(json.error.message).toContain('npx playwright install chromium');
      expect(existsSync(outDir) && readFileSync(join(outDir, '01-cover.png')).length > 0).toBe(false);
      writeFileSync(join(dir, 'marker'), 'kept');
    },
    60_000,
  );
});
