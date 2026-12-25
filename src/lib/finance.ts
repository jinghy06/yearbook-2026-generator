import type { Transaction, TransactionKind } from '../types/yearbook';

export type FinanceTimeBasis = 'auth' | 'post' | 'experience';

const NON_CONSUMPTION_KINDS: readonly TransactionKind[] = [
  'transfer',
  'credit_card_repayment',
  'investment',
  'deposit',
  'loan_principal',
];

export interface CategoryBreakdown {
  grossCents: number;
  refundCents: number;
  netCents: number;
  count: number;
  evidenceIds: string[];
}

export interface FinanceMetrics {
  year: number;
  currency: string;
  timeBasis: FinanceTimeBasis;
  totalInScopeCount: number;
  currencyExcludedCount: number;
  grossPurchaseCents: number;
  feeCents: number;
  refundCents: number;
  netConsumptionCents: number;
  incomeCents: number;
  excludedMoneyMovementCents: number;
  excludedByKindCents: Partial<Record<TransactionKind, number>>;
  cashWithdrawalCents: number;
  cashWithdrawalLabel: string;
  unknownSourceCents: number;
  byCategory: Record<string, CategoryBreakdown>;
  monthly: Record<number, { netConsumptionCents: number; categoryTotals: Record<string, number> }>;
  nonEssential: {
    totalCents: number;
    count: number;
    first?: {
      id: string;
      ts: string;
      amountCents: number;
      category: string;
      merchant: string;
      evidenceIds: string[];
    };
  };
  refunds: {
    matched: Array<{ refundId: string; originalId: string; category: string; amountCents: number }>;
    unmatchedIds: string[];
  };
  transfers: {
    pairedGroupIds: string[];
    unpairedIds: string[];
    pairIssues: Array<{ pairId: string; legIds: string[]; reasons: string[] }>;
  };
  pendingReview: {
    unpairedRefundIds: string[];
    unpairedTransferIds: string[];
    unknownSourceIds: string[];
  };
  evidenceIds: string[];
}

export function transactionTime(tx: Transaction, basis: FinanceTimeBasis): string {
  if (basis === 'post') return tx.tsPost ?? tx.tsAuth;
  if (basis === 'experience') return tx.experienceStart ?? tx.tsAuth;
  return tx.tsAuth;
}

const formatterCache = new Map<string, Intl.DateTimeFormat>();

export function getZonedDateParts(iso: string, timeZone: string): { year: number; month: number; day: number; hour: number; minute: number; weekday: string } {
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
    const [year, month, day] = iso.split('-').map(Number);
    return { year, month, day, hour: 0, minute: 0, weekday: '' };
  }
  let formatter = formatterCache.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
      weekday: 'short',
    });
    formatterCache.set(timeZone, formatter);
  }
  const parts = Object.fromEntries(formatter.formatToParts(new Date(iso)).map((p) => [p.type, p.value]));
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour),
    minute: Number(parts.minute),
    weekday: parts.weekday,
  };
}

function assertCents(value: number, id: string): void {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new Error(`交易 ${id} 的 amountCents 必须是非负安全整数（分）`);
  }
}

