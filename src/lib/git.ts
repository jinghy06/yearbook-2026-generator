import type {
  AttributionBucket,
  GitCommit,
  GitPullRequest,
  LocalCoauthEvidence,
  YearbookSettings,
} from '../types/yearbook';
import { getZonedDateParts } from './finance';

const LOCKFILE_NAMES = new Set([
  'package-lock.json', 'pnpm-lock.yaml', 'yarn.lock', 'bun.lockb', 'bun.lock',
  'cargo.lock', 'poetry.lock', 'uv.lock', 'composer.lock', 'gemfile.lock', 'go.sum',
]);

function lowerList(values: readonly string[]): Set<string> {
  return new Set(values.map((v) => v.toLowerCase()));
}

export function isBotCommit(commit: GitCommit, settings: YearbookSettings): boolean {
  const bots = lowerList(settings.botLogins);
  const login = commit.authorLogin?.toLowerCase() ?? '';
  const name = commit.authorName.toLowerCase();
  if (login && bots.has(login)) return true;
  if (login.endsWith('[bot]') || name.endsWith('[bot]')) return true;
  if (/\b(dependabot|renovate|github-actions)\b/i.test(commit.authorName) || /^(dependabot|renovate|github-actions)(\b|\[|[-_])/i.test(login)) return true;
  return false;
}

export function classifyCommit(
  commit: GitCommit,
  settings: YearbookSettings,
  verifiedPatchIds: readonly string[] = [],
): { bucket: AttributionBucket; localCoauthEvidence: LocalCoauthEvidence } {
  if (isBotCommit(commit, settings)) return { bucket: 'ci_bot', localCoauthEvidence: null };
  const login = commit.authorLogin?.toLowerCase() ?? '';
  const email = commit.authorEmail?.toLowerCase() ?? '';
  const agentLogins = lowerList(settings.agentLogins);
  const humanLogins = lowerList(settings.humanLogins);
  const humanEmails = lowerList(settings.humanEmails);
  const hasCoauthorTrailer = commit.trailers.some((t) => /^(Co-authored-by|Made-with):/i.test(t.trim()));
  const coauthEvidence: LocalCoauthEvidence = hasCoauthorTrailer
    ? commit.patchId && verifiedPatchIds.includes(commit.patchId)
      ? 'cross_verified'
      : 'trailer_only'
    : null;

  if (login && agentLogins.has(login)) return { bucket: 'agent', localCoauthEvidence: null };
  if ((login && humanLogins.has(login)) || (email && humanEmails.has(email))) {
    return { bucket: 'human', localCoauthEvidence: coauthEvidence };
  }
  return { bucket: 'unknown', localCoauthEvidence: coauthEvidence };
}

function isExcludedFile(path: string, flags: { lockfile?: boolean; generated?: boolean; vendor?: boolean; minified?: boolean; formattingOnly?: boolean }): boolean {
  const normalized = path.replace(/\\/g, '/');
  const base = normalized.split('/').pop() ?? '';
  if (flags.lockfile || flags.generated || flags.vendor || flags.minified || flags.formattingOnly) return true;
  if (LOCKFILE_NAMES.has(base.toLowerCase())) return true;
  if (/(^|\/)vendor(\/|$)/.test(normalized)) return true;
  if (/\.(min|bundle)\.(js|css)$/.test(normalized)) return true;
  return false;
}

function isTestOrDocPath(path: string): boolean {
  const normalized = path.replace(/\\/g, '/');
  return /(^|\/)(tests?|__tests__)(\/|$)|\.(test|spec)\.[cm]?[jt]sx?$|\.md$|(^|\/)docs?(\/|$)/i.test(normalized);
}

function localDateKey(iso: string, timeZone: string): string {
  const parts = getZonedDateParts(iso, timeZone);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${parts.year}-${pad(parts.month)}-${pad(parts.day)}`;
}

function dayDiff(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);
}

export interface GitMetrics {
  year?: number;
  dedup: {
    inputCount: number;
    yearExcluded: number;
    forkNonMergeExcluded: number;
    shaDuplicatesRemoved: number;
    patchDuplicatesRemoved: number;
    retainedUniqueCommits: number;
  };
  byBucket: Record<AttributionBucket, number>;
  nonBotCommitCount: number;
  attributionDenominator: number;
  shares: { human: number | null; agent: number | null; unknown: number | null };
  botCommitIds: string[];
  localCoauth: { trailerOnly: number; crossVerified: number; unverifiedShareOfNonBot: number | null };
  loc: {
    mergeCommitsExcluded: number;
    cleanAddedLines: number;
    cleanDeletedLines: number;
    cleanDiffLines: number;
    testDocDiffLines: number;
    testDocShare: number | null;
    excludedFilesCount: number;
  };
  retention: {
    cleanAddedWithMeasure: number;
    retainedCleanLines: number;
    approxRetainedRatio: number | null;
    isApproximate: true;
    measuredCommitCount: number;
    agentRelatedCommitCount: number;
    coverageNote: string;
  };
  subtractionDays: { count: number; dates: string[]; rule: string };
  longestBlankDays: { days: number; note: string };
  pullRequests: {
    dataAvailable: boolean;
    inYearCount: number;
    yearExcluded: number;
    total: number;
    merged: number;
    reviewRelated: number;
    botExcluded: number;
    byBucket: Record<AttributionBucket, number>;
    nonBotCount: number;
    attributionDenominator: number;
    shares: { human: number | null; agent: number | null; unknown: number | null };
  };
  monthly: Record<number, { human: number; agent: number; unknown: number; total: number; cleanAddedLines: number }>;
  evidenceIds: string[];
}

export function classifyPullRequest(pr: GitPullRequest, settings: YearbookSettings): AttributionBucket {
  const login = (pr.authorLogin ?? '').toLowerCase();
  if (
    (login && lowerList(settings.botLogins).has(login)) ||
    login.endsWith('[bot]') ||
    /^(dependabot|renovate|github-actions)(\b|\[|[-_])/i.test(login)
  ) return 'ci_bot';
  if (login && lowerList(settings.agentLogins).has(login)) return 'agent';
  if (login && lowerList(settings.humanLogins).has(login)) return 'human';
  return 'unknown';
}

export function computeGitMetrics(
  commits: readonly GitCommit[],
  options: {
    year?: number;
    timeZone?: string;
    settings: YearbookSettings;
    pullRequests?: readonly GitPullRequest[];
    prSourceConnected?: boolean;
    verifiedPatchIds?: readonly string[];
  },
): GitMetrics {
  const timeZone = options.timeZone ?? 'Asia/Shanghai';
  const verifiedPatchIds = options.verifiedPatchIds ?? [];
  const settings = options.settings;
  const inputCount = commits.length;
  const inYear = commits.filter((c) =>
    options.year === undefined ? true : getZonedDateParts(c.authorTs, timeZone).year === options.year,
  );
  const yearExcluded = inputCount - inYear.length;
  const nonFork = inYear.filter((c) => !(c.isFork && c.parents.length < 2));
  const forkNonMergeExcluded = inYear.length - nonFork.length;

  const shaMap = new Map<string, GitCommit>();
  for (const c of nonFork) {
    const existing = shaMap.get(c.sha);
    if (!existing || Date.parse(c.authorTs) < Date.parse(existing.authorTs)) shaMap.set(c.sha, c);
  }
  const shaDuplicatesRemoved = nonFork.length - shaMap.size;
  const patchMap = new Map<string, GitCommit>();
  const uniqueWithoutPatch: GitCommit[] = [];
  for (const c of shaMap.values()) {
    if (!c.patchId) {
      uniqueWithoutPatch.push(c);
      continue;
    }
    const existing = patchMap.get(c.patchId);
    if (!existing || Date.parse(c.authorTs) < Date.parse(existing.authorTs)) patchMap.set(c.patchId, c);
  }
  const patchDuplicatesRemoved = shaMap.size - (patchMap.size + uniqueWithoutPatch.length);
  const retained = [...patchMap.values(), ...uniqueWithoutPatch].sort((a, b) => Date.parse(a.authorTs) - Date.parse(b.authorTs));

  const byBucket: Record<AttributionBucket, number> = { human: 0, agent: 0, ci_bot: 0, unknown: 0 };
  const classifications = new Map<string, { bucket: AttributionBucket; localCoauthEvidence: LocalCoauthEvidence }>();
  const botCommitIds: string[] = [];
  for (const c of retained) {
    const cls = classifyCommit(c, settings, verifiedPatchIds);
    classifications.set(c.sha, cls);
    byBucket[cls.bucket] += 1;
    if (cls.bucket === 'ci_bot') botCommitIds.push(c.sha);
  }
  const nonBotCommits = retained.filter((c) => classifications.get(c.sha)?.bucket !== 'ci_bot');
  const nonBotCommitCount = nonBotCommits.length;

  let trailerOnly = 0;
  let crossVerified = 0;
  for (const c of nonBotCommits) {
    const co = classifications.get(c.sha)?.localCoauthEvidence;
    if (co === 'trailer_only') trailerOnly += 1;
    if (co === 'cross_verified') crossVerified += 1;
  }

  let mergeCommitsExcluded = 0;
  let cleanAddedLines = 0;
  let cleanDeletedLines = 0;
  let testDocDiffLines = 0;
  let excludedFilesCount = 0;
  for (const c of nonBotCommits) {
    if (c.parents.length >= 2) {
      mergeCommitsExcluded += 1;
      continue;
    }
    for (const f of c.files) {
      if (isExcludedFile(f.path, f)) {
        excludedFilesCount += 1;
        continue;
      }
      cleanAddedLines += f.added;
      cleanDeletedLines += f.deleted;
      if (isTestOrDocPath(f.path)) testDocDiffLines += f.added + f.deleted;
    }
  }
  const cleanDiffLines = cleanAddedLines + cleanDeletedLines;

  const agentRelated = nonBotCommits.filter((c) => {
    if (c.parents.length >= 2) return false;
    const cls = classifications.get(c.sha);
    return cls?.bucket === 'agent' || cls?.localCoauthEvidence !== null;
  });
  const measured = agentRelated.filter((c) => c.retainedCleanLines !== undefined);
  const cleanAddedWithMeasure = measured.reduce(
    (sum, c) => sum + (c.parents.length >= 2 ? 0 : c.files.filter((f) => !isExcludedFile(f.path, f)).reduce((s, f) => s + f.added, 0)),
    0,
  );
  const retainedCleanLines = measured.reduce((sum, c) => sum + (c.retainedCleanLines ?? 0), 0);

  const dayMap = new Map<string, string[]>();
  for (const c of nonBotCommits) {
    if (c.parents.length >= 2) continue;
    const key = localDateKey(c.authorTs, timeZone);
    const list = dayMap.get(key) ?? [];
    list.push(c.message.trim().toLowerCase());
    dayMap.set(key, list);
  }
  const subtractionDates = [...dayMap.entries()]
    .filter(([, messages]) => {
      const types = messages.map((m) => /^([a-z]+)(?:\([^)]*\))?!?:/.exec(m)?.[1] ?? 'other');
      const hasSubtractive = types.some((t) => ['test', 'review', 'refactor', 'chore', 'revert', 'docs'].includes(t));
      return hasSubtractive && !types.includes('feat');
    })
    .map(([date]) => date)
    .sort();

  const activeDates = [...dayMap.keys()].sort();
  let longestBlank = 0;
  for (let i = 1; i < activeDates.length; i += 1) {
    longestBlank = Math.max(longestBlank, dayDiff(activeDates[i - 1], activeDates[i]) - 1);
  }

  const monthly: GitMetrics['monthly'] = {};
  for (let m = 1; m <= 12; m += 1) monthly[m] = { human: 0, agent: 0, unknown: 0, total: 0, cleanAddedLines: 0 };
  for (const c of nonBotCommits) {
    const m = getZonedDateParts(c.authorTs, timeZone).month;
    const bucket = classifications.get(c.sha)?.bucket;
    if (bucket === 'human') monthly[m].human += 1;
    else if (bucket === 'agent') monthly[m].agent += 1;
    else monthly[m].unknown += 1;
    monthly[m].total += 1;
    if (c.parents.length < 2) {
      monthly[m].cleanAddedLines += c.files
        .filter((f) => !isExcludedFile(f.path, f))
        .reduce((sum, f) => sum + f.added, 0);
    }
  }

  const allPrs = options.pullRequests ?? [];
  const inYearPrFiltered = allPrs.filter((pr) =>
    options.year === undefined ? true : getZonedDateParts(pr.createdTs, timeZone).year === options.year,
  );
  const prYearExcluded = allPrs.length - inYearPrFiltered.length;
  const prById = new Map<string, GitPullRequest>();
  for (const pr of inYearPrFiltered) if (!prById.has(pr.id)) prById.set(pr.id, pr);
  const prs = [...prById.values()];
  const prByBucket: Record<AttributionBucket, number> = { human: 0, agent: 0, ci_bot: 0, unknown: 0 };
  const nonBotPrs: GitPullRequest[] = [];
  for (const pr of prs) {
    const bucket = classifyPullRequest(pr, settings);
    prByBucket[bucket] += 1;
    if (bucket !== 'ci_bot') nonBotPrs.push(pr);
  }
  const prDenom = nonBotPrs.length;
  const prDataAvailable = (options.pullRequests !== undefined && options.pullRequests.length > 0) || options.prSourceConnected === true;

  return {
    ...(options.year !== undefined ? { year: options.year } : {}),
    dedup: {
      inputCount,
      yearExcluded,
      forkNonMergeExcluded,
      shaDuplicatesRemoved,
      patchDuplicatesRemoved,
      retainedUniqueCommits: retained.length,
    },
    byBucket,
    nonBotCommitCount,
    attributionDenominator: nonBotCommitCount,
    shares: {
      human: nonBotCommitCount > 0 ? byBucket.human / nonBotCommitCount : null,
      agent: nonBotCommitCount > 0 ? byBucket.agent / nonBotCommitCount : null,
      unknown: nonBotCommitCount > 0 ? byBucket.unknown / nonBotCommitCount : null,
    },
    botCommitIds,
    localCoauth: {
      trailerOnly,
      crossVerified,
      unverifiedShareOfNonBot: nonBotCommitCount > 0 ? trailerOnly / nonBotCommitCount : null,
    },
    loc: {
      mergeCommitsExcluded,
      cleanAddedLines,
      cleanDeletedLines,
      cleanDiffLines,
      testDocDiffLines,
      testDocShare: cleanDiffLines > 0 ? testDocDiffLines / cleanDiffLines : null,
      excludedFilesCount,
    },
    retention: {
      cleanAddedWithMeasure,
      retainedCleanLines,
      approxRetainedRatio: cleanAddedWithMeasure > 0 ? retainedCleanLines / cleanAddedWithMeasure : null,
      isApproximate: true,
      measuredCommitCount: measured.length,
      agentRelatedCommitCount: agentRelated.length,
      coverageNote: '近似留存：仅统计带 retainedCleanLines 后续快照测量的非 merge Agent 相关提交，merge 与无快照提交均不进分母，也不以 LOC 衡量价值。',
    },
    subtractionDays: {
      count: subtractionDates.length,
      dates: subtractionDates,
      rule: '当天含 test/review/refactor/chore/revert/docs 提交且不含 feat 提交；仅统计非 Bot 非 merge 提交',
    },
    longestBlankDays: {
      days: longestBlank,
      note: '观测窗口内（首个至末个非 Bot 提交之间）连续无非 Bot 提交的完整日数；留白不等于摸鱼或低谷',
    },
    pullRequests: {
      dataAvailable: prDataAvailable,
      inYearCount: prs.length,
      yearExcluded: prYearExcluded,
      total: prDenom,
      merged: nonBotPrs.filter((pr) => pr.state === 'merged').length,
      reviewRelated: nonBotPrs.filter((pr) => pr.kind === 'review' || pr.kind === 'test').length,
      botExcluded: prs.length - prDenom,
      byBucket: prByBucket,
      nonBotCount: prDenom,
      attributionDenominator: prDenom,
      shares: {
        human: prDenom > 0 ? prByBucket.human / prDenom : null,
        agent: prDenom > 0 ? prByBucket.agent / prDenom : null,
        unknown: prDenom > 0 ? prByBucket.unknown / prDenom : null,
      },
    },
    monthly,
    evidenceIds: [...new Set([
      ...nonBotCommits.flatMap((c) => c.evidenceIds),
      ...nonBotPrs.flatMap((pr) => pr.evidenceIds),
    ])],
  };
}
