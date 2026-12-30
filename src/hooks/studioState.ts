import { createEmptyYearbook } from '../data/empty';
import { createFictionalSampleYearbook } from '../data/sample';
import { classifyProject, generateStoryCards } from '../lib/cards';
import { linkLineStyle, rankCandidateLinks, triageScore } from '../lib/links';
import {
  isIanaTimeZone,
  parseAgentEventsCsv,
  parseGitCommitsCsv,
  parseTransactionsCsv,
} from '../lib/import';
import { DataImportError, type ImportIssue } from '../lib/errors';
import { isSafeStoryPhotoSrc } from '../lib/import';
import {
  STORY_SCENE_KEYS,
  type CardOverride,
  type ChainStage,
  type CrossSourceLink,
  type DatePrecision,
  type LinkMethod,
  type LinkStatus,
  type MonthlyMemory,
  type PrivacyLevel,
  type Project,
  type ProjectState,
  type ReviewVerdict,
  type StoryCard,
  type StoryOverride,
  type StoryPhoto,
  type StorySceneKey,
  type YearbookData,
  type YearbookSettings,
} from '../types/yearbook';

export type StudioSection = 'catalog' | 'cards' | 'data' | 'manual' | 'export';
export type StudioViewMode = 'story' | 'workbench';

export const STUDIO_SECTIONS: ReadonlyArray<{ id: StudioSection; label: string; shortLabel: string; hint: string }> = [
  { id: 'catalog', label: '四幕十二卡目录', shortLabel: '目录', hint: '按四幕浏览十二张双面卡的就绪度、隐藏状态与隐私档位' },
  { id: 'cards', label: '卡片预览与编辑', shortLabel: '卡片', hint: '翻看正反两面，修改本人正文、隐私档位与隐藏状态' },
  { id: 'data', label: '数据工作台', shortLabel: '数据', hint: '设置标题年份时区，导入 JSON 与三类 CSV，核对来源覆盖' },
  { id: 'manual', label: '手动补录与认领', shortLabel: '补录', hint: '十二个月记忆与暗卡、项目六态认领、跨源候选确认' },
  { id: 'export', label: '导出中心', shortLabel: '导出', hint: '按受众构建独立 HTML、Markdown、项目 JSON、PNG 与 A5 册子' },
];

export const PRIVACY_OPTIONS: ReadonlyArray<{ value: PrivacyLevel; label: string; description: string }> = [
  { value: 'self', label: 'self · 仅自己', description: '保留精确金额、时刻、商户、原文与证据编号；只在本地私享版出现。' },
  { value: 'trusted', label: 'trusted · 指定朋友', description: '进入朋友版时按白名单转换为比例区间、宽档与季度趋势。' },
  { value: 'public', label: 'public · 公开陌生人', description: '进入公开版时只保留粗粒度比例与宽档，零精确金额与原文。' },
];

export const PRIVACY_BADGE: Record<PrivacyLevel, string> = {
  self: 'self 私享',
  trusted: 'trusted 朋友',
  public: 'public 公开',
};

export const STATUS_BADGE: Record<StoryCard['status'], string> = {
  ready: '证据就绪',
  degraded_cases: '样本不足',
  awaiting_input: '待补录',
};

export const LINK_STATUS_LABEL: Record<LinkStatus, string> = {
  proposed: '待确认候选',
  confirmed: '已确认同一事',
  partial: '部分/重合或分摊',
  rejected: '已拒绝隐藏',
};

export const LINK_METHOD_LABEL: Record<LinkMethod, string> = {
  explicit_id: '显式 ID',
  path: '路径重合',
  time: '时间相邻',
  semantic: '语义相似',
  manual: '手动指定',
};

export const STAGE_LABEL: Record<ChainStage, string> = {
  purchase: '订单/扣款',
  config: '配置/依赖',
  session: '会话',
  diff: '代码 diff',
  verification: '测试/PR/Release',
};

export const DATE_PRECISION_LABEL: Record<DatePrecision, string> = {
  exact: '精确到日',
  month: '只记到月',
  season: '季节/季度',
  unknown: '时间记不清',
};

export const MONTH_THEMES: ReadonlyArray<{ month: number; theme: string; prompt: string }> = [
  { month: 1, theme: '钟表与时间', prompt: '哪一次早起或不看时间是你主动选择的？' },
  { month: 2, theme: '路上与通勤', prompt: '路线或时间变了之后，路上多出了什么？' },
  { month: 3, theme: '谢谢与善意', prompt: '有什么感谢，是一件不用花钱的小事？' },
  { month: 4, theme: '镜子与衣着', prompt: '有没有一天因为穿着或身体状态觉得自己很陌生？（可跳过）' },
  { month: 5, theme: '留下的物品', prompt: '哪件物品多了一道痕迹，或一直放着也舍不得扔？' },
  { month: 6, theme: '独处与陪伴', prompt: '这段数字静默里，哪些是你享受的安静？' },
  { month: 7, theme: '摩擦与抱怨', prompt: '哪次返工或手续费只换来了麻烦，哪次换来了教训？' },
  { month: 8, theme: '注意力与 Agent', prompt: '同时开了多个会话那天，你本人到底在做什么？' },
  { month: 9, theme: '待办与冬眠', prompt: '哪个坑其实可以正式盖上“到此为止”？' },
  { month: 10, theme: '混合情绪', prompt: '有没有一天既顺利又空落落？当时和现在的词分别是什么？' },
  { month: 11, theme: '房间与工作台', prompt: '书桌、灯光、门口或窗边的哪一点变了？' },
  { month: 12, theme: '气味、声音与道别', prompt: '选一种气味、一种声音、一个画面代表今年；可以暂不告别。' },
];

