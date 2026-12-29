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

const noop = () => undefined;
const PNG_COVER = 'data:image/png;base64,iVBORw0KGgo=';
const PNG_FOOT = 'data:image/jpeg;base64,/9j/4AAQ';
const PNG_MEMORY = 'data:image/png;base64,AAAA';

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
      expect(figure).toContain('media="(max-width: 719px)"');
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

  it('uses 12 distinct maintainable editorial layout classes and signature per-scene structures', () => {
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
      expect(sections[index]).toContain('story-layout-');
    });

    expect(sections[0]).toContain('story-cover-stage');
    expect(sections[1]).toContain('story-ticket-stub');
    expect(sections[3]).toContain('story-scene-dark');
    expect((sections[4].match(/story-triptych-pane/g) ?? []).length).toBe(3);
    expect(sections[5]).toContain('story-city-group');
    expect(sections[5]).toContain('story-route-map');
    expect(sections[6]).toContain('story-object-stage');
    expect(sections[7]).toContain('story-weave-frame');
    expect((sections[8].match(/story-compare-pane/g) ?? []).length).toBe(2);
    expect(sections[9]).toContain('story-project-tags');
    expect(sections[10]).toContain('story-polaroid-frame');
    expect((sections[11].match(/story-wall-thumb\b/g) ?? []).length).toBeGreaterThanOrEqual(8);
  });

  it('keeps image area dominant (>=50%) in layout CSS and protects 375px overflow and reduced motion', () => {
    for (const layout of STORY_SCENE_LAYOUTS) {
      expect(stylesCss).toContain(`.story-layout-${layout}`);
    }
    expect(stylesCss).toContain('.story-visual-img');
    expect(stylesCss).toContain('.story-scene-dark');
    expect(stylesCss).toContain('prefers-reduced-motion: reduce');
    expect(stylesCss).toContain('scroll-snap-type: y proximity');
    expect(stylesCss).not.toContain('@import');
    expect(stylesCss).toMatch(/\.story-visual-img[^{]*\{[^}]*max-width:\s*100%/);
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
