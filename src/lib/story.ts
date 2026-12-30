import {
  STORY_SCENE_KEYS,
  type AgentEvent,
  type GitCommit,
  type PrivacyLevel,
  type StoryCard,
  type StoryCardStatus,
  type StoryOverride,
  type StoryPhoto,
  type StoryScene,
  type StorySceneFact,
  type StorySceneKey,
  type Transaction,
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
  kind: 'purchase' | 'commit' | 'prompt' | 'permission' | 'tool';
  merchant?: string;
  category?: string;
  toolName?: string;
  evidenceIds: string[];
}

interface OrdinaryDayGroup {
  key: string;
  tx: Transaction[];
  prompts: AgentEvent[];
  tools: AgentEvent[];
  commits: GitCommit[];
}

const SENSITIVE_CONTEXT_RE = /医疗|医院|药房|药店|心理|精神|宗教|政治|成人|殡葬|丧葬|怀孕|流产|约会/;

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

function countBucket(value: number, unit: string): string {
  if (value <= 0) return `0 ${unit}`;
  if (value < 10) return `0–9 ${unit}`;
  if (value < 50) return `10–49 ${unit}`;
  if (value < 200) return `50–199 ${unit}`;
  return `200 ${unit}以上`;
}

function timeSlot(hour: number): string {
  if (hour < 6) return '深夜';
  if (hour < 9) return '早上';
  if (hour < 12) return '上午';
  if (hour < 14) return '中午';
  if (hour < 18) return '下午';
  if (hour < 21) return '傍晚';
  return '晚上';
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

function cleanName(text: string): string {
  return text.replace(/[（(]虚构[）)]/g, '').trim();
}

function countWord(n: number): string {
  return n === 1 ? '一' : String(n);
}

function isCoffeeCategory(category: string): boolean {
  return /咖啡|茶饮/.test(category);
}

function isSubscriptionTransaction(t: Transaction): boolean {
  return Boolean(t.subscriptionId?.trim()) || /订阅/.test(t.category);
}

function trustedMemories(data: YearbookData) {
  return getMemoriesForAudience(data.memories, 'trusted').filter((m) => !isDarkMemory(m));
}

function visibleMemoriesForLocation(data: YearbookData, audience: PrivacyLevel) {
  if (audience === 'self') return data.memories.filter((m) => !m.skipped);
  if (audience === 'public') return [];
  return trustedMemories(data);
}

function isNightParts(ts: string, localTz: string): boolean {
  const hour = getZonedDateParts(ts, localTz).hour;
  return hour >= 22 || hour < 6;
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
    } else if (e.kind === 'tool_call' && !e.isSidechain) {
      candidates.push({
        ts: e.ts, localTz: e.localTz, kind: 'tool', toolName: e.toolName, evidenceIds: e.evidenceIds,
      });
    }
  }

  candidates.sort((a, b) => Date.parse(b.ts) - Date.parse(a.ts) || a.ts.localeCompare(b.ts));
  const nightCandidates = candidates.filter((c) => isNightParts(c.ts, c.localTz));
  const pool = nightCandidates.length > 0 ? nightCandidates : candidates;
  const latest = pool[0];
  const evidenceIds = unique(pool.flatMap((c) => c.evidenceIds)).slice(0, 20);
  if (!latest) {
    return {
      headline: '夜里这一段，先留白。',
      lines: ['没有夜里的记录，不把空白补成故事。'],
      status: 'awaiting_input',
      evidenceIds: [],
    };
  }

  const p = getZonedDateParts(latest.ts, latest.localTz);
  if (!isNightParts(latest.ts, latest.localTz)) {
    return {
      headline: '最晚的一条记录在白天，夜里先留白。',
      lines: ['白天已有记录，夜里不补写。'],
      status: 'degraded_cases',
      evidenceIds,
    };
  }

  const selfTime = `${p.month}月${p.day}日，${pad2(p.hour)}:${pad2(p.minute)}`;
  const coarseTime =
    audience === 'trusted'
      ? `${p.month}月 · ${timeSlot(p.hour)}`
      : `第${Math.ceil(p.month / 3)}季度 · ${p.hour < 5 ? '深夜' : '夜间'}`;

  let action: string;
  if (latest.kind === 'commit') {
    action = '你还在提交代码。';
  } else if (latest.kind === 'prompt') {
    action = '你还在和Agent说话。';
  } else if (latest.kind === 'permission') {
    action = '你还在帮Agent确认下一步。';
  } else if (latest.kind === 'tool') {
    if (latest.toolName && /^(Edit|Write|NotebookEdit)$/i.test(latest.toolName)) {
      action = '你还在和Agent改东西。';
    } else if (latest.toolName === 'Bash') {
      action = '你还在和Agent跑命令。';
    } else {
      action = '你还在和Agent忙事情。';
    }
  } else {
    const place = cleanName(latest.merchant ?? '');
    if (audience === 'self' && place) {
      action = isCoffeeCategory(latest.category ?? '')
        ? `你在${place}买了杯喝的。`
        : `你在${place}花了一笔钱。`;
    } else {
      action = '你有一笔夜里的开销。';
    }
  }

  return {
    headline: cleanShortText(audience === 'self' ? `${selfTime}。${action}` : `${coarseTime}，${action}`),
    lines: ['只记这一刻，不猜你几点睡。'],
    status: 'ready',
    evidenceIds,
  };
}

