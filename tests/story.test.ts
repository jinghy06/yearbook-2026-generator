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
    expect(allSceneText(scenes)).toContain('机器留痕，人来署名');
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
