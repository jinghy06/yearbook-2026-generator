import {
  STORY_SCENE_KEYS,
  type PrivacyLevel,
  type StoryCardStatus,
  type StoryOverride,
  type StoryPhoto,
  type StoryScene,
  type StorySceneFact,
  type StorySceneKey,
  type YearbookData,
} from '../types/yearbook';
import { isHumanPromptEvent } from './agent';
import { getMemoriesForAudience, isDarkMemory } from './cards';
import { getZonedDateParts } from './finance';
import { isBotCommit } from './git';
import { isSafeStoryPhotoSrc } from './import';

/** Stable internal ids are kept for backwards-compatible photos and overrides. */
export const STORY_SCENE_SPECS: ReadonlyArray<{ key: StorySceneKey; number: number; title: string }> = [
  { key: 'cover', number: 1, title: '封面' },
  { key: 'beginning', number: 2, title: '消费' },
  { key: 'ritual', number: 3, title: '运动' },
  { key: 'footprint', number: 4, title: '旅行' },
  { key: 'rescue', number: 5, title: '学习' },
  { key: 'keep-release', number: 6, title: '项目' },
  { key: 'ordinary-day', number: 7, title: '日常' },
  { key: 'delegation', number: 8, title: 'Agent' },
  { key: 'memory', number: 9, title: '生活手记' },
  { key: 'signature', number: 10, title: '署名' },
];

interface SceneDraft {
  headline: string;
  facts: StorySceneFact[];
  status: StoryCardStatus;
  evidenceIds: string[];
}

const SENSITIVE_CONTEXT_RE = /医疗|医院|药房|药店|心理|精神|宗教|政治|成人|殡葬|丧葬|怀孕|流产|约会/;
const pad2 = (n: number): string => String(n).padStart(2, '0');
const unique = (values: readonly string[]): string[] => [...new Set(values.filter(Boolean))];

function inYear(iso: string, tz: string, year: number): boolean {
  return getZonedDateParts(iso, tz).year === year;
}

function isSensitiveContext(...parts: Array<string | undefined>): boolean {
  return SENSITIVE_CONTEXT_RE.test(parts.filter(Boolean).join(' '));
}

function visibleToAudience<T extends { visibility: PrivacyLevel }>(items: readonly T[] | undefined, audience: PrivacyLevel): T[] {
  return (items ?? []).filter((item) => audience === 'self' || (audience === 'trusted' ? item.visibility !== 'self' : item.visibility === 'public'));
}

function draft(headline: string, facts: Array<[string, string | number]>, evidenceIds: string[] = []): SceneDraft {
  return {
    headline,
    facts: facts.map(([label, value]) => ({ label, value: String(value) })),
    status: 'ready',
    evidenceIds,
  };
}