export const REVIEW_VERDICTS: readonly ReviewVerdict[] = ['真浪费', '买了安心', '交了学费', '说不清'];

export type CsvKind = 'transactions' | 'agentEvents' | 'gitCommits';

export const CSV_KIND_INFO: Record<CsvKind, { title: string; sourceKind: 'bill' | 'agent' | 'git'; unit: string }> = {
  transactions: { title: '交易账单 CSV', sourceKind: 'bill', unit: '笔交易' },
  agentEvents: { title: 'Agent 事件 CSV', sourceKind: 'agent', unit: '条事件' },
  gitCommits: { title: 'Git 提交 CSV', sourceKind: 'git', unit: '个提交' },
};

export interface CsvMergeReport {
  kind: CsvKind;
  filename: string;
  ok: boolean;
  totalParsed: number;
  importedCount: number;
  duplicateIds: string[];
  issues: ImportIssue[];
  message: string;
}

export interface PendingReplacement {
  label: string;
  nextData: YearbookData;
  section?: StudioSection;
  viewMode?: StudioViewMode;
}

export interface StudioState {
  entered: boolean;
  hasSession: boolean;
  data: YearbookData;
  viewMode?: StudioViewMode;
  section: StudioSection;
  selectedCardId: string;
  selectedMonth: number;
  dirty: boolean;
  pendingReplacement: PendingReplacement | null;
  csvReports: Partial<Record<CsvKind, CsvMergeReport>>;
  notice: string;
  error: string;
}

export type StudioAction =
  | { type: 'enter-demo' }
  | { type: 'enter-blank'; year: number }
  | { type: 'convert-demo-to-real' }
  | { type: 'request-convert-demo' }
  | { type: 'request-replace'; label: string; nextData: YearbookData; section?: StudioSection; viewMode?: StudioViewMode }
  | { type: 'confirm-replace' }
  | { type: 'cancel-replace' }
  | { type: 'resume-session' }
  | { type: 'back-to-landing' }
  | { type: 'set-view-mode'; viewMode: StudioViewMode }
  | { type: 'open-workbench'; section?: StudioSection }
  | { type: 'return-to-story' }
  | { type: 'set-section'; section: StudioSection }
  | { type: 'set-story-override'; sceneId: StorySceneKey; text: string }
  | { type: 'set-story-photos'; photos: StoryPhoto[] }
  | { type: 'open-card'; cardId: string }
  | { type: 'set-selected-month'; month: number }
  | { type: 'set-card-user-text'; cardId: string; userText: string }
  | { type: 'set-card-privacy'; cardId: string; privacy: PrivacyLevel }
  | { type: 'set-card-hidden'; cardId: string; hidden: boolean }
  | { type: 'reset-card-override'; cardId: string }
  | { type: 'update-meta'; patch: { title?: string; year?: number; timeZone?: string } }
  | { type: 'update-settings'; patch: Partial<YearbookSettings> }
  | { type: 'merge-csv'; kind: CsvKind; text: string; filename?: string }
  | { type: 'dismiss-csv-report'; kind: CsvKind }
  | { type: 'save-memory'; memory: MonthlyMemory }
  | { type: 'remove-memory'; month: number }
  | { type: 'claim-project'; projectId: string; claim: ProjectClaimAction; activeDate?: string }
  | { type: 'add-project'; project: Project }
  | { type: 'toggle-not-planned'; projectId: string }
  | { type: 'link-decision'; linkId: string; decision: LinkDecision; shareRatio?: number; newDst?: string }
  | { type: 'add-link'; src: string; dst: string; method: LinkMethod; stage?: ChainStage }
  | { type: 'set-review-verdict'; transactionId: string; verdict?: ReviewVerdict }
  | { type: 'mark-saved'; notice?: string }
  | { type: 'set-error'; message: string }
  | { type: 'clear-error' };

export type ProjectClaimAction = 'hibernating' | 'laid_down' | 'restart' | 'rule';
export type LinkDecision = 'confirm' | 'overlap' | 'share' | 'reject' | 'reopen';

export function nowIso(): string {
  return new Date().toISOString();
}

export function createInitialStudioState(): StudioState {
  return {
    entered: false,
    hasSession: false,
    data: createFictionalSampleYearbook(),
    viewMode: 'story',
    section: 'catalog',
    selectedCardId: 'card-01',
    selectedMonth: 1,
    dirty: false,
    pendingReplacement: null,
    csvReports: {},
    notice: '',
    error: '',
  };
}

function touchData(data: YearbookData, patch: Partial<YearbookData>): YearbookData {
  return { ...data, ...patch, updatedAt: nowIso() };
}

function cleanOverride(override: CardOverride): CardOverride {
  const next: CardOverride = { cardId: override.cardId };
  if (override.userText !== undefined) next.userText = override.userText;
  if (override.privacy !== undefined) next.privacy = override.privacy;
  if (override.hidden) next.hidden = true;
  return next;
}

