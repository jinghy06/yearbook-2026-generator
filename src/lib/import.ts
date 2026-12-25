import {
  SCHEMA_VERSION,
  type AgentEvent,
  type AgentEventKind,
  type AttributionBucket,
  type ChainStage,
  type DatePrecision,
  type GitCommit,
  type GitFileChange,
  type LinkMethod,
  type LinkStatus,
  type PrivacyLevel,
  type ProjectState,
  type ReviewVerdict,
  type SourceKind,
  type TaskLayer,
  type Transaction,
  type TransactionKind,
  type YearbookData,
} from '../types/yearbook';
import { DataImportError, type ImportIssue } from './errors';
import { parseCsvRecords, type CsvRecord } from './csv';

export { DataImportError } from './errors';
export type { ImportIssue } from './errors';

const TRANSACTION_KINDS: readonly TransactionKind[] = [
  'purchase', 'refund', 'transfer', 'credit_card_repayment', 'investment', 'deposit',
  'loan_principal', 'cash_withdrawal', 'income', 'fee', 'adjustment',
];
const AGENT_KINDS: readonly AgentEventKind[] = [
  'prompt', 'tool_call', 'verification', 'permission_decision', 'compact',
  'session_start', 'session_end', 'usage', 'subagent',
];
const TASK_LAYERS: readonly TaskLayer[] = ['coding', 'exploration', 'unknown'];
const REVIEW_VERDICTS: readonly ReviewVerdict[] = ['真浪费', '买了安心', '交了学费', '说不清'];
const PRIVACY_LEVELS: readonly PrivacyLevel[] = ['self', 'trusted', 'public'];
const DATE_PRECISIONS: readonly DatePrecision[] = ['exact', 'month', 'season', 'unknown'];
const LINK_METHODS: readonly LinkMethod[] = ['explicit_id', 'path', 'time', 'semantic', 'manual'];
const LINK_STATUSES: readonly LinkStatus[] = ['proposed', 'confirmed', 'rejected', 'partial'];
const PROJECT_STATES: readonly ProjectState[] = [
  'newborn', 'long_running', 'restarted', 'hibernating', 'laid_down', 'in_progress',
];
const CHAIN_STAGES: readonly ChainStage[] = ['purchase', 'config', 'session', 'diff', 'verification'];
const SOURCE_KINDS: readonly SourceKind[] = ['bill', 'agent', 'git', 'github_api', 'memory', 'manual'];

const TX_REQUIRED_HEADERS = ['id', 'kind', 'amount', 'currency', 'tsAuth', 'localTz', 'category', 'accountId'];
const AGENT_REQUIRED_HEADERS = ['id', 'kind', 'sessionId', 'ts', 'localTz', 'sourceTool'];
const GIT_REQUIRED_HEADERS = ['sha', 'repoId', 'authorName', 'authorTs', 'committerTs'];

export const CSV_FORMAT_SPECS = {
  transactions: {
    filename: 'transactions.csv',
    headers: [
      'id', 'kind', 'amount', 'currency', 'tsAuth', 'tsPost', 'experienceStart', 'experienceEnd',
      'localTz', 'merchant', 'category', 'essential', 'accountId', 'counterAccountId', 'orderId',
      'refundOf', 'transferPairId', 'subscriptionId', 'itemId', 'projectId', 'reviewVerdict',
      'unknownSource', 'evidenceIds', 'note',
    ],
    requiredColumns: TX_REQUIRED_HEADERS,
    amountRule: 'amount 填正十进制元（最多两位小数），导入后精确转为 amountCents 整数分；方向由 kind 表达。',
  },
  agentEvents: {
    filename: 'agent-events.csv',
    headers: [
      'id', 'kind', 'sessionId', 'ts', 'endTs', 'localTz', 'sourceTool', 'taskId', 'taskLayer',
      'promptText', 'inputKind', 'isSidechain', 'toolName', 'callId', 'argsFingerprint', 'outcome',
      'durationMs', 'permissionMode', 'decision', 'verificationPassed', 'messageId', 'requestId',
      'inputTokens', 'outputTokens', 'cacheReadInputTokens', 'cacheCreationInputTokens',
      'apiEquivalentCents', 'paidCents', 'evidenceIds',
    ],
    requiredColumns: AGENT_REQUIRED_HEADERS,
    amountRule: 'apiEquivalentCents 与 paidCents 均为整数分且口径分离；token 列缺省为 0。',
  },
  gitCommits: {
    filename: 'commits.csv',
    headers: [
      'sha', 'repoId', 'authorName', 'authorEmail', 'authorLogin', 'authorTs', 'committerTs', 'pushTs',
      'parents', 'message', 'trailers', 'isFork', 'patchId', 'isPrivateRepo', 'filesJson',
      'retainedCleanLines', 'evidenceIds',
    ],
    requiredColumns: GIT_REQUIRED_HEADERS,
    amountRule: 'parents 与 trailers 用英文分号分隔；filesJson 为 RFC4180 引号包裹的 JSON 数组。',
  },
} as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isNonNegativeInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

