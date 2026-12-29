import { describe, expect, it } from 'vitest';
import { STORY_SCENE_KEYS } from '../src/types/yearbook';
import {
  STORY_VISUALS,
  STORY_VISUAL_LIST,
  STORY_VISUAL_TEXTURES,
  getStoryVisual,
  type StoryVisualSource,
} from '../src/lib/storyVisuals';

const fs = (globalThis as unknown as {
  process: {
    getBuiltinModule: (name: 'node:fs') => {
      existsSync: (path: string) => boolean;
      readFileSync: (path: string) => Uint8Array;
      statSync: (path: string) => { size: number };
    };
  };
}).process.getBuiltinModule('node:fs');
const pathMod = (globalThis as unknown as {
  process: { getBuiltinModule: (name: 'node:path') => { join: (...parts: string[]) => string } };
}).process.getBuiltinModule('node:path');
const processCwd = (globalThis as unknown as { process: { cwd: () => string } }).process.cwd;

const PUBLIC_DIR = pathMod.join(processCwd(), 'public');

function ascii(buf: Uint8Array, start: number, end: number): string {
  return String.fromCharCode(...buf.subarray(start, end));
}

function readU16LE(buf: Uint8Array, offset: number): number {
  return buf[offset] | (buf[offset + 1] << 8);
}

function readU24LE(buf: Uint8Array, offset: number): number {
  return buf[offset] | (buf[offset + 1] << 8) | (buf[offset + 2] << 16);
}

function parseWebpSize(buf: Uint8Array): { width: number; height: number } {
  expect(ascii(buf, 0, 4)).toBe('RIFF');
  expect(ascii(buf, 8, 12)).toBe('WEBP');
  const chunk = ascii(buf, 12, 16);
  if (chunk === 'VP8X') {
    return { width: 1 + readU24LE(buf, 24), height: 1 + readU24LE(buf, 27) };
  }
  if (chunk === 'VP8 ') {
    return { width: readU16LE(buf, 26) & 0x3fff, height: readU16LE(buf, 28) & 0x3fff };
  }
  if (chunk === 'VP8L') {
    const bits = (buf[21] | (buf[22] << 8) | (buf[23] << 16) | (buf[24] << 24)) >>> 0;
    return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
  }
  throw new Error(`未知 WebP chunk: ${chunk}`);
}

function readText(path: string): string {
  const buf = fs.readFileSync(path);
  return new TextDecoder('utf-8').decode(buf);
}

