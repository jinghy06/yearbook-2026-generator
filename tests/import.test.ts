import { describe, expect, it } from 'vitest';
import { createEmptyYearbook } from '../src/data/empty';
import { DataImportError } from '../src/lib/errors';
import { parseCsvRecords, parseCsvRows } from '../src/lib/csv';
import {
  importYearbookJson,
  parseAgentEventsCsv,
  parseGitCommitsCsv,
  parseTransactionsCsv,
  validateYearbookData,
  CSV_FORMAT_SPECS,
} from '../src/lib/import';

describe('CSV low-level parser', () => {
  it('handles BOM, CRLF, quoted commas, embedded newlines and escaped quotes', () => {
    const text = '\uFEFFid,note\r\n1,"含,逗号\n和""引号"""\r\n2,plain\r\n';
    const rows = parseCsvRows(text);
    expect(rows).toEqual([
      ['id', 'note'],
      ['1', '含,逗号\n和"引号"'],
      ['2', 'plain'],
    ]);
  });

  it('reports unclosed quotes and inconsistent column counts with row context', () => {
    expect(() => parseCsvRows('id,note\n1,"broken')).toThrow(DataImportError);
    expect(() => parseCsvRows('id,note\n1,"broken')).toThrow(/未闭合引号|第 3 行/);
    expect(() => parseCsvRows('a,b\n1,2,3')).toThrow(/列数/);
  });

  it('maps records to headers and rejects missing required headers', () => {
    const records = parseCsvRecords('id,amount\na,1', ['id', 'amount']);
    expect(records[0]).toMatchObject({ rowNumber: 2, values: { id: 'a', amount: '1' } });
    expect(() => parseCsvRecords('id\na', ['id', 'amount'])).toThrow(/缺少必需列.*amount/);
  });
});

describe('typed CSV importers', () => {
  it('publishes CSV header specs accepted by all three typed importers', () => {
    const txHeader = CSV_FORMAT_SPECS.transactions.headers.join(',');
    const agHeader = CSV_FORMAT_SPECS.agentEvents.headers.join(',');
    const gitHeader = CSV_FORMAT_SPECS.gitCommits.headers.join(',');
    expect(parseTransactionsCsv(txHeader)).toEqual([]);
    expect(parseAgentEventsCsv(agHeader)).toEqual([]);
    expect(parseGitCommitsCsv(gitHeader)).toEqual([]);
    expect(CSV_FORMAT_SPECS.transactions.requiredColumns).toContain('amount');
  });
  it('parses transaction amounts into exact integer cents and preserves links', () => {
    const csv = [
      'id,kind,amount,currency,tsAuth,localTz,merchant,category,accountId,refundOf,evidenceIds,note',
      't1,purchase,19.90,CNY,2026-01-02T08:00:00+08:00,Asia/Shanghai,"咖啡, 店",餐饮,a1,,e1,',
      't2,refund,19.90,CNY,2026-01-03T08:00:00+08:00,Asia/Shanghai,咖啡店,餐饮,a1,t1,e2,"退货, 原路"',
    ].join('\n');
    const txs = parseTransactionsCsv(csv);
    expect(txs[0]).toMatchObject({ id: 't1', amountCents: 1990, merchant: '咖啡, 店', kind: 'purchase' });
    expect(txs[1]).toMatchObject({ kind: 'refund', amountCents: 1990, refundOf: 't1', note: '退货, 原路' });
    expect(Number.isInteger(txs[0].amountCents)).toBe(true);
  });

  it('rejects float cent overflow, invalid timezone-less dates and bad enums with row paths', () => {
    const badAmount = 'id,kind,amount,currency,tsAuth,localTz,category,accountId\nt1,purchase,1.234,CNY,2026-01-02T08:00:00+08:00,Asia/Shanghai,餐饮,a1';
    expect(() => parseTransactionsCsv(badAmount)).toThrow(/rows\[1\]\.amount.*两位小数/);
    const badDate = 'id,kind,amount,currency,tsAuth,localTz,category,accountId\nt1,purchase,1.00,CNY,2026-01-02 08:00,Asia/Shanghai,餐饮,a1';
    expect(() => parseTransactionsCsv(badDate)).toThrow(/时区/);
    const badKind = 'id,kind,amount,currency,tsAuth,localTz,category,accountId\nt1,buy,1.00,CNY,2026-01-02T08:00:00+08:00,Asia/Shanghai,餐饮,a1';
    expect(() => parseTransactionsCsv(badKind)).toThrow(/kind/);
  });

  it('parses agent CSV events including usage and explicit decisions', () => {
    const headers = ['id','kind','sessionId','ts','localTz','sourceTool','promptText','inputKind','isSidechain','outcome','decision','verificationPassed','messageId','requestId','inputTokens','outputTokens','cacheReadInputTokens','cacheCreationInputTokens','apiEquivalentCents','paidCents','evidenceIds'];
    const row = (obj: Record<string, string>) => headers.map((h) => obj[h] ?? '').join(',');
    const csv = [
      headers.join(','),
      row({ id: 'a1', kind: 'prompt', sessionId: 's1', ts: '2026-01-01T09:00:00+08:00', localTz: 'Asia/Shanghai', sourceTool: 'kimi', promptText: '写测试', inputKind: 'human', isSidechain: 'false', evidenceIds: 'e1' }),
      row({ id: 'u1', kind: 'usage', sessionId: 's1', ts: '2026-01-01T09:01:00+08:00', localTz: 'Asia/Shanghai', sourceTool: 'kimi', messageId: 'm1', requestId: 'r1', inputTokens: '100', outputTokens: '50', cacheReadInputTokens: '20', cacheCreationInputTokens: '10', apiEquivalentCents: '15', evidenceIds: 'e2' }),
      row({ id: 'p1', kind: 'permission_decision', sessionId: 's1', ts: '2026-01-01T09:02:00+08:00', localTz: 'Asia/Shanghai', sourceTool: 'kimi', decision: 'allow', evidenceIds: 'e3' }),
    ].join('\n');
    const events = parseAgentEventsCsv(csv);
    expect(events[0]).toMatchObject({ promptText: '写测试', inputKind: 'human', isSidechain: false });
    expect(events[1].usage).toEqual({
      inputTokens: 100,
      outputTokens: 50,
      cacheReadInputTokens: 20,
      cacheCreationInputTokens: 10,
    });
    expect(events[1]).toMatchObject({ apiEquivalentCents: 15 });
    expect(events[2]).toMatchObject({ decision: 'allow' });
  });

  it('parses git CSV filesJson, parents and trailers, and rejects malformed JSON', () => {
    const csv = [
      'sha,repoId,authorName,authorEmail,authorLogin,authorTs,committerTs,parents,message,trailers,isFork,filesJson,evidenceIds',
      'abc123,r1,张三,me@example.com,me,2026-01-02T10:00:00+08:00,2026-01-02T10:00:00+08:00,,fix,"Co-authored-by: Agent <a@b>",false,"[{""path"":""src/a.ts"",""added"":12,""deleted"":3}]",e9',
    ].join('\n');
    const commits = parseGitCommitsCsv(csv);
    expect(commits[0]).toMatchObject({ sha: 'abc123', authorLogin: 'me', files: [{ path: 'src/a.ts', added: 12, deleted: 3 }] });
    expect(commits[0].trailers).toEqual(['Co-authored-by: Agent <a@b>']);

    const bad = csv.replace('[{""path"":""src/a.ts"",""added"":12,""deleted"":3}]', '{bad');
    expect(() => parseGitCommitsCsv(bad)).toThrow(/filesJson/);
  });
});