export function applyCardOverride(data: YearbookData, cardId: string, patch: Partial<Omit<CardOverride, 'cardId'>>): YearbookData {
  const index = data.cardOverrides.findIndex((item) => item.cardId === cardId);
  const existing = index >= 0 ? data.cardOverrides[index] : { cardId };
  const merged = cleanOverride({
    ...existing,
    ...patch,
    ...(patch.userText !== undefined ? { userText: patch.userText } : {}),
  });
  if (patch.hidden === false) delete merged.hidden;
  const isEmpty =
    merged.userText === undefined && merged.privacy === undefined && merged.hidden === undefined;
  const nextOverrides = data.cardOverrides.filter((item) => item.cardId !== cardId);
  if (!isEmpty) nextOverrides.push(merged);
  nextOverrides.sort((a, b) => a.cardId.localeCompare(b.cardId));
  return touchData(data, { cardOverrides: nextOverrides });
}

export function getStudioCards(data: YearbookData): StoryCard[] {
  const hasHidden = data.cardOverrides.some((item) => item.hidden);
  const source = hasHidden
    ? { ...data, cardOverrides: data.cardOverrides.map((item) => (item.hidden ? { ...item, hidden: false } : item)) }
    : data;
  return generateStoryCards(source);
}

export function isCardHidden(data: YearbookData, cardId: string): boolean {
  return data.cardOverrides.some((item) => item.cardId === cardId && item.hidden === true);
}

export function upsertMonthlyMemory(data: YearbookData, memory: MonthlyMemory): YearbookData {
  const normalized: MonthlyMemory = memory.isDarkCard || !memory.allowEvidenceLink
    ? { ...memory, allowEvidenceLink: false, isDarkCard: true, linkedIds: [] }
    : { ...memory, isDarkCard: false, allowEvidenceLink: true };
  const memories = data.memories.filter((item) => item.id !== normalized.id && item.month !== normalized.month);
  memories.push(normalized);
  memories.sort((a, b) => (a.month ?? 99) - (b.month ?? 99) || a.id.localeCompare(b.id));
  const sources = data.sources.map((source) =>
    source.kind === 'memory' || source.kind === 'manual'
      ? { ...source, connected: memories.length > 0, coverageStart: `${data.year}-01-01`, coverageEnd: `${data.year}-12-31` }
      : source,
  );
  return touchData(data, { memories, sources });
}

export function removeMonthlyMemory(data: YearbookData, month: number): YearbookData {
  const memories = data.memories.filter((item) => item.month !== month);
  const sources = data.sources.map((source) =>
    (source.kind === 'memory' || source.kind === 'manual') && memories.length === 0
      ? { ...source, connected: false }
      : source,
  );
  return touchData(data, { memories, sources });
}

export type { ProjectState };

export function getProjectStateSummary(project: Project, year: number, quietThresholdDays: number) {
  return classifyProject(project, `${year}-12-31T23:59:59+08:00`, quietThresholdDays);
}

function withProject(data: YearbookData, projectId: string, update: (project: Project) => Project): YearbookData {
  return touchData(data, {
    projects: data.projects.map((project) => (project.id === projectId ? update(project) : project)),
  });
}

export function isValidCalendarDate(dateStr: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) return false;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  if (m < 1 || m > 12 || d < 1) return false;
  return d <= new Date(Date.UTC(y, m, 0)).getUTCDate();
}

export function zonedDateToIso(dateStr: string, timeZone: string): string {
  if (!isValidCalendarDate(dateStr)) throw new Error(`无效日期：${dateStr}，须为 YYYY-MM-DD`);
  if (!isIanaTimeZone(timeZone)) throw new Error(`无效 IANA 时区：${timeZone}`);
  const [y, mo, d] = dateStr.split('-').map(Number);
  const targetUtc = Date.UTC(y, mo - 1, d, 0, 0, 0);
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  });
  const wallAsUtc = (ms: number): number => {
    const parts = formatter.formatToParts(new Date(ms));
    const val = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? '0');
    return Date.UTC(val('year'), val('month') - 1, val('day'), val('hour'), val('minute'), val('second'));
  };
  let guess = targetUtc;
  for (let i = 0; i < 4; i += 1) {
    const diff = targetUtc - wallAsUtc(guess);
    if (diff === 0) break;
    guess += diff;
  }
  const offsetMinutes = Math.round((wallAsUtc(guess) - guess) / 60000);
  const sign = offsetMinutes < 0 ? '-' : '+';
  const abs = Math.abs(offsetMinutes);
  const oh = String(Math.floor(abs / 60)).padStart(2, '0');
  const om = String(abs % 60).padStart(2, '0');
  return `${dateStr}T00:00:00${sign}${oh}:${om}`;
}

export function currentDateInTimeZone(timeZone: string, year: number): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
  const val = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  const raw = `${val('year')}-${val('month')}-${val('day')}`;
  const min = `${year}-01-01`;
  const max = `${year}-12-31`;
  if (raw > max) return max;
  if (raw < min) return min;
  return raw;
}

export function clearDemoForRealYearbook(data: YearbookData): YearbookData {
  const now = nowIso();
  const blank = createEmptyYearbook(data.year, now);
  return {
    ...blank,
    timeZone: data.timeZone,
    title: `${data.year} 年度agent报告`,
    createdAt: now,
    updatedAt: now,
  };
}

