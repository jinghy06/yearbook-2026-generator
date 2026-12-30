import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import StoryView from '../../src/components/story/StoryView';
import { createFictionalSampleYearbook } from '../../src/data/sample';
import { buildStoryShowcase } from '../../src/lib/storyShowcase';
import { renderStoryHtml } from '../../src/lib/storyExport';
import { STORY_SCENE_KEYS } from '../../src/types/yearbook';
import type { StudioAction } from '../../src/hooks/studioState';
import { MUSEUM_CSS } from '../../src/lib/museumCss';

const noopDispatch = (_action: StudioAction) => undefined;

function renderStory(data = createFictionalSampleYearbook()): string {
  return renderToStaticMarkup(
    <StoryView data={data} onDispatch={noopDispatch} onOpenWorkbench={() => undefined} onQuickSave={() => undefined} />,
  );
}

function sectionsOf(html: string): string[] {
  return html.match(/<section[^>]*class="story-scene[^"]*"[\s\S]*?<\/section>/g) ?? [];
}

describe('年度agent报告 12 屏彩绘故事版式与共享组件', () => {
  it('renders 12 museum-themed sections in canonical order with 12 distinct artifact illustrations', () => {
    const html = renderStory();
    const sections = sectionsOf(html);
    expect(sections).toHaveLength(12);
    const keys = [...html.matchAll(/<section[^>]*data-scene-key="([^"]+)"/g)].map((m) => m[1]);
    expect(keys).toEqual([...STORY_SCENE_KEYS]);

    const artSrcs = [...html.matchAll(/class="museum-art-img[^"]*" src="([^"]+)"/g)].map((m) => m[1]);
    expect(new Set(artSrcs).size).toBe(12);
    for (const key of STORY_SCENE_KEYS) {
      expect(artSrcs.some((s) => s.endsWith(`/museum-art/${key}.webp`))).toBe(true);
    }
    for (const s of sections) {
      expect(s).toContain('museum-theme-');
      expect(s).not.toContain('dangerouslySetInnerHTML');
    }
    for (const key of STORY_SCENE_KEYS.slice(1, 11)) {
      expect(html).toContain(`museum-layout-${key}`);
    }
    expect(html).toContain('年度');
    expect(sections.join('')).not.toMatch(/藏品 NO\.|不推断|不猜|非精确轨迹|口径|不预填|默认模式/);
    expect(html).not.toMatch(/https?:\/\//i);
  });

  it('cover uses a painted annual-report hero and one concise CTA', () => {
    const html = renderStory();
    const sections = sectionsOf(html);
    expect(sections[0]).toContain('年度');
    expect(sections[0]).toContain('agent');
    expect(sections[0]).toContain('报告');
    expect(sections[0]).toContain('翻开报告');
    expect(sections[0]).toContain('museum-ticket-stub-card');
    expect(sections[0]).toContain('把协作，翻成故事。');
    expect(html.match(/class="museum-cover-cta"/g)).toHaveLength(1);
  });

  it('gives each scene its signature data visualization and big-number plate', () => {
    const html = renderStory();
    const sections = sectionsOf(html);
    expect(sections[1]).toContain('museum-anchors');
    expect(sections[2]).toContain('museum-bars12');
    expect(sections[3]).toContain('23:47');
    expect(sections[4]).toContain('museum-day-svg');
    expect(sections[5]).toContain('museum-map-svg');
    expect(sections[5]).toContain('杭州');
    expect(sections[6]).toContain('museum-verdicts');
    expect(sections[7]).toContain('museum-ratio-bar');
    expect(sections[8]).toContain('museum-ring-svg');
    expect(sections[9]).toContain('museum-project-grid');
    expect(sections[9]).not.toContain('story-wall-thumb');
    expect(sections[10]).toContain('museum-month-tokens');
    for (let i = 1; i < 11; i += 1) {
      expect(sections[i]).toContain('museum-bigstat');
      expect(sections[i]).toContain('story-headline');
    }
  });

  it('finale renders a flat painted persona card with shuffle and save actions', () => {
    const html = renderStory();
    const sections = sectionsOf(html);
    const sig = sections[11];
    expect(sig).toContain('年度称号');
    expect(sig).toContain('museum-persona-card');
    expect(sig).toContain('/museum-art/signature.webp');
    expect(sig).toContain('museum-persona-title');
    expect(sig).toContain('museum-persona-metrics');
    expect(sig).toContain('换一换');
    expect(sig).toContain('保存称号卡');
    expect(sig).not.toContain('/museum-art/badge-bg.webp');
    expect(sig).not.toContain('story-wall-thumb');
  });

  it('integrates user photos into museum brass frames in the three slots and labels them', () => {
    const data = createFictionalSampleYearbook();
    data.storyPhotos = [
      { id: 'c', src: 'data:image/png;base64,iVBORw0KGgo=', sceneId: 'cover', caption: '窗台晴天' },
      { id: 'f', src: 'data:image/png;base64,iVBORw0KGgo=', sceneId: 'footprint' },
      { id: 'm', src: 'data:image/png;base64,iVBORw0KGgo=', sceneId: 'memory' },
    ];
    const html = renderStory(data);
    const sections = sectionsOf(html);
    for (const i of [0, 5, 10]) {
      expect(sections[i]).toContain('museum-photo-card');
      expect(sections[i]).toContain('本人照片');
    }
    expect(sections[0]).toContain('窗台晴天');
    for (const i of [1, 2, 3, 4]) expect(sections[i]).not.toContain('museum-photo-card');
  });

  it('public showcase hides city names and user photos while keeping 12 art visuals', () => {
    const data = createFictionalSampleYearbook();
    data.storyPhotos = [{ id: 'p', src: 'data:image/png;base64,AAAA', sceneId: 'footprint' }];
    const pub = buildStoryShowcase(data, 'public');
    expect(pub.scenes).toHaveLength(12);
    const foot = pub.scenes[5];
    expect(foot.viz.kind).toBe('footprint');
    if (foot.viz.kind === 'footprint') expect(foot.viz.cities).toHaveLength(0);
    for (const s of pub.scenes) expect(s.userPhoto).toBeUndefined();
  });

  it('live and offline export share the same scene components, theme classes and CSS rules', () => {
    const data = createFictionalSampleYearbook();
    const live = renderStory(data);
    const offline = renderStoryHtml({ data, audience: 'self' });
    expect(MUSEUM_CSS).toContain('scroll-snap-type: y mandatory');
    expect(MUSEUM_CSS).toContain('prefers-reduced-motion');
    expect(MUSEUM_CSS).toContain('@media (max-width: 1099px)');
    for (const theme of ['vault', 'sand', 'celadon', 'starry', 'slate', 'map', 'amber', 'crimson', 'medal']) {
      expect(MUSEUM_CSS).toContain(`.museum-theme-${theme}`);
      expect(live).toContain(`museum-theme-${theme}`);
      expect(offline).toContain(`museum-theme-${theme}`);
    }
    expect(offline).not.toContain('/museum-art/');
    expect(offline).toContain('data:image/webp;base64,');
  });
});
