import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createEmptyYearbook } from '../../src/data/empty';
import { createFictionalSampleYearbook } from '../../src/data/sample';
import { STORY_VISUALS } from '../../src/lib/storyVisuals';
import { STORY_SCENE_KEYS, type StorySceneKey, type YearbookData } from '../../src/types/yearbook';
import StoryView from '../../src/components/story/StoryView';
import {
  STORY_SCENE_LAYOUTS,
  resolveStoryAssetUrl,
} from '../../src/components/story/storyEditorial';

const fs = (globalThis as unknown as {
  process: { getBuiltinModule: (name: string) => { readFileSync: (path: URL, encoding: string) => string } };
}).process.getBuiltinModule('node:fs');
const stylesCss = fs.readFileSync(new URL('../../src/styles.css', import.meta.url), 'utf8');
const baseCss = getBaseScope(stylesCss);

const noop = () => undefined;
const PNG_COVER = 'data:image/png;base64,iVBORw0KGgo=';
const PNG_FOOT = 'data:image/jpeg;base64,/9j/4AAQ';
const PNG_MEMORY = 'data:image/png;base64,AAAA';
const MOBILE_BREAKPOINT = '(max-width: 760px)';

function renderStory(data: YearbookData): string {
  return renderToStaticMarkup(
    <StoryView data={data} onDispatch={noop} onOpenWorkbench={noop} onQuickSave={noop} />,
  );
}

function getSections(html: string): string[] {
  return html.match(/<section[^>]*class="story-scene[^"]*"[\s\S]*?<\/section>/g) ?? [];
}

function getImgTags(html: string): string[] {
  return html.match(/<img\b[^>]*>/g) ?? [];
}

