import { describe, expect, it } from 'vitest';
import { createEmptyYearbook } from '../src/data/empty';
import { createFictionalSampleYearbook } from '../src/data/sample';
import { generateStoryCards } from '../src/lib/cards';
import { buildStoryScenes } from '../src/lib/story';
import { STORY_SCENE_KEYS } from '../src/types/yearbook';
import type { AgentEvent, GitCommit, Transaction } from '../src/types/yearbook';

function makeTx(id: string, tsAuth: string, extra: Partial<Transaction> = {}): Transaction {
  return {
    id,
    kind: 'purchase',
    amountCents: 1800,
    currency: 'CNY',
    tsAuth,
    localTz: 'Asia/Shanghai',
    merchant: '楼下咖啡店',
    category: '咖啡与茶饮',
    accountId: 'a1',
    evidenceIds: [`ev-${id}`],
    ...extra,
  };
}

function makeHumanPrompt(id: string, ts: string, extra: Partial<AgentEvent> = {}): AgentEvent {
  return {
    id,
    kind: 'prompt',
    sessionId: `s-${id}`,
    ts,
    localTz: 'Asia/Shanghai',
    sourceTool: 'test-cli',
    inputKind: 'human',
    promptText: '帮我改一下这个函数',
    evidenceIds: [`ev-${id}`],
    ...extra,
  };
}

function makeHumanCommit(sha: string, authorTs: string, extra: Partial<GitCommit> = {}): GitCommit {
  return {
    sha,
    repoId: 'repo-1',
    authorName: '本人',
    authorLogin: 'me',
    authorEmail: 'me@example.invalid',
    authorTs,
    committerTs: authorTs,
    parents: ['p0'],
    message: 'fix: 修一个边界',
    trailers: [],
    files: [{ path: 'src/a.ts', added: 3, deleted: 1 }],
    evidenceIds: [`ev-${sha}`],
    ...extra,
  };
}

function allSceneText(scenes: ReturnType<typeof buildStoryScenes>): string {
  return JSON.stringify(
    scenes.map((s) => ({ ...s, photos: s.photos.map((p) => ({ ...p, src: 'PHOTO_SRC' })) })),
  );
}

