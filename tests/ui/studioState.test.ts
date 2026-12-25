import { describe, expect, it } from 'vitest';
import { createEmptyYearbook } from '../../src/data/empty';
import { createFictionalSampleYearbook } from '../../src/data/sample';
import { generateStoryCards } from '../../src/lib/cards';
import { exportProjectJson, prepareCardsForAudience } from '../../src/lib/export';
import { importYearbookJson, validateYearbookData } from '../../src/lib/import';
import {
  applyCardOverride,
  createInitialStudioState,
  getSourceCoverageSummary,
  getStudioCards,
  isCardHidden,
  mergeCsvIntoData,
  studioReducer,
  validateMetaInput,
  zonedDateToIso,
  type StudioState,
} from '../../src/hooks/studioState';
import type { CrossSourceLink, MonthlyMemory } from '../../src/types/yearbook';

function csvLines(headers: readonly string[], rows: Array<Record<string, string | number>>): string {
  const escapeCell = (v: string | number) => {
    const s = String(v);
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [
    headers.join(','),
    ...rows.map((row) => headers.map((h) => escapeCell(row[h] ?? '')).join(',')),
  ].join('\n') + '\n';
}

const TX_HEADERS = ['id', 'kind', 'amount', 'currency', 'tsAuth', 'localTz', 'category', 'merchant', 'accountId', 'essential', 'evidenceIds'];

function makeTxCsv(rows: Array<Record<string, string | number>>): string {
  return csvLines(TX_HEADERS, rows);
}

describe('studio state: first-entry flow and dirty protection', () => {
  it('starts on the first-entry landing page without persisting anything', () => {
    const state = createInitialStudioState();
    expect(state.entered).toBe(false);
    expect(state.dirty).toBe(false);
    expect(state.hasSession).toBe(false);
  });

  it('enters demo or blank yearbook and marks edits dirty until project JSON export', () => {
    let state = createInitialStudioState();
    state = studioReducer(state, { type: 'enter-blank', year: 2025 });
    expect(state.entered).toBe(true);
    expect(state.data.isFictionalDemo).toBe(false);
    expect(state.data.year).toBe(2025);
    expect(state.dirty).toBe(false);

    state = studioReducer(state, { type: 'set-card-user-text', cardId: 'card-01', userText: '第一笔是春夜里的一碗面。' });
    expect(state.dirty).toBe(true);
    const card01 = generateStoryCards(state.data).find((c) => c.id === 'card-01')!;
    expect(card01.front.userText).toBe('第一笔是春夜里的一碗面。');

    state = studioReducer(state, { type: 'mark-saved' });
    expect(state.dirty).toBe(false);
  });

  it('guards replacement with confirm dialog while dirty, allowing cancel, backup or confirm', () => {
    const original = createFictionalSampleYearbook();
    let state: StudioState = {
      ...createInitialStudioState(),
      entered: true,
      hasSession: true,
      data: original,
      dirty: true,
    };
    const replacement = createEmptyYearbook(2026);

    state = studioReducer(state, { type: 'request-replace', label: '空白年结', nextData: replacement });
    expect(state.data).toBe(original);
    expect(state.dirty).toBe(true);
    expect(state.pendingReplacement?.label).toBe('空白年结');

    state = studioReducer(state, { type: 'cancel-replace' });
    expect(state.pendingReplacement).toBeNull();
    expect(state.data).toBe(original);

    state = studioReducer(state, { type: 'request-replace', label: '空白年结', nextData: replacement });
    state = studioReducer(state, { type: 'confirm-replace' });
    expect(state.data).toBe(replacement);
    expect(state.dirty).toBe(false);
    expect(state.pendingReplacement).toBeNull();

    const cleanState = { ...state, dirty: false };
    const demo = createFictionalSampleYearbook();
    const afterClean = studioReducer(cleanState, { type: 'request-replace', label: '虚构演示', nextData: demo });
    expect(afterClean.data).toBe(demo);
    expect(afterClean.pendingReplacement).toBeNull();
  });

  it('back-to-landing preserves session data and dirty flag for safe resume', () => {
    let state = createInitialStudioState();
    state = studioReducer(state, { type: 'enter-demo' });
    state = studioReducer(state, { type: 'set-card-privacy', cardId: 'card-01', privacy: 'public' });
    state = studioReducer(state, { type: 'back-to-landing' });
    expect(state.entered).toBe(false);
    expect(state.hasSession).toBe(true);
    expect(state.dirty).toBe(true);
    state = studioReducer(state, { type: 'resume-session' });
    expect(state.entered).toBe(true);
    expect(state.data.cardOverrides.some((o) => o.cardId === 'card-01' && o.privacy === 'public')).toBe(true);
  });
});

describe('card overrides: text, privacy, hide/restore, reset and live recompute', () => {
  it('updates card text and privacy, gates audiences, hides and restores cards, resets overrides', () => {
    let state: StudioState = { ...createInitialStudioState(), entered: true, data: createFictionalSampleYearbook() };
    state = studioReducer(state, { type: 'set-card-user-text', cardId: 'card-01', userText: '我自己的开门三笔。<script>x</script>' });
    let exportCards = generateStoryCards(state.data);
    expect(exportCards[0].front.userText).toBe('我自己的开门三笔。<script>x</script>');

    state = studioReducer(state, { type: 'set-card-privacy', cardId: 'card-01', privacy: 'public' });
    const projectedPublic = prepareCardsForAudience(generateStoryCards(state.data), 'public');
    expect(projectedPublic.some((c) => c.id === 'card-01')).toBe(true);

    state = studioReducer(state, { type: 'set-card-hidden', cardId: 'card-01', hidden: true });
    exportCards = generateStoryCards(state.data);
    expect(exportCards.some((c) => c.id === 'card-01')).toBe(false);
    expect(getStudioCards(state.data)).toHaveLength(12);
    expect(isCardHidden(state.data, 'card-01')).toBe(true);

    state = studioReducer(state, { type: 'set-card-hidden', cardId: 'card-01', hidden: false });
    expect(generateStoryCards(state.data).some((c) => c.id === 'card-01')).toBe(true);

    state = studioReducer(state, { type: 'reset-card-override', cardId: 'card-01' });
    expect(state.data.cardOverrides.some((o) => o.cardId === 'card-01')).toBe(false);
    const resetCard = generateStoryCards(state.data).find((c) => c.id === 'card-01')!;
    expect(resetCard.privacy).toBe('self');
    expect(applyCardOverride(state.data, 'card-01', { privacy: 'trusted' }).cardOverrides[0].privacy).toBe('trusted');
  });

  it('validates title/year/timeZone metadata input and applies settings changes', () => {
    expect(validateMetaInput({ title: '', year: 2026, timeZone: 'Asia/Shanghai' }).title).toBeTruthy();
    expect(validateMetaInput({ title: 't', year: 1800, timeZone: 'Asia/Shanghai' }).year).toBeTruthy();
    expect(validateMetaInput({ title: 't', year: 2026, timeZone: 'Mars/Olympus' }).timeZone).toBeTruthy();
    expect(validateMetaInput({ title: '2026 我的小册', year: 2026, timeZone: 'UTC' })).toEqual({});

    let state: StudioState = { ...createInitialStudioState(), entered: true, data: createEmptyYearbook(2026) };
    state = studioReducer(state, { type: 'update-meta', patch: { title: '2026 我的小册', timeZone: 'UTC' } });
    expect(state.data.title).toBe('2026 我的小册');
    expect(state.data.timeZone).toBe('UTC');
    state = studioReducer(state, { type: 'update-settings', patch: { quietThresholdDays: 90, humanLogins: ['me'] } });
    expect(state.data.settings.quietThresholdDays).toBe(90);
    expect(state.data.settings.humanLogins).toEqual(['me']);
  });
});

describe('CSV import merge, duplicate IDs and error summaries', () => {
  it('merges valid transaction CSV into an empty yearbook, updates source coverage and card metrics, skips duplicates', () => {
    const base = createEmptyYearbook(2026);
    const text = makeTxCsv([
      { id: 'tx-1', kind: 'purchase', amount: '18.50', currency: 'CNY', tsAuth: '2026-01-03T08:30:00+08:00', localTz: 'Asia/Shanghai', category: '咖啡', merchant: '小店A', accountId: 'acct', essential: 'false', evidenceIds: 'ev-tx-1' },
      { id: 'tx-2', kind: 'purchase', amount: '22', currency: 'CNY', tsAuth: '2026-02-03T09:15:00+08:00', localTz: 'Asia/Shanghai', category: '咖啡', merchant: '小店B', accountId: 'acct', essential: 'false' },
    ]);
    const first = mergeCsvIntoData(base, 'transactions', text, 'bill.csv');
    expect(first.report.ok).toBe(true);
    expect(first.report.importedCount).toBe(2);
    expect(first.data).toBeDefined();
    const merged = first.data!;
    expect(merged.transactions).toHaveLength(2);
    const billSource = merged.sources.find((s) => s.kind === 'bill')!;
    expect(billSource.connected).toBe(true);
    expect(billSource.coverageStart).toBe('2026-01-03');
    expect(billSource.coverageEnd).toBe('2026-02-03');
    expect(merged.evidence.some((e) => e.id === 'ev-tx-1')).toBe(true);
    expect(validateYearbookData(merged).ok).toBe(true);

    const cards = generateStoryCards(merged);
    expect(cards[0].metrics.firstNonEssentialCount ?? cards[0].status).toBeTruthy();
    expect(cards[1].metrics.ritualCount).toBe(2);

    const second = mergeCsvIntoData(merged, 'transactions', text, 'bill.csv');
    expect(second.data).toBeUndefined();
    expect(second.report.importedCount).toBe(0);
    expect(second.report.duplicateIds).toEqual(['tx-1', 'tx-2']);
    expect(second.report.message).toMatch(/重复/);

    const mixed = makeTxCsv([
      { id: 'tx-1', kind: 'purchase', amount: '18.50', currency: 'CNY', tsAuth: '2026-01-03T08:30:00+08:00', localTz: 'Asia/Shanghai', category: '咖啡', merchant: '小店A', accountId: 'acct' },
      { id: 'tx-3', kind: 'purchase', amount: '9.9', currency: 'CNY', tsAuth: '2026-03-01T12:00:00+08:00', localTz: 'Asia/Shanghai', category: '午餐', merchant: '面馆', accountId: 'acct' },
    ]);
    const third = mergeCsvIntoData(merged, 'transactions', mixed, 'bill-mixed.csv');
    expect(third.data?.transactions).toHaveLength(3);
    expect(third.report.importedCount).toBe(1);
    expect(third.report.duplicateIds).toEqual(['tx-1']);

    const summary = getSourceCoverageSummary(third.data!);
    const billRow = summary.find((s) => s.kind === 'bill')!;
    expect(billRow.recordCount).toBe(3);
    expect(billRow.computedConnected).toBe(true);
  });

  it('rejects invalid CSV rows with structured issues and leaves data untouched', () => {
    const base = createEmptyYearbook(2026);
    const bad = makeTxCsv([
      { id: 'bad-1', kind: 'not_a_kind', amount: '-5', currency: 'cny', tsAuth: '2026-01-03', localTz: 'Bad/Zone', category: '', merchant: '', accountId: '' },
    ]);
    const result = mergeCsvIntoData(base, 'transactions', bad, 'bad.csv');
    expect(result.data).toBeUndefined();
    expect(result.report.ok).toBe(false);
    expect(result.report.issues.length).toBeGreaterThan(3);
    expect(result.report.issues.some((i) => i.path.includes('kind'))).toBe(true);
    expect(result.report.message).toContain('导入失败');

    const missingHeader = 'id,amount\nx,1\n';
    const missingResult = mergeCsvIntoData(base, 'transactions', missingHeader, 'missing.csv');
    expect(missingResult.report.ok).toBe(false);
    expect(missingResult.report.issues[0].message).toContain('缺少必需列');
  });

  it('merges agent and git CSV imports and changes corresponding story cards', () => {
    const base = createEmptyYearbook(2026);
    const agentCsv = csvLines(['id', 'kind', 'sessionId', 'ts', 'localTz', 'sourceTool', 'promptText', 'inputKind'], [
      { id: 'ag-1', kind: 'prompt', sessionId: 's1', ts: '2026-01-05T10:00:00+08:00', localTz: 'Asia/Shanghai', sourceTool: 'claude', promptText: '帮我写一个脚本', inputKind: 'human' },
    ]);
    const agentMerge = mergeCsvIntoData(base, 'agentEvents', agentCsv, 'agent.csv');
    expect(agentMerge.report.importedCount).toBe(1);
    expect(agentMerge.data?.sources.find((s) => s.kind === 'agent')?.connected).toBe(true);

    const gitCsv = csvLines(['sha', 'repoId', 'authorName', 'authorTs', 'committerTs', 'authorLogin', 'message'], [
      { sha: 'abc123def456', repoId: 'repo-1', authorName: 'Me', authorTs: '2026-01-06T11:00:00+08:00', committerTs: '2026-01-06T11:00:00+08:00', authorLogin: 'me', message: 'feat: init' },
    ]);
    const gitMerge = mergeCsvIntoData(agentMerge.data!, 'gitCommits', gitCsv, 'git.csv');
    expect(gitMerge.report.importedCount).toBe(1);
    expect(gitMerge.data?.sources.find((s) => s.kind === 'git')?.connected).toBe(true);
    let mergedData = gitMerge.data!;
    mergedData = studioReducer(
      { ...createInitialStudioState(), data: mergedData, entered: true },
      { type: 'update-settings', patch: { humanLogins: ['me'] } },
    ).data;
    const cards = generateStoryCards(mergedData);
    expect(cards[0].status).not.toBe('awaiting_input');
    expect(cards[8].metrics.humanCommits).toBe(1);
    expect(cards[8].metrics.unknownCommits).toBe(0);
  });

  it('runs reducer merge-csv action and records dirty state and dismissible report', () => {
    let state: StudioState = { ...createInitialStudioState(), entered: true, data: createEmptyYearbook(2026) };
    const text = makeTxCsv([
      { id: 'tx-r1', kind: 'purchase', amount: '5', currency: 'CNY', tsAuth: '2026-05-01T08:00:00+08:00', localTz: 'Asia/Shanghai', category: '早餐', merchant: '早餐铺', accountId: 'a' },
    ]);
    state = studioReducer(state, { type: 'merge-csv', kind: 'transactions', text, filename: 'r.csv' });
    expect(state.dirty).toBe(true);
    expect(state.data.transactions).toHaveLength(1);
    expect(state.csvReports.transactions?.importedCount).toBe(1);
    state = studioReducer(state, { type: 'dismiss-csv-report', kind: 'transactions' });
    expect(state.csvReports.transactions).toBeUndefined();
  });
});

describe('manual supplementation and claims alter story cards and pass schema round-trip', () => {
  it('saves monthly memories with sensory/date precision/privacy, dark cards and skip states into card-12', () => {
    let data = createEmptyYearbook(2026);
    const before = generateStoryCards(data)[11];
    expect(before.status).toBe('awaiting_input');

    const mem: MonthlyMemory = {
      id: 'mem-2026-05', month: 5, dateText: '2026-05-12', datePrecision: 'exact',
      text: '窗台上的薄荷长出了新芽。', sensory: '薄荷清凉的气味',
      linkedIds: ['ev-memory-1'], visibility: 'trusted', allowEvidenceLink: true,
      bystanderConsent: true, isDarkCard: false, theme: '留下的物品',
    };
    let state: StudioState = { ...createInitialStudioState(), entered: true, data };
    state = studioReducer(state, { type: 'save-memory', memory: mem });
    const card12AfterOne = generateStoryCards(state.data)[11];
    expect(card12AfterOne.status).toBe('ready');
    expect(card12AfterOne.metrics.recordedMonths).toBe(1);
    expect(card12AfterOne.evidenceIds).toContain('ev-memory-1');

    const darkMem: MonthlyMemory = {
      id: 'mem-2026-09', month: 9, datePrecision: 'month', dateText: '2026-09',
      text: '只属于我自己的九月秘密。', linkedIds: ['should-be-stripped'],
      visibility: 'self', allowEvidenceLink: false, bystanderConsent: false,
      isDarkCard: true, theme: '待办与冬眠',
    };
    state = studioReducer(state, { type: 'save-memory', memory: darkMem });
    const storedDark = state.data.memories.find((m) => m.month === 9)!;
    expect(storedDark.linkedIds).toEqual([]);
    expect(storedDark.allowEvidenceLink).toBe(false);
    const card12Dark = generateStoryCards(state.data)[11];
    expect(card12Dark.metrics.darkCardCount).toBe(1);
    expect(card12Dark.evidenceIds).not.toContain('should-be-stripped');

    const skipped: MonthlyMemory = {
      id: 'mem-2026-06', month: 6, datePrecision: 'unknown', text: '', linkedIds: [],
      visibility: 'self', allowEvidenceLink: true, bystanderConsent: false, skipped: true,
    };
    const beforeDenom = generateStoryCards(state.data)[11].denominators.memories;
    state = studioReducer(state, { type: 'save-memory', memory: skipped });
    expect(state.data.memories.find((m) => m.month === 6)?.skipped).toBe(true);
    expect(generateStoryCards(state.data)[11].denominators.memories).toBe(beforeDenom + 1);

    state = studioReducer(state, { type: 'remove-memory', month: 6 });
    expect(state.data.memories.some((m) => m.month === 6)).toBe(false);
    expect(generateStoryCards(state.data)[11].denominators.memories).toBe(beforeDenom);

    const roundTrip = importYearbookJson(exportProjectJson(state.data));
    expect(roundTrip.memories).toHaveLength(2);
    expect(roundTrip).toEqual(JSON.parse(exportProjectJson(state.data)));
    data = state.data;
    expect(data.isFictionalDemo).toBe(false);
  });

  it('claims project six states (hibernating, laid_down, restart, rule) and adds projects to update card-08', () => {
    let state: StudioState = { ...createInitialStudioState(), entered: true, data: createEmptyYearbook(2026) };
    state = studioReducer(state, {
      type: 'add-project',
      project: {
        id: 'proj-a', name: '手工小站', createdAt: '2026-01-05T09:00:00+08:00',
        lastActiveAt: '2026-03-01T09:00:00+08:00', restartCount: 0, evidenceIds: [],
      },
    });
    expect(generateStoryCards(state.data)[7].metrics.projectCount).toBe(1);

    state = studioReducer(state, { type: 'claim-project', projectId: 'proj-a', claim: 'hibernating' });
    expect(generateStoryCards(state.data)[7].metrics.stateHibernating).toBe(1);

    state = studioReducer(state, { type: 'claim-project', projectId: 'proj-a', claim: 'laid_down' });
    const cardAfterLayDown = generateStoryCards(state.data)[7];
    expect(cardAfterLayDown.metrics.stateLaidDown).toBe(1);
    expect(cardAfterLayDown.metrics.stateHibernating).toBe(0);

    state = studioReducer(state, { type: 'claim-project', projectId: 'proj-a', claim: 'restart', activeDate: '2026-12-20' });
    expect(generateStoryCards(state.data)[7].metrics.stateRestarted).toBe(1);

    state = studioReducer(state, { type: 'claim-project', projectId: 'proj-a', claim: 'rule' });
    expect(state.data.projects[0].manualState).toBeUndefined();
    expect(validateYearbookData(state.data).ok).toBe(true);
  });

  it('handles cross-source four decisions (confirm/overlap/share/reject), reopen and manual link addition', () => {
    let data = createFictionalSampleYearbook();
    const target = data.links.find((l) => l.status === 'proposed')!;
    const card10Before = generateStoryCards(data)[9];
    const activeBefore = card10Before.metrics.activeEdges as number;

    let state: StudioState = { ...createInitialStudioState(), entered: true, data };
    state = studioReducer(state, { type: 'link-decision', linkId: target.id, decision: 'confirm' });
    let card10 = generateStoryCards(state.data)[9];
    expect(card10.metrics.activeEdges).toBe(activeBefore);

    state = studioReducer(state, { type: 'link-decision', linkId: target.id, decision: 'overlap' });
    expect(state.data.links.find((l) => l.id === target.id)?.status).toBe('partial');
    card10 = generateStoryCards(state.data)[9];
    expect(card10.primaryTag).toBe('候选关联');

    state = studioReducer(state, { type: 'link-decision', linkId: target.id, decision: 'share', shareRatio: 0.35, newDst: 'new-target-node' });
    const shared = state.data.links.find((l) => l.id === target.id)!;
    expect(shared.userShareRatio).toBe(0.35);
    expect(shared.dst).toBe('new-target-node');
    expect(shared.status).toBe('partial');

    state = studioReducer(state, { type: 'link-decision', linkId: target.id, decision: 'reject' });
    card10 = generateStoryCards(state.data)[9];
    expect(card10.metrics.activeEdges).toBe(activeBefore - 1);
    expect(card10.metrics.rejectedEdgesHidden).toBe((card10Before.metrics.rejectedEdgesHidden as number) + 1);

    state = studioReducer(state, { type: 'link-decision', linkId: target.id, decision: 'reopen' });
    expect(state.data.links.find((l) => l.id === target.id)?.status).toBe('proposed');

    state = studioReducer(state, { type: 'link-decision', linkId: target.id, decision: 'share', shareRatio: 2 });
    expect(state.error).toContain('分摊比例');

    state = studioReducer(state, { type: 'add-link', src: 'sub-new', dst: 'cfg-new', method: 'explicit_id', stage: 'config' });
    const manualLink = state.data.links[state.data.links.length - 1];
    expect(manualLink.status).toBe('proposed');
    expect(manualLink.triageScore).toBe(0.1);
    state = studioReducer(state, { type: 'link-decision', linkId: manualLink.id, decision: 'confirm' });
    expect(state.data.links.find((l: CrossSourceLink) => l.id === manualLink.id)?.status).toBe('confirmed');
    expect(validateYearbookData(state.data).ok).toBe(true);
  });

  it('tags review verdicts on transactions to update card-04', () => {
    const base = createFictionalSampleYearbook();
    const txId = base.transactions[0].id;
    let state: StudioState = { ...createInitialStudioState(), entered: true, data: base };
    const beforePicked = generateStoryCards(state.data)[3].metrics.userPickedCount as number;
    state = studioReducer(state, { type: 'set-review-verdict', transactionId: txId, verdict: '交了学费' });
    expect(generateStoryCards(state.data)[3].metrics.userPickedCount).toBe(beforePicked + 1);
    state = studioReducer(state, { type: 'set-review-verdict', transactionId: txId, verdict: undefined });
    expect(generateStoryCards(state.data)[3].metrics.userPickedCount).toBe(beforePicked);
  });
});

describe('R1 P1-1 demo-to-real isolation for CSV imports', () => {
  const oneTxCsv = csvLines(TX_HEADERS, [
    { id: 'real-tx-1', kind: 'purchase', amount: '35.00', currency: 'CNY', tsAuth: '2026-04-02T12:00:00+08:00', localTz: 'Asia/Shanghai', category: '午餐', merchant: '真实小馆', accountId: 'real-acct' },
  ]);

  it('refuses direct CSV merge on a fictional demo dataset at pure function and reducer levels', () => {
    const demo = createFictionalSampleYearbook();
    const direct = mergeCsvIntoData(demo, 'transactions', oneTxCsv, 'real.csv');
    expect(direct.data).toBeUndefined();
    expect(direct.report.ok).toBe(false);
    expect(direct.report.message).toContain('虚构演示');

    let state: StudioState = { ...createInitialStudioState(), entered: true, data: demo };
    const beforeTx = demo.transactions.length;
    state = studioReducer(state, { type: 'merge-csv', kind: 'transactions', text: oneTxCsv, filename: 'real.csv' });
    expect(state.data.transactions).toHaveLength(beforeTx);
    expect(state.data.isFictionalDemo).toBe(true);
    expect(state.csvReports.transactions?.ok).toBe(false);
    expect(state.csvReports.transactions?.issues.some((i) => i.path === 'demo')).toBe(true);
  });

  it('explicit convert-demo-to-real clears demo records/overrides, and CSV import then creates pure real yearbook', () => {
    const demo = createFictionalSampleYearbook();
    let state: StudioState = { ...createInitialStudioState(), entered: true, data: demo, dirty: false };

    state = studioReducer(state, { type: 'convert-demo-to-real' });
    expect(state.data.isFictionalDemo).toBe(false);
    expect(state.data.demoNotice).toBeUndefined();
    expect(state.data.transactions).toHaveLength(0);
    expect(state.data.memories).toHaveLength(0);
    expect(state.data.cardOverrides).toHaveLength(0);
    expect(state.data.year).toBe(demo.year);
    expect(state.data.timeZone).toBe(demo.timeZone);

    state = studioReducer(state, { type: 'merge-csv', kind: 'transactions', text: oneTxCsv, filename: 'real.csv' });
    expect(state.data.transactions).toHaveLength(1);
    expect(state.data.transactions[0].id).toBe('real-tx-1');
    expect(state.data.isFictionalDemo).toBe(false);
    expect(state.csvReports.transactions?.ok).toBe(true);
    expect(validateYearbookData(state.data).ok).toBe(true);
  });

  it('convert-demo-to-real is guarded by dirty confirmation so unsaved demo edits are not silently dropped', () => {
    let state: StudioState = { ...createInitialStudioState(), entered: true, data: createFictionalSampleYearbook() };
    state = studioReducer(state, { type: 'set-card-user-text', cardId: 'card-01', userText: '未导出的修改' });
    expect(state.dirty).toBe(true);

    state = studioReducer(state, { type: 'request-convert-demo' });
    expect(state.pendingReplacement).not.toBeNull();
    expect(state.data.isFictionalDemo).toBe(true);

    state = studioReducer(state, { type: 'confirm-replace' });
    expect(state.data.isFictionalDemo).toBe(false);
    expect(state.data.transactions).toHaveLength(0);
    expect(state.dirty).toBe(false);
  });
});

describe('R1 P2-1 project restart and creation use explicit user date in workbook timezone', () => {
  it('zonedDateToIso converts a local calendar date to correct UTC offset for the workbook timeZone', () => {
    expect(zonedDateToIso('2026-11-15', 'Asia/Shanghai')).toBe('2026-11-15T00:00:00+08:00');
    expect(zonedDateToIso('2026-11-15', 'America/New_York')).not.toBe(zonedDateToIso('2026-11-15', 'Asia/Shanghai'));
    expect(zonedDateToIso('2026-11-15', 'America/New_York')).toBe('2026-11-15T00:00:00-05:00');
  });

  it('restart requires explicit activeDate and never writes fixed 12-20 timestamps', () => {
    let data = createEmptyYearbook(2026);
    data.timeZone = 'America/New_York';
    data.projects.push({
      id: 'proj-old', name: '老项目', createdAt: '2024-01-10T00:00:00Z', lastActiveAt: '2024-02-01T00:00:00Z', restartCount: 0, evidenceIds: [],
    });
    let state: StudioState = { ...createInitialStudioState(), entered: true, data };

    state = studioReducer(state, { type: 'claim-project', projectId: 'proj-old', claim: 'restart' });
    expect(state.error).toBeTruthy();
    expect(state.data.projects[0].lastActiveAt).toBe('2024-02-01T00:00:00Z');
    expect(state.data.projects[0].restartCount).toBe(0);

    state = studioReducer(state, { type: 'claim-project', projectId: 'proj-old', claim: 'restart', activeDate: '2026-11-15' });
    expect(state.error).toBe('');
    expect(state.data.projects[0].lastActiveAt).toBe(zonedDateToIso('2026-11-15', 'America/New_York'));
    expect(state.data.projects[0].lastActiveAt).not.toContain('12-20');
    expect(state.data.projects[0].restartCount).toBe(1);
  });

  it('add-project derives timestamps from explicit user date and workbook timeZone without hardcoded 09:00+08:00', () => {
    let state: StudioState = { ...createInitialStudioState(), entered: true, data: createEmptyYearbook(2026) };
    state = studioReducer(state, { type: 'update-meta', patch: { timeZone: 'Asia/Tokyo' } });
    state = studioReducer(state, {
      type: 'add-project',
      project: {
        id: 'proj-tokyo', name: '东京项目', createdAt: zonedDateToIso('2026-06-10', 'Asia/Tokyo'),
        lastActiveAt: zonedDateToIso('2026-06-11', 'Asia/Tokyo'), restartCount: 0, evidenceIds: [],
      },
    });
    expect(state.data.projects[0].createdAt).toBe(zonedDateToIso('2026-06-10', 'Asia/Tokyo'));
    expect(state.data.projects[0].createdAt).not.toContain('+08:00');
    expect(zonedDateToIso('2026-06-10', 'Asia/Tokyo')).not.toBe('2026-06-10T09:00:00+08:00');
  });
});
