import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../src/data/empty';
import type { GitCommit } from '../src/types/yearbook';
import { classifyCommit, computeGitMetrics } from '../src/lib/git';

const settings = {
  ...DEFAULT_SETTINGS,
  humanLogins: ['me'],
  humanEmails: ['me@example.com'],
  agentLogins: ['cloud-agent', 'claude-bot-agent'],
};

function commit(sha: string, extra: Partial<GitCommit> = {}): GitCommit {
  return {
    sha,
    repoId: 'repo-a',
    authorName: 'Me',
    authorLogin: 'me',
    authorEmail: 'me@example.com',
    authorTs: '2026-03-01T10:00:00+08:00',
    committerTs: '2026-03-01T10:00:00+08:00',
    parents: ['p0'],
    message: 'feat: change',
    trailers: [],
    files: [{ path: 'src/a.ts', added: 10, deleted: 2 }],
    evidenceIds: [`ev-${sha}`],
    ...extra,
  };
}

describe('git attribution, bot exclusion and clean LOC', () => {
  it('separates ci_bot, agent, human and unknown; never labels unmapped author as pure human', () => {
    expect(classifyCommit(commit('b1', { authorLogin: 'dependabot[bot]', authorName: 'dependabot[bot]' }), settings).bucket).toBe('ci_bot');
    expect(classifyCommit(commit('b2', { authorLogin: 'custom-ci', authorName: 'Renovate' }), settings).bucket).toBe('ci_bot');
    expect(classifyCommit(commit('a1', { authorLogin: 'cloud-agent' }), settings).bucket).toBe('agent');
    expect(classifyCommit(commit('u1', { authorLogin: 'stranger', authorEmail: 's@elsewhere.test' }), settings).bucket).toBe('unknown');
    const co = classifyCommit(commit('h1', { trailers: ['Co-authored-by: Claude <noreply@anthropic.com>'] }), settings);
    expect(co.bucket).toBe('human');
    expect(co.localCoauthEvidence).toBe('trailer_only');
  });

  it('deduplicates SHA and patch-id, drops fork non-merges, excludes CI bots from person/agent shares', () => {
    const result = computeGitMetrics([
      commit('same', { authorTs: '2026-03-01T10:00:00+08:00' }),
      commit('same', { authorTs: '2026-03-02T10:00:00+08:00' }),
      commit('patch-dup', { patchId: 'patch-x', authorTs: '2026-03-03T10:00:00+08:00' }),
      commit('patch-first', { patchId: 'patch-x', authorTs: '2026-03-01T12:00:00+08:00' }),
      commit('fork', { isFork: true, parents: ['one'] }),
      commit('bot', { authorLogin: 'github-actions[bot]', authorName: 'github-actions[bot]' }),
      commit('agent1', { authorLogin: 'cloud-agent', authorName: 'Cloud Agent' }),
      commit('unknown1', { authorLogin: 'unmapped', authorEmail: undefined }),
    ], { year: 2026, timeZone: 'Asia/Shanghai', settings });

    expect(result.dedup).toMatchObject({ inputCount: 8, shaDuplicatesRemoved: 1, patchDuplicatesRemoved: 1, forkNonMergeExcluded: 1 });
    expect(result.byBucket).toEqual({ human: 2, agent: 1, ci_bot: 1, unknown: 1 });
    expect(result.nonBotCommitCount).toBe(4);
    expect(result.attributionDenominator).toBe(4);
    expect(result.shares).toMatchObject({ human: 0.5, agent: 0.25, unknown: 0.25 });
    expect(result.botCommitIds).toEqual(['bot']);
    expect(result.evidenceIds).not.toContain('ev-bot');
  });

  it('excludes merge, lockfile, generated, vendor, minified and formatting-only files from clean diff', () => {
    const result = computeGitMetrics([
      commit('merge', { parents: ['a', 'b'], files: [{ path: 'src/x.ts', added: 100, deleted: 50 }] }),
      commit('files', {
        files: [
          { path: 'src/core.ts', added: 30, deleted: 10 },
          { path: 'tests/core.test.ts', added: 20, deleted: 5 },
          { path: 'package-lock.json', added: 500, deleted: 500 },
          { path: 'vendor/lib.go', added: 300, deleted: 0 },
          { path: 'dist/bundle.min.js', added: 900, deleted: 0 },
          { path: 'src/gen.ts', added: 50, deleted: 0, generated: true },
          { path: 'src/prettier.ts', added: 40, deleted: 40, formattingOnly: true },
        ],
      }),
    ], { year: 2026, settings });

    expect(result.loc.mergeCommitsExcluded).toBe(1);
    expect(result.loc.cleanAddedLines).toBe(50);
    expect(result.loc.cleanDeletedLines).toBe(15);
    expect(result.loc.cleanDiffLines).toBe(65);
    expect(result.loc.testDocDiffLines).toBe(25);
    expect(result.loc.testDocShare).toBeCloseTo(25 / 65, 6);
    expect(result.loc.excludedFilesCount).toBe(5);
  });

  it('filters PRs by year and computes human/agent/unknown buckets with CI bots separate', () => {
    const pr = (id: string, login: string, year: number, state: 'merged' | 'open' = 'merged') => ({
      id, repoId: 'r1', authorLogin: login, createdTs: `${year}-02-01T10:00:00+08:00`,
      state, kind: 'review' as const, evidenceIds: [`ev-${id}`],
    });
    const result = computeGitMetrics([], {
      year: 2026, timeZone: 'Asia/Shanghai', settings,
      pullRequests: [
        pr('pr-human', 'me', 2026),
        pr('pr-agent', 'cloud-agent', 2026, 'open'),
        pr('pr-bot', 'dependabot[bot]', 2026),
        pr('pr-unknown', 'stranger-login', 2026, 'open'),
        pr('pr-old', 'me', 2025),
      ],
    });
    expect(result.pullRequests.dataAvailable).toBe(true);
    expect(result.pullRequests.inYearCount).toBe(4);
    expect(result.pullRequests.yearExcluded).toBe(1);
    expect(result.pullRequests.byBucket).toEqual({ human: 1, agent: 1, ci_bot: 1, unknown: 1 });
    expect(result.pullRequests.attributionDenominator).toBe(3);
    expect(result.pullRequests.shares).toEqual({ human: 1 / 3, agent: 1 / 3, unknown: 1 / 3 });
    expect(result.pullRequests.merged).toBe(1);
    expect(result.evidenceIds).toEqual(expect.arrayContaining(['ev-pr-human', 'ev-pr-unknown']));
    expect(result.evidenceIds).not.toContain('ev-pr-bot');
    expect(result.evidenceIds).not.toContain('ev-pr-old');

    const noPr = computeGitMetrics([], { year: 2026, settings, pullRequests: [], prSourceConnected: false });
    expect(noPr.pullRequests.dataAvailable).toBe(false);
  });

  it('excludes merge commits from cleanAddedWithMeasure retention numerator and denominator', () => {
    const result = computeGitMetrics([
      commit('merge-agent', { authorLogin: 'cloud-agent', parents: ['a', 'b'], files: [{ path: 'src/m.ts', added: 100, deleted: 0 }], retainedCleanLines: 100 }),
      commit('normal-agent', { authorLogin: 'cloud-agent', parents: ['p'], files: [{ path: 'src/a.ts', added: 100, deleted: 0 }], retainedCleanLines: 50 }),
    ], { year: 2026, settings });
    expect(result.retention.cleanAddedWithMeasure).toBe(100);
    expect(result.retention.retainedCleanLines).toBe(50);
    expect(result.retention.approxRetainedRatio).toBeCloseTo(0.5, 6);
    expect(result.retention.measuredCommitCount).toBe(1);
  });

  it('reports approximate retention only with evidence and computes subtraction days and non-bot monthly coverage', () => {
    const result = computeGitMetrics([
      commit('c1', { authorLogin: 'cloud-agent', authorTs: '2026-01-10T10:00:00+08:00', files: [{ path: 'src/a.ts', added: 100, deleted: 0 }], retainedCleanLines: 60 }),
      commit('c2', { authorLogin: 'cloud-agent', authorTs: '2026-01-11T10:00:00+08:00', files: [{ path: 'src/b.ts', added: 100, deleted: 0 }] }),
      commit('c3', { authorTs: '2026-01-15T10:00:00+08:00', message: 'test: add regression cases' }),
      commit('c4', { authorTs: '2026-01-15T11:00:00+08:00', message: 'review: tighten assertion' }),
      commit('c5', { authorTs: '2026-01-20T11:00:00+08:00', message: 'feat: new page' }),
    ], { year: 2026, settings });

    expect(result.retention.cleanAddedWithMeasure).toBe(100);
    expect(result.retention.retainedCleanLines).toBe(60);
    expect(result.retention.approxRetainedRatio).toBeCloseTo(0.6);
    expect(result.retention.isApproximate).toBe(true);
    expect(result.retention.coverageNote).toContain('近似');
    expect(result.subtractionDays.dates).toEqual(['2026-01-15']);
    expect(result.longestBlankDays.days).toBeGreaterThanOrEqual(4);
    expect(result.monthly[1]).toMatchObject({ agent: 2, human: 3, unknown: 0 });
  });
});