function buildOrdinaryDayDraft(
  data: YearbookData,
  audience: PrivacyLevel,
  safePurchases: Transaction[],
  humanPrompts: AgentEvent[],
  nonBotCommits: GitCommit[],
): SceneDraft {
  const sensitiveDays = new Set<string>();
  for (const t of data.transactions) {
    if (t.kind === 'purchase' && inYear(t.tsAuth, t.localTz, data.year) && isSensitiveContext(t.category, t.merchant)) {
      sensitiveDays.add(localDayKey(t.tsAuth, t.localTz));
    }
  }

  const groups = new Map<string, OrdinaryDayGroup>();
  const touch = (key: string): OrdinaryDayGroup => {
    const existing = groups.get(key);
    if (existing) return existing;
    const next: OrdinaryDayGroup = { key, tx: [], prompts: [], tools: [], commits: [] };
    groups.set(key, next);
    return next;
  };
  for (const t of safePurchases) touch(localDayKey(t.tsAuth, t.localTz)).tx.push(t);
  for (const e of humanPrompts) touch(localDayKey(e.ts, e.localTz)).prompts.push(e);
  for (const e of data.agentEvents) {
    if (e.kind === 'tool_call' && !e.isSidechain && inYear(e.ts, e.localTz, data.year)) {
      touch(localDayKey(e.ts, e.localTz)).tools.push(e);
    }
  }
  for (const c of nonBotCommits) {
    if (c.isFork && c.parents.length < 2) continue;
    touch(localDayKey(c.authorTs, data.timeZone)).commits.push(c);
  }

  const summaries = [...groups.values()]
    .filter((g) => !sensitiveDays.has(g.key))
    .map((g) => {
      const sourceKinds = (g.tx.length > 0 ? 1 : 0) + (g.prompts.length + g.tools.length > 0 ? 1 : 0) + (g.commits.length > 0 ? 1 : 0);
      const total = g.tx.length + g.prompts.length + g.commits.length;
      return { group: g, sourceKinds, total };
    });
  const sortedTotals = summaries.map((s) => s.total).sort((a, b) => a - b);
  const median = sortedTotals.length > 0 ? sortedTotals[Math.floor((sortedTotals.length - 1) / 2)] : 0;
  const candidates = summaries
    .filter((s) => s.sourceKinds >= 2 && !(s.total >= 15 && s.total >= Math.max(1, median) * 3))
    .sort(
      (a, b) =>
        b.sourceKinds - a.sourceKinds ||
        Math.abs(a.total - median) - Math.abs(b.total - median) ||
        a.group.key.localeCompare(b.group.key),
    );

  const chosen = candidates[0]?.group;
  if (!chosen) {
    return {
      headline: '普通的一天，先留白。',
      lines: ['留下的记录太少，不替那天编细节。'],
      status: 'awaiting_input',
      evidenceIds: [],
    };
  }

  const [, ym, dm] = chosen.key.split('-');
  const month = Number(ym);
  const dayNum = Number(dm);
  const when =
    audience === 'self'
      ? `${month}月${dayNum}日`
      : audience === 'trusted' ? `${month}月的一天` : `第${Math.ceil(month / 3)}季度里的一天`;

  const actions: Array<{ ts: number; slot: string; text: string }> = [];
  const txSorted = [...chosen.tx].sort(
    (a, b) => Number(Boolean(a.subscriptionId)) - Number(Boolean(b.subscriptionId)) || Date.parse(a.tsAuth) - Date.parse(b.tsAuth),
  );
  const representativeTx = txSorted[0];
  if (representativeTx) {
    const place = cleanName(representativeTx.merchant);
    const category = representativeTx.category;
    const text =
      audience === 'public'
        ? '有一笔日常开销'
        : audience === 'self' && place
          ? isCoffeeCategory(category)
            ? `在${place}买了杯喝的`
            : /餐饮|食堂|面馆/.test(category)
              ? `在${place}吃了顿饭`
              : `在${place}买了${category}`
          : `买了${category}`;
    actions.push({
      ts: Date.parse(representativeTx.tsAuth),
      slot: timeSlot(getZonedDateParts(representativeTx.tsAuth, representativeTx.localTz).hour),
      text,
    });
  }

  if (chosen.prompts.length + chosen.tools.length > 0) {
    const hasEdit = chosen.tools.some((e) => e.toolName && /^(Edit|Write|NotebookEdit)$/i.test(e.toolName));
    const timedAgent = [
      ...chosen.prompts.map((e) => ({ ts: Date.parse(e.ts), hour: getZonedDateParts(e.ts, e.localTz).hour })),
      ...chosen.tools.map((e) => ({ ts: Date.parse(e.ts), hour: getZonedDateParts(e.ts, e.localTz).hour })),
    ].sort((a, b) => a.ts - b.ts)[0];
    const text = hasEdit
      ? audience === 'public' ? '让Agent改过东西' : '和Agent改了改东西'
      : chosen.prompts.length > 1 ? '和Agent说了几轮话' : '和Agent说了话';
    actions.push({ ts: timedAgent.ts, slot: timeSlot(timedAgent.hour), text });
  }

  if (chosen.commits.length > 0) {
    const firstCommit = [...chosen.commits].sort((a, b) => Date.parse(a.authorTs) - Date.parse(b.authorTs))[0];
    actions.push({
      ts: Date.parse(firstCommit.authorTs),
      slot: timeSlot(getZonedDateParts(firstCommit.authorTs, data.timeZone).hour),
      text: audience === 'public' ? '有代码提交记录' : '提交了代码',
    });
  }

  actions.sort((a, b) => a.ts - b.ts);
  const phrases = actions.map((a) => a.text);
  const headline = cleanShortText(`${when}，${phrases.slice(0, 2).join('，')}。`);
  const slots = unique(actions.map((a) => a.slot));
  const supplement = phrases[2]
    ? `${actions[2].slot}还${phrases[2]}。`
    : slots.length >= 2
      ? `这些动作落在${slots.slice(0, 3).join('和')}。`
      : `几件事都发生在${slots[0]}前后。`;

  return {
    headline,
    lines: [supplement],
    status: 'ready',
    evidenceIds: [
      ...chosen.tx.flatMap((t) => t.evidenceIds),
      ...chosen.prompts.flatMap((e) => e.evidenceIds),
      ...chosen.tools.flatMap((e) => e.evidenceIds),
      ...chosen.commits.flatMap((c) => c.evidenceIds),
    ],
  };
}