describe('JSON project import validation', () => {
  it('round-trips an empty yearbook and rejects wrong schemaVersion, floats and duplicate ids', () => {
    const empty = createEmptyYearbook(2026);
    expect(importYearbookJson(JSON.stringify(empty))).toEqual(empty);

    const wrongVersion = { ...empty, schemaVersion: 2 };
    const r1 = validateYearbookData(wrongVersion);
    expect(r1.ok).toBe(false);
    if (!r1.ok) expect(r1.issues.some((i) => i.path === 'schemaVersion')).toBe(true);

    const floatMoney = structuredClone(empty);
    floatMoney.transactions.push({
      id: 't1', kind: 'purchase', amountCents: 12.5, currency: 'CNY', tsAuth: '2026-01-01T00:00:00+08:00',
      localTz: 'Asia/Shanghai', merchant: 'x', category: '餐饮', accountId: 'a', evidenceIds: [],
    });
    expect(validateYearbookData(floatMoney).ok).toBe(false);

    const dup = structuredClone(empty);
    dup.transactions.push(
      { id: 't1', kind: 'purchase', amountCents: 100, currency: 'CNY', tsAuth: '2026-01-01T00:00:00+08:00', localTz: 'Asia/Shanghai', merchant: 'x', category: '餐饮', accountId: 'a', evidenceIds: [] },
      { id: 't1', kind: 'purchase', amountCents: 200, currency: 'CNY', tsAuth: '2026-01-01T00:00:00+08:00', localTz: 'Asia/Shanghai', merchant: 'x', category: '餐饮', accountId: 'a', evidenceIds: [] },
    );
    const rd = validateYearbookData(dup);
    expect(rd.ok).toBe(false);
    if (!rd.ok) expect(rd.issues.some((i) => i.message.includes('重复'))).toBe(true);
  });

  it('wraps invalid JSON syntax in DataImportError with actionable Chinese message', () => {
    expect(() => importYearbookJson('{not json')).toThrow(DataImportError);
    expect(() => importYearbookJson('{not json')).toThrow(/JSON 语法错误/);
  });
});