export function claimProject(data: YearbookData, projectId: string, claim: ProjectClaimAction, options: { activeDate?: string } = {}): YearbookData {
  if (claim === 'restart' && !isValidCalendarDate(options.activeDate ?? '')) {
    throw new Error('项目重启必须提供明确的有效日期（YYYY-MM-DD）。');
  }
  return withProject(data, projectId, (project) => {
    if (claim === 'hibernating') {
      return { ...project, manualState: 'hibernating' };
    }
    if (claim === 'laid_down') {
      return {
        ...project,
        manualState: 'laid_down',
        endedAt: project.endedAt ?? zonedDateToIso(`${data.year}-12-31`, data.timeZone),
      };
    }
    if (claim === 'restart') {
      const { manualState: _manualState, ...rest } = project;
      return {
        ...rest,
        restartCount: (project.restartCount ?? 0) + 1,
        lastActiveAt: zonedDateToIso(options.activeDate!, data.timeZone),
      };
    }
    const { manualState: _manualState, ...rest } = project;
    return rest;
  });
}

export function applyLinkDecisionToData(
  data: YearbookData,
  linkId: string,
  decision: LinkDecision,
  options: { shareRatio?: number; newDst?: string } = {},
): YearbookData {
  const links = data.links.map((link) => {
    if (link.id !== linkId) return link;
    if (decision === 'confirm') return { ...link, status: 'confirmed' as LinkStatus };
    if (decision === 'overlap') {
      const { userShareRatio: _ratio, ...rest } = link;
      return { ...rest, status: 'partial' as LinkStatus };
    }
    if (decision === 'reject') return { ...link, status: 'rejected' as LinkStatus };
    if (decision === 'reopen') {
      const { userShareRatio: _ratio, ...rest } = link;
      return { ...rest, status: 'proposed' as LinkStatus };
    }
    const ratio = options.shareRatio ?? link.userShareRatio ?? 0.5;
    const clamped = Math.min(1, Math.max(0, Math.round(ratio * 100) / 100));
    return {
      ...link,
      status: 'partial' as LinkStatus,
      userShareRatio: clamped,
      ...(options.newDst?.trim() ? { dst: options.newDst.trim() } : {}),
    };
  });
  return touchData(data, { links });
}

export function createManualLink(
  data: YearbookData,
  input: { src: string; dst: string; method: LinkMethod; stage?: ChainStage },
): { link?: CrossSourceLink; error?: string } {
  const src = input.src.trim();
  const dst = input.dst.trim();
  if (!src || !dst) return { error: '起点节点与终点节点都不能为空。' };
  if (src === dst) return { error: '起点与终点相同，不能连接自身。' };
  const baseId = `link-manual-${src}-${dst}`.slice(0, 64).replace(/\s+/g, '-');
  let id = baseId;
  let n = 2;
  while (data.links.some((item) => item.id === id)) id = `${baseId}-${n++}`;
  const score = triageScore({
    sameRepo: false,
    pathOverlap: input.method === 'path',
    timeOverlap: input.method === 'time',
    hashMatch: input.method === 'explicit_id',
  });
  return {
    link: {
      id,
      src,
      dst,
      method: input.method,
      triageScore: score,
      evidenceIds: [],
      status: 'proposed',
      ...(input.stage ? { stage: input.stage } : {}),
    },
  };
}

export function setTransactionReviewVerdict(data: YearbookData, transactionId: string, verdict?: ReviewVerdict): YearbookData {
  const transactions = data.transactions.map((tx) => {
    if (tx.id !== transactionId) return tx;
    if (!verdict) {
      const { reviewVerdict: _verdict, ...rest } = tx;
      return rest;
    }
    return { ...tx, reviewVerdict: verdict };
  });
  return touchData(data, { transactions });
}

function minMaxDates(dates: readonly string[]): { min?: string; max?: string } {
  const valid = dates.filter((d) => /^\d{4}-\d{2}-\d{2}/.test(d)).map((d) => d.slice(0, 10)).sort();
  if (valid.length === 0) return {};
  return { min: valid[0], max: valid[valid.length - 1] };
}

