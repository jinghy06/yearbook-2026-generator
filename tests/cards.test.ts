import { describe, expect, it } from 'vitest';
import { createEmptyYearbook } from '../src/data/empty';
import { createFictionalSampleYearbook } from '../src/data/sample';
import { computeAgentMetrics } from '../src/lib/agent';
import { generateStoryCards } from '../src/lib/cards';
import { computeFinanceMetrics } from '../src/lib/finance';
import { computeGitMetrics } from '../src/lib/git';
import { linkLineStyle, rankCandidateLinks, triageScore } from '../src/lib/links';
import type { CrossSourceLink } from '../src/types/yearbook';
import { validateYearbookData } from '../src/lib/import';

const EXPECTED_TITLES = [
  '开门三笔',
  '仪式与变形',
  '订阅解剖',
  '小钱复议 + 物品年轮',
  '委托进化',
  '翻车与救场',
  '留下多少',
  '项目六态',
  '四桶归因与非绿格',
  '跨源追踪链',
  '同日卷宗 + 角色六态',
  '补录与无痕卡',
];

const FORBIDDEN_NARRATIVE = /导致|因为|所以|抑郁|焦虑|怀孕|流产|分手|丧亲|失业|失眠|懒惰|摸鱼|burnout|烂尾|冲动消费/;

describe('cross-source link discipline', () => {
  const base: CrossSourceLink = {
    id: 'l1', src: 'a', dst: 'b', method: 'time', triageScore: 0.2,
    evidenceIds: ['e1'], status: 'proposed',
  };

  it('scores triage candidates by the documented weights without calling them probabilities', () => {
    expect(triageScore({ sameRepo: true, pathOverlap: true, timeOverlap: true, hashMatch: false })).toBeCloseTo(0.9);
    expect(triageScore({ sameRepo: false, pathOverlap: false, timeOverlap: true, hashMatch: false })).toBeCloseTo(0.2);
    const ranked = rankCandidateLinks([
      { ...base, id: 'low', triageScore: 0.2 },
      { ...base, id: 'high', triageScore: 0.8 },
      { ...base, id: 'confirmed', triageScore: 0.99, status: 'confirmed' },
      { ...base, id: 'rejected', triageScore: 1, status: 'rejected' },
    ]);
    expect(ranked.map((l) => l.id)).toEqual(['high', 'low']);
  });

  it('draws only strong-evidence confirmed links solid; time proximity stays dashed', () => {
    expect(linkLineStyle({ ...base, method: 'time', status: 'confirmed' })).toBe('dashed');
    expect(linkLineStyle({ ...base, method: 'explicit_id', status: 'proposed' })).toBe('dashed');
    expect(linkLineStyle({ ...base, method: 'explicit_id', status: 'confirmed' })).toBe('solid');
    expect(linkLineStyle({ ...base, method: 'path', status: 'partial' })).toBe('dashed');
    expect(linkLineStyle({ ...base, status: 'rejected' })).toBe('hidden');
  });
});

