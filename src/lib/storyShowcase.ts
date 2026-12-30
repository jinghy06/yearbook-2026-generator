import { generateStoryCards, getMemoriesForAudience, isDarkMemory, PROJECT_STATE_LABELS } from './cards';
import { computeFinanceMetrics, getZonedDateParts } from './finance';
import { isHumanPromptEvent } from './agent';
import { isBotCommit } from './git';
import { buildStoryScenes } from './story';
import type {
  ExerciseSession,
  LearningActivity,
  PrivacyLevel,
  ProjectState,
  StoryCard,
  StoryPhoto,
  StoryScene,
  Transaction,
  Trip,
  YearbookData,
} from '../types/yearbook';

export type MuseumTheme = 'vault' | 'sand' | 'celadon' | 'starry' | 'slate' | 'map' | 'amber' | 'crimson' | 'medal';

export interface ShowcaseStat {
  label: string;
  value: string;
}

export interface ShowcaseEvent {
  id: string;
  date: string;
  title: string;
  value?: string;
}

export type ShowcaseViz =
  | { kind: 'cover'; totalEvents: number }
  | { kind: 'consumption'; months: number[]; categories: Array<{ label: string; value: string; ratio: number }> }
  | { kind: 'activity'; months: number[]; label: string; unit: string; segments: Array<{ label: string; value: number; color: string }> }
  | { kind: 'agent'; months: number[]; tools: Array<{ label: string; value: number }>; allow: number; deny: number; failures: number; rescued: number; passAt1: number | null }
  | { kind: 'day'; dateLabel: string; bars: Array<{ hour: number; bill: number; agent: number; git: number }>; totals: { bill: number; agent: number; git: number } }
  | { kind: 'projects'; states: Array<{ label: string; count: number; tone: string }>; retainedRatio: number | null }
  | { kind: 'memory'; months: Array<'recorded' | 'skipped' | 'dark' | 'pending'>; recordedCount: number }
  | { kind: 'persona' };

export interface SceneShowcase {
  scene: StoryScene;
  theme: MuseumTheme;
  isDark: boolean;
  gallery: string;
  kicker: string;
  exhibitTitle: string;
  bigValue: string;
  bigUnit: string;
  bigLabel: string;
  stats: ShowcaseStat[];
  events: ShowcaseEvent[];
  hasData: boolean;
  userPhoto?: StoryPhoto;
  viz: ShowcaseViz;
  primaryTag: string;
  status: StoryScene['status'];
  formulaNote: string;
  denominatorNote: string;
  missingSources: string[];
  boundaries: string[];
}

export interface PersonaCandidate {
  id: string;
  title: string;
  subtitle: string;
  note: string;
  badge: string;
  metrics: Array<{ label: string; value: string }>;
}

export interface StoryShowcaseModel {
  year: number;
  isDemo: boolean;
  audience: PrivacyLevel;
  scenes: SceneShowcase[];
  personas: PersonaCandidate[];
}

const COLORS = ['#f25c54', '#3159e8', '#23936f', '#f6c84c', '#9b5de5', '#f15bb5'];
const SENSITIVE_RE = /医疗|医院|药房|药店|心理|精神|宗教|政治|成人|殡葬|丧葬|怀孕|流产|约会/;
const pad2 = (n: number): string => String(n).padStart(2, '0');
const inYear = (iso: string, tz: string, year: number): boolean => getZonedDateParts(iso, tz).year === year;
const isSensitive = (...parts: Array<string | undefined>): boolean => SENSITIVE_RE.test(parts.filter(Boolean).join(' '));
const cleanName = (text: string): string => text.replace(/[（(]虚构[^）)]*[）)]/g, '').replace(/（虚构 prompt）/g, '').trim();
const shortText = (text: string, max = 28): string => {
  const value = cleanName(text).replace(/\s+/g, ' ');
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
};
const compactNumber = (value: number): string => new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 0 }).format(value);
const hours = (minutes: number): string => `${(minutes / 60).toFixed(minutes % 60 === 0 ? 0 : 1)} 小时`;

