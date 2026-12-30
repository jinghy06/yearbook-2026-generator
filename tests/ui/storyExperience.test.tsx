import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import storyViewSource from '../../src/components/story/StoryView.tsx?raw';
import useStoryScrollSource from '../../src/hooks/useStoryScroll.ts?raw';
import { createEmptyYearbook } from '../../src/data/empty';
import { createFictionalSampleYearbook } from '../../src/data/sample';
import { exportProjectJson } from '../../src/lib/export';
import { importYearbookJson, isSafeStoryPhotoSrc, validateYearbookData } from '../../src/lib/import';
import { buildStoryScenes } from '../../src/lib/story';
import { renderStoryHtml } from '../../src/lib/storyExport';
import { STORY_SCENE_KEYS } from '../../src/types/yearbook';
import {
  applyStoryOverride,
  createInitialStudioState,
  sanitizeStoryPhotos,
  studioReducer,
  type StudioAction,
} from '../../src/hooks/studioState';
import {
  computeContainerScrollTop,
  pickDominantSceneIndex,
  resolveSnapTargetIndex,
  supportsScrollSnapChange,
} from '../../src/hooks/useStoryScroll';
import StoryView, { pickStorySupplement } from '../../src/components/story/StoryView';
import { StoryOverrideEditor } from '../../src/components/story/StoryOverrideEditor';
import ExportCenter from '../../src/components/ExportCenter';
import {
  STORY_PHOTO_MAX_SOURCE_BYTES,
  computeStoryPhotoDimensions,
  reencodeStoryPhoto,
  removeSlotPhoto,
  upsertSlotPhoto,
} from '../../src/components/story/storyPhotos';
import { getStudioCards } from '../../src/hooks/studioState';
import { generateStoryCards } from '../../src/lib/cards';

const fs = (globalThis as unknown as { process: { getBuiltinModule: (name: string) => { readFileSync: (path: URL, encoding: string) => string } } }).process.getBuiltinModule('node:fs');
const stylesCss = fs.readFileSync(new URL('../../src/styles.css', import.meta.url), 'utf8');

const noop = () => undefined;
const noopDispatch = (_action: StudioAction) => undefined;
const PNG_SRC = 'data:image/png;base64,iVBORw0KGgo=';

function renderStory(data = createFictionalSampleYearbook()): string {
  return renderToStaticMarkup(
    <StoryView
      data={data}
      onDispatch={noopDispatch}
      onOpenWorkbench={noop}
      onQuickSave={noop}
    />,
  );
}

describe('story default view state and workbench switching', () => {
  it('routes demo, blank creation and JSON import to story view, with workbench as secondary toggle', () => {
    let state = createInitialStudioState();
    expect(state.entered).toBe(false);
    expect(state.viewMode).toBe('story');

    state = studioReducer(state, { type: 'enter-demo' });
    expect(state.entered && state.viewMode === 'story').toBe(true);

    state = studioReducer(state, { type: 'back-to-landing' });
    state = studioReducer(state, { type: 'enter-blank', year: 2025 });
    expect(state.viewMode).toBe('story');
    expect(state.section).toBe('data');

    state = studioReducer(state, { type: 'open-workbench', section: 'manual' });
    expect(state.viewMode).toBe('workbench');
    expect(state.section).toBe('manual');
    state = studioReducer(state, { type: 'return-to-story' });
    expect(state.viewMode).toBe('story');

    const imported = createFictionalSampleYearbook();
    state = studioReducer(state, { type: 'request-replace', label: '导入', nextData: imported });
    expect(state.viewMode).toBe('story');

    const dirtyState = { ...state, dirty: true };
    const pending = studioReducer(dirtyState, {
      type: 'request-replace',
      label: '确认导入',
      nextData: createEmptyYearbook(2024),
      section: 'data',
    });
    expect(pending.pendingReplacement?.viewMode).toBe('story');
    const confirmed = studioReducer(pending, { type: 'confirm-replace' });
    expect(confirmed.entered && confirmed.viewMode === 'story').toBe(true);
    expect(confirmed.section).toBe('data');
  });
});