export function computeFinanceMetrics(
  transactions: readonly Transaction[],
  options: { year?: number; timeBasis?: FinanceTimeBasis; currency?: string } = {},
): FinanceMetrics {
  const year = options.year ?? 2026;
  const timeBasis = options.timeBasis ?? 'auth';
  const currency = options.currency ?? 'CNY';
  const byId = new Map(transactions.map((t) => [t.id, t]));
  for (const t of transactions) assertCents(t.amountCents, t.id);

  const yearMatched = transactions.filter((t) => {
    const selected = transactionTime(t, timeBasis);
    return getZonedDateParts(selected, t.localTz).year === year;
  });
  const currencyExcludedCount = yearMatched.filter((t) => t.currency !== currency).length;
  const scoped = yearMatched.filter((t) => t.currency === currency);

  const byCategory: Record<string, CategoryBreakdown> = {};
  const monthly: FinanceMetrics['monthly'] = {};
  const excludedByKind = new Map<TransactionKind, number>();
  const ensureCategory = (category: string): CategoryBreakdown => {
    if (!byCategory[category]) {
      byCategory[category] = { grossCents: 0, refundCents: 0, netCents: 0, count: 0, evidenceIds: [] };
    }
    return byCategory[category];
  };
  const monthBucket = (m: number) => {
    if (!monthly[m]) monthly[m] = { netConsumptionCents: 0, categoryTotals: {} };
    return monthly[m];
  };

  let grossPurchaseCents = 0;
  let feeCents = 0;
  let refundCents = 0;
  let incomeCents = 0;
  let cashWithdrawalCents = 0;
  let excludedMoneyMovementCents = 0;
  let unknownSourceCents = 0;
  const nonEssentialItems: Transaction[] = [];
  const matchedRefunds: FinanceMetrics['refunds']['matched'] = [];
  const unpairedRefundIds: string[] = [];
  const unknownSourceIds: string[] = [];

  for (const t of scoped) {
    const ts = transactionTime(t, timeBasis);
    const month = getZonedDateParts(ts, t.localTz).month;
    if (t.kind === 'purchase' || t.kind === 'fee') {
      const bucket = ensureCategory(t.category);
      bucket.grossCents += t.amountCents;
      bucket.netCents += t.amountCents;
      bucket.count += 1;
      bucket.evidenceIds.push(...t.evidenceIds);
      grossPurchaseCents += t.amountCents;
      if (t.kind === 'fee') feeCents += t.amountCents;
      const mb = monthBucket(month);
      mb.netConsumptionCents += t.amountCents;
      mb.categoryTotals[t.category] = (mb.categoryTotals[t.category] ?? 0) + t.amountCents;
      if (t.kind === 'purchase' && t.essential === false) nonEssentialItems.push(t);
    } else if (t.kind === 'refund') {
      const original = t.refundOf ? byId.get(t.refundOf) : undefined;
      const isMatched = Boolean(original && (original.kind === 'purchase' || original.kind === 'fee'));
      const category = isMatched && original ? original.category : t.category;
      const bucket = ensureCategory(category);
      bucket.refundCents += t.amountCents;
      bucket.netCents -= t.amountCents;
      bucket.evidenceIds.push(...t.evidenceIds);
      refundCents += t.amountCents;
      const mb = monthBucket(month);
      mb.netConsumptionCents -= t.amountCents;
      mb.categoryTotals[category] = (mb.categoryTotals[category] ?? 0) - t.amountCents;
      if (isMatched && original) {
        matchedRefunds.push({ refundId: t.id, originalId: original.id, category, amountCents: t.amountCents });
      } else {
        unpairedRefundIds.push(t.id);
      }
    } else if (t.kind === 'income') {
      incomeCents += t.amountCents;
    } else if (t.kind === 'cash_withdrawal') {
      cashWithdrawalCents += t.amountCents;
    } else if (NON_CONSUMPTION_KINDS.includes(t.kind)) {
      excludedMoneyMovementCents += t.amountCents;
      excludedByKind.set(t.kind, (excludedByKind.get(t.kind) ?? 0) + t.amountCents);
    }

    if (t.unknownSource || (t.kind === 'purchase' && t.merchant.trim() === '')) {
      unknownSourceCents += t.amountCents;
      unknownSourceIds.push(t.id);
    }
  }

  nonEssentialItems.sort((a, b) => Date.parse(transactionTime(a, timeBasis)) - Date.parse(transactionTime(b, timeBasis)));
  const first = nonEssentialItems[0];
  const explicitTransferGroups = new Map<string, Transaction[]>();
  const ungroupedTransfers: Transaction[][] = [];
  const unpairedTransferIds: string[] = [];
  const pairedGroupIds: string[] = [];
  const pairIssues: FinanceMetrics['transfers']['pairIssues'] = [];
  const idCounts = new Map<string, number>();
  for (const t of yearMatched) idCounts.set(t.id, (idCounts.get(t.id) ?? 0) + 1);

  for (const t of yearMatched) {
    if (t.kind !== 'transfer') continue;
    if (typeof t.transferPairId === 'string' && t.transferPairId.trim().length > 0) {
      const legs = explicitTransferGroups.get(t.transferPairId) ?? [];
      legs.push(t);
      explicitTransferGroups.set(t.transferPairId, legs);
    } else {
      ungroupedTransfers.push([t]);
    }
  }
  const groups: Array<{ pairId: string; hasExplicitPairId: boolean; legs: Transaction[] }> = [
    ...[...explicitTransferGroups.entries()].map(([pairId, legs]) => ({ pairId, hasExplicitPairId: true, legs })),
    ...ungroupedTransfers.map((legs) => ({ pairId: '', hasExplicitPairId: false, legs })),
  ];
  for (const { pairId, hasExplicitPairId, legs } of groups) {
    const reasons: string[] = [];
    if (!hasExplicitPairId) {
      reasons.push('未提供 transferPairId，无法成对核验，转入人工待办');
    } else if (legs.length !== 2) {
      reasons.push(`转账腿数须恰好为 2，当前为 ${legs.length}（缺腿、重复或歧义）`);
    }
    if (new Set(legs.map((t) => t.currency)).size !== 1) reasons.push('转账两腿币种不一致');
    if (new Set(legs.map((t) => t.amountCents)).size !== 1) reasons.push('转账两腿金额不等');
    if (legs.length === 2) {
      const [a, b] = legs;
      if (!a.accountId || !b.accountId || a.accountId === b.accountId) reasons.push('转账两腿须属于不同账户');
      if (!a.counterAccountId || !b.counterAccountId || a.counterAccountId !== b.accountId || b.counterAccountId !== a.accountId) {
        reasons.push('counterAccountId 未与对腿 accountId 互指');
      }
    }
    if (legs.some((t) => (idCounts.get(t.id) ?? 0) > 1) || new Set(legs.map((t) => t.id)).size !== legs.length) {
      reasons.push('存在重复交易 ID 或配对歧义');
    }

    const legIds = [...new Set(legs.map((t) => t.id))];
    if (reasons.length === 0) {
      pairedGroupIds.push(pairId);
    } else {
      pairIssues.push({ pairId, legIds, reasons });
      unpairedTransferIds.push(...legs.map((t) => t.id));
    }
  }
  const uniqueUnpairedTransferIds = [...new Set(unpairedTransferIds)];
  pairedGroupIds.sort();

  const evidenceIds = [...new Set(scoped.flatMap((t) => t.evidenceIds))];
  for (const key of Object.keys(byCategory)) {
    byCategory[key].evidenceIds = [...new Set(byCategory[key].evidenceIds)];
  }

  return {
    year,
    currency,
    timeBasis,
    totalInScopeCount: scoped.length,
    currencyExcludedCount,
    grossPurchaseCents,
    feeCents,
    refundCents,
    netConsumptionCents: grossPurchaseCents - refundCents,
    incomeCents,
    excludedMoneyMovementCents,
    excludedByKindCents: Object.fromEntries(excludedByKind),
    cashWithdrawalCents,
    cashWithdrawalLabel: '现金提取，去向未知',
    unknownSourceCents,
    byCategory,
    monthly,
    nonEssential: {
      totalCents: nonEssentialItems.reduce((sum, t) => sum + t.amountCents, 0),
      count: nonEssentialItems.length,
      ...(first
        ? {
            first: {
              id: first.id,
              ts: transactionTime(first, timeBasis),
              amountCents: first.amountCents,
              category: first.category,
              merchant: first.merchant,
              evidenceIds: first.evidenceIds,
            },
          }
        : {}),
    },
    refunds: {
      matched: matchedRefunds,
      unmatchedIds: unpairedRefundIds,
    },
    transfers: {
      pairedGroupIds,
      unpairedIds: uniqueUnpairedTransferIds,
      pairIssues,
    },
    pendingReview: {
      unpairedRefundIds,
      unpairedTransferIds: uniqueUnpairedTransferIds,
      unknownSourceIds,
    },
    evidenceIds,
  };
}

export function reconcileAccount(input: {
  openingCents: number;
  incomeCents: number;
  expenseCents: number;
  adjustmentCents: number;
  closingCents: number;
}): { expectedClosingCents: number; actualClosingCents: number; differenceCents: number; balanced: boolean } {
  for (const [key, value] of Object.entries(input)) {
    if (!Number.isSafeInteger(value)) throw new Error(`${key} 必须为整数分`);
  }
  const expectedClosingCents = input.openingCents + input.incomeCents - input.expenseCents + input.adjustmentCents;
  const differenceCents = input.closingCents - expectedClosingCents;
  return {
    expectedClosingCents,
    actualClosingCents: input.closingCents,
    differenceCents,
    balanced: differenceCents === 0,
  };
}
