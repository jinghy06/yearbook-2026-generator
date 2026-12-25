import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { createEmptyYearbook } from '../../src/data/empty';
import { generateStoryCards } from '../../src/lib/cards';
import { prepareCardsForAudience, renderMarkdownExport, renderStandaloneHtml } from '../../src/lib/export';
import { drawShareCard } from '../../src/lib/shareCard';
import CardStudio from '../../src/components/CardStudio';
import PrintBooklet from '../../src/components/PrintBooklet';
import { applyCardOverride, getStudioCards, studioReducer, type StudioState } from '../../src/hooks/studioState';
import type { MonthlyMemory, PrivacyLevel, YearbookData } from '../../src/types/yearbook';

function fakeCanvas() {
  const texts: string[] = [];
  const ctx = {
    fillStyle: '', strokeStyle: '', lineWidth: 1, font: '', textBaseline: '',
    fillRect: () => undefined, strokeRect: () => undefined, beginPath: () => undefined,
    moveTo: () => undefined, lineTo: () => undefined, arc: () => undefined,
    stroke: () => undefined, setLineDash: () => undefined, save: () => undefined, restore: () => undefined,
    fillText: (text: string) => { texts.push(String(text)); },
    measureText: (text: string) => ({ width: [...text].length * 20 }),
  };
  const canvas = {
    width: 0, height: 0,
    getContext: (kind: string) => (kind === '2d' ? ctx : null),
    toBlob: (cb: (blob: Blob | null) => void) => cb(new Blob(['png'], { type: 'image/png' })),
  } as unknown as HTMLCanvasElement;
  return { canvas, texts };
}

function buildDataWithMemories(): YearbookData {
  let state: StudioState = { ...createInitialBlank(), data: createEmptyYearbook(2026) };
  const memories: MonthlyMemory[] = [
    {
      id: 'mem-may', month: 5, dateText: '2026-05-12', datePrecision: 'exact',
      text: '五月薄荷正文记忆', sensory: '薄荷清凉气味', caption: '五月窗台标题',
      visibility: 'self', linkedIds: ['ev-may'], allowEvidenceLink: true, bystanderConsent: true,
      theme: '留下的物品',
    },
    {
      id: 'mem-jul', month: 7, dateText: '2026-07', datePrecision: 'month',
      text: '七月朋友相聚正文', sensory: '面馆热闹声', caption: '七月朋友标题',
      visibility: 'trusted', linkedIds: [], allowEvidenceLink: true, bystanderConsent: true,
      theme: '独处与陪伴',
    },
    {
      id: 'mem-aug', month: 8, dateText: '2026-08-20', datePrecision: 'exact',
      text: '八月未获同意的他人片段', sensory: '陌生脚步', caption: '八月他人标题',
      visibility: 'public', linkedIds: [], allowEvidenceLink: true, bystanderConsent: false,
      whoAlias: 'aug-friend', theme: '注意力与 Agent',
    },
    {
      id: 'mem-oct', month: 10, dateText: '2026 年秋', datePrecision: 'season',
      text: '十月暗卡只给自己看的话', caption: '十月暗卡标题',
      visibility: 'self', linkedIds: [], allowEvidenceLink: false, bystanderConsent: false,
      isDarkCard: true, theme: '混合情绪',
    },
    {
      id: 'mem-nov', month: 11, dateText: '2026-11-02', datePrecision: 'exact',
      text: '含<script>alert(1)</script>标签的转义测试', caption: '十一月<script>标题',
      visibility: 'self', linkedIds: [], allowEvidenceLink: true, bystanderConsent: true,
      theme: '房间与工作台',
    },
  ];
  for (const memory of memories) {
    state = studioReducer(state, { type: 'save-memory', memory });
  }
  return state.data;
}

function createInitialBlank(): StudioState {
  return {
    entered: true, hasSession: true, data: createEmptyYearbook(2026), section: 'manual',
    selectedCardId: 'card-12', selectedMonth: 5, dirty: false, pendingReplacement: null,
    csvReports: {}, notice: '', error: '',
  };
}