export function buildStoryScenes(data: YearbookData, audience: PrivacyLevel = 'self'): StoryScene[] {
  const safeTransactions = data.transactions.filter((t) =>
    inYear(t.tsAuth, t.localTz, data.year) && !isSensitiveContext(t.category, t.merchant),
  );
  const purchases = safeTransactions.filter((t) => t.kind === 'purchase' || t.kind === 'fee' || t.kind === 'refund');
  const commits = data.gitCommits.filter((c) => !isBotCommit(c, data.settings) && inYear(c.authorTs, data.timeZone, data.year));
  const prompts = data.agentEvents.filter((e) => isHumanPromptEvent(e) && inYear(e.ts, e.localTz, data.year));
  const agentEvents = data.agentEvents.filter((e) => inYear(e.ts, e.localTz, data.year));
  const exercises = visibleToAudience(data.exerciseSessions, audience).filter((e) => inYear(e.date, data.timeZone, data.year));
  const trips = visibleToAudience(data.trips, audience).filter((t) => inYear(t.startDate, data.timeZone, data.year));
  const learning = visibleToAudience(data.learningActivities, audience).filter((a) => inYear(a.date, data.timeZone, data.year));
  const memories = getMemoriesForAudience(data.memories, audience).filter((m) => !m.skipped && m.text.trim());
  const projects = data.projects.filter((p) => !p.isFork);

  const drafts: Partial<Record<StorySceneKey, SceneDraft>> = {
    cover: draft(`${data.year}，日子有了形状。`, [
      ['消费', purchases.length], ['运动', exercises.length], ['旅行', trips.length],
      ['学习', learning.length], ['项目', projects.length], ['手记', memories.length],
    ]),
    beginning: draft('每一笔，都有去向。', [
      ['消费记录', purchases.length],
      ['消费品类', new Set(purchases.map((t) => t.category)).size],
      ['活跃月份', new Set(purchases.map((t) => getZonedDateParts(t.tsAuth, t.localTz).month)).size],
    ], purchases.flatMap((t) => t.evidenceIds)),
    ritual: draft('把身体，交给风。', [
      ['运动次数', exercises.length],
      ['记录时长', `${Math.round(exercises.reduce((sum, e) => sum + e.durationMinutes, 0) / 60)} 小时`],
      ['活跃月份', new Set(exercises.map((e) => getZonedDateParts(e.date, data.timeZone).month)).size],
    ], exercises.flatMap((e) => e.evidenceIds)),
    footprint: draft('去别处，过几天。', [
      ['旅行', trips.length],
      ['目的地', new Set(trips.map((t) => t.destination)).size],
      ['第一段', trips[0]?.destination ?? '—'],
    ], trips.flatMap((t) => t.evidenceIds)),
    rescue: draft('把好奇，变成收获。', [
      ['学习记录', learning.length],
      ['已完成', learning.filter((a) => a.status === 'completed').length],
      ['记录时长', `${Math.round(learning.reduce((sum, a) => sum + a.durationMinutes, 0) / 60)} 小时`],
    ], learning.flatMap((a) => a.evidenceIds)),
    'keep-release': draft('想法，长成了作品。', [
      ['登记项目', projects.length],
      ['有效提交', commits.length],
      ['拉取请求', data.gitPullRequests.length],
    ], [...projects.flatMap((p) => p.evidenceIds), ...commits.flatMap((c) => c.evidenceIds)]),
    'ordinary-day': draft('平常一天，也很满。', [
      ['消费', purchases.length], ['Agent 对话', prompts.length], ['代码提交', commits.length],
    ], [...purchases.flatMap((t) => t.evidenceIds), ...prompts.flatMap((e) => e.evidenceIds), ...commits.flatMap((c) => c.evidenceIds)]),
    delegation: draft('你定方向，它来加速。', [
      ['人类对话', prompts.length],
      ['协作会话', new Set(agentEvents.map((e) => e.sessionId)).size],
      ['工具调用', agentEvents.filter((e) => e.kind === 'tool_call' && !e.isSidechain).length],
    ], agentEvents.flatMap((e) => e.evidenceIds)),
    memory: draft('把日子，亲手写下。', [
      ['手写记录', memories.length],
      ['覆盖月份', new Set(memories.map((m) => m.month).filter(Boolean)).size],
      ['暗卡', memories.filter((m) => isDarkMemory(m)).length],
    ], memories.filter((m) => !isDarkMemory(m)).flatMap((m) => m.linkedIds)),
    signature: draft(`${data.year}，落款是你。`, [['年份', data.year]]),
  };

  const eligible: Record<StorySceneKey, boolean> = {
    cover: true,
    beginning: purchases.length > 0,
    ritual: exercises.length > 0,
    night: false,
    'ordinary-day': purchases.length + prompts.length + commits.length > 0,
    footprint: trips.length > 0,
    objects: false,
    delegation: agentEvents.length > 0,
    rescue: learning.length > 0,
    'keep-release': projects.length + commits.length > 0,
    memory: memories.length > 0,
    signature: true,
  };

  const overrides = new Map<string, StoryOverride>();
  if (audience === 'self') {
    for (const override of data.storyOverrides ?? []) {
      if (override && typeof override.text === 'string' && override.text.trim()) overrides.set(override.sceneId, override);
    }
  }

  const safePhotos: StoryPhoto[] = [];
  const seenPhotoIds = new Set<string>();
  if (audience !== 'public') {
    for (const photo of data.storyPhotos ?? []) {
      if (!photo || typeof photo.id !== 'string' || seenPhotoIds.has(photo.id) || !isSafeStoryPhotoSrc(photo.src)) continue;
      seenPhotoIds.add(photo.id);
      safePhotos.push({
        id: photo.id,
        src: photo.src,
        ...(photo.sceneId && (STORY_SCENE_KEYS as readonly string[]).includes(photo.sceneId) ? { sceneId: photo.sceneId } : {}),
        ...(audience === 'self' && typeof photo.caption === 'string' && photo.caption.trim() ? { caption: photo.caption } : {}),
      });
      if (safePhotos.length === 3) break;
    }
  }

  return STORY_SCENE_SPECS.filter((spec) => eligible[spec.key]).map((spec, index) => {
    const sceneDraft = drafts[spec.key] ?? draft(spec.title, []);
    const override = overrides.get(spec.key);
    const number = index + 1;
    return {
      id: spec.key,
      number,
      indexLabel: pad2(number),
      title: spec.title,
      headline: override ? override.text.trim().replace(/\s+/g, ' ').slice(0, 120) : sceneDraft.headline,
      lines: [],
      facts: sceneDraft.facts.slice(0, 6),
      photos: safePhotos.filter((p) => (p.sceneId ?? 'cover') === spec.key),
      evidenceIds: audience === 'self' ? unique(sceneDraft.evidenceIds).slice(0, 50) : [],
      status: sceneDraft.status,
      isDemo: data.isFictionalDemo,
    };
  });
}