function visible<T extends { visibility: PrivacyLevel }>(items: readonly T[] | undefined, audience: PrivacyLevel): T[] {
  return (items ?? []).filter((item) => audience === 'self' || (audience === 'trusted' ? item.visibility !== 'self' : item.visibility === 'public'));
}

function dateLabel(iso: string, tz: string, audience: PrivacyLevel, withTime = false): string {
  const p = getZonedDateParts(iso, tz);
  if (audience === 'trusted') return `${p.month}月`;
  if (audience === 'public') return `第${Math.ceil(p.month / 3)}季度`;
  return `${p.month}/${p.day}${withTime ? ` ${pad2(p.hour)}:${pad2(p.minute)}` : ''}`;
}

function money(cents: number, audience: PrivacyLevel): string {
  const yuan = Math.round(cents / 100);
  if (audience !== 'public') return `${compactNumber(yuan)} 元`;
  if (yuan < 10000) return '1 万元内';
  if (yuan < 50000) return '1–5 万元';
  if (yuan < 100000) return '5–10 万元';
  return '10 万元以上';
}

function numOf(card: StoryCard | undefined, key: string): number {
  const value = card?.metrics[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

function ratioOf(card: StoryCard | undefined, key: string): number | null {
  const value = card?.metrics[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function monthCounts(items: readonly string[], tz: string): number[] {
  const months = Array.from({ length: 12 }, () => 0);
  for (const iso of items) months[getZonedDateParts(iso, tz).month - 1] += 1;
  return months;
}

function tripDays(trip: Trip): number {
  const start = Date.parse(`${trip.startDate.slice(0, 10)}T00:00:00Z`);
  const end = Date.parse(`${trip.endDate.slice(0, 10)}T00:00:00Z`);
  return Math.max(1, Math.round((end - start) / 86400000) + 1);
}

export function buildStoryShowcase(data: YearbookData, audience: PrivacyLevel = 'self'): StoryShowcaseModel {
  const scenes = buildStoryScenes(data, audience);
  const cards = generateStoryCards({ ...data, cardOverrides: data.cardOverrides.map((o) => (o.hidden ? { ...o, hidden: false } : o)) });
  const cardByNumber = new Map(cards.map((card) => [card.number, card]));
  const c5 = cardByNumber.get(5);
  const c6 = cardByNumber.get(6);
  const c7 = cardByNumber.get(7);
  const c8 = cardByNumber.get(8);

  const safeTransactions = data.transactions.filter((t) => inYear(t.tsAuth, t.localTz, data.year) && !isSensitive(t.category, t.merchant));
  const financeTransactions = safeTransactions.filter((t) => t.currency === 'CNY');
  const finance = computeFinanceMetrics(financeTransactions, { year: data.year });
  const purchases = safeTransactions.filter((t) => t.kind === 'purchase');
  const commits = data.gitCommits.filter((c) => !isBotCommit(c, data.settings) && inYear(c.authorTs, data.timeZone, data.year) && !(c.isFork && c.parents.length < 2));
  const prompts = data.agentEvents.filter((e) => isHumanPromptEvent(e) && inYear(e.ts, e.localTz, data.year));
  const agentEvents = data.agentEvents.filter((e) => inYear(e.ts, e.localTz, data.year));
  const toolCalls = agentEvents.filter((e) => e.kind === 'tool_call' && !e.isSidechain);
  const exercises = visible(data.exerciseSessions, audience).filter((e) => inYear(e.date, data.timeZone, data.year));
  const trips = visible(data.trips, audience).filter((t) => inYear(t.startDate, data.timeZone, data.year)).sort((a, b) => a.startDate.localeCompare(b.startDate));
  const learning = visible(data.learningActivities, audience).filter((a) => inYear(a.date, data.timeZone, data.year));
  const memories = getMemoriesForAudience(data.memories, audience).filter((m) => !m.skipped && m.text.trim()).sort((a, b) => (a.month ?? 99) - (b.month ?? 99));
  const projects = data.projects.filter((p) => !p.isFork);

  const monthlyConsumption = Array.from({ length: 12 }, (_, i) => finance.monthly[i + 1]?.netConsumptionCents ?? 0);
  const categoryRows = Object.entries(finance.byCategory)
    .filter(([, row]) => row.netCents > 0)
    .sort((a, b) => b[1].netCents - a[1].netCents)
    .slice(0, 4);
  const maxCategory = Math.max(1, ...categoryRows.map(([, row]) => row.netCents));
  const topPurchases = [...purchases].sort((a, b) => b.amountCents - a.amountCents || b.tsAuth.localeCompare(a.tsAuth)).slice(0, 3);

  const exerciseTypes: Record<ExerciseSession['type'], string> = { running: '跑步', cycling: '骑行', swimming: '游泳', hiking: '徒步', strength: '力量', other: '其他' };
  const exerciseSegments = (Object.keys(exerciseTypes) as ExerciseSession['type'][]).map((type, index) => ({
    label: exerciseTypes[type], value: exercises.filter((e) => e.type === type).length, color: COLORS[index],
  })).filter((s) => s.value > 0).sort((a, b) => b.value - a.value);
  const learningTypes: Record<LearningActivity['type'], string> = { reading: '阅读', course: '课程', practice: '练习' };
  const learningSegments = (Object.keys(learningTypes) as LearningActivity['type'][]).map((type, index) => ({
    label: learningTypes[type], value: learning.filter((a) => a.type === type).length, color: COLORS[index],
  })).filter((s) => s.value > 0).sort((a, b) => b.value - a.value);
  const destinations = [...new Set(trips.map((t) => t.destination))];
  const destinationSegments = destinations.map((name, index) => ({ label: name, value: trips.filter((t) => t.destination === name).length, color: COLORS[index % COLORS.length] }));

  const dayBuckets = new Map<string, { bill: Transaction[]; agent: typeof prompts; git: typeof commits }>();
  const touchDay = (key: string) => {
    let bucket = dayBuckets.get(key);
    if (!bucket) {
      bucket = { bill: [], agent: [], git: [] };
      dayBuckets.set(key, bucket);
    }
    return bucket;
  };
  const dayKey = (iso: string, tz: string) => {
    const p = getZonedDateParts(iso, tz);
    return `${p.year}-${pad2(p.month)}-${pad2(p.day)}`;
  };
  for (const t of purchases) touchDay(dayKey(t.tsAuth, t.localTz)).bill.push(t);
  for (const e of prompts) touchDay(dayKey(e.ts, e.localTz)).agent.push(e);
  for (const c of commits) touchDay(dayKey(c.authorTs, data.timeZone)).git.push(c);
  const topDay = [...dayBuckets.entries()].map(([key, value]) => ({
    key, value,
    sources: Number(value.bill.length > 0) + Number(value.agent.length > 0) + Number(value.git.length > 0),
    total: value.bill.length + value.agent.length + value.git.length,
  })).sort((a, b) => b.sources - a.sources || b.total - a.total || a.key.localeCompare(b.key))[0];
  const dayBars = Array.from({ length: 24 }, (_, hour) => ({
    hour,
    bill: topDay?.value.bill.filter((t) => getZonedDateParts(t.tsAuth, t.localTz).hour === hour).length ?? 0,
    agent: topDay?.value.agent.filter((e) => getZonedDateParts(e.ts, e.localTz).hour === hour).length ?? 0,
    git: topDay?.value.git.filter((c) => getZonedDateParts(c.authorTs, data.timeZone).hour === hour).length ?? 0,
  }));
  const dayEvents: ShowcaseEvent[] = [];
  if (topDay) {
    for (const t of [...topDay.value.bill].sort((a, b) => a.tsAuth.localeCompare(b.tsAuth))) {
      dayEvents.push({
        id: t.id, date: dateLabel(t.tsAuth, t.localTz, audience, true),
        title: shortText(audience === 'self' ? t.merchant || t.category : t.category, 20),
        value: money(t.amountCents, audience),
      });
    }
    for (const e of topDay.value.agent) {
      dayEvents.push({
        id: e.id, date: dateLabel(e.ts, e.localTz, audience, true),
        title: shortText(audience === 'self' ? e.promptText || 'Agent 协作' : 'Agent 协作', 24),
        value: '对话',
      });
    }
    for (const c of topDay.value.git) {
      dayEvents.push({ id: c.sha, date: dateLabel(c.authorTs, data.timeZone, audience, true), title: shortText(audience === 'self' ? c.message : '代码提交', 24), value: '提交' });
    }
  }

  const memoryMonths = Array.from({ length: 12 }, (_, index) => {
    const month = index + 1;
    const memory = memories.find((m) => m.month === month);
    if (!memory) return 'pending' as const;
    if (memory.isDarkCard || !memory.allowEvidenceLink) return audience === 'self' ? 'dark' as const : 'recorded' as const;
    return 'recorded' as const;
  });

  const topicStats = [
    purchases.length ? { label: '消费', value: `${purchases.length} 笔` } : null,
    exercises.length ? { label: '运动', value: `${exercises.length} 次` } : null,
    trips.length ? { label: '旅行', value: `${trips.length} 段` } : null,
    learning.length ? { label: '学习', value: `${learning.length} 项` } : null,
    projects.length ? { label: '项目', value: `${projects.length} 个` } : null,
    memories.length ? { label: '手记', value: `${memories.length} 篇` } : null,
  ].filter((s): s is ShowcaseStat => Boolean(s));
  const totalEvents = purchases.length + exercises.length + trips.length + learning.length + prompts.length + commits.length + memories.length;

  const common = (scene: StoryScene, theme: MuseumTheme, primaryTag = '原始记录') => ({
    theme,
    isDark: theme === 'vault',
    gallery: `${scene.title} · 年度生活报告`,
    kicker: scene.title,
    exhibitTitle: scene.title,
    primaryTag,
    status: scene.status,
    formulaNote: '按当前受众可见的年内记录汇总。',
    denominatorNote: `${scene.facts[0]?.value ?? '—'} 条主题记录。`,
    missingSources: [],
    boundaries: [],
  });

  const items = scenes.map((scene): SceneShowcase => {
    const base = common(scene, 'sand');
    const userPhoto = audience === 'public' ? undefined : scene.photos[0];
    if (scene.id === 'cover') {
      return {
        ...base, ...common(scene, 'vault'), scene, userPhoto,
        bigValue: compactNumber(totalEvents), bigUnit: '条年度记录', bigLabel: `${topicStats.length} 个生活主题`,
        stats: topicStats, events: [], hasData: totalEvents > 0, viz: { kind: 'cover', totalEvents },
      };
    }
    if (scene.id === 'beginning') {
      return {
        ...base, scene, userPhoto,
        bigValue: audience === 'public' ? money(finance.netConsumptionCents, audience).replace('元', '') : compactNumber(Math.round(finance.netConsumptionCents / 100)),
        bigUnit: audience === 'public' ? '' : '元', bigLabel: '年度净消费',
        stats: [
          { label: '消费记录', value: `${purchases.length} 笔` },
          { label: '消费品类', value: `${Object.keys(finance.byCategory).length} 类` },
          { label: '活跃月份', value: `${monthlyConsumption.filter((v) => v !== 0).length} 个月` },
        ],
        events: topPurchases.map((t) => ({
          id: t.id, date: dateLabel(t.tsAuth, t.localTz, audience),
          title: shortText(audience === 'self' ? t.merchant || t.category : t.category, 20), value: money(t.amountCents, audience),
        })),
        hasData: purchases.length > 0,
        viz: { kind: 'consumption', months: monthlyConsumption, categories: categoryRows.map(([label, row]) => ({ label, value: money(row.netCents, audience), ratio: row.netCents / maxCategory })) },
        formulaNote: '购买与手续费减退款，转账、还款与投资不计入。',
      };
    }
    if (scene.id === 'ritual') {
      const minutes = exercises.reduce((sum, e) => sum + e.durationMinutes, 0);
      const distance = exercises.reduce((sum, e) => sum + (e.distanceKm ?? 0), 0);
      return {
        ...base, ...common(scene, 'celadon', '我的补录'), scene, userPhoto,
        bigValue: String(exercises.length), bigUnit: '次', bigLabel: '运动记录',
        stats: [
          { label: '记录时长', value: hours(minutes) },
          { label: '记录距离', value: distance > 0 ? `${distance.toFixed(1)} 公里` : '—' },
          { label: '活跃月份', value: `${new Set(exercises.map((e) => getZonedDateParts(e.date, data.timeZone).month)).size} 个月` },
        ],
        events: [...exercises].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3).map((e) => ({
          id: e.id, date: dateLabel(e.date, data.timeZone, audience), title: shortText(e.title, 22),
          value: `${e.durationMinutes} 分钟${e.distanceKm ? ` · ${e.distanceKm} 公里` : ''}`,
        })),
        hasData: exercises.length > 0,
        viz: { kind: 'activity', months: monthCounts(exercises.map((e) => e.date), data.timeZone), label: '逐月运动', unit: '次', segments: exerciseSegments },
      };
    }
    if (scene.id === 'footprint') {
      const days = trips.reduce((sum, t) => sum + tripDays(t), 0);
      return {
        ...base, ...common(scene, 'map', '我的补录'), scene, userPhoto,
        bigValue: String(trips.length), bigUnit: '段', bigLabel: '年度旅行',
        stats: [
          { label: '目的地', value: `${destinations.length} 个` },
          { label: '旅行天数', value: `${days} 天` },
          { label: '最长一段', value: `${Math.max(...trips.map(tripDays))} 天` },
        ],
        events: [...trips].reverse().slice(0, 3).map((t) => ({
          id: t.id, date: `${dateLabel(t.startDate, data.timeZone, audience)}${audience === 'self' ? `–${dateLabel(t.endDate, data.timeZone, audience)}` : ''}`,
          title: shortText(t.title, 22), value: `${t.destination} · ${tripDays(t)} 天`,
        })),
        hasData: trips.length > 0,
        viz: { kind: 'activity', months: monthCounts(trips.map((t) => t.startDate), data.timeZone), label: '逐月出发', unit: '段', segments: destinationSegments },
      };
    }
    if (scene.id === 'rescue') {
      const minutes = learning.reduce((sum, a) => sum + a.durationMinutes, 0);
      return {
        ...base, ...common(scene, 'amber', '我的补录'), scene, userPhoto,
        bigValue: String(learning.length), bigUnit: '项', bigLabel: '学习记录',
        stats: [
          { label: '记录时长', value: hours(minutes) },
          { label: '已经完成', value: `${learning.filter((a) => a.status === 'completed').length} 项` },
          { label: '正在进行', value: `${learning.filter((a) => a.status === 'in_progress').length} 项` },
        ],
        events: [...learning].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3).map((a) => ({
          id: a.id, date: dateLabel(a.date, data.timeZone, audience), title: shortText(a.title, 24),
          value: `${learningTypes[a.type]} · ${a.status === 'completed' ? '完成' : '进行中'}`,
        })),
        hasData: learning.length > 0,
        viz: { kind: 'activity', months: monthCounts(learning.map((a) => a.date), data.timeZone), label: '逐月学习', unit: '项', segments: learningSegments },
      };
    }
    if (scene.id === 'keep-release') {
      const order: Array<[ProjectState, string]> = [
        ['newborn', '#f25c54'], ['in_progress', '#3159e8'], ['long_running', '#23936f'],
        ['restarted', '#f6c84c'], ['hibernating', '#9b5de5'], ['laid_down', '#78838f'],
      ];
      const states = order.map(([key, tone]) => ({
        label: PROJECT_STATE_LABELS[key],
        count: numOf(c8, `state${key === 'newborn' ? 'Newborn' : key === 'in_progress' ? 'InProgress' : key === 'long_running' ? 'LongRunning' : key === 'restarted' ? 'Restarted' : key === 'hibernating' ? 'Hibernating' : 'LaidDown'}`),
        tone,
      }));
      const projectEvents: ShowcaseEvent[] = [...projects].sort((a, b) => (b.lastActiveAt ?? b.createdAt).localeCompare(a.lastActiveAt ?? a.createdAt)).slice(0, 3).map((p) => ({
        id: p.id, date: dateLabel(p.lastActiveAt ?? p.createdAt, data.timeZone, audience),
        title: shortText(audience === 'self' || !p.isPrivateRepo ? p.name : '私密项目', 22),
        value: p.restartCount ? `重启 ${p.restartCount} 次` : p.manualState === 'laid_down' ? '已放下' : p.manualState === 'hibernating' ? '冬眠中' : '进行中',
      }));
      for (const c of [...commits].sort((a, b) => b.authorTs.localeCompare(a.authorTs))) {
        if (projectEvents.length >= 3) break;
        projectEvents.push({ id: c.sha, date: dateLabel(c.authorTs, data.timeZone, audience), title: shortText(audience === 'self' ? c.message : '代码提交', 22), value: '提交' });
      }
      return {
        ...base, ...common(scene, 'slate'), scene, userPhoto,
        bigValue: String(projects.length || commits.length), bigUnit: projects.length ? '个' : '次', bigLabel: projects.length ? '登记项目' : '有效提交',
        stats: [
          { label: '有效提交', value: `${commits.length} 次` },
          { label: '活跃月份', value: `${new Set(commits.map((c) => getZonedDateParts(c.authorTs, data.timeZone).month)).size} 个月` },
          { label: '拉取请求', value: `${data.gitPullRequests.length} 个` },
        ],
        events: projectEvents, hasData: projects.length + commits.length > 0,
        viz: { kind: 'projects', states, retainedRatio: ratioOf(c7, 'approxRetainedRatio') },
      };
    }
    if (scene.id === 'ordinary-day') {
      const totals = topDay ? { bill: topDay.value.bill.length, agent: topDay.value.agent.length, git: topDay.value.git.length } : { bill: 0, agent: 0, git: 0 };
      const total = totals.bill + totals.agent + totals.git;
      return {
        ...base, ...common(scene, 'starry'), scene, userPhoto,
        bigValue: String(total), bigUnit: '条', bigLabel: topDay ? dateLabel(topDay.key, data.timeZone, audience) : '普通一天',
        stats: [{ label: '消费', value: `${totals.bill} 笔` }, { label: 'Agent 对话', value: `${totals.agent} 轮` }, { label: '代码提交', value: `${totals.git} 次` }],
        events: dayEvents.slice(0, 3), hasData: total > 0,
        viz: { kind: 'day', dateLabel: topDay ? dateLabel(topDay.key, data.timeZone, audience) : '', bars: dayBars, totals },
        formulaNote: '同一天的消费、人类对话与有效提交按本地小时并列。',
      };
    }
    if (scene.id === 'delegation') {
      const humanTurns = numOf(c5, 'humanTurns') || prompts.length;
      const tools = [...toolCalls.reduce((map, e) => map.set(e.toolName || '其他', (map.get(e.toolName || '其他') ?? 0) + 1), new Map<string, number>()).entries()]
        .sort((a, b) => b[1] - a[1]).slice(0, 4).map(([label, value]) => ({ label, value }));
      return {
        ...base, ...common(scene, 'crimson'), scene, userPhoto,
        bigValue: String(humanTurns), bigUnit: '轮', bigLabel: '人类对话',
        stats: [
          { label: '协作会话', value: `${new Set(agentEvents.map((e) => e.sessionId)).size} 个` },
          { label: '工具调用', value: `${toolCalls.length} 次` },
          { label: '失败后跑通', value: `${numOf(c6, 'rescuedCount')} 件` },
        ],
        events: [...prompts].sort((a, b) => b.ts.localeCompare(a.ts)).slice(0, 3).map((e) => ({
          id: e.id, date: dateLabel(e.ts, e.localTz, audience),
          title: shortText(audience === 'self' ? e.promptText || 'Agent 协作' : e.taskLayer === 'exploration' ? '探索任务' : '编码任务', 28),
          value: e.sourceTool,
        })),
        hasData: agentEvents.length > 0,
        viz: {
          kind: 'agent', months: monthCounts([...prompts.map((e) => e.ts), ...toolCalls.map((e) => e.ts)], data.timeZone), tools,
          allow: numOf(c5, 'allowCount'), deny: numOf(c5, 'denyCount'), failures: numOf(c6, 'failureCount'), rescued: numOf(c6, 'rescuedCount'), passAt1: ratioOf(c5, 'codingPassAt1'),
        },
        formulaNote: '只合并人类对话、会话、工具与验证记录，Agent 内容仅此一页。',
      };
    }
    if (scene.id === 'memory') {
      return {
        ...base, ...common(scene, 'sand', '我的补录'), scene, userPhoto,
        bigValue: String(memories.length), bigUnit: '篇', bigLabel: '手写生活',
        stats: [
          { label: '覆盖月份', value: `${new Set(memories.map((m) => m.month).filter(Boolean)).size} 个月` },
          { label: '暗卡', value: `${memories.filter((m) => isDarkMemory(m)).length} 张` },
          { label: '最近记录', value: memories.length ? `${memories[memories.length - 1].month ?? '—'} 月` : '—' },
        ],
        events: [...memories].reverse().slice(0, 3).map((m) => ({
          id: m.id, date: m.month ? `${m.month} 月` : '年内', title: shortText(m.text, 32), value: m.theme || '生活手记',
        })),
        hasData: memories.length > 0,
        viz: { kind: 'memory', months: memoryMonths, recordedCount: memories.length },
      };
    }
    return {
      ...base, ...common(scene, 'medal', '我的补录'), scene, userPhoto,
      bigValue: '', bigUnit: '', bigLabel: '', stats: topicStats.slice(0, 3), events: [], hasData: true, viz: { kind: 'persona' },
    };
  });

  const personas = buildPersonaCandidates(data, audience, {
    humanTurns: prompts.length, commits, prompts, projectCount: projects.length,
    exerciseCount: exercises.length, tripCount: trips.length, learningCount: learning.length,
    recordedMonthsCount: memories.length, anchorsFound: topicStats.length,
  });
  return { year: data.year, isDemo: data.isFictionalDemo, audience, scenes: items, personas };
}

interface PersonaInputs {
  humanTurns: number;
  commits: YearbookData['gitCommits'];
  prompts: YearbookData['agentEvents'];
  projectCount: number;
  exerciseCount: number;
  tripCount: number;
  learningCount: number;
  recordedMonthsCount: number;
  anchorsFound: number;
}

export function buildPersonaCandidates(data: YearbookData, audience: PrivacyLevel, input: Partial<PersonaInputs> = {}): PersonaCandidate[] {
  const prompts = input.prompts ?? data.agentEvents.filter((e) => isHumanPromptEvent(e) && inYear(e.ts, e.localTz, data.year));
  const commits = input.commits ?? data.gitCommits.filter((c) => !isBotCommit(c, data.settings) && inYear(c.authorTs, data.timeZone, data.year));
  const base: PersonaInputs = {
    humanTurns: input.humanTurns ?? prompts.length,
    commits,
    prompts,
    projectCount: input.projectCount ?? data.projects.length,
    exerciseCount: input.exerciseCount ?? visible(data.exerciseSessions, audience).filter((e) => inYear(e.date, data.timeZone, data.year)).length,
    tripCount: input.tripCount ?? visible(data.trips, audience).filter((t) => inYear(t.startDate, data.timeZone, data.year)).length,
    learningCount: input.learningCount ?? visible(data.learningActivities, audience).filter((a) => inYear(a.date, data.timeZone, data.year)).length,
    recordedMonthsCount: input.recordedMonthsCount ?? getMemoriesForAudience(data.memories, audience).filter((m) => !m.skipped && m.text.trim()).length,
    anchorsFound: input.anchorsFound ?? 0,
  };
  const list: PersonaCandidate[] = [];
  const push = (p: PersonaCandidate) => { if (!list.some((x) => x.id === p.id)) list.push(p); };
  if (base.exerciseCount >= 8) push({ id: 'movement-collector', title: '风里的行动派', badge: '活力纪念章', subtitle: `${base.exerciseCount} 次运动，把活力留在日常`, note: '', metrics: [{ label: '运动', value: `${base.exerciseCount} 次` }, { label: '主题', value: '身体与活力' }] });
  if (base.tripCount >= 2) push({ id: 'journey-collector', title: '远方收藏家', badge: '旅行纪念章', subtitle: `${base.tripCount} 段旅行，认真看过别处`, note: '', metrics: [{ label: '旅行', value: `${base.tripCount} 段` }, { label: '主题', value: '路上风景' }] });
  if (base.learningCount >= 4) push({ id: 'curiosity-keeper', title: '好奇心保管员', badge: '学习纪念章', subtitle: `${base.learningCount} 项学习，让好奇有了下文`, note: '', metrics: [{ label: '学习', value: `${base.learningCount} 项` }, { label: '主题', value: '持续输入' }] });
  if (base.commits.length >= 15) push({ id: 'code-runner', title: '作品长跑者', badge: '造物纪念章', subtitle: `${base.commits.length} 次有效提交，让想法落地`, note: '', metrics: [{ label: '有效提交', value: `${base.commits.length} 次` }, { label: '活跃月份', value: `${new Set(base.commits.map((c) => getZonedDateParts(c.authorTs, data.timeZone).month)).size} 个` }] });
  if (base.humanTurns >= 20) push({ id: 'agent-conductor', title: '协作指挥家', badge: '协作纪念章', subtitle: `${base.humanTurns} 轮对话，方向始终在你手里`, note: '', metrics: [{ label: '人类对话', value: `${base.humanTurns} 轮` }, { label: '主题', value: '人与 Agent' }] });
  if (base.recordedMonthsCount >= 3) push({ id: 'memory-keeper', title: '生活拾光人', badge: '记忆纪念章', subtitle: `${base.recordedMonthsCount} 篇手记，把日子写具体`, note: '', metrics: [{ label: '生活手记', value: `${base.recordedMonthsCount} 篇` }, { label: '来源', value: '亲手写下' }] });
  push({ id: 'life-collector', title: '生活收藏家', badge: '年度纪念章', subtitle: `${base.anchorsFound} 个主题，拼成这一年`, note: '', metrics: [{ label: '生活主题', value: `${base.anchorsFound} 个` }, { label: '年份', value: String(data.year) }] });
  push({ id: 'self-author', title: '亲笔落款人', badge: '署名纪念章', subtitle: `${data.year}，由你亲自落款`, note: '', metrics: [{ label: '年份', value: String(data.year) }, { label: '报告', value: '年度生活' }] });
  return list;
}