export function mergeCsvIntoData(
  data: YearbookData,
  kind: CsvKind,
  text: string,
  filename = '手动粘贴.csv',
): { data?: YearbookData; report: CsvMergeReport } {
  if (data.isFictionalDemo) {
    return {
      report: {
        kind, filename, ok: false, totalParsed: 0, importedCount: 0,
        duplicateIds: [],
        issues: [{
          path: 'demo',
          message: '当前数据为虚构演示。禁止把真实 CSV 追加进虚构记录；请先显式「清除虚构演示并转为空白真实年结」，或新建空白年结。',
        }],
        message: '已阻止导入：当前是虚构演示年结。请先清除演示转为空白真实年结后再导入 CSV。',
      },
    };
  }
  try {
    if (kind === 'transactions') {
      const parsed = parseTransactionsCsv(text);
      const existingIds = new Set(data.transactions.map((item) => item.id));
      const seen = new Set<string>();
      const fresh = parsed.filter((item) => {
        if (existingIds.has(item.id) || seen.has(item.id)) return false;
        seen.add(item.id);
        return true;
      });
      const duplicateIds = parsed.filter((item) => !fresh.includes(item)).map((item) => item.id);
      if (fresh.length === 0) {
        return {
          report: {
            kind, filename, ok: true, totalParsed: parsed.length, importedCount: 0,
            duplicateIds,
            issues: [],
            message: parsed.length === 0 ? 'CSV 只有表头，没有可导入的数据行。' : `解析通过 ${parsed.length} 行，但全部与现有交易 ID 重复，未新增记录。`,
          },
        };
      }
      const allTx = [...data.transactions, ...fresh];
      const range = minMaxDates(allTx.map((item) => item.tsAuth));
      const referencedEvidence = fresh.flatMap((item) => item.evidenceIds);
      const knownEvidence = new Set(data.evidence.map((item) => item.id));
      const newEvidence = [...new Set(referencedEvidence)]
        .filter((id) => !knownEvidence.has(id))
        .map((id) => ({
          id,
          source: 'bill' as const,
          locator: `csv-import://${filename}#${encodeURIComponent(id)}`,
          parserVersion: 'studio-csv/1.0.0',
          capturedAt: nowIso(),
        }));
      const sources = data.sources.map((source) =>
        source.kind === 'bill'
          ? {
              ...source,
              connected: true,
              ...(range.min ? { coverageStart: range.min } : {}),
              ...(range.max ? { coverageEnd: range.max } : {}),
              notes: `CSV 导入：累计 ${allTx.length} 笔交易（本次新增 ${fresh.length}，跳过重复 ${duplicateIds.length}）`,
            }
          : source,
      );
      return {
        data: touchData(data, {
          transactions: allTx,
          sources,
          evidence: [...data.evidence, ...newEvidence],
        }),
        report: {
          kind, filename, ok: true, totalParsed: parsed.length, importedCount: fresh.length,
          duplicateIds, issues: [],
          message: `已合并 ${fresh.length} 笔新交易${duplicateIds.length ? `，跳过 ${duplicateIds.length} 条重复 ID` : ''}。卡片指标已重算。`,
        },
      };
    }

    if (kind === 'agentEvents') {
      const parsed = parseAgentEventsCsv(text);
      const existingIds = new Set(data.agentEvents.map((item) => item.id));
      const fresh = parsed.filter((item) => !existingIds.has(item.id));
      const freshSet = new Set(fresh.map((item) => item.id));
      const duplicateIds = parsed.filter((item) => !freshSet.has(item.id)).map((item) => item.id);
      if (fresh.length === 0) {
        return {
          report: {
            kind, filename, ok: true, totalParsed: parsed.length, importedCount: 0,
            duplicateIds, issues: [],
            message: parsed.length === 0 ? 'CSV 只有表头，没有可导入的数据行。' : `解析通过 ${parsed.length} 行，但全部与现有 Agent 事件 ID 重复，未新增记录。`,
          },
        };
      }
      const allEvents = [...data.agentEvents, ...fresh];
      const range = minMaxDates(allEvents.map((item) => item.ts));
      const referencedEvidence = fresh.flatMap((item) => item.evidenceIds);
      const knownEvidence = new Set(data.evidence.map((item) => item.id));
      const newEvidence = [...new Set(referencedEvidence)]
        .filter((id) => !knownEvidence.has(id))
        .map((id) => ({
          id,
          source: 'agent' as const,
          locator: `csv-import://${filename}#${encodeURIComponent(id)}`,
          parserVersion: 'studio-csv/1.0.0',
          capturedAt: nowIso(),
        }));
      const sources = data.sources.map((source) =>
        source.kind === 'agent'
          ? {
              ...source,
              connected: true,
              ...(range.min ? { coverageStart: range.min } : {}),
              ...(range.max ? { coverageEnd: range.max } : {}),
              notes: `CSV 导入：累计 ${allEvents.length} 条事件（本次新增 ${fresh.length}，跳过重复 ${duplicateIds.length}）`,
            }
          : source,
      );
      return {
        data: touchData(data, {
          agentEvents: allEvents,
          sources,
          evidence: [...data.evidence, ...newEvidence],
        }),
        report: {
          kind, filename, ok: true, totalParsed: parsed.length, importedCount: fresh.length,
          duplicateIds, issues: [],
          message: `已合并 ${fresh.length} 条新 Agent 事件${duplicateIds.length ? `，跳过 ${duplicateIds.length} 条重复 ID` : ''}。卡片指标已重算。`,
        },
      };
    }

    const parsed = parseGitCommitsCsv(text);
    const existingShas = new Set(data.gitCommits.map((item) => item.sha));
    const fresh = parsed.filter((item) => !existingShas.has(item.sha));
    const freshShas = new Set(fresh.map((item) => item.sha));
    const duplicateIds = parsed.filter((item) => !freshShas.has(item.sha)).map((item) => item.sha);
    if (fresh.length === 0) {
      return {
        report: {
          kind, filename, ok: true, totalParsed: parsed.length, importedCount: 0,
          duplicateIds, issues: [],
          message: parsed.length === 0 ? 'CSV 只有表头，没有可导入的数据行。' : `解析通过 ${parsed.length} 行，但全部与现有提交 SHA 重复，未新增记录。`,
        },
      };
    }
    const allCommits = [...data.gitCommits, ...fresh];
    const range = minMaxDates(allCommits.map((item) => item.authorTs));
    const referencedEvidence = fresh.flatMap((item) => item.evidenceIds);
    const knownEvidence = new Set(data.evidence.map((item) => item.id));
    const newEvidence = [...new Set(referencedEvidence)]
      .filter((id) => !knownEvidence.has(id))
      .map((id) => ({
        id,
        source: 'git' as const,
        locator: `csv-import://${filename}#${encodeURIComponent(id)}`,
        parserVersion: 'studio-csv/1.0.0',
        capturedAt: nowIso(),
      }));
    const sources = data.sources.map((source) =>
      source.kind === 'git'
        ? {
            ...source,
            connected: true,
            ...(range.min ? { coverageStart: range.min } : {}),
            ...(range.max ? { coverageEnd: range.max } : {}),
            notes: `CSV 导入：累计 ${allCommits.length} 个提交（本次新增 ${fresh.length}，跳过重复 ${duplicateIds.length}）`,
          }
        : source,
    );
    return {
      data: touchData(data, {
        gitCommits: allCommits,
        sources,
        evidence: [...data.evidence, ...newEvidence],
      }),
      report: {
        kind, filename, ok: true, totalParsed: parsed.length, importedCount: fresh.length,
        duplicateIds, issues: [],
        message: `已合并 ${fresh.length} 个新提交${duplicateIds.length ? `，跳过 ${duplicateIds.length} 个重复 SHA` : ''}。卡片指标已重算。`,
      },
    };
  } catch (error) {
    if (error instanceof DataImportError) {
      return {
        report: {
          kind, filename, ok: false, totalParsed: 0, importedCount: 0,
          duplicateIds: [], issues: error.issues,
          message: error.message,
        },
      };
    }
    return {
      report: {
        kind, filename, ok: false, totalParsed: 0, importedCount: 0,
        duplicateIds: [],
        issues: [{ path: 'csv', message: error instanceof Error ? error.message : String(error) }],
        message: error instanceof Error ? error.message : String(error),
      },
    };
  }
}

