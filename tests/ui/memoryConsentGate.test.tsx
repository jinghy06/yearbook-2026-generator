import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { createEmptyYearbook } from '../../src/data/empty';
import { getMemoriesForAudience, generateStoryCards } from '../../src/lib/cards';
import { renderMarkdownExport, renderStandaloneHtml, prepareCardsForAudienceWithMemories } from '../../src/lib/export';
import { drawShareCard } from '../../src/lib/shareCard';
import CardStudio from '../../src/components/CardStudio';
import ExportCenter from '../../src/components/ExportCenter';
import ManualEntry from '../../src/components/ManualEntry';
import PrintBooklet from '../../src/components/PrintBooklet';
import { getStudioCards } from '../../src/hooks/studioState';
import type { MonthlyMemory, YearbookData } from '../../src/types/yearbook';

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

function buildGateData(): YearbookData {
  const data = createEmptyYearbook(2026);
  const memories: MonthlyMemory[] = [
    {
      id: 'solo-no-consent', month: 4, datePrecision: 'month', dateText: '2026-04',
      text: '无代号本人独处正文记忆', sensory: '春风温度', caption: '独处四月标题',
      visibility: 'trusted', linkedIds: [], allowEvidenceLink: true, bystanderConsent: false,
      whoAlias: undefined,
    },
    {
      id: 'other-no-consent', month: 5, datePrecision: 'month', dateText: '2026-05',
      text: '他人未同意私密片段', visibility: 'trusted',
      linkedIds: [], allowEvidenceLink: true, bystanderConsent: false,
      whoAlias: 'friend-1',
    },
    {
      id: 'other-consented', month: 6, datePrecision: 'month', dateText: '2026-06',
      text: '已同意他人正文片段', visibility: 'trusted',
      linkedIds: [], allowEvidenceLink: true, bystanderConsent: true,
      whoAlias: 'friend-2',
    },
    {
      id: 'public-empty-alias', month: 7, datePrecision: 'month', dateText: '2026-07',
      text: '公开可见无代号本人正文', visibility: 'public',
      linkedIds: [], allowEvidenceLink: true, bystanderConsent: false,
    },
  ];
  data.memories = memories;
  return data;
}