export function buildStoryScenes(data: YearbookData, audience: PrivacyLevel = 'self'): StoryScene[] {
  const cards = generateStoryCards({
    ...data,
    cardOverrides: data.cardOverrides.map((o) => (o.hidden ? { ...o, hidden: false } : o)),
  });
  const cardByNumber = new Map(cards.map((c) => [c.number, c]));
  const c4 = cardByNumber.get(4);
  const c5 = cardByNumber.get(5);
  const c6 = cardByNumber.get(6);
  const c7 = cardByNumber.get(7);
  const c8 = cardByNumber.get(8);

  const inYearPurchases = data.transactions.filter(
    (t) => t.kind === 'purchase' && inYear(t.tsAuth, t.localTz, data.year),
  );
  const safePurchases = inYearPurchases.filter((t) => !isSensitiveContext(t.category, t.merchant));
  const nonSubscriptionSafePurchases = safePurchases.filter((t) => !isSubscriptionTransaction(t));
  const firstPurchase = safePurchases
    .filter((t) => t.essential === false && t.currency === 'CNY')
    .sort((a, b) => Date.parse(a.tsAuth) - Date.parse(b.tsAuth))[0];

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
      return {
        headline: `你的${data.year}，藏在一些小事里。`,
        lines: [],
        status: hasSignal ? 'ready' : 'awaiting_input',
        evidenceIds: [],
      };
    })(),

    beginning: (() => {
      const dateOf = (iso: string, tz: string) => {
        const p = getZonedDateParts(iso, tz);
        return `${p.year}-${pad2(p.month)}-${pad2(p.day)}`;
      };
      const labelOf = (iso: string, tz: string) => {
        const full = dateOf(iso, tz);
        return audience === 'self' ? full : coarseAnchorDate(full, audience);
      };
      if (!firstPurchase && !firstPromptEvent && !firstCommitEvent) {
        return {
          headline: '一些第一次还没被记下来。',
          lines: ['可以补一句那天做了什么，也可以先空着。'],
          status: 'awaiting_input',
          evidenceIds: [],
        };
      }

      const purchaseLabel = firstPurchase ? labelOf(firstPurchase.tsAuth, firstPurchase.localTz) : '';
      const promptLabel = firstPromptEvent ? labelOf(firstPromptEvent.ts, firstPromptEvent.localTz) : '';
      const commitLabel = firstCommitEvent ? labelOf(firstCommitEvent.authorTs, data.timeZone) : '';
      let headline = '';
      const extras: string[] = [];

      if (firstPurchase) {
        const what = audience === 'self'
          ? cleanName(firstPurchase.merchant || firstPurchase.category)
          : audience === 'trusted' ? firstPurchase.category : '';
        if (audience === 'self' && what) {
          headline = `${purchaseLabel}，在${what}记下了一笔小开销。`;
        } else {
          headline = what ? `${purchaseLabel}，记下了一笔${what}开销。` : `${purchaseLabel}，记下了一笔日常小开销。`;
        }
        if (promptLabel) extras.push(`第一次和Agent说话在${promptLabel}`);
        if (commitLabel) extras.push(`第一次提交代码在${commitLabel}`);
      } else if (firstPromptEvent) {
        headline = `${promptLabel}，第一次和Agent说了话。`;
        if (commitLabel) extras.push(`第一次提交代码在${commitLabel}`);
      } else {
        headline = `${commitLabel}，第一次提交了代码。`;
        if (promptLabel) extras.push(`第一次和Agent说话在${promptLabel}`);
      }

      return {
        headline: cleanShortText(headline, 64),
        lines: extras.length > 0 ? [cleanShortText(`${extras.join('，')}。`, 80)] : [],
        status: (firstPurchase && firstPromptEvent && firstCommitEvent ? 'ready' : 'degraded_cases') as StoryCardStatus,
        evidenceIds: unique([
          ...(firstPurchase?.evidenceIds ?? []),
          ...(firstPromptEvent?.evidenceIds ?? []),
          ...(firstCommitEvent?.evidenceIds ?? []),
        ]),
      };
    })(),

    ritual: (() => {
      const byCategory = new Map<string, Transaction[]>();
      for (const t of nonSubscriptionSafePurchases) {
        if (t.currency !== 'CNY') continue;
        const list = byCategory.get(t.category) ?? [];
        list.push(t);
        byCategory.set(t.category, list);
      }
      const items = [...byCategory.values()]
        .filter((list) => list.length >= 2 && new Set(list.map((t) => t.merchant.trim()).filter(Boolean)).size > 0)
        .sort((a, b) => b.length - a.length || (a[0]?.category ?? '').localeCompare(b[0]?.category ?? ''))[0] ?? [];
      const category = items[0]?.category ?? null;
      const count = items.length;
      const merchantCounts = new Map<string, number>();
      for (const t of items) {
        if (t.merchant.trim()) merchantCounts.set(t.merchant, (merchantCounts.get(t.merchant) ?? 0) + 1);
      }
      const topMerchant = [...merchantCounts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0];
      if (!category || count === 0) {
        return {
          headline: '常做的那件小事，记录还不够。',
          lines: ['再多几笔，才看得出它像不像习惯。'],
          status: 'awaiting_input',
          evidenceIds: [],
        };
      }
      const times = items
        .map((t) => {
          const p = getZonedDateParts(t.tsAuth, t.localTz);
          return p.hour * 60 + p.minute;
        })
        .sort((a, b) => a - b);
      const mid = Math.floor(times.length / 2);
      const medianMin = times.length % 2 ? times[mid] : (times[mid - 1] + times[mid]) / 2;
      const medianTime = `${pad2(Math.floor(medianMin / 60))}:${pad2(medianMin % 60)}`;
      const safeCategory = audience === 'public' || isSensitiveContext(category) ? '日常开销' : category;
      const timeText = /^\d{2}:\d{2}$/.test(medianTime)
        ? audience === 'self' ? `${medianTime}前后` : timeSlot(Number(medianTime.slice(0, 2)))
        : null;
      const headline = count < 4
        ? `${safeCategory}记了${count}次，还算不上老习惯。`
        : `${safeCategory}，今年记了${count}次${timeText ? `，常在${timeText}` : ''}。`;
      const line = audience === 'self' && topMerchant
        ? `常去的是${cleanName(topMerchant)}。`
        : count < 4 ? '再多几笔，才看得出是不是习惯。' : '';
      return {
        headline: cleanShortText(headline, 64),
        lines: line ? [line] : [],
        status: count >= 4 ? 'ready' : 'degraded_cases',
        evidenceIds: items.flatMap((t) => t.evidenceIds),
      };
    })(),

    night: buildNightDraft(data, audience),

    'ordinary-day': buildOrdinaryDayDraft(data, audience, safePurchases, humanPrompts, nonBotCommits),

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
        if (audience === 'public') {
          return {
            headline: `${cities.length}座城市留下了地点记录。`,
            lines: ['具体是哪几座，这一版不写名字。'],
            status: 'ready',
          };
        }
        const names = cities.slice(0, 3).map((c) => c[0]).join('、');
        return {
          headline: `今年，你去过${cities.length}个城市。`,
          lines: [`${names}${cities.length > 3 ? '等地方' : ''}，都在记录里。`],
          status: 'ready',
          evidenceIds: cityEvidence,
        };
      }

      const merchantCounts = new Map<string, { count: number; category: string }>();
      for (const t of nonSubscriptionSafePurchases) {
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
          headline: '足迹这一页先留白。',
          lines: ['没填城市，也没常去的商户，不猜你去过哪儿。'],
          status: 'awaiting_input',
        };
      }
      if (audience !== 'self') {
        return {
          headline: audience === 'public'
            ? '有一些外出的开销记录，具体位置不展开。'
            : `常买的是「${topMerchant[1].category}」，只是没填城市。`,
          lines: [],
          status: topMerchant[1].count >= 2 ? 'ready' : 'degraded_cases',
        };
      }
      return {
        headline: `${cleanName(topMerchant[0])}，今年去了${countWord(topMerchant[1].count)}次。`,
        lines: merchants.length > 1 ? [`也常去${merchants.slice(1, 3).map((m) => cleanName(m[0])).join('、')}。`] : [],
        status: topMerchant[1].count >= 2 ? 'ready' : 'degraded_cases',
      };
    })(),

    objects: (() => {
      const userPicked = num(c4, 'userPickedCount') ?? 0;
      const reviewItems = data.transactions
        .filter((t) => Boolean(t.reviewVerdict) && !isSensitiveContext(t.merchant, t.category))
        .sort((a, b) => Date.parse(b.tsAuth) - Date.parse(a.tsAuth));
      const featured = data.durableItems.find((i) => i.events.length > 0);
      if (!featured && userPicked === 0) {
        return {
          headline: '物品这一页先留白。',
          lines: ['还没记下修补、转送或回头看的物件。'],
          status: 'awaiting_input',
        };
      }

      const latestReview = reviewItems[0];
      let reviewLine = '';
      if (latestReview?.reviewVerdict) {
        const label = cleanName(latestReview.merchant || latestReview.category || '这笔记录');
        if (audience === 'self') {
          reviewLine = `${label}，你写过“${latestReview.reviewVerdict}”。`;
        } else if (audience === 'trusted') {
          reviewLine = `回头看那些记录，你留过“${latestReview.reviewVerdict}”这样的话。`;
        }
      }

      if (featured) {
        const events = [...featured.events].sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
        const lastEvent = events[events.length - 1];
        const repairs = events.filter((e) => e.kind === 'repair');
        const name = cleanName(featured.name);
        const dateLabelOf = (iso: string) => {
          const d = getZonedDateParts(iso, data.timeZone);
          return audience === 'self' ? `${d.month}月${d.day}日` : `${d.month}月`;
        };
        const base = { status: c4?.status ?? ('ready' as StoryCardStatus), evidenceIds: c4?.evidenceIds ?? [] };

        if (lastEvent.kind === 'refund') {
          const refundLine = audience === 'self'
            ? lastEvent.note
              ? `${dateLabelOf(lastEvent.date)}的退货记录里写着：“${lastEvent.note}”。`
              : `退货记在${dateLabelOf(lastEvent.date)}。`
            : '';
          return {
            headline: audience === 'public' ? '有旧东西后来退掉了。' : `${name}，后来退掉了。`,
            lines: reviewLine ? [reviewLine] : refundLine ? [refundLine] : [],
            ...base,
          };
        }

        if (lastEvent.kind === 'transfer') {
          const transferLine = audience === 'self'
            ? lastEvent.note
              ? `${dateLabelOf(lastEvent.date)}的记录里写着：“${lastEvent.note}”。`
              : `转手记在${dateLabelOf(lastEvent.date)}。`
            : '';
          return {
            headline: audience === 'public' ? '有旧东西后来转给了别人。' : `${name}，后来转手了。`,
            lines: reviewLine ? [reviewLine] : transferLine ? [transferLine] : [],
            ...base,
          };
        }

        if (events.some((e) => e.kind === 'refund' || e.kind === 'transfer')) {
          const kindLabels = { buy: '买入', repair: '修补', refund: '退货', transfer: '转手' } as const;
          const kinds = unique(events.map((e) => e.kind)) as Array<keyof typeof kindLabels>;
          const recorded = kinds.map((k) => kindLabels[k]).join('、');
          return {
            headline: cleanShortText(audience === 'public' ? `有旧物记下了${recorded}。` : `${name}，记下了${recorded}的记录。`, 64),
            lines: reviewLine ? [reviewLine] : [],
            ...base,
          };
        }

        if (repairs.length > 0) {
          const latestRepair = repairs[repairs.length - 1];
          const repairLine = audience === 'self'
            ? latestRepair.note
              ? `${dateLabelOf(latestRepair.date)}那次修它，记的是“${latestRepair.note}”。`
              : `${dateLabelOf(latestRepair.date)}修过一次。`
            : '';
          return {
            headline: audience === 'public' ? '有旧东西送去修过。' : `${name}，修过${countWord(repairs.length)}次。`,
            lines: reviewLine ? [reviewLine] : repairLine ? [repairLine] : [],
            ...base,
          };
        }

        return {
          headline: audience === 'public'
            ? '有旧物记下了买入记录。'
            : `${name}，${events.length > 1 ? '记下了几次买入。' : '买过一次。'}`,
          lines: reviewLine ? [reviewLine] : [],
          ...base,
        };
      }

      return {
        headline: audience === 'public' ? '有几笔旧记录，你回头写了句评语。' : `${userPicked}笔记录，你回头写了句评语。`,
        lines: reviewLine ? [reviewLine] : [],
        status: c4?.status ?? 'ready',
        evidenceIds: c4?.evidenceIds ?? [],
      };
    })(),

    delegation: (() => {
      const turns = num(c5, 'humanTurns') ?? 0;
      const allow = num(c5, 'allowCount') ?? 0;
      const deny = num(c5, 'denyCount') ?? 0;
      if (turns === 0 && (num(c6, 'failureCount') ?? 0) === 0) {
        return {
          headline: '交给Agent做的事，这一页先留白。',
          lines: ['还没记下一起干活的来回。'],
          status: 'awaiting_input',
        };
      }
      const headline = audience === 'public'
        ? `和Agent的一来一回，记下了${countBucket(turns, '轮')}。`
        : `这一年，你和Agent说了${turns}轮话。`;
      const line = audience === 'public'
        ? allow + deny > 0 ? '你点过头让它继续，也喊过先停。' : ''
        : allow + deny > 0
          ? `你点头让它继续${allow}次，也叫停过${deny}次。`
          : '';
      return {
        headline,
        lines: line ? [line] : [],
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
          headline: '翻车救场这一页，先留白。',
          lines: ['没记到工具摔跟头，就不替它补。'],
          status: 'awaiting_input',
        };
      }
      if (rescueRate === null) {
        return {
          headline: audience === 'public'
            ? `工具有${countBucket(failureCount, '次')}没跑成。`
            : `工具有${failureCount}次没跑成。`,
          lines: ['后来有没有救回来，记录还看不太全。'],
          status: 'degraded_cases',
          evidenceIds: c6?.evidenceIds.slice(0, 20) ?? [],
        };
      }
      return {
        headline: audience === 'public'
          ? `工具有${countBucket(failureCount, '次')}没跑成，其中一部分后来又跑通了。`
          : `${failureCount}次没跑成之后，有${rescuedCount}件事最后跑通了。`,
        lines: [],
        status: c6?.status ?? 'ready',
        evidenceIds: c6?.evidenceIds.slice(0, 20) ?? [],
      };
    })(),

    'keep-release': (() => {
      const projectCount = num(c8, 'projectCount') ?? 0;
      const laidDown = num(c8, 'stateLaidDown') ?? 0;
      const hibernating = num(c8, 'stateHibernating') ?? 0;
      const retainedRatio = num(c7, 'approxRetainedRatio');
      if (projectCount === 0 && retainedRatio === null) {
        return {
          headline: '项目和放下的事，先留白。',
          lines: ['还没登记项目，也不用硬凑。'],
          status: 'awaiting_input',
        };
      }
      if (projectCount === 0) {
        return {
          headline: '项目清单还没填，这一页先留白。',
          lines: ['不拿改过的代码行数代替生活。'],
          status: 'awaiting_input',
        };
      }

      const restProjects = data.projects
        .filter((p) => !p.isFork && (p.manualState === 'laid_down' || p.manualState === 'hibernating'))
        .map((p) => cleanName(p.name));
      const restCount = laidDown + hibernating;
      if (audience === 'public') {
        return {
          headline: restCount > 0 ? '有些项目接着做，有些先放下。' : '今年记下了一些做过的项目。',
          lines: [],
          status: c8?.status ?? 'ready',
          evidenceIds: c8?.evidenceIds ?? [],
        };
      }
      if (restCount > 0) {
        return {
          headline: `${restCount}个项目，先收进了抽屉。`,
          lines: audience === 'self' && restProjects.length > 0 ? [`收起来的有${restProjects.slice(0, 2).join('、')}。`] : [],
          status: c8?.status ?? 'ready',
          evidenceIds: c8?.evidenceIds ?? [],
        };
      }
      const activeNames = data.projects.filter((p) => !p.isFork).slice(0, 2).map((p) => cleanName(p.name));
      return {
        headline: `今年记下了${projectCount}个项目。`,
        lines: audience === 'self' && activeNames.length > 0 ? [`${activeNames.join('、')}，都在清单里。`] : [],
        status: c8?.status ?? 'ready',
        evidenceIds: c8?.evidenceIds ?? [],
      };
    })(),

    memory: (() => {
      if (audience === 'public') {
        return {
          headline: '有些页只留给自己。',
          lines: [],
          status: 'ready',
          evidenceIds: [],
        };
      }
      const pool = audience === 'self'
        ? data.memories.filter((m) => !m.skipped && Boolean(m.text.trim())).sort((a, b) => (a.month ?? 99) - (b.month ?? 99) || a.id.localeCompare(b.id))
        : trustedMemories(data);
      const chosen = pool[pool.length - 1];
      if (!chosen) {
        return {
          headline: '这一页留着，等你愿意写。',
          lines: ['写一句或空着，都可以。'],
          status: 'awaiting_input',
        };
      }
      return {
        headline: chosen.month ? `${chosen.month}月，你写下一句：` : '你写下一句：',
        lines: [cleanShortText(chosen.text, 90)],
        status: 'ready',
        evidenceIds: isDarkMemory(chosen) ? [] : chosen.linkedIds,
      };
    })(),

    signature: {
      headline: `${data.year}年，落款是你。`,
      lines: [audience === 'self' ? '这些小事怎么讲、给谁看，都由你定。' : '这一版只放出适合这个范围看的内容。'],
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
      lines: (draft.lines ?? []).filter(Boolean).map((l) => cleanShortText(l, 140)).slice(0, 1),
      facts: (draft.facts ?? []).slice(0, 4),
      photos: scenePhotos,
      evidenceIds: audience === 'self' ? unique(draft.evidenceIds ?? []).slice(0, 50) : [],
      status: draft.status,
      isDemo: data.isFictionalDemo,
    };
  });
}