export function validateMetaInput(input: { title: string; year: number; timeZone: string }): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!input.title.trim()) errors.title = '年结标题不能为空。';
  if (!Number.isInteger(input.year) || input.year < 1900 || input.year > 2200) {
    errors.year = '年份须为 1900–2200 之间的整数。';
  }
  if (!isIanaTimeZone(input.timeZone)) {
    errors.timeZone = '请输入有效的 IANA 时区，例如 Asia/Shanghai 或 UTC。';
  }
  return errors;
}

export function getSourceCoverageSummary(data: YearbookData) {
  const billDates = data.transactions.map((t) => t.tsAuth);
  const agentDates = data.agentEvents.map((e) => e.ts);
  const gitDates = data.gitCommits.map((c) => c.authorTs);
  const countByKind = (kind: string): number => {
    if (kind === 'bill') return data.transactions.length;
    if (kind === 'agent') return data.agentEvents.length;
    if (kind === 'git') return data.gitCommits.length;
    if (kind === 'github_api') return data.gitPullRequests.length;
    if (kind === 'memory' || kind === 'manual') return data.memories.length;
    return 0;
  };
  const rangeFor = (kind: string) => {
    if (kind === 'bill') return minMaxDates(billDates);
    if (kind === 'agent') return minMaxDates(agentDates);
    if (kind === 'git') return minMaxDates(gitDates);
    if (kind === 'memory' || kind === 'manual') {
      return { min: data.memories.length ? `${data.year}-01-01` : undefined, max: data.memories.length ? `${data.year}-12-31` : undefined };
    }
    return {};
  };
  return data.sources.map((source) => {
    const range = rangeFor(source.kind);
    const count = countByKind(source.kind);
    return {
      ...source,
      recordCount: count,
      computedConnected: source.connected || count > 0,
      actualStart: range.min ?? source.coverageStart,
      actualEnd: range.max ?? source.coverageEnd,
    };
  });
}

export function sortLinksForReview(links: readonly CrossSourceLink[]): CrossSourceLink[] {
  const proposed = rankCandidateLinks(links);
  const rest = links
    .filter((link) => link.status !== 'proposed')
    .sort((a, b) => a.id.localeCompare(b.id));
  return [...proposed, ...rest];
}

export function linkVisualLabel(link: CrossSourceLink): string {
  const style = linkLineStyle(link);
  if (style === 'solid') return '实线 · 已确认强标识';
  if (style === 'dashed') return '虚线 · 候选/重合/时间相邻';
  return '已隐藏（不进入正面统计）';
}

export function applyReplaceTarget(
  state: StudioState,
  nextData: YearbookData,
  section?: StudioSection,
  viewMode: StudioViewMode = 'story',
): StudioState {
  return {
    ...state,
    entered: true,
    hasSession: true,
    data: nextData,
    viewMode,
    section: section ?? 'catalog',
    selectedCardId: 'card-01',
    dirty: false,
    pendingReplacement: null,
    csvReports: {},
    error: '',
    notice: '',
  };
}

export function applyStoryOverride(data: YearbookData, sceneId: StorySceneKey, text: string): YearbookData {
  if (!(STORY_SCENE_KEYS as readonly string[]).includes(sceneId)) return data;
  const normalized = text.replace(/\s+/g, ' ').trim().slice(0, 120).trim();
  const existing = (data.storyOverrides ?? []).filter((item) => item.sceneId !== sceneId);
  const nextOverrides: StoryOverride[] = [...existing];
  if (normalized) nextOverrides.push({ sceneId, text: normalized });
  nextOverrides.sort((a, b) => STORY_SCENE_KEYS.indexOf(a.sceneId) - STORY_SCENE_KEYS.indexOf(b.sceneId));
  return touchData(data, { storyOverrides: nextOverrides });
}

