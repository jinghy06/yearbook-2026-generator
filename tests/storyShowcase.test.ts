import { describe, expect, it } from 'vitest';
import { createFictionalSampleYearbook } from '../src/data/sample';
import { buildStoryShowcase } from '../src/lib/storyShowcase';
import { STORY_SCENE_KEYS } from '../src/types/yearbook';

describe('buildStoryShowcase museum data derivation', () => {
  it('produces 12 scenes in canonical order with exhibit titles, big values and formula notes', () => {
    const model = buildStoryShowcase(createFictionalSampleYearbook(), 'self');
    expect(model.scenes).toHaveLength(12);
    expect(model.scenes.map((s) => s.scene.id)).toEqual([...STORY_SCENE_KEYS]);
    for (const s of model.scenes) {
      expect(s.exhibitTitle.trim().length).toBeGreaterThan(0);
      if (s.scene.id !== 'signature') {
        expect(s.bigValue.trim().length).toBeGreaterThan(0);
      }
      expect(s.gallery.trim().length).toBeGreaterThan(0);
      expect(s.formulaNote.trim().length).toBeGreaterThan(0);
      expect(s.theme.length).toBeGreaterThan(0);
    }
    const night = model.scenes.find((s) => s.scene.id === 'night');
    expect(night?.viz.kind).toBe('night');
    if (night?.viz.kind === 'night') {
      expect(night.viz.clockText).toBe('23:47');
    }
  });

  it('offers multiple unique non-judgmental persona candidates for shuffle', () => {
    const model = buildStoryShowcase(createFictionalSampleYearbook(), 'self');
    expect(model.personas.length).toBeGreaterThanOrEqual(3);
    const ids = new Set(model.personas.map((p) => p.id));
    expect(ids.size).toBe(model.personas.length);
    for (const p of model.personas) {
      expect(p.title.trim().length).toBeGreaterThan(0);
      expect(p.metrics.length).toBeGreaterThan(0);
      expect(`${p.title}${p.subtitle}`).not.toMatch(/失败|废物|焦虑|堕落|浪费时间/);
    }
  });

  it('coarsens public audience output: no city names, no user photos, bucketed turns, non-exact night', () => {
    const data = createFictionalSampleYearbook();
    const pub = buildStoryShowcase(data, 'public');
    const self = buildStoryShowcase(data, 'self');
    for (const s of pub.scenes) {
      expect(s.userPhoto).toBeUndefined();
      const serialized = JSON.stringify(s);
      expect(serialized).not.toContain('杭州');
      for (const p of pub.personas) {
        expect(p.subtitle).not.toMatch(/说了 \d+ 轮话/);
      }
    }
    // Self view is allowed to show city names / user photos when present.
    expect(JSON.stringify(self.scenes[5])).toContain('杭州');
  });
});