export function isIsoWithZone(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,9})?(Z|[+-]\d{2}:\d{2})$/.exec(value);
  if (!match) return false;
  const [, ys, ms, ds, hs, mins, secs, zone] = match;
  const year = Number(ys);
  const month = Number(ms);
  const day = Number(ds);
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  if (month < 1 || month > 12 || day < 1 || day > daysInMonth) return false;
  if (Number(hs) > 23 || Number(mins) > 59 || Number(secs) > 59) return false;
  if (zone !== 'Z' && (Number(zone.slice(1, 3)) > 23 || Number(zone.slice(4, 6)) > 59)) return false;
  return Number.isFinite(Date.parse(value));
}

export function isIanaTimeZone(value: string): boolean {
  if (!value || value.trim() !== value) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value }).format(new Date('2026-01-01T00:00:00Z'));
    return true;
  } catch {
    return false;
  }
}

function requireIso(value: unknown, path: string, issues: ImportIssue[], optional = false): void {
  if (value === undefined || value === '') {
    if (!optional) issues.push({ path, message: '必填时间不能为空（ISO 8601，带 Z 或 ±HH:mm 时区）' });
    return;
  }
  if (typeof value !== 'string' || !isIsoWithZone(value)) {
    issues.push({ path, message: `时间格式无效：${String(value)}；须为带时区的 ISO 8601（如 2026-01-02T08:00:00+08:00）` });
  }
}

function requireTz(value: unknown, path: string, issues: ImportIssue[]): void {
  if (typeof value !== 'string' || !isIanaTimeZone(value)) {
    issues.push({ path, message: `IANA 时区无效：${String(value)}` });
  }
}

function requireEnum<T extends string>(
  value: unknown,
  allowed: readonly T[],
  path: string,
  issues: ImportIssue[],
  optional = false,
): void {
  if ((value === undefined || value === '') && optional) return;
  if (typeof value !== 'string' || !allowed.includes(value as T)) {
    issues.push({ path, message: `枚举值无效：${String(value)}；可选 ${allowed.join(' | ')}` });
  }
}

function requireStringArray(value: unknown, path: string, issues: ImportIssue[]): void {
  if (!Array.isArray(value) || value.some((item) => typeof item !== 'string')) {
    issues.push({ path, message: '必须是字符串数组' });
  }
}

function checkDuplicateIds(items: readonly unknown[], key: string, basePath: string, issues: ImportIssue[]): void {
  const seen = new Set<string>();
  items.forEach((item, index) => {
    if (!isRecord(item)) return;
    const id = item[key];
    if (typeof id !== 'string' || !id) return;
    if (seen.has(id)) {
      issues.push({ path: `${basePath}[${index}].${key}`, message: `ID 重复：${id}` });
    }
    seen.add(id);
  });
}

function parseOptionalBoolean(value: string, path: string, issues: ImportIssue[]): boolean | undefined {
  if (value === '') return undefined;
  if (value === 'true') return true;
  if (value === 'false') return false;
  issues.push({ path, message: `布尔值须为 true 或 false，收到：${value}` });
  return undefined;
}

function parseOptionalInt(value: string, path: string, issues: ImportIssue[]): number | undefined {
  if (value === '') return undefined;
  if (!/^\d+$/.test(value)) {
    issues.push({ path, message: `须为非负整数，收到：${value}` });
    return undefined;
  }
  const num = Number(value);
  if (!Number.isSafeInteger(num)) {
    issues.push({ path, message: `整数超出安全范围：${value}` });
    return undefined;
  }
  return num;
}

function parseDecimalCents(value: string, path: string, issues: ImportIssue[]): number {
  if (!/^\d+(?:\.\d{1,2})?$/.test(value)) {
    issues.push({ path, message: `amount 必须为正十进制金额且最多两位小数（如 12.30），收到：${value}` });
    return 0;
  }
  const [whole, frac = ''] = value.split('.');
  const cents = Number(whole) * 100 + Number(frac.padEnd(2, '0'));
  if (!Number.isSafeInteger(cents)) {
    issues.push({ path, message: `amount 超出安全整数范围：${value}` });
    return 0;
  }
  return cents;
}

function throwIfIssues(issues: ImportIssue[]): void {
  if (issues.length > 0) throw new DataImportError(issues);
}

function splitList(value: string): string[] {
  return value
    .split(';')
    .map((item) => item.trim())
    .filter(Boolean);
}

