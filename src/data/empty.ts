import { SCHEMA_VERSION, type YearbookData, type YearbookSettings } from '../types/yearbook';

export const DEFAULT_SETTINGS: YearbookSettings = {
  quietThresholdDays: 180,
  humanLogins: [],
  humanEmails: [],
  agentLogins: [],
  botLogins: ['dependabot[bot]', 'renovate[bot]', 'github-actions[bot]'],
  sampleMinDenominator: 10,
};

export function createEmptyYearbook(year = 2026, now = '2026-12-31T23:59:59+08:00'): YearbookData {
  if (!Number.isInteger(year) || year < 1900 || year > 2200) {
    throw new Error(`年份无效：${String(year)}`);
  }
  return {
    schemaVersion: SCHEMA_VERSION,
    datasetId: `local-${year}`,
    year,
    title: `${year} 年度agent报告`,
    timeZone: 'Asia/Shanghai',
    isFictionalDemo: false,
    createdAt: now,
    updatedAt: now,
    sources: [
      { id: 'src-bill', kind: 'bill', label: '账单', connected: false },
      { id: 'src-agent', kind: 'agent', label: 'Agent 日志', connected: false },
      { id: 'src-git', kind: 'git', label: 'Git 本地仓库', connected: false },
      { id: 'src-github', kind: 'github_api', label: 'GitHub API', connected: false },
      { id: 'src-memory', kind: 'memory', label: '手动补录', connected: false },
    ],
    evidence: [],
    transactions: [],
    agentEvents: [],
    gitCommits: [],
    gitPullRequests: [],
    subscriptions: [],
    durableItems: [],
    projects: [],
    memories: [],
    exerciseSessions: [],
    trips: [],
    learningActivities: [],
    links: [],
    cardOverrides: [],
    storyPhotos: [],
    storyOverrides: [],
    settings: {
      ...DEFAULT_SETTINGS,
      humanLogins: [...DEFAULT_SETTINGS.humanLogins],
      humanEmails: [...DEFAULT_SETTINGS.humanEmails],
      agentLogins: [...DEFAULT_SETTINGS.agentLogins],
      botLogins: [...DEFAULT_SETTINGS.botLogins],
    },
  };
}
