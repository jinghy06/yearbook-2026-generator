import { generateStoryCards, PROJECT_STATE_LABELS } from './cards';
import { getZonedDateParts } from './finance';
import { isHumanPromptEvent } from './agent';
import { isBotCommit } from './git';
import { buildStoryScenes } from './story';
import type {
  PrivacyLevel,
  ProjectState,
  StoryCard,
  StoryPhoto,
  StoryScene,
  StorySceneKey,
  Transaction,
  YearbookData,
} from '../types/yearbook';

export type MuseumTheme =
  | 'vault'
  | 'sand'
  | 'celadon'
  | 'starry'
  | 'slate'
  | 'map'
  | 'amber'
  | 'crimson'
  | 'medal';

export interface ShowcaseStat {
  label: string;
  value: string;
}

export type ShowcaseViz =
  | { kind: 'cover'; anchorCount: number; totalEvents: number }
  | { kind: 'anchors'; items: Array<{ label: string; value: string; active: boolean }>; spanText: string }
  | { kind: 'habit'; months: number[]; medianTime: string; categoryLabel: string; merchantLabel?: string }
  | { kind: 'night'; clockText: string; hour: number | null; nightCount: number; monthBuckets: number[] }
  | {
      kind: 'day';
      dateLabel: string;
      bars: Array<{ hour: number; bill: number; agent: number; git: number }>;
      totals: { bill: number; agent: number; git: number };
      roleLabel?: string;
    }
  | { kind: 'footprint'; cities: Array<{ name: string; count: number; x: number; y: number }>; totalMentions: number }
  | { kind: 'objects'; counts: Array<{ label: string; count: number }> }
  | { kind: 'delegation'; allow: number; deny: number; p50: string; p90: string; passAt1: number | null }
  | { kind: 'rescue'; rate: number | null; failureCount: number; rescuedCount: number }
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

const pad2 = (n: number): string => String(n).padStart(2, '0');

function inYear(iso: string, tz: string, year: number): boolean {
  return getZonedDateParts(iso, tz).year === year;
}

function localDayKey(iso: string, tz: string): string {
  const p = getZonedDateParts(iso, tz);
  return `${p.year}-${pad2(p.month)}-${pad2(p.day)}`;
}

const SENSITIVE_RE = /医疗|医院|药房|药店|心理|精神|宗教|政治|成人|殡葬|丧葬|怀孕|流产|约会/;
const isSensitive = (...parts: Array<string | undefined>): boolean => SENSITIVE_RE.test(parts.filter(Boolean).join(' '));
const isSubscription = (t: Transaction): boolean => Boolean(t.subscriptionId?.trim()) || /订阅/.test(t.category);
const pctText = (ratio: number | null): string => (ratio === null ? '—' : `${Math.round(ratio * 100)}%`);

/** Approximate positions on a 360x280 schematic star-map (decorative constellation projection, not navigation). */
const CITY_POINTS: Record<string, [number, number]> = {
  北京: [252, 74], 天津: [264, 84], 上海: [304, 132], 重庆: [204, 156], 成都: [176, 146], 广州: [254, 212],
  深圳: [264, 220], 杭州: [292, 142], 苏州: [298, 134], 南京: [282, 126], 武汉: [244, 146], 西安: [212, 122],
  长沙: [240, 170], 厦门: [284, 192], 青岛: [278, 102], 郑州: [246, 110], 合肥: [272, 128], 福州: [278, 176],
  济南: [260, 94], 宁波: [300, 146], 无锡: [290, 130], 南昌: [258, 160], 昆明: [156, 192], 贵阳: [192, 178],
  南宁: [216, 206], 沈阳: [284, 48], 大连: [276, 62], 哈尔滨: [308, 22], 长春: [296, 34], 太原: [236, 90],
  石家庄: [246, 88], 兰州: [184, 110], 乌鲁木齐: [88, 58], 拉萨: [108, 156], 海口: [240, 248], 三亚: [236, 262],
  香港: [266, 224], 澳门: [258, 224], 台北: [306, 180], 洛阳: [232, 112], 大理: [146, 188], 桂林: [226, 194],
  珠海: [256, 218], 东莞: [260, 214], 佛山: [250, 210], 泉州: [282, 186], 香港特别行政区: [266, 224],
};

function hashString(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i += 1) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

function cityPoint(name: string, index: number): { x: number; y: number } {
  const key = name.trim();
  if (CITY_POINTS[key]) return { x: CITY_POINTS[key][0], y: CITY_POINTS[key][1] };
  const short = key.replace(/市$/, '');
  if (CITY_POINTS[short]) return { x: CITY_POINTS[short][0], y: CITY_POINTS[short][1] };
  const h = hashString(key || String(index));
  return { x: 96 + (h % 190), y: 70 + ((h >>> 8) % 120) };
}

function numOf(card: StoryCard | undefined, key: string): number {
  const v = card?.metrics[key];
  return typeof v === 'number' && Number.isFinite(v) ? v : 0;
}

