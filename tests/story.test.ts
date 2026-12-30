import { describe, expect, it } from 'vitest';
import { createEmptyYearbook } from '../src/data/empty';
import { createFictionalSampleYearbook } from '../src/data/sample';
import { buildStoryScenes, STORY_SCENE_SPECS } from '../src/lib/story';
import type { PrivacyLevel, StorySceneKey, Transaction, YearbookData } from '../src/types/yearbook';

function scene(data: YearbookData, id: StorySceneKey, audience: PrivacyLevel = 'self') {
  const found = buildStoryScenes(data, audience).find((item) => item.id === id);
  expect(found, `missing scene ${id}`).toBeDefined();
  return found!;
}

function makeTx(id: string, tsAuth: string, extra: Partial<Transaction> = {}): Transaction {
  return {
    id,
    kind: 'purchase',
    amountCents: 1800,
    currency: 'CNY',
    tsAuth,
    localTz: 'Asia/Shanghai',
    merchant: '巷口面馆',
    category: '餐饮',
    accountId: 'a1',
    evidenceIds: [`ev-${id}`],
    ...extra,
  };
}

describe('buildStoryScenes annual life report', () => {
  it('builds ten rich demo pages in canonical order and keeps Agent to one page', () => {
    const data = createFictionalSampleYearbook();
    const before = JSON.stringify(data);
    const scenes = buildStoryScenes(data, 'self');

    expect(scenes).toHaveLength(10);
    expect(scenes.map((item) => item.id)).toEqual(STORY_SCENE_SPECS.map((item) => item.key));
    expect(scenes.map((item) => item.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(scenes.map((item) => item.indexLabel)).toEqual(['01', '02', '03', '04', '05', '06', '07', '08', '09', '10']);
    expect(scenes.map((item) => item.title)).toEqual(['封面', '消费', '运动', '旅行', '学习', '项目', '日常', 'Agent', '生活手记', '署名']);
    expect(scenes.filter((item) => item.id === 'delegation' || item.title === 'Agent')).toHaveLength(1);
    expect(scenes.some((item) => item.id === 'night' || item.id === 'objects')).toBe(false);
    for (const item of scenes) {
      expect(item.headline.length).toBeLessThanOrEqual(64);
      expect(item.headline).not.toMatch(/\n/);
      expect(item.lines).toEqual([]);
      expect(item.facts.length).toBeLessThanOrEqual(6);
    }
    expect(JSON.stringify(data)).toBe(before);
  });

  it('keeps only cover and signature for an empty year', () => {
    const scenes = buildStoryScenes(createEmptyYearbook(2026), 'self');
    expect(scenes.map((item) => item.id)).toEqual(['cover', 'signature']);
    expect(scenes.map((item) => item.number)).toEqual([1, 2]);
    expect(scenes[1].indexLabel).toBe('02');
  });

  it('hides life topics without explicit records instead of inventing them from cities or Agent logs', () => {
    const data = createEmptyYearbook(2026);
    data.transactions.push(makeTx('safe-purchase', '2026-02-03T12:30:00+08:00', { city: '苏州' }));
    data.agentEvents.push({
      id: 'prompt-1', kind: 'prompt', sessionId: 'session-1', ts: '2026-02-03T13:00:00+08:00',
      localTz: 'Asia/Shanghai', sourceTool: 'test-cli', inputKind: 'human', promptText: '整理旅行计划', evidenceIds: ['ev-prompt-1'],
    });
    const scenes = buildStoryScenes(data, 'self');
    expect(scenes.map((item) => item.id)).toEqual(['cover', 'beginning', 'ordinary-day', 'delegation', 'signature']);
    expect(scenes.some((item) => item.id === 'ritual')).toBe(false);
    expect(scenes.some((item) => item.id === 'footprint')).toBe(false);
    expect(scenes.some((item) => item.id === 'rescue')).toBe(false);
    expect(JSON.stringify(scenes)).not.toContain('去过苏州');
  });

  it('renumbers remaining pages after a middle topic disappears', () => {
    const data = createFictionalSampleYearbook();
    data.exerciseSessions = [];
    data.trips = [];
    const scenes = buildStoryScenes(data, 'self');
    expect(scenes.map((item) => item.id)).toEqual(['cover', 'beginning', 'rescue', 'keep-release', 'ordinary-day', 'delegation', 'memory', 'signature']);
    expect(scenes.map((item) => item.number)).toEqual(scenes.map((_, index) => index + 1));
    expect(scene(data, 'rescue').number).toBe(3);
    expect(scene(data, 'signature').indexLabel).toBe('08');
  });

  it('applies self-only overrides and photos by stable scene id after renumbering', () => {
    const data = createFictionalSampleYearbook();
    data.storyOverrides = [
      { sceneId: 'beginning', text: '  把钱花在\n真正喜欢的事上。  ' },
      { sceneId: 'ritual', text: 'PRIVATE_EXERCISE_COPY' },
    ];
    data.storyPhotos = [
      { id: 'cover-photo', src: 'data:image/png;base64,AAAA', sceneId: 'cover', caption: '窗台晴天' },
      { id: 'travel-photo', src: 'data:image/jpeg;base64,BBBB', sceneId: 'footprint', caption: 'PRIVATE_TRAVEL_CAPTION' },
    ];

    expect(scene(data, 'beginning').headline).toBe('把钱花在 真正喜欢的事上。');
    expect(scene(data, 'ritual').headline).toBe('PRIVATE_EXERCISE_COPY');
    expect(scene(data, 'cover').photos.map((photo) => photo.id)).toEqual(['cover-photo']);
    expect(scene(data, 'footprint').photos.map((photo) => photo.id)).toEqual(['travel-photo']);

    const trusted = buildStoryScenes(data, 'trusted');
    expect(JSON.stringify(trusted)).not.toContain('PRIVATE_EXERCISE_COPY');
    expect(JSON.stringify(trusted)).not.toContain('PRIVATE_TRAVEL_CAPTION');
    expect(trusted.find((item) => item.id === 'footprint')?.photos.map((photo) => photo.id)).toEqual(['travel-photo']);
    expect(buildStoryScenes(data, 'public').flatMap((item) => item.photos)).toEqual([]);
  });

  it('caps safe photos at three and drops unsafe or duplicate sources', () => {
    const data = createEmptyYearbook(2026);
    data.storyPhotos = [
      { id: 'p1', src: 'data:image/png;base64,AAAA', sceneId: 'cover' },
      { id: 'p1', src: 'data:image/png;base64,BBBB', sceneId: 'cover' },
      { id: 'bad', src: 'https://evil.example/x.png', sceneId: 'cover' },
      { id: 'p2', src: 'data:image/jpeg;base64,CCCC' },
      { id: 'p3', src: 'data:image/png;base64,DDDD', sceneId: 'signature' },
      { id: 'p4', src: 'data:image/png;base64,EEEE', sceneId: 'cover' },
    ];
    expect(buildStoryScenes(data, 'self').flatMap((item) => item.photos).map((photo) => photo.id)).toEqual(['p1', 'p2', 'p3']);
  });

  it('keeps private life records out of wider audiences', () => {
    const data = createFictionalSampleYearbook();
    const publicText = JSON.stringify(buildStoryScenes(data, 'public'));
    expect(publicText).toContain('厦门');
    expect(publicText).not.toContain('大理');
    expect(publicText).not.toContain('青岛');
    expect(publicText).not.toContain('TypeScript 类型体操入门');
    expect(publicText).not.toContain('春日晨跑');
    expect(buildStoryScenes(data, 'public').every((item) => item.evidenceIds.length === 0)).toBe(true);
    expect(buildStoryScenes(data, 'trusted').every((item) => item.evidenceIds.length === 0)).toBe(true);
  });

  it('does not leak sensitive transaction details or their evidence', () => {
    const data = createEmptyYearbook(2026);
    data.transactions.push(
      makeTx('hospital', '2026-01-02T09:00:00+08:00', { merchant: '某医院', category: '医疗健康', evidenceIds: ['ev-sensitive'] }),
      makeTx('noodle', '2026-02-03T12:30:00+08:00', { evidenceIds: ['ev-safe'] }),
    );
    const beginning = scene(data, 'beginning');
    expect(JSON.stringify(beginning)).not.toContain('某医院');
    expect(JSON.stringify(beginning)).not.toContain('ev-sensitive');
    expect(beginning.evidenceIds).toContain('ev-safe');
  });

  it('uses concrete exercise, trip, learning, project and memory facts', () => {
    const data = createFictionalSampleYearbook();
    expect(scene(data, 'ritual').facts.find((fact) => fact.label === '运动次数')?.value).toBe('16');
    expect(scene(data, 'footprint').facts.find((fact) => fact.label === '目的地')?.value).toBe('4');
    expect(scene(data, 'rescue').facts.find((fact) => fact.label === '学习记录')?.value).toBe('9');
    expect(scene(data, 'keep-release').facts.some((fact) => fact.label === '有效提交')).toBe(true);
    expect(scene(data, 'memory').facts.some((fact) => Number(fact.value) > 0)).toBe(true);
    expect(scene(data, 'delegation').facts.map((fact) => fact.label)).toEqual(['人类对话', '协作会话', '工具调用']);
  });
});