export function parseTransactionsCsv(text: string): Transaction[] {
  const records = parseCsvRecords(text, TX_REQUIRED_HEADERS);
  const issues: ImportIssue[] = [];
  const result: Transaction[] = [];

  for (const { values: v, rowNumber } of records) {
    const base = `rows[${rowNumber - 1}]`;
    const idPath = `${base}.id`;
    if (!v.id.trim()) issues.push({ path: idPath, message: 'id 不能为空' });
    requireEnum(v.kind, TRANSACTION_KINDS, `${base}.kind`, issues);
    const amountCents = parseDecimalCents(v.amount, `${base}.amount`, issues);
    if (!/^[A-Z]{3}$/.test(v.currency)) {
      issues.push({ path: `${base}.currency`, message: 'currency 须为三位大写字母，如 CNY' });
    }
    requireIso(v.tsAuth, `${base}.tsAuth`, issues);
    requireIso(v.tsPost, `${base}.tsPost`, issues, true);
    requireIso(v.experienceStart, `${base}.experienceStart`, issues, true);
    requireIso(v.experienceEnd, `${base}.experienceEnd`, issues, true);
    requireTz(v.localTz, `${base}.localTz`, issues);
    if (!v.category.trim()) issues.push({ path: `${base}.category`, message: 'category 不能为空' });
    if (!v.accountId.trim()) issues.push({ path: `${base}.accountId`, message: 'accountId 不能为空' });
    const essential = parseOptionalBoolean(v.essential ?? '', `${base}.essential`, issues);
    const unknownSource = parseOptionalBoolean(v.unknownSource ?? '', `${base}.unknownSource`, issues);
    requireEnum(v.reviewVerdict ?? '', REVIEW_VERDICTS, `${base}.reviewVerdict`, issues, true);

    const optional = (key: string) => (v[key] ? v[key] : undefined);
    const tx: Transaction = {
      id: v.id,
      kind: v.kind as TransactionKind,
      amountCents,
      currency: v.currency,
      tsAuth: v.tsAuth,
      localTz: v.localTz,
      merchant: v.merchant ?? '',
      category: v.category,
      accountId: v.accountId,
      evidenceIds: splitList(v.evidenceIds ?? ''),
      ...(v.tsPost ? { tsPost: v.tsPost } : {}),
      ...(v.experienceStart ? { experienceStart: v.experienceStart } : {}),
      ...(v.experienceEnd ? { experienceEnd: v.experienceEnd } : {}),
      ...(essential !== undefined ? { essential } : {}),
      ...(unknownSource !== undefined ? { unknownSource } : {}),
      ...(optional('counterAccountId') ? { counterAccountId: v.counterAccountId } : {}),
      ...(optional('orderId') ? { orderId: v.orderId } : {}),
      ...(optional('refundOf') ? { refundOf: v.refundOf } : {}),
      ...(optional('transferPairId') ? { transferPairId: v.transferPairId } : {}),
      ...(optional('subscriptionId') ? { subscriptionId: v.subscriptionId } : {}),
      ...(optional('itemId') ? { itemId: v.itemId } : {}),
      ...(optional('projectId') ? { projectId: v.projectId } : {}),
      ...(v.reviewVerdict ? { reviewVerdict: v.reviewVerdict as ReviewVerdict } : {}),
      ...(v.note ? { note: v.note } : {}),
    };
    result.push(tx);
  }

  checkDuplicateIds(result, 'id', 'transactions', issues);
  throwIfIssues(issues);
  return result;
}

