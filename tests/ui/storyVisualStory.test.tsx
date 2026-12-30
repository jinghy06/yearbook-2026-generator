import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import StoryView from '../../src/components/story/StoryView';
import { createFictionalSampleYearbook } from '../../src/data/sample';
import { buildStoryShowcase } from '../../src/lib/storyShowcase';
import { renderStoryHtml } from '../../src/lib/storyExport';
import { STORY_SCENE_SPECS } from '../../src/lib/story';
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

function sectionByKey(html: string, key: string): string {
  const section = sectionsOf(html).find((item) => item.includes(`data-scene-key="${key}"`));
  expect(section, `section ${key}`).toBeDefined();
  return section!;
}

describe('年度agent报告生活主题彩绘版式与共享组件', () => {
  it('renders ten dynamic sections in canonical order with matching local painted art', () => {
    const html = renderStory();
    const sections = sectionsOf(html);
    const keys = STORY_SCENE_SPECS.map((item) => item.key);
    expect(sections).toHaveLength(keys.length);
    expect([...html.matchAll(/<section[^>]*data-scene-key="([^"]+)"/g)].map((match) => match[1])).toEqual(keys);

    const artSrcs = [...html.matchAll(/class="museum-art-img[^"]*" src="([^"]+)"/g)].map((match) => match[1]);
    expect(new Set(artSrcs).size).toBe(keys.length);
    for (const key of keys) expect(artSrcs.some((src) => src.endsWith(`/museum-art/${key}.webp`))).toBe(true);
    for (const section of sections) expect(section).toContain('museum-theme-');
    expect(html).not.toMatch(/https?:\/\//i);
  });

  it('cover uses the annual-report title, topic totals and one concise CTA', () => {
    const cover = sectionByKey(renderStory(), 'cover');
    expect(cover).toContain('年度');
    expect(cover).toContain('agent');
    expect(cover).toContain('报告');
    expect(cover).toContain('翻开报告');
    expect(cover).toContain('life-cover-topics');
    expect(cover).toContain('消费');
    expect(cover).toContain('运动');
    expect(cover).toContain('旅行');
    expect(cover).toContain('学习');
    expect(cover.match(/class="museum-cover-cta"/g)).toHaveLength(1);
  });

  it('gives every life topic real visualizations, three metrics and concrete event cards', () => {
    const html = renderStory();
    expect(sectionByKey(html, 'beginning')).toContain('life-consumption-viz');
    expect(sectionByKey(html, 'beginning')).toContain('life-category-list');
    expect(sectionByKey(html, 'ritual')).toContain('life-activity-viz');
    expect(sectionByKey(html, 'ritual')).toContain('岁末慢跑');
    expect(sectionByKey(html, 'footprint')).toContain('青岛');
    expect(sectionByKey(html, 'rescue')).toContain('年度项目复盘写作');
    expect(sectionByKey(html, 'keep-release')).toContain('life-project-grid');
    expect(sectionByKey(html, 'ordinary-day')).toContain('life-day-viz');
    expect(sectionByKey(html, 'memory')).toContain('life-memory-months');
    expect(html.match(/data-scene-key="delegation"/g)).toHaveLength(1);
    expect(sectionByKey(html, 'delegation')).toContain('life-agent-viz');
    for (const key of STORY_SCENE_SPECS.slice(1, -1).map((item) => item.key)) {
      const section = sectionByKey(html, key);
      expect(section).toContain('museum-bigstat');
      expect(section).toContain('life-stat-strip');
      expect(section).toContain('life-event-card');
    }
  });

  it('finale renders a painted persona card with shuffle and save actions', () => {
    const signature = sectionByKey(renderStory(), 'signature');
    expect(signature).toContain('年度落款');
    expect(signature).toContain('museum-persona-card');
    expect(signature).toContain('/museum-art/signature.webp');
    expect(signature).toContain('换一换');
    expect(signature).toContain('保存称号卡');
  });

  it('integrates user photos into their stable scene slots', () => {
    const data = createFictionalSampleYearbook();
    data.storyPhotos = [
      { id: 'c', src: 'data:image/png;base64,iVBORw0KGgo=', sceneId: 'cover', caption: '窗台晴天' },
      { id: 'f', src: 'data:image/png;base64,iVBORw0KGgo=', sceneId: 'footprint' },
      { id: 'm', src: 'data:image/png;base64,iVBORw0KGgo=', sceneId: 'memory' },
    ];
    const html = renderStory(data);
    for (const key of ['cover', 'footprint', 'memory']) expect(sectionByKey(html, key)).toContain('museum-photo-card');
    expect(sectionByKey(html, 'cover')).toContain('窗台晴天');
    expect(sectionByKey(html, 'ritual')).not.toContain('museum-photo-card');
  });

  it('public showcase hides private destinations and user photos while retaining public life records', () => {
    const data = createFictionalSampleYearbook();
    data.storyPhotos = [{ id: 'p', src: 'data:image/png;base64,AAAA', sceneId: 'footprint' }];
    const pub = buildStoryShowcase(data, 'public');
    const travel = pub.scenes.find((item) => item.scene.id === 'footprint');
    expect(travel?.events.map((event) => event.value).join('')).toContain('厦门');
    expect(JSON.stringify(travel)).not.toContain('大理');
    for (const item of pub.scenes) expect(item.userPhoto).toBeUndefined();
  });

  it('live and offline export share scene components, responsive rules and motion preferences', () => {
    const data = createFictionalSampleYearbook();
    const live = renderStory(data);
    const offline = renderStoryHtml({ data, audience: 'self' });
    expect(MUSEUM_CSS).toContain('scroll-snap-type: y mandatory');
    expect(MUSEUM_CSS).toContain('prefers-reduced-motion');
    expect(MUSEUM_CSS).toContain('@media (max-width: 1099px)');
    for (const theme of ['vault', 'sand', 'celadon', 'starry', 'slate', 'map', 'amber', 'crimson', 'medal']) {
      expect(live).toContain(`museum-theme-${theme}`);
      expect(offline).toContain(`museum-theme-${theme}`);
    }
    expect(offline).not.toContain('/museum-art/');
    expect(offline).toContain('data:image/webp;base64,');
  });
});