function ratioOf(card: StoryCard | undefined, key: string): number | null {
  const v = card?.metrics[key];
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

export function buildStoryShowcase(data: YearbookData, audience: PrivacyLevel = 'self'): StoryShowcaseModel {
  const scenes = buildStoryScenes(data, audience);
  const cards = generateStoryCards({
    ...data,
    cardOverrides: data.cardOverrides.map((o) => (o.hidden ? { ...o, hidden: false } : o)),
  });
  const cardByNumber = new Map(cards.map((c) => [c.number, c]));

  const purchases = data.transactions.filter(
    (t) => t.kind === 'purchase' && inYear(t.tsAuth, t.localTz, data.year) && !isSensitive(t.category, t.merchant),
  );
  const nonSubPurchases = purchases.filter((t) => !isSubscription(t) && t.currency === 'CNY');
  const commits = data.gitCommits.filter(
    (c) => !isBotCommit(c, data.settings) && inYear(c.authorTs, data.timeZone, data.year) && !(c.isFork && c.parents.length < 2),
  );
  const prompts = data.agentEvents.filter((e) => isHumanPromptEvent(e) && inYear(e.ts, e.localTz, data.year));

  // Night events (22:00-06:00 local time), aligned with buildNightDraft candidate pool
  const nightEvents: Array<{ ts: string; tz: string }> = [];
  for (const t of purchases) nightEvents.push({ ts: t.tsAuth, tz: t.localTz });
  for (const c of commits) nightEvents.push({ ts: c.authorTs, tz: data.timeZone });
  for (const e of data.agentEvents) {
    if (!inYear(e.ts, e.localTz, data.year)) continue;
    if (isHumanPromptEvent(e)) nightEvents.push({ ts: e.ts, tz: e.localTz });
    else if (e.kind === 'permission_decision' && (e.decision === 'allow' || e.decision === 'deny')) nightEvents.push({ ts: e.ts, tz: e.localTz });
    else if (e.kind === 'tool_call' && !e.isSidechain) nightEvents.push({ ts: e.ts, tz: e.localTz });
  }
  const nightOnly = nightEvents
    .filter((n) => {
      const h = getZonedDateParts(n.ts, n.tz).hour;
      return h >= 22 || h < 6;
    })
    .sort((a, b) => Date.parse(b.ts) - Date.parse(a.ts));
  const nightMonths = Array.from({ length: 12 }, (_, m) =>
    nightOnly.filter((n) => getZonedDateParts(n.ts, n.tz).month === m + 1).length,
  );
  const latestNight = nightOnly[0];
  const nightParts = latestNight ? getZonedDateParts(latestNight.ts, latestNight.tz) : null;

  // Featured day: most cross-source active non-sensitive day
  const dayBuckets = new Map<string, { bill: number[]; agent: number[]; git: number[] }>();
  const touchDay = (key: string) => {
    let b = dayBuckets.get(key);
    if (!b) {
      b = { bill: [], agent: [], git: [] };
      dayBuckets.set(key, b);
    }
    return b;
  };
  const sensitiveDays = new Set(
    data.transactions
      .filter((t) => t.kind === 'purchase' && inYear(t.tsAuth, t.localTz, data.year) && isSensitive(t.category, t.merchant))
      .map((t) => localDayKey(t.tsAuth, t.localTz)),
  );
  for (const t of purchases) {
    const k = localDayKey(t.tsAuth, t.localTz);
    if (!sensitiveDays.has(k)) touchDay(k).bill.push(getZonedDateParts(t.tsAuth, t.localTz).hour);
  }
  for (const e of prompts) {
    const k = localDayKey(e.ts, e.localTz);
    if (!sensitiveDays.has(k)) touchDay(k).agent.push(getZonedDateParts(e.ts, e.localTz).hour);
  }
  for (const c of commits) {
    const k = localDayKey(c.authorTs, data.timeZone);
    if (!sensitiveDays.has(k)) touchDay(k).git.push(getZonedDateParts(c.authorTs, data.timeZone).hour);
  }
  const rankedDays = [...dayBuckets.entries()]
    .map(([key, v]) => ({ key, sources: (v.bill.length ? 1 : 0) + (v.agent.length ? 1 : 0) + (v.git.length ? 1 : 0), total: v.bill.length + v.agent.length + v.git.length, v }))
    .filter((d) => d.sources >= 2)
    .sort((a, b) => b.sources - a.sources || b.total - a.total || a.key.localeCompare(b.key));
  const topDay = rankedDays[0];
  const dayBars = Array.from({ length: 24 }, (_, hour) => ({
    hour,
    bill: topDay ? topDay.v.bill.filter((h) => h === hour).length : 0,
    agent: topDay ? topDay.v.agent.filter((h) => h === hour).length : 0,
    git: topDay ? topDay.v.git.filter((h) => h === hour).length : 0,
  }));
  const c11 = cardByNumber.get(11);
  const roleLabel = typeof c11?.metrics.roleLabel === 'string' && c11.metrics.roleLabel !== '待本人命名' ? c11.metrics.roleLabel : undefined;

  // Cities
  const cityCounts = new Map<string, number>();
  if (audience !== 'public') {
    for (const t of purchases) {
      const city = t.city?.trim();
      if (city) cityCounts.set(city, (cityCounts.get(city) ?? 0) + 1);
    }
    const visibleMems = data.memories.filter((m) => !m.skipped && m.text.trim() && (audience === 'self' || (m.visibility === 'public' && m.bystanderConsent && m.allowEvidenceLink && !m.isDarkCard)));
    for (const m of visibleMems) {
      const city = m.city?.trim();
      if (city) cityCounts.set(city, (cityCounts.get(city) ?? 0) + 1);
    }
  }
  const sortedCities = [...cityCounts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const cityTotal = sortedCities.reduce((s, [, c]) => s + c, 0);

  // Ritual category & monthly counts
  const catCounts = new Map<string, Transaction[]>();
  for (const t of nonSubPurchases) {
    const arr = catCounts.get(t.category) ?? [];
    arr.push(t);
    catCounts.set(t.category, arr);
  }
  const ritualItems = [...catCounts.entries()]
    .filter(([, arr]) => arr.length >= 2)
    .sort((a, b) => b[1].length - a[1].length)[0]?.[1] ?? [];
  const ritualMonths = Array.from({ length: 12 }, (_, m) => ritualItems.filter((t) => getZonedDateParts(t.tsAuth, t.localTz).month === m + 1).length);
  const ritualTimes = ritualItems
    .map((t) => { const p = getZonedDateParts(t.tsAuth, t.localTz); return p.hour * 60 + p.minute; })
    .sort((a, b) => a - b);
  const ritualMid = Math.floor(ritualTimes.length / 2);
  const ritualMedianMin = ritualTimes.length ? (ritualTimes.length % 2 ? ritualTimes[ritualMid] : (ritualTimes[ritualMid - 1] + ritualTimes[ritualMid]) / 2) : null;
  const ritualMedianTime = ritualMedianMin === null ? '—' : `${pad2(Math.floor(ritualMedianMin / 60))}:${pad2(Math.round(ritualMedianMin % 60))}`;
  const ritualCatRaw = ritualItems[0]?.category ?? '';
  const ritualCat: string = !ritualCatRaw || audience === 'public' || isSensitive(ritualCatRaw) ? '日常品类' : ritualCatRaw;

  const c1 = cardByNumber.get(1);
  const c2 = cardByNumber.get(2);
  const c4 = cardByNumber.get(4);
  const c5 = cardByNumber.get(5);
  const c6 = cardByNumber.get(6);
  const c7 = cardByNumber.get(7);
  const c8 = cardByNumber.get(8);
  const c12 = cardByNumber.get(12);

  const humanTurns = numOf(c5, 'humanTurns');
  const allow = numOf(c5, 'allowCount');
  const deny = numOf(c5, 'denyCount');
  const passAt1 = ratioOf(c5, 'codingPassAt1');
  const failureCount = numOf(c6, 'failureCount');
  const rescuedCount = numOf(c6, 'rescuedCount');
  const rescueRate = ratioOf(c6, 'rescueRate');
  const projectCount = numOf(c8, 'projectCount');
  const retainedRatio = ratioOf(c7, 'approxRetainedRatio');

  const memoryMonths = Array.from({ length: 12 }, (_, idx) => {
    const month = idx + 1;
    const m = data.memories.find((item) => item.month === month);
    if (!m || m.skipped || !m.text.trim()) return (m?.skipped ? 'skipped' : 'pending') as 'skipped' | 'pending';
    if (m.isDarkCard || !m.allowEvidenceLink) return (audience === 'self' ? 'dark' : 'recorded') as 'dark' | 'recorded';
    return 'recorded' as const;
  });
  const recordedMonthsCount = memoryMonths.filter((x) => x === 'recorded' || x === 'dark').length;

  const personaCandidates = buildPersonaCandidates(data, audience, {
    humanTurns, allow, deny, commits, prompts, nightCount: nightOnly.length,
    cityCount: audience === 'public' ? 0 : sortedCities.length, cityTotal,
    ritualCat, ritualCount: ritualItems.length, ritualMedianTime,
    projectCount, rescueRate, failureCount, rescuedCount,
    recordedMonthsCount, anchorsFound: numOf(c1, 'anchorsFound'),
    publicCountBucket: audience === 'public',
  });

  const missingFor = (card?: StoryCard) => (card && card.back.missingSources.length > 0 ? card.back.missingSources : []);

  const photosFor = (scene: StoryScene): StoryPhoto | undefined =>
    audience === 'public' ? undefined : scene.photos[0];

  const meta: Record<StorySceneKey, Omit<SceneShowcase, 'scene' | 'userPhoto'>> = {
    cover: (() => {
      const anchorsFound = numOf(c1, 'anchorsFound');
      return {
        theme: 'vault', isDark: true, gallery: '封面 · 年度报告',
        kicker: `${data.year} 年度报告`, exhibitTitle: '年度agent报告',
        bigValue: String(anchorsFound || '—'), bigUnit: anchorsFound ? '/ 3' : '',
        bigLabel: anchorsFound ? `${anchorsFound} / 3 枚时间锚点已入藏` : '展馆等你补入藏品',
        stats: [
          { label: '有效开销锚点', value: numOf(c1, 'firstNonEssentialDate') ? '已入藏' : '留白' },
          { label: 'Agent 对话锚点', value: numOf(c1, 'firstPromptDate') ? '已入藏' : '留白' },
          { label: '代码提交锚点', value: numOf(c1, 'firstCommitDate') ? '已入藏' : '留白' },
        ],
        hasData: scenes[0].status !== 'awaiting_input',
        viz: { kind: 'cover', anchorCount: anchorsFound, totalEvents: purchases.length + prompts.length + commits.length },
        primaryTag: '原始记录', status: scenes[0].status,
        formulaNote: '封面统计年内清洗后的购买、人类非空 prompt 与非 Bot 有效提交三类记录，以及时间锚点找到的数量；不推断生活意义。',
        denominatorNote: '3 个固定锚点类型，只称“记录窗内首次”，不称人生首次。',
        missingSources: missingFor(c1), boundaries: ['数据缺口留白展示，不补写成故事'],
      };
    })(),

    beginning: (() => {
      const anchorsFound = numOf(c1, 'anchorsFound');
      const spanDays = c1?.metrics.spanDays;
      const spanText = typeof spanDays === 'number' && anchorsFound >= 2 ? `首尾相隔 ${spanDays} 天` : '三个时间坐标';
      return {
        theme: 'sand', isDark: false, gallery: '第一展厅 · 起点石碑',
        kicker: '时间考古', exhibitTitle: anchorsFound ? `${anchorsFound} 枚初印` : '起点留白',
        bigValue: anchorsFound ? String(anchorsFound) : '—', bigUnit: '/ 3',
        bigLabel: anchorsFound ? '类第一次已被记下' : '枚时间初印待补',
        stats: [
          { label: '首笔非刚需', value: audience === 'self' && typeof c1?.metrics.firstNonEssentialDate === 'string' ? String(c1.metrics.firstNonEssentialDate).slice(5) : (c1?.metrics.firstNonEssentialDate ? '已记录' : '待补') },
          { label: '首次对话', value: c1?.metrics.firstPromptDate ? (audience === 'self' ? String(c1.metrics.firstPromptDate).slice(5) : '已记录') : '待补' },
          { label: '首次提交', value: c1?.metrics.firstCommitDate ? (audience === 'self' ? String(c1.metrics.firstCommitDate).slice(5) : '已记录') : '待补' },
        ],
        hasData: scenes[1].status !== 'awaiting_input',
        viz: {
          kind: 'anchors',
          items: [
            { label: '第一笔小开销', value: c1?.metrics.firstNonEssentialDate ? String(c1.metrics.firstNonEssentialDate) : '还没记下', active: Boolean(c1?.metrics.firstNonEssentialDate) },
            { label: '第一次和 Agent 说话', value: c1?.metrics.firstPromptDate ? String(c1.metrics.firstPromptDate) : '还没记下', active: Boolean(c1?.metrics.firstPromptDate) },
            { label: '第一个有效提交', value: c1?.metrics.firstCommitDate ? String(c1.metrics.firstCommitDate) : '还没记下', active: Boolean(c1?.metrics.firstCommitDate) },
          ],
          spanText,
        },
        primaryTag: c1?.primaryTag ?? '原始记录', status: scenes[1].status,
        formulaNote: c1?.back.formula ?? '', denominatorNote: c1?.back.denominatorNote ?? '',
        missingSources: missingFor(c1), boundaries: c1?.back.boundaries.slice(0, 2) ?? [],
      };
    })(),

    ritual: (() => {
      const count = numOf(c2, 'ritualCount');
      const categoryLabel = ritualCat || '那件小事';
      return {
        theme: 'celadon', isDark: false, gallery: '第二展厅 · 日常陶轮',
        kicker: '习惯标本', exhibitTitle: ritualCat ? `${ritualCat.slice(0, 4)}成诗` : '日常留白',
        bigValue: count > 0 ? String(count) : '—', bigUnit: count > 0 ? '次' : '',
        bigLabel: count > 0 ? `「${categoryLabel}」被重复记下` : '常做的那件小事还没成形',
        stats: [
          { label: '常在时段', value: audience === 'self' ? ritualMedianTime : (ritualMedianMin !== null ? '已统计' : '—') },
          { label: '覆盖月份', value: `${ritualMonths.filter((m) => m > 0).length} / 12 月` },
          { label: '周均频次', value: typeof c2?.metrics.weeklyFrequency === 'number' ? `${c2.metrics.weeklyFrequency} 次` : '—' },
        ],
        hasData: count > 0,
        viz: { kind: 'habit', months: ritualMonths, medianTime: audience === 'self' ? ritualMedianTime : '时段已汇总', categoryLabel, merchantLabel: undefined },
        primaryTag: c2?.primaryTag ?? '候选关联', status: scenes[2].status,
        formulaNote: c2?.back.formula ?? '', denominatorNote: c2?.back.denominatorNote ?? '',
        missingSources: missingFor(c2), boundaries: c2?.back.boundaries.slice(0, 2) ?? [],
      };
    })(),

    night: (() => {
      const clockText = nightParts ? `${pad2(nightParts.hour)}:${pad2(nightParts.minute)}` : '';
      return {
        theme: 'starry', isDark: true, gallery: '第三展厅 · 月夜圆盘',
        kicker: '星夜特藏', exhibitTitle: nightParts ? '今夜不打烊' : '夜里留白',
        bigValue: audience === 'self' ? (clockText || '留白') : (nightParts ? '夜间' : '留白'),
        bigUnit: '',
        bigLabel: nightParts ? (audience === 'self' ? '那一刻还亮着的记录' : '最晚一次夜间记录时刻已归档') : '夜里没有记到东西，就留白',
        stats: [
          { label: '22点后 / 6点前记录', value: `${nightOnly.length} 条` },
          { label: '最密集的月份', value: nightOnly.length ? `${nightMonths.indexOf(Math.max(...nightMonths)) + 1} 月` : '—' },
          { label: '时刻类型', value: '本地时区' },
        ],
        hasData: Boolean(nightParts) || nightOnly.length > 0,
        viz: { kind: 'night', clockText: audience === 'self' ? clockText : '夜间', hour: nightParts ? nightParts.hour + nightParts.minute / 60 : null, nightCount: nightOnly.length, monthBuckets: nightMonths },
        primaryTag: '原始记录', status: scenes[3].status,
        formulaNote: '按各条记录本地时区筛选 22:00–06:00 的非敏感购买、非 Bot 有效提交、人类 prompt、工具调用与权限决策；最晚一条落在白天时只展示计数，不硬写夜时刻。只记这一刻，不猜几点睡。',
        denominatorNote: `年内夜间候选记录共 ${nightOnly.length} 条；剔除敏感语境、Bot 与合并提交。`,
        missingSources: [], boundaries: ['夜间记录多少不等于作息好坏'],
      };
    })(),

    'ordinary-day': (() => {
      const totals = topDay
        ? { bill: topDay.v.bill.length, agent: topDay.v.agent.length, git: topDay.v.git.length }
        : { bill: 0, agent: 0, git: 0 };
      const sum = totals.bill + totals.agent + totals.git;
      const [, ym, dm] = topDay ? topDay.key.split('-') : ['', '', ''];
      const dateLabel = topDay ? (audience === 'self' ? `${Number(ym)}月${Number(dm)}日` : audience === 'trusted' ? `${Number(ym)}月的一天` : '年内的一天') : '普通一天';
      return {
        theme: 'slate', isDark: false, gallery: '第四展厅 · 一日星轨仪',
        kicker: '普通一天', exhibitTitle: sum > 0 ? `${sum} 次同框` : '普通一天',
        bigValue: sum > 0 ? String(sum) : '—', bigUnit: sum > 0 ? '条' : '',
        bigLabel: sum > 0 ? `${dateLabel}，三类记录同日出现` : '还没找到够丰富的同一天',
        stats: [
          { label: '开销记录', value: `${totals.bill} 笔` },
          { label: '和 Agent 说话', value: `${totals.agent} 轮` },
          { label: '代码提交', value: `${totals.git} 次` },
        ],
        hasData: sum > 0,
        viz: { kind: 'day', dateLabel, bars: dayBars, totals, roleLabel },
        primaryTag: c11?.primaryTag ?? '候选关联', status: scenes[4].status,
        formulaNote: '在同一天内并列汇总非敏感购买、人类 prompt 与非 Bot 提交，24 小时柱按本地小时堆叠。同日并置只描述同期出现，不作因果解释。',
        denominatorNote: c11?.back.denominatorNote ?? '',
        missingSources: missingFor(c11), boundaries: ['剔除敏感语境日，不把空白小时画成低谷'],
      };
    })(),

    footprint: (() => {
      const cities = sortedCities.slice(0, 12).map(([name, count], idx) => ({ name, count, ...cityPoint(name, idx) }));
      const count = audience === 'public' ? 0 : sortedCities.length;
      const fallbackTop = scenes[5].headline;
      return {
        theme: 'map', isDark: true, gallery: '第五展厅 · 点亮星图',
        kicker: '空间坐标', exhibitTitle: count > 0 ? '山河有迹' : '坐标待补',
        bigValue: count > 0 ? String(count) : '—', bigUnit: count > 0 ? '座' : '',
        bigLabel: count > 0 ? '座城市在记录里亮了灯' : '还没填城市字段，不替你猜',
        stats: count > 0
          ? sortedCities.slice(0, 3).map(([name, c]) => ({ label: name, value: `${c} 次` }))
          : [{ label: '提示', value: audience === 'public' ? '公开版不展开城市名' : fallbackTop.slice(0, 12) }],
        hasData: scenes[5].status !== 'awaiting_input',
        viz: { kind: 'footprint', cities, totalMentions: cityTotal },
        primaryTag: '原始记录', status: scenes[5].status,
        formulaNote: '统计年内非敏感购买的城市字段与可见月度记忆中的城市字段并去重；星图位置为艺术示意投影，非精确导航坐标。公开受众版不展示城市名称。',
        denominatorNote: `共 ${cityTotal} 次带城市的非敏感记录；未填城市的记录不推断归属地。`,
        missingSources: [], boundaries: ['星图为示意投影，不构成出行轨迹回放'],
      };
    })(),

    objects: (() => {
      const counts = [
        { label: '真浪费', count: numOf(c4, 'verdictWaste') },
        { label: '买了安心', count: numOf(c4, 'verdictComfort') },
        { label: '交了学费', count: numOf(c4, 'verdictLesson') },
        { label: '说不清', count: numOf(c4, 'verdictUnsure') },
      ];
      const picked = numOf(c4, 'userPickedCount');
      return {
        theme: 'amber', isDark: true, gallery: '第六展厅 · 金缮杂物架',
        kicker: '旧物年轮', exhibitTitle: picked > 0 ? '回头看它' : '金缮旧物',
        bigValue: picked > 0 ? String(picked) : '—', bigUnit: picked > 0 ? '件' : '',
        bigLabel: picked > 0 ? '笔旧开销，你回头写了判词' : '修补与转手的故事还没记下',
        stats: [
          { label: '修补/买入等节点', value: `${numOf(c4, 'durableEventCount')} 个` },
          { label: '选了「买了安心」', value: `${numOf(c4, 'verdictComfort')} 件` },
          { label: '选了「说不清」', value: `${numOf(c4, 'verdictUnsure')} 件` },
        ],
        hasData: scenes[6].status !== 'awaiting_input',
        viz: { kind: 'objects', counts },
        primaryTag: c4?.primaryTag ?? '我的补录', status: scenes[6].status,
        formulaNote: c4?.back.formula ?? '', denominatorNote: c4?.back.denominatorNote ?? '',
        missingSources: missingFor(c4), boundaries: c4?.back.boundaries.slice(0, 2) ?? [],
      };
    })(),

    delegation: (() => {
      const p50 = c5?.metrics.burstP50;
      const p90 = c5?.metrics.burstP90;
      return {
        theme: 'sand', isDark: false, gallery: '第七展厅 · 发条协奏机',
        kicker: '人与 Agent', exhibitTitle: humanTurns > 0 ? '你发令它跑' : '委托留白',
        bigValue: humanTurns > 0 ? String(humanTurns) : '—', bigUnit: humanTurns > 0 ? '轮' : '',
        bigLabel: humanTurns > 0 ? '你和 Agent 一来一回的对话' : '还没记下和 Agent 干活的来回',
        stats: [
          { label: '点头继续 / 叫停', value: allow + deny > 0 ? `${allow} / ${deny}` : '—' },
          { label: '工具连跑 P50/P90', value: typeof p50 === 'number' && typeof p90 === 'number' ? `${p50} / ${p90}` : '—' },
          { label: '编码 Pass@1', value: pctText(passAt1) },
        ],
        hasData: humanTurns > 0,
        viz: { kind: 'delegation', allow, deny, p50: typeof p50 === 'number' ? String(p50) : '—', p90: typeof p90 === 'number' ? String(p90) : '—', passAt1 },
        primaryTag: c5?.primaryTag ?? '原始记录', status: scenes[7].status,
        formulaNote: c5?.back.formula ?? '', denominatorNote: c5?.back.denominatorNote ?? '',
        missingSources: missingFor(c5), boundaries: c5?.back.boundaries.slice(0, 2) ?? [],
      };
    })(),

    rescue: (() => {
      return {
        theme: 'crimson', isDark: true, gallery: '第八展厅 · 熔金修复室',
        kicker: '翻车救场', exhibitTitle: rescueRate !== null ? '裂痕镀金' : (failureCount > 0 ? '摔过跟头' : '先留白'),
        bigValue: rescueRate !== null ? String(Math.round(rescueRate * 100)) : (failureCount > 0 ? String(failureCount) : '—'),
        bigUnit: rescueRate !== null ? '%' : (failureCount > 0 ? '次' : ''),
        bigLabel: rescueRate !== null ? '曾失败的活最后救回来了' : (failureCount > 0 ? '次工具调用没跑成，救回比例暂不硬算' : '没记到工具摔跟头'),
        stats: [
          { label: '没跑成的调用', value: `${failureCount} 次` },
          { label: '后来跑通的事', value: `${rescuedCount} 件` },
          { label: '救场样本分母', value: `${c6?.denominators.failedVerifiableTasks ?? 0} 件` },
        ],
        hasData: failureCount > 0,
        viz: { kind: 'rescue', rate: rescueRate, failureCount, rescuedCount },
        primaryTag: c6?.primaryTag ?? '原始记录', status: scenes[8].status,
        formulaNote: c6?.back.formula ?? '', denominatorNote: c6?.back.denominatorNote ?? '',
        missingSources: missingFor(c6), boundaries: c6?.back.boundaries.slice(0, 2) ?? [],
      };
    })(),

    'keep-release': (() => {
      const order: Array<[ProjectState, string]> = [
        ['newborn', '#D97706'], ['in_progress', '#2563EB'], ['long_running', '#1D4ED8'],
        ['restarted', '#B45309'], ['hibernating', '#64748B'], ['laid_down', '#8C7355'],
      ];
      const states = order.map(([key, tone]) => ({
        label: PROJECT_STATE_LABELS[key],
        count: numOf(c8, `state${key === 'newborn' ? 'Newborn' : key === 'in_progress' ? 'InProgress' : key === 'long_running' ? 'LongRunning' : key === 'restarted' ? 'Restarted' : key === 'hibernating' ? 'Hibernating' : 'LaidDown'}`),
        tone,
      }));
      return {
        theme: 'sand', isDark: false, gallery: '第九展厅 · 六格标本柜',
        kicker: '留下与放下', exhibitTitle: projectCount > 0 ? `${projectCount} 格标本` : '抽屉空着',
        bigValue: projectCount > 0 ? String(projectCount) : '—', bigUnit: projectCount > 0 ? '个' : '',
        bigLabel: projectCount > 0 ? '个项目躺在标本柜里，各有去处' : '还没登记项目，不用硬凑',
        stats: [
          { label: '还在生长', value: `${numOf(c8, 'stateNewborn') + numOf(c8, 'stateInProgress') + numOf(c8, 'stateLongRunning') + numOf(c8, 'stateRestarted')} 个` },
          { label: '冬眠或放下', value: `${numOf(c8, 'stateHibernating') + numOf(c8, 'stateLaidDown')} 个` },
          { label: '代码近似留存', value: pctText(retainedRatio) },
        ],
        hasData: projectCount > 0,
        viz: { kind: 'projects', states, retainedRatio },
        primaryTag: c8?.primaryTag ?? '原始记录', status: scenes[9].status,
        formulaNote: `${c8?.back.formula ?? ''} 留存比例：${c7?.back.formula ?? ''}`,
        denominatorNote: c8?.back.denominatorNote ?? '',
        missingSources: missingFor(c8), boundaries: c8?.back.boundaries.slice(0, 2) ?? [],
      };
    })(),

    memory: (() => {
      const hasText = scenes[10].status !== 'awaiting_input' && audience !== 'public';
      return {
        theme: 'starry', isDark: true, gallery: '第十展厅 · 琥珀记忆匣',
        kicker: '只留给自己', exhibitTitle: '琥珀私语',
        bigValue: `${recordedMonthsCount}`, bigUnit: '/ 12 月',
        bigLabel: audience === 'public' ? '有些页只留给自己' : '个月份里有你亲手写下的话',
        stats: [
          { label: '已补录', value: `${recordedMonthsCount} 个月` },
          { label: '暗卡（不挂证据）', value: `${numOf(c12, 'darkCardCount')} 张` },
          { label: '本月留白', value: `${12 - recordedMonthsCount} 个月` },
        ],
        hasData: hasText || recordedMonthsCount > 0,
        viz: { kind: 'memory', months: memoryMonths, recordedCount: recordedMonthsCount },
        primaryTag: c12?.primaryTag ?? '我的补录', status: scenes[10].status,
        formulaNote: c12?.back.formula ?? '', denominatorNote: c12?.back.denominatorNote ?? '',
        missingSources: missingFor(c12), boundaries: c12?.back.boundaries.slice(0, 2) ?? [],
      };
    })(),

    signature: (() => {
      return {
        theme: 'medal', isDark: true, gallery: '终章展厅 · 署名落款',
        kicker: '年度称号', exhibitTitle: '落款是你',
        bigValue: '', bigUnit: '',
        bigLabel: '',
        stats: [],
        hasData: true,
        viz: { kind: 'persona' },
        primaryTag: '我的补录', status: 'ready',
        formulaNote: '年度称号由年内行为统计生成多个候选标签，只描述记录里出现的事实（如对话轮次、点亮城市数、项目状态），不作人格或心理评判；本人可换一换、改写或不展示。',
        denominatorNote: '每个称号下方注明对应统计口径；称号本身不是排名，也不代表能力高低。',
        missingSources: [], boundaries: ['称号只是候选标签，你可以全拒并只保留落款'],
      };
    })(),
  };

  return {
    year: data.year,
    isDemo: data.isFictionalDemo,
    audience,
    scenes: scenes.map((scene) => ({ ...meta[scene.id], scene, userPhoto: photosFor(scene) })),
    personas: personaCandidates,
  };
}

interface PersonaInputs {
  humanTurns: number;
  allow: number;
  deny: number;
  commits: YearbookData['gitCommits'];
  prompts: YearbookData['agentEvents'];
  nightCount: number;
  cityCount: number;
  cityTotal: number;
  ritualCat: string;
  ritualCount: number;
  ritualMedianTime: string;
  projectCount: number;
  rescueRate: number | null;
  failureCount: number;
  rescuedCount: number;
  recordedMonthsCount: number;
  anchorsFound: number;
  publicCountBucket: boolean;
}

export function buildPersonaCandidates(data: YearbookData, audience: PrivacyLevel, input: Partial<PersonaInputs> = {}): PersonaCandidate[] {
  // Allow standalone call: compute baseline inputs if omitted
  const base: PersonaInputs = input as PersonaInputs;
  if (input.humanTurns === undefined) {
    const cards = generateStoryCards(data);
    const c5 = cards.find((c) => c.number === 5);
    const c6 = cards.find((c) => c.number === 6);
    const c8 = cards.find((c) => c.number === 8);
    const c12 = cards.find((c) => c.number === 12);
    const c2 = cards.find((c) => c.number === 2);
    const c1 = cards.find((c) => c.number === 1);
    const purchases = data.transactions.filter((t) => t.kind === 'purchase' && inYear(t.tsAuth, t.localTz, data.year) && !isSensitive(t.category, t.merchant));
    const commits = data.gitCommits.filter((c) => !isBotCommit(c, data.settings) && inYear(c.authorTs, data.timeZone, data.year) && !(c.isFork && c.parents.length < 2));
    const cities = new Set(purchases.map((t) => t.city?.trim()).filter(Boolean) as string[]);
    const nightCount = [...purchases.map((t) => ({ ts: t.tsAuth, tz: t.localTz })), ...commits.map((c) => ({ ts: c.authorTs, tz: data.timeZone }))]
      .filter((n) => { const h = getZonedDateParts(n.ts, n.tz).hour; return h >= 22 || h < 6; }).length;
    base.humanTurns = numOf(c5, 'humanTurns');
    base.allow = numOf(c5, 'allowCount');
    base.deny = numOf(c5, 'denyCount');
    base.commits = commits;
    base.prompts = data.agentEvents.filter((e) => isHumanPromptEvent(e) && inYear(e.ts, e.localTz, data.year));
    base.nightCount = nightCount;
    base.cityCount = audience === 'public' ? 0 : cities.size;
    base.cityTotal = cities.size;
    base.ritualCat = audience === 'public' ? '日常小事' : String(c2?.metrics.anchorCategory ?? '日常小事');
    base.ritualCount = numOf(c2, 'ritualCount');
    base.ritualMedianTime = String(c2?.metrics.medianLocalTime ?? '—');
    base.projectCount = numOf(c8, 'projectCount');
    base.rescueRate = ratioOf(c6, 'rescueRate');
    base.failureCount = numOf(c6, 'failureCount');
    base.rescuedCount = numOf(c6, 'rescuedCount');
    base.recordedMonthsCount = numOf(c12, 'recordedMonths');
    base.anchorsFound = numOf(c1, 'anchorsFound');
    base.publicCountBucket = audience === 'public';
  }

  const activeCommitMonths = new Set(base.commits.map((c) => c.authorTs.slice(0, 7))).size;
  const list: PersonaCandidate[] = [];
  const push = (p: PersonaCandidate) => { if (!list.some((x) => x.id === p.id)) list.push(p); };

  if (base.cityCount >= 2) {
    push({
      id: 'city-collector', title: '坐标收藏家', badge: '星图特藏章',
      subtitle: `点亮 ${base.cityCount} 座城市 · ${base.cityTotal} 次带地点的记录`,
      note: '',
      metrics: [{ label: '点亮城市', value: `${base.cityCount} 座` }, { label: '地点记录', value: `${base.cityTotal} 次` }],
    });
  }
  if (base.humanTurns >= 20) {
    const bucket = base.humanTurns < 50 ? '几十' : base.humanTurns < 200 ? '上百' : '数百';
    push({
      id: 'agent-conductor', title: '人机合拍指挥家', badge: '协奏特藏章',
      subtitle: base.publicCountBucket ? `和 Agent 有${bucket}轮对话 · 你一直在掌舵` : `和 Agent 说了 ${base.humanTurns} 轮话 · 拍板放行 ${base.allow} 次`,
      note: '你负责下指令和踩刹车，它负责跑腿。',
      metrics: base.publicCountBucket ? [{ label: '协作角色', value: '你掌舵' }, { label: '记录来源', value: '本地日志' }] : [{ label: '对话轮次', value: `${base.humanTurns} 轮` }, { label: '点头 / 叫停', value: `${base.allow} / ${base.deny}` }],
    });
  }
  if (base.commits.length >= 15) {
    push({
      id: 'code-runner', title: '代码长跑选手', badge: '锻造特藏章',
      subtitle: `${activeCommitMonths} 个月有提交记录 · ${base.commits.length} 个非 Bot 有效提交`,
      note: '只数留下痕迹的月份与提交个数，不按行数论英雄。',
      metrics: [{ label: '有效提交', value: `${base.commits.length} 次` }, { label: '活跃月份', value: `${activeCommitMonths} 个月` }],
    });
  }
  if (base.ritualCount >= 6 && base.ritualCat) {
    push({
      id: 'ritual-keeper', title: '日常节奏守门人', badge: '生活特藏章',
      subtitle: `「${base.ritualCat.slice(0, 6)}」记了 ${base.ritualCount} 次 · 常在 ${base.publicCountBucket ? '固定时段' : base.ritualMedianTime} 前后`,
      note: '重复做的小事，也是生活的锚。',
      metrics: [{ label: '重复次数', value: `${base.ritualCount} 次` }, { label: '典型时段', value: base.publicCountBucket ? '—' : base.ritualMedianTime }],
    });
  }
  if (base.projectCount >= 2) {
    push({
      id: 'project-curator', title: '项目标本馆长', badge: '造物特藏章',
      subtitle: `亲手登记了 ${base.projectCount} 个项目，生长与放下都有编号`,
      note: '开工与收摊都值得被认真归档。',
      metrics: [{ label: '登记项目', value: `${base.projectCount} 个` }, { label: '归属', value: '本人确认' }],
    });
  }
  if (base.rescueRate !== null && base.failureCount > 0) {
    push({
      id: 'rescue-hero', title: '翻车现场修补匠', badge: '金缮特藏章',
      subtitle: `${base.failureCount} 次没跑成之后，把 ${base.rescuedCount} 件事修到了跑通`,
      note: '出错不丢人，修好就是金线。',
      metrics: [{ label: '翻车后跑通', value: `${base.rescuedCount} 件` }, { label: '救场率', value: `${Math.round(base.rescueRate * 100)}%` }],
    });
  }
  if (base.recordedMonthsCount >= 3) {
    push({
      id: 'memory-keeper', title: '琥珀拾光人', badge: '记忆特藏章',
      subtitle: `在 ${base.recordedMonthsCount} 个月里，亲手给回忆写了一句话`,
      note: '机器负责留痕，这句话由你来说。',
      metrics: [{ label: '手写月份', value: `${base.recordedMonthsCount} 个月` }, { label: '来源', value: '我的补录' }],
    });
  }
  if (base.nightCount >= 6) {
    push({
      id: 'night-lamp', title: '深夜守灯人', badge: '星夜特藏章',
      subtitle: `记录里有 ${base.nightCount} 次夜间时刻还在推进手头的事`,
      note: '只记录夜里的时刻，不评价几点睡觉。',
      metrics: [{ label: '夜间记录', value: `${base.nightCount} 条` }, { label: '时段口径', value: '22:00–06:00' }],
    });
  }

  // Guaranteed fallbacks grounded in presence / honesty
  push({
    id: 'trace-keeper', title: '痕迹收藏家', badge: '基础馆藏章',
    subtitle: base.anchorsFound > 0 ? `今年收齐了 ${base.anchorsFound} 类时间锚点，把普通日子存进了馆` : '愿意把这一年的碎片收进一座小馆，本身就是认真',
    note: '数据有多少就讲多少，空白也是馆藏的一部分。',
    metrics: [{ label: '时间锚点', value: `${base.anchorsFound} / 3` }, { label: '年份', value: String(data.year) }],
  });
  push({
    id: 'self-author', title: '亲笔落款人', badge: '署名特藏章',
    subtitle: `${data.year} 年的数据讲了一半，剩下的一半由你自己讲`,
    note: '机器留痕，人来署名。',
    metrics: [{ label: '最终解释权', value: '归本人' }, { label: '年份', value: String(data.year) }],
  });
  push({
    id: 'slow-walker', title: '稳步行路人', badge: '纪念特藏章',
    subtitle: '不必每件小事都有结果，走过本身就是刻度',
    note: '无记录不等于没生活，留白同样体面。',
    metrics: [{ label: '展示范围', value: audience === 'public' ? '公网粗粒度' : audience === 'trusted' ? '朋友版' : '私享版' }, { label: '年份', value: String(data.year) }],
  });
  return list;
}