export function parseAgentEventsCsv(text: string): AgentEvent[] {
  const records = parseCsvRecords(text, AGENT_REQUIRED_HEADERS);
  const issues: ImportIssue[] = [];
  const result: AgentEvent[] = [];

  for (const { values: v, rowNumber } of records) {
    const base = `rows[${rowNumber - 1}]`;
    if (!v.id.trim()) issues.push({ path: `${base}.id`, message: 'id 不能为空' });
    requireEnum(v.kind, AGENT_KINDS, `${base}.kind`, issues);
    if (!v.sessionId.trim()) issues.push({ path: `${base}.sessionId`, message: 'sessionId 不能为空' });
    requireIso(v.ts, `${base}.ts`, issues);
    requireIso(v.endTs, `${base}.endTs`, issues, true);
    requireTz(v.localTz, `${base}.localTz`, issues);
    if (!v.sourceTool.trim()) issues.push({ path: `${base}.sourceTool`, message: 'sourceTool 不能为空' });
    requireEnum(v.taskLayer ?? '', TASK_LAYERS, `${base}.taskLayer`, issues, true);
    requireEnum(v.inputKind ?? '', ['human', 'tool_result', 'system_reminder', 'command_metadata'], `${base}.inputKind`, issues, true);
    requireEnum(v.outcome ?? '', ['success', 'failure', 'unknown'], `${base}.outcome`, issues, true);
    requireEnum(v.decision ?? '', ['allow', 'deny'], `${base}.decision`, issues, true);
    const isSidechain = parseOptionalBoolean(v.isSidechain ?? '', `${base}.isSidechain`, issues);
    const verificationPassed = parseOptionalBoolean(v.verificationPassed ?? '', `${base}.verificationPassed`, issues);
    const durationMs = parseOptionalInt(v.durationMs ?? '', `${base}.durationMs`, issues);
    const inputTokens = parseOptionalInt(v.inputTokens ?? '', `${base}.inputTokens`, issues);
    const outputTokens = parseOptionalInt(v.outputTokens ?? '', `${base}.outputTokens`, issues);
    const cacheRead = parseOptionalInt(v.cacheReadInputTokens ?? '', `${base}.cacheReadInputTokens`, issues);
    const cacheCreate = parseOptionalInt(v.cacheCreationInputTokens ?? '', `${base}.cacheCreationInputTokens`, issues);
    const apiEquivalentCents = parseOptionalInt(v.apiEquivalentCents ?? '', `${base}.apiEquivalentCents`, issues);
    const paidCents = parseOptionalInt(v.paidCents ?? '', `${base}.paidCents`, issues);

    const hasUsage =
      inputTokens !== undefined ||
      outputTokens !== undefined ||
      cacheRead !== undefined ||
      cacheCreate !== undefined ||
      v.model;

    const opt = (key: string) => (v[key] ? v[key] : undefined);
    result.push({
      id: v.id,
      kind: v.kind as AgentEventKind,
      sessionId: v.sessionId,
      ts: v.ts,
      localTz: v.localTz,
      sourceTool: v.sourceTool,
      evidenceIds: splitList(v.evidenceIds ?? ''),
      ...(v.endTs ? { endTs: v.endTs } : {}),
      ...(opt('taskId') ? { taskId: v.taskId } : {}),
      ...(v.taskLayer ? { taskLayer: v.taskLayer as TaskLayer } : {}),
      ...(opt('promptText') !== undefined ? { promptText: v.promptText } : {}),
      ...(v.inputKind ? { inputKind: v.inputKind as AgentEvent['inputKind'] } : {}),
      ...(isSidechain !== undefined ? { isSidechain } : {}),
      ...(opt('toolName') ? { toolName: v.toolName } : {}),
      ...(opt('callId') ? { callId: v.callId } : {}),
      ...(opt('argsFingerprint') ? { argsFingerprint: v.argsFingerprint } : {}),
      ...(v.outcome ? { outcome: v.outcome as AgentEvent['outcome'] } : {}),
      ...(durationMs !== undefined ? { durationMs } : {}),
      ...(opt('permissionMode') ? { permissionMode: v.permissionMode } : {}),
      ...(v.decision ? { decision: v.decision as 'allow' | 'deny' } : {}),
      ...(verificationPassed !== undefined ? { verificationPassed } : {}),
      ...(opt('messageId') ? { messageId: v.messageId } : {}),
      ...(opt('requestId') ? { requestId: v.requestId } : {}),
      ...(hasUsage
        ? {
            usage: {
              inputTokens: inputTokens ?? 0,
              outputTokens: outputTokens ?? 0,
              cacheReadInputTokens: cacheRead ?? 0,
              cacheCreationInputTokens: cacheCreate ?? 0,
            },
          }
        : {}),
      ...(apiEquivalentCents !== undefined ? { apiEquivalentCents } : {}),
      ...(paidCents !== undefined ? { paidCents } : {}),
    });
  }

  checkDuplicateIds(result, 'id', 'agentEvents', issues);
  throwIfIssues(issues);
  return result;
}

