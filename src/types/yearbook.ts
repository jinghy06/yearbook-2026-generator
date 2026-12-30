export const SCHEMA_VERSION = 1 as const;

export type SourceKind = 'bill' | 'agent' | 'git' | 'github_api' | 'memory' | 'manual';
export type PrivacyLevel = 'self' | 'trusted' | 'public';

export interface Evidence {
  id: string;
  source: SourceKind;
  locator: string;
  parserVersion: string;
  capturedAt: string;
  note?: string;
}

export interface DataSourceInfo {
  id: string;
  kind: SourceKind;
  label: string;
  connected: boolean;
  coverageStart?: string;
  coverageEnd?: string;
  notes?: string;
}

export type TransactionKind =
  | 'purchase'
  | 'refund'
  | 'transfer'
  | 'credit_card_repayment'
  | 'investment'
  | 'deposit'
  | 'loan_principal'
  | 'cash_withdrawal'
  | 'income'
  | 'fee'
  | 'adjustment';

export type ReviewVerdict = '真浪费' | '买了安心' | '交了学费' | '说不清';

export interface Transaction {
  id: string;
  kind: TransactionKind;
  amountCents: number;
  currency: string;
  tsAuth: string;
  tsPost?: string;
  experienceStart?: string;
  experienceEnd?: string;
  localTz: string;
  merchant: string;
  category: string;
  city?: string;
  essential?: boolean;
  accountId: string;
  counterAccountId?: string;
  orderId?: string;
  refundOf?: string;
  transferPairId?: string;
  subscriptionId?: string;
  itemId?: string;
  projectId?: string;
  reviewVerdict?: ReviewVerdict;
  unknownSource?: boolean;
  evidenceIds: string[];
  note?: string;
}

export type AgentEventKind =
  | 'prompt'
  | 'tool_call'
  | 'verification'
  | 'permission_decision'
  | 'compact'
  | 'session_start'
  | 'session_end'
  | 'usage'
  | 'subagent';

export type TaskLayer = 'coding' | 'exploration' | 'unknown';

export interface AgentUsage {
  inputTokens: number;
  outputTokens: number;
  cacheReadInputTokens: number;
  cacheCreationInputTokens: number;
  model?: string;
}

export interface AgentEvent {
  id: string;
  kind: AgentEventKind;
  sessionId: string;
  ts: string;
  endTs?: string;
  localTz: string;
  sourceTool: string;
  taskId?: string;
  taskLayer?: TaskLayer;
  promptText?: string;
  inputKind?: 'human' | 'tool_result' | 'system_reminder' | 'command_metadata';
  isSidechain?: boolean;
  toolName?: string;
  callId?: string;
  argsFingerprint?: string;
  outcome?: 'success' | 'failure' | 'unknown';
  durationMs?: number;
  permissionMode?: string;
  decision?: 'allow' | 'deny';
  verificationPassed?: boolean;
  messageId?: string;
  requestId?: string;
  usage?: AgentUsage;
  apiEquivalentCents?: number;
  paidCents?: number;
  evidenceIds: string[];
}

export type AttributionBucket = 'human' | 'agent' | 'ci_bot' | 'unknown';
export type LocalCoauthEvidence = 'cross_verified' | 'trailer_only' | null;

export interface GitFileChange {
  path: string;
  added: number;
  deleted: number;
  lockfile?: boolean;
  generated?: boolean;
  vendor?: boolean;
  minified?: boolean;
  formattingOnly?: boolean;
}

export interface GitCommit {
  sha: string;
  repoId: string;
  isPrivateRepo?: boolean;
  isFork?: boolean;
  authorName: string;
  authorEmail?: string;
  authorLogin?: string;
  authorTs: string;
  committerTs: string;
  pushTs?: string;
  parents: string[];
  message: string;
  trailers: string[];
  patchId?: string;
  files: GitFileChange[];
  retainedCleanLines?: number;
  evidenceIds: string[];
}

export interface GitPullRequest {
  id: string;
  repoId: string;
  authorLogin?: string;
  createdTs: string;
  mergedTs?: string;
  state: 'open' | 'merged' | 'closed';
  kind?: 'feature' | 'fix' | 'test' | 'review' | 'other';
  evidenceIds: string[];
}

export type ProjectState =
  | 'newborn'
  | 'long_running'
  | 'restarted'
  | 'hibernating'
  | 'laid_down'
  | 'in_progress';

export interface Project {
  id: string;
  name: string;
  repoId?: string;
  isPrivateRepo?: boolean;
  isFork?: boolean;
  createdAt: string;
  lastActiveAt?: string;
  endedAt?: string;
  manualState?: Extract<ProjectState, 'hibernating' | 'laid_down'>;
  notPlanned?: boolean;
  restartCount?: number;
  evidenceIds: string[];
}

export type DatePrecision = 'exact' | 'month' | 'season' | 'unknown';

export interface MonthlyMemory {
  id: string;
  month?: number;
  dateText?: string;
  datePrecision: DatePrecision;
  text: string;
  sensory?: string;
  whoAlias?: string;
  linkedIds: string[];
  visibility: PrivacyLevel;
  allowEvidenceLink: boolean;
  bystanderConsent: boolean;
  skipped?: boolean;
  isDarkCard?: boolean;
  theme?: string;
  caption?: string;
  city?: string;
}