describe('fictional sample and 12-card generator', () => {
  it('provides an explicitly fictional 2026 sample covering all 12 months and passing schema validation', () => {
    const sample = createFictionalSampleYearbook();
    expect(sample.isFictionalDemo).toBe(true);
    expect(sample.demoNotice).toMatch(/虚构/);
    expect(sample.transactions.every((t) => Number.isInteger(t.amountCents))).toBe(true);
    const monthsWithTx = new Set(sample.transactions.map((t) => Number(t.tsAuth.slice(5, 7))));
    expect(monthsWithTx.size).toBe(12);
    expect(validateYearbookData(sample).ok).toBe(true);
    const ids = new Set(sample.evidence.map((e) => e.id));
    const referenced = [
      ...sample.transactions.flatMap((t) => t.evidenceIds),
      ...sample.agentEvents.flatMap((e) => e.evidenceIds),
      ...sample.gitCommits.flatMap((c) => c.evidenceIds),
    ];
    expect(referenced.filter((id) => !ids.has(id))).toEqual([]);
  });

  it('generates fixed 4 acts and 12 numbered double-sided cards for full sample', () => {
    const sample = createFictionalSampleYearbook();
    const cards = generateStoryCards(sample);
    expect(cards).toHaveLength(12);
    expect(cards.map((c) => c.id)).toEqual(Array.from({ length: 12 }, (_, i) => `card-${String(i + 1).padStart(2, '0')}`));
    expect(cards.map((c) => c.title)).toEqual(EXPECTED_TITLES);
    expect(new Set(cards.map((c) => c.actId)).size).toBe(4);
    for (const card of cards) {
      expect(card.front.userText.length).toBeGreaterThan(0);
      expect(card.front.headline.length).toBeGreaterThan(0);
      expect(card.back.formula.length).toBeGreaterThan(0);
      expect(card.back.boundaries.length).toBeGreaterThan(0);
      expect(card.tags).toContain('原始记录');
      expect(card.tags).toContain('候选关联');
      expect(card.tags).toContain('我的补录');
      const surface = JSON.stringify([card.title, card.front, card.back.legend, card.back.formula]);
      expect(surface).not.toMatch(FORBIDDEN_NARRATIVE);
    }
    const finance = computeFinanceMetrics(sample.transactions, { year: 2026 });
    const agent = computeAgentMetrics(sample.agentEvents, { year: 2026 });
    const git = computeGitMetrics(sample.gitCommits, { year: 2026, settings: sample.settings });
    expect(cards[0].metrics.netConsumptionCents).toBe(finance.netConsumptionCents);
    expect(cards[5].denominators.knownToolOutcomes).toBe(agent.toolOutcomes.knownOutcomeDenominator);
    expect(cards[8].denominators.nonBotCommits).toBe(git.nonBotCommitCount);
  });

  it('keeps unconfirmed and time-only links out of confirmed card claims and excludes private repo names on card 09', () => {
    const sample = createFictionalSampleYearbook();
    const cards = generateStoryCards(sample);
    const card10 = cards[9];
    expect(card10.primaryTag).toBe('候选关联');
    expect(card10.metrics.confirmedEdges).toBeGreaterThan(0);
    expect(card10.metrics.dashedEdges).toBeGreaterThan(0);
    const serialized9 = JSON.stringify(cards[8]);
    const privateRepos = sample.projects.filter((p) => p.isPrivateRepo).map((p) => p.name);
    for (const name of privateRepos) expect(serialized9).not.toContain(name);
  });

  it('never leaks dark-card linkedIds into evidence and honors hidden card overrides', () => {
    const sample = createFictionalSampleYearbook();
    const darkIds = new Set(sample.memories.filter((m) => !m.allowEvidenceLink).flatMap((m) => m.linkedIds));
    expect(darkIds.size).toBeGreaterThan(0);
    const cards = generateStoryCards(sample);
    for (const id of darkIds) expect(cards[11].evidenceIds).not.toContain(id);
    expect(cards[11].metrics.darkCardCount).toBeGreaterThan(0);

    sample.cardOverrides.push({ cardId: 'card-02', hidden: true }, { cardId: 'card-04', userText: '我自己写的一句', privacy: 'trusted' });
    const after = generateStoryCards(sample);
    expect(after.some((c) => c.id === 'card-02')).toBe(false);
    expect(after.find((c) => c.id === 'card-04')?.front.userText).toBe('我自己写的一句');
    expect(after.find((c) => c.id === 'card-04')?.privacy).toBe('trusted');
  });

  it('does not pull previous-year commits or patch duplicates into card-01 first anchors', () => {
    const data = createEmptyYearbook(2026);
    data.gitCommits.push(
      { sha: 'old-2025', repoId: 'r1', authorName: 'Me', authorLogin: 'me', authorTs: '2025-12-31T10:00:00+08:00', committerTs: '2025-12-31T10:00:00+08:00', parents: [], message: 'old', trailers: [], files: [], evidenceIds: [] },
      { sha: 'first-patch', repoId: 'r1', authorName: 'Me', authorLogin: 'me', authorTs: '2026-01-01T09:00:00+08:00', committerTs: '2026-01-01T09:00:00+08:00', parents: [], message: 'first', trailers: [], patchId: 'same-p', files: [], evidenceIds: [] },
      { sha: 'later-patch-dup', repoId: 'r1', authorName: 'Me', authorLogin: 'me', authorTs: '2026-01-03T09:00:00+08:00', committerTs: '2026-01-03T09:00:00+08:00', parents: [], message: 'dup', trailers: [], patchId: 'same-p', files: [], evidenceIds: [] },
    );
    const cards = generateStoryCards(data);
    expect(cards[0].metrics.firstCommitDate).toBe('2026-01-01');
  });

  it('degrades small denominators to real cases or awaiting input without Pass@1 or role labels', () => {
    const data = createEmptyYearbook(2026);
    data.sources = data.sources.map((s) => ({ ...s, connected: s.kind === 'bill' || s.kind === 'agent' || s.kind === 'git' }));
    data.transactions.push({
      id: 'hospital-like', kind: 'purchase', amountCents: 8800, currency: 'CNY', tsAuth: '2026-02-01T22:00:00+08:00',
      localTz: 'Asia/Shanghai', merchant: '某医院', category: '医疗健康', accountId: 'a', essential: true, evidenceIds: ['ev-h'],
    });
    data.agentEvents.push(
      { id: 'p1', kind: 'prompt', sessionId: 's1', ts: '2026-02-01T23:00:00+08:00', localTz: 'Asia/Shanghai', sourceTool: 'x', inputKind: 'human', promptText: '测试', evidenceIds: [] },
      { id: 'c1', kind: 'tool_call', sessionId: 's1', taskId: 't1', ts: '2026-02-01T23:01:00+08:00', localTz: 'Asia/Shanghai', sourceTool: 'x', outcome: 'failure', evidenceIds: [] },
      { id: 'v1', kind: 'verification', sessionId: 's1', taskId: 't1', ts: '2026-02-01T23:05:00+08:00', localTz: 'Asia/Shanghai', sourceTool: 'x', verificationPassed: true, evidenceIds: [] },
    );
    const cards = generateStoryCards(data);
    const card06 = cards.find((c) => c.number === 6)!;
    const card11 = cards.find((c) => c.number === 11)!;
    expect(card06.status).toBe('degraded_cases');
    expect(card06.front.headline).toMatch(/样本不足|真实案例/);
    expect(card06.metrics.passAt1 ?? null).toBeNull();
    expect(card11.status).toBe('degraded_cases');
    expect(String(card11.metrics.roleLabel)).toBe('待本人命名');
    expect(cards.every((c) => c.status !== 'ready' || c.metrics !== undefined)).toBe(true);
    for (const card of cards) {
      expect(JSON.stringify([card.front, card.back.legend, card.back.formula])).not.toMatch(FORBIDDEN_NARRATIVE);
    }
    expect(JSON.stringify(cards)).not.toMatch(/某医院/);
  });
});
