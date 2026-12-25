import type {
  CardLegendItem,
  CrossSourceLink,
  DatePrecision,
  MonthlyMemory,
  PrivacyLevel,
  Project,
  ProjectState,
  StoryCard,
  StoryCardStatus,
  StoryCardTag,
  Transaction,
  YearbookData,
} from '../types/yearbook';
import { computeAgentMetrics, type AgentMetrics } from './agent';
import { computeFinanceMetrics, getZonedDateParts } from './finance';
import { computeGitMetrics, isBotCommit, type GitMetrics } from './git';
import { findEvidenceChains, linkLineStyle } from './links';

export const STORY_CARD_SPECS = [
  { number: 1, id: 'card-01', actId: 'act-1', actTitle: '第一幕 · 钱与日常', title: '开门三笔', symbol: '票根三联', metricKey: 'first_anchors' },
  { number: 2, id: 'card-02', actId: 'act-1', actTitle: '第一幕 · 钱与日常', title: '仪式与变形', symbol: '连续折线', metricKey: 'ritual_shift' },
  { number: 3, id: 'card-03', actId: 'act-1', actTitle: '第一幕 · 钱与日常', title: '订阅解剖', symbol: '双层对照票', metricKey: 'subscription_gap' },
  { number: 4, id: 'card-04', actId: 'act-1', actTitle: '第一幕 · 钱与日常', title: '小钱复议 + 物品年轮', symbol: '杂物架三帧', metricKey: 'review_and_items' },
  { number: 5, id: 'card-05', actId: 'act-2', actTitle: '第二幕 · 委托与协作', title: '委托进化', symbol: '阶梯轨迹', metricKey: 'delegation_bursts' },
  { number: 6, id: 'card-06', actId: 'act-2', actTitle: '第二幕 · 委托与协作', title: '翻车与救场', symbol: '救场票根', metricKey: 'failure_and_rescue' },
  { number: 7, id: 'card-07', actId: 'act-2', actTitle: '第二幕 · 委托与协作', title: '留下多少', symbol: '双层年轮', metricKey: 'retention_and_tests' },
  { number: 8, id: 'card-08', actId: 'act-3', actTitle: '第三幕 · 项目与归因', title: '项目六态', symbol: '六态标本卡', metricKey: 'project_six_states' },
  { number: 9, id: 'card-09', actId: 'act-3', actTitle: '第三幕 · 项目与归因', title: '四桶归因与非绿格', symbol: '四色硬线留白', metricKey: 'attribution_and_gaps' },
  { number: 10, id: 'card-10', actId: 'act-3', actTitle: '第三幕 · 项目与归因', title: '跨源追踪链', symbol: '五段证据链', metricKey: 'cross_source_chains' },
  { number: 11, id: 'card-11', actId: 'act-4', actTitle: '第四幕 · 同日与补录', title: '同日卷宗 + 角色六态', symbol: '三折档案页', metricKey: 'day_dossier_and_role' },
  { number: 12, id: 'card-12', actId: 'act-4', actTitle: '第四幕 · 同日与补录', title: '补录与无痕卡', symbol: '月票贴与暗卡', metricKey: 'memory_and_dark_cards' },
] as const;

export const ALL_CARD_TAGS: StoryCardTag[] = ['原始记录', '候选关联', '我的补录'];
export const DEFAULT_USER_TEXT_PLACEHOLDER = '待本人补写：机器只摆证据，不代写感受。';

const MEMORY_DATE_PRECISION_LABELS: Record<DatePrecision, string> = {
  exact: '精确到日',
  month: '只记到月',
  season: '季节/季度',
  unknown: '时间记不清',
};

export function isDarkMemory(memory: MonthlyMemory): boolean {
  return Boolean(memory.isDarkCard || !memory.allowEvidenceLink);
}

export function memoryTitleLabel(memory: MonthlyMemory): string {
  const monthPart = memory.month ? `${memory.month} 月 · ` : '';
  return `${monthPart}${memory.caption?.trim() || memory.theme || '本人月度记忆'}`;
}

export function memoryDateLabel(memory: MonthlyMemory): string {
  const precision = MEMORY_DATE_PRECISION_LABELS[memory.datePrecision] ?? memory.datePrecision;
  return `${memory.dateText?.trim() || '日期未填'}（${precision}）`;
}

export function getMemoriesForAudience(memories: readonly MonthlyMemory[], audience: PrivacyLevel): MonthlyMemory[] {
  return memories
    .filter((m) => {
      if (audience === 'self') return true;
      if (audience === 'public') return false;
      const visibilityOk = m.visibility === 'trusted' || m.visibility === 'public';
      const consentOk = m.whoAlias?.trim() ? m.bystanderConsent === true : true;
      return visibilityOk && consentOk && !m.skipped && Boolean(m.text.trim());
    })
    .sort((a, b) => (a.month ?? 99) - (b.month ?? 99) || a.id.localeCompare(b.id));
}
export const PROJECT_STATE_LABELS: Record<ProjectState, string> = {
  newborn: '新生',
  long_running: '长跑',
  restarted: '重启',
  hibernating: '冬眠',
  laid_down: '光荣放下',
  in_progress: '在途',
};

const ROLE_LABELS = ['守摊', '开荒', '亲手盯', '放手委托', '混合值守', '待本人命名'] as const;

export interface ProjectClassification {
  project: Project;
  state: ProjectState;
  stateSource: 'manual' | 'rule';
}

export function classifyProject(
  project: Project,
  nowIso: string,
  quietThresholdDays: number,
): ProjectClassification {
  if (project.manualState === 'hibernating' || project.manualState === 'laid_down') {
    return { project, state: project.manualState, stateSource: 'manual' };
  }
  const nowMs = Date.parse(nowIso);
  const createdMs = Date.parse(project.createdAt);
  const lastMs = project.lastActiveAt ? Date.parse(project.lastActiveAt) : createdMs;
  const ageDays = Math.max(0, (nowMs - createdMs) / 86400000);
  const idleDays = Math.max(0, (nowMs - lastMs) / 86400000);
  if ((project.restartCount ?? 0) > 0 && idleDays <= quietThresholdDays) {
    return { project, state: 'restarted', stateSource: 'rule' };
  }
  if (ageDays <= 30 && idleDays <= quietThresholdDays) {
    return { project, state: 'newborn', stateSource: 'rule' };
  }
  if (ageDays >= quietThresholdDays) {
    return { project, state: 'long_running', stateSource: 'rule' };
  }
  return { project, state: 'in_progress', stateSource: 'rule' };
}

function formatCny(cents: number): string {
  return `¥${(cents / 100).toFixed(2)}`;
}

function formatPct(value: number | null): string {
  return value === null ? '—' : `${(value * 100).toFixed(1)}%`;
}

function shortDate(iso: string): string {
  return iso.slice(0, 10);
}

function monthLabel(month: string): string {
  return `${Number(month.slice(5, 7))} 月`;
}