describe('P1-2 memory details flow from save to card preview and every export format', () => {
  const data = buildDataWithMemories();
  const rawCards = generateStoryCards(data);

  it('card-12 raw draft uses a real recorded memory text instead of the empty placeholder', () => {
    const card12 = rawCards.find((c) => c.number === 12)!;
    expect(card12.front.userText).not.toContain('待本人补写');
    expect([data.memories.map((m) => m.text)].flat()).toContain(card12.front.userText);
  });

  it('CardStudio preview displays saved monthly title, text, sensory and date', () => {
    const html = renderToStaticMarkup(
      <CardStudio
        data={data}
        cards={getStudioCards(data)}
        selectedCardId="card-12"
        onDispatch={vi.fn()}
        onGoExport={vi.fn()}
      />,
    );
    for (const expected of [
      '五月窗台标题', '五月薄荷正文记忆', '薄荷清凉气味', '2026-05-12',
      '七月朋友标题', '七月朋友相聚正文',
      '十月暗卡只给自己看的话', '暗卡',
    ]) {
      expect(html).toContain(expected);
    }
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).not.toContain('<script>alert(1)</script>');
  });

  it('PrintBooklet respects self / trusted / public memory visibility, consent and dark-card rules', () => {
    const selfHtml = renderToStaticMarkup(<PrintBooklet data={data} cards={rawCards} audience="self" screenPreview={false} />);
    expect(selfHtml).toContain('五月窗台标题');
    expect(selfHtml).toContain('薄荷清凉气味');
    expect(selfHtml).toContain('2026-05-12');
    expect(selfHtml).toContain('十月暗卡只给自己看的话');

    const trustedHtml = renderToStaticMarkup(<PrintBooklet data={data} cards={rawCards} audience="trusted" screenPreview={false} />);
    expect(trustedHtml).toContain('七月朋友标题');
    expect(trustedHtml).toContain('七月朋友相聚正文');
    expect(trustedHtml).toContain('面馆热闹声');
    expect(trustedHtml).not.toContain('五月窗台标题');
    expect(trustedHtml).not.toContain('八月未获同意的他人片段');
    expect(trustedHtml).not.toContain('十月暗卡只给自己看的话');

    const publicHtml = renderToStaticMarkup(<PrintBooklet data={data} cards={rawCards} audience="public" screenPreview={false} />);
    for (const secret of ['五月薄荷正文记忆', '七月朋友相聚正文', '八月未获同意的他人片段', '十月暗卡只给自己看的话', '含<script>alert(1)']) {
      expect(publicHtml).not.toContain(secret);
    }
  });

  it('standalone HTML and Markdown include allowed memories per audience, escape user text, and never leak evidence on dark cards', () => {
    const selfHtml = renderStandaloneHtml({ data, cards: rawCards, audience: 'self' });
    const selfMd = renderMarkdownExport({ data, cards: rawCards, audience: 'self' });
    for (const out of [selfHtml, selfMd]) {
      expect(out).toContain('五月窗台标题');
      expect(out).toContain('五月薄荷正文记忆');
      expect(out).toContain('薄荷清凉气味');
      expect(out).toContain('2026-05-12');
      expect(out).toContain('十月暗卡只给自己看的话');
      expect(out).toContain('十月暗卡标题');
    }
    expect(selfHtml).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(selfHtml).not.toContain('<script>alert(1)</script>');
    expect(selfMd).not.toContain('<script>');

    const trustedHtml = renderStandaloneHtml({ data, cards: rawCards, audience: 'trusted' });
    const trustedMd = renderMarkdownExport({ data, cards: rawCards, audience: 'trusted' });
    for (const out of [trustedHtml, trustedMd]) {
      expect(out).toContain('七月朋友标题');
      expect(out).toContain('七月朋友相聚正文');
      expect(out).toContain('面馆热闹声');
      expect(out).not.toContain('五月薄荷正文记忆');
      expect(out).not.toContain('八月未获同意的他人片段');
      expect(out).not.toContain('十月暗卡只给自己看的话');
    }

    for (const card of rawCards) card.privacy = 'public';
    const publicHtml = renderStandaloneHtml({ data, cards: rawCards, audience: 'public' });
    const publicMd = renderMarkdownExport({ data, cards: rawCards, audience: 'public' });
    for (const secret of ['五月窗台标题', '五月薄荷正文记忆', '七月朋友相聚正文', '八月未获同意的他人片段', '十月暗卡只给自己看的话', '薄荷清凉气味']) {
      expect(publicHtml).not.toContain(secret);
      expect(publicMd).not.toContain(secret);
    }
    expect(publicHtml.match(/class="story-card/g)).toHaveLength(12);
  });

  it('1080x1920 PNG drawing renders allowed memory title, text, sensory and date via fillText, and omits evidence links', () => {
    const card12Raw = rawCards.find((c) => c.number === 12)!;

    const selfDraw = fakeCanvas();
    drawShareCard(selfDraw.canvas, card12Raw, { data, audience: 'self' });
    const selfText = selfDraw.texts.join('\n');
    for (const expected of ['五月窗台标题', '薄荷清凉气味', '2026-05-12', '七月朋友相聚正文', '十月暗卡只给自己看的话']) {
      expect(selfText).toContain(expected);
    }
    expect(selfText).not.toContain('ev-may');

    const trustedDraw = fakeCanvas();
    drawShareCard(trustedDraw.canvas, card12Raw, { data, audience: 'trusted' });
    const trustedText = trustedDraw.texts.join('\n');
    expect(trustedText).toContain('七月朋友标题');
    expect(trustedText).toContain('七月朋友相聚正文');
    expect(trustedText).toContain('面馆热闹声');
    expect(trustedText).not.toContain('五月薄荷正文记忆');
    expect(trustedText).not.toContain('八月未获同意的他人片段');
    expect(trustedText).not.toContain('十月暗卡只给自己看的话');

    const projectedPublic12 = prepareCardsForAudience(rawCards, 'public').find((c) => c.number === 12)!;
    const publicDraw = fakeCanvas();
    drawShareCard(publicDraw.canvas, projectedPublic12, { data, audience: 'public' });
    const publicText = publicDraw.texts.join('\n');
    for (const secret of ['五月薄荷正文记忆', '七月朋友相聚正文', '八月未获同意的他人片段', '十月暗卡只给自己看的话']) {
      expect(publicText).not.toContain(secret);
    }
  });

  it('Public audience never outputs free-text memories even if a memory has public visibility', () => {
    const audiences: PrivacyLevel[] = ['public'];
    expect(audiences).toEqual(['public']);
    // month 8 has visibility public + bystanderConsent false; add a public+consent one to test public aggregate still wins
    const state = studioReducer(
      { ...createInitialBlank(), data },
      {
        type: 'save-memory',
        memory: {
          id: 'mem-dec', month: 12, datePrecision: 'month', dateText: '2026-12',
          text: '已标公开可见的十二月正文', sensory: '钟声', visibility: 'public',
          linkedIds: [], allowEvidenceLink: true, bystanderConsent: true, theme: '气味、声音与道别',
        },
      },
    );
    expect(renderStandaloneHtml({ data: state.data, cards: generateStoryCards(state.data), audience: 'trusted' })).toContain('已标公开可见的十二月正文');
    const publicCards = generateStoryCards(applyCardOverride(state.data, 'card-12', { privacy: 'public' }));
    const publicOut = renderStandaloneHtml({ data: state.data, cards: publicCards, audience: 'public' });
    expect(publicOut).toContain('NO.12');
    expect(publicOut).not.toContain('已标公开可见的十二月正文');
    expect(renderMarkdownExport({ data: state.data, cards: publicCards, audience: 'public' })).not.toContain('已标公开可见的十二月正文');
    expect(renderMarkdownExport({ data: state.data, cards: generateStoryCards(state.data), audience: 'public' })).not.toContain('钟声');
  });
});