describe('buildStoryScenes', () => {
  it('always returns the fixed 12 scenes in order with simple renderable fields', () => {
    const data = createEmptyYearbook(2026);
    data.title = '自定义标题';
    data.cardOverrides.push({ cardId: 'card-02', hidden: true });
    const before = JSON.stringify(data);
    const scenes = buildStoryScenes(data, 'self');

    expect(scenes).toHaveLength(12);
    expect(scenes.map((s) => s.id)).toEqual([...STORY_SCENE_KEYS]);
    expect(scenes.map((s) => s.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(scenes.map((s) => s.indexLabel)).toEqual([
      '01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12',
    ]);
    expect(scenes.map((s) => s.title)).toEqual([
      '封面', '年初', '日常仪式', '那晚', '普通一天', '足迹',
      '物品', 'Agent委托', '翻车救场', '留下与放下', '私人记忆', '署名',
    ]);
    for (const scene of scenes) {
      expect(typeof scene.headline).toBe('string');
      expect(scene.headline.length).toBeLessThan(120);
      expect(scene.lines.length).toBeLessThanOrEqual(3);
      expect(Array.isArray(scene.facts)).toBe(true);
      expect(Array.isArray(scene.photos)).toBe(true);
      expect(scene.photos).toHaveLength(0);
      expect(scene.evidenceIds).toEqual([]);
    }
    expect(JSON.stringify(data)).toBe(before);
  });

  it('reuses real card metrics and concrete dates, merchants, items, projects and memories', () => {
    const data = createFictionalSampleYearbook();
    data.memories.push({
      id: 'mem-extra', month: 12, dateText: '2026-12-20', datePrecision: 'exact',
      text: '把阳台的灯换成了暖黄色。', city: '宁波', linkedIds: [], visibility: 'self',
      allowEvidenceLink: true, bystanderConsent: true,
    });
    const cards = generateStoryCards(data);
    const scenes = buildStoryScenes(data, 'self');
    const card1 = cards.find((c) => c.number === 1)!;
    const card2 = cards.find((c) => c.number === 2)!;

    expect(scenes[1].headline + scenes[1].lines.join('')).toContain(String(card1.metrics.firstNonEssentialDate).slice(0, 10));
    expect(scenes[2].headline + scenes[2].lines.join('')).toContain('咖啡与茶饮');
    expect(String(card2.metrics.medianLocalTime)).toMatch(/\d{2}:\d{2}/);
    expect(allSceneText(scenes)).toContain('晨光咖啡');
    expect(allSceneText(scenes)).toContain('通勤自行车');
    expect(allSceneText(scenes)).toContain('长柄伞');
    expect(scenes[7].headline + scenes[7].facts.map((f) => f.value).join('')).toMatch(/\d/);
    expect(allSceneText(scenes)).toContain('一次性脚本集');
    expect(scenes[10].headline + scenes[10].lines.join('')).toContain('把阳台的灯换成了暖黄色。');
    expect(allSceneText(scenes)).toContain('落款是你');
  });

  it('writes all 12 demo scenes as one short life-like headline plus at most one supplement', () => {
    const scenes = buildStoryScenes(createFictionalSampleYearbook(), 'self');
    expect(scenes[0].headline).toBe('你的2026，藏在一些小事里。');
    for (const scene of scenes) {
      expect(scene.headline.length, `${scene.id} headline`).toBeLessThanOrEqual(64);
      expect(scene.lines.length, `${scene.id} lines`).toBeLessThanOrEqual(1);
      for (const line of scene.lines) expect(line.length).toBeLessThanOrEqual(80);
      expect(scene.facts, `${scene.id} facts`).toEqual([]);
    }
    const copy = scenes.map((s) => `${s.headline} ${s.lines.join(' ')}`).join('\n');
    expect(copy).not.toMatch(/非刚需|明确批准|可验证|人类轮次|连续调用|中位数|锚点|时刻口径|compact|复议|判词|本人|留存测量|样本不够/);
  });

  it('puts a real tool action at 2026-12-18 23:47 and three cities in the explicitly fictional sample', () => {
    const sample = createFictionalSampleYearbook();
    expect(sample.isFictionalDemo).toBe(true);
    expect(sample.demoNotice).toContain('虚构');
    expect(sample.title).toContain('虚构');
    const lateTool = sample.agentEvents.find((e) => e.ts.startsWith('2026-12-18T23:47'));
    expect(lateTool).toMatchObject({ kind: 'tool_call', toolName: 'Edit', outcome: 'success' });
    expect(lateTool?.evidenceIds.length).toBeGreaterThan(0);

    const selfScenes = buildStoryScenes(sample, 'self');
    expect(selfScenes[3].headline).toBe('12月18日，23:47。你还在和Agent改东西。');
    expect(selfScenes[3].status).toBe('ready');

    const footprintText = selfScenes[5].headline + selfScenes[5].lines.join('');
    expect(selfScenes[5].headline).toBe('今年，你去过3个城市。');
    const cities = new Set(
      [...sample.transactions.map((t) => t.city), ...sample.memories.map((m) => m.city)].filter(Boolean),
    );
    expect(cities.size).toBeGreaterThan(1);
    expect(cities.size).toBeLessThanOrEqual(3);
    for (const city of cities) expect(footprintText).toContain(city as string);

    const trustedNight = buildStoryScenes(sample, 'trusted')[3];
    expect(JSON.stringify(trustedNight)).not.toContain('23:47');
    expect(trustedNight.status).toBe('ready');
  });

  it('keeps night actions ahead of later daytime records and still falls back when there are no night records', () => {
    const data = createEmptyYearbook(2026);
    data.agentEvents.push(
      {
        id: 'late-edit', kind: 'tool_call', sessionId: 's-night', ts: '2026-12-18T23:47:00+08:00',
        localTz: 'Asia/Shanghai', sourceTool: 'test-cli', toolName: 'Edit', outcome: 'success', evidenceIds: ['ev-late-edit'],
      },
    );
    data.gitCommits.push(makeHumanCommit('next-day-commit', '2026-12-26T13:15:00+08:00'));
    const night = buildStoryScenes(data, 'self')[3];
    expect(night.headline).toContain('12月18日');
    expect(night.headline).toContain('23:47');
    expect(night.headline).toContain('改东西');
    expect(night.evidenceIds).toContain('ev-late-edit');
  });

  it('picks a non-peak multi-source day with concrete actions instead of peak or purchase-only days', () => {
    const data = createEmptyYearbook(2026);
    for (let i = 0; i < 30; i += 1) {
      data.agentEvents.push(makeHumanPrompt(`peak-p-${i}`, `2026-03-03T10:${String(i).padStart(2, '0')}:00+08:00`));
    }
    for (let i = 0; i < 6; i += 1) {
      data.transactions.push(makeTx(`peak-tx-${i}`, `2026-03-03T11:0${i}:00+08:00`));
    }
    for (let i = 0; i < 5; i += 1) {
      data.transactions.push(makeTx(`sub-only-${i}`, `2026-05-10T${String(8 + i).padStart(2, '0')}:30:00+08:00`, { merchant: '月度订阅', category: '订阅服务' }));
    }
    data.transactions.push(
      makeTx('ordinary-coffee', '2026-04-16T09:12:00+08:00', { merchant: '巷口咖啡', category: '咖啡与茶饮' }),
    );
    data.agentEvents.push(
      makeHumanPrompt('ordinary-p1', '2026-04-16T10:20:00+08:00'),
      makeHumanPrompt('ordinary-p2', '2026-04-16T15:30:00+08:00'),
    );
    data.gitCommits.push(makeHumanCommit('ordinary-c1', '2026-04-16T17:45:00+08:00'));

    const ordinary = buildStoryScenes(data, 'self')[4];
    expect(ordinary.headline).toContain('4月16日');
    expect(ordinary.headline).not.toContain('3月3日');
    expect(ordinary.headline).not.toContain('5月10日');
    expect(ordinary.headline + ordinary.lines.join('')).toContain('巷口咖啡');
    expect(ordinary.headline + ordinary.lines.join('')).toMatch(/Agent/);
    expect(ordinary.headline + ordinary.lines.join('')).toMatch(/提交|代码/);
    expect(ordinary.headline).not.toMatch(/笔日常开销|0 次|0 个/);
    expect(ordinary.lines.length).toBeLessThanOrEqual(1);

    const publicOrdinary = buildStoryScenes(data, 'public')[4];
    expect(JSON.stringify(publicOrdinary)).not.toContain('巷口咖啡');
    expect(JSON.stringify(publicOrdinary)).not.toContain('4月16日');
  });

  it('leaves ordinary day briefly blank when no multi-source ordinary record exists and hides sensitive days', () => {
    const sparse = createEmptyYearbook(2026);
    sparse.transactions.push(makeTx('only-sub', '2026-01-03T07:30:00+08:00', { merchant: '演示音乐会员', category: '订阅服务' }));
    const sparseDay = buildStoryScenes(sparse, 'self')[4];
    expect(sparseDay.status).not.toBe('ready');
    expect(sparseDay.lines.length).toBeLessThanOrEqual(1);
    expect(sparseDay.headline.length).toBeLessThanOrEqual(32);

    const sensitive = createEmptyYearbook(2026);
    sensitive.transactions.push(
      makeTx('hospital', '2026-06-12T09:00:00+08:00', { merchant: '某市医院', category: '医疗健康' }),
      makeTx('safe-after-hospital', '2026-06-12T12:00:00+08:00', { merchant: '医院食堂', category: '餐饮' }),
    );
    sensitive.agentEvents.push(makeHumanPrompt('hospital-prompt', '2026-06-12T15:00:00+08:00'));
    const sensitiveDay = buildStoryScenes(sensitive, 'self')[4];
    expect(JSON.stringify(sensitiveDay)).not.toContain('医院');
    expect(sensitiveDay.status).not.toBe('ready');

    const sampleDay = buildStoryScenes(createFictionalSampleYearbook(), 'self')[4];
    expect(sampleDay.headline + sampleDay.lines.join('')).not.toContain('0 次和 Agent');
    expect(sampleDay.headline + sampleDay.lines.join('')).not.toMatch(/\d+ 笔日常开销/);
  });

  it('picks the latest real human action in the year and only states busy at a proven night timestamp', () => {
    const data = createEmptyYearbook(2026);
    data.settings.humanLogins = ['me'];
    data.settings.humanEmails = ['me@example.invalid'];
    data.transactions.push(
      makeTx('late-shop', '2026-11-03T23:42:00+08:00', { merchant: '24小时便利店', category: '日用杂货' }),
      makeTx('later-refund', '2026-12-30T02:10:00+08:00', { kind: 'refund', merchant: '退款店' }),
      makeTx('later-transfer', '2026-12-31T01:10:00+08:00', { kind: 'transfer', merchant: '内部转账' }),
      makeTx('later-hospital', '2026-12-31T03:10:00+08:00', { merchant: '某医院', category: '医疗健康' }),
      makeTx('next-year', '2027-01-01T04:00:00+08:00', { merchant: '跨年店' }),
    );
    data.agentEvents.push(
      makeHumanPrompt('late-prompt', '2026-11-03T23:50:00+08:00'),
      makeHumanPrompt('sys-noise', '2026-12-31T04:50:00+08:00', { inputKind: 'system_reminder' }),
      makeHumanPrompt('side-noise', '2026-12-31T04:55:00+08:00', { isSidechain: true }),
    );
    data.gitCommits.push(makeHumanCommit('commit-bot', '2026-12-31T05:00:00+08:00', { authorLogin: 'dependabot[bot]' }));

    const night = buildStoryScenes(data, 'self')[3];
    expect(night.headline).toContain('23:50');
    expect(night.headline).toContain('11月3日');
    expect(night.headline).toMatch(/还在|记录/);
    expect(JSON.stringify(night)).not.toContain('24小时便利店');
    expect(JSON.stringify(night)).not.toMatch(/还没睡|失眠|熬夜|04:5\d|02:10/);

    data.agentEvents.push(makeHumanPrompt('latest-prompt', '2026-12-20T00:18:00+08:00'));
    const night2 = buildStoryScenes(data, 'self')[3];
    expect(night2.headline).toContain('00:18');
    expect(night2.headline).toContain('Agent');
  });

  it('uses a quiet placeholder when there is no night record or the latest action is daytime', () => {
    const empty = createEmptyYearbook(2026);
    const emptyNight = buildStoryScenes(empty, 'self')[3];
    expect(emptyNight.status).toBe('awaiting_input');
    expect(emptyNight.headline).not.toMatch(/还在|那晚 \d|还没睡/);
    expect(JSON.stringify(emptyNight)).not.toContain('还没睡');

    const daytime = createEmptyYearbook(2026);
    daytime.transactions.push(makeTx('day-shop', '2026-08-10T15:20:00+08:00'));
    const dayNight = buildStoryScenes(daytime, 'self')[3];
    expect(dayNight.headline).not.toMatch(/\d{2}:\d{2}/);
    expect(dayNight.headline).not.toContain('还在');
    expect(dayNight.lines.join('')).toContain('白天');
  });

  it('uses explicit city first, frequent merchant second, and never guesses a location', () => {
    const data = createEmptyYearbook(2026);
    data.transactions.push(
      makeTx('t1', '2026-02-01T09:00:00+08:00', { merchant: '巷口面馆', city: '苏州' }),
      makeTx('t2', '2026-02-02T09:00:00+08:00', { merchant: '巷口面馆', city: '苏州' }),
      makeTx('t3', '2026-03-01T09:00:00+08:00', { merchant: '街角咖啡', city: '杭州' }),
    );
    const selfFoot = buildStoryScenes(data, 'self')[5];
    expect(selfFoot.headline + selfFoot.lines.join('')).toContain('苏州');

    const trustedFoot = buildStoryScenes(data, 'trusted')[5];
    expect(JSON.stringify(trustedFoot)).toContain('苏州');
    expect(JSON.stringify(trustedFoot)).not.toContain('巷口面馆');

    const publicFoot = buildStoryScenes(data, 'public')[5];
    expect(JSON.stringify(publicFoot)).not.toContain('苏州');
    expect(JSON.stringify(publicFoot)).not.toContain('杭州');
    expect(JSON.stringify(publicFoot)).not.toContain('巷口面馆');

    const merchantOnly = createEmptyYearbook(2026);
    merchantOnly.transactions.push(
      makeTx('m1', '2026-02-01T09:00:00+08:00', { merchant: '街角包子铺' }),
      makeTx('m2', '2026-02-03T09:00:00+08:00', { merchant: '街角包子铺' }),
    );
    expect(JSON.stringify(buildStoryScenes(merchantOnly, 'self')[5])).toContain('街角包子铺');
    const nonSelfMerchant = buildStoryScenes(merchantOnly, 'trusted')[5];
    expect(JSON.stringify(nonSelfMerchant)).not.toContain('街角包子铺');
    expect(JSON.stringify(nonSelfMerchant)).toContain('咖啡与茶饮');

    const none = createEmptyYearbook(2026);
    const noneFoot = buildStoryScenes(none, 'self')[5];
    expect(noneFoot.status).toBe('awaiting_input');
    expect(noneFoot.headline).toContain('留白');

    none.memories.push({
      id: 'dark-city', month: 5, datePrecision: 'month', text: '秘密出行', city: '拉萨',
      isDarkCard: true, linkedIds: [], visibility: 'self', allowEvidenceLink: false, bystanderConsent: true,
    });
    expect(JSON.stringify(buildStoryScenes(none, 'trusted')[5])).not.toContain('拉萨');
  });

  it('coarsens exact time and location for non-self audiences and strips public free text, photos and overrides', () => {
    const data = createFictionalSampleYearbook();
    data.storyPhotos = [
      { id: 'p1', src: 'data:image/png;base64,AAAA', caption: 'SECRET_CAPTION', sceneId: 'cover' },
    ];
    data.storyOverrides = [
      { sceneId: 'cover', text: 'OVERRIDE_CANARY 23:41 在苏州' },
      { sceneId: 'night', text: 'CUSTOM_NIGHT_LINE' },
    ];
    data.memories.push({
      id: 'dark-mem', month: 12, dateText: '2026-12-25', datePrecision: 'exact',
      text: 'DARK_SECRET_TEXT 23:59 拉萨', linkedIds: ['secret-link'], visibility: 'self',
      isDarkCard: true, allowEvidenceLink: false, bystanderConsent: false,
    });

    const selfScenes = buildStoryScenes(data, 'self');
    expect(selfScenes[0].headline).toContain('OVERRIDE_CANARY');
    expect(selfScenes[3].headline).toBe('CUSTOM_NIGHT_LINE');
    expect(selfScenes[0].photos).toHaveLength(1);

    const trustedScenes = buildStoryScenes(data, 'trusted');
    const trustedText = allSceneText(trustedScenes);
    expect(trustedText).not.toContain('OVERRIDE_CANARY');
    expect(trustedText).not.toContain('CUSTOM_NIGHT_LINE');
    expect(trustedText).not.toContain('DARK_SECRET_TEXT');
    expect(trustedText).not.toMatch(/\d{2}:\d{2}/);
    expect(trustedText).not.toMatch(/2026-\d{2}-\d{2}/);

    const publicScenes = buildStoryScenes(data, 'public');
    const publicText = JSON.stringify(publicScenes);
    expect(publicScenes.every((s) => s.photos.length === 0 && s.evidenceIds.length === 0)).toBe(true);
    for (const canary of [
      'OVERRIDE_CANARY', 'CUSTOM_NIGHT_LINE', 'DARK_SECRET_TEXT', 'SECRET_CAPTION',
      '把窗台上的旧杯子挪到了书桌右手边', '晨光咖啡', '岁末小工具', 'repo-', '23:', '08:',
    ]) {
      expect(publicText, `public leaked ${canary}`).not.toContain(canary);
    }
    expect(publicText).not.toMatch(/\d{2}:\d{2}/);
    expect(publicText).not.toMatch(/2026-\d{2}-\d{2}/);
  });

  it('handles small samples, overrides per scene, and avoids unverified rescue ratios', () => {
    const data = createEmptyYearbook(2026);
    data.settings.sampleMinDenominator = 10;
    data.agentEvents.push(
      makeHumanPrompt('p1', '2026-03-01T10:00:00+08:00'),
      {
        id: 'tool-fail', kind: 'tool_call', sessionId: 's1', ts: '2026-03-01T10:01:00+08:00',
        localTz: 'Asia/Shanghai', sourceTool: 'test-cli', taskId: 't1', outcome: 'failure', evidenceIds: [],
      },
    );
    data.storyOverrides = [{ sceneId: 'ritual', text: '  每天早上那杯，是我自己买的。\n第二句不另起段  ' }];
    const scenes = buildStoryScenes(data, 'self');
    expect(scenes[2].headline).toBe('每天早上那杯，是我自己买的。 第二句不另起段');
    expect(scenes[8].status).not.toBe('ready');
    expect(JSON.stringify(scenes[8])).not.toMatch(/救场率\s*\d/);

    const publicRitual = buildStoryScenes(data, 'public')[2];
    expect(publicRitual.headline).not.toContain('每天早上那杯');
  });

  it('never says a bought-then-refunded item is still kept and states the refund plainly', () => {
    const data = createEmptyYearbook(2026);
    data.durableItems.push({
      id: 'earbuds',
      name: '耳机',
      events: [
        { kind: 'refund', date: '2026-04-09T12:00:00+08:00', evidenceIds: ['ev-earbuds-refund'] },
        { kind: 'buy', date: '2026-04-01T12:00:00+08:00', evidenceIds: ['ev-earbuds-buy'] },
      ],
    });
    const selfObjects = buildStoryScenes(data, 'self')[6];
    const selfCopy = selfObjects.headline + selfObjects.lines.join('');
    expect(selfCopy).toContain('耳机');
    expect(selfCopy).toContain('退');
    expect(selfCopy).not.toMatch(/一直留着|还留着|留了下来/);
    expect(selfObjects.status).toBe('ready');

    const publicObjects = buildStoryScenes(data, 'public')[6];
    expect(publicObjects.headline + publicObjects.lines.join('')).not.toMatch(/一直留着|留了下来/);
  });

  it('does not claim a repaired-then-refunded item stayed with the owner in public copy', () => {
    const data = createEmptyYearbook(2026);
    data.durableItems.push({
      id: 'camera-refund',
      name: '相机',
      events: [
        { kind: 'buy', date: '2026-02-01T10:00:00+08:00', evidenceIds: [] },
        { kind: 'repair', date: '2026-03-04T10:00:00+08:00', note: '换镜头盖', evidenceIds: [] },
        { kind: 'refund', date: '2026-03-20T10:00:00+08:00', evidenceIds: [] },
      ],
    });
    for (const audience of ['self', 'public'] as const) {
      const scene = buildStoryScenes(data, audience)[6];
      const copy = scene.headline + scene.lines.join('');
      expect(copy, audience).toContain('退');
      expect(copy, audience).not.toMatch(/留了下来|一直留着|买回来后一直留着/);
    }
    expect(JSON.stringify(buildStoryScenes(data, 'public')[6])).not.toContain('相机');
  });

  it('uses real event dates rather than array order for repair details and avoids unproven latest claims', () => {
    const data = createEmptyYearbook(2026);
    data.durableItems.push({
      id: 'bike-out-of-order',
      name: '自行车',
      events: [
        { kind: 'buy', date: '2025-12-20T10:00:00+08:00', evidenceIds: [] },
        { kind: 'repair', date: '2026-01-08T10:00:00+08:00', note: '一月换刹车', evidenceIds: [] },
        { kind: 'repair', date: '2026-08-19T10:00:00+08:00', note: '八月换外胎', evidenceIds: [] },
        { kind: 'repair', date: '2026-03-11T10:00:00+08:00', note: '三月调链条', evidenceIds: [] },
      ],
    });
    const scene = buildStoryScenes(data, 'self')[6];
    const copy = scene.headline + scene.lines.join('');
    expect(scene.headline).toContain('修过3次');
    expect(scene.lines.join('')).toContain('八月换外胎');
    expect(scene.lines.join('')).toContain('8月19日');
    expect(copy).not.toContain('三月调链条');
    expect(copy).not.toContain('最近一次');
  });

  it('keeps fee-only and refund-only review verdicts aligned with card userPickedCount and evidence', () => {
    for (const [kind, merchant, category, verdict, evidenceId] of [
      ['fee', '跨行手续费', '手续费', '交了学费', 'ev-fee-only'],
      ['refund', '耳机退款', '退款流水', '说不清', 'ev-refund-only'],
    ] as const) {
      const data = createEmptyYearbook(2026);
      data.transactions.push(makeTx(`review-${kind}`, '2026-06-11T15:00:00+08:00', {
        kind, merchant, category, reviewVerdict: verdict, evidenceIds: [evidenceId],
      }));
      const card4 = generateStoryCards(data).find((c) => c.number === 4)!;
      expect(card4.metrics.userPickedCount).toBe(1);

      const scene = buildStoryScenes(data, 'self')[6];
      const copy = scene.headline + scene.lines.join('');
      expect(scene.status).toBe('ready');
      expect(copy).not.toMatch(/0\s*件/);
      expect(copy).toContain('1笔');
      expect(copy).toContain(verdict);
      expect(copy).toContain(merchant);
      expect(scene.evidenceIds).toContain(evidenceId);
    }
  });

  it('uses the consistent review count without exposing sensitive merchants when details are filtered', () => {
    const data = createEmptyYearbook(2026);
    data.transactions.push(makeTx('sensitive-fee-review', '2026-06-11T15:00:00+08:00', {
      kind: 'fee', merchant: '某医院特需门诊', category: '医疗健康', reviewVerdict: '说不清', evidenceIds: ['ev-sensitive-fee'],
    }));
    const scene = buildStoryScenes(data, 'self')[6];
    expect(JSON.stringify(scene)).not.toContain('某医院');
    expect(scene.headline).toContain('1笔');
    expect(scene.headline + scene.lines.join('')).not.toMatch(/0\s*件/);
  });

  it('caps story photos at three, places them by scene, and filters unsafe src even without import', () => {
    const data = createEmptyYearbook(2026);
    data.storyPhotos = [
      { id: 'p1', src: 'data:image/png;base64,AAAA', sceneId: 'night' },
      { id: 'p2', src: 'data:image/jpeg;base64,BBBB', sceneId: 'memory' },
      { id: 'p3', src: 'data:image/png;base64,CCCC' },
      { id: 'p4', src: 'data:image/png;base64,DDDD', sceneId: 'cover' },
      { id: 'bad', src: 'https://evil.example/x.png', sceneId: 'cover' },
    ];
    const selfScenes = buildStoryScenes(data, 'self');
    expect(selfScenes.flatMap((s) => s.photos)).toHaveLength(3);
    expect(selfScenes[3].photos.map((p) => p.id)).toEqual(['p1']);
    expect(selfScenes[10].photos.map((p) => p.id)).toEqual(['p2']);
    expect(selfScenes[0].photos.map((p) => p.id)).toEqual(['p3']);
    expect(buildStoryScenes(data, 'public').flatMap((s) => s.photos)).toHaveLength(0);
  });

  it('keeps beginning date, merchant/category and evidenceIds from the same safe transaction', () => {
    const data = createEmptyYearbook(2026);
    data.transactions.push(
      makeTx('tx-hospital', '2026-01-02T09:00:00+08:00', {
        merchant: '某医院', category: '医疗健康', essential: false, amountCents: 50000, evidenceIds: ['e-sensitive-first'],
      }),
      makeTx('tx-noodle', '2026-02-03T12:30:00+08:00', {
        merchant: '巷口面馆', category: '餐饮', essential: false, evidenceIds: ['e-safe-noodle'],
      }),
    );
    const beginning = buildStoryScenes(data, 'self')[1];
    expect(beginning.headline).toContain('2026-02-03');
    expect(beginning.headline).toContain('巷口面馆');
    expect(beginning.headline).not.toContain('2026-01-02');
    expect(JSON.stringify(beginning)).not.toContain('某医院');
    expect(JSON.stringify(beginning)).not.toContain('e-sensitive-first');
    expect(beginning.evidenceIds).toContain('e-safe-noodle');

    const trusted = buildStoryScenes(data, 'trusted')[1];
    expect(JSON.stringify(trusted)).not.toContain('某医院');
    expect(JSON.stringify(trusted)).not.toContain('2026-01-02');
  });

  it('treats 22:00-05:59 as night and checks 04:59, 05:00, 05:59 and 06:00 boundaries', () => {
    for (const [hhmm, isNight] of [
      ['04:59', true],
      ['05:00', true],
      ['05:59', true],
      ['06:00', false],
    ] as const) {
      const data = createEmptyYearbook(2026);
      data.agentEvents.push(makeHumanPrompt(`p-${hhmm}`, `2026-12-20T${hhmm}:00+08:00`));
      const night = buildStoryScenes(data, 'self')[3];
      if (isNight) {
        expect(night.headline, hhmm).toContain(hhmm);
        expect(night.headline, hhmm).toContain('还在');
        expect(night.status, hhmm).toBe('ready');
      } else {
        expect(night.headline, hhmm).not.toContain(hhmm);
        expect(night.headline, hhmm).not.toContain('还在');
        expect(night.status, hhmm).toBe('degraded_cases');
      }
      const trustedNight = buildStoryScenes(data, 'trusted')[3];
      expect(JSON.stringify(trustedNight)).not.toMatch(/\d{2}:\d{2}/);
    }
  });

  it('leaves ritual and footprint blank when records are only subscription charges', () => {
    const data = createEmptyYearbook(2026);
    for (let i = 0; i < 8; i += 1) {
      data.transactions.push(makeTx(`sub-id-${i}`, `2026-0${(i % 9) + 1}-05T09:00:00+08:00`, {
        merchant: '云梭编程订阅', category: '软件服务', subscriptionId: 'sub-yunsuo',
      }));
    }
    for (let i = 0; i < 4; i += 1) {
      data.transactions.push(makeTx(`sub-cat-${i}`, `2026-0${i + 1}-15T09:30:00+08:00`, {
        merchant: '月度云盘会员', category: '软件订阅',
      }));
    }

    for (const audience of ['self', 'trusted', 'public'] as const) {
      const scenes = buildStoryScenes(data, audience);
      const ritual = scenes[2];
      const footprint = scenes[5];
      for (const scene of [ritual, footprint]) {
        expect(scene.status, `${audience}:${scene.id}`).toBe('awaiting_input');
        expect(JSON.stringify(scene)).not.toContain('云梭');
        expect(JSON.stringify(scene)).not.toContain('云盘');
        expect(scene.headline + scene.lines.join('')).not.toMatch(/去了.+次/);
      }
      expect(footprint.headline).toContain('留白');
      expect(ritual.headline).toContain('记录还不够');
      if (audience === 'public') {
        expect(ritual.evidenceIds).toEqual([]);
        expect(footprint.evidenceIds).toEqual([]);
      }
    }
  });

  it('picks coffee over more frequent subscription charges for ritual and footprint merchant fallback', () => {
    const data = createEmptyYearbook(2026);
    for (let i = 0; i < 12; i += 1) {
      data.transactions.push(makeTx(`sub-${i}`, `2026-${String((i % 12) + 1).padStart(2, '0')}-03T08:30:00+08:00`, {
        merchant: '云梭编程订阅',
        category: i < 8 ? '软件订阅' : '开发工具',
        ...(i < 8 ? {} : { subscriptionId: 'sub-yunsuo' }),
      }));
    }
    for (let i = 0; i < 3; i += 1) {
      data.transactions.push(makeTx(`coffee-${i}`, `2026-04-0${i + 1}T09:15:00+08:00`, {
        merchant: '巷口咖啡', category: '咖啡与茶饮', evidenceIds: [`ev-coffee-${i}`],
      }));
    }

    const self = buildStoryScenes(data, 'self');
    expect(self[2].headline).toContain('咖啡与茶饮');
    expect(self[2].lines.join('')).toContain('巷口咖啡');
    expect(JSON.stringify(self[2])).not.toContain('云梭');
    expect(JSON.stringify(self[2])).not.toContain('12次');

    expect(self[5].headline).toBe('巷口咖啡，今年去了3次。');
    expect(JSON.stringify(self[5])).not.toContain('云梭');
  });

  it('keeps public ritual and footprint free of subscription merchants while preserving non-self privacy', () => {
    const data = createEmptyYearbook(2026);
    for (let i = 0; i < 12; i += 1) {
      data.transactions.push(makeTx(`pub-sub-${i}`, `2026-${String((i % 12) + 1).padStart(2, '0')}-06T08:30:00+08:00`, {
        merchant: '云梭编程订阅', category: '订阅服务', subscriptionId: 'sub-yunsuo', evidenceIds: [`ev-sub-${i}`],
      }));
    }
    for (let i = 0; i < 4; i += 1) {
      data.transactions.push(makeTx(`pub-coffee-${i}`, `2026-05-0${i + 1}T10:00:00+08:00`, {
        merchant: '巷口咖啡', category: '咖啡与茶饮', evidenceIds: [`ev-pub-coffee-${i}`],
      }));
    }

    const trusted = buildStoryScenes(data, 'trusted');
    expect(JSON.stringify(trusted[2])).not.toContain('云梭');
    expect(JSON.stringify(trusted[2])).not.toContain('巷口咖啡');
    expect(JSON.stringify(trusted[5])).not.toContain('云梭');
    expect(JSON.stringify(trusted[5])).not.toContain('巷口咖啡');

    const publicScenes = buildStoryScenes(data, 'public');
    const publicRitual = publicScenes[2];
    const publicFoot = publicScenes[5];
    expect(publicRitual.headline).toContain('日常开销');
    expect(publicRitual.headline).toContain('4次');
    expect(publicFoot.status).toBe('ready');
    for (const scene of [publicRitual, publicFoot]) {
      const text = JSON.stringify(scene);
      expect(text).not.toContain('云梭');
      expect(text).not.toContain('巷口咖啡');
      expect(text).not.toMatch(/去了.+次/);
      expect(scene.evidenceIds).toEqual([]);
    }
  });

  it('ships a concise Chinese Agent extraction prompt covering 8 categories, evidence, null and confirmation', () => {
    const fs = (globalThis as unknown as {
      process: { getBuiltinModule: (name: string) => { readFileSync: (path: URL, encoding: string) => string } };
    }).process.getBuiltinModule('node:fs');
    const md = fs.readFileSync(new URL('../public/agent-yearbook-prompt.md', import.meta.url), 'utf8');
    for (let i = 1; i <= 8; i += 1) {
      expect(md).toContain(`${i}. **`);
    }
    for (const keyword of ['证据', 'evidenceIds', 'null', '本人确认', 'data:image/png', 'data:image/jpeg', '还没睡', '禁止']) {
      expect(md).toContain(keyword);
    }
    expect(md.length).toBeLessThan(5000);
  });
});
