import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { EXIT_CODES } from '../scripts/cli/exitCodes';
import { buildAgentGuide } from '../scripts/cli/guide';
import { STORY_VISUAL_TEXTURES } from '../src/lib/storyVisuals';

const root = path.resolve(__dirname, '..');
const read = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8');

describe('documentation and asset scripts static checks', () => {
  const readme = read('README.md');

  it('README documents the complete Agent CLI command set, flags and safety rules', () => {
    for (const command of [
      'init',
      'agent-guide',
      'import',
      'inspect',
      'story set',
      'story reset',
      'photo add',
      'validate',
      'render',
      'serve',
    ]) {
      expect(readme, `README missing command npm run yearbook -- ${command}`).toContain(`npm run yearbook -- ${command}`);
    }
    for (const token of [
      '--json',
      '--audience',
      '--out',
      '--scene',
      '--type',
      '--port',
      '20.19',
      'Sharp',
      'Chromium',
      'npx playwright install chromium',
      '127.0.0.1',
      'JSON_AUDIENCE_RESTRICTED',
      'UNSAFE_OUT_PATH',
      'PHOTO_LIMIT',
      'PLAYWRIGHT_UNAVAILABLE',
      'SHARP_UNAVAILABLE',
      'serve --help',
      'ASSET_LICENSES.md',
    ]) {
      expect(readme, `README missing ${token}`).toContain(token);
    }
  });

  it('README documents every stable exit code from exitCodes.ts', () => {
    for (const [name, code] of Object.entries(EXIT_CODES)) {
      expect(readme, `README missing exit code ${name}=${code}`).toMatch(new RegExp(`\\|\\s*\`?${code}\`?\\s*\\|`));
    }
    expect(readme).toMatch(/JSON[^\n]*self[^\n]*完整备份|完整[^\n]*备份[^\n]*只允许[^\n]*self/);
  });

  it('README documents image-led visuals, example/mood labels and non-real-experience disclaimer', () => {
    for (const token of ['示例配图', '意象图', '本人照片', 'Pexels', 'story-visuals', 'data:image/webp;base64,']) {
      expect(readme).toContain(token);
    }
    expect(readme).toContain('不是用户本人实拍');
    expect(readme).toContain('真实经历');
  });

  it('README in-page heading anchors all resolve', () => {
    const slugify = (text: string): string =>
      text
        .trim()
        .toLowerCase()
        .replace(/<[^>]+>/g, '')
        .replace(/[`*_~]/g, '')
        .replace(/[^\p{L}\p{N}\s_-]/gu, '')
        .replace(/\s+/g, '-');
    const slugs = new Set<string>();
    for (const line of readme.split(/\r?\n/)) {
      const match = line.match(/^#{1,6}\s+(.*)$/);
      if (!match) continue;
      const base = slugify(match[1]);
      let slug = base;
      let suffix = 1;
      while (slugs.has(slug)) slug = `${base}-${suffix++}`;
      slugs.add(slug);
    }
    const missing: string[] = [];
    for (const match of readme.matchAll(/\]\(#([^)]+)\)/g)) {
      const target = decodeURIComponent(match[1]).toLowerCase();
      if (!slugs.has(target)) missing.push(target);
    }
    expect(missing).toEqual([]);
  });

  it('README relative file links point to existing files in the repository', () => {
    const linkPattern = /\[[^\]]*\]\(([^)\s]+)\)/g;
    const missing: string[] = [];
    for (const match of readme.matchAll(linkPattern)) {
      const target = match[1].replace(/^<|>$/g, '');
      if (/^(https?:|mailto:|#)/i.test(target)) continue;
      const filePart = decodeURIComponent(target.split('#')[0]);
      if (!filePart) continue;
      if (!fs.existsSync(path.resolve(root, filePart))) missing.push(filePart);
    }
    expect(missing).toEqual([]);
  });

  it('ASSET_LICENSES.md states 9 Pexels photos, Pillow artwork, failed diffusion attempt and honest paper texture note', () => {
    const licenses = read('ASSET_LICENSES.md');
    expect(licenses).toContain('9 张 Pexels');
    expect(licenses).toContain('Pillow');
    expect(licenses).toContain('Pexels License');
    expect(licenses).toContain('CC0 1.0');
    expect(licenses).toContain('sd-turbo');
    expect(licenses).toContain('未产出任何扩散模型图片');
    expect(licenses).toContain('isAiGenerated');
    expect(licenses).toContain('不代表用户本人的真实经历');
    expect(licenses).toMatch(/纤维[^。\n]*未做[^。\n]*环绕|纤维[^。\n]*接缝/);
  });

  it('paper texture label avoids overpromising seamless tiling', () => {
    for (const t of STORY_VISUAL_TEXTURES) {
      expect(t.credit.label).not.toContain('可平铺');
    }
  });

  it('.gitignore covers asset cache, local model caches and sample CLI work dir', () => {
    const gitignore = read('.gitignore');
    const lines = gitignore.split(/\r?\n/).map((l) => l.trim());
    for (const entry of ['.asset-cache/', '.cache/', '.hf-cache/', '.model-cache/', 'local-models/', 'work/']) {
      expect(lines, `.gitignore missing ${entry}`).toContain(entry);
    }
  });

  it('asset generator scripts pin LF newlines and document Pillow version requirements', () => {
    const inlineScript = read('scripts/generate-story-inline-visuals.py');
    expect(inlineScript).toContain("newline='\\n'");
    expect(inlineScript).toContain('Pillow >= 9.1');
    expect(inlineScript).toContain('Pillow 12.0.0');
    for (const rel of ['scripts/generate-story-art.py', 'scripts/process-story-photos.py']) {
      const text = read(rel);
      expect(text).toContain('Pillow >= 9.1');
      expect(text).toContain("newline='\\n'");
    }
  });

  it('agent prompt and generated agent-guide stay honest about visuals and match CLI contracts', () => {
    const prompt = read('public/agent-yearbook-prompt.md');
    expect(prompt.length).toBeLessThan(5000);
    for (const token of ['示例配图', '意象图', '不是本人实拍', '本人照片', '真实经历']) {
      expect(prompt).toContain(token);
    }
    const guide = buildAgentGuide();
    for (const token of [
      'npm run yearbook -- init',
      'npm run yearbook -- agent-guide',
      'npm run yearbook -- import',
      'npm run yearbook -- inspect',
      'npm run yearbook -- story set',
      'npm run yearbook -- story reset',
      'npm run yearbook -- photo add',
      'npm run yearbook -- validate',
      'npm run yearbook -- render',
      'npm run yearbook -- serve',
      'JSON_AUDIENCE_RESTRICTED',
      'UNSAFE_OUT_PATH',
      '127.0.0.1',
      '示例配图',
      '意象图',
    ]) {
      expect(guide, `guide missing ${token}`).toContain(token);
    }
  });
});
