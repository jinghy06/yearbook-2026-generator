import { describe, expect, it } from 'vitest';
import { createEmptyYearbook } from '../src/data/empty';
import { createFictionalSampleYearbook } from '../src/data/sample';
import { buildStoryShowcase } from '../src/lib/storyShowcase';
import { STORY_SCENE_SPECS } from '../src/lib/story';

describe('buildStoryShowcase annual life data derivation', () => {
  it('produces ten demo scenes with concise titles, meaningful metrics and visual models', () => {
    const model = buildStoryShowcase(createFictionalSampleYearbook(), 'self');
    expect(model.scenes).toHaveLength(10);
    expect(model.scenes.map((item) => item.scene.id)).toEqual(STORY_SCENE_SPECS.map((item) => item.key));
    for (const item of model.scenes) {
      expect(item.exhibitTitle.trim().length).toBeGreaterThan(0);
      expect(item.gallery.trim().length).toBeGreaterThan(0);
      expect(item.theme.length).toBeGreaterThan(0);
      if (!['cover', 'signature'].includes(item.scene.id)) {
        expect(item.bigValue.trim().length).toBeGreaterThan(0);
        expect(item.stats).toHaveLength(3);
      }
    }
    expect(model.scenes.filter((item) => item.viz.kind === 'agent')).toHaveLength(1);
    expect(model.scenes.find((item) => item.scene.id === 'beginning')?.viz.kind).toBe('consumption');
    expect(model.scenes.find((item) => item.scene.id === 'ritual')?.viz.kind).toBe('activity');
    expect(model.scenes.find((item) => item.scene.id === 'keep-release')?.viz.kind).toBe('projects');
    expect(model.scenes.find((item) => item.scene.id === 'ordinary-day')?.viz.kind).toBe('day');
    expect(model.scenes.find((item) => item.scene.id === 'memory')?.viz.kind).toBe('memory');
  });

  it('fills life pages with concrete event cards rather than explanatory copy', () => {
    const model = buildStoryShowcase(createFictionalSampleYearbook(), 'self');
    for (const id of ['beginning', 'ritual', 'footprint', 'rescue', 'keep-release', 'ordinary-day', 'delegation', 'memory']) {
      const item = model.scenes.find((entry) => entry.scene.id === id);
      expect(item?.events.length, id).toBeGreaterThan(0);
      expect(item?.events.length, id).toBeLessThanOrEqual(3);
      expect(item?.events.every((event) => event.title.trim().length > 0)).toBe(true);
    }
    const travel = model.scenes.find((item) => item.scene.id === 'footprint');
    expect(travel?.events.map((event) => event.value).join('')).toContain('北京');
    expect(travel && travel.viz.kind === 'activity' ? travel.viz.segments.map((segment) => segment.label) : []).toContain('青岛');
    const agent = model.scenes.find((item) => item.viz.kind === 'agent');
    expect(agent?.stats.map((stat) => stat.label)).toEqual(['协作会话', '工具调用', '失败后跑通']);
  });

  it('offers multiple unique non-judgmental persona candidates for shuffle', () => {
    const model = buildStoryShowcase(createFictionalSampleYearbook(), 'self');
    expect(model.personas.length).toBeGreaterThanOrEqual(3);
    expect(new Set(model.personas.map((persona) => persona.id)).size).toBe(model.personas.length);
    for (const persona of model.personas) {
      expect(persona.title.trim().length).toBeGreaterThan(0);
      expect(persona.metrics.length).toBeGreaterThan(0);
      expect(`${persona.title}${persona.subtitle}`).not.toMatch(/失败|废物|焦虑|堕落|浪费时间/);
    }
  });

  it('coarsens public output and strips user photos, private destinations and evidence', () => {
    const data = createFictionalSampleYearbook();
    data.storyPhotos = [{ id: 'private-photo', src: 'data:image/png;base64,AAAA', sceneId: 'footprint', caption: 'PRIVATE_CAPTION' }];
    const pub = buildStoryShowcase(data, 'public');
    const serialized = JSON.stringify(pub);
    for (const item of pub.scenes) {
      expect(item.userPhoto).toBeUndefined();
      expect(item.scene.evidenceIds).toEqual([]);
    }
    expect(serialized).not.toContain('PRIVATE_CAPTION');
    expect(serialized).not.toContain('大理');
    expect(serialized).not.toContain('青岛');
    expect(serialized).not.toMatch(/\d{2}:\d{2}/);
  });

  it('shrinks to cover and signature when no life records exist', () => {
    const model = buildStoryShowcase(createEmptyYearbook(2026), 'self');
    expect(model.scenes.map((item) => item.scene.id)).toEqual(['cover', 'signature']);
    expect(model.scenes[0].bigValue).toBe('0');
  });
});