function getMainFigure(section: string): string {
  return section.match(/<figure\b[^>]*story-photo-figure[^>]*>[\s\S]*?<\/figure>/)?.[0] ?? '';
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function getMediaScope(css: string, query: string): string {
  const re = new RegExp(`@media\\s+${escapeRegExp(query)}\\s*\\{`, 'g');
  const parts: string[] = [];
  for (const match of css.matchAll(re)) {
    const open = (match.index ?? 0) + match[0].length - 1;
    let depth = 0;
    for (let i = open; i < css.length; i += 1) {
      if (css[i] === '{') depth += 1;
      if (css[i] === '}') {
        depth -= 1;
        if (depth === 0) {
          parts.push(css.slice(open + 1, i));
          break;
        }
      }
    }
  }
  expect(parts.length, `expected at least one @media ${query} block`).toBeGreaterThan(0);
  return parts.join('\n');
}

function getBaseScope(css: string): string {
  let out = '';
  let i = 0;
  while (i < css.length) {
    if (css.slice(i).match(/^@(media|keyframes)\b/)) {
      const open = css.indexOf('{', i);
      let depth = 0;
      i = open;
      for (; i < css.length; i += 1) {
        if (css[i] === '{') depth += 1;
        if (css[i] === '}') {
          depth -= 1;
          if (depth === 0) { i += 1; break; }
        }
      }
      continue;
    }
    out += css[i];
    i += 1;
  }
  return out;
}

// 仅解析 CSS 声明规则（同名选择器按出现顺序合并属性），不代表浏览器计算样式或实测像素。
function getRuleDecls(scopeCss: string, selector: string): Record<string, string> {
  const re = new RegExp(`(?:^|\\n)\\s*${escapeRegExp(selector)}\\s*\\{([^}]*)\\}`, 'g');
  const matches = [...scopeCss.matchAll(re)];
  expect(matches.length, `missing CSS rule for selector ${selector}`).toBeGreaterThan(0);
  const decls: Record<string, string> = {};
  for (const match of matches) {
    for (const rawDecl of match[1].split(';')) {
      const colon = rawDecl.indexOf(':');
      if (colon > 0) decls[rawDecl.slice(0, colon).trim()] = rawDecl.slice(colon + 1).trim();
    }
  }
  return decls;
}

function frTracks(gridTemplateColumns: string): number[] {
  return [...gridTemplateColumns.matchAll(/(\d+(?:\.\d+)?)fr/g)].map((m) => Number(m[1]));
}

function dvhHeight(decls: Record<string, string>): number {
  const match = decls.height?.match(/min\((\d+(?:\.\d+)?)dvh,\s*\d+px\)/);
  expect(match, `expected min(<dvh>, <px>) height, got ${decls.height}`).not.toBeNull();
  return Number(match?.[1] ?? 0);
}

function pxValue(raw: string | undefined): number {
  const match = raw?.match(/^(-?\d+(?:\.\d+)?)px$/);
  expect(match, `expected px value, got ${raw}`).not.toBeNull();
  return Number(match?.[1] ?? 0);
}

function paddingEdgesPx(decls: Record<string, string>): { top: number; right: number } {
  const parts = (decls.padding ?? '').trim().split(/\s+/).filter(Boolean);
  return {
    top: pxValue(decls['padding-top'] ?? parts[0]),
    right: pxValue(decls['padding-right'] ?? (parts.length >= 2 ? parts[1] : parts[0])),
  };
}

describe('image-led 12-scene editorial story', () => {
  it('renders a default local responsive WebP picture, explicit size, alt and visible non-user label on all 12 demo screens', () => {
    const data = createFictionalSampleYearbook();
    const sections = getSections(renderStory(data));
    expect(sections).toHaveLength(12);

    STORY_SCENE_KEYS.forEach((key: StorySceneKey, index: number) => {
      const visual = STORY_VISUALS[key];
      const section = sections[index];
      const figure = getMainFigure(section);

      expect(figure, `${key} main figure`).toContain('<picture');
      expect(figure).toContain(`src="${visual.desktop.src}"`);
      expect(figure).toContain(`srcSet="${visual.mobile.src}"`);
      expect(figure).toContain('media="(max-width: 760px)"');
      expect(figure).not.toContain('719px');
      expect(figure).toContain(`width="${visual.desktop.width}"`);
      expect(figure).toContain(`height="${visual.desktop.height}"`);
      expect(figure).toContain(`alt="${visual.alt}"`);

      const badge = figure.match(/<span class="story-visual-badge[^"]*"[^>]*>([^<]+)<\/span>/)?.[1] ?? '';
      expect(badge, `${key} demo badge`).toContain('示例配图');
      expect(figure).not.toContain('本人照片');
      expect(section).not.toContain('https://');
      expect(section).not.toContain('http://');
    });
  });

  it('labels non-user default visuals as 意象图 (not 示例配图, never 本人照片) for real users without photos', () => {
    const data = createEmptyYearbook(2026);
    data.isFictionalDemo = false;
    const sections = getSections(renderStory(data));
    expect(sections).toHaveLength(12);

    for (let i = 0; i < sections.length; i += 1) {
      const figure = getMainFigure(sections[i]);
      const badge = figure.match(/<span class="story-visual-badge[^"]*"[^>]*>([^<]+)<\/span>/)?.[1] ?? '';
      expect(badge).toBe('意象图');
      expect(figure).not.toContain('示例配图');
      expect(figure).not.toContain('本人照片');
      expect(figure).toContain('<picture');
    }
  });

  it('prioritizes user photos in the three existing slots while keeping default visuals elsewhere', () => {
    const data = createFictionalSampleYearbook();
    data.storyPhotos = [
      { id: 'p1', src: PNG_COVER, sceneId: 'cover', caption: '我家窗台' },
      { id: 'p2', src: PNG_FOOT, sceneId: 'footprint' },
      { id: 'p3', src: PNG_MEMORY, sceneId: 'memory' },
    ];
    const html = renderStory(data);
    const sections = getSections(html);
    const slotSrcByKey: Partial<Record<StorySceneKey, string>> = {
      cover: PNG_COVER,
      footprint: PNG_FOOT,
      memory: PNG_MEMORY,
    };

    STORY_SCENE_KEYS.forEach((key, index) => {
      const figure = getMainFigure(sections[index]);
      const userSrc = slotSrcByKey[key];
      if (userSrc) {
        expect(figure).toContain(`src="${userSrc}"`);
        expect(figure).not.toContain('<picture');
        expect(figure).not.toContain(STORY_VISUALS[key].desktop.src);
        expect(figure).not.toContain('story-visual-badge');
      } else {
        expect(figure).toContain('<picture');
        expect(figure).toContain(STORY_VISUALS[key].desktop.src);
      }
    });

    expect(getMainFigure(sections[0])).toContain('我家窗台');
    expect(html).toContain('照片 3/3');
  });

  it('loads only the first screen image eager with fetchpriority=high and every other image lazy', () => {
    for (const useUserCover of [false, true]) {
      const data = createFictionalSampleYearbook();
      if (useUserCover) {
        data.storyPhotos = [{ id: 'c1', src: PNG_COVER, sceneId: 'cover' }];
      }
      const sections = getSections(renderStory(data));
      const firstMainImg = getMainFigure(sections[0]).match(/<img\b[^>]*>/)?.[0] ?? '';
      expect(firstMainImg).toMatch(/loading="eager"/);
      expect(firstMainImg).toMatch(/fetchpriority="high"/i);
      expect(firstMainImg).not.toMatch(/loading="lazy"/);

      for (const section of sections.slice(1)) {
        const imgs = getImgTags(section);
        expect(imgs.length).toBeGreaterThan(0);
        for (const tag of imgs) {
          expect(tag).toContain('loading="lazy"');
          expect(tag).not.toMatch(/fetchpriority="high"/i);
        }
      }
    }
  });

  it('uses 12 distinct editorial layout classes and exact 11-thumb signature wall structure', () => {
    const expectedLayouts = [
      'cover-fullbleed',
      'hero-ticket',
      'split-left',
      'night-immersive',
      'triptych-collage',
      'footprint-route',
      'object-stage',
      'weave-frame',
      'before-after',
      'project-index',
      'polaroid-wide',
      'memory-wall',
    ];
    expect([...STORY_SCENE_LAYOUTS]).toEqual(expectedLayouts);
    expect(new Set(STORY_SCENE_LAYOUTS).size).toBe(12);

    const sections = getSections(renderStory(createFictionalSampleYearbook()));
    expectedLayouts.forEach((layout, index) => {
      expect(sections[index]).toContain(`story-layout-${layout}`);
    });

    expect(sections[0]).toContain('story-cover-stage');
    expect(sections[1]).toContain('story-ticket-stub');
    expect(sections[3]).toContain('story-scene-dark');
    expect((sections[4].match(/class="[^"]*\bstory-triptych-pane\b/g) ?? []).length).toBe(3);
    expect(sections[5]).toContain('story-city-group');
    expect(sections[5]).toContain('story-route-map');
    expect(sections[6]).toContain('story-object-stage');
    expect(sections[7]).toContain('story-weave-frame');
    expect((sections[8].match(/class="story-compare-pane /g) ?? []).length).toBe(2);
    expect(sections[9]).toContain('story-project-tags');
    expect(sections[10]).toContain('story-polaroid-frame');
    expect((sections[11].match(/class="story-wall-thumb"/g) ?? []).length).toBe(11);
  });

  it('signature wall renders exactly 11 lazy thumbnails, reusing user photos where present', () => {
    const data = createFictionalSampleYearbook();
    data.storyPhotos = [
      { id: 'c1', src: PNG_COVER, sceneId: 'cover' },
      { id: 'm1', src: PNG_MEMORY, sceneId: 'memory' },
    ];
    const section12 = getSections(renderStory(data))[11];
    const wallHtml = section12.match(/<div class="story-memory-wall"[^>]*>[\s\S]*?<\/div>/)?.[0] ?? '';
    const wallImgs = getImgTags(wallHtml);
    expect(wallImgs).toHaveLength(11);
    expect(wallImgs.filter((t) => t.includes(PNG_COVER))).toHaveLength(1);
    expect(wallImgs.filter((t) => t.includes(PNG_MEMORY))).toHaveLength(1);
    expect(wallImgs.filter((t) => t.includes('/story-visuals/'))).toHaveLength(9);
    for (const tag of wallImgs) expect(tag).toContain('loading="lazy"');
  });

  it('full-bleed stage is a direct child of positioned section (not inner container) with full-width CSS box rules', () => {
    const sections = getSections(renderStory(createFictionalSampleYearbook()));
    for (const index of [0, 3]) {
      const section = sections[index];
      const innerIdx = section.indexOf('<div class="story-scene-inner">');
      const stageIdx = section.indexOf('story-cover-stage');
      expect(stageIdx).toBeGreaterThan(0);
      expect(innerIdx).toBeGreaterThan(stageIdx);
      expect(section.slice(0, innerIdx)).toMatch(/^<section[^>]*>\s*<figure class="[^"]*\bstory-cover-stage\b/);
    }

    expect(getRuleDecls(baseCss, '.story-scene').position).toBe('relative');
    const stageDecls = getRuleDecls(baseCss, '.story-cover-stage');
    expect(stageDecls.position).toBe('absolute');
    expect(stageDecls.inset).toBe('0');
    expect(stageDecls.width).toBe('100%');
    expect(stageDecls.maxWidth ?? stageDecls['max-width']).toBe('none');
    expect(getRuleDecls(baseCss, '.story-cover-stage > .story-figure-stage').position).toBe('absolute');
  });

  it('positions full-bleed caption overlay below the top tags row on desktop and mobile', () => {
    const data = createFictionalSampleYearbook();
    data.storyOverrides = [
      { sceneId: 'cover', text: '封面本人改写文案' },
      { sceneId: 'night', text: '那晚本人改写文案' },
    ];
    const sections = getSections(renderStory(data));

    for (const index of [0, 3]) {
      const section = sections[index];
      expect(section).toContain('story-edited-tag');
      expect(section).toContain('本人改写');
      const captionIdx = section.indexOf('story-visual-caption-overlay');
      const innerIdx = section.indexOf('<div class="story-scene-inner">');
      expect(captionIdx).toBeGreaterThan(0);
      expect(captionIdx).toBeLessThan(innerIdx);
    }

    const baseOverlay = getRuleDecls(baseCss, '.story-visual-caption-overlay');
    expect(baseOverlay.position).toBe('absolute');
    expect(baseOverlay.bottom).toBe('auto');
    for (const scope of [baseCss, getMediaScope(stylesCss, MOBILE_BREAKPOINT)]) {
      const pad = paddingEdgesPx(getRuleDecls(scope, '.story-scene'));
      const overlay = { ...baseOverlay, ...getRuleDecls(scope, '.story-visual-caption-overlay') };
      expect(overlay.left).toBe('auto');
      expect(pxValue(overlay.right)).toBe(pad.right);
      expect(pxValue(overlay.top)).toBeGreaterThanOrEqual(pad.top + 28 + 8);
    }
  });

  it('unifies picture source, single-column grid and mobile object-position media breakpoints at 760px', () => {
    expect(stylesCss).not.toContain('(max-width: 719px)');
    const mobileScope = getMediaScope(stylesCss, MOBILE_BREAKPOINT);
    const mobileImgDecls = getRuleDecls(mobileScope, '.story-visual-img');
    expect(mobileImgDecls['object-position']).toMatch(/^var\(--story-mobile-object-position,/);

    const desktopImgDecls = getRuleDecls(baseCss, '.story-visual-img');
    expect(desktopImgDecls['object-position']).toContain('--story-object-position');
    expect(desktopImgDecls['max-width']).toBe('100%');
    expect(desktopImgDecls['object-fit']).toBe('cover');

    const mobileGridDecls = getRuleDecls(mobileScope, '.story-scene .story-layout-grid');
    expect(frTracks(mobileGridDecls['grid-template-columns'])).toEqual([1]);

    const mobileObjectStageFigure = getRuleDecls(mobileScope, '.story-layout-grid-object-stage .story-object-stage');
    expect(mobileObjectStageFigure['grid-column']).toBe('1');
    expect(mobileObjectStageFigure['grid-row']).toBe('auto');
    const mobileObjectStageBody = getRuleDecls(mobileScope, '.story-layout-grid-object-stage .story-scene-body');
    expect(mobileObjectStageBody['grid-column']).toBe('1');
    expect(mobileObjectStageBody['grid-row']).toBe('auto');
  });

  it('places ticket stub inside the image stage above figcaption with non-negative offsets and no overflow-hidden masking', () => {
    const section2 = getSections(renderStory(createFictionalSampleYearbook()))[1];
    const figure = getMainFigure(section2);
    const stageMatch = figure.match(/<div class="story-figure-stage">([\s\S]*?)<\/div>/);
    expect(stageMatch, 'figure must have an image-only .story-figure-stage box').not.toBeNull();
    expect(stageMatch?.[1]).toContain('story-ticket-stub');
    expect(figure.indexOf('story-ticket-stub')).toBeLessThan(figure.indexOf('<figcaption'));

    expect(getRuleDecls(baseCss, '.story-picture').overflow ?? '').not.toBe('hidden');
    for (const scope of [baseCss, getMediaScope(stylesCss, MOBILE_BREAKPOINT)]) {
      expect(getRuleDecls(scope, '.story-scene').overflow ?? '').not.toBe('hidden');
    }
    expect(getRuleDecls(baseCss, '.story-figure-stage').position).toBe('relative');

    const desktopTicket = getRuleDecls(baseCss, '.story-ticket-stub');
    expect(pxValue(desktopTicket.right)).toBeGreaterThanOrEqual(0);
    expect(pxValue(desktopTicket.bottom)).toBeGreaterThanOrEqual(0);

    const mobileTicket = getRuleDecls(getMediaScope(stylesCss, MOBILE_BREAKPOINT), '.story-ticket-stub');
    expect(pxValue(mobileTicket.right)).toBeGreaterThanOrEqual(0);
    expect(pxValue(mobileTicket.bottom)).toBeGreaterThanOrEqual(0);
    expect(pxValue(mobileTicket.width)).toBeLessThanOrEqual(120);
  });

  it('declares image-dominant CSS track and height proportions (rule unit test, not live browser pixel measurement)', () => {
    const sideBySide: Array<{ grid: string; heightSelector: string; imageColumn: 0 | 1 }> = [
      { grid: 'split-left', heightSelector: '.story-layout-grid-split-left .story-visual-figure', imageColumn: 0 },
      { grid: 'object-stage', heightSelector: '.story-layout-grid-object-stage .story-object-stage', imageColumn: 1 },
      { grid: 'weave-frame', heightSelector: '.story-weave-figure', imageColumn: 0 },
      { grid: 'project-index', heightSelector: '.story-project-visual .story-visual-figure', imageColumn: 0 },
    ];

    for (const item of sideBySide) {
      const gridDecls = getRuleDecls(baseCss, `.story-layout-grid-${item.grid}`);
      const tracks = frTracks(gridDecls['grid-template-columns']);
      expect(tracks, `${item.grid} two tracks`).toHaveLength(2);
      const imageShare = tracks[item.imageColumn] / (tracks[0] + tracks[1]);
      const heightDvh = dvhHeight(getRuleDecls(baseCss, item.heightSelector));
      expect(imageShare, `${item.grid} image track share`).toBeGreaterThanOrEqual(0.72);
      expect(imageShare * (heightDvh / 100), `${item.grid} declared track×height share`).toBeGreaterThanOrEqual(0.52);
    }
    expect(getRuleDecls(baseCss, '.story-layout-grid-object-stage .story-object-stage')['grid-column']).toBe('2');

    for (const banner of [
      { grid: '.story-layout-grid-hero-ticket', image: '.story-layout-grid-hero-ticket .story-visual-figure' },
      { grid: '.story-layout-grid-triptych-collage', image: '.story-triptych-group' },
      { grid: '.story-layout-grid-before-after', image: '.story-compare-grid' },
    ]) {
      expect(frTracks(getRuleDecls(baseCss, banner.grid)['grid-template-columns'])).toEqual([1]);
      expect(dvhHeight(getRuleDecls(baseCss, banner.image))).toBeGreaterThanOrEqual(52);
    }

    expect(stylesCss).toContain('prefers-reduced-motion: reduce');
    expect(stylesCss).toContain('scroll-snap-type: y proximity');
    expect(stylesCss).not.toContain('@import');
  });

  it('joins local visual paths with Vite BASE_URL safely', () => {
    expect(resolveStoryAssetUrl('/story-visuals/a.webp', '/')).toBe('/story-visuals/a.webp');
    expect(resolveStoryAssetUrl('/story-visuals/a.webp', '/yearbook/')).toBe('/yearbook/story-visuals/a.webp');
    expect(resolveStoryAssetUrl('/story-visuals/a.webp', '/yearbook')).toBe('/yearbook/story-visuals/a.webp');
    expect(resolveStoryAssetUrl('story-visuals/a.webp', '/base/')).toBe('/base/story-visuals/a.webp');
    expect(resolveStoryAssetUrl('/story-visuals/a.webp', import.meta.env.BASE_URL)).toBe(resolveStoryAssetUrl('/story-visuals/a.webp'));
  });

  it('preserves rewrite, scroll navigation, photo panel, workbench links and avoids nested sections', () => {
    const html = renderStory(createFictionalSampleYearbook());
    expect((html.match(/改写这一句/g) ?? []).length).toBe(12);
    expect((html.match(/aria-label="跳到第 \d+ 屏：/g) ?? []).length).toBe(12);
    expect(html).toContain('aria-controls="story-photo-panel"');
    expect(html).toContain('数据 / 编辑工作台');
    expect(html).toContain('id="story-jump-select"');
    expect(html).toContain('data-scene-key="signature"');
    for (const section of getSections(html)) {
      expect(section.match(/<section\b/g)).toHaveLength(1);
      expect((section.match(/<p class="story-supplement"/g) ?? []).length).toBeLessThanOrEqual(1);
    }
  });
});