function checkSourceOnDisk(source: StoryVisualSource) {
  expect(source.src.startsWith('/story-visuals/')).toBe(true);
  expect(source.src.endsWith('.webp')).toBe(true);
  expect(source.src).not.toContain('..');
  expect(source.file).toBe(source.src.replace(/^\//, ''));
  expect(source.file.startsWith('story-visuals/')).toBe(true);
  const absPath = pathMod.join(PUBLIC_DIR, source.file);
  expect(fs.existsSync(absPath), `缺少本地文件 ${source.file}`).toBe(true);
  const buf = fs.readFileSync(absPath);
  expect(fs.statSync(absPath).size).toBe(source.bytes);
  expect(buf.length).toBe(source.bytes);
  const dims = parseWebpSize(buf);
  expect(dims).toEqual({ width: source.width, height: source.height });
  return buf.length;
}

describe('storyVisuals 12 屏本地视觉映射', () => {
  it('覆盖固定 12 屏，顺序与 STORY_SCENE_KEYS 一致，可按 key 查询', () => {
    expect(STORY_SCENE_KEYS).toHaveLength(12);
    expect(STORY_VISUAL_LIST).toHaveLength(12);
    expect(Object.keys(STORY_VISUALS).sort()).toEqual([...STORY_SCENE_KEYS].sort());
    STORY_SCENE_KEYS.forEach((key, index) => {
      expect(STORY_VISUALS[key].sceneKey).toBe(key);
      expect(getStoryVisual(key)).toBe(STORY_VISUALS[key]);
      expect(STORY_VISUAL_LIST[index]).toBe(STORY_VISUALS[key]);
      expect(STORY_VISUALS[key].number).toBe(index + 1);
    });
  });

  it('每屏主视觉不重复占位：12 个不同 assetId、24 个不同响应式 WebP、12 条独立 alt', () => {
    const assetIds = new Set(STORY_VISUAL_LIST.map((v) => v.assetId));
    const files = new Set(STORY_VISUAL_LIST.flatMap((v) => [v.desktop.file, v.mobile.file]));
    const alts = new Set(STORY_VISUAL_LIST.map((v) => v.alt));
    expect(assetIds.size).toBe(12);
    expect(files.size).toBe(24);
    expect(alts.size).toBe(12);
    for (const v of STORY_VISUAL_LIST) {
      expect(v.alt.trim().length).toBeGreaterThanOrEqual(8);
      expect(v.desktop.file).not.toBe(v.mobile.file);
    }
  });

  it('全部为本地路径且映射中不出现 http(s) 或外链 URL', () => {
    const serialized = JSON.stringify({ STORY_VISUALS, STORY_VISUAL_TEXTURES });
    expect(serialized).not.toMatch(/https?:\/\//i);
    expect(serialized).not.toMatch(/"\/\//);
    for (const v of STORY_VISUAL_LIST) {
      expect(v.src).toBe(v.desktop.src);
      for (const p of [v.src, v.mobile.src, v.desktop.src]) {
        expect(p.startsWith('/')).toBe(true);
        expect(p).not.toContain('://');
      }
    }
  });

  it('所有桌面与移动 WebP 真实存在、尺寸与元数据一致且体积受控', () => {
    let totalBytes = 0;
    for (const v of STORY_VISUAL_LIST) {
      const desktopBytes = checkSourceOnDisk(v.desktop);
      const mobileBytes = checkSourceOnDisk(v.mobile);
      expect(desktopBytes).toBeLessThan(450 * 1024);
      expect(mobileBytes).toBeLessThan(320 * 1024);
      expect(v.mobile.width).toBeGreaterThanOrEqual(720);
      expect(v.desktop.width).toBeGreaterThanOrEqual(1100);
      expect(Math.max(v.desktop.width, v.desktop.height)).toBeLessThanOrEqual(1800);
      expect(Math.max(v.mobile.width, v.mobile.height)).toBeLessThanOrEqual(1300);
      totalBytes += desktopBytes + mobileBytes;
    }
    expect(totalBytes).toBeLessThan(7 * 1024 * 1024);
  });

  it('授权照片与原创视觉比例合理，kind、credit 与示例标记完整', () => {
    const photos = STORY_VISUAL_LIST.filter((v) => v.kind === 'photo');
    const artworks = STORY_VISUAL_LIST.filter((v) => v.kind === 'artwork');
    expect(photos.length).toBeGreaterThanOrEqual(8);
    expect(artworks.length).toBeGreaterThanOrEqual(3);
    expect(photos.length + artworks.length).toBe(12);

    for (const v of STORY_VISUAL_LIST) {
      expect(v.isExample).toBe(true);
      expect(v.isAiGenerated).toBe(false);
      expect(v.credit.author.trim().length).toBeGreaterThan(0);
      expect(v.credit.license.trim().length).toBeGreaterThan(0);
      expect(v.credit.label).toContain('示例');
      expect(v.layout.caption).toContain('示例');
      if (v.kind === 'photo') {
        expect(v.credit.source).toBe('Pexels');
        expect(v.credit.license).toBe('Pexels License');
        expect(v.credit.sourceRef).toMatch(/^pexels\.com\/photo\/.+-\d+\/$/);
      } else {
        expect(v.credit.source).not.toBe('Pexels');
      }
    }
  });

  it('布局建议字段合法且版式多样，首屏标记为高优先级', () => {
    const modes = new Set<string>();
    for (const v of STORY_VISUAL_LIST) {
      expect(['full-bleed', 'hero', 'split-left', 'split-right', 'framed']).toContain(v.layout.mode);
      expect(['light', 'warm', 'dark']).toContain(v.layout.tone);
      expect(['none', 'dark-gradient', 'light-gradient', 'paper-card']).toContain(v.layout.scrim);
      expect(v.layout.objectPosition).toMatch(/^\d{1,3}% \d{1,3}%$/);
      expect(v.layout.mobileObjectPosition).toMatch(/^\d{1,3}% \d{1,3}%$/);
      modes.add(v.layout.mode);
      if (v.sceneKey === 'cover') {
        expect(v.layout.priority).toBe('high');
      } else {
        expect(v.layout.priority).toBe('low');
      }
    }
    expect(modes.size).toBeGreaterThanOrEqual(4);
  });

  it('提供本地原创纸纹/背景纹理素材', () => {
    expect(STORY_VISUAL_TEXTURES.length).toBeGreaterThanOrEqual(1);
    for (const t of STORY_VISUAL_TEXTURES) {
      expect(t.kind).toBe('texture');
      expect(t.isExample).toBe(true);
      expect(t.alt.length).toBeGreaterThan(4);
      expect(t.credit.license.length).toBeGreaterThan(0);
      checkSourceOnDisk(t);
      expect(t.bytes).toBeLessThan(400 * 1024);
    }
  });

  it('ASSET_LICENSES.md 记录所有摄影师、来源、Pexels 许可与原创/AI回退说明', () => {
    const docPath = pathMod.join(processCwd(), 'ASSET_LICENSES.md');
    expect(fs.existsSync(docPath)).toBe(true);
    const doc = readText(docPath);
    expect(doc).toContain('Pexels License');
    expect(doc).toMatch(/AI|sd-turbo/i);
    for (const v of STORY_VISUAL_LIST) {
      expect(doc, `许可文件缺少作者 ${v.credit.author}`).toContain(v.credit.author);
      if (v.kind === 'photo') {
        expect(doc).toContain(v.credit.sourceRef);
        expect(doc).toContain(`https://${v.credit.sourceRef}`);
      }
    }
  });
});