describe('R2 trusted memory consent gate only applies when whoAlias is non-empty', () => {
  const data = buildGateData();

  it('getMemoriesForAudience allows trusted/public visibility without whoAlias even when bystanderConsent=false, blocks unconsented whoAlias', () => {
    const trusted = getMemoriesForAudience(data.memories, 'trusted');
    const ids = trusted.map((m) => m.id);
    expect(ids).toContain('solo-no-consent');
    expect(ids).toContain('public-empty-alias');
    expect(ids).toContain('other-consented');
    expect(ids).not.toContain('other-no-consent');

    const self = getMemoriesForAudience(data.memories, 'self');
    expect(self).toHaveLength(4);
    expect(getMemoriesForAudience(data.memories, 'public')).toEqual([]);
  });

  it('prepareCardsForAudienceWithMemories supplements card-12 shell in trusted and ExportCenter PNG card directory lists card-12', () => {
    const rawCards = generateStoryCards(data);
    const projected = prepareCardsForAudienceWithMemories(data, rawCards, 'trusted');
    expect(projected.some((c) => c.number === 12)).toBe(true);
    expect(projected.find((c) => c.number === 12)?.front.userText).not.toContain('无代号本人独处正文记忆');

    const exportHtml = renderToStaticMarkup(
      <ExportCenter
        data={data} rawCards={rawCards} allCards={getStudioCards(data)}
        audience="trusted" preferredCardId="card-12" screenPreview={false}
        onAudienceChange={vi.fn()} onToggleScreenPreview={vi.fn()} onDispatch={vi.fn()}
      />,
    );
    expect(exportHtml).toContain('value="card-12"');
    expect(exportHtml).toContain('NO.12 · 补录与无痕卡');
  });

  it('HTML, Markdown and PrintBooklet trusted outputs include no-alias trusted text and exclude unconsented whoAlias text', () => {
    const rawCards = generateStoryCards(data);
    const html = renderStandaloneHtml({ data, cards: rawCards, audience: 'trusted' });
    const md = renderMarkdownExport({ data, cards: rawCards, audience: 'trusted' });
    const booklet = renderToStaticMarkup(<PrintBooklet data={data} cards={rawCards} audience="trusted" screenPreview={false} />);

    for (const out of [html, md, booklet]) {
      expect(out).toContain('无代号本人独处正文记忆');
      expect(out).toContain('春风温度');
      expect(out).toContain('公开可见无代号本人正文');
      expect(out).toContain('已同意他人正文片段');
      expect(out).not.toContain('他人未同意私密片段');
      expect(out).not.toContain('friend-1');
    }
    expect(html).toContain('补录与无痕卡');
    expect(md).toContain('### 12 · 补录与无痕卡');

    const cardStudioHtml = renderToStaticMarkup(
      <CardStudio
        data={data} cards={getStudioCards(data)} selectedCardId="card-12"
        onDispatch={vi.fn()} onGoExport={vi.fn()}
      />,
    );
    expect(cardStudioHtml).toContain('无代号本人独处正文记忆');
    expect(cardStudioHtml).toContain('他人未同意私密片段');
  });

  it('PNG canvas fillText draws allowed no-alias memory and never unconsented whoAlias memory; public stays aggregate-only', () => {
    const card12 = generateStoryCards(data).find((c) => c.number === 12)!;
    const trustedDraw = fakeCanvas();
    drawShareCard(trustedDraw.canvas, card12, { data, audience: 'trusted' });
    const trustedText = trustedDraw.texts.join('\n');
    expect(trustedText).toContain('无代号本人独处正文记忆');
    expect(trustedText).toContain('春风温度');
    expect(trustedText).not.toContain('他人未同意私密片段');

    const publicData = {
      ...data,
      cardOverrides: [{ cardId: 'card-12', privacy: 'public' as const }],
    };
    const publicCard12 = generateStoryCards(publicData).find((c) => c.number === 12)!;
    const publicDraw = fakeCanvas();
    drawShareCard(publicDraw.canvas, publicCard12, { data: publicData, audience: 'public' });
    expect(publicDraw.texts.join('\n')).not.toContain('无代号本人独处正文记忆');
    expect(publicDraw.texts.join('\n')).not.toContain('公开可见无代号本人正文');

    const publicHtml = renderStandaloneHtml({ data: publicData, cards: generateStoryCards(publicData), audience: 'public' });
    const publicMd = renderMarkdownExport({ data: publicData, cards: generateStoryCards(publicData), audience: 'public' });
    expect(publicHtml).not.toContain('无代号本人独处正文记忆');
    expect(publicMd).not.toContain('无代号本人独处正文记忆');
  });

  it('keeps dark-card evidence and hidden card-12 invariants unchanged', () => {
    const darkData = buildGateData();
    darkData.memories.push({
      id: 'dark-t', month: 9, datePrecision: 'month', text: 'DARK_TRUSTED_TEXT',
      visibility: 'trusted', linkedIds: ['dark-private-link-id'], allowEvidenceLink: false, isDarkCard: true, bystanderConsent: false,
    });
    const darkCards = generateStoryCards(darkData);
    expect(darkCards.find((c) => c.number === 12)?.evidenceIds).not.toContain('dark-private-link-id');
    const darkOut = renderStandaloneHtml({ data: darkData, cards: darkCards, audience: 'trusted' });
    expect(darkOut).not.toContain('dark-private-link-id');

    const hiddenData: YearbookData = { ...data, cardOverrides: [{ cardId: 'card-12', hidden: true }] };
    const hiddenRaw = generateStoryCards(hiddenData);
    expect(prepareCardsForAudienceWithMemories(hiddenData, hiddenRaw, 'trusted').some((c) => c.number === 12)).toBe(false);
    expect(renderStandaloneHtml({ data: hiddenData, cards: hiddenRaw, audience: 'trusted' })).not.toContain('无代号本人独处正文记忆');
  });

  it('ManualEntry exposes optional whoAlias input explaining consent only required with other-person alias', () => {
    const html = renderToStaticMarkup(
      <ManualEntry data={data} selectedMonth={4} onDispatch={vi.fn()} />,
    );
    expect(html).toContain('id="memory-who-alias"');
    expect(html).toContain('name="whoAlias"');
    expect(html).toContain('涉及他人');
    expect(html).toContain('留空');
  });
});
