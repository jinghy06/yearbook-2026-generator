import {
  SCHEMA_VERSION,
  type AgentEvent,
  type AgentEventKind,
  type AttributionBucket,
  type ChainStage,
  type DatePrecision,
  type ExerciseType,
  type GitCommit,
  type GitFileChange,
  type LearningActivityStatus,
  type LearningActivityType,
  type LinkMethod,
  type LinkStatus,
  type PrivacyLevel,
  type ReviewVerdict,
  STORY_SCENE_KEYS,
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
const CHAIN_STAGES: readonly ChainStage[] = ['purchase', 'config', 'session', 'diff', 'verification'];
const SOURCE_KINDS: readonly SourceKind[] = ['bill', 'agent', 'git', 'github_api', 'memory', 'manual'];
const EXERCISE_TYPES: readonly ExerciseType[] = ['running', 'cycling', 'swimming', 'hiking', 'strength', 'other'];
const LEARNING_ACTIVITY_TYPES: readonly LearningActivityType[] = ['reading', 'course', 'practice'];
const LEARNING_ACTIVITY_STATUSES: readonly LearningActivityStatus[] = ['completed', 'in_progress'];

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
      'unknownSource', 'evidenceIds', 'note', 'city',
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

function hasOwn(obj: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(obj, key);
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

function isDateOnly(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  return month >= 1 && month <= 12 && day >= 1 && day <= new Date(Date.UTC(year, month, 0)).getUTCDate();
}

const timeZoneCache = new Map<string, boolean>();

export function isIanaTimeZone(value: string): boolean {
  if (!value || value.trim() !== value) return false;
  const cached = timeZoneCache.get(value);
  if (cached !== undefined) return cached;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value }).format(new Date('2026-01-01T00:00:00Z'));
    timeZoneCache.set(value, true);
    return true;
  } catch {
    timeZoneCache.set(value, false);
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

type FieldKind =
  | 'string' | 'boolean' | 'int' | 'number' | 'enum' | 'iso' | 'tz' | 'month'
  | 'dateOrIso' | 'currency' | 'stringArray' | 'object' | 'array' | 'dataImage';

interface FieldSpec {
  kind: FieldKind;
  required?: boolean;
  nonEmpty?: boolean;
  values?: readonly string[];
  min?: number;
  max?: number;
  maxItems?: number;
  fields?: Record<string, FieldSpec>;
  item?: FieldSpec;
}

const STORY_DATA_IMAGE_RE = /^data:image\/(?:png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/;

export function isSafeStoryPhotoSrc(value: unknown): value is string {
  return typeof value === 'string' && STORY_DATA_IMAGE_RE.test(value);
}

function f(kind: FieldKind, extra: Omit<FieldSpec, 'kind'> = {}): FieldSpec {
  return { kind, ...extra };
}

const reqStr = (nonEmpty = false) => f('string', { required: true, nonEmpty });
const optStr = () => f('string');
const reqBool = () => f('boolean', { required: true });
const optBool = () => f('boolean');
const reqInt = (min = 0, max?: number) => f('int', { required: true, min, max });
const optInt = (min = 0, max?: number) => f('int', { min, max });
const reqIso = () => f('iso', { required: true });
const optIso = () => f('iso');
const reqEnum = (values: readonly string[]) => f('enum', { required: true, values });
const optEnum = (values: readonly string[]) => f('enum', { values });
const reqArr = (item: FieldSpec) => f('array', { required: true, item });
const optObj = (fields: Record<string, FieldSpec>) => f('object', { fields });

function joinPath(path: string, key: string): string {
  return path ? `${path}.${key}` : key;
}

function validateObject(
  obj: Record<string, unknown>,
  fields: Record<string, FieldSpec>,
  path: string,
  issues: ImportIssue[],
): void {
  for (const key of Object.keys(obj)) {
    if (!hasOwn(fields, key)) {
      issues.push({ path: joinPath(path, key), message: `未定义字段：${key}` });
    }
  }
  for (const [key, spec] of Object.entries(fields)) {
    const fieldPath = joinPath(path, key);
    if (!hasOwn(obj, key) || obj[key] === undefined) {
      if (spec.required) issues.push({ path: fieldPath, message: `缺少必需字段：${key}` });
      continue;
    }
    validateValue(obj[key], spec, fieldPath, issues);
  }
}

function validateValue(value: unknown, spec: FieldSpec, path: string, issues: ImportIssue[]): void {
  switch (spec.kind) {
    case 'string':
      if (typeof value !== 'string' || (spec.nonEmpty && value.trim().length === 0)) {
        issues.push({ path, message: spec.nonEmpty ? '必须是非空字符串' : '必须是字符串' });
      }
      break;
    case 'boolean':
      if (typeof value !== 'boolean') issues.push({ path, message: `必须是布尔值 true/false，收到 ${typeof value}` });
      break;
    case 'int':
      if (typeof value !== 'number' || !Number.isSafeInteger(value) ||
          (spec.min !== undefined && value < spec.min) || (spec.max !== undefined && value > spec.max)) {
        issues.push({ path, message: `必须是安全整数（范围 ${spec.min ?? '-∞'}–${spec.max ?? '+∞'}），收到 ${String(value)}` });
      }
      break;
    case 'number':
      if (typeof value !== 'number' || !Number.isFinite(value) ||
          (spec.min !== undefined && value < spec.min) || (spec.max !== undefined && value > spec.max)) {
        issues.push({ path, message: `必须是数值（范围 ${spec.min ?? '-∞'}–${spec.max ?? '+∞'}），收到 ${String(value)}` });
      }
      break;
    case 'enum':
      if (typeof value !== 'string' || !spec.values?.includes(value)) {
        issues.push({ path, message: `枚举值无效：${String(value)}；可选 ${(spec.values ?? []).join(' | ')}` });
      }
      break;
    case 'iso':
      if (typeof value !== 'string' || !isIsoWithZone(value)) {
        issues.push({ path, message: `须为带时区的 ISO 8601 时间（如 2026-01-02T08:00:00+08:00），收到 ${String(value)}` });
      }
      break;
    case 'tz':
      if (typeof value !== 'string' || !isIanaTimeZone(value)) {
        issues.push({ path, message: `IANA 时区无效：${String(value)}` });
      }
      break;
    case 'month':
      if (typeof value !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) {
        issues.push({ path, message: `月份须为 YYYY-MM，收到 ${String(value)}` });
      }
      break;
    case 'dateOrIso':
      if (typeof value !== 'string' || !(isDateOnly(value) || isIsoWithZone(value))) {
        issues.push({ path, message: `须为 YYYY-MM-DD 日期或带时区 ISO 时间，收到 ${String(value)}` });
      }
      break;
    case 'currency':
      if (typeof value !== 'string' || !/^[A-Z]{3}$/.test(value)) {
        issues.push({ path, message: `币种须为三位大写字母，收到 ${String(value)}` });
      }
      break;
    case 'stringArray':
      if (!Array.isArray(value) || value.some((item) => typeof item !== 'string')) {
        issues.push({ path, message: '必须是字符串数组（元素均须为 string）' });
      }
      break;
    case 'object':
      if (!isRecord(value)) issues.push({ path, message: '必须是对象' });
      else validateObject(value, spec.fields ?? {}, path, issues);
      break;
    case 'array':
      if (!Array.isArray(value)) issues.push({ path, message: '必须是数组' });
      else {
        if (spec.maxItems !== undefined && value.length > spec.maxItems) {
          issues.push({ path, message: `数组最多 ${spec.maxItems} 项，当前 ${value.length} 项` });
        }
        if (spec.item) value.forEach((item, index) => validateValue(item, spec.item!, `${path}[${index}]`, issues));
      }
      break;
    case 'dataImage':
      if (!isSafeStoryPhotoSrc(value)) {
        issues.push({ path, message: '照片必须是 base64 编码的 data:image/png 或 data:image/jpeg 本地数据地址' });
      }
      break;
  }
}

const SETTINGS_FIELDS: Record<string, FieldSpec> = {
  quietThresholdDays: reqInt(1),
  humanLogins: f('stringArray', { required: true }),
  humanEmails: f('stringArray', { required: true }),
  agentLogins: f('stringArray', { required: true }),
  botLogins: f('stringArray', { required: true }),
  sampleMinDenominator: reqInt(1),
};

const SOURCE_FIELDS: Record<string, FieldSpec> = {
  id: reqStr(true), kind: reqEnum(SOURCE_KINDS), label: reqStr(true), connected: reqBool(),
  coverageStart: f('dateOrIso'), coverageEnd: f('dateOrIso'), notes: optStr(),
};

const EVIDENCE_FIELDS: Record<string, FieldSpec> = {
  id: reqStr(true), source: reqEnum(SOURCE_KINDS),
  locator: reqStr(true), parserVersion: reqStr(true), capturedAt: reqIso(), note: optStr(),
};

const TX_FIELDS: Record<string, FieldSpec> = {
  id: reqStr(true), kind: reqEnum(TRANSACTION_KINDS), amountCents: reqInt(0),
  currency: f('currency', { required: true }), tsAuth: reqIso(), tsPost: optIso(),
  experienceStart: optIso(), experienceEnd: optIso(), localTz: f('tz', { required: true }),
  merchant: f('string', { required: true }), category: reqStr(true), city: optStr(), essential: optBool(),
  accountId: reqStr(true), counterAccountId: optStr(), orderId: optStr(), refundOf: optStr(),
  transferPairId: optStr(), subscriptionId: optStr(), itemId: optStr(), projectId: optStr(),
  reviewVerdict: optEnum(REVIEW_VERDICTS), unknownSource: optBool(),
  evidenceIds: f('stringArray', { required: true }), note: optStr(),
};

const USAGE_FIELDS: Record<string, FieldSpec> = {
  inputTokens: reqInt(0), outputTokens: reqInt(0), cacheReadInputTokens: reqInt(0),
  cacheCreationInputTokens: reqInt(0), model: optStr(),
};

const AGENT_FIELDS: Record<string, FieldSpec> = {
  id: reqStr(true), kind: reqEnum(AGENT_KINDS), sessionId: reqStr(true), ts: reqIso(), endTs: optIso(),
  localTz: f('tz', { required: true }), sourceTool: reqStr(true), taskId: optStr(),
  taskLayer: optEnum(TASK_LAYERS), promptText: optStr(),
  inputKind: optEnum(['human', 'tool_result', 'system_reminder', 'command_metadata']),
  isSidechain: optBool(), toolName: optStr(), callId: optStr(), argsFingerprint: optStr(),
  outcome: optEnum(['success', 'failure', 'unknown']), durationMs: optInt(0),
  permissionMode: optStr(), decision: optEnum(['allow', 'deny']), verificationPassed: optBool(),
  messageId: optStr(), requestId: optStr(), usage: optObj(USAGE_FIELDS),
  apiEquivalentCents: optInt(0), paidCents: optInt(0), evidenceIds: f('stringArray', { required: true }),
};

const FILE_CHANGE_FIELDS: Record<string, FieldSpec> = {
  path: reqStr(true), added: reqInt(0), deleted: reqInt(0),
  lockfile: optBool(), generated: optBool(), vendor: optBool(), minified: optBool(), formattingOnly: optBool(),
};

const COMMIT_FIELDS: Record<string, FieldSpec> = {
  sha: reqStr(true), repoId: reqStr(true), isPrivateRepo: optBool(), isFork: optBool(),
  authorName: reqStr(true), authorEmail: optStr(), authorLogin: optStr(), authorTs: reqIso(),
  committerTs: reqIso(), pushTs: optIso(), parents: f('stringArray', { required: true }),
  message: f('string', { required: true }), trailers: f('stringArray', { required: true }),
  patchId: optStr(), files: reqArr(f('object', { required: true, fields: FILE_CHANGE_FIELDS })),
  retainedCleanLines: optInt(0), evidenceIds: f('stringArray', { required: true }),
};

const PR_FIELDS: Record<string, FieldSpec> = {
  id: reqStr(true), repoId: reqStr(true), authorLogin: optStr(), createdTs: reqIso(), mergedTs: optIso(),
  state: reqEnum(['open', 'merged', 'closed']), kind: optEnum(['feature', 'fix', 'test', 'review', 'other']),
  evidenceIds: f('stringArray', { required: true }),
};

const SUB_FIELDS: Record<string, FieldSpec> = {
  id: reqStr(true), name: reqStr(true), category: reqStr(true), currency: f('currency', { required: true }),
  startMonth: f('month', { required: true }), endMonth: f('month'), monthlyPriceCents: reqInt(0),
  priceChanges: reqArr(f('object', {
    required: true,
    fields: { month: f('month', { required: true }), monthlyPriceCents: reqInt(0) },
  })),
  activeMonths: f('array', { required: true, item: f('month') }),
  linkedAgentTool: optStr(), evidenceIds: f('stringArray', { required: true }),
};

const DURABLE_FIELDS: Record<string, FieldSpec> = {
  id: reqStr(true), name: reqStr(true),
  events: reqArr(f('object', {
    required: true,
    fields: {
      kind: reqEnum(['buy', 'repair', 'refund', 'transfer']), date: f('dateOrIso', { required: true }),
      costCents: optInt(0), note: optStr(), evidenceIds: f('stringArray', { required: true }),
    },
  })),
};

const PROJECT_FIELDS: Record<string, FieldSpec> = {
  id: reqStr(true), name: reqStr(true), repoId: optStr(), isPrivateRepo: optBool(), isFork: optBool(),
  createdAt: reqIso(), lastActiveAt: optIso(), endedAt: optIso(),
  manualState: optEnum(['hibernating', 'laid_down']), notPlanned: optBool(),
  restartCount: optInt(0), evidenceIds: f('stringArray', { required: true }),
};

const MEMORY_FIELDS: Record<string, FieldSpec> = {
  id: reqStr(true), month: optInt(1, 12), dateText: optStr(), datePrecision: reqEnum(DATE_PRECISIONS),
  text: f('string', { required: true }), sensory: optStr(), whoAlias: optStr(),
  linkedIds: f('stringArray', { required: true }), visibility: reqEnum(PRIVACY_LEVELS),
  allowEvidenceLink: reqBool(), bystanderConsent: reqBool(), skipped: optBool(),
  isDarkCard: optBool(), theme: optStr(), caption: optStr(), city: optStr(),
};

const EXERCISE_SESSION_FIELDS: Record<string, FieldSpec> = {
  id: reqStr(true), title: reqStr(true), type: reqEnum(EXERCISE_TYPES),
  date: f('dateOrIso', { required: true }), durationMinutes: reqInt(1),
  distanceKm: f('number', { min: 0 }), visibility: reqEnum(PRIVACY_LEVELS),
  evidenceIds: f('stringArray', { required: true }), note: optStr(),
};

const TRIP_FIELDS: Record<string, FieldSpec> = {
  id: reqStr(true), title: reqStr(true), destination: reqStr(true),
  startDate: f('dateOrIso', { required: true }), endDate: f('dateOrIso', { required: true }),
  visibility: reqEnum(PRIVACY_LEVELS), evidenceIds: f('stringArray', { required: true }), note: optStr(),
};

const LEARNING_ACTIVITY_FIELDS: Record<string, FieldSpec> = {
  id: reqStr(true), title: reqStr(true), type: reqEnum(LEARNING_ACTIVITY_TYPES),
  date: f('dateOrIso', { required: true }), durationMinutes: reqInt(1),
  status: reqEnum(LEARNING_ACTIVITY_STATUSES), visibility: reqEnum(PRIVACY_LEVELS),
  evidenceIds: f('stringArray', { required: true }), note: optStr(),
};

const STORY_PHOTO_FIELDS: Record<string, FieldSpec> = {
  id: reqStr(true), src: f('dataImage', { required: true }), sceneId: optEnum(STORY_SCENE_KEYS), caption: optStr(),
};

const STORY_OVERRIDE_FIELDS: Record<string, FieldSpec> = {
  sceneId: reqEnum(STORY_SCENE_KEYS), text: reqStr(),
};

const LINK_FIELDS: Record<string, FieldSpec> = {
  id: reqStr(true), src: reqStr(true), dst: reqStr(true), method: reqEnum(LINK_METHODS),
  triageScore: f('number', { required: true, min: 0, max: 1 }), evidenceIds: f('stringArray', { required: true }),
  status: reqEnum(LINK_STATUSES), userShareRatio: f('number', { min: 0, max: 1 }), stage: optEnum(CHAIN_STAGES),
};

const OVERRIDE_FIELDS: Record<string, FieldSpec> = {
  cardId: reqStr(true), userText: optStr(), privacy: optEnum(PRIVACY_LEVELS), hidden: optBool(),
};

const ROOT_FIELDS: Record<string, FieldSpec> = {
  schemaVersion: reqInt(SCHEMA_VERSION, SCHEMA_VERSION), datasetId: reqStr(true), year: reqInt(1900, 2200),
  title: reqStr(true), timeZone: f('tz', { required: true }), isFictionalDemo: reqBool(), demoNotice: optStr(),
  createdAt: reqIso(), updatedAt: reqIso(), settings: f('object', { required: true, fields: SETTINGS_FIELDS }),
  sources: reqArr(f('object', { fields: SOURCE_FIELDS })),
  evidence: reqArr(f('object', { fields: EVIDENCE_FIELDS })),
  transactions: reqArr(f('object', { fields: TX_FIELDS })),
  agentEvents: reqArr(f('object', { fields: AGENT_FIELDS })),
  gitCommits: reqArr(f('object', { fields: COMMIT_FIELDS })),
  gitPullRequests: reqArr(f('object', { fields: PR_FIELDS })),
  subscriptions: reqArr(f('object', { fields: SUB_FIELDS })),
  durableItems: reqArr(f('object', { fields: DURABLE_FIELDS })),
  projects: reqArr(f('object', { fields: PROJECT_FIELDS })),
  memories: reqArr(f('object', { fields: MEMORY_FIELDS })),
  exerciseSessions: f('array', { item: f('object', { fields: EXERCISE_SESSION_FIELDS }) }),
  trips: f('array', { item: f('object', { fields: TRIP_FIELDS }) }),
  learningActivities: f('array', { item: f('object', { fields: LEARNING_ACTIVITY_FIELDS }) }),
  links: reqArr(f('object', { fields: LINK_FIELDS })),
  cardOverrides: reqArr(f('object', { fields: OVERRIDE_FIELDS })),
  storyPhotos: f('array', { maxItems: 3, item: f('object', { fields: STORY_PHOTO_FIELDS }) }),
  storyOverrides: f('array', { maxItems: 12, item: f('object', { fields: STORY_OVERRIDE_FIELDS }) }),
};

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
    if (!v.id.trim()) issues.push({ path: `${base}.id`, message: 'id 不能为空' });
    requireEnum(v.kind, TRANSACTION_KINDS, `${base}.kind`, issues);
    const amountCents = parseDecimalCents(v.amount, `${base}.amount`, issues);
    if (!/^[A-Z]{3}$/.test(v.currency)) issues.push({ path: `${base}.currency`, message: 'currency 须为三位大写字母，如 CNY' });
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
    result.push({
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
      ...(optional('city') ? { city: v.city } : {}),
    });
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
      inputTokens !== undefined || outputTokens !== undefined || cacheRead !== undefined || cacheCreate !== undefined;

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
        if (!Array.isArray(parsed)) {
          issues.push({ path: `${base}.filesJson`, message: 'filesJson 必须是数组' });
        } else {
          files = parsed.map((entry, fileIndex) => {
            validateValue(entry, f('object', { fields: FILE_CHANGE_FIELDS }), `${base}.filesJson[${fileIndex}]`, issues);
            return (isRecord(entry) ? entry : { path: '', added: 0, deleted: 0 }) as unknown as GitFileChange;
          });
        }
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

export function validateYearbookData(input: unknown): { ok: true; data: YearbookData } | { ok: false; issues: ImportIssue[] } {
  const issues: ImportIssue[] = [];
  if (!isRecord(input)) return { ok: false, issues: [{ path: 'root', message: '顶层必须是 JSON 对象' }] };
  validateValue(input, f('object', { fields: ROOT_FIELDS }), '', issues);

  const uniqueSpecs: Array<[string, string]> = [
    ['sources', 'id'], ['evidence', 'id'], ['transactions', 'id'], ['agentEvents', 'id'],
    ['gitCommits', 'sha'], ['gitPullRequests', 'id'], ['subscriptions', 'id'], ['durableItems', 'id'],
    ['projects', 'id'], ['memories', 'id'], ['exerciseSessions', 'id'], ['trips', 'id'],
    ['learningActivities', 'id'], ['links', 'id'], ['cardOverrides', 'cardId'], ['storyPhotos', 'id'],
  ];
  for (const [key, idKey] of uniqueSpecs) {
    if (Array.isArray(input[key])) checkDuplicateIds(input[key] as unknown[], idKey, key, issues);
  }
  if (Array.isArray(input.storyOverrides)) {
    const seen = new Set<string>();
    (input.storyOverrides as unknown[]).forEach((item, index) => {
      if (!isRecord(item) || typeof item.sceneId !== 'string') return;
      if (seen.has(item.sceneId)) {
        issues.push({ path: `storyOverrides[${index}].sceneId`, message: `场景覆盖重复：${item.sceneId}` });
      }
      seen.add(item.sceneId);
    });
  }
  if (Array.isArray(input.transactions)) {
    (input.transactions as unknown[]).forEach((item, i) => {
      if (isRecord(item) && item.refundOf !== undefined && item.refundOf === item.id) {
        issues.push({ path: `transactions[${i}].refundOf`, message: '退款不能指向自身' });
      }
    });
  }
  if (Array.isArray(input.trips)) {
    (input.trips as unknown[]).forEach((item, i) => {
      if (!isRecord(item) || typeof item.startDate !== 'string' || typeof item.endDate !== 'string') return;
      const start = Date.parse(item.startDate);
      const end = Date.parse(item.endDate);
      if (Number.isFinite(start) && Number.isFinite(end) && end < start) {
        issues.push({ path: `trips[${i}].endDate`, message: '旅行结束日期不能早于开始日期' });
      }
    });
  }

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