describe('StoryView 12-screen structure, restraint and copy order', () => {
  it('renders the fixed 12 scenes in canonical order with one headline and at most one supplement each', () => {
    const data = createFictionalSampleYearbook();
    data.storyOverrides = [{ sceneId: 'ritual', text: '早上那杯热的，是我给自己的停顿。' }];
    data.storyPhotos = [{ id: 'p-cover', src: PNG_SRC, sceneId: 'cover', caption: '窗台' }];
    const html = renderStory(data);

    const sections = html.match(/<section[^>]*class="story-scene[^"]*"[\s\S]*?<\/section>/g) ?? [];
    expect(sections).toHaveLength(12);
    const keys = [...html.matchAll(/data-scene-key="([^"]+)"/g)].map((m) => m[1]);
    expect(keys).toEqual([...STORY_SCENE_KEYS]);

    for (const section of sections) {
      const headings = section.match(/<h[12][^>]*class="story-headline"/g) ?? [];
      const supplements = section.match(/<p class="story-supplement"/g) ?? [];
      expect(headings).toHaveLength(1);
      expect(supplements.length).toBeLessThanOrEqual(1);
      expect(section).not.toContain('degraded_cases');
      expect(section).not.toContain('compact 次数');
      expect(section).not.toContain('时刻口径');
    }

    expect(html).toContain('早上那杯热的，是我给自己的停顿。');
    expect(html).toContain('src="' + PNG_SRC + '"');
    expect(html).toContain('01 / 12');
    expect(html).toContain('aria-live="polite"');
    expect(html).toContain('role="status"');
    expect(html).toContain('跳到第 1 屏：封面');
    expect(html).toContain('跳到第 12 屏：署名');
    expect(html).toContain('id="story-jump-select"');
    expect((html.match(/aria-label="跳到第 \d+ 屏：/g) ?? [])).toHaveLength(12);
    expect(html).not.toMatch(/https?:\/\//i);
    expect(html).not.toContain('dangerouslySetInnerHTML');
  });

  it('shows the exact cover line, one first-screen scroll cue, clean kickers and accessible labels', () => {
    const html = renderStory();
    const sections = html.match(/<section[^>]*class="story-scene[^"]*"[\s\S]*?<\/section>/g) ?? [];
    expect(sections).toHaveLength(12);
    expect(sections[0]).toContain('你的2026，藏在一些小事里。');
    expect(sections[0]).toContain('上滑，慢慢翻');
    expect((html.match(/上滑，慢慢翻/g) ?? [])).toHaveLength(1);
    for (const section of sections.slice(1)) {
      expect(section).not.toContain('story-scroll-cue');
      expect(section).not.toContain('上滑');
      expect(section).not.toContain('继续上滑');
    }
    expect(html).not.toContain('继续上滑');
    expect(html).not.toContain('NO.');
    for (const section of sections) {
      const kicker = section.match(/<span class="story-scene-kicker">([^<]*)<\/span>/)?.[1] ?? '';
      expect(kicker).toMatch(/^(封面|年初|日常仪式|那晚|普通一天|足迹|物品|Agent委托|翻车救场|留下与放下|私人记忆|署名)$/);
      expect(section).not.toMatch(/非刚需|明确批准|可验证|compact|人类轮次/);
      expect(section).toContain('sr-only');
    }
    expect(html).toContain('aria-label="跳到第 1 屏：封面"');
    expect(html).toContain('aria-label="跳到第 12 屏：署名"');
    expect(html).toContain('虚构演示');
  });

  it('keeps canonical scene order and short life-like headlines without paragraph breaks', () => {
    const scenes = buildStoryScenes(createFictionalSampleYearbook(), 'self');
    expect(scenes.map((s) => s.title)).toEqual([
      '封面', '年初', '日常仪式', '那晚', '普通一天', '足迹',
      '物品', 'Agent委托', '翻车救场', '留下与放下', '私人记忆', '署名',
    ]);
    for (const scene of scenes) {
      expect(scene.headline.length, `${scene.id} headline too long`).toBeLessThanOrEqual(64);
      expect(scene.headline).not.toMatch(/\n/);
      expect(pickStorySupplement(scene) === null || typeof pickStorySupplement(scene) === 'string').toBe(true);
    }
  });

  it('never uses gesture hijacking or a slide library in story scrolling source', () => {
    expect(storyViewSource + useStoryScrollSource).not.toMatch(/addEventListener\(['"](wheel|touchstart|touchmove)/);
    expect(useStoryScrollSource).toContain('scrollsnapchange');
    expect(useStoryScrollSource).toContain('IntersectionObserver');
    expect(useStoryScrollSource).toContain('container.scrollTo');
    expect(stylesCss).toContain('scroll-snap-type: y proximity');
    expect(stylesCss).not.toContain('@import');
  });
});

describe('per-scene override persistence and photo pipeline', () => {
  it('saves, normalizes, resets and round-trips storyOverrides into buildStoryScenes', () => {
    let state = { ...createInitialStudioState(), entered: true, data: createFictionalSampleYearbook() };
    state = studioReducer(state, {
      type: 'set-story-override',
      sceneId: 'night',
      text: '  那晚只把\n窗关好，  别的明天再说。  ',
    });
    expect(state.dirty).toBe(true);
    expect(state.data.storyOverrides).toEqual([{ sceneId: 'night', text: '那晚只把 窗关好， 别的明天再说。' }]);
    expect(buildStoryScenes(state.data, 'self')[3].headline).toBe('那晚只把 窗关好， 别的明天再说。');

    const longText = '长'.repeat(150);
    const capped = applyStoryOverride(state.data, 'cover', longText);
    expect(capped.storyOverrides!.find((o) => o.sceneId === 'cover')!.text).toHaveLength(120);

    const roundTrip = importYearbookJson(exportProjectJson(state.data));
    expect(roundTrip.storyOverrides).toEqual(state.data.storyOverrides);
    expect(validateYearbookData(roundTrip).ok).toBe(true);

    state = { ...state, data: applyStoryOverride(state.data, 'night', '   ') };
    expect(state.data.storyOverrides!.some((o) => o.sceneId === 'night')).toBe(false);
    expect(buildStoryScenes(state.data, 'self')[3].headline).not.toContain('窗关好');
  });

  it('renders an accessible per-screen override editor form with save, reset and cancel', () => {
    const scene = buildStoryScenes(createFictionalSampleYearbook(), 'self')[2];
    const html = renderToStaticMarkup(
      <StoryOverrideEditor
        scene={scene}
        isOverridden
        onSave={noop}
        onReset={noop}
        onClose={noop}
      />,
    );
    expect(html).toContain(`for="story-override-${scene.id}"`);
    expect(html).toMatch(/maxlength="120"/i);
    expect(html).toContain('保存改写');
    expect(html).toContain('恢复默认文案');
    expect(html).toContain('取消');
  });

  it('computes bounded photo dimensions and re-encodes via Canvas to strip metadata', async () => {
    expect(computeStoryPhotoDimensions(4000, 2000, 1600)).toEqual({ width: 1600, height: 800 });
    expect(computeStoryPhotoDimensions(1200, 3000, 1600)).toEqual({ width: 640, height: 1600 });
    expect(computeStoryPhotoDimensions(800, 600, 1600)).toEqual({ width: 800, height: 600 });
    expect(() => computeStoryPhotoDimensions(0, 600)).toThrow();

    const close = vi.fn();
    const bitmap = { width: 3200, height: 1800, close } as unknown as ImageBitmap;
    const drawImage = vi.fn();
    const fillRect = vi.fn();
    const fakeCanvas = {
      width: 0,
      height: 0,
      getContext: () => ({ fillStyle: '', fillRect, drawImage }),
      toDataURL: vi.fn(() => 'data:image/jpeg;base64,/9j/4AAQ'),
    };
    const fakeDoc = {
      createElement: (tag: string) => {
        expect(tag).toBe('canvas');
        return fakeCanvas;
      },
    } as unknown as Document;
    const factory = vi.fn(async () => bitmap);

    const result = await reencodeStoryPhoto({ size: 1024 } as Blob, {
      document: fakeDoc,
      createImageBitmap: factory,
    });
    expect(result).toBe('data:image/jpeg;base64,/9j/4AAQ');
    expect(isSafeStoryPhotoSrc(result)).toBe(true);
    expect(fakeCanvas.width).toBe(1600);
    expect(fakeCanvas.height).toBe(900);
    expect(fillRect).toHaveBeenCalledWith(0, 0, 1600, 900);
    expect(drawImage).toHaveBeenCalledWith(bitmap, 0, 0, 1600, 900);
    expect(fakeCanvas.toDataURL).toHaveBeenCalledWith('image/jpeg', 0.86);
    expect(close).toHaveBeenCalledTimes(1);

    const hugeFactory = vi.fn();
    await expect(
      reencodeStoryPhoto({ size: STORY_PHOTO_MAX_SOURCE_BYTES + 1 } as Blob, {
        document: fakeDoc,
        createImageBitmap: hugeFactory,
      }),
    ).rejects.toThrow(/25MB/);
    expect(hugeFactory).not.toHaveBeenCalled();
  });

  it('keeps at most 3 photos mapped to cover, footprint and private memory slots', () => {
    let photos = upsertSlotPhoto(undefined, 'cover', { id: 'c1', src: PNG_SRC, sceneId: 'cover' });
    photos = upsertSlotPhoto(photos, 'footprint', { id: 'f1', src: PNG_SRC, sceneId: 'footprint' });
    photos = upsertSlotPhoto(photos, 'memory', { id: 'm1', src: PNG_SRC, sceneId: 'memory' });
    expect(photos).toHaveLength(3);
    photos = upsertSlotPhoto(photos, 'cover', { id: 'c2', src: PNG_SRC, sceneId: 'cover' });
    expect(photos).toHaveLength(3);
    expect(photos.find((p) => p.id === 'c2')?.sceneId).toBe('cover');
    photos = removeSlotPhoto(photos, 'footprint');
    expect(photos.some((p) => p.id === 'f1')).toBe(false);

    const sanitized = sanitizeStoryPhotos([
      { id: 'a', src: PNG_SRC, sceneId: 'cover' },
      { id: 'a', src: PNG_SRC, sceneId: 'cover' },
      { id: 'b', src: 'https://evil.example/a.png', sceneId: 'cover' },
      { id: 'c', src: PNG_SRC, sceneId: 'footprint' },
      { id: 'd', src: PNG_SRC, sceneId: 'memory' },
      { id: 'e', src: PNG_SRC, sceneId: 'cover' },
    ]);
    expect(sanitized.map((p) => p.id)).toEqual(['a', 'c', 'd']);

    let state = { ...createInitialStudioState(), entered: true };
    state = studioReducer(state, { type: 'set-story-photos', photos: [
      { id: 'cover-p', src: PNG_SRC, sceneId: 'cover' },
      { id: 'foot-p', src: PNG_SRC, sceneId: 'footprint' },
      { id: 'mem-p', src: PNG_SRC, sceneId: 'memory' },
    ] });
    expect(state.dirty).toBe(true);
    expect(validateYearbookData(state.data).ok).toBe(true);
    const scenes = buildStoryScenes(state.data, 'self');
    expect(scenes[0].photos.map((p) => p.id)).toEqual(['cover-p']);
    expect(scenes[5].photos.map((p) => p.id)).toEqual(['foot-p']);
    expect(scenes[10].photos.map((p) => p.id)).toEqual(['mem-p']);
    expect(renderStory(state.data)).toContain('photo-figure');
  });
});

describe('scroll state helpers and ExportCenter story HTML wiring', () => {
  it('maps scrollsnapchange targets and IntersectionObserver ratios to current index without hijacking', () => {
    expect(supportsScrollSnapChange({ onscrollsnapchange: null })).toBe(true);
    expect(supportsScrollSnapChange({})).toBe(false);
    expect(supportsScrollSnapChange(null)).toBe(false);

    const fakeSections = [0, 1, 2, 3].map((i) => ({ id: `s${i}` } as unknown as HTMLElement));
    expect(resolveSnapTargetIndex(fakeSections[2], fakeSections)).toBe(2);
    const nested = { closest: () => fakeSections[3] } as unknown as EventTarget;
    expect(resolveSnapTargetIndex(nested, fakeSections)).toBe(3);
    expect(resolveSnapTargetIndex(null, fakeSections)).toBe(-1);

    expect(pickDominantSceneIndex(new Map([[0, 0.2], [4, 0.75], [2, 0.4]]), 1, 12)).toBe(4);
    expect(pickDominantSceneIndex(new Map([[0, 0]]), 5, 12)).toBe(5);
    expect(pickDominantSceneIndex(new Map(), 99, 12)).toBe(11);

    const container = {
      scrollTop: 300,
      getBoundingClientRect: () => ({ top: 50 }),
    } as unknown as HTMLElement;
    const section = { getBoundingClientRect: () => ({ top: 200 }) } as unknown as HTMLElement;
    expect(computeContainerScrollTop(container, section)).toBe(450);
  });

  it('wires renderStoryHtml into ExportCenter while preserving all legacy formats and privacy checks', () => {
    const data = createFictionalSampleYearbook();
    data.storyOverrides = [{ sceneId: 'cover', text: 'PRIVATE_STORY_OVERRIDE_不应进公开版' }];
    data.storyPhotos = [{ id: 'p1', src: PNG_SRC, sceneId: 'cover' }];
    const rawCards = generateStoryCards(data);
    const allCards = getStudioCards(data);

    for (const audience of ['self', 'trusted', 'public'] as const) {
      const html = renderToStaticMarkup(
        <ExportCenter
          data={data}
          rawCards={rawCards}
          allCards={allCards}
          audience={audience}
          preferredCardId="card-01"
          screenPreview={false}
          onAudienceChange={noop}
          onToggleScreenPreview={noop}
          onDispatch={noopDispatch}
        />,
      );
      expect(html).toContain('导出 12 屏故事 HTML');
      expect(html).toContain('导出独立 HTML');
      expect(html).toContain('导出 Markdown');
      expect(html).toContain('导出项目 JSON 并标记已保存');
      expect(html).toContain('当前卡 1080 × 1920 PNG');
      expect(html).toContain('打印 / 另存为 A5 PDF');
      expect(html).toContain('逐卡隐私检查清单');
      expect(html).not.toMatch(/https?:\/\//i);

      const storyHtml = renderStoryHtml({ data, audience });
      expect(storyHtml.match(/<section class="story-scene\b/g)).toHaveLength(12);
      expect(storyHtml).toContain("default-src 'none'");
      if (audience === 'self') {
        expect(storyHtml).toContain('PRIVATE_STORY_OVERRIDE_不应进公开版');
      } else {
        expect(storyHtml).not.toContain('PRIVATE_STORY_OVERRIDE_不应进公开版');
      }
      if (audience === 'public') {
        expect(storyHtml).not.toContain(PNG_SRC);
      } else {
        expect(storyHtml).toContain(PNG_SRC);
      }
    }
  });
});
