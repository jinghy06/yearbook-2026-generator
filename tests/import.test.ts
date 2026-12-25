import { describe, expect, it } from 'vitest';
import { createEmptyYearbook } from '../src/data/empty';
import { createFictionalSampleYearbook } from '../src/data/sample';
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

  it('rejects wrong primitive types, missing required keys, bad enums and array element types across schema v1', () => {
    const sample = createFictionalSampleYearbook();
    type Sample = ReturnType<typeof createFictionalSampleYearbook>;
    type Mutator = (d: Sample) => void;
    const cases: Array<[string, Mutator]> = [
      ['tx essential string', (d) => { (d.transactions[0] as unknown as Record<string, unknown>).essential = 'false'; }],
      ['tx unknownSource string', (d) => { (d.transactions.find((t) => t.kind === 'purchase') as unknown as Record<string, unknown>).unknownSource = 'false'; }],
      ['tx missing accountId', (d) => { delete (d.transactions[0] as unknown as Record<string, unknown>).accountId; }],
      ['tx evidenceIds element', (d) => { (d.transactions[0].evidenceIds as unknown[]) = ['ok', 12]; }],
      ['tx reviewVerdict enum', (d) => { (d.transactions[0] as unknown as Record<string, unknown>).reviewVerdict = '后悔'; }],
      ['agent isSidechain string', (d) => { (d.agentEvents.find((e) => e.isSidechain !== undefined) as unknown as Record<string, unknown>).isSidechain = 'false'; }],
      ['agent inputKind enum', (d) => { (d.agentEvents[0] as unknown as Record<string, unknown>).inputKind = 'human_like'; }],
      ['agent verificationPassed string', (d) => { (d.agentEvents.find((e) => e.kind === 'verification') as unknown as Record<string, unknown>).verificationPassed = 'true'; }],
      ['agent outcome enum', (d) => { (d.agentEvents.find((e) => e.kind === 'tool_call') as unknown as Record<string, unknown>).outcome = 'maybe'; }],
      ['agent decision enum', (d) => { (d.agentEvents.find((e) => e.kind === 'permission_decision') as unknown as Record<string, unknown>).decision = 'yes'; }],
      ['agent durationMs float', (d) => { (d.agentEvents.find((e) => e.durationMs !== undefined) as unknown as Record<string, unknown>).durationMs = 1.5; }],
      ['agent usage nested key', (d) => { (d.agentEvents.find((e) => e.usage) as unknown as Record<string, Record<string, unknown>>).usage.inputTokens = '100'; }],
      ['git isFork string', (d) => { (d.gitCommits[0] as unknown as Record<string, unknown>).isFork = 'false'; }],
      ['git isPrivateRepo string', (d) => { (d.gitCommits[0] as unknown as Record<string, unknown>).isPrivateRepo = 'false'; }],
      ['git file lockfile string', (d) => { (d.gitCommits[0].files[0] as unknown as Record<string, unknown>).lockfile = 'false'; }],
      ['git file generated string', (d) => { (d.gitCommits[0].files[0] as unknown as Record<string, unknown>).generated = 'yes'; }],
      ['git file vendor/minified/formattingOnly types', (d) => {
        const f = d.gitCommits[0].files[0] as unknown as Record<string, unknown>;
        f.vendor = 'false'; f.minified = 1; f.formattingOnly = 'no';
      }],
      ['git parents element', (d) => { (d.gitCommits[0].parents as unknown[]) = [123]; }],
      ['git trailers element', (d) => { (d.gitCommits[0].trailers as unknown[]) = [false]; }],
      ['git missing committerTs', (d) => { delete (d.gitCommits[0] as unknown as Record<string, unknown>).committerTs; }],
      ['pr kind enum and evidenceIds', (d) => { (d.gitPullRequests as unknown[]).push({ id: 'pr1', repoId: 'r', authorLogin: 'a', createdTs: '2026-01-01T00:00:00+08:00', state: 'open', kind: 'bogus', evidenceIds: [] }); }],
      ['pr missing id', (d) => { (d.gitPullRequests as unknown[]).push({ repoId: 'r', createdTs: '2026-01-01T00:00:00+08:00', state: 'open', evidenceIds: [] }); }],
      ['subscription priceChange nested', (d) => { (d.subscriptions[0].priceChanges as unknown[]) = [{ month: '2026-13', monthlyPriceCents: '300' }]; }],
      ['subscription activeMonths format', (d) => { (d.subscriptions[0].activeMonths as unknown[]) = ['January']; }],
      ['subscription missing category', (d) => { delete (d.subscriptions[0] as unknown as Record<string, unknown>).category; }],
      ['durable event kind and costCents', (d) => { (d.durableItems[0].events[0] as unknown as Record<string, unknown>).kind = 'lost'; (d.durableItems[0].events[0] as unknown as Record<string, unknown>).costCents = -1; }],
      ['project notPlanned string', (d) => { (d.projects[0] as unknown as Record<string, unknown>).notPlanned = 'false'; }],
      ['project manualState enum', (d) => { (d.projects[0] as unknown as Record<string, unknown>).manualState = 'newborn'; }],
      ['memory isDarkCard string', (d) => { (d.memories[0] as unknown as Record<string, unknown>).isDarkCard = 'false'; }],
      ['memory bystanderConsent string', (d) => { (d.memories[0] as unknown as Record<string, unknown>).bystanderConsent = 'true'; }],
      ['memory visibility enum', (d) => { (d.memories[0] as unknown as Record<string, unknown>).visibility = 'everyone'; }],
      ['link status/method/userShareRatio', (d) => { (d.links[0] as unknown as Record<string, unknown>).status = 'approved'; (d.links[0] as unknown as Record<string, unknown>).userShareRatio = 2; }],
      ['override hidden string', (d) => { (d.cardOverrides[0] as unknown as Record<string, unknown>).hidden = 'false'; }],
      ['source connected string', (d) => { (d.sources[0] as unknown as Record<string, unknown>).connected = 'true'; }],
      ['evidence parserVersion missing', (d) => { delete (d.evidence[0] as unknown as Record<string, unknown>).parserVersion; }],
      ['settings array type', (d) => { (d.settings as unknown as Record<string, unknown>).humanLogins = 'me'; }],
      ['unknown nested field', (d) => { (d.transactions[0] as unknown as Record<string, unknown>).extraField = 1; }],
    ];
    for (const [label, mutate] of cases) {
      const copy = structuredClone(sample);
      mutate(copy as Sample);
      expect(validateYearbookData(copy).ok, label).toBe(false);
      expect(() => importYearbookJson(JSON.stringify(copy)), label).toThrow(DataImportError);
    }
  });

  it('validates boolean flags inside CSV filesJson entries', () => {
    const csv = [
      'sha,repoId,authorName,authorTs,committerTs,filesJson',
      's1,r1,Me,2026-01-01T00:00:00+08:00,2026-01-01T00:00:00+08:00,"[{""path"":""package-lock.json"",""added"":10,""deleted"":2,""lockfile"":""false""}]"',
    ].join('\n');
    expect(() => parseGitCommitsCsv(csv)).toThrow(/lockfile/);
  });

  it('wraps invalid JSON syntax in DataImportError with actionable Chinese message', () => {
    expect(() => importYearbookJson('{not json')).toThrow(DataImportError);
    expect(() => importYearbookJson('{not json')).toThrow(/JSON 语法错误/);
  });

  it('imports legacy JSON without story fields and round-trips optional story fields and city', () => {
    const legacy = createEmptyYearbook(2026);
    legacy.transactions.push({
      id: 't-city', kind: 'purchase', amountCents: 1200, currency: 'CNY',
      tsAuth: '2026-05-01T10:00:00+08:00', localTz: 'Asia/Shanghai', merchant: '面馆', category: '餐饮',
      accountId: 'a1', evidenceIds: [], city: '苏州',
    });
    legacy.memories.push({
      id: 'm-city', month: 5, datePrecision: 'month', text: '去苏州走了走', city: '苏州',
      linkedIds: [], visibility: 'self', allowEvidenceLink: true, bystanderConsent: true,
    });
    expect(importYearbookJson(JSON.stringify(legacy))).toEqual(legacy);

    const next = structuredClone(legacy);
    next.storyPhotos = [{ id: 'p1', src: 'data:image/png;base64,iVBORw0KGgo=', sceneId: 'cover', caption: '窗边' }];
    next.storyOverrides = [{ sceneId: 'night', text: '那晚把窗关上了。' }];
    expect(importYearbookJson(JSON.stringify(next))).toEqual(next);
    expect(next.schemaVersion).toBe(1);

    const csv = [
      'id,kind,amount,currency,tsAuth,localTz,merchant,category,accountId,city',
      't-c,purchase,12.00,CNY,2026-05-01T10:00:00+08:00,Asia/Shanghai,面馆,餐饮,a1,苏州',
    ].join('\n');
    expect(parseTransactionsCsv(csv)[0].city).toBe('苏州');
  });

  it('rejects unsafe story photos, over-limit photos and invalid or duplicate story overrides', () => {
    const base = createEmptyYearbook(2026);
    const badUrls = [
      'https://example.com/a.png',
      'data:image/svg+xml;base64,PHN2Zz4=',
      'data:image/gif;base64,R0lGODdh',
      'data:image/png;base64,',
      'data:image/png;base64,"><script>',
      'javascript:alert(1)',
    ];
    for (const src of badUrls) {
      const d = structuredClone(base);
      d.storyPhotos = [{ id: 'p1', src }];
      const r = validateYearbookData(d);
      expect(r.ok, src).toBe(false);
      if (!r.ok) expect(r.issues.some((i) => i.path.startsWith('storyPhotos'))).toBe(true);
    }

    const tooManyPhotos = structuredClone(base);
    tooManyPhotos.storyPhotos = [1, 2, 3, 4].map((n) => ({ id: `p${n}`, src: 'data:image/png;base64,AAAA' }));
    expect(validateYearbookData(tooManyPhotos).ok).toBe(false);

    const dupPhoto = structuredClone(base);
    dupPhoto.storyPhotos = [
      { id: 'p1', src: 'data:image/png;base64,AAAA' },
      { id: 'p1', src: 'data:image/jpeg;base64,AAAA' },
    ];
    expect(validateYearbookData(dupPhoto).ok).toBe(false);

    const badScenePhoto = structuredClone(base);
    badScenePhoto.storyPhotos = [{ id: 'p1', src: 'data:image/png;base64,AAAA', sceneId: 'bogus' as never }];
    expect(validateYearbookData(badScenePhoto).ok).toBe(false);

    const badOverride = structuredClone(base);
    badOverride.storyOverrides = [{ sceneId: 'not-a-scene' as never, text: 'x' }];
    expect(validateYearbookData(badOverride).ok).toBe(false);

    const dupOverride = structuredClone(base);
    dupOverride.storyOverrides = [
      { sceneId: 'cover', text: '一' },
      { sceneId: 'cover', text: '二' },
    ];
    expect(validateYearbookData(dupOverride).ok).toBe(false);

    const badCity = structuredClone(base);
    (badCity.transactions as unknown[]) = [{
      id: 't1', kind: 'purchase', amountCents: 100, currency: 'CNY', tsAuth: '2026-01-01T00:00:00+08:00',
      localTz: 'Asia/Shanghai', merchant: 'x', category: '餐饮', accountId: 'a', evidenceIds: [], city: 12,
    }];
    expect(validateYearbookData(badCity).ok).toBe(false);
  });
});
