import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { createFictionalSampleYearbook } from '../../src/data/sample';
import { createEmptyYearbook } from '../../src/data/empty';
import { generateStoryCards } from '../../src/lib/cards';
import { prepareCardsForAudienceWithMemories, renderStandaloneHtml } from '../../src/lib/export';
import ExportCenter from '../../src/components/ExportCenter';
import PrintBooklet from '../../src/components/PrintBooklet';
import { getStudioCards } from '../../src/hooks/studioState';
import type { MonthlyMemory, PrivacyLevel, YearbookData } from '../../src/types/yearbook';

const FIXED_AUDIENCE_DEMO_NOTICE = '本文件展示虚构演示数据，非真实个人事实。';
const CUSTOM_DEMO_SECRET = 'CUSTOM_PRIVATE_DEMO_NOTICE 秘密备注 08:55';

function renderCenter(data: YearbookData, audience: PrivacyLevel, preferredCardId = 'card-12') {
  const rawCards = generateStoryCards(data);
  const allCards = getStudioCards(data);
  const projected = prepareCardsForAudienceWithMemories(data, rawCards, audience);
  const html = renderToStaticMarkup(
    <ExportCenter
      data={data}
      rawCards={rawCards}
      allCards={allCards}
      audience={audience}
      preferredCardId={preferredCardId}
      screenPreview={false}
      onAudienceChange={vi.fn()}
      onToggleScreenPreview={vi.fn()}
      onDispatch={vi.fn()}
    />,
  );
  return { html, rawCards, allCards, projected };
}

function rowForCard(html: string, number: number): string {
  const clean = html.replace(/<!--[\s\S]*?-->/g, '');
  const row = clean.split('<tr>').find((chunk) => chunk.includes(`<th scope="row">NO.${String(number).padStart(2, '0')} `));
  if (!row) throw new Error(`row not found for card ${number}`);
  return row.split('</tr>')[0];
}

describe('M6 audience export consistency', () => {
  it('PrintBooklet only renders custom demoNotice for self and uses the fixed whitelist notice for trusted/public', () => {
    const data = createFictionalSampleYearbook();
    data.demoNotice = CUSTOM_DEMO_SECRET;
    const cards = generateStoryCards(data);

    const selfBooklet = renderToStaticMarkup(
      <PrintBooklet data={data} cards={cards} audience="self" screenPreview={false} />,
    );
    expect(selfBooklet).toContain(CUSTOM_DEMO_SECRET);
    expect(selfBooklet).not.toContain(FIXED_AUDIENCE_DEMO_NOTICE);

    for (const audience of ['trusted', 'public'] as const) {
      for (const screenPreview of [false, true]) {
        const booklet = renderToStaticMarkup(
          <PrintBooklet data={data} cards={cards} audience={audience} screenPreview={screenPreview} />,
        );
        expect(booklet).not.toContain('CUSTOM_PRIVATE_DEMO_NOTICE');
        expect(booklet).not.toContain('秘密备注');
        expect(booklet).not.toContain('08:55');
        expect(booklet).toContain(FIXED_AUDIENCE_DEMO_NOTICE);
        const html = renderStandaloneHtml({ data, cards, audience });
        expect(html).toContain(FIXED_AUDIENCE_DEMO_NOTICE);
      }
    }
  });

  it('ExportCenter summary, per-card audit table and PNG select all match prepareCardsForAudienceWithMemories for trusted card-12 shell', () => {
    const data = createEmptyYearbook(2026);
    const memory: MonthlyMemory = {
      id: 'mem-trusted-1', month: 5, datePrecision: 'month', dateText: '2026-05',
      text: '朋友可见的记忆片段', visibility: 'trusted', linkedIds: [], allowEvidenceLink: true, bystanderConsent: true,
    };
    data.memories = [memory];

    const { html, allCards, projected } = renderCenter(data, 'trusted');
    expect(projected.map((c) => c.number)).toEqual([12]);
    const projectedIds = new Set(projected.map((c) => c.id));
    const hiddenCount = allCards.filter((c) => data.cardOverrides.find((o) => o.cardId === c.id)?.hidden).length;
    const blockedCount = allCards.length - projectedIds.size - hiddenCount;

    expect(html).toContain(`放行 ${projectedIds.size} 张 · 隐私档位拦截 ${blockedCount} 张 · 已隐藏排除 ${hiddenCount} 张。`);

    const options = [...html.matchAll(/<option[^>]*value="([^"]+)"/g)].map((m) => m[1]);
    expect(options).toEqual(projected.map((c) => c.id));

    for (const card of allCards) {
      const row = rowForCard(html, card.number);
      if (projectedIds.has(card.id)) {
        expect(row).toContain('>会导出<');
        expect(row).not.toContain('因隐私档位排除');
      } else {
        expect(row).toContain('因隐私档位排除');
        expect(row).not.toContain('>会导出<');
      }
    }
  });

  it('ExportCenter audit and counts stay consistent with projection when card-12 is hidden or partially allowed', () => {
    const hiddenData = createEmptyYearbook(2026);
    hiddenData.memories = [{
      id: 'mem-trusted-hidden', month: 3, datePrecision: 'month', dateText: '2026-03',
      text: '隐藏的补壳记忆', visibility: 'trusted', linkedIds: [], allowEvidenceLink: true, bystanderConsent: true,
    }];
    hiddenData.cardOverrides = [{ cardId: 'card-12', hidden: true }];

    const hiddenCase = renderCenter(hiddenData, 'trusted');
    expect(hiddenCase.projected.some((c) => c.id === 'card-12')).toBe(false);
    expect(hiddenCase.html).toContain('放行 0 张 · 隐私档位拦截 11 张 · 已隐藏排除 1 张。');
    expect(hiddenCase.html).not.toContain('value="card-12"');
    expect(rowForCard(hiddenCase.html, 12)).toContain('因隐藏排除');

    const mixedData = createFictionalSampleYearbook();
    mixedData.cardOverrides = [
      { cardId: 'card-01', privacy: 'public' },
      { cardId: 'card-05', privacy: 'trusted' },
      { cardId: 'card-12', privacy: 'self' },
    ];
    for (const audience of ['trusted', 'public', 'self'] as const) {
      const { html, projected } = renderCenter(mixedData, audience);
      const ids = new Set(projected.map((c) => c.id));
      const options = [...html.matchAll(/<option[^>]*value="([^"]+)"/g)].map((m) => m[1]);
      expect(new Set(options)).toEqual(ids);
      for (const card of getStudioCards(mixedData)) {
        expect(rowForCard(html, card.number).includes('>会导出<')).toBe(ids.has(card.id));
      }
    }
  });
});