export function parseGitCommitsCsv(text: string): GitCommit[] {
  const records = parseCsvRecords(text, GIT_REQUIRED_HEADERS);
  const issues: ImportIssue[] = [];
  const result: GitCommit[] = [];

  for (const { values: v, rowNumber } of records) {
    const base = `rows[${rowNumber - 1}]`;
    if (!v.sha.trim()) issues.push({ path: `${base}.sha`, message: 'sha 不能为空' });
    if (!v.repoId.trim()) issues.push({ path: `${base}.repoId`, message: 'repoId 不能为空' });
    if (!v.authorName.trim()) issues.push({ path: `${base}.authorName`, message: 'authorName 不能为空' });
    requireIso(v.authorTs, `${base}.authorTs`, issues);
    requireIso(v.committerTs, `${base}.committerTs`, issues);
    requireIso(v.pushTs, `${base}.pushTs`, issues, true);
    const isFork = parseOptionalBoolean(v.isFork ?? '', `${base}.isFork`, issues);
    const isPrivateRepo = parseOptionalBoolean(v.isPrivateRepo ?? '', `${base}.isPrivateRepo`, issues);
    const retainedCleanLines = parseOptionalInt(v.retainedCleanLines ?? '', `${base}.retainedCleanLines`, issues);

    let files: GitFileChange[] = [];
    if (v.filesJson?.trim()) {
      try {
        const parsed: unknown = JSON.parse(v.filesJson);
        if (!Array.isArray(parsed)) throw new Error('不是数组');
        files = parsed.map((entry, fileIndex) => {
          if (!isRecord(entry) || typeof entry.path !== 'string' || !entry.path) {
            issues.push({ path: `${base}.filesJson[${fileIndex}].path`, message: '文件 path 不能为空' });
          }
          if (!isRecord(entry) || !isNonNegativeInt(entry.added) || !isNonNegativeInt(entry.deleted)) {
            issues.push({ path: `${base}.filesJson[${fileIndex}]`, message: 'added/deleted 须为非负整数' });
          }
          return entry as GitFileChange;
        });
      } catch {
        issues.push({ path: `${base}.filesJson`, message: 'filesJson 不是合法的 JSON 数组' });
      }
    }

    result.push({
      sha: v.sha,
      repoId: v.repoId,
      authorName: v.authorName,
      authorTs: v.authorTs,
      committerTs: v.committerTs,
      parents: splitList(v.parents ?? ''),
      message: v.message ?? '',
      trailers: splitList(v.trailers ?? ''),
      files,
      evidenceIds: splitList(v.evidenceIds ?? ''),
      ...(v.authorEmail ? { authorEmail: v.authorEmail } : {}),
      ...(v.authorLogin ? { authorLogin: v.authorLogin } : {}),
      ...(v.pushTs ? { pushTs: v.pushTs } : {}),
      ...(isFork !== undefined ? { isFork } : {}),
      ...(v.patchId ? { patchId: v.patchId } : {}),
      ...(isPrivateRepo !== undefined ? { isPrivateRepo } : {}),
      ...(retainedCleanLines !== undefined ? { retainedCleanLines } : {}),
    });
  }

  checkDuplicateIds(result, 'sha', 'gitCommits', issues);
  throwIfIssues(issues);
  return result;
}

const TOP_LEVEL_KEYS = new Set([
  'schemaVersion', 'datasetId', 'year', 'title', 'timeZone', 'isFictionalDemo', 'demoNotice',
  'createdAt', 'updatedAt', 'sources', 'evidence', 'transactions', 'agentEvents', 'gitCommits',
  'gitPullRequests', 'subscriptions', 'durableItems', 'projects', 'memories', 'links',
  'cardOverrides', 'settings',
]);

const ARRAY_KEYS = [
  'sources', 'evidence', 'transactions', 'agentEvents', 'gitCommits', 'gitPullRequests',
  'subscriptions', 'durableItems', 'projects', 'memories', 'links', 'cardOverrides',
] as const;