export type LinkMethod = 'explicit_id' | 'path' | 'time' | 'semantic' | 'manual';
export type LinkStatus = 'proposed' | 'confirmed' | 'rejected' | 'partial';
export type ChainStage = 'purchase' | 'config' | 'session' | 'diff' | 'verification';

export interface CrossSourceLink {
  id: string;
  src: string;
  dst: string;
  method: LinkMethod;
  triageScore: number;
  evidenceIds: string[];
  status: LinkStatus;
  userShareRatio?: number;
  stage?: ChainStage;
}

export interface Subscription {
  id: string;
  name: string;
  category: string;
  currency: string;
  startMonth: string;
  endMonth?: string;
  monthlyPriceCents: number;
  priceChanges: Array<{ month: string; monthlyPriceCents: number }>;
  activeMonths: string[];
  linkedAgentTool?: string;
  evidenceIds: string[];
}

export interface DurableItemEvent {
  kind: 'buy' | 'repair' | 'refund' | 'transfer';
  date: string;
  costCents?: number;
  note?: string;
  evidenceIds: string[];
}

export interface DurableItem {
  id: string;
  name: string;
  events: DurableItemEvent[];
}

export interface CardOverride {
  cardId: string;
  userText?: string;
  privacy?: PrivacyLevel;
  hidden?: boolean;
}

export const STORY_SCENE_KEYS = [
  'cover',
  'beginning',
  'ritual',
  'night',
  'ordinary-day',
  'footprint',
  'objects',
  'delegation',
  'rescue',
  'keep-release',
  'memory',
  'signature',
] as const;

export type StorySceneKey = (typeof STORY_SCENE_KEYS)[number];

export interface StoryPhoto {
  id: string;
  src: string;
  sceneId?: StorySceneKey;
  caption?: string;
}

export interface StoryOverride {
  sceneId: StorySceneKey;
  text: string;
}

export interface StorySceneFact {
  label: string;
  value: string;
}

export interface StoryScene {
  id: StorySceneKey;
  number: number;
  indexLabel: string;
  title: string;
  headline: string;
  lines: string[];
  facts: StorySceneFact[];
  photos: StoryPhoto[];
  evidenceIds: string[];
  status: StoryCardStatus;
  isDemo: boolean;
}

export type ExerciseType = 'running' | 'cycling' | 'swimming' | 'hiking' | 'strength' | 'other';

export interface ExerciseSession {
  id: string;
  title: string;
  type: ExerciseType;
  date: string;
  durationMinutes: number;
  distanceKm?: number;
  visibility: PrivacyLevel;
  evidenceIds: string[];
  note?: string;
}

export interface Trip {
  id: string;
  title: string;
  destination: string;
  startDate: string;
  endDate: string;
  visibility: PrivacyLevel;
  evidenceIds: string[];
  note?: string;
}

export type LearningActivityType = 'reading' | 'course' | 'practice';
export type LearningActivityStatus = 'completed' | 'in_progress';

export interface LearningActivity {
  id: string;
  title: string;
  type: LearningActivityType;
  date: string;
  durationMinutes: number;
  status: LearningActivityStatus;
  visibility: PrivacyLevel;
  evidenceIds: string[];
  note?: string;
}

export interface YearbookSettings {
  quietThresholdDays: number;
  humanLogins: string[];
  humanEmails: string[];
  agentLogins: string[];
  botLogins: string[];
  sampleMinDenominator: number;
}

export interface YearbookData {
  schemaVersion: typeof SCHEMA_VERSION;
  datasetId: string;
  year: number;
  title: string;
  timeZone: string;
  isFictionalDemo: boolean;
  demoNotice?: string;
  createdAt: string;
  updatedAt: string;
  sources: DataSourceInfo[];
  evidence: Evidence[];
  transactions: Transaction[];
  agentEvents: AgentEvent[];
  gitCommits: GitCommit[];
  gitPullRequests: GitPullRequest[];
  subscriptions: Subscription[];
  durableItems: DurableItem[];
  projects: Project[];
  memories: MonthlyMemory[];
  exerciseSessions?: ExerciseSession[];
  trips?: Trip[];
  learningActivities?: LearningActivity[];
  links: CrossSourceLink[];
  cardOverrides: CardOverride[];
  storyPhotos?: StoryPhoto[];
  storyOverrides?: StoryOverride[];
  settings: YearbookSettings;
}

export type StoryCardTag = '原始记录' | '候选关联' | '我的补录';
export type StoryCardStatus = 'ready' | 'degraded_cases' | 'awaiting_input';

export interface CardLegendItem {
  label: string;
  value: string;
  shape: 'solid' | 'hollow' | 'hatch';
}

export interface StoryCard {
  id: string;
  number: number;
  actId: 'act-1' | 'act-2' | 'act-3' | 'act-4';
  actTitle: string;
  title: string;
  primaryTag: StoryCardTag;
  tags: StoryCardTag[];
  status: StoryCardStatus;
  metricKey: string;
  metrics: Record<string, number | string | null>;
  denominators: Record<string, number>;
  evidenceIds: string[];
  caseStudyIds: string[];
  front: {
    symbol: string;
    headline: string;
    userText: string;
    visualNote: string;
  };
  back: {
    legend: CardLegendItem[];
    formula: string;
    denominatorNote: string;
    coverage: string[];
    missingSources: string[];
    exclusions: string[];
    boundaries: string[];
  };
  privacy: PrivacyLevel;
  isDemo: boolean;
}
