import type {
  AgentEvent,
  CrossSourceLink,
  Evidence,
  ExerciseSession,
  GitCommit,
  LearningActivity,
  LinkMethod,
  LinkStatus,
  Project,
  Transaction,
  Trip,
  YearbookData,
} from '../types/yearbook';
import { createEmptyYearbook } from './empty';

export const FICTIONAL_DEMO_NOTICE =
  '虚构演示数据：以下金额、商户、对话、提交、项目、记忆、运动、旅行与学习记录均由程序生成，仅用于演示卡片结构与口径，绝非任何真实个人的经历或事实。';

function iso(month: number, day: number, hour: number, minute = 0): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `2026-${pad(month)}-${pad(day)}T${pad(hour)}:${pad(minute)}:00+08:00`;
}

export function createFictionalSampleYearbook(now = '2026-12-31T20:00:00+08:00'): YearbookData {
  const data = createEmptyYearbook(2026, now);
  data.datasetId = 'demo-fictional-2026';
  data.title = '2026 年度agent报告（虚构演示）';
  data.isFictionalDemo = true;
  data.demoNotice = FICTIONAL_DEMO_NOTICE;
  data.settings = {
    ...data.settings,
    humanLogins: ['demo-author'],
    humanEmails: ['demo@example.invalid'],
    agentLogins: ['demo-cloud-agent'],
    botLogins: ['dependabot[bot]', 'renovate[bot]', 'github-actions[bot]'],
  };

  data.sources = data.sources.map((s) => ({
    ...s,
    connected: s.kind !== 'github_api',
    coverageStart: s.kind === 'github_api' ? undefined : '2026-01-01',
    coverageEnd: s.kind === 'github_api' ? undefined : '2026-12-31',
    notes:
      s.kind === 'github_api'
        ? '虚构演示刻意保留未接入来源，用于展示背面缺口说明'
        : '虚构样本覆盖区间（非真实账单或仓库快照）',
  }));

  const evidenceMap = new Map<string, Evidence>();
  const addEvidence = (id: string, source: Evidence['source'], locator: string) => {
    if (!evidenceMap.has(id)) {
      evidenceMap.set(id, {
        id,
        source,
        locator,
        parserVersion: 'fictional-fixture/1.0.0',
        capturedAt: now,
      });
    }
  };
  const ev = (id: string, source: Evidence['source'], tag: string) => {
    addEvidence(`ev-${id}`, source, `fictional-demo://${tag}/${id}`);
    return [`ev-${id}`];
  };

  const transactions: Transaction[] = [];
  const addTx = (t: Transaction) => {
    transactions.push(t);
  };

  for (let m = 1; m <= 12; m += 1) {
    const baseHour = m <= 6 ? 8 : 9;
    [2, 12, 22].forEach((day, idx) => {
      const id = `tx-coffee-${m}-${idx}`;
      addTx({
        id,
        kind: 'purchase',
        amountCents: 1800 + ((m * 7 + idx * 13) % 14) * 100,
        currency: 'CNY',
        tsAuth: iso(m, day, baseHour, idx === 0 ? 10 : idx === 1 ? 25 : 40),
        tsPost: iso(m, day, baseHour + 2, 5),
        localTz: 'Asia/Shanghai',
        merchant: idx === 2 && m % 4 === 0 ? '街角另一间咖啡铺（虚构）' : '晨光咖啡（虚构）',
        category: '咖啡与茶饮',
        city: m <= 4 ? '上海' : m <= 8 ? '杭州' : '苏州',
        essential: false,
        accountId: 'demo-alipay',
        evidenceIds: ev(id, 'bill', 'bill'),
      });
    });
    const gId = `tx-grocery-${m}`;
    addTx({
      id: gId,
      kind: 'purchase',
      amountCents: 18000 + m * 230,
      currency: 'CNY',
      tsAuth: iso(m, 6, 18, 20),
      localTz: 'Asia/Shanghai',
      merchant: '邻里商超（虚构）',
      category: '日常食品',
      city: m <= 4 ? '上海' : m <= 8 ? '杭州' : '苏州',
      essential: true,
      accountId: 'demo-wechat',
      evidenceIds: ev(gId, 'bill', 'bill'),
    });

    const repayId = `tx-repay-${m}`;
    addTx({
      id: repayId,
      kind: 'credit_card_repayment',
      amountCents: 210000 + m * 3500,
      currency: 'CNY',
      tsAuth: iso(m, 9, 9),
      localTz: 'Asia/Shanghai',
      merchant: '信用卡还款（虚构）',
      category: '还款',
      accountId: 'demo-bank',
      evidenceIds: ev(repayId, 'bill', 'bill'),
    });

    if (m % 2 === 0) {
      for (const leg of [0, 1] as const) {
        const tId = `tx-transfer-${m}-${leg}`;
        addTx({
          id: tId,
          kind: 'transfer',
          amountCents: 150000 + m * 1000,
          currency: 'CNY',
          tsAuth: iso(m, 15, 11, leg * 3),
          localTz: 'Asia/Shanghai',
          merchant: leg === 0 ? '储蓄卡转出（虚构）' : '电子钱包转入（虚构）',
          category: '内部转账',
          accountId: leg === 0 ? 'demo-bank' : 'demo-alipay',
          counterAccountId: leg === 0 ? 'demo-alipay' : 'demo-bank',
          transferPairId: `pair-${m}`,
          evidenceIds: ev(tId, 'bill', 'bill'),
        });
      }
    }
  }

  data.subscriptions = [
    {
      id: 'sub-music', name: '演示音乐会员', category: '订阅', currency: 'CNY', startMonth: '2026-01',
      monthlyPriceCents: 1800, priceChanges: [], activeMonths: Array.from({ length: 11 }, (_, i) => `2026-${String(i + 1).padStart(2, '0')}`),
      evidenceIds: [],
    },
    {
      id: 'sub-cloud', name: '演示云盘会员', category: '订阅', currency: 'CNY', startMonth: '2026-01', endMonth: '2026-10',
      monthlyPriceCents: 2500, priceChanges: [{ month: '2026-07', monthlyPriceCents: 3000 }],
      activeMonths: ['2026-01', '2026-02', '2026-03'], evidenceIds: [],
    },
    {
      id: 'sub-note', name: '演示笔记会员', category: '订阅', currency: 'CNY', startMonth: '2026-01', endMonth: '2026-05',
      monthlyPriceCents: 1200, priceChanges: [], activeMonths: [], evidenceIds: [],
    },
  ];

  for (const sub of data.subscriptions) {
    const end = sub.endMonth ? Number(sub.endMonth.slice(5, 7)) : 12;
    for (let m = 1; m <= end; m += 1) {
      const change = [...sub.priceChanges].reverse().find((c) => Number(c.month.slice(5, 7)) <= m);
      const price = change ? change.monthlyPriceCents : sub.monthlyPriceCents;
      const id = `tx-${sub.id}-${m}`;
      const eids = ev(id, 'bill', 'bill');
      sub.evidenceIds.push(...eids);
      addTx({
        id,
        kind: 'purchase',
        amountCents: price,
        currency: 'CNY',
        tsAuth: iso(m, 3, 7, 30),
        localTz: 'Asia/Shanghai',
        merchant: sub.name,
        category: '订阅服务',
        essential: false,
        accountId: 'demo-alipay',
        subscriptionId: sub.id,
        evidenceIds: eids,
      });
    }
  }

  const specialTx: Array<[string, Transaction['kind'], number, string, string, Partial<Transaction>, number, number, string]> = [
    ['tx-keyboard', 'purchase', 129900, '机械键盘（虚构）', '数码配件', { essential: false }, 3, 15, '账单'],
    ['tx-refund-keyboard', 'refund', 129900, '机械键盘退货（虚构）', '退款流水', { refundOf: 'tx-keyboard', orderId: 'ORD-DEMO-88' }, 4, 2, '账单'],
    ['tx-refund-orphan', 'refund', 3900, '历史订单退款（虚构）', '退款流水', {}, 5, 8, '账单'],
    ['tx-atm', 'cash_withdrawal', 50000, 'ATM 取现（虚构）', '取现', {}, 2, 14, '账单'],
    ['tx-unknown', 'purchase', 4600, '', '待确认', { unknownSource: true }, 4, 18, '账单'],
    ['tx-fee-review', 'fee', 1800, '跨行手续费（虚构）', '手续费', { reviewVerdict: '交了学费' }, 6, 11, '账单'],
    ['tx-idle-review', 'purchase', 6800, '低频会员扣款（虚构）', '订阅服务', { reviewVerdict: '说不清', essential: false }, 7, 19, '账单'],
    ['tx-dup-review', 'purchase', 9900, '重复购买配件（虚构）', '日用杂货', { reviewVerdict: '真浪费', essential: false }, 8, 21, '账单'],
    ['tx-umbrella', 'purchase', 12900, '长柄伞（虚构）', '日用杂货', { reviewVerdict: '买了安心' }, 9, 4, '账单'],
    ['tx-api-topup', 'purchase', 10000, '演示模型额度充值', '工具服务', { essential: true }, 3, 20, '账单'],
    ['tx-medical-neutral', 'purchase', 5600, '某市综合医院（虚构敏感词测试）', '医疗健康', { essential: true }, 4, 12, '账单'],
    ['tx-flowers-neutral', 'purchase', 9800, '街角花店（虚构敏感词测试）', '鲜花礼赠', { essential: false }, 10, 2, '账单'],
    ['tx-rent-neutral', 'purchase', 320000, '演示住所月租', '居住', { essential: true }, 7, 1, '账单'],
  ];
  specialTx.forEach(([id, kind, amountCents, merchant, category, extra, m, day, tag]) => {
    addTx({
      id, kind, amountCents, merchant, category,
      currency: 'CNY', tsAuth: iso(m, day, 15, 30), localTz: 'Asia/Shanghai', accountId: 'demo-bank',
      evidenceIds: ev(id, 'bill', tag), ...extra,
    });
  });

  const ordinaryMealId = 'tx-ordinary-noodle-may16';
  addTx({
    id: ordinaryMealId,
    kind: 'purchase',
    amountCents: 3200,
    currency: 'CNY',
    tsAuth: iso(5, 16, 12, 40),
    localTz: 'Asia/Shanghai',
    merchant: '河畔面馆（虚构）',
    category: '餐饮',
    city: '杭州',
    essential: true,
    accountId: 'demo-wechat',
    evidenceIds: ev(ordinaryMealId, 'bill', 'bill'),
  });

  data.durableItems = [
    {
      id: 'item-bike',
      name: '通勤自行车（虚构）',
      events: [
        { kind: 'buy', date: iso(1, 18, 14), costCents: 180000, evidenceIds: ev('dur-bike-buy', 'bill', 'receipt') },
        { kind: 'repair', date: iso(7, 12, 16), costCents: 12000, note: '换刹车线', evidenceIds: ev('dur-bike-repair', 'bill', 'receipt') },
      ],
    },
    {
      id: 'item-camera',
      name: '旧相机（虚构）',
      events: [
        { kind: 'buy', date: iso(2, 20, 13), costCents: 260000, evidenceIds: ev('dur-cam-buy', 'bill', 'receipt') },
        { kind: 'transfer', date: iso(11, 2, 11), note: '转给家属继续使用', evidenceIds: ev('dur-cam-transfer', 'memory', 'note') },
      ],
    },
  ];

  const agentEvents: AgentEvent[] = [];
  const addAgent = (e: AgentEvent) => {
    agentEvents.push(e);
  };
  const at = (baseIso: string, offsetMinutes: number) =>
    toOffsetIso(Date.parse(baseIso) + offsetMinutes * 60000);

  function toOffsetIso(ms: number): string {
    const d = new Date(ms + 8 * 3600000);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}+08:00`;
  }

  for (let m = 1; m <= 12; m += 1) {
    const promptTs = m === 1 ? iso(1, 4, 9, 15) : iso(m, 5, 10, 0);
    const pFirst = `ag-prompt-first-${m}`;
    addAgent({
      id: pFirst, kind: 'prompt', sessionId: `ses-m${m}-fail`, ts: promptTs, localTz: 'Asia/Shanghai', sourceTool: 'demo-cli',
      taskId: `task-${m}-fail`, taskLayer: 'coding', inputKind: 'human', promptText: '演示编码任务：修复表单边界校验（虚构 prompt）',
      evidenceIds: ev(pFirst, 'agent', 'session'),
    });

    for (let k = 1; k <= (m % 3 === 0 ? 7 : 5); k += 1) {
      const tId = `ag-tool-fail-${m}-${k}`;
      addAgent({
        id: tId, kind: 'tool_call', sessionId: `ses-m${m}-fail`, ts: at(promptTs, k * 2), localTz: 'Asia/Shanghai', sourceTool: 'demo-cli',
        taskId: `task-${m}-fail`, taskLayer: 'coding', toolName: k <= 3 && m % 2 === 1 ? 'Bash' : k === 4 ? 'Bash' : 'Edit',
        argsFingerprint: k <= 3 ? (m % 2 === 1 ? 'npm-test-same' : `step-${k}`) : `edit-${k}`,
        outcome: m % 2 === 1 ? (k <= 3 ? 'failure' : 'success') : k === 4 ? 'failure' : 'success',
        durationMs: 90000, permissionMode: 'acceptEdits',
        evidenceIds: ev(tId, 'agent', 'session'),
      });
    }
    const vFail1 = `ag-ver-fail1-${m}`;
    addAgent({
      id: vFail1, kind: 'verification', sessionId: `ses-m${m}-fail`, ts: at(promptTs, 20), localTz: 'Asia/Shanghai', sourceTool: 'demo-cli',
      taskId: `task-${m}-fail`, taskLayer: 'coding', verificationPassed: false, evidenceIds: ev(vFail1, 'agent', 'session'),
    });
    if (m % 3 !== 0) {
      const vPass = `ag-ver-pass-${m}`;
      addAgent({
        id: vPass, kind: 'verification', sessionId: `ses-m${m}-fail`, ts: at(promptTs, 26), localTz: 'Asia/Shanghai', sourceTool: 'demo-cli',
        taskId: `task-${m}-fail`, taskLayer: 'coding', verificationPassed: true, evidenceIds: ev(vPass, 'agent', 'session'),
      });
    }

    const p2Base = iso(m, 18, 14, 0);
    const p2 = `ag-prompt-clean-${m}`;
    addAgent({
      id: p2, kind: 'prompt', sessionId: `ses-m${m}-clean`, ts: p2Base, localTz: 'Asia/Shanghai', sourceTool: 'demo-cli',
      taskId: `task-${m}-clean`, taskLayer: 'coding', inputKind: 'human', promptText: '演示第二个任务：补文档与测试（虚构）',
      evidenceIds: ev(p2, 'agent', 'session'),
    });
    for (let k = 1; k <= 3 + (m % 5); k += 1) {
      const tId = `ag-tool-clean-${m}-${k}`;
      addAgent({
        id: tId, kind: 'tool_call', sessionId: `ses-m${m}-clean`, ts: at(p2Base, k), localTz: 'Asia/Shanghai', sourceTool: 'demo-cli',
        taskId: `task-${m}-clean`, taskLayer: 'coding', toolName: k === 1 ? 'Read' : 'Edit', argsFingerprint: `clean-${m}-${k}`,
        outcome: 'success', durationMs: 45000, evidenceIds: ev(tId, 'agent', 'session'),
      });
    }
    const vClean = `ag-ver-clean-${m}`;
    addAgent({
      id: vClean, kind: 'verification', sessionId: `ses-m${m}-clean`, ts: at(p2Base, 10), localTz: 'Asia/Shanghai', sourceTool: 'demo-cli',
      taskId: `task-${m}-clean`, taskLayer: 'coding', verificationPassed: true, evidenceIds: ev(vClean, 'agent', 'session'),
    });

    for (let d = 0; d < 2; d += 1) {
      const pd = `ag-perm-allow-${m}-${d}`;
      addAgent({
        id: pd, kind: 'permission_decision', sessionId: `ses-m${m}-clean`, ts: at(p2Base, 2 + d * 2), localTz: 'Asia/Shanghai', sourceTool: 'demo-cli',
        decision: 'allow', permissionMode: 'default', evidenceIds: ev(pd, 'agent', 'hook'),
      });
    }
    const pdDeny = `ag-perm-deny-${m}`;
    addAgent({
      id: pdDeny, kind: 'permission_decision', sessionId: `ses-m${m}-fail`, ts: at(promptTs, 12), localTz: 'Asia/Shanghai', sourceTool: 'demo-cli',
      decision: 'deny', permissionMode: 'default', evidenceIds: ev(pdDeny, 'agent', 'hook'),
    });

    const cp = `ag-compact-${m}`;
    addAgent({
      id: cp, kind: 'compact', sessionId: `ses-m${m}-fail`, ts: at(promptTs, 40), localTz: 'Asia/Shanghai', sourceTool: 'demo-cli',
      evidenceIds: ev(cp, 'agent', 'session'),
    });

    const usageBase = m % 3 === 0 ? p2Base : promptTs;
    const u1 = `ag-usage-${m}-a`;
    const u2 = `ag-usage-${m}-b`;
    addAgent({
      id: u1, kind: 'usage', sessionId: `ses-m${m}-clean`, ts: at(usageBase, 15), localTz: 'Asia/Shanghai', sourceTool: 'demo-cli',
      messageId: `msg-${m}`, requestId: `req-${m}`, usage: { inputTokens: 400 + m * 20, outputTokens: 90, cacheReadInputTokens: 120, cacheCreationInputTokens: 30 },
      apiEquivalentCents: 35 + m, evidenceIds: ev(u1, 'agent', 'usage'),
    });
    addAgent({
      id: u2, kind: 'usage', sessionId: `ses-m${m}-clean`, ts: at(usageBase, 16), localTz: 'Asia/Shanghai', sourceTool: 'demo-cli',
      messageId: `msg-${m}`, requestId: `req-${m}`, usage: { inputTokens: 400 + m * 20, outputTokens: 150 + m * 5, cacheReadInputTokens: 120, cacheCreationInputTokens: 30 },
      apiEquivalentCents: 42 + m, evidenceIds: ev(u2, 'agent', 'usage'),
    });

    const paid = `ag-paid-${m}`;
    addAgent({
      id: paid, kind: 'usage', sessionId: `ses-m${m}-clean`, ts: at(usageBase, 50), localTz: 'Asia/Shanghai', sourceTool: 'demo-cli',
      messageId: `paid-msg-${m}`, requestId: `paid-req-${m}`, paidCents: m <= 2 ? 10000 : undefined,
      evidenceIds: ev(paid, 'agent', 'invoice'),
    });

    for (const [suffix, inputKind, sidechain] of [
      ['sys', 'system_reminder', false],
      ['tr', 'tool_result', false],
      ['side', 'human', true],
    ] as const) {
      const noiseId = `ag-noise-${suffix}-${m}`;
      addAgent({
        id: noiseId, kind: 'prompt', sessionId: `ses-m${m}-clean`, ts: at(p2Base, 25), localTz: 'Asia/Shanghai', sourceTool: 'demo-cli',
        inputKind, isSidechain: sidechain, promptText: suffix === 'side' ? '子代理内部提示（虚构）' : undefined,
        evidenceIds: ev(noiseId, 'agent', 'session'),
      });
    }
  }

  const ordinaryPromptTs = iso(5, 16, 15, 10);
  const ordinaryPromptId = 'ag-ordinary-prompt-may16';
  addAgent({
    id: ordinaryPromptId, kind: 'prompt', sessionId: 'ses-may16-ordinary', ts: ordinaryPromptTs, localTz: 'Asia/Shanghai', sourceTool: 'demo-cli',
    taskId: 'task-5-ordinary', taskLayer: 'coding', inputKind: 'human', promptText: '帮我把页面按钮的间距调舒服一点（虚构）',
    evidenceIds: ev(ordinaryPromptId, 'agent', 'session'),
  });
  const ordinaryEditId = 'ag-ordinary-edit-may16';
  addAgent({
    id: ordinaryEditId, kind: 'tool_call', sessionId: 'ses-may16-ordinary', ts: at(ordinaryPromptTs, 14), localTz: 'Asia/Shanghai', sourceTool: 'demo-cli',
    taskId: 'task-5-ordinary', taskLayer: 'coding', toolName: 'Edit', argsFingerprint: 'may16-button-spacing', outcome: 'success', durationMs: 32000,
    evidenceIds: ev(ordinaryEditId, 'agent', 'session'),
  });

  const nightEditId = 'ag-late-edit-2026-12-18';
  addAgent({
    id: nightEditId, kind: 'tool_call', sessionId: 'ses-dec18-late', ts: iso(12, 18, 23, 47), localTz: 'Asia/Shanghai', sourceTool: 'demo-cli',
    taskId: 'task-12-late-edit', taskLayer: 'coding', toolName: 'Edit', argsFingerprint: 'fictional-late-edit-1218', outcome: 'success', durationMs: 38000,
    evidenceIds: ev(nightEditId, 'agent', 'session'),
  });

  const gitCommits: GitCommit[] = [];
  const repoIds = ['repo-alpha', 'repo-beta', 'repo-gamma'];
  for (let m = 1; m <= 12; m += 1) {
    [2, 4, 7, 11, 14, 17, 20, 23, 26, 28].forEach((day, idx) => {
      const sha = `sha-${m}-${idx}-fictional`;
      let authorLogin = 'demo-author';
      let authorName = '演示作者';
      let authorEmail: string | undefined = 'demo@example.invalid';
      if (idx === 5 || idx === 6) {
        authorLogin = 'demo-cloud-agent';
        authorName = 'Demo Cloud Agent';
        authorEmail = 'agent@example.invalid';
      } else if (idx === 8) {
        authorLogin = 'unmapped-contributor';
        authorName = '未映射协作者（虚构）';
        authorEmail = 'other@example.invalid';
      } else if (idx === 9) {
        authorLogin = idx % 2 ? 'dependabot[bot]' : 'github-actions[bot]';
        authorName = authorLogin;
        authorEmail = undefined;
      }
      const isCoauthor = idx === 7;
      const trailers = isCoauthor ? ['Co-authored-by: Demo Cloud Agent <agent@example.invalid>'] : [];
      const files: GitCommit['files'] = [
        { path: `src/module-${m}-${idx}.ts`, added: 20 + ((m + idx) % 30), deleted: 4 + (idx % 5) },
      ];
      if (idx === 4) files.push({ path: `tests/module-${m}.test.ts`, added: 25, deleted: 3 });
      if (idx === 2) files.push({ path: 'package-lock.json', added: 400, deleted: 380 });
      if (idx === 1) files.push({ path: 'dist/app.min.js', added: 800, deleted: 700 });

      gitCommits.push({
        sha,
        repoId: repoIds[idx % repoIds.length],
        isPrivateRepo: idx % 3 === 1,
        authorName,
        authorLogin,
        ...(authorEmail ? { authorEmail } : {}),
        authorTs: iso(m, day, 11 + (idx % 6), 15),
        committerTs: iso(m, day, 11 + (idx % 6), 40),
        parents: ['parent-base'],
        message: idx === 4 ? 'test: 补充边界用例（虚构）' : idx === 3 ? 'refactor: 整理模块结构（虚构）' : `feat: 演示功能 ${m}-${idx}`,
        trailers,
        ...(m === 1 && (idx === 0 || idx === 1) ? { patchId: 'patch-shared-jan' } : {}),
        files,
        ...(authorLogin === 'demo-cloud-agent' || isCoauthor ? { retainedCleanLines: Math.round((20 + ((m + idx) % 30)) * (idx % 2 === 0 ? 0.75 : 0.45)) } : {}),
        evidenceIds: ev(sha, 'git', 'git'),
      });
    });

    const mergeSha = `merge-${m}-fictional`;
    gitCommits.push({
      sha: mergeSha, repoId: 'repo-alpha', authorName: '演示作者', authorLogin: 'demo-author', authorEmail: 'demo@example.invalid',
      authorTs: iso(m, 15, 19), committerTs: iso(m, 15, 19), parents: ['p1', 'p2'], message: 'merge: 合并分支（虚构）', trailers: [],
      files: [{ path: 'src/merged.ts', added: 100, deleted: 20 }], evidenceIds: ev(mergeSha, 'git', 'git'),
    });
  }

  const ordinarySha = 'sha-may16-ordinary-fictional';
  gitCommits.push({
    sha: ordinarySha,
    repoId: 'repo-beta',
    authorName: '演示作者',
    authorLogin: 'demo-author',
    authorEmail: 'demo@example.invalid',
    authorTs: iso(5, 16, 18, 25),
    committerTs: iso(5, 16, 18, 25),
    parents: ['parent-may16'],
    message: 'fix: 调整按钮间距（虚构）',
    trailers: [],
    files: [{ path: 'src/button.css', added: 6, deleted: 3 }],
    evidenceIds: ev(ordinarySha, 'git', 'git'),
  });

  const projects: Project[] = [
    { id: 'proj-newborn', name: '岁末小工具（虚构）', repoId: 'repo-alpha', createdAt: iso(12, 8, 10), lastActiveAt: iso(12, 24, 18), restartCount: 0, evidenceIds: ev('proj-1', 'git', 'project') },
    { id: 'proj-long', name: '长跑笔记库（虚构）', repoId: 'repo-beta', isPrivateRepo: true, createdAt: '2025-04-10T10:00:00+08:00', lastActiveAt: iso(12, 22, 16), restartCount: 0, evidenceIds: ev('proj-2', 'git', 'project') },
    { id: 'proj-restart', name: '回炉插件（虚构）', repoId: 'repo-gamma', createdAt: iso(1, 12, 10), lastActiveAt: iso(12, 10, 15), restartCount: 2, evidenceIds: ev('proj-3', 'git', 'project') },
    { id: 'proj-hibernate', name: '春季园艺记录（虚构）', repoId: 'repo-beta', isPrivateRepo: true, createdAt: iso(2, 3, 9), lastActiveAt: iso(5, 20, 17), manualState: 'hibernating', evidenceIds: ev('proj-4', 'git', 'project') },
    { id: 'proj-laid-down', name: '一次性脚本集（虚构）', repoId: 'repo-alpha', createdAt: iso(1, 5, 9), lastActiveAt: iso(4, 12, 15), endedAt: iso(4, 12, 15), manualState: 'laid_down', notPlanned: true, evidenceIds: ev('proj-5', 'git', 'project') },
    { id: 'proj-progress', name: '工作台草图（虚构）', repoId: 'repo-gamma', createdAt: iso(9, 10, 10), lastActiveAt: iso(12, 20, 20), restartCount: 0, evidenceIds: ev('proj-6', 'git', 'project') },
  ];

  const themes = [
    '钟表与时间', '路上与通勤', '谢谢与善意', '镜子与衣着', '留下的物品', '独处与陪伴',
    '摩擦与抱怨', '注意力与 Agent', '待办与冬眠', '混合情绪', '房间与工作台', '气味、声音与道别',
  ];
  const lifeNotes = [
    '新年第一天没设闹钟，醒来先把窗打开了。',
    '下雨忘带伞，在地铁口多站了十分钟。',
    '',
    '路过花店，给自己带回了一小把洋桔梗。',
    '把用了很久的耳机套换成了新的。',
    '',
    '傍晚绕着小区多走了一圈，风比前阵子凉了一点。',
    '把冰箱里剩下的番茄煮成了一锅汤。',
    '',
    '旧相机送出去之前，擦了一遍镜头盖。',
    '周末下午什么也没安排，晒了会儿太阳。',
    '把窗台上的旧杯子挪到了书桌右手边。',
  ];
  const memories = Array.from({ length: 12 }, (_, i) => {
    const m = i + 1;
    const dark = m === 3 || m === 9;
    const skipped = m === 6;
    const id = `mem-${m}`;
    const eids = dark || skipped ? [] : ev(id, 'memory', 'memory');
    return {
      id,
      month: m,
      dateText: `2026-${String(m).padStart(2, '0')}`,
      datePrecision: 'month' as const,
      text: skipped
        ? ''
        : dark
          ? `第 ${m} 月暗卡：只留给自己看的一句虚构句子，不挂任何证据。`
          : lifeNotes[i],
      linkedIds: dark ? [`dark-private-ref-${m}`] : eids,
      visibility: dark ? ('self' as const) : ('trusted' as const),
      allowEvidenceLink: !dark,
      isDarkCard: dark,
      bystanderConsent: true,
      skipped,
      theme: themes[i],
      caption: skipped ? undefined : dark ? undefined : `虚构示例 caption ${m}`,
    };
  });

  const exerciseSessions: ExerciseSession[] = [
    { id: 'exercise-jan-run', title: '河畔轻松跑（虚构）', type: 'running', date: iso(1, 7, 7, 10), durationMinutes: 36, distanceKm: 5.2, visibility: 'trusted', evidenceIds: ev('exercise-jan-run', 'manual', 'exercise') },
    { id: 'exercise-jan-strength', title: '室内力量训练（虚构）', type: 'strength', date: iso(1, 24, 19), durationMinutes: 45, visibility: 'self', evidenceIds: ev('exercise-jan-strength', 'manual', 'exercise') },
    { id: 'exercise-feb-ride', title: '周末河岸骑行（虚构）', type: 'cycling', date: iso(2, 8, 8, 30), durationMinutes: 70, distanceKm: 22.4, visibility: 'trusted', evidenceIds: ev('exercise-feb-ride', 'manual', 'exercise') },
    { id: 'exercise-mar-run', title: '春日晨跑（虚构）', type: 'running', date: iso(3, 14, 6, 50), durationMinutes: 48, distanceKm: 7.5, visibility: 'public', evidenceIds: ev('exercise-mar-run', 'manual', 'exercise') },
    { id: 'exercise-mar-swim', title: '游泳馆基础训练（虚构）', type: 'swimming', date: iso(3, 29, 18, 40), durationMinutes: 50, distanceKm: 1.6, visibility: 'self', evidenceIds: ev('exercise-mar-swim', 'manual', 'exercise') },
    { id: 'exercise-apr-ride', title: '城市夜骑（虚构）', type: 'cycling', date: iso(4, 11, 20, 10), durationMinutes: 65, distanceKm: 20.8, visibility: 'trusted', evidenceIds: ev('exercise-apr-ride', 'manual', 'exercise') },
    { id: 'exercise-may-hike', title: '郊外步道徒步（虚构）', type: 'hiking', date: iso(5, 3, 9), durationMinutes: 120, distanceKm: 8.6, visibility: 'public', evidenceIds: ev('exercise-may-hike', 'manual', 'exercise') },
    { id: 'exercise-may-run', title: '节奏跑（虚构）', type: 'running', date: iso(5, 23, 7, 20), durationMinutes: 42, distanceKm: 6.8, visibility: 'trusted', evidenceIds: ev('exercise-may-run', 'manual', 'exercise') },
    { id: 'exercise-jun-swim', title: '清晨游泳（虚构）', type: 'swimming', date: iso(6, 14, 7), durationMinutes: 55, distanceKm: 2, visibility: 'self', evidenceIds: ev('exercise-jun-swim', 'manual', 'exercise') },
    { id: 'exercise-jul-ride', title: '环湖骑行（虚构）', type: 'cycling', date: iso(7, 5, 8, 15), durationMinutes: 95, distanceKm: 31.5, visibility: 'public', evidenceIds: ev('exercise-jul-ride', 'manual', 'exercise') },
    { id: 'exercise-aug-hike', title: '山间徒步（虚构）', type: 'hiking', date: iso(8, 9, 8, 30), durationMinutes: 150, distanceKm: 10.2, visibility: 'trusted', evidenceIds: ev('exercise-aug-hike', 'manual', 'exercise') },
    { id: 'exercise-aug-strength', title: '夏末力量训练（虚构）', type: 'strength', date: iso(8, 23, 19, 20), durationMinutes: 50, visibility: 'self', evidenceIds: ev('exercise-aug-strength', 'manual', 'exercise') },
    { id: 'exercise-sep-run', title: '雨后轻松跑（虚构）', type: 'running', date: iso(9, 12, 7, 30), durationMinutes: 38, distanceKm: 5.6, visibility: 'trusted', evidenceIds: ev('exercise-sep-run', 'manual', 'exercise') },
    { id: 'exercise-oct-ride', title: '秋日长距离骑行（虚构）', type: 'cycling', date: iso(10, 18, 8), durationMinutes: 110, distanceKm: 36, visibility: 'public', evidenceIds: ev('exercise-oct-ride', 'manual', 'exercise') },
    { id: 'exercise-nov-swim', title: '冬前游泳训练（虚构）', type: 'swimming', date: iso(11, 8, 18, 30), durationMinutes: 45, distanceKm: 1.4, visibility: 'self', evidenceIds: ev('exercise-nov-swim', 'manual', 'exercise') },
    { id: 'exercise-dec-run', title: '岁末慢跑（虚构）', type: 'running', date: iso(12, 20, 8, 10), durationMinutes: 52, distanceKm: 7.2, visibility: 'trusted', evidenceIds: ev('exercise-dec-run', 'manual', 'exercise') },
  ];

  const trips: Trip[] = [
    { id: 'trip-qingdao', title: '青岛海边慢行（虚构）', destination: '青岛', startDate: '2026-04-03', endDate: '2026-04-06', visibility: 'trusted', evidenceIds: ev('trip-qingdao', 'manual', 'trip') },
    { id: 'trip-dali', title: '大理风物小住（虚构）', destination: '大理', startDate: '2026-06-18', endDate: '2026-06-23', visibility: 'self', evidenceIds: ev('trip-dali', 'manual', 'trip') },
    { id: 'trip-xiamen', title: '厦门岛屿漫步（虚构）', destination: '厦门', startDate: '2026-09-10', endDate: '2026-09-14', visibility: 'public', evidenceIds: ev('trip-xiamen', 'manual', 'trip') },
    { id: 'trip-beijing', title: '北京深秋访古（虚构）', destination: '北京', startDate: '2026-11-05', endDate: '2026-11-08', visibility: 'trusted', evidenceIds: ev('trip-beijing', 'manual', 'trip') },
  ];

  const learningActivities: LearningActivity[] = [
    { id: 'learning-jan-reading', title: '读完《置身事内》（虚构）', type: 'reading', date: iso(1, 17, 21), durationMinutes: 360, status: 'completed', visibility: 'trusted', evidenceIds: ev('learning-jan-reading', 'manual', 'learning') },
    { id: 'learning-feb-course', title: 'TypeScript 类型体操入门（虚构）', type: 'course', date: iso(2, 21, 20), durationMinutes: 480, status: 'completed', visibility: 'self', evidenceIds: ev('learning-feb-course', 'manual', 'learning') },
    { id: 'learning-mar-practice', title: '数据结构刷题练习（虚构）', type: 'practice', date: iso(3, 15, 19, 30), durationMinutes: 300, status: 'completed', visibility: 'trusted', evidenceIds: ev('learning-mar-practice', 'manual', 'learning') },
    { id: 'learning-apr-reading', title: '阅读《设计中的设计》（虚构）', type: 'reading', date: iso(4, 19, 21), durationMinutes: 240, status: 'completed', visibility: 'public', evidenceIds: ev('learning-apr-reading', 'manual', 'learning') },
    { id: 'learning-may-course', title: '数据可视化基础课程（虚构）', type: 'course', date: iso(5, 24, 20), durationMinutes: 540, status: 'completed', visibility: 'trusted', evidenceIds: ev('learning-may-course', 'manual', 'learning') },
    { id: 'learning-jun-practice', title: '英语口语情景练习（虚构）', type: 'practice', date: iso(6, 28, 19), durationMinutes: 180, status: 'in_progress', visibility: 'self', evidenceIds: ev('learning-jun-practice', 'manual', 'learning') },
    { id: 'learning-aug-reading', title: '阅读《纳瓦尔宝典》（虚构）', type: 'reading', date: iso(8, 16, 21), durationMinutes: 300, status: 'completed', visibility: 'trusted', evidenceIds: ev('learning-aug-reading', 'manual', 'learning') },
    { id: 'learning-oct-course', title: '编程算法进阶课程（虚构）', type: 'course', date: iso(10, 11, 20), durationMinutes: 600, status: 'in_progress', visibility: 'self', evidenceIds: ev('learning-oct-course', 'manual', 'learning') },
    { id: 'learning-dec-practice', title: '年度项目复盘写作（虚构）', type: 'practice', date: iso(12, 13, 20, 30), durationMinutes: 150, status: 'completed', visibility: 'trusted', evidenceIds: ev('learning-dec-practice', 'manual', 'learning') },
  ];

  const links: YearbookData['links'] = [];
  const addLink = (id: string, src: string, dst: string, method: LinkMethod, status: LinkStatus, score: number, stage: CrossSourceLink['stage']) => {
    links.push({
      id, src, dst, method, status, triageScore: score, stage,
      evidenceIds: ev(`link-${id}`, 'memory', 'link'),
    });
  };
  addLink('chain1-a', 'sub-cloud', 'cfg-deps-1', 'explicit_id', 'confirmed', 0.92, 'config');
  addLink('chain1-b', 'cfg-deps-1', 'ses-chain-1', 'path', 'confirmed', 0.88, 'session');
  addLink('chain1-c', 'ses-chain-1', 'sha-2-5-fictional', 'explicit_id', 'confirmed', 0.95, 'diff');
  addLink('chain1-d', 'sha-2-5-fictional', 'pr-demo-1', 'manual', 'confirmed', 0.86, 'verification');
  addLink('chain2-a', 'sub-music', 'cfg-audio-2', 'path', 'confirmed', 0.8, 'config');
  addLink('chain2-b', 'cfg-audio-2', 'ses-chain-2', 'time', 'proposed', 0.42, 'session');
  addLink('candidate-time', 'tx-coffee-2-0', 'ag-prompt-clean-2', 'time', 'proposed', 0.2, 'session');
  addLink('candidate-explicit', 'sub-note', 'cfg-note-plugin', 'explicit_id', 'proposed', 0.72, 'config');
  addLink('rejected-link', 'tx-atm', 'repo-secret', 'semantic', 'rejected', 0.4, 'diff');

  const demoCaptions = [
    '一月开门那几天，有三张票根留在了桌上。（虚构示例）',
    '咖啡还是那几杯，只是下半年喝得晚了一点。（虚构示例）',
    '扣款月份和打开月份，原来并不是同一回事。（虚构示例）',
    '几件小东西的去向，比标签更能说明问题。（虚构示例）',
    '交给工具的段落变长了，停下来看的时间也变了。（虚构示例）',
    '失败留下的位置，后来有人把它补上。（虚构示例）',
    '写过的字和最后留下的字，放在同一张纸上。（虚构示例）',
    '六个编号里，有被放下的，也有刚回来的。（虚构示例）',
    '格子里没涂色的日子，同样是日子。（虚构示例）',
    '一条链从订单走到测试，中间几格还是虚线。（虚构示例）',
    '把三天并排摆开，轮廓和单月看起来不同。（虚构示例）',
    '十二个月都留了位置，也允许某几页只对自己打开。（虚构示例）',
  ];

  return {
    ...data,
    evidence: [...evidenceMap.values()],
    transactions,
    agentEvents,
    gitCommits,
    projects,
    memories,
    exerciseSessions,
    trips,
    learningActivities,
    links,
    cardOverrides: demoCaptions.map((userText, i) => ({
      cardId: `card-${String(i + 1).padStart(2, '0')}`,
      userText,
    })),
  };
}
