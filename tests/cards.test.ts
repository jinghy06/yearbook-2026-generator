import { describe, expect, it } from 'vitest';
import { createEmptyYearbook } from '../src/data/empty';
import { createFictionalSampleYearbook } from '../src/data/sample';
import { computeAgentMetrics } from '../src/lib/agent';
import { generateStoryCards } from '../src/lib/cards';
import { computeFinanceMetrics } from '../src/lib/finance';
import { computeGitMetrics } from '../src/lib/git';
import { linkLineStyle, rankCandidateLinks, triageScore } from '../src/lib/links';
import type { CrossSourceLink, MonthlyMemory } from '../src/types/yearbook';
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

  it('keeps subscription amounts grouped by currency on card-03 and formats migration month consistently', () => {
    const mixed = createEmptyYearbook(2026);
    mixed.subscriptions.push(
      { id: 'sub-cny', name: '人民币订阅', category: '订阅', currency: 'CNY', startMonth: '2026-01', monthlyPriceCents: 10000, priceChanges: [], activeMonths: [], evidenceIds: [] },
      { id: 'sub-usd', name: '美元订阅', category: '订阅', currency: 'USD', startMonth: '2026-01', monthlyPriceCents: 20000, priceChanges: [], activeMonths: [], evidenceIds: [] },
    );
    mixed.transactions.push(
      { id: 'tc', kind: 'purchase', amountCents: 10000, currency: 'CNY', tsAuth: '2026-01-01T08:00:00+08:00', localTz: 'Asia/Shanghai', merchant: 'CNY商户', category: '订阅', accountId: 'a', subscriptionId: 'sub-cny', evidenceIds: [] },
      { id: 'tu', kind: 'purchase', amountCents: 20000, currency: 'USD', tsAuth: '2026-01-01T08:00:00+08:00', localTz: 'America/New_York', merchant: 'USD商户', category: '订阅', accountId: 'a', subscriptionId: 'sub-usd', evidenceIds: [] },
    );
    const card03 = generateStoryCards(mixed).find((c) => c.number === 3)!;
    expect(card03.metrics.paidCentsCny).toBe(10000);
    expect(card03.metrics.otherCurrencyPaymentCount).toBe(1);
    const card03Text = JSON.stringify([card03.front.headline, card03.back.legend, card03.back.exclusions]);
    expect(card03Text).not.toContain('¥300.00');
    expect(card03Text).not.toContain('¥200.00');
    expect(card03Text).toContain('USD');

    const sampleCard02 = generateStoryCards(createFictionalSampleYearbook()).find((c) => c.number === 2)!;
    expect(String(sampleCard02.metrics.migrationMonth)).toMatch(/^2026-\d{2}$/);
    expect(JSON.stringify(sampleCard02.back.legend)).not.toContain('0 月');
    expect(JSON.stringify(sampleCard02.back.legend)).toContain('7 月');
  });

  it('uses taskLayer coding/exploration denominators on card-05 and PR four-bucket metrics on card-09', () => {
    const data = createFictionalSampleYearbook();
    const cardsNoPr = generateStoryCards(data);
    const card05 = cardsNoPr[4];
    expect(card05.denominators.codingVerifiableTasks).toBe(24);
    expect(card05.metrics.codingVerifiableTasks).toBe(24);
    expect(card05.metrics.explorationVerifiableTasks).toBe(0);
    expect(String(card05.back.formula)).toContain('taskLayer');
    const card09MissingPr = cardsNoPr[8];
    expect(card09MissingPr.status).toBe('degraded_cases');
    expect(String(card09MissingPr.metrics.prDataStatus)).toContain('未接入');
    expect(card09MissingPr.metrics.prHumanShare).toBeNull();
    expect(JSON.stringify(card09MissingPr.back.legend)).toContain('PR');

    data.gitPullRequests.push(
      { id: 'pr-1', repoId: 'r', authorLogin: 'demo-author', createdTs: '2026-05-01T10:00:00+08:00', state: 'merged', evidenceIds: ['ev-pr1'] },
      { id: 'pr-2', repoId: 'r', authorLogin: 'demo-cloud-agent', createdTs: '2026-05-02T10:00:00+08:00', state: 'open', evidenceIds: ['ev-pr2'] },
      { id: 'pr-3', repoId: 'r', authorLogin: 'other-user', createdTs: '2026-05-03T10:00:00+08:00', state: 'open', evidenceIds: ['ev-pr3'] },
      { id: 'pr-4', repoId: 'r', authorLogin: 'dependabot[bot]', createdTs: '2026-05-04T10:00:00+08:00', state: 'open', evidenceIds: ['ev-pr4'] },
    );
    const card09WithPr = generateStoryCards(data).find((c) => c.number === 9)!;
    expect(card09WithPr.status).toBe('ready');
    expect(card09WithPr.metrics.prHumanShare).toBeCloseTo(1 / 3);
    expect(card09WithPr.metrics.prAgentShare).toBeCloseTo(1 / 3);
    expect(card09WithPr.metrics.prUnknownShare).toBeCloseTo(1 / 3);
    expect(card09WithPr.denominators.nonBotPullRequests).toBe(3);
    expect(card09WithPr.evidenceIds).toContain('ev-pr1');
  });

  it('gates card-07 retention display everywhere by measuredCommitCount denominator', () => {
    const data = createEmptyYearbook(2026);
    data.settings.agentLogins = ['agent-x'];
    for (let i = 0; i < 12; i += 1) {
      data.gitCommits.push({
        sha: `agent-${i}`, repoId: 'r1', authorName: 'Agent', authorLogin: 'agent-x',
        authorTs: `2026-03-${String(i + 1).padStart(2, '0')}T10:00:00+08:00`,
        committerTs: `2026-03-${String(i + 1).padStart(2, '0')}T10:00:00+08:00`,
        parents: ['p'], message: 'feat: x', trailers: [],
        files: [{ path: `src/a${i}.ts`, added: 100, deleted: 0 }],
        ...(i < 2 ? { retainedCleanLines: 80 } : {}),
        evidenceIds: [`ev-g-${i}`],
      });
    }
    const card07 = generateStoryCards(data).find((c) => c.number === 7)!;
    expect(card07.status).toBe('degraded_cases');
    expect(card07.metrics.approxRetainedRatio).toBeNull();
    expect(card07.metrics.testDocShare ?? null).toBeNull();
    const display = JSON.stringify([card07.front.headline, card07.back.legend]);
    expect(display).not.toContain('80.0%');
    expect(display).toContain('—');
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

  it('keeps uncreated months pending on an empty yearbook card-12', () => {
    const data = createEmptyYearbook(2026);
    const card12 = generateStoryCards(data).find((c) => c.number === 12)!;
    expect(card12.status).toBe('awaiting_input');
    expect(card12.metrics.recordedMonths).toBe(0);
    expect(card12.metrics.skippedMonths).toBe(0);
    expect(card12.metrics.pendingMonths).toBe(12);
    expect(card12.metrics.darkCardCount).toBe(0);
    expect(String(card12.front.headline)).toContain('跳过 0 个月');
    expect(String(card12.front.headline)).not.toContain('跳过 12 个月');
    expect(card12.back.legend.map((l) => l.value)).toEqual(Array(12).fill('待补录'));
  });

  it('distinguishes uncreated, skipped, blank, recorded and dark months on card-12', () => {
    const data = createEmptyYearbook(2026);
    const makeMemory = (id: string, overrides: Partial<MonthlyMemory>): MonthlyMemory => ({
      id, datePrecision: 'month', text: '', linkedIds: [], visibility: 'self',
      allowEvidenceLink: true, bystanderConsent: false, ...overrides,
    });
    data.memories.push(
      makeMemory('m1', { month: 1, text: '一月正文' }),
      makeMemory('m2', { month: 2, text: '', skipped: true }),
      makeMemory('m3', { month: 3, text: '   ' }),
      makeMemory('m4', { month: 4, text: '四月暗卡', isDarkCard: true, allowEvidenceLink: true, linkedIds: ['secret-1'] }),
      makeMemory('m5', { month: 5, text: '五月暗卡', allowEvidenceLink: false }),
    );
    const card12 = generateStoryCards(data).find((c) => c.number === 12)!;
    expect(card12.metrics.recordedMonths).toBe(1);
    expect(card12.metrics.skippedMonths).toBe(2);
    expect(card12.metrics.pendingMonths).toBe(7);
    expect(card12.metrics.darkCardCount).toBe(2);
    expect(card12.evidenceIds).not.toContain('secret-1');

    const expectedLegend = [
      '已补录', '已跳过', '已跳过', '暗卡（不挂证据）', '暗卡（不挂证据）',
      '待补录', '待补录', '待补录', '待补录', '待补录', '待补录', '待补录',
    ];
    expect(card12.back.legend.map((l) => l.label)).toEqual(Array.from({ length: 12 }, (_, i) => `${i + 1} 月`));
    expect(card12.back.legend.map((l) => l.value)).toEqual(expectedLegend);

    const countLegend = (value: string) => card12.back.legend.filter((l) => l.value === value).length;
    expect(countLegend('已补录')).toBe(card12.metrics.recordedMonths);
    expect(countLegend('已跳过')).toBe(card12.metrics.skippedMonths);
    expect(countLegend('待补录')).toBe(card12.metrics.pendingMonths);
    expect(
      countLegend('已补录') + countLegend('已跳过') + countLegend('待补录') + countLegend('暗卡（不挂证据）'),
    ).toBe(12);
  });

  it('keeps card-12 pendingMonths non-negative when dark memories exceed or miss 12-month slots', () => {
    const data = createEmptyYearbook(2026);
    for (let month = 1; month <= 10; month += 1) {
      data.memories.push({
        id: `dark-${month}`, month, datePrecision: 'month', text: '暗卡', linkedIds: [],
        visibility: 'self', allowEvidenceLink: false, bystanderConsent: false, isDarkCard: true,
      });
    }
    for (let i = 0; i < 5; i += 1) {
      data.memories.push({
        id: `undated-dark-${i}`, datePrecision: 'season', text: '无月份暗卡', linkedIds: [],
        visibility: 'self', allowEvidenceLink: true, bystanderConsent: false, isDarkCard: true,
      });
    }
    const card12 = generateStoryCards(data).find((c) => c.number === 12)!;
    expect(card12.metrics.darkCardCount).toBe(15);
    expect(card12.metrics.recordedMonths).toBe(0);
    expect(card12.metrics.skippedMonths).toBe(0);
    expect(card12.metrics.pendingMonths).toBe(2);
    expect(card12.metrics.pendingMonths).toBeGreaterThanOrEqual(0);
    expect(card12.back.legend.filter((l) => l.value === '待补录')).toHaveLength(2);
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