export function sanitizeStoryPhotos(photos: readonly StoryPhoto[] | undefined): StoryPhoto[] {
  if (!Array.isArray(photos)) return [];
  const result: StoryPhoto[] = [];
  const seenIds = new Set<string>();
  for (const item of photos) {
    if (!item || typeof item.id !== 'string' || !item.id.trim() || seenIds.has(item.id)) continue;
    if (!isSafeStoryPhotoSrc(item.src)) continue;
    if (item.sceneId !== undefined && !(STORY_SCENE_KEYS as readonly string[]).includes(item.sceneId)) continue;
    seenIds.add(item.id);
    const next: StoryPhoto = { id: item.id.trim(), src: item.src };
    if (item.sceneId) next.sceneId = item.sceneId;
    if (typeof item.caption === 'string' && item.caption.trim()) next.caption = item.caption.trim().slice(0, 80);
    result.push(next);
    if (result.length === 3) break;
  }
  return result;
}

export function studioReducer(state: StudioState, action: StudioAction): StudioState {
  switch (action.type) {
    case 'enter-demo':
      return applyReplaceTarget(state, createFictionalSampleYearbook());
    case 'enter-blank':
      return applyReplaceTarget(state, createEmptyYearbook(action.year), 'data', 'story');
    case 'convert-demo-to-real':
      return {
        ...applyReplaceTarget(state, clearDemoForRealYearbook(state.data), state.section, state.viewMode),
        notice: '已清除全部虚构演示记录与覆盖，当前为空白真实年结（isFictionalDemo=false），现在可以导入你的 CSV。',
      };
    case 'request-convert-demo': {
      const nextData = clearDemoForRealYearbook(state.data);
      const label = '清除虚构演示并转为空白真实年结';
      if (!state.dirty) {
        return {
          ...applyReplaceTarget(state, nextData, state.section, state.viewMode),
          notice: '已清除全部虚构演示记录并转为空白真实年结，现在可以导入你的真实 CSV。',
        };
      }
      return {
        ...state,
        pendingReplacement: { label, nextData, section: state.section, viewMode: state.viewMode },
        error: '',
      };
    }
    case 'request-replace': {
      const viewMode = action.viewMode ?? 'story';
      if (!state.dirty) {
        return {
          ...applyReplaceTarget(state, action.nextData, action.section, viewMode),
          notice: `已载入：${action.label}`,
        };
      }
      return {
        ...state,
        pendingReplacement: {
          label: action.label,
          nextData: action.nextData,
          section: action.section,
          viewMode,
        },
        error: '',
      };
    }
    case 'confirm-replace': {
      if (!state.pendingReplacement) return state;
      const { nextData, label, section, viewMode } = state.pendingReplacement;
      return {
        ...applyReplaceTarget(state, nextData, section, viewMode ?? 'story'),
        notice: `已载入：${label}，此前的未导出内存修改已结束。`,
      };
    }
    case 'cancel-replace':
      return { ...state, pendingReplacement: null, notice: '已取消替换，当前修改继续保留在内存中。' };
    case 'resume-session':
      return { ...state, entered: true };
    case 'back-to-landing':
      return { ...state, entered: false, pendingReplacement: null, error: '' };
    case 'set-view-mode':
      return { ...state, viewMode: action.viewMode };
    case 'open-workbench':
      return { ...state, entered: true, viewMode: 'workbench', section: action.section ?? state.section };
    case 'return-to-story':
      return { ...state, viewMode: 'story' };
    case 'set-section':
      return { ...state, section: action.section };
    case 'set-story-override': {
      const normalized = action.text.replace(/\s+/g, ' ').trim();
      const sceneNumber = STORY_SCENE_KEYS.indexOf(action.sceneId) + 1;
      return {
        ...state,
        data: applyStoryOverride(state.data, action.sceneId, action.text),
        dirty: true,
        error: '',
        notice: normalized
          ? `第 ${sceneNumber} 屏改写已保存到 storyOverrides。`
          : `第 ${sceneNumber} 屏已恢复默认主文案。`,
      };
    }
    case 'set-story-photos': {
      const photos = sanitizeStoryPhotos(action.photos);
      return {
        ...state,
        data: touchData(state.data, { storyPhotos: photos }),
        dirty: true,
        error: '',
        notice: `本地照片已更新（${photos.length} / 3），只保留在当前内存与项目 JSON 备份中。`,
      };
    }
    case 'open-card':
      return { ...state, selectedCardId: action.cardId, section: 'cards' };
    case 'set-selected-month':
      return { ...state, selectedMonth: action.month };
    case 'set-card-user-text':
      return {
        ...state,
        data: applyCardOverride(state.data, action.cardId, { userText: action.userText }),
        dirty: true,
      };
    case 'set-card-privacy': {
      const label = action.cardId.replace('card-', '');
      return {
        ...state,
        data: applyCardOverride(state.data, action.cardId, { privacy: action.privacy }),
        dirty: true,
        notice: `第 ${label} 卡隐私档位已设为 ${action.privacy}，预览已实时重算。`,
      };
    }
    case 'set-card-hidden': {
      const label = action.cardId.replace('card-', '');
      return {
        ...state,
        data: applyCardOverride(state.data, action.cardId, { hidden: action.hidden }),
        dirty: true,
        notice: action.hidden
          ? `第 ${label} 卡已隐藏：保留在内存与项目 JSON 中，但不会进入导出成品。`
          : `第 ${label} 卡已恢复：重新进入四幕目录与导出候选。`,
      };
    }
    case 'reset-card-override': {
      const cardId = action.cardId;
      const nextOverrides = state.data.cardOverrides.filter((item) => item.cardId !== cardId);
      const next = touchData(state.data, { cardOverrides: nextOverrides });
      return {
        ...state,
        data: next,
        dirty: true,
        notice: `第 ${cardId.replace('card-', '')} 卡的正文、隐私与隐藏覆盖已重置为核心默认。`,
      };
    }
    case 'update-meta':
      return {
        ...state,
        data: touchData(state.data, action.patch),
        dirty: true,
        notice: '标题 / 年份 / 时区设置已更新，卡片已实时重算。',
      };
    case 'update-settings':
      return {
        ...state,
        data: touchData(state.data, { settings: { ...state.data.settings, ...action.patch } }),
        dirty: true,
        notice: '归因与样本门控参数已更新，指标与卡片已重算。',
      };
    case 'merge-csv': {
      const { data, report } = mergeCsvIntoData(state.data, action.kind, action.text, action.filename);
      if (!data || !report.ok || report.importedCount === 0) {
        return {
          ...state,
          csvReports: { ...state.csvReports, [action.kind]: report },
          notice: report.ok ? report.message : '',
          error: report.ok ? state.error : report.message,
        };
      }
      return {
        ...state,
        data,
        dirty: true,
        csvReports: { ...state.csvReports, [action.kind]: report },
        notice: report.message,
        error: '',
      };
    }
    case 'dismiss-csv-report': {
      const next = { ...state.csvReports };
      delete next[action.kind];
      return { ...state, csvReports: next };
    }
    case 'save-memory':
      return {
        ...state,
        data: upsertMonthlyMemory(state.data, action.memory),
        dirty: true,
        notice: `第 ${action.memory.month ?? '?'} 月记忆已保存，第 12 卡已实时重算${action.memory.isDarkCard ? '（无痕暗卡已清空证据关联）' : ''}。`,
      };
    case 'remove-memory':
      return {
        ...state,
        data: removeMonthlyMemory(state.data, action.month),
        dirty: true,
        notice: `已移除第 ${action.month} 月补录条目，该月恢复为“待补录”（不画成低谷）。`,
      };
    case 'claim-project': {
      if (action.claim === 'restart' && !isValidCalendarDate(action.activeDate ?? '')) {
        return {
          ...state,
          error: '请先填写明确的项目重启日期（YYYY-MM-DD），工作台不会代填固定时刻。',
        };
      }
      return {
        ...state,
        data: claimProject(state.data, action.projectId, action.claim, { activeDate: action.activeDate }),
        dirty: true,
        error: '',
        notice: '项目状态认领已保存，第 08 卡“项目六态”已实时重算。',
      };
    }
    case 'add-project':
      return {
        ...state,
        data: touchData(state.data, { projects: [...state.data.projects, action.project] }),
        dirty: true,
        notice: `已登记项目「${action.project.name}」，第 08 卡已重算。`,
      };
    case 'toggle-not-planned':
      return {
        ...state,
        data: withProject(state.data, action.projectId, (project) => {
          const { notPlanned: _old, ...rest } = project;
          return project.notPlanned ? rest : { ...rest, notPlanned: true };
        }),
        dirty: true,
        notice: '已更新 not_planned（合理关闭）标记。',
      };
    case 'link-decision': {
      if (action.decision === 'share') {
        const ratio = action.shareRatio ?? NaN;
        if (!Number.isFinite(ratio) || ratio < 0 || ratio > 1) {
          return { ...state, error: '分摊比例须在 0 到 1 之间（例如 0.5 表示 50%）。' };
        }
      }
      const decisionLabel: Record<LinkDecision, string> = {
        confirm: '同一事（确认）',
        overlap: '仅重合（部分关联，画虚线）',
        share: '分摊比例 / 改归属',
        reject: '拒绝并隐藏',
        reopen: '恢复为待确认',
      };
      return {
        ...state,
        data: applyLinkDecisionToData(state.data, action.linkId, action.decision, {
          shareRatio: action.shareRatio,
          newDst: action.newDst,
        }),
        dirty: true,
        error: '',
        notice: `候选 ${action.linkId} 已处理为「${decisionLabel[action.decision]}」，第 10 卡证据链已重算。`,
      };
    }
    case 'add-link': {
      const created = createManualLink(state.data, action);
      if (!created.link) return { ...state, error: created.error ?? '无法创建关联。' };
      return {
        ...state,
        data: touchData(state.data, { links: [...state.data.links, created.link] }),
        dirty: true,
        error: '',
        notice: `已新增手动候选关联（${action.src} → ${action.dst}），可在下方确认或调整。`,
      };
    }
    case 'set-review-verdict':
      return {
        ...state,
        data: setTransactionReviewVerdict(state.data, action.transactionId, action.verdict),
        dirty: true,
        notice: action.verdict ? `已标记复议判词「${action.verdict}」，第 04 卡已重算。` : '已清除该笔复议判词，第 04 卡已重算。',
      };
    case 'mark-saved':
      return { ...state, dirty: false, notice: action.notice ?? '项目 JSON 已导出，当前修改已保存到本地文件。' };
    case 'set-error':
      return { ...state, error: action.message };
    case 'clear-error':
      return { ...state, error: '' };
    default:
      return state;
  }
}
