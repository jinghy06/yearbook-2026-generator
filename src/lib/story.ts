import {
  STORY_SCENE_KEYS,
  type PrivacyLevel,
  type StoryCard,
  type StoryCardStatus,
  type StoryOverride,
  type StoryPhoto,
  type StoryScene,
  type StorySceneFact,
  type StorySceneKey,
  type YearbookData,
} from '../types/yearbook';
import { isHumanPromptEvent } from './agent';
import { generateStoryCards, getMemoriesForAudience, isDarkMemory } from './cards';
import { getZonedDateParts } from './finance';
import { classifyCommit, isBotCommit } from './git';
import { isSafeStoryPhotoSrc } from './import';

export const STORY_SCENE_SPECS: ReadonlyArray<{ key: StorySceneKey; number: number; title: string }> = [
  { key: 'cover', number: 1, title: '封面' },
  { key: 'beginning', number: 2, title: '年初' },
  { key: 'ritual', number: 3, title: '日常仪式' },
  { key: 'night', number: 4, title: '那晚' },
  { key: 'ordinary-day', number: 5, title: '普通一天' },
  { key: 'footprint', number: 6, title: '足迹' },
  { key: 'objects', number: 7, title: '物品' },
  { key: 'delegation', number: 8, title: 'Agent委托' },
  { key: 'rescue', number: 9, title: '翻车救场' },
  { key: 'keep-release', number: 10, title: '留下与放下' },
  { key: 'memory', number: 11, title: '私人记忆' },
  { key: 'signature', number: 12, title: '署名' },
];

interface SceneDraft {
  headline: string;
  lines?: string[];
  facts?: StorySceneFact[];
  status: StoryCardStatus;
  evidenceIds?: string[];
}

interface NightCandidate {
  ts: string;
  localTz: string;
  kind: 'purchase' | 'commit' | 'prompt' | 'permission';
  merchant?: string;
  category?: string;
  evidenceIds: string[];
}

const SENSITIVE_CONTEXT_RE = /医疗|医院|药房|药店|心理|精神|宗教|政治|成人|殡葬|丧葬|怀孕|流产|约会/;
const EVENT_KIND_LABEL = { buy: '买入', repair: '修补', refund: '退货', transfer: '转手' } as const;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function unique(values: readonly string[]): string[] {
  return [...new Set(values.filter((v) => Boolean(v)))];
}