export function validateYearbookData(input: unknown): { ok: true; data: YearbookData } | { ok: false; issues: ImportIssue[] } {
  const issues: ImportIssue[] = [];
  if (!isRecord(input)) {
    return { ok: false, issues: [{ path: 'root', message: '顶层必须是 JSON 对象' }] };
  }

  for (const key of Object.keys(input)) {
    if (!TOP_LEVEL_KEYS.has(key)) issues.push({ path: key, message: `未定义顶层字段：${key}` });
  }
  if (input.schemaVersion !== SCHEMA_VERSION) {
    issues.push({ path: 'schemaVersion', message: `仅支持 schemaVersion=${SCHEMA_VERSION}，收到 ${String(input.schemaVersion)}` });
  }
  if (typeof input.year !== 'number' || !Number.isInteger(input.year) || input.year < 1900 || input.year > 2200) {
    issues.push({ path: 'year', message: 'year 须为 1900–2200 的整数' });
  }
  for (const key of ['datasetId', 'title'] as const) {
    if (!isNonEmptyString(input[key])) issues.push({ path: key, message: `${key} 不能为空` });
  }
  requireTz(input.timeZone, 'timeZone', issues);
  if (typeof input.isFictionalDemo !== 'boolean') {
    issues.push({ path: 'isFictionalDemo', message: 'isFictionalDemo 必须为布尔值（虚构演示须显式标 true）' });
  }
  requireIso(input.createdAt, 'createdAt', issues);
  requireIso(input.updatedAt, 'updatedAt', issues);

  for (const key of ARRAY_KEYS) {
    if (!Array.isArray(input[key])) issues.push({ path: key, message: '必须是数组（无数据时填 []）' });
  }
  if (ARRAY_KEYS.some((key) => !Array.isArray(input[key]))) {
    return { ok: false, issues };
  }

  if (!isRecord(input.settings)) {
    issues.push({ path: 'settings', message: 'settings 必须是对象' });
  } else {
    const s = input.settings;
    if (typeof s.quietThresholdDays !== 'number' || !Number.isInteger(s.quietThresholdDays) || s.quietThresholdDays <= 0) {
      issues.push({ path: 'settings.quietThresholdDays', message: '须为正整数天数' });
    }
    if (typeof s.sampleMinDenominator !== 'number' || !Number.isInteger(s.sampleMinDenominator) || s.sampleMinDenominator < 1) {
      issues.push({ path: 'settings.sampleMinDenominator', message: '须为正整数' });
    }
    for (const key of ['humanLogins', 'humanEmails', 'agentLogins', 'botLogins']) {
      requireStringArray(s[key], `settings.${key}`, issues);
    }
  }

  const sources = input.sources as unknown[];
  sources.forEach((item, i) => {
    if (!isRecord(item)) {
      issues.push({ path: `sources[${i}]`, message: '必须是对象' });
      return;
    }
    requireEnum(item.kind, SOURCE_KINDS, `sources[${i}].kind`, issues);
    if (!isNonEmptyString(item.id)) issues.push({ path: `sources[${i}].id`, message: 'id 不能为空' });
    if (typeof item.connected !== 'boolean') issues.push({ path: `sources[${i}].connected`, message: 'connected 须为布尔值' });
  });
  checkDuplicateIds(sources, 'id', 'sources', issues);

  const evidence = input.evidence as unknown[];
  const evidenceSources = ['bill', 'agent', 'git', 'github_api', 'memory'];
  evidence.forEach((item, i) => {
    if (!isRecord(item)) {
      issues.push({ path: `evidence[${i}]`, message: '必须是对象' });
      return;
    }
    if (!isNonEmptyString(item.id)) issues.push({ path: `evidence[${i}].id`, message: 'id 不能为空' });
    requireEnum(item.source, evidenceSources, `evidence[${i}].source`, issues);
    if (!isNonEmptyString(item.locator)) issues.push({ path: `evidence[${i}].locator`, message: 'locator 不能为空' });
    if (!isNonEmptyString(item.parserVersion)) issues.push({ path: `evidence[${i}].parserVersion`, message: 'parserVersion 不能为空' });
    requireIso(item.capturedAt, `evidence[${i}].capturedAt`, issues);
  });
  checkDuplicateIds(evidence, 'id', 'evidence', issues);

  const txs = input.transactions as unknown[];
  txs.forEach((item, i) => {
    if (!isRecord(item)) {
      issues.push({ path: `transactions[${i}]`, message: '必须是对象' });
      return;
    }
    const p = `transactions[${i}]`;
    if (!isNonEmptyString(item.id)) issues.push({ path: `${p}.id`, message: 'id 不能为空' });
    requireEnum(item.kind, TRANSACTION_KINDS, `${p}.kind`, issues);
    if (!isNonNegativeInt(item.amountCents)) issues.push({ path: `${p}.amountCents`, message: 'amountCents 必须是非负安全整数（单位：分，不可传小数或元）' });
    if (typeof item.currency !== 'string' || !/^[A-Z]{3}$/.test(item.currency)) issues.push({ path: `${p}.currency`, message: 'currency 须为三位大写字母' });
    requireIso(item.tsAuth, `${p}.tsAuth`, issues);
    requireIso(item.tsPost, `${p}.tsPost`, issues, true);
    requireIso(item.experienceStart, `${p}.experienceStart`, issues, true);
    requireIso(item.experienceEnd, `${p}.experienceEnd`, issues, true);
    requireTz(item.localTz, `${p}.localTz`, issues);
    if (typeof item.merchant !== 'string') issues.push({ path: `${p}.merchant`, message: 'merchant 必须为字符串（未知来源可空字符串）' });
    if (typeof item.category !== 'string' || !item.category) issues.push({ path: `${p}.category`, message: 'category 不能为空' });
    if (!isNonEmptyString(item.accountId)) issues.push({ path: `${p}.accountId`, message: 'accountId 不能为空' });
    requireEnum(item.reviewVerdict, REVIEW_VERDICTS, `${p}.reviewVerdict`, issues, true);
    requireStringArray(item.evidenceIds, `${p}.evidenceIds`, issues);
    if (item.refundOf === item.id) issues.push({ path: `${p}.refundOf`, message: '退款不能指向自身' });
  });
  checkDuplicateIds(txs, 'id', 'transactions', issues);

  const agentEvents = input.agentEvents as unknown[];
  agentEvents.forEach((item, i) => {
    if (!isRecord(item)) {
      issues.push({ path: `agentEvents[${i}]`, message: '必须是对象' });
      return;
    }
    const p = `agentEvents[${i}]`;
    if (!isNonEmptyString(item.id)) issues.push({ path: `${p}.id`, message: 'id 不能为空' });
    requireEnum(item.kind, AGENT_KINDS, `${p}.kind`, issues);
    if (!isNonEmptyString(item.sessionId)) issues.push({ path: `${p}.sessionId`, message: 'sessionId 不能为空' });
    requireIso(item.ts, `${p}.ts`, issues);
    requireIso(item.endTs, `${p}.endTs`, issues, true);
    requireTz(item.localTz, `${p}.localTz`, issues);
    if (!isNonEmptyString(item.sourceTool)) issues.push({ path: `${p}.sourceTool`, message: 'sourceTool 不能为空' });
    requireEnum(item.taskLayer, TASK_LAYERS, `${p}.taskLayer`, issues, true);
    requireEnum(item.outcome, ['success', 'failure', 'unknown'], `${p}.outcome`, issues, true);
    requireEnum(item.decision, ['allow', 'deny'], `${p}.decision`, issues, true);
    if (item.apiEquivalentCents !== undefined && !isNonNegativeInt(item.apiEquivalentCents)) issues.push({ path: `${p}.apiEquivalentCents`, message: '须为非负整数分' });
    if (item.paidCents !== undefined && !isNonNegativeInt(item.paidCents)) issues.push({ path: `${p}.paidCents`, message: '须为非负整数分' });
    if (item.usage !== undefined) {
      if (!isRecord(item.usage)) issues.push({ path: `${p}.usage`, message: 'usage 须为对象' });
      else {
        for (const k of ['inputTokens', 'outputTokens', 'cacheReadInputTokens', 'cacheCreationInputTokens'] as const) {
          if (!isNonNegativeInt(item.usage[k])) issues.push({ path: `${p}.usage.${k}`, message: 'token 数须为非负整数' });
        }
      }
    }
    requireStringArray(item.evidenceIds, `${p}.evidenceIds`, issues);
  });
  checkDuplicateIds(agentEvents, 'id', 'agentEvents', issues);

  const commits = input.gitCommits as unknown[];
  commits.forEach((item, i) => {
    if (!isRecord(item)) {
      issues.push({ path: `gitCommits[${i}]`, message: '必须是对象' });
      return;
    }
    const p = `gitCommits[${i}]`;
    if (!isNonEmptyString(item.sha)) issues.push({ path: `${p}.sha`, message: 'sha 不能为空' });
    if (!isNonEmptyString(item.repoId)) issues.push({ path: `${p}.repoId`, message: 'repoId 不能为空' });
    if (!isNonEmptyString(item.authorName)) issues.push({ path: `${p}.authorName`, message: 'authorName 不能为空' });
    requireIso(item.authorTs, `${p}.authorTs`, issues);
    requireIso(item.committerTs, `${p}.committerTs`, issues);
    requireStringArray(item.parents, `${p}.parents`, issues);
    requireStringArray(item.trailers, `${p}.trailers`, issues);
    requireStringArray(item.evidenceIds, `${p}.evidenceIds`, issues);
    if (!Array.isArray(item.files)) issues.push({ path: `${p}.files`, message: 'files 必须是数组' });
    else {
      item.files.forEach((f, j) => {
        if (!isRecord(f) || typeof f.path !== 'string' || !isNonNegativeInt(f.added) || !isNonNegativeInt(f.deleted)) {
          issues.push({ path: `${p}.files[${j}]`, message: '文件改动须含 path、非负整数 added/deleted' });
        }
      });
    }
    if (item.retainedCleanLines !== undefined && !isNonNegativeInt(item.retainedCleanLines)) {
      issues.push({ path: `${p}.retainedCleanLines`, message: 'retainedCleanLines 须为非负整数' });
    }
  });
  checkDuplicateIds(commits, 'sha', 'gitCommits', issues);

  (input.gitPullRequests as unknown[]).forEach((item, i) => {
    if (!isRecord(item)) {
      issues.push({ path: `gitPullRequests[${i}]`, message: '必须是对象' });
      return;
    }
    requireIso(item.createdTs, `gitPullRequests[${i}].createdTs`, issues);
    requireIso(item.mergedTs, `gitPullRequests[${i}].mergedTs`, issues, true);
    requireEnum(item.state, ['open', 'merged', 'closed'], `gitPullRequests[${i}].state`, issues);
  });
  checkDuplicateIds(input.gitPullRequests as unknown[], 'id', 'gitPullRequests', issues);

  (input.subscriptions as unknown[]).forEach((item, i) => {
    if (!isRecord(item)) {
      issues.push({ path: `subscriptions[${i}]`, message: '必须是对象' });
      return;
    }
    if (!isNonNegativeInt(item.monthlyPriceCents)) issues.push({ path: `subscriptions[${i}].monthlyPriceCents`, message: '须为非负整数分' });
    if (!Array.isArray(item.priceChanges)) issues.push({ path: `subscriptions[${i}].priceChanges`, message: '须为数组' });
    requireStringArray(item.activeMonths, `subscriptions[${i}].activeMonths`, issues);
  });
  checkDuplicateIds(input.subscriptions as unknown[], 'id', 'subscriptions', issues);

  (input.durableItems as unknown[]).forEach((item, i) => {
    if (!isRecord(item)) {
      issues.push({ path: `durableItems[${i}]`, message: '必须是对象' });
      return;
    }
    if (!Array.isArray(item.events)) issues.push({ path: `durableItems[${i}].events`, message: '须为数组' });
  });
  checkDuplicateIds(input.durableItems as unknown[], 'id', 'durableItems', issues);

  (input.projects as unknown[]).forEach((item, i) => {
    if (!isRecord(item)) {
      issues.push({ path: `projects[${i}]`, message: '必须是对象' });
      return;
    }
    requireIso(item.createdAt, `projects[${i}].createdAt`, issues);
    requireIso(item.lastActiveAt, `projects[${i}].lastActiveAt`, issues, true);
    requireIso(item.endedAt, `projects[${i}].endedAt`, issues, true);
    if (item.manualState !== undefined) requireEnum(item.manualState, ['hibernating', 'laid_down'], `projects[${i}].manualState`, issues);
    requireStringArray(item.evidenceIds, `projects[${i}].evidenceIds`, issues);
  });
  checkDuplicateIds(input.projects as unknown[], 'id', 'projects', issues);
  void PROJECT_STATES;

  (input.memories as unknown[]).forEach((item, i) => {
    if (!isRecord(item)) {
      issues.push({ path: `memories[${i}]`, message: '必须是对象' });
      return;
    }
    if (item.month !== undefined && (typeof item.month !== 'number' || !Number.isInteger(item.month) || item.month < 1 || item.month > 12)) {
      issues.push({ path: `memories[${i}].month`, message: 'month 须为 1–12 的整数' });
    }
    requireEnum(item.datePrecision, DATE_PRECISIONS, `memories[${i}].datePrecision`, issues);
    if (typeof item.text !== 'string') issues.push({ path: `memories[${i}].text`, message: 'text 必须为字符串（可跳过但保留字段）' });
    requireEnum(item.visibility, PRIVACY_LEVELS, `memories[${i}].visibility`, issues);
    if (typeof item.allowEvidenceLink !== 'boolean') issues.push({ path: `memories[${i}].allowEvidenceLink`, message: '须为布尔值' });
    if (typeof item.bystanderConsent !== 'boolean') issues.push({ path: `memories[${i}].bystanderConsent`, message: '须为布尔值' });
    requireStringArray(item.linkedIds, `memories[${i}].linkedIds`, issues);
  });
  checkDuplicateIds(input.memories as unknown[], 'id', 'memories', issues);

  (input.links as unknown[]).forEach((item, i) => {
    if (!isRecord(item)) {
      issues.push({ path: `links[${i}]`, message: '必须是对象' });
      return;
    }
    requireEnum(item.method, LINK_METHODS, `links[${i}].method`, issues);
    requireEnum(item.status, LINK_STATUSES, `links[${i}].status`, issues);
    if (typeof item.triageScore !== 'number' || !Number.isFinite(item.triageScore) || item.triageScore < 0 || item.triageScore > 1) {
      issues.push({ path: `links[${i}].triageScore`, message: 'triageScore 须在 0–1（仅排序分，不是概率）' });
    }
    if (item.stage !== undefined) requireEnum(item.stage, CHAIN_STAGES, `links[${i}].stage`, issues);
    if (item.userShareRatio !== undefined && (typeof item.userShareRatio !== 'number' || item.userShareRatio < 0 || item.userShareRatio > 1)) {
      issues.push({ path: `links[${i}].userShareRatio`, message: 'userShareRatio 须在 0–1' });
    }
    requireStringArray(item.evidenceIds, `links[${i}].evidenceIds`, issues);
  });
  checkDuplicateIds(input.links as unknown[], 'id', 'links', issues);

  checkDuplicateIds(input.cardOverrides as unknown[], 'cardId', 'cardOverrides', issues);
  (input.cardOverrides as unknown[]).forEach((item, i) => {
    if (!isRecord(item) || !isNonEmptyString(item.cardId)) {
      issues.push({ path: `cardOverrides[${i}].cardId`, message: 'cardId 不能为空' });
    } else if (item.privacy !== undefined) {
      requireEnum(item.privacy, PRIVACY_LEVELS, `cardOverrides[${i}].privacy`, issues);
    }
  });

  if (issues.length > 0) return { ok: false, issues };
  return { ok: true, data: input as unknown as YearbookData };
}

export function importYearbookJson(text: string): YearbookData {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text) as unknown;
  } catch (error) {
    throw new DataImportError([
      { path: 'json', message: `JSON 语法错误：${error instanceof Error ? error.message : String(error)}` },
    ]);
  }
  const result = validateYearbookData(parsed);
  if (!result.ok) throw new DataImportError(result.issues);
  return result.data;
}

export type { AttributionBucket, CsvRecord };