function median(values: readonly number[]): number {
  if (values.length === 0) return 0;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

function quantile(values: readonly number[], q: number): number {
  if (values.length === 0) return 0;
  const s = [...values].sort((a, b) => a - b);
  const pos = (s.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return s[lo] + (s[hi] - s[lo]) * (pos - lo);
}

interface RoleProfile {
  roleLabel: (typeof ROLE_LABELS)[number];
  ready: boolean;
  thresholdsSatisfied: number;
  sourcesPresent: number;
  counterexampleMonth: string | null;
  monthlyRoleCounts: Record<string, number>;
  activeMonths: number[];
}

function computeRoleProfile(
  data: YearbookData,
  agent: AgentMetrics,
  git: GitMetrics,
): RoleProfile {
  const monthKeys = Array.from({ length: 12 }, (_, i) => i + 1);
  const projectByRepo = new Map(data.projects.map((p) => [p.repoId, p]));
  const vector = monthKeys.map((m) => {
    const nonEssentialCents = data.transactions
      .filter((t) => {
        if (t.kind !== 'purchase' || t.essential !== false || t.currency !== 'CNY') return false;
        const parts = getZonedDateParts(t.tsAuth, t.localTz);
        return parts.year === data.year && parts.month === m;
      })
      .reduce((sum, t) => sum + t.amountCents, 0);
    const toolCalls = agent.monthly[m]?.toolCallCount ?? 0;
    const nonBotCommits = git.monthly[m]?.total ?? 0;
    const newRepoCommits = data.gitCommits.filter((c) => {
      if (c.isFork && c.parents.length < 2) return false;
      const parts = getZonedDateParts(c.authorTs, data.timeZone);
      if (parts.year !== data.year || parts.month !== m) return false;
      const proj = projectByRepo.get(c.repoId);
      return proj ? getZonedDateParts(proj.createdAt, data.timeZone).month === m : false;
    }).length;
    const newWorkShare = nonBotCommits > 0 ? newRepoCommits / nonBotCommits : 0;
    return { m, nonEssentialCents, toolCalls, nonBotCommits, newWorkShare };
  });

  const spendMonths = vector.filter((v) => v.nonEssentialCents > 0).length;
  const agentMonths = vector.filter((v) => v.toolCalls > 0).length;
  const gitMonths = vector.filter((v) => v.nonBotCommits > 0).length;
  const sourcesPresent = (spendMonths >= 3 ? 1 : 0) + (agentMonths >= 3 ? 1 : 0) + (gitMonths >= 3 ? 1 : 0);
  const activeMonths = vector.filter((v) => v.nonEssentialCents > 0 || v.toolCalls > 0 || v.nonBotCommits > 0);

  const dims = [
    { values: activeMonths.map((v) => v.nonEssentialCents), get: (v: (typeof vector)[number]) => v.nonEssentialCents },
    { values: activeMonths.map((v) => v.toolCalls), get: (v: (typeof vector)[number]) => v.toolCalls },
    { values: activeMonths.map((v) => v.newWorkShare), get: (v: (typeof vector)[number]) => v.newWorkShare },
  ];
  const thresholds = dims.map((d) => ({ p33: quantile(d.values, 0.33), p67: quantile(d.values, 0.67), count: d.values.length }));
  const thresholdsSatisfied = thresholds.filter((t) => t.count >= 3).length;

  const signatures = activeMonths.map((v) => ({
    m: v.m,
    key: dims.map((d, i) => (d.get(v) >= thresholds[i].p67 ? 'H' : 'L')).join(''),
  }));
  const counts = new Map<string, number>();
  for (const s of signatures) counts.set(s.key, (counts.get(s.key) ?? 0) + 1);
  const dominant = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] ?? 'LLL';
  const counterexample = signatures.find((s) => s.key !== dominant);
  const counterexampleMonth = counterexample ? `${data.year}-${String(counterexample.m).padStart(2, '0')}` : null;

  const ready =
    thresholdsSatisfied >= 3 &&
    sourcesPresent >= 2 &&
    activeMonths.length >= 3 &&
    counterexampleMonth !== null;

  const medianTool = median(dims[1].values);
  const medianNew = median(dims[2].values);
  const spendP67 = quantile(dims[0].values, 0.67);
  const roleFor = (v: { nonEssentialCents: number; toolCalls: number; newWorkShare: number }): (typeof ROLE_LABELS)[number] => {
    if (v.nonEssentialCents >= spendP67 && v.toolCalls >= medianTool && v.newWorkShare >= medianNew) return '混合值守';
    if (v.newWorkShare >= medianNew && v.toolCalls >= medianTool) return '放手委托';
    if (v.newWorkShare >= medianNew && v.toolCalls < medianTool) return '开荒';
    if (v.newWorkShare < medianNew && v.toolCalls >= medianTool) return '亲手盯';
    return '守摊';
  };

  let roleLabel: (typeof ROLE_LABELS)[number] = '待本人命名';
  const monthlyRoleCounts: Record<string, number> = {};
  for (const label of ROLE_LABELS) monthlyRoleCounts[label] = 0;
  if (ready) {
    const dominantSample = activeMonths.find((v) =>
      dims.map((d, i) => (d.get(v) >= thresholds[i].p67 ? 'H' : 'L')).join('') === dominant,
    ) ?? activeMonths[0];
    roleLabel = roleFor(dominantSample);
    for (const v of activeMonths) monthlyRoleCounts[roleFor(v)] += 1;
  } else {
    monthlyRoleCounts['待本人命名'] = activeMonths.length;
  }

  return {
    roleLabel,
    ready,
    thresholdsSatisfied,
    sourcesPresent,
    counterexampleMonth,
    monthlyRoleCounts,
    activeMonths: activeMonths.map((v) => v.m),
  };
}

function legend(label: string, value: string, shape: CardLegendItem['shape'] = 'solid'): CardLegendItem {
  return { label, value, shape };
}

interface CardDraft {
  status: StoryCardStatus;
  primaryTag: StoryCardTag;
  metrics: Record<string, number | string | null>;
  denominators: Record<string, number>;
  evidenceIds: string[];
  caseStudyIds?: string[];
  headline: string;
  userText?: string;
  visualNote: string;
  legend: CardLegendItem[];
  formula: string;
  denominatorNote: string;
  coverageSources: Array<'bill' | 'agent' | 'git' | 'github_api' | 'memory'>;
  exclusions: string[];
  boundaries: string[];
  metricDenominatorForDegrade?: number;
}

export function generateStoryCards(data: YearbookData): StoryCard[] {
  const year = data.year;
  const minDenom = data.settings.sampleMinDenominator || 10;
  const finance = computeFinanceMetrics(data.transactions, { year });
  const agent = computeAgentMetrics(data.agentEvents, { year, sampleMinDenominator: minDenom });
  const git = computeGitMetrics(data.gitCommits, {
    year,
    timeZone: data.timeZone,
    settings: data.settings,
    pullRequests: data.gitPullRequests,
    prSourceConnected: data.sources.some((s) => s.kind === 'github_api' && s.connected),
  });
  const nowIso = `${year}-12-31T23:59:59+08:00`;
  const projects = data.projects
    .filter((p) => !p.isFork)
    .map((p) => classifyProject(p, nowIso, data.settings.quietThresholdDays));
  const overrides = new Map(data.cardOverrides.map((o) => [o.cardId, o]));
  const activeLinks = data.links.filter((l) => l.status !== 'rejected');
  const solidLinks = data.links.filter((l) => linkLineStyle(l) === 'solid');
  const dashedLinks = data.links.filter((l) => linkLineStyle(l) === 'dashed');
  const chains = findEvidenceChains(data.links, 5);

  const nonBotCommitsSorted = selectFirstAnchorCommits(data.gitCommits, data, year);
  const firstPurchase = finance.nonEssential.first;
  const firstPrompt = agent.prompts.firstNonEmptyPrompt;
  const firstCommit = nonBotCommitsSorted[0];
  const anchorTimes = [firstPurchase?.ts, firstPrompt?.ts, firstCommit?.authorTs].filter((x): x is string => Boolean(x));
  const spanDays = anchorTimes.length >= 2
    ? Math.round(((Math.max(...anchorTimes.map((t) => Date.parse(t))) - Math.min(...anchorTimes.map((t) => Date.parse(t)))) / 86400000) * 10) / 10
    : null;

  const ritualGroup = pickRitualAnchor(data.transactions, year);
  const ritualTimes = ritualGroup.items
    .map((t) => {
      const parts = getZonedDateParts(t.tsAuth, t.localTz);
      return parts.hour * 60 + parts.minute;
    })
    .sort((a, b) => a - b);
  const ritualMedianMin = ritualTimes.length > 0 ? Math.round(median(ritualTimes)) : null;
  const ritualMedianLabel = ritualMedianMin === null ? '—' : `${String(Math.floor(ritualMedianMin / 60)).padStart(2, '0')}:${String(ritualMedianMin % 60).padStart(2, '0')}`;
  const ritualWeeks = ritualGroup.items.length > 0
    ? Math.max(1, Math.ceil((Date.parse(`${year}-12-31T00:00:00Z`) - Date.parse(`${year}-01-01T00:00:00Z`) + 86400000) / (7 * 86400000)))
    : 0;
  const migrationMonth = findMigrationMonth(ritualGroup.items, year);

  const subStats = data.subscriptions.map((sub) => {
    const paidMonthSet = new Set(
      data.transactions
        .filter((t) => t.subscriptionId === sub.id && t.kind === 'purchase' && t.currency === sub.currency && t.tsAuth.startsWith(String(year)))
        .map((t) => t.tsAuth.slice(0, 7)),
    );
    const activeSet = new Set(sub.activeMonths.filter((m) => m.startsWith(`${year}-`)));
    const paidCents = data.transactions
      .filter((t) => t.subscriptionId === sub.id && t.kind === 'purchase' && t.currency === sub.currency && t.tsAuth.startsWith(String(year)))
      .reduce((sum, t) => sum + t.amountCents, 0);
    return { sub, paidMonths: paidMonthSet.size, activeMonths: activeSet.size, paidCents, changeCount: sub.priceChanges.filter((c) => c.month.startsWith(`${year}-`)).length };
  });
  const totalPaidMonths = subStats.reduce((s, x) => s + x.paidMonths, 0);
  const totalActiveMonths = subStats.reduce((s, x) => s + x.activeMonths, 0);
  const subPaidByCurrency = new Map<string, { cents: number; count: number }>();
  for (const t of data.transactions) {
    if (!t.subscriptionId || t.kind !== 'purchase' || !t.tsAuth.startsWith(`${year}-`)) continue;
    const entry = subPaidByCurrency.get(t.currency) ?? { cents: 0, count: 0 };
    entry.cents += t.amountCents;
    entry.count += 1;
    subPaidByCurrency.set(t.currency, entry);
  }
  const cnySubPaidCents = subPaidByCurrency.get('CNY')?.cents ?? 0;
  const otherCurrencyPaymentCount = [...subPaidByCurrency.entries()]
    .filter(([currency]) => currency !== 'CNY')
    .reduce((sum, [, v]) => sum + v.count, 0);
  const currencyLegend = [...subPaidByCurrency.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([currency, v]) =>
      legend(`订阅扣款（${currency}）`, `${(v.cents / 100).toFixed(2)} ${currency}（原币独立计算）`, currency === 'CNY' ? 'solid' : 'hollow'),
    );

  const reviewTagged = data.transactions.filter((t) => t.reviewVerdict !== undefined);
  const verdictCounts = { 真浪费: 0, 买了安心: 0, 交了学费: 0, 说不清: 0 } as Record<string, number>;
  for (const t of reviewTagged) if (t.reviewVerdict) verdictCounts[t.reviewVerdict] += 1;
  const durableEventCount = data.durableItems.reduce((s, item) => s + item.events.length, 0);

  const stateCounts: Record<ProjectState, number> = {
    newborn: 0, long_running: 0, restarted: 0, hibernating: 0, laid_down: 0, in_progress: 0,
  };
  for (const p of projects) stateCounts[p.state] += 1;

  const nonDarkMemories = data.memories.filter((m) => m.allowEvidenceLink && !m.isDarkCard);
  const darkMemories = data.memories.filter((m) => !m.allowEvidenceLink || m.isDarkCard);
  const memoryByMonth = new Map(data.memories.filter((m) => m.month).map((m) => [m.month!, m]));
  let recordedMonths = 0;
  let skippedMonths = 0;
  let pendingMonths = 0;
  const monthLegend: CardLegendItem[] = [];
  for (let m = 1; m <= 12; m += 1) {
    const mem = memoryByMonth.get(m);
    if (mem?.isDarkCard || (mem && !mem.allowEvidenceLink)) monthLegend.push(legend(`${m} 月`, '暗卡（不挂证据）', 'hollow'));
    else if (mem && (mem.skipped || !mem.text.trim())) {
      skippedMonths += 1;
      monthLegend.push(legend(`${m} 月`, '已跳过', 'hollow'));
    } else if (mem) {
      recordedMonths += 1;
      monthLegend.push(legend(`${m} 月`, '已补录', 'solid'));
    } else {
      pendingMonths += 1;
      monthLegend.push(legend(`${m} 月`, '待补录', 'hatch'));
    }
  }

  const dossier = buildDayDossier(data);
  const roleProfile = computeRoleProfile(data, agent, git);
  const retentionReady = git.retention.measuredCommitCount >= minDenom && git.retention.cleanAddedWithMeasure > 0;
  const gatedRetainedRatio = retentionReady ? git.retention.approxRetainedRatio : null;
  const gatedTestDocShare = retentionReady ? git.loc.testDocShare : null;

  const codingStats = agent.byTaskLayer.coding;
  const card05Ready = codingStats.verifiableCount >= minDenom && agent.prompts.humanTurns > 0;

  const drafts: CardDraft[] = [
    {
      status: firstPurchase && firstPrompt && firstCommit ? 'ready' : anchorTimes.length > 0 ? 'degraded_cases' : 'awaiting_input',
      primaryTag: '原始记录',
      metrics: {
        netConsumptionCents: finance.netConsumptionCents,
        anchorsFound: anchorTimes.length,
        spanDays,
        firstNonEssentialDate: firstPurchase ? shortDate(firstPurchase.ts) : null,
        firstNonEssentialCents: firstPurchase?.amountCents ?? null,
        firstPromptDate: firstPrompt ? shortDate(firstPrompt.ts) : null,
        firstCommitDate: firstCommit ? shortDate(firstCommit.authorTs) : null,
      },
      denominators: { expectedAnchors: 3, anchorsFound: anchorTimes.length },
      evidenceIds: unique([
        ...(firstPurchase?.evidenceIds ?? []),
        ...(firstPrompt?.evidenceIds ?? []),
        ...(firstCommit?.evidenceIds ?? []),
      ]),
      caseStudyIds: [firstPurchase?.id, firstPrompt?.id, firstCommit?.sha].filter((x): x is string => Boolean(x)),
      headline:
        firstPurchase && firstPrompt && firstCommit
          ? `记录窗内首次：三个锚点首尾相隔 ${spanDays} 天`
          : `记录窗内首次锚点仅找到 ${anchorTimes.length}/3 个`,
      visualNote: '三张叠放票根；精确时刻只在私享版展示，原文默认隐藏。',
      legend: [
        legend('首笔非刚需消费', firstPurchase ? `${shortDate(firstPurchase.ts)} · ${formatCny(firstPurchase.amountCents)}` : '待补录'),
        legend('第一条非空人类 prompt', firstPrompt ? shortDate(firstPrompt.ts) : '待补录', 'hollow'),
        legend('首个有效非 Bot 提交', firstCommit ? shortDate(firstCommit.authorTs) : '待补录', 'hollow'),
      ],
      formula: '按 timeBasis=auth 筛选年内 kind=purchase 且 essential=false 的最早一笔；人类非空 prompt 与清洗去重后非 Bot 提交各取最早时间戳；首尾间隔=(max-min)/86400000。',
      denominatorNote: '固定 3 个锚点类型；此处只称“记录窗内首次”，不称人生首次。',
      coverageSources: ['bill', 'agent', 'git'],
      exclusions: ['内部转账、还款、退款与取现不参与首笔消费', 'Bot、fork 非合并提交与 SHA 重复不参与首个 commit'],
      boundaries: ['账单须完成清洗后口径才稳定', '精确时刻在公开场景只保留日期或月份', 'prompt 原文不进入卡片指标'],
    },
    {
      status: ritualGroup.items.length >= 4 ? 'ready' : ritualGroup.items.length > 0 ? 'degraded_cases' : 'awaiting_input',
      primaryTag: '候选关联',
      metrics: {
        anchorCategory: ritualGroup.category ?? null,
        ritualCount: ritualGroup.items.length,
        distinctMerchants: ritualGroup.merchantCount,
        weeklyFrequency: ritualWeeks > 0 ? Math.round((ritualGroup.items.length / ritualWeeks) * 100) / 100 : null,
        medianLocalTime: ritualMedianLabel,
        migrationMonth: migrationMonth ?? null,
      },
      denominators: { ritualPurchases: ritualGroup.items.length, weeksInYear: ritualWeeks },
      evidenceIds: unique(ritualGroup.items.flatMap((t) => t.evidenceIds)),
      caseStudyIds: ritualGroup.items.slice(0, 3).map((t) => t.id),
      headline:
        ritualGroup.items.length > 0
          ? `「${ritualGroup.category}」年内记录 ${ritualGroup.items.length} 次，时段中位数 ${ritualMedianLabel}`
          : '尚未找到可重复的周期锚点，待补录',
      visualNote: '一条连续折线按月穿过不同时段中位数；换商户不切断线。',
      legend: [
        legend('记录频次', `${ritualGroup.items.length} 次`),
        legend('时段中位数', ritualMedianLabel, 'hollow'),
        legend('时段迁移月份', migrationMonth ? monthLabel(migrationMonth) : '未见明显迁移', 'hatch'),
      ],
      formula: '候选锚点=年内购买次数最多的品类（至少 2 次）；周频=次数/自然周数；时段中位数按交易 localTz 将时间转为分钟取中位数；迁移点=相邻月中位时段变化最大的月份。',
      denominatorNote: `分母为锚点品类购买记录数 ${ritualGroup.items.length}；未接入时段或线下现金不补齐。`,
      coverageSources: ['bill', 'memory'],
      exclusions: ['退款、取现与内部转账不进入仪式频次', '未输出具体通勤路线或固定地点'],
      boundaries: ['周期稳定不等于享受；断档也不代表意志薄弱', '同一品类可能在不同商户发生，MCC 只代表商户主营'],
    },
    {
      status: totalPaidMonths > 0 ? 'ready' : 'awaiting_input',
      primaryTag: '原始记录',
      metrics: {
        totalPaidMonths,
        totalActiveMonths,
        monthGap: totalPaidMonths - totalActiveMonths,
        paidCents: cnySubPaidCents,
        paidCentsCny: cnySubPaidCents,
        otherCurrencyPaymentCount,
        subscriptionCurrenciesCount: subPaidByCurrency.size,
        apiEquivalentEstimateCents: agent.cost.apiEquivalentEstimateCents,
        priceChangeCount: subStats.reduce((s, x) => s + x.changeCount, 0),
      },
      denominators: { paidMonths: totalPaidMonths, activeMonths: totalActiveMonths, subscriptions: subStats.length },
      evidenceIds: unique(subStats.flatMap((x) => x.sub.evidenceIds)),
      caseStudyIds: subStats.slice(0, 3).map((x) => x.sub.id),
      headline: totalPaidMonths > 0 ? `付费 ${totalPaidMonths} 个月 · 有活跃记录 ${totalActiveMonths} 个月` : '未记录订阅扣款，待补录',
      visualNote: '买了几个月 / 开了几个月对照票；停扣一端画虚线。',
      legend: subStats.length > 0
        ? [
            ...subStats.map((x) => legend(x.sub.name, `付费 ${x.paidMonths} 月 / 活跃 ${x.activeMonths} 月`, x.paidMonths > x.activeMonths ? 'hatch' : 'solid')),
            ...currencyLegend,
          ]
        : [legend('订阅', '待补录', 'hatch')],
      formula: 'paidMonths=年内带 subscriptionId 的 purchase 去重 YYYY-MM 数；activeMonths=订阅档案中落在年内的活跃月份集合大小；两者分别计数，不相加。',
      denominatorNote: '会员实付来自账单分单位金额；Agent API 等价估算单独列示，绝不并入会员实付。',
      coverageSources: ['bill', 'agent'],
      exclusions: [`CNY 会员实付 ${formatCny(cnySubPaidCents)}，其他币种记录 ${otherCurrencyPaymentCount} 笔按原币单列、绝不直接相加折算`, `API 等价估算 ${formatCny(agent.cost.apiEquivalentEstimateCents)} 与会员实付分列`, '无扣款月份不自动推断已退订'],
      boundaries: ['扣款停止不等于退订成功（可能换卡或改渠道）', '公开版默认只给比例或档位，不公开全部商户名'],
    },
    {
      status: reviewTagged.length > 0 || durableEventCount > 0 ? 'ready' : 'awaiting_input',
      primaryTag: '我的补录',
      metrics: {
        userPickedCount: reviewTagged.length,
        verdictWaste: verdictCounts['真浪费'],
        verdictComfort: verdictCounts['买了安心'],
        verdictLesson: verdictCounts['交了学费'],
        verdictUnsure: verdictCounts['说不清'],
        durableItemCount: data.durableItems.length,
        durableEventCount,
      },
      denominators: { userPickedItems: reviewTagged.length, durableItems: data.durableItems.length },
      evidenceIds: unique([
        ...reviewTagged.flatMap((t) => t.evidenceIds),
        ...data.durableItems.flatMap((d) => d.events.flatMap((e) => e.evidenceIds)),
      ]),
      caseStudyIds: reviewTagged.slice(0, 3).map((t) => t.id),
      headline: reviewTagged.length > 0 || durableEventCount > 0 ? `${reviewTagged.length} 件复议物品 · ${durableEventCount} 个物品节点` : '未勾选复议物品，待补录',
      visualNote: 'DIY 杂物架三帧：买入—修补—离开/留下；四选判词章。',
      legend: [
        legend('真浪费（本人选）', `${verdictCounts['真浪费']} 件`, 'solid'),
        legend('买了安心（本人选）', `${verdictCounts['买了安心']} 件`, 'solid'),
        legend('交了学费（本人选）', `${verdictCounts['交了学费']} 件`, 'hollow'),
        legend('说不清（本人选）', `${verdictCounts['说不清']} 件`, 'hatch'),
      ],
      formula: '仅统计 reviewVerdict 非空的本人勾选交易，以及 durableItems.events 中 buy/repair/refund/transfer 显式节点；不按使用率自动打判词。',
      denominatorNote: `本人勾选分母 ${reviewTagged.length} 件；未勾选交易不进入四选占比。`,
      coverageSources: ['bill', 'memory'],
      exclusions: ['模型未预填任何判词', '金额字段默认不出现在公开图例'],
      boundaries: ['低使用率不等于浪费', '四选判词只有本人可以填写或修改'],
    },
    {
      status: card05Ready ? 'ready' : agent.toolOutcomes.knownOutcomeDenominator > 0 || agent.tasks.caseStudies.length > 0 ? 'degraded_cases' : 'awaiting_input',
      primaryTag: '原始记录',
      metrics: {
        burstP50: agent.toolBursts.p50,
        burstP90: agent.toolBursts.p90,
        humanTurns: agent.prompts.humanTurns,
        allowCount: agent.permissions.allow,
        denyCount: agent.permissions.deny,
        allowShare: agent.permissions.allowShare,
        passAt1: codingStats.passAt1,
        codingPassAt1: codingStats.passAt1,
        explorationPassAt1: agent.byTaskLayer.exploration.passAt1,
        codingVerifiableTasks: codingStats.verifiableCount,
        explorationVerifiableTasks: agent.byTaskLayer.exploration.verifiableCount,
        unknownLayerVerifiableTasks: agent.byTaskLayer.unknown.verifiableCount,
        compactCount: agent.compact.count,
      },
      denominators: {
        verifiableTasks: agent.tasks.verifiableCount,
        codingVerifiableTasks: codingStats.verifiableCount,
        explorationVerifiableTasks: agent.byTaskLayer.exploration.verifiableCount,
        bursts: agent.toolBursts.bursts.length,
        permissionDecisions: agent.permissions.decisionDenominator,
        humanPrompts: agent.prompts.humanTurns,
      },
      evidenceIds: agent.evidenceIds,
      caseStudyIds: agent.tasks.caseStudies.map((c) => c.taskId),
      headline:
        card05Ready
          ? `编码任务 P50=${agent.toolBursts.p50 ?? '—'} / P90=${agent.toolBursts.p90 ?? '—'}；编码/探索可验证任务 ${codingStats.verifiableCount}/${agent.byTaskLayer.exploration.verifiableCount}`
          : agent.toolOutcomes.knownOutcomeDenominator > 0 || agent.tasks.caseStudies.length > 0
            ? `样本不足，只展示 ${agent.tasks.caseStudies.length} 个真实案例`
            : '尚无可验证任务记录，待补录',
      visualNote: '月度动作阶梯图；编码任务与探索问答分层线稿。',
      legend: [
        legend('连续调用 P50 / P90', `${agent.toolBursts.p50 ?? '—'} / ${agent.toolBursts.p90 ?? '—'}`),
        legend('编码 vs 探索可验证任务', `${codingStats.verifiableCount} / ${agent.byTaskLayer.exploration.verifiableCount}`),
        legend('编码层 Pass@1（门控后）', formatPct(codingStats.passAt1), 'hollow'),
        legend('明确批准 / 拒绝', `${agent.permissions.allow} / ${agent.permissions.deny}`, 'hollow'),
        legend('compact 次数', `${agent.compact.count} 次`, 'hatch'),
      ],
      formula: '先按 taskLayer（coding/exploration/unknown，取任务内最早显式层级，缺失归 unknown）对任务分组，再在各层内筛含 verification 的可验证任务；Pass@1 以编码层首次 verification 通过数/编码层可验证任务数计算，探索层单独计算不混入；连续工具调用 P50/P90 取人类轮次间调用数线性插值取整；allowShare=allow/(allow+deny)。',
      denominatorNote: `编码层可验证任务分母 ${codingStats.verifiableCount}（低于 ${minDenom} 降级）；探索层可验证分母 ${agent.byTaskLayer.exploration.verifiableCount}；权限 decision 分母 ${agent.permissions.decisionDenominator}。`,
      coverageSources: ['agent'],
      exclusions: [`忽略 ${agent.permissions.modeSnapshotsIgnored} 个 permissionMode 快照作为批准证据`, '剔除 tool_result、system_reminder 与 sidechain 人类轮次', '未标 taskLayer 的任务归入 unknown，不自动并入编码层'],
      boundaries: ['权限模式只是模式快照，不等于批准结果', '编码或探索任务分母不足时不展示该层 Pass@1 或人设标签'],
      metricDenominatorForDegrade: codingStats.verifiableCount,
    },
    {
      status: agent.tasks.failedVerifiableCount >= minDenom ? 'ready' : agent.toolOutcomes.failure > 0 || agent.tasks.caseStudies.length > 0 ? 'degraded_cases' : 'awaiting_input',
      primaryTag: '原始记录',
      metrics: {
        failureCount: agent.toolOutcomes.failure,
        failureRate: agent.toolOutcomes.failureRate,
        rescueRate: agent.tasks.failedVerifiableCount >= minDenom ? agent.tasks.rescueRate : null,
        rescuedCount: agent.tasks.rescuedCount,
        repeatedFailureLoops: agent.repeatedFailureLoops.count,
        passAt1: agent.tasks.passAt1,
      },
      denominators: {
        knownToolOutcomes: agent.toolOutcomes.knownOutcomeDenominator,
        failedVerifiableTasks: agent.tasks.failedVerifiableCount,
        sampleMinDenominator: minDenom,
      },
      evidenceIds: agent.evidenceIds,
      caseStudyIds: agent.tasks.caseStudies.map((c) => c.taskId),
      headline:
        agent.tasks.failedVerifiableCount >= minDenom
          ? `工具失败率 ${formatPct(agent.toolOutcomes.failureRate)}；救场率 ${formatPct(agent.tasks.rescueRate)}`
          : agent.toolOutcomes.failure > 0 || agent.tasks.caseStudies.length > 0
            ? `样本不足，只展示 ${agent.tasks.caseStudies.length} 个真实案例`
            : '未记录到工具失败，救场样本待补录',
      visualNote: '救场票根：左侧失败刻痕，右侧通过时刻；默认只放模板句。',
      legend: [
        legend('工具失败率', `${agent.toolOutcomes.failure}/${agent.toolOutcomes.knownOutcomeDenominator}（${formatPct(agent.toolOutcomes.failureRate)}）`),
        legend('救场（样本达标时）', `${agent.tasks.rescuedCount}/${agent.tasks.failedVerifiableCount}（${agent.tasks.failedVerifiableCount >= minDenom ? formatPct(agent.tasks.rescueRate) : '样本不足不硬算'}）`, 'hollow'),
        legend('同参连续失败 ≥3 循环', `${agent.repeatedFailureLoops.count} 组`, 'hatch'),
      ],
      formula: '工具失败率=failure/(success+failure)，unknown 结果单列；救场率=首次失败后至观测窗末出现 verificationPassed=true 的任务数/曾失败且可验证任务数；连续同参失败循环需同一 argsFingerprint 连续 ≥3 次 failure。',
      denominatorNote: agent.tasks.rescueDenominatorNote,
      coverageSources: ['agent'],
      exclusions: [`未知结果工具调用 ${agent.toolOutcomes.unknown} 次不进成败分母`, '原始日志截图默认不整屏引用'],
      boundaries: ['救场原文必须本人逐句放行', '有效任务分母不足时只展示真实案例，不硬算比率'],
      metricDenominatorForDegrade: agent.tasks.failedVerifiableCount,
    },
    {
      status: retentionReady ? 'ready' : git.nonBotCommitCount > 0 ? 'degraded_cases' : 'awaiting_input',
      primaryTag: '原始记录',
      metrics: {
        approxRetainedRatio: gatedRetainedRatio,
        testDocShare: gatedTestDocShare,
        cleanAddedLines: git.loc.cleanAddedLines,
        cleanDiffLines: git.loc.cleanDiffLines,
        measuredCommitCount: git.retention.measuredCommitCount,
        agentRelatedCommitCount: git.retention.agentRelatedCommitCount,
      },
      denominators: {
        agentRelatedCommits: git.retention.agentRelatedCommitCount,
        measuredCommits: git.retention.measuredCommitCount,
        cleanDiffLines: git.loc.cleanDiffLines,
      },
      evidenceIds: git.evidenceIds,
      caseStudyIds: data.gitCommits.filter((c) => c.retainedCleanLines !== undefined && c.parents.length < 2).slice(0, 3).map((c) => c.sha),
      headline:
        retentionReady
          ? `近似留存 ${formatPct(gatedRetainedRatio)} · 测试与文档 clean diff 占比 ${formatPct(gatedTestDocShare)}`
          : git.nonBotCommitCount > 0
            ? `样本不足，只展示 ${git.retention.measuredCommitCount} 个已测量真实案例（比例不硬算）`
            : '尚无代码留存测量，待补录',
      visualNote: '“写过”与“留下”双层年轮：外层虚线标注近似，内层实线为 clean diff。',
      legend: [
        legend('近似留存比例（门控后）', formatPct(gatedRetainedRatio), 'hollow'),
        legend('测试与文档 clean diff（门控后）', formatPct(gatedTestDocShare), 'solid'),
        legend('已测量/相关提交', `${git.retention.measuredCommitCount}/${git.retention.agentRelatedCommitCount} 个`, 'hatch'),
      ],
      formula: '近似留存=已测量提交 retainedCleanLines 之和 / 同批提交 cleanAddedLines；testDocShare=测试与文档 clean diff 行数 / 全部 clean diff 行数。',
      denominatorNote: `门控分母 measuredCommitCount=${git.retention.measuredCommitCount}（需 ≥${minDenom} 才显示留存及 clean diff 比例）；merge 与未测量提交不进留存分母；clean diff 参考行数 ${git.loc.cleanDiffLines} 行。`,
      coverageSources: ['git'],
      exclusions: [`merge 提交 ${git.loc.mergeCommitsExcluded} 个不计 LOC`, `lockfile/generated/vendor/minified/纯格式化文件共 ${git.loc.excludedFilesCount} 个不计 clean diff`, `${git.botCommitIds.length} 个 Bot 提交已剔除`],
      boundaries: ['无 checkpoint 快照时只能标近似，未测量部分不补算', 'LOC 不用于衡量个人价值'],
    },
    {
      status: projects.length > 0 ? 'ready' : 'awaiting_input',
      primaryTag: '原始记录',
      metrics: {
        projectCount: projects.length,
        stateNewborn: stateCounts.newborn,
        stateLongRunning: stateCounts.long_running,
        stateRestarted: stateCounts.restarted,
        stateHibernating: stateCounts.hibernating,
        stateLaidDown: stateCounts.laid_down,
        stateInProgress: stateCounts.in_progress,
      },
      denominators: { projects: projects.length, quietThresholdDays: data.settings.quietThresholdDays },
      evidenceIds: unique(projects.flatMap((p) => p.project.evidenceIds)),
      caseStudyIds: projects.slice(0, 3).map((p) => p.project.id),
      headline: projects.length > 0 ? `${projects.length} 个项目：新生 ${stateCounts.newborn} · 长跑 ${stateCounts.long_running} · 放下 ${stateCounts.laid_down}` : '尚未登记项目，待补录',
      visualNote: '每个项目一张标本卡：编号、寿命、重启次数与最大静默，不打战斗力分。',
      legend: (Object.keys(PROJECT_STATE_LABELS) as ProjectState[]).map((state) =>
        legend(PROJECT_STATE_LABELS[state], `${stateCounts[state]} 个`, state === 'hibernating' || state === 'laid_down' ? 'hatch' : 'solid'),
      ),
      formula: `manualState 优先（hibernating/laid_down 仅本人标注）；其余 restartCount>0 且静默≤阈值判重启，年龄≤30 天判新生，年龄≥静默阈值（默认 ${data.settings.quietThresholdDays} 天）判长跑，其余在途。`,
      denominatorNote: `分母为登记的非 fork 项目数 ${projects.length}；静默阈值 ${data.settings.quietThresholdDays} 天可由本人调整。`,
      coverageSources: ['git', 'memory'],
      exclusions: ['fork 项目不进入个人项目状态计数', '冬眠与放下从不由机器自动宣判'],
      boundaries: ['不做项目羞耻榜；not_planned 是合理关闭', '私库名默认只进私享版'],
    },
    {
      status: git.nonBotCommitCount === 0 ? 'awaiting_input' : git.pullRequests.dataAvailable ? 'ready' : 'degraded_cases',
      primaryTag: '原始记录',
      metrics: {
        humanShare: git.shares.human,
        agentShare: git.shares.agent,
        unknownShare: git.shares.unknown,
        humanCommits: git.byBucket.human,
        agentCommits: git.byBucket.agent,
        unknownCommits: git.byBucket.unknown,
        ciBotCommitsExcluded: git.byBucket.ci_bot,
        prDataStatus: git.pullRequests.dataAvailable ? '已接入 PR 数据' : '未接入 PR 数据',
        prHumanShare: git.pullRequests.dataAvailable ? git.pullRequests.shares.human : null,
        prAgentShare: git.pullRequests.dataAvailable ? git.pullRequests.shares.agent : null,
        prUnknownShare: git.pullRequests.dataAvailable ? git.pullRequests.shares.unknown : null,
        prHumanCount: git.pullRequests.dataAvailable ? git.pullRequests.byBucket.human : null,
        prAgentCount: git.pullRequests.dataAvailable ? git.pullRequests.byBucket.agent : null,
        prUnknownCount: git.pullRequests.dataAvailable ? git.pullRequests.byBucket.unknown : null,
        prCiBotExcluded: git.pullRequests.dataAvailable ? git.pullRequests.byBucket.ci_bot : null,
        subtractionDays: git.subtractionDays.count,
        longestBlankDays: git.longestBlankDays.days,
        trailerOnlyCount: git.localCoauth.trailerOnly,
      },
      denominators: {
        nonBotCommits: git.attributionDenominator,
        retainedIncludingBots: git.dedup.retainedUniqueCommits,
        nonBotPullRequests: git.pullRequests.dataAvailable ? git.pullRequests.attributionDenominator : 0,
        prYearExcluded: git.pullRequests.yearExcluded,
      },
      evidenceIds: git.evidenceIds,
      caseStudyIds: [],
      headline: git.nonBotCommitCount === 0
        ? '尚未接入非 Bot 提交，待补录'
        : git.pullRequests.dataAvailable
          ? `提交：人 ${formatPct(git.shares.human)} / Agent ${formatPct(git.shares.agent)} / 未知 ${formatPct(git.shares.unknown)}；PR：人 ${formatPct(git.pullRequests.shares.human)} / Agent ${formatPct(git.pullRequests.shares.agent)} / 未知 ${formatPct(git.pullRequests.shares.unknown)}`
          : `提交：人 ${formatPct(git.shares.human)} / Agent ${formatPct(git.shares.agent)} / 未知 ${formatPct(git.shares.unknown)} · PR 数据未接入（PR 四桶待补录）`,
      visualNote: '四色硬线图例 + 斜线留白带；未知用空心虚线，PR 未接入画斜线缺口。',
      legend: [
        legend('提交 · 人', `${git.byBucket.human} 个 · ${formatPct(git.shares.human)}`, 'solid'),
        legend('提交 · Agent', `${git.byBucket.agent} 个 · ${formatPct(git.shares.agent)}`, 'hollow'),
        legend('提交 · 未知', `${git.byBucket.unknown} 个 · ${formatPct(git.shares.unknown)}`, 'hatch'),
        legend('提交 · CI bot', `${git.byBucket.ci_bot} 个（不进上述分母）`, 'hatch'),
        legend('PR 归因（年度四桶）', git.pullRequests.dataAvailable
          ? `人 ${formatPct(git.pullRequests.shares.human)} / Agent ${formatPct(git.pullRequests.shares.agent)} / 未知 ${formatPct(git.pullRequests.shares.unknown)}（CI bot ${git.pullRequests.byBucket.ci_bot} 已剔除）`
          : '未接入 PR 数据，比例暂不计算', 'hatch'),
      ],
      formula: '提交 shares=各桶提交数/非 Bot 去重提交数；PR 先按 createdTs 在声明时区的年度过滤并按 PR id 去重，再按 authorLogin 映射 human/agent/ci_bot/unknown，PR shares=各非 bot 桶/非 Bot PR 分母；CI bot 均单独列示并从分母剔除。未接入 PR 时 PR 比例保持 null 并降级。',
      denominatorNote: `提交归因分母 ${git.attributionDenominator}；PR 分母 ${git.pullRequests.dataAvailable ? git.pullRequests.attributionDenominator : '未接入（不可用）'}（跨年度 PR 排除 ${git.pullRequests.yearExcluded} 条）；尾标未交叉验证 ${git.localCoauth.trailerOnly} 个。`,
      coverageSources: ['git', 'github_api'],
      exclusions: [`CI bot 提交 ${git.byBucket.ci_bot} 个单独剔除`, `SHA 重复 ${git.dedup.shaDuplicatesRemoved}、patch 重复 ${git.dedup.patchDuplicatesRemoved}、fork 非合并 ${git.dedup.forkNonMergeExcluded} 已排除`, 'PR 无尾标链路，authorLogin 未映射者保留 unknown，不写成纯人类', '不展示私库名、分支或协作者轨迹'],
      boundaries: ['无逐行可靠链路时不发布“AI 代码行占比”', `${git.longestBlankDays.note}；减法日 ${git.subtractionDays.count} 天`, '缺 PR 数据时只展示提交侧比例并明确标 PR 缺口'],
    },
    {
      status: activeLinks.length > 0 ? 'ready' : 'awaiting_input',
      primaryTag: activeLinks.some((l) => l.status === 'proposed' || l.status === 'partial') ? '候选关联' : '原始记录',
      metrics: {
        activeEdges: activeLinks.length,
        confirmedEdges: solidLinks.length,
        dashedEdges: dashedLinks.length,
        chainCount: chains.length,
        rejectedEdgesHidden: data.links.length - activeLinks.length,
      },
      denominators: { nonRejectedEdges: activeLinks.length, targetChainSegments: 5 },
      evidenceIds: unique(activeLinks.flatMap((l) => l.evidenceIds)),
      caseStudyIds: chains.slice(0, 3).map((c) => c.nodes.join(' -> ')),
      headline: activeLinks.length > 0 ? `实线证据 ${solidLinks.length} 段 · 虚线候选 ${dashedLinks.length} 段 · 五段链 ${chains.length} 条` : '尚无跨源候选关联，待补录',
      visualNote: '一条可点击的五段证据链：订单→配置/依赖→会话→diff→测试/PR/Release；仅时间相邻画虚线。',
      legend: [
        legend('实线（已确认强标识）', `${solidLinks.length} 段`, 'solid'),
        legend('虚线（候选或弱证据）', `${dashedLinks.length} 段`, 'hollow'),
        legend('已拒绝并隐藏', `${data.links.length - activeLinks.length} 段`, 'hatch'),
      ],
      formula: '实线仅限 status=confirmed 且 method∈{explicit_id,path,manual}；partial 一律虚线；纯 time 即使确认也画虚线；triageScore=0.35同仓+0.35路径+0.20时间+0.10哈希仅用于候选排序。',
      denominatorNote: `非拒绝边 ${activeLinks.length} 条；候选确认四动作：同一事 / 仅重合 / 改归属或分摊比例 / 拒绝并隐藏。`,
      coverageSources: ['bill', 'agent', 'git', 'memory'],
      exclusions: [`时间邻近单独生成强边：0 条`, '节点成本与本机路径默认不写入图例'],
      boundaries: ['候选关联未经确认不进入正面确定语气', '每条边可以拆开或调整归属比例'],
    },
    (() => {
      const roleReady = roleProfile.ready;
      const daysReady = dossier.selectedDays.length >= 3;
      const anySignal = roleProfile.activeMonths.length > 0;
      return {
        status: roleReady && daysReady ? 'ready' : anySignal ? 'degraded_cases' : 'awaiting_input',
        primaryTag: '候选关联' as const,
        metrics: {
          roleLabel: roleReady ? roleProfile.roleLabel : '待本人命名',
          thresholdsSatisfied: roleProfile.thresholdsSatisfied,
          sourcesPresent: roleProfile.sourcesPresent,
          counterexampleMonth: roleProfile.counterexampleMonth,
          selectedDaysCount: dossier.selectedDays.length,
          sensitiveDaysExcluded: dossier.sensitiveDaysExcluded,
        },
        denominators: {
          activeMonths: roleProfile.activeMonths.length,
          requiredQuantileThresholds: 3,
          requiredSources: 2,
          selectedDays: dossier.selectedDays.length,
        },
        evidenceIds: unique([...agent.evidenceIds.slice(0, 20), ...git.evidenceIds.slice(0, 20)]),
        caseStudyIds: dossier.selectedDays,
        headline: roleReady && daysReady
          ? `${dossier.selectedDays.length} 天并排卷宗 · 主导角色候选「${roleProfile.roleLabel}」`
          : `角色标签待本人确认：当前展示 ${dossier.selectedDays.length} 个候选日与 ${roleProfile.activeMonths.length} 个活跃月`,
        visualNote: '三折档案页 + 双轴象限票；本人可给角色改名或全拒。',
        legend: [
          legend('主导候选角色', roleReady ? roleProfile.roleLabel : '待本人命名', 'hollow'),
          legend('满足条件的月度分位阈值维度', `${roleProfile.thresholdsSatisfied}/3`, 'solid'),
          legend('跨源覆盖数（需 ≥2）', `${roleProfile.sourcesPresent}`, 'solid'),
          legend('反例月', roleProfile.counterexampleMonth ?? '样本不足未生成', 'hatch'),
        ],
        formula: '候选日按账单+人类轮次+非Bot提交活跃度排序并剔除敏感语境日；角色基于非刚需支出、工具调用量、新仓提交占比三个维度的本人月度 p33/p67 分位签名取众数，角色六态为守摊/开荒/亲手盯/放手委托/混合值守/待本人命名。',
        denominatorNote: `生效条件：至少 3 个维度的分位阈值样本月数≥3（当前 ${roleProfile.thresholdsSatisfied}/3），跨 ≥2 源（当前 ${roleProfile.sourcesPresent} 源），且至少存在 1 个反例月（${roleProfile.counterexampleMonth ?? '无'}）。`,
        coverageSources: ['bill', 'agent', 'git', 'memory'],
        exclusions: [`自动剔除敏感语境候选日 ${dossier.sensitiveDaysExcluded} 个`, '不引用未放行 prompt 原文与 commit message'],
        boundaries: ['角色只是候选标签，本人可改名或全拒', '同日并置只描述同期出现，不作因果解释'],
        metricDenominatorForDegrade: roleProfile.activeMonths.length,
      };
    })(),
    {
      status: data.memories.length > 0 ? 'ready' : 'awaiting_input',
      primaryTag: '我的补录',
      metrics: {
        recordedMonths,
        skippedMonths,
        pendingMonths,
        darkCardCount: darkMemories.length,
        publicEligibleMemories: data.memories.filter((m) => m.visibility === 'public' && m.bystanderConsent && m.allowEvidenceLink).length,
      },
      denominators: { monthsInYear: 12, memories: data.memories.length },
      evidenceIds: unique(nonDarkMemories.flatMap((m) => m.linkedIds)),
      caseStudyIds: darkMemories.slice(0, 3).map((m) => m.id),
      headline: `已补录 ${recordedMonths}/12 个月 · 暗卡 ${darkMemories.length} 张 · 跳过 ${skippedMonths} 个月`,
      userText: (() => {
        const recorded = data.memories
          .filter((m) => !isDarkMemory(m) && !m.skipped && m.text.trim())
          .sort((a, b) => (a.month ?? 99) - (b.month ?? 99));
        return recorded.length > 0 ? recorded[recorded.length - 1].text : undefined;
      })(),
      visualNote: '正面手绘几何符号/票贴；无痕暗卡背面只放本人文字，不挂任何证据。',
      legend: monthLegend,
      formula: '按月汇总手动记忆状态：skipped=true 或空文本记为已跳过，未创建记录记为待补录；allowEvidenceLink=false 或 isDarkCard=true 记为暗卡且彻底排除其 linkedIds 与 evidence。',
      denominatorNote: '固定 12 个月槽位；每题可跳过，跳过不画成低谷或零分。',
      coverageSources: ['memory'],
      exclusions: [`${darkMemories.length} 张暗卡未挂载任何证据编号`, '旁观者同意标记为 false 时不进入公开候选'],
      boundaries: ['暗卡默认 self，只能逐张手动提升权限', '可以完全不挂证据；提供“不答 / 不记得 / 不入年报”选项'],
    },
  ];

  return STORY_CARD_SPECS.map((spec, index) => {
    const draft = drafts[index];
    const override = overrides.get(spec.id);
    if (override?.hidden) return null;
    const missingSources = data.sources
      .filter((s) => draft.coverageSources.includes(s.kind as (typeof draft.coverageSources)[number]) && !s.connected)
      .map((s) => `${s.label}未接入`);
    const coverage = data.sources
      .filter((s) => draft.coverageSources.includes(s.kind as (typeof draft.coverageSources)[number]) && s.connected)
      .map((s) => `${s.label}${s.coverageStart ? `：${s.coverageStart} 至 ${s.coverageEnd ?? '持续'}` : '已接入'}`);

    const card: StoryCard = {
      id: spec.id,
      number: spec.number,
      actId: spec.actId,
      actTitle: spec.actTitle,
      title: spec.title,
      primaryTag: draft.primaryTag,
      tags: [...ALL_CARD_TAGS],
      status: draft.status,
      metricKey: spec.metricKey,
      metrics: draft.metrics,
      denominators: draft.denominators,
      evidenceIds: unique(draft.evidenceIds),
      caseStudyIds: draft.caseStudyIds ?? [],
      front: {
        symbol: spec.symbol,
        headline: draft.headline,
        userText: override?.userText?.trim() || draft.userText || DEFAULT_USER_TEXT_PLACEHOLDER,
        visualNote: draft.visualNote,
      },
      back: {
        legend: draft.legend,
        formula: draft.formula,
        denominatorNote: draft.denominatorNote,
        coverage,
        missingSources,
        exclusions: draft.exclusions,
        boundaries: draft.boundaries,
      },
      privacy: override?.privacy ?? ('self' as PrivacyLevel),
      isDemo: data.isFictionalDemo,
    };
    return card;
  }).filter((c): c is StoryCard => c !== null);
}

function unique(values: readonly string[]): string[] {
  return [...new Set(values.filter(Boolean))];
}

function selectFirstAnchorCommits(commits: YearbookData['gitCommits'], data: YearbookData, year: number): YearbookData['gitCommits'] {
  const inYear = commits.filter((c) => {
    if (c.isFork && c.parents.length < 2) return false;
    if (isBotCommit(c, data.settings)) return false;
    return getZonedDateParts(c.authorTs, data.timeZone).year === year;
  });
  const bySha = new Map<string, (typeof inYear)[number]>();
  for (const c of inYear) {
    const prev = bySha.get(c.sha);
    if (!prev || Date.parse(c.authorTs) < Date.parse(prev.authorTs)) bySha.set(c.sha, c);
  }
  const byPatch = new Map<string, (typeof inYear)[number]>();
  const out: (typeof inYear)[number][] = [];
  for (const c of bySha.values()) {
    if (!c.patchId) out.push(c);
    else {
      const prev = byPatch.get(c.patchId);
      if (!prev || Date.parse(c.authorTs) < Date.parse(prev.authorTs)) byPatch.set(c.patchId, c);
    }
  }
  return [...byPatch.values(), ...out].sort((a, b) => Date.parse(a.authorTs) - Date.parse(b.authorTs));
}

function pickRitualAnchor(transactions: readonly Transaction[], year: number): { category?: string; items: Transaction[]; merchantCount: number } {
  const candidates = transactions.filter((t) => {
    if (t.kind !== 'purchase' || t.currency !== 'CNY') return false;
    return getZonedDateParts(t.tsAuth, t.localTz).year === year;
  });
  const byCategory = new Map<string, Transaction[]>();
  for (const t of candidates) {
    const list = byCategory.get(t.category) ?? [];
    list.push(t);
    byCategory.set(t.category, list);
  }
  const ranked = [...byCategory.entries()]
    .map(([category, items]) => ({ category, items, merchantCount: new Set(items.map((i) => i.merchant).filter(Boolean)).size }))
    .filter((entry) => entry.items.length >= 2 && entry.merchantCount > 0)
    .sort((a, b) => b.items.length - a.items.length || a.category.localeCompare(b.category));
  return ranked[0] ?? { items: [], merchantCount: 0 };
}

function findMigrationMonth(items: readonly Transaction[], year: number): string | null {
  const byMonth = new Map<number, number[]>();
  for (const t of items) {
    const parts = getZonedDateParts(t.tsAuth, t.localTz);
    const list = byMonth.get(parts.month) ?? [];
    list.push(parts.hour * 60 + parts.minute);
    byMonth.set(parts.month, list);
  }
  let bestMonth: number | null = null;
  let maxDelta = 45;
  for (let m = 2; m <= 12; m += 1) {
    const prev = byMonth.get(m - 1);
    const curr = byMonth.get(m);
    if (!prev?.length || !curr?.length) continue;
    const delta = Math.abs(median(curr) - median(prev));
    if (delta > maxDelta) {
      maxDelta = delta;
      bestMonth = m;
    }
  }
  return bestMonth ? `${year}-${String(bestMonth).padStart(2, '0')}` : null;
}

function buildDayDossier(data: YearbookData): { selectedDays: string[]; sensitiveDaysExcluded: number } {
  const scores = new Map<string, { score: number; sensitive: boolean }>();
  const touch = (day: string) => {
    const current = scores.get(day) ?? { score: 0, sensitive: false };
    scores.set(day, current);
    return current;
  };
  const sensitivePattern = /医疗|医院|药房|心理|宗教|政治|成人|约会/;
  for (const t of data.transactions) {
    if (t.kind !== 'purchase' || !t.tsAuth.startsWith(`${data.year}-`)) continue;
    const entry = touch(shortDate(t.tsAuth));
    entry.score += 1;
    if (sensitivePattern.test(t.category) || sensitivePattern.test(t.merchant)) entry.sensitive = true;
  }
  for (const e of data.agentEvents) {
    if (e.kind === 'prompt' && e.inputKind === 'human' && !e.isSidechain && e.ts.startsWith(`${data.year}-`)) {
      touch(shortDate(e.ts)).score += 2;
    }
  }
  const botLogins = new Set(data.settings.botLogins.map((b) => b.toLowerCase()));
  for (const c of data.gitCommits) {
    if ((c.authorLogin ?? '').toLowerCase().endsWith('[bot]') || botLogins.has((c.authorLogin ?? '').toLowerCase())) continue;
    if (c.authorTs.startsWith(`${data.year}-`)) touch(shortDate(c.authorTs)).score += 1;
  }
  const rankedSafe = [...scores.entries()]
    .filter(([, v]) => !v.sensitive)
    .sort((a, b) => b[1].score - a[1].score || a[0].localeCompare(b[0]));
  const excludedCount = [...scores.values()].filter((v) => v.sensitive).length;
  return { selectedDays: rankedSafe.slice(0, 5).map(([day]) => day).slice(0, 3), sensitiveDaysExcluded: excludedCount };
}

export type { CrossSourceLink };