function num(card: StoryCard | undefined, key: string): number | null {
  const v = card?.metrics[key];
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

function str(card: StoryCard | undefined, key: string): string | null {
  const v = card?.metrics[key];
  return typeof v === 'string' && v.trim() ? v : null;
}

function countBucket(value: number, unit: string): string {
  if (value <= 0) return `0 ${unit}（未记录）`;
  if (value < 10) return `0–9 ${unit}`;
  if (value < 50) return `10–49 ${unit}`;
  if (value < 200) return `50–199 ${unit}`;
  return `200 ${unit}以上`;
}

function ratioBucket(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return '比例暂不展示';
  const v = Math.max(0, Math.min(1, value));
  if (v < 0.25) return '0%–25%';
  if (v < 0.5) return '25%–50%';
  if (v < 0.75) return '50%–75%';
  return '75%–100%';
}

function timeSlot(hour: number): string {
  if (hour < 6) return '深夜时段';
  if (hour < 9) return '早间时段';
  if (hour < 12) return '上午时段';
  if (hour < 14) return '午间时段';
  if (hour < 18) return '下午时段';
  if (hour < 21) return '傍晚时段';
  return '夜间时段';
}

function coarseAnchorDate(isoDate: string, audience: PrivacyLevel): string {
  const month = Number(isoDate.slice(5, 7));
  if (audience === 'trusted') return `${month}月`;
  return `第${Math.ceil(month / 3)}季度`;
}

function inYear(iso: string, tz: string, year: number): boolean {
  return getZonedDateParts(iso, tz).year === year;
}

function localDayKey(iso: string, tz: string): string {
  const p = getZonedDateParts(iso, tz);
  return `${p.year}-${pad2(p.month)}-${pad2(p.day)}`;
}

function isSensitiveContext(...parts: Array<string | undefined>): boolean {
  return SENSITIVE_CONTEXT_RE.test(parts.filter(Boolean).join(' '));
}

function cleanShortText(text: string, max = 120): string {
  const oneLine = text.trim().replace(/\s+/g, ' ');
  return oneLine.length > max ? `${oneLine.slice(0, max - 1)}…` : oneLine;
}

function trustedMemories(data: YearbookData) {
  return getMemoriesForAudience(data.memories, 'trusted').filter((m) => !isDarkMemory(m));
}

function visibleMemoriesForLocation(data: YearbookData, audience: PrivacyLevel) {
  if (audience === 'self') return data.memories.filter((m) => !m.skipped);
  if (audience === 'public') return [];
  return trustedMemories(data);
}

function buildNightDraft(data: YearbookData, audience: PrivacyLevel): SceneDraft {
  const candidates: NightCandidate[] = [];
  for (const t of data.transactions) {
    if (t.kind !== 'purchase' || !inYear(t.tsAuth, t.localTz, data.year)) continue;
    if (isSensitiveContext(t.category, t.merchant)) continue;
    candidates.push({
      ts: t.tsAuth, localTz: t.localTz, kind: 'purchase', merchant: t.merchant, category: t.category, evidenceIds: t.evidenceIds,
    });
  }
  for (const c of data.gitCommits) {
    if (!inYear(c.authorTs, data.timeZone, data.year)) continue;
    if (c.isFork && c.parents.length < 2) continue;
    if (isBotCommit(c, data.settings) || classifyCommit(c, data.settings).bucket === 'agent') continue;
    candidates.push({ ts: c.authorTs, localTz: data.timeZone, kind: 'commit', evidenceIds: c.evidenceIds });
  }
  for (const e of data.agentEvents) {
    if (!inYear(e.ts, e.localTz, data.year)) continue;
    if (isHumanPromptEvent(e)) {
      candidates.push({ ts: e.ts, localTz: e.localTz, kind: 'prompt', evidenceIds: e.evidenceIds });
    } else if (e.kind === 'permission_decision' && (e.decision === 'allow' || e.decision === 'deny')) {
      candidates.push({ ts: e.ts, localTz: e.localTz, kind: 'permission', evidenceIds: e.evidenceIds });
    }
  }

  candidates.sort((a, b) => Date.parse(b.ts) - Date.parse(a.ts) || a.ts.localeCompare(b.ts));
  const latest = candidates[0];
  const evidenceIds = unique(candidates.flatMap((c) => c.evidenceIds)).slice(0, 20);
  if (!latest) {
    return {
      headline: '夜里这一段，记录里是空白的。',
      lines: ['不把空白补成故事。'],
      status: 'awaiting_input',
      evidenceIds: [],
    };
  }

  const p = getZonedDateParts(latest.ts, latest.localTz);
  const isNight = p.hour >= 22 || p.hour < 6;
  if (!isNight) {
    return {
      headline: '最晚的一条记录在白天，夜里留白。',
      lines: ['白天已有记录，夜里不补写。'],
      facts: [{ label: '年份', value: String(p.year) }],
      status: 'degraded_cases',
      evidenceIds,
    };
  }

  const timeLabel =
    audience === 'self'
      ? `${p.month}月${p.day}日 ${pad2(p.hour)}:${pad2(p.minute)}`
      : audience === 'trusted'
        ? `${p.month}月 · ${timeSlot(p.hour)}`
        : `第${Math.ceil(p.month / 3)}季度 · ${p.hour < 5 ? '深夜宽区间' : '夜间宽区间'}`;

  let action: string;
  if (latest.kind === 'commit') {
    action = `那晚 ${timeLabel}，还在提交代码。`;
  } else if (latest.kind === 'prompt') {
    action = `那晚 ${timeLabel}，还在和 Agent 说话。`;
  } else if (latest.kind === 'permission') {
    action = `那晚 ${timeLabel}，还在确认 Agent 的操作。`;
  } else {
    if (audience === 'self' && latest.merchant?.trim()) {
      action = `那晚 ${timeLabel}，在${latest.merchant.trim()}有一笔消费记录。`;
    } else if (audience === 'trusted' && latest.category) {
      action = `那晚 ${timeLabel}，有一笔${latest.category}消费记录。`;
    } else {
      action = `那晚 ${timeLabel}，有一笔消费记录。`;
    }
  }

  return {
    headline: cleanShortText(action),
    lines: ['只记这一刻有动作，不往后推断。'],
    facts: [{ label: '时刻口径', value: audience === 'self' ? latest.localTz : '粗化时段' }],
    status: 'ready',
    evidenceIds,
  };
}

export function buildStoryScenes(data: YearbookData, audience: PrivacyLevel = 'self'): StoryScene[] {
  const cards = generateStoryCards({
    ...data,
    cardOverrides: data.cardOverrides.map((o) => (o.hidden ? { ...o, hidden: false } : o)),
  });
  const cardByNumber = new Map(cards.map((c) => [c.number, c]));
  const c2 = cardByNumber.get(2);
  const c4 = cardByNumber.get(4);
  const c5 = cardByNumber.get(5);
  const c6 = cardByNumber.get(6);
  const c7 = cardByNumber.get(7);
  const c8 = cardByNumber.get(8);
  const c11 = cardByNumber.get(11);
  const c12 = cardByNumber.get(12);

  const inYearPurchases = data.transactions.filter(
    (t) => t.kind === 'purchase' && inYear(t.tsAuth, t.localTz, data.year),
  );
  const safePurchases = inYearPurchases.filter((t) => !isSensitiveContext(t.category, t.merchant));
  const nonEssentialSorted = safePurchases
    .filter((t) => t.essential === false && t.currency === 'CNY')
    .sort((a, b) => Date.parse(a.tsAuth) - Date.parse(b.tsAuth));
  const firstPurchase = nonEssentialSorted[0];

  const nonBotCommits = data.gitCommits
    .filter((c) => !isBotCommit(c, data.settings) && inYear(c.authorTs, data.timeZone, data.year))
    .sort((a, b) => Date.parse(a.authorTs) - Date.parse(b.authorTs));
  const humanPrompts = data.agentEvents
    .filter((e) => isHumanPromptEvent(e) && inYear(e.ts, e.localTz, data.year))
    .sort((a, b) => Date.parse(a.ts) - Date.parse(b.ts));
  const firstCommitEvent = nonBotCommits.find((c) => !(c.isFork && c.parents.length < 2));
  const firstPromptEvent = humanPrompts.find((e) => Boolean(e.promptText?.trim()));

  const drafts: Record<StorySceneKey, SceneDraft> = {
    cover: (() => {
      const hasSignal =
        data.transactions.length > 0 ||
        data.gitCommits.length > 0 ||
        data.agentEvents.length > 0 ||
        data.memories.some((m) => !m.skipped && Boolean(m.text.trim())) ||
        data.durableItems.length > 0 ||
        data.projects.length > 0;
      const connected = data.sources.filter((s) => s.connected).length;
      return {
        headline: `${data.year} 年，普通日子也留下了痕迹。`,
        lines: ['有记录的翻页，没记录的留白。'],
        facts: [
          { label: '年份', value: String(data.year) },
          { label: '已接入来源', value: `${connected} 个` },
        ],
        status: hasSignal ? 'ready' : 'awaiting_input',
        evidenceIds: [],
      };
    })(),

    beginning: (() => {
      const dateOf = (iso: string, tz: string) => {
        const p = getZonedDateParts(iso, tz);
        return `${p.year}-${pad2(p.month)}-${pad2(p.day)}`;
      };
      const firstNonEss = firstPurchase ? dateOf(firstPurchase.tsAuth, firstPurchase.localTz) : null;
      const firstPrompt = firstPromptEvent ? dateOf(firstPromptEvent.ts, firstPromptEvent.localTz) : null;
      const firstCommit = firstCommitEvent ? dateOf(firstCommitEvent.authorTs, data.timeZone) : null;
      const anchorsFound = [firstNonEss, firstPrompt, firstCommit].filter(Boolean).length;
      const anchorTimes = [
        ...(firstPurchase ? [Date.parse(firstPurchase.tsAuth)] : []),
        ...(firstPromptEvent ? [Date.parse(firstPromptEvent.ts)] : []),
        ...(firstCommitEvent ? [Date.parse(firstCommitEvent.authorTs)] : []),
      ];
      const spanDays = anchorTimes.length >= 2
        ? Math.round(((Math.max(...anchorTimes) - Math.min(...anchorTimes)) / 86400000) * 10) / 10
        : null;

      if (anchorsFound === 0) {
        return {
          headline: '年初的三个开头，还没在记录里出现。',
          lines: ['可以补一句那天做了什么，也可以空着。'],
          facts: [{ label: '锚点进度', value: '0 / 3' }],
          status: 'awaiting_input' as const,
        };
      }
      const lines: string[] = [];
      if (firstNonEss && firstPurchase) {
        const when = audience === 'self' ? firstNonEss : coarseAnchorDate(firstNonEss, audience);
        const what =
          audience === 'self'
            ? firstPurchase.merchant || firstPurchase.category
            : audience === 'trusted' ? firstPurchase.category || '非刚需消费' : '一笔非刚需支出';
        lines.push(`首笔非刚需：${when} · ${what}`);
      }
      if (firstPrompt) lines.push(`第一条给 Agent 的话：${audience === 'self' ? firstPrompt : coarseAnchorDate(firstPrompt, audience)}`);
      if (firstCommit) lines.push(`首个有效提交：${audience === 'self' ? firstCommit : coarseAnchorDate(firstCommit, audience)}`);

      let headline: string;
      if (firstNonEss && firstPurchase) {
        const when = audience === 'self' ? firstNonEss : coarseAnchorDate(firstNonEss, audience);
        const what =
          audience === 'self'
            ? firstPurchase.merchant || firstPurchase.category
            : audience === 'trusted' ? firstPurchase.category || '非刚需' : '';
        headline = what ? `${when}，第一笔非刚需花在${what}。` : `${when}，出现了第一笔非刚需支出。`;
      } else if (firstPrompt) {
        headline = `${audience === 'self' ? firstPrompt : coarseAnchorDate(firstPrompt, audience)}，第一次和 Agent 说了话。`;
      } else {
        headline = `${firstCommit ? (audience === 'self' ? firstCommit : coarseAnchorDate(firstCommit, audience)) : ''}，留下了第一个提交。`;
      }
      return {
        headline: cleanShortText(headline),
        lines: lines.slice(0, 3),
        facts: [
          { label: '锚点进度', value: `${anchorsFound} / 3` },
          ...(spanDays !== null && audience === 'self' ? [{ label: '首尾相隔', value: `${spanDays} 天` }] : []),
        ],
        status: (anchorsFound === 3 ? 'ready' : 'degraded_cases') as StoryCardStatus,
        evidenceIds: unique([
          ...(firstPurchase?.evidenceIds ?? []),
          ...(firstPromptEvent?.evidenceIds ?? []),
          ...(firstCommitEvent?.evidenceIds ?? []),
        ]),
      };
    })(),

    ritual: (() => {
      const category = str(c2, 'anchorCategory');
      const count = num(c2, 'ritualCount') ?? 0;
      const medianTime = str(c2, 'medianLocalTime');
      const items = category ? safePurchases.filter((t) => t.category === category) : [];
      const merchantCounts = new Map<string, number>();
      for (const t of items) {
        if (t.merchant.trim()) merchantCounts.set(t.merchant, (merchantCounts.get(t.merchant) ?? 0) + 1);
      }
      const topMerchant = [...merchantCounts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0];
      if (!category || count === 0) {
        return {
          headline: '日常仪式这一页留白。',
          lines: ['还没有反复出现的品类记录，等本人补一句。'],
          status: 'awaiting_input',
        };
      }
      const safeCategory = audience === 'public' || isSensitiveContext(category) ? '日常开销' : category;
      const timeText = medianTime && /^\d{2}:\d{2}$/.test(medianTime)
        ? audience === 'self' ? `${medianTime} 前后` : `${timeSlot(Number(medianTime.slice(0, 2)))}`
        : null;
      const headline =
        audience === 'public'
          ? `「${safeCategory}」是记录最多的日常品类之一。`
          : count < 4
            ? `「${safeCategory}」记了 ${count} 次，次数还少，不急着叫仪式。`
            : `「${safeCategory}」记了 ${count} 次${timeText ? `，常在 ${timeText}` : ''}。`;
      return {
        headline: cleanShortText(headline),
        lines: [
          ...(topMerchant && audience === 'self' ? [`常出现在：${topMerchant}`] : []),
          ...(timeText && audience !== 'self' ? [`时段大致在：${timeText}`] : []),
          ...(count < 4 ? ['再有一些记录，才看得出是否固定。'] : []),
        ].slice(0, 3),
        facts: [
          { label: '记录次数', value: audience === 'public' ? countBucket(count, '次') : `${count} 次` },
          ...(timeText ? [{ label: '常出现时段', value: timeText }] : []),
        ],
        status: c2?.status ?? 'degraded_cases',
        evidenceIds: c2?.evidenceIds ?? [],
      };
    })(),

    night: buildNightDraft(data, audience),

    'ordinary-day': (() => {
      const days = c11?.caseStudyIds.filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)) ?? [];
      const day = days[0];
      if (!day) {
        return {
          headline: '普通的一天还没被完整记下。',
          lines: ['可以只补那天真做过的一件小事。'],
          status: 'awaiting_input',
        };
      }
      const [, ym, dm] = day.split('-');
      const month = Number(ym);
      const dayNum = Number(dm);
      const dayTx = safePurchases.filter((t) => localDayKey(t.tsAuth, t.localTz) === day);
      const dayPrompts = humanPrompts.filter((e) => localDayKey(e.ts, e.localTz) === day);
      const dayCommits = nonBotCommits.filter((c) => localDayKey(c.authorTs, data.timeZone) === day);
      const slots = unique([
        ...dayTx.map((t) => timeSlot(getZonedDateParts(t.tsAuth, t.localTz).hour)),
        ...dayPrompts.map((e) => timeSlot(getZonedDateParts(e.ts, e.localTz).hour)),
      ]);
      const when =
        audience === 'self'
          ? `${month}月${dayNum}日`
          : audience === 'trusted' ? `${month}月的一天` : `第${Math.ceil(month / 3)}季度里的一天`;
      const publicCounts = `开销 ${countBucket(dayTx.length, '笔')}、对话 ${countBucket(dayPrompts.length, '次')}`;
      return {
        headline:
          audience === 'public'
            ? `${when}：${publicCounts}。`
            : `${when}：${dayTx.length} 笔日常开销、${dayPrompts.length} 次和 Agent 来回、${dayCommits.length} 个提交。`,
        lines: [
          ...(slots.length > 0 ? [`落在：${slots.slice(0, 3).join('、')}`] : []),
          ...(audience === 'self' && dayTx[0] ? [`其中一笔在「${dayTx[0].category}」。`] : []),
        ].slice(0, 3),
        facts: [
          { label: '同日记录', value: audience === 'public' ? countBucket(dayTx.length + dayPrompts.length, '条') : `${dayTx.length + dayPrompts.length + dayCommits.length} 条` },
        ],
        status: (dayTx.length + dayPrompts.length + dayCommits.length) >= 3 ? 'ready' : 'degraded_cases',
        evidenceIds: [
          ...dayTx.flatMap((t) => t.evidenceIds),
          ...dayPrompts.flatMap((e) => e.evidenceIds),
          ...dayCommits.flatMap((c) => c.evidenceIds),
        ],
      };
    })(),

    footprint: (() => {
      const cityCounts = new Map<string, number>();
      const cityEvidence: string[] = [];
      for (const t of safePurchases) {
        const city = t.city?.trim();
        if (!city) continue;
        cityCounts.set(city, (cityCounts.get(city) ?? 0) + 1);
        cityEvidence.push(...t.evidenceIds);
      }
      for (const m of visibleMemoriesForLocation(data, audience)) {
        const city = m.city?.trim();
        if (!city) continue;
        cityCounts.set(city, (cityCounts.get(city) ?? 0) + 1);
      }
      const cities = [...cityCounts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
      if (cities.length > 0) {
        const top = cities[0];
        if (audience === 'public') {
          return {
            headline: `${cities.length} 座城市留下了地点记录。`,
            lines: ['具体城市名不在公开版展开。'],
            facts: [{ label: '有记录的城市', value: `${cities.length} 座` }],
            status: 'ready',
          };
        }
        return {
          headline: `足迹最常落在${top[0]}，有 ${top[1]} 条记录。`,
          lines: cities.length > 1 ? [`其他留下记录的城市：${cities.slice(1, 4).map((c) => c[0]).join('、')}`] : [],
          facts: [{ label: '有记录的城市', value: `${cities.length} 座` }],
          status: 'ready',
          evidenceIds: cityEvidence,
        };
      }

      const merchantCounts = new Map<string, { count: number; category: string }>();
      for (const t of safePurchases) {
        const name = t.merchant.trim();
        if (!name) continue;
        const entry = merchantCounts.get(name) ?? { count: 0, category: t.category };
        entry.count += 1;
        merchantCounts.set(name, entry);
      }
      const merchants = [...merchantCounts.entries()].sort((a, b) => b[1].count - a[1].count || a[0].localeCompare(b[0]));
      const topMerchant = merchants[0];
      if (!topMerchant) {
        return {
          headline: '足迹这一页留白。',
          lines: ['没有城市或商户字段，不猜位置。'],
          status: 'awaiting_input',
        };
      }
      if (audience !== 'self') {
        return {
          headline: audience === 'public'
            ? '留下了足迹记录，具体地点在公开版省略。'
            : `常去的品类是「${topMerchant[1].category}」，具体商户不展开。`,
          lines: [audience === 'public' ? '不猜没有填写的城市。' : '没有填写城市，地点只落到品类。'],
          facts: [{ label: '常去品类频次', value: audience === 'public' ? countBucket(topMerchant[1].count, '次') : `${topMerchant[1].count} 次` }],
          status: topMerchant[1].count >= 2 ? 'ready' : 'degraded_cases',
        };
      }
      return {
        headline: `常去的地方是${topMerchant[0]}（${topMerchant[1].count} 次）。`,
        lines: merchants.length > 1 ? [`也常去：${merchants.slice(1, 3).map((m) => m[0]).join('、')}`] : [],
        facts: [{ label: '常去商户', value: topMerchant[0] }],
        status: topMerchant[1].count >= 2 ? 'ready' : 'degraded_cases',
      };
    })(),

    objects: (() => {
      const userPicked = num(c4, 'userPickedCount') ?? 0;
      const itemCount = num(c4, 'durableItemCount') ?? data.durableItems.length;
      const eventCount = num(c4, 'durableEventCount') ?? data.durableItems.reduce((s, i) => s + i.events.length, 0);
      const reviewItems = data.transactions.filter((t) => t.reviewVerdict && !isSensitiveContext(t.merchant, t.category));
      const items = data.durableItems.filter((i) => i.events.length > 0);
      if (userPicked === 0 && itemCount === 0) {
        return {
          headline: '物品这一页留白。',
          lines: ['没有登记耐用品或本人勾选的复议。'],
          status: 'awaiting_input',
        };
      }
      const lines: string[] = [];
      const featured = items[0];
      if (featured) {
        const evs = [...featured.events].sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
        const evLabel = (e: (typeof evs)[number]) => {
          const d = getZonedDateParts(e.date, data.timeZone);
          const datePart = audience === 'self' ? `${d.month}月${d.day}日` : `${d.month}月`;
          return `${datePart}${EVENT_KIND_LABEL[e.kind]}`;
        };
        lines.push(
          audience === 'self'
            ? `${featured.name}：${evs.slice(0, 3).map(evLabel).join('，')}`
            : `一件耐用品留下了 ${evs.length} 个节点。`,
        );
      }
      if (reviewItems.length > 0) {
        lines.push(
          audience === 'self'
            ? `本人复议：${reviewItems.slice(0, 4).map((t) => `${t.merchant || t.category}（${t.reviewVerdict}）`).join('、')}`
            : `本人判词：${unique(reviewItems.map((t) => t.reviewVerdict ?? '')).join('、')}`,
        );
      }
      return {
        headline:
          audience === 'public'
            ? `本人勾选复议 ${countBucket(userPicked, '件')}，物品节点 ${countBucket(eventCount, '个')}。`
            : featured
              ? `${featured.name}，记了 ${featured.events.length} 个节点。`
              : `${userPicked} 件东西，本人给了自己的判词。`,
        lines: lines.slice(0, 3),
        facts: [
          { label: '耐用品', value: audience === 'public' ? countBucket(itemCount, '件') : `${itemCount} 件` },
          { label: '复议勾选', value: audience === 'public' ? countBucket(userPicked, '件') : `${userPicked} 件` },
        ],
        status: c4?.status ?? 'ready',
        evidenceIds: c4?.evidenceIds ?? [],
      };
    })(),

    delegation: (() => {
      const turns = num(c5, 'humanTurns') ?? 0;
      const allow = num(c5, 'allowCount') ?? 0;
      const deny = num(c5, 'denyCount') ?? 0;
      const p50 = num(c5, 'burstP50');
      const compactCount = num(c5, 'compactCount') ?? 0;
      if (turns === 0 && (num(c6, 'failureCount') ?? 0) === 0) {
        return {
          headline: 'Agent 委托这一页留白。',
          lines: ['还没有可核对的人类轮次或工具记录。'],
          status: 'awaiting_input',
        };
      }
      return {
        headline:
          audience === 'public'
            ? `人类轮次 ${countBucket(turns, '轮')}，明确批准 ${countBucket(allow, '次')}。`
            : `和 Agent 说了 ${turns} 轮，明确批准 ${allow} 次、拒绝 ${deny} 次。`,
        lines: [
          p50 !== null ? `两次人类输入之间的连续调用中位数是 ${p50} 次。` : '连续调用样本还不够，只记轮次。',
        ],
        facts: [
          { label: '人类轮次', value: audience === 'public' ? countBucket(turns, '轮') : `${turns} 轮` },
          { label: 'compact 次数', value: audience === 'public' ? countBucket(compactCount, '次') : `${compactCount} 次` },
        ],
        status: c5?.status ?? 'degraded_cases',
        evidenceIds: c5?.evidenceIds ?? [],
      };
    })(),

    rescue: (() => {
      const failureCount = num(c6, 'failureCount') ?? 0;
      const rescuedCount = num(c6, 'rescuedCount') ?? 0;
      const rescueRate = num(c6, 'rescueRate');
      const failedVerifiable = c6?.denominators.failedVerifiableTasks ?? 0;
      if (failureCount === 0 && failedVerifiable === 0) {
        return {
          headline: '记录里没看到工具失败。',
          lines: ['没接入的部分不替它补写。'],
          status: 'awaiting_input',
        };
      }
      if (rescueRate === null) {
        return {
          headline:
            audience === 'public'
              ? `工具有 ${countBucket(failureCount, '次')}失败，样本不够算救场比例。`
              : `工具有 ${failureCount} 次失败记录，样本还不够算救场比例。`,
          lines: [`曾失败且可验证的任务有 ${failedVerifiable} 个。`],
          facts: [{ label: '救场比例', value: '样本不足暂不计算' }],
          status: 'degraded_cases',
          evidenceIds: c6?.evidenceIds.slice(0, 20) ?? [],
        };
      }
      return {
        headline:
          audience === 'public'
            ? `工具失败比例 ${ratioBucket(num(c6, 'failureRate'))}，救回比例 ${ratioBucket(rescueRate)}。`
            : `${failureCount} 次工具失败之后，有 ${rescuedCount} 个任务把验证跑通了。`,
        lines: [`可验证的曾失败任务共 ${failedVerifiable} 个。`],
        facts: [{ label: '救回任务', value: audience === 'public' ? ratioBucket(rescueRate) : `${rescuedCount} 个` }],
        status: c6?.status ?? 'ready',
        evidenceIds: c6?.evidenceIds.slice(0, 20) ?? [],
      };
    })(),

    'keep-release': (() => {
      const projectCount = num(c8, 'projectCount') ?? 0;
      const laidDown = num(c8, 'stateLaidDown') ?? 0;
      const hibernating = num(c8, 'stateHibernating') ?? 0;
      const longRunning = num(c8, 'stateLongRunning') ?? 0;
      const retainedRatio = num(c7, 'approxRetainedRatio');
      if (projectCount === 0 && retainedRatio === null) {
        return {
          headline: '留下与放下这一页留白。',
          lines: ['还没有登记项目或留存测量。'],
          status: 'awaiting_input',
        };
      }
      const restProjects = data.projects
        .filter((p) => !p.isFork && (p.manualState === 'laid_down' || p.manualState === 'hibernating'))
        .map((p) => p.name);
      const parts: string[] = [];
      if (laidDown > 0) parts.push(`放下 ${laidDown} 个`);
      if (hibernating > 0) parts.push(`冬眠 ${hibernating} 个`);
      if (longRunning > 0) parts.push(`长跑 ${longRunning} 个`);
      return {
        headline: cleanShortText(parts.length > 0 ? `项目里，${parts.join('、')}。` : `登记了 ${projectCount} 个项目，去留由本人标注。`),
        lines: [
          ...(restProjects.length > 0 && audience === 'self' ? [`本人标过的项目：${restProjects.slice(0, 2).join('、')}`] : []),
          ...(retainedRatio !== null && audience === 'self' ? [`代码近似留存 ${(retainedRatio * 100).toFixed(1)}%。`] : []),
        ].slice(0, 3),
        facts: [
          { label: '登记项目', value: audience === 'public' ? countBucket(projectCount, '个') : `${projectCount} 个` },
          { label: '放下或冬眠', value: audience === 'public' ? countBucket(laidDown + hibernating, '个') : `${laidDown + hibernating} 个` },
        ],
        status: c8?.status ?? 'ready',
        evidenceIds: c8?.evidenceIds ?? [],
      };
    })(),

    memory: (() => {
      const recordedMonths = num(c12, 'recordedMonths') ?? 0;
      if (audience === 'public') {
        return {
          headline: '有些页只留给自己。',
          lines: [],
          facts: [{ label: '补录月份覆盖', value: ratioBucket(recordedMonths / 12) }],
          status: 'ready',
          evidenceIds: [],
        };
      }
      const pool = audience === 'self'
        ? data.memories.filter((m) => !m.skipped && Boolean(m.text.trim())).sort((a, b) => (a.month ?? 99) - (b.month ?? 99) || a.id.localeCompare(b.id))
        : trustedMemories(data);
      const darkCount = data.memories.filter(isDarkMemory).length;
      const chosen = pool[pool.length - 1];
      if (!chosen) {
        return {
          headline: '这一页留白，等本人愿意写。',
          lines: ['可以只写一句，也可以跳过。'],
          facts: audience === 'self' ? [{ label: '暗卡', value: `${darkCount} 张（仅自己可见）` }] : [],
          status: 'awaiting_input',
        };
      }
      return {
        headline: chosen.month ? `${chosen.month} 月，本人留下的一句：` : '本人留下的一句：',
        lines: [cleanShortText(chosen.text, 90)],
        facts: [
          ...(chosen.city && audience === 'self' ? [{ label: '地点', value: chosen.city }] : []),
          ...(audience === 'self' && darkCount > 0 ? [{ label: '暗卡', value: `${darkCount} 张（仅自己可见）` }] : []),
        ],
        status: 'ready',
        evidenceIds: isDarkMemory(chosen) ? [] : chosen.linkedIds,
      };
    })(),

    signature: {
      headline: '机器留痕，人来署名。',
      lines: [audience === 'self' ? '这一年由你认领，也由你决定谁能看。' : '只展示经粗化处理的年度痕迹。'],
      facts: [
        { label: '年度', value: String(data.year) },
        { label: '版本', value: audience === 'self' ? '私享本地版' : audience === 'trusted' ? '指定朋友版' : '公网粗粒度版' },
      ],
      status: 'ready',
      evidenceIds: [],
    },
  };

  const overrides = new Map<string, StoryOverride>();
  if (audience === 'self') {
    for (const o of data.storyOverrides ?? []) {
      if (o && typeof o.text === 'string' && o.text.trim()) overrides.set(o.sceneId, o);
    }
  }

  const safePhotos: StoryPhoto[] = [];
  const seenPhotoIds = new Set<string>();
  if (audience !== 'public') {
    for (const p of data.storyPhotos ?? []) {
      if (!p || typeof p.id !== 'string' || seenPhotoIds.has(p.id) || !isSafeStoryPhotoSrc(p.src)) continue;
      seenPhotoIds.add(p.id);
      safePhotos.push({
        id: p.id,
        src: p.src,
        ...(p.sceneId && (STORY_SCENE_KEYS as readonly string[]).includes(p.sceneId) ? { sceneId: p.sceneId } : {}),
        ...(audience === 'self' && typeof p.caption === 'string' && p.caption.trim() ? { caption: p.caption } : {}),
      });
      if (safePhotos.length === 3) break;
    }
  }

  return STORY_SCENE_SPECS.map((spec) => {
    const draft = drafts[spec.key];
    const override = overrides.get(spec.key);
    const scenePhotos = safePhotos.filter((p) => (p.sceneId ?? 'cover') === spec.key);
    return {
      id: spec.key,
      number: spec.number,
      indexLabel: pad2(spec.number),
      title: spec.title,
      headline: override ? cleanShortText(override.text) : draft.headline,
      lines: (draft.lines ?? []).filter(Boolean).map((l) => cleanShortText(l, 140)).slice(0, 3),
      facts: (draft.facts ?? []).slice(0, 4),
      photos: scenePhotos,
      evidenceIds: audience === 'self' ? unique(draft.evidenceIds ?? []).slice(0, 50) : [],
      status: draft.status,
      isDemo: data.isFictionalDemo,
    };
  });
}
