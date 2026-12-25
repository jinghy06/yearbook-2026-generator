import { describe, expect, it } from 'vitest';
import { createEmptyYearbook } from '../src/data/empty';
import { createFictionalSampleYearbook } from '../src/data/sample';
import { buildStoryScenes } from '../src/lib/story';
import { renderStoryHtml } from '../src/lib/storyExport';

describe('renderStoryHtml', () => {
  it('renders a standalone script-free 12-screen scroll-snap H5 document with no external requests', () => {
    const data = createFictionalSampleYearbook();
    const html = renderStoryHtml({ data, audience: 'self' });

    expect(html).toMatch(/^<!doctype html>/i);
    expect(html).toContain('lang="zh-CN"');
    expect(html).toContain('name="viewport"');
    expect(html).toContain('Content-Security-Policy');
    expect(html).toContain('scroll-snap-type');
    expect(html).toContain('scroll-snap-align');
    expect(html).toContain('prefers-reduced-motion');
    expect(html).toContain('class="story-scene"');
    expect(html.match(/<section class="story-scene"/g)).toHaveLength(12);
    expect(html.match(/id="scene-0?[1-9]|id="scene-1[0-2]"/g)).toHaveLength(12);
    expect(html).toContain('封面');
    expect(html).toContain('署名');
    expect(html).not.toMatch(/<script\b/i);
    expect(html).not.toMatch(/<link\b/i);
    expect(html).not.toMatch(/<iframe\b|<object\b|<form\b/i);
    expect(html).not.toContain('src="http');
    expect(html).not.toContain('href="http');
    expect(html).not.toContain('url(http');
    expect(html).not.toContain('@import');
  });

  it('syncs natural story copy, first-screen-only cue, clean headings and fictional 23:47/city moments', () => {
    const data = createFictionalSampleYearbook();
    const html = renderStoryHtml({ data, audience: 'self' });
    const sections = html.match(/<section[\s\S]*?<\/section>/g) ?? [];
    expect(sections).toHaveLength(12);
    expect(sections[0]).toContain('你的2026，藏在一些小事里。');
    expect(sections[0]).toContain('上滑，慢慢翻');
    expect((html.match(/上滑，慢慢翻/g) ?? [])).toHaveLength(1);
    for (const section of sections.slice(1)) expect(section).not.toContain('上滑');
    expect(html).not.toContain('NO.');
    expect(html).not.toContain('继续上滑');
    expect(html).not.toMatch(/>ready<|>degraded_cases<|>awaiting_input</);
    expect(html).not.toMatch(/非刚需|明确批准|可验证|人类轮次|时刻口径/);
    expect(html).toContain('23:47');
    expect(html).toContain('今年，你去过3个城市。');
    expect(html).toContain('虚构演示');
    expect(html).toContain('aria-label="01 · 封面"');
    expect(html).toContain('aria-label="12 · 署名"');

    const publicHtml = renderStoryHtml({ data, audience: 'public' });
    expect(publicHtml).not.toContain('23:47');
    expect(publicHtml).not.toContain('上海');
    expect(publicHtml).not.toContain('杭州');
    expect(publicHtml).not.toContain('苏州');
    expect(publicHtml).toContain('虚构');
  });

  it('escapes all scene text and only emits validated png/jpeg data URLs as images', () => {
    const data = createEmptyYearbook(2026);
    data.storyPhotos = [
      { id: 'ok', src: 'data:image/jpeg;base64,/9j/AAAA', caption: '窗边 <script>alert(1)</script>', sceneId: 'cover' },
      { id: 'bad-http', src: 'https://evil.example/a.png', sceneId: 'cover' },
      { id: 'bad-svg', src: 'data:image/svg+xml;base64,PHN2Zz4=', sceneId: 'cover' },
    ];
    data.storyOverrides = [
      { sceneId: 'cover', text: '</style><img src=x onerror=alert(1)> "封面"' },
    ];
    const scenes = buildStoryScenes(data, 'self');
    scenes[1].lines.push('<script>alert(2)</script>');
    const html = renderStoryHtml({ scenes, data, audience: 'self' });

    expect(html).not.toMatch(/<script\b/i);
    expect(html).not.toContain('<img src=x');
    expect(html).not.toContain('</style><img');
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).toContain('src="data:image/jpeg;base64,/9j/AAAA"');
    expect(html).not.toContain('evil.example');
    expect(html).not.toContain('image/svg');
  });

  it('strips photos and private text from public HTML even when handed prebuilt scenes', () => {
    const data = createFictionalSampleYearbook();
    data.storyPhotos = [{ id: 'p', src: 'data:image/png;base64,AAAA', caption: 'PUBLIC_PHOTO_CAPTION' }];
    data.storyOverrides = [{ sceneId: 'cover', text: 'PUBLIC_OVERRIDE_CANARY' }];
    const scenes = buildStoryScenes(data, 'self');
    const html = renderStoryHtml({ scenes, data, audience: 'public' });

    expect(html.match(/<section class="story-scene"/g)).toHaveLength(12);
    expect(html).not.toContain('<img');
    expect(html).not.toContain('PUBLIC_PHOTO_CAPTION');
    expect(html).not.toContain('PUBLIC_OVERRIDE_CANARY');
    expect(html).not.toContain('把窗台上的旧杯子挪到了书桌右手边');
    expect(html).not.toMatch(/<script\b/i);
  });

  it('also accepts (data, audience) and (scenes, audience) call forms', () => {
    const data = createFictionalSampleYearbook();
    const byData = renderStoryHtml(data, 'public');
    expect(byData.match(/<section class="story-scene"/g)).toHaveLength(12);
    expect(byData).not.toContain('把窗台上的旧杯子挪到了书桌右手边');

    const scenes = buildStoryScenes(data, 'self');
    const byScenes = renderStoryHtml(scenes);
    expect(byScenes.match(/<section class="story-scene"/g)).toHaveLength(12);
  });

  it('rejects non-self scenes-only calls in array and options forms and rebuilds data paths safely', () => {
    const data = createFictionalSampleYearbook();
    data.storyOverrides = [{ sceneId: 'cover', text: 'PRIVATE_OVERRIDE 23:59' }];
    data.memories.push({
      id: 'private-canary', month: 12, dateText: '2026-12-20', datePrecision: 'exact',
      text: 'PRIVATE_MEMORY 23:59', linkedIds: [], visibility: 'self',
      allowEvidenceLink: true, bystanderConsent: true,
    });
    const selfScenes = buildStoryScenes(data, 'self');
    expect(JSON.stringify(selfScenes)).toContain('PRIVATE_OVERRIDE');

    for (const audience of ['public', 'trusted'] as const) {
      expect(() => renderStoryHtml(selfScenes, audience)).toThrow(/data|原始数据|受众/);
      expect(() => renderStoryHtml({ scenes: selfScenes, audience })).toThrow(/data|原始数据|受众/);
    }

    const dataOutputs = [
      renderStoryHtml(data, 'public'),
      renderStoryHtml({ data, audience: 'public' }),
      renderStoryHtml({ scenes: selfScenes, data, audience: 'public' }),
      renderStoryHtml({ scenes: selfScenes, data, audience: 'trusted' }),
    ];
    for (const html of dataOutputs) {
      expect(html.match(/<section class="story-scene"/g)).toHaveLength(12);
      expect(html).not.toContain('PRIVATE_OVERRIDE');
      expect(html).not.toContain('PRIVATE_MEMORY');
      expect(html).not.toContain('23:59');
    }
  });

  it('validates scenes-only calls for exactly 12 scenes in the fixed id/number order', () => {
    const data = createFictionalSampleYearbook();
    const selfScenes = buildStoryScenes(data, 'self');

    expect(() => renderStoryHtml([], 'self')).toThrow(/12/);
    expect(() => renderStoryHtml({ scenes: [], audience: 'self' })).toThrow(/12/);
    expect(() => renderStoryHtml(selfScenes.slice(0, 11))).toThrow(/12/);
    expect(() => renderStoryHtml({ scenes: [...selfScenes, { ...selfScenes[0] }] })).toThrow(/12/);

    const swapped = [...selfScenes];
    [swapped[0], swapped[1]] = [swapped[1], swapped[0]];
    expect(() => renderStoryHtml(swapped)).toThrow(/12|顺序|id|number/);

    const wrongNumber = selfScenes.map((s, i) => (i === 2 ? { ...s, number: 9 } : s));
    expect(() => renderStoryHtml(wrongNumber)).toThrow(/12|顺序|id|number/);

    const wrongId = selfScenes.map((s, i) => (i === 0 ? { ...s, id: 'night' as const } : s));
    expect(() => renderStoryHtml({ scenes: wrongId })).toThrow(/12|顺序|id|number/);

    expect(renderStoryHtml({ scenes: selfScenes, data, audience: 'self' }).match(/<section class="story-scene"/g)).toHaveLength(12);
  });
});
