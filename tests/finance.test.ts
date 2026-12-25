import { describe, expect, it } from 'vitest';
import type { Transaction, TransactionKind } from '../src/types/yearbook';
import { computeFinanceMetrics, reconcileAccount } from '../src/lib/finance';

function tx(id: string, kind: TransactionKind, amountCents: number, extra: Partial<Transaction> = {}): Transaction {
  return {
    id,
    kind,
    amountCents,
    currency: 'CNY',
    tsAuth: '2026-03-10T12:00:00+08:00',
    localTz: 'Asia/Shanghai',
    merchant: '示例商户',
    category: '餐饮',
    accountId: 'card-a',
    evidenceIds: [`ev-${id}`],
    ...extra,
  };
}

describe('finance metrics (integer cents, explicit semantics)', () => {
  it('excludes transfers, repayments, investments and principal from daily consumption', () => {
    const result = computeFinanceMetrics([
      tx('p1', 'purchase', 10000, { category: '餐饮' }),
      tx('fee1', 'fee', 1500, { category: '手续费' }),
      tx('tr1', 'transfer', 500000, { transferPairId: 'pair-1', accountId: 'bank-a', counterAccountId: 'bank-b' }),
      tx('tr2', 'transfer', 500000, { transferPairId: 'pair-1', accountId: 'bank-b', counterAccountId: 'bank-a' }),
      tx('repay', 'credit_card_repayment', 200000),
      tx('invest', 'investment', 800000),
      tx('dep', 'deposit', 100000),
      tx('loan', 'loan_principal', 300000),
      tx('income', 'income', 1200000),
    ], { year: 2026 });

    expect(result.grossPurchaseCents).toBe(11500);
    expect(result.netConsumptionCents).toBe(11500);
    expect(result.excludedMoneyMovementCents).toBe(500000 + 500000 + 200000 + 800000 + 100000 + 300000);
    expect(result.transfers.unpairedIds).toEqual([]);
    expect(result.evidenceIds).not.toContain(undefined);
    expect(result.evidenceIds).toContain('ev-p1');
  });

  it('pairs cash refunds back to the original category and lists unmatched refunds explicitly', () => {
    const result = computeFinanceMetrics([
      tx('buy-a', 'purchase', 20000, { category: '数码', tsAuth: '2026-02-01T10:00:00+08:00' }),
      tx('refund-a', 'refund', 8000, { category: '其他', refundOf: 'buy-a', tsAuth: '2026-02-05T10:00:00+08:00' }),
      tx('refund-lost', 'refund', 3000, { category: '服饰', tsAuth: '2026-02-06T10:00:00+08:00' }),
    ], { year: 2026 });

    expect(result.grossPurchaseCents).toBe(20000);
    expect(result.refundCents).toBe(11000);
    expect(result.netConsumptionCents).toBe(9000);
    expect(result.byCategory['数码']).toMatchObject({ grossCents: 20000, refundCents: 8000, netCents: 12000 });
    expect(result.byCategory['其他']?.netCents ?? 0).toBe(0);
    expect(result.byCategory['服饰']).toMatchObject({ refundCents: 3000, netCents: -3000 });
    expect(result.refunds.matched).toEqual([{ refundId: 'refund-a', originalId: 'buy-a', category: '数码', amountCents: 8000 }]);
    expect(result.pendingReview.unpairedRefundIds).toEqual(['refund-lost']);
  });

  it('keeps ATM cash withdrawals and unknown sources unknown instead of inventing categories', () => {
    const result = computeFinanceMetrics([
      tx('atm', 'cash_withdrawal', 50000, { merchant: 'ATM', category: '取现' }),
      tx('mystery', 'purchase', 6600, { merchant: '', unknownSource: true, category: '未分类' }),
      tx('ok', 'purchase', 1200, { essential: true, category: '公交' }),
    ], { year: 2026 });

    expect(result.cashWithdrawalCents).toBe(50000);
    expect(result.cashWithdrawalLabel).toBe('现金提取，去向未知');
    expect(result.netConsumptionCents).toBe(6600 + 1200);
    expect(result.pendingReview.unknownSourceIds).toEqual(['mystery']);
    expect(result.nonEssential.count).toBe(0);
  });

  it('distinguishes auth, posting and experience timestamps across month/year boundaries', () => {
    const annualPass = tx('pass', 'purchase', 36500, {
      category: '健身年卡',
      essential: false,
      tsAuth: '2025-12-30T23:00:00+08:00',
      tsPost: '2026-01-02T02:00:00+08:00',
      experienceStart: '2026-03-01T00:00:00+08:00',
    });
    expect(computeFinanceMetrics([annualPass], { year: 2026, timeBasis: 'auth' }).totalInScopeCount).toBe(0);
    expect(computeFinanceMetrics([annualPass], { year: 2026, timeBasis: 'post' }).totalInScopeCount).toBe(1);
    const exp = computeFinanceMetrics([annualPass], { year: 2026, timeBasis: 'experience' });
    expect(exp.monthly[3]?.netConsumptionCents).toBe(36500);
    expect(exp.monthly[1]?.netConsumptionCents ?? 0).toBe(0);

    const firstNonEssential = computeFinanceMetrics([
      tx('essential-first', 'purchase', 3000, { essential: true, tsAuth: '2026-01-01T07:00:00+08:00' }),
      tx('ne-unknown', 'purchase', 4000, { tsAuth: '2026-01-01T08:00:00+08:00' }),
      tx('ne-first', 'purchase', 5800, { essential: false, merchant: 'live-house', category: '演出', tsAuth: '2026-01-05T20:00:00+08:00' }),
    ], { year: 2026 }).nonEssential.first;
    expect(firstNonEssential?.id).toBe('ne-first');
  });

  it('pairs only exact two-leg equal-currency equal-amount cross-account mutual transfers', () => {
    const leg = (id: string, pairId: string, amountCents: number, accountId: string, counterAccountId: string, currency = 'CNY') =>
      tx(id, 'transfer', amountCents, { transferPairId: pairId, accountId, counterAccountId, currency });

    const valid = computeFinanceMetrics([
      leg('v1', 'ok-pair', 10000, 'A', 'B'),
      leg('v2', 'ok-pair', 10000, 'B', 'A'),
    ], { year: 2026 });
    expect(valid.transfers.pairedGroupIds).toEqual(['ok-pair']);
    expect(valid.transfers.unpairedIds).toEqual([]);

    const badGroups = [
      ...[leg('u1', 'unequal', 10000, 'A', 'B'), leg('u2', 'unequal', 20000, 'B', 'A')],
      ...[leg('s1', 'same-acct', 5000, 'A', 'A'), leg('s2', 'same-acct', 5000, 'A', 'A')],
      ...[leg('n1', 'no-mutual', 5000, 'A', 'B'), leg('n2', 'no-mutual', 5000, 'B', 'C')],
      ...[leg('c1', 'diff-currency', 5000, 'A', 'B', 'CNY'), leg('c2', 'diff-currency', 5000, 'B', 'A', 'USD')],
      ...[leg('t1', 'three-legs', 5000, 'A', 'B'), leg('t2', 'three-legs', 5000, 'B', 'A'), leg('t3', 'three-legs', 5000, 'B', 'A')],
      ...[leg('d1', 'dup-a', 7000, 'A', 'B'), leg('d1', 'dup-b', 7000, 'A', 'B'), leg('d3', 'dup-b', 7000, 'B', 'A')],
    ];
    const result = computeFinanceMetrics(badGroups, { year: 2026 });
    expect(result.transfers.pairedGroupIds).toEqual([]);
    for (const id of ['u1','u2','s1','s2','n1','n2','t1','t2','t3']) {
      expect(result.transfers.unpairedIds).toContain(id);
    }
    expect(result.pendingReview.unpairedTransferIds).toEqual(expect.arrayContaining(['u1', 'u2']));
    expect(result.transfers.pairIssues.length).toBeGreaterThanOrEqual(5);
    for (const issue of result.transfers.pairIssues) {
      expect(issue.reasons.length).toBeGreaterThan(0);
    }
  });

  it('never collides user transferPairId strings with internal missing-pair bookkeeping', () => {
    const leg = (id: string, pairId: string | undefined, accountId: string, counterAccountId: string) =>
      tx(id, 'transfer', 8800, {
        accountId, counterAccountId,
        ...(pairId !== undefined ? { transferPairId: pairId } : {}),
      });

    const prefixed = computeFinanceMetrics([
      leg('p1', '__single_user_supplied', 'A', 'B'),
      leg('p2', '__single_user_supplied', 'B', 'A'),
    ], { year: 2026 });
    expect(prefixed.transfers.pairedGroupIds).toEqual(['__single_user_supplied']);
    expect(prefixed.transfers.unpairedIds).toEqual([]);
    expect(prefixed.transfers.pairIssues).toEqual([]);

    const collision = computeFinanceMetrics([
      leg('c1', '__single_loose', 'A', 'B'),
      leg('c2', '__single_loose', 'B', 'A'),
      leg('loose', undefined, 'C', 'D'),
    ], { year: 2026 });
    expect(collision.transfers.pairedGroupIds).toEqual(['__single_loose']);
    expect(collision.transfers.unpairedIds).toEqual(['loose']);
    expect(collision.transfers.pairIssues).toHaveLength(1);
    expect(collision.transfers.pairIssues[0]).toMatchObject({ legIds: ['loose'] });
    expect(collision.transfers.pairIssues[0].reasons.join(' ')).not.toContain('当前为 2');
  });

  it('flags unpaired one-leg transfers for manual review and never treats currency mismatch as CNY', () => {
    const result = computeFinanceMetrics([
      tx('one-leg', 'transfer', 10000, { transferPairId: 'pair-x' }),
      tx('usd', 'purchase', 2000, { currency: 'USD' }),
      tx('cny', 'purchase', 500, { currency: 'CNY' }),
    ], { year: 2026, currency: 'CNY' });
    expect(result.transfers.unpairedIds).toEqual(['one-leg']);
    expect(result.grossPurchaseCents).toBe(500);
    expect(result.currencyExcludedCount).toBe(1);
  });

  it('reconciles account opening + income - expense + adjustment = closing in cents', () => {
    expect(reconcileAccount({ openingCents: 100000, incomeCents: 50000, expenseCents: 30000, adjustmentCents: -500, closingCents: 119500 }))
      .toEqual({ expectedClosingCents: 119500, actualClosingCents: 119500, differenceCents: 0, balanced: true });
    expect(reconcileAccount({ openingCents: 100000, incomeCents: 0, expenseCents: 30000, adjustmentCents: 0, closingCents: 80000 }).balanced).toBe(false);
  });
});
