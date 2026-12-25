import { describe, expect, it } from 'vitest';
import { createFictionalSampleYearbook } from '../src/data/sample';
import { generateStoryCards } from '../src/lib/cards';
import { importYearbookJson } from '../src/lib/import';
import { escapeHtml, escapeMarkdown, exportProjectJson, prepareCardsForAudience, renderMarkdownExport, renderStandaloneHtml } from '../src/lib/export';

describe('safe exports', () => {
  it('escapes all HTML entities and renders self-contained offline HTML with zero external resources', () => {
    expect(escapeHtml(`<script>"x"&'y'</script>`)).toBe('&lt;script&gt;&quot;x&quot;&amp;&#39;y&#39;&lt;/script&gt;');
    const data = createFictionalSampleYearbook();
    const cards = generateStoryCards(data);
    cards[0].front.userText = `<img src=x onerror="alert(1)"> <script>alert(2)</script>`;
    cards[0].front.headline = `标题</div><a href="https://evil.example">外链</a>`;
    cards[0].back.legend[0].value = `</style><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=x">`;

    const html = renderStandaloneHtml({ data, cards });
    expect(html).toContain('机器留痕，人来署名');
    expect(html).toContain('虚构');
    expect(html).toContain('&lt;img src=x onerror=&quot;alert(1)&quot;&gt;');
    expect(html).not.toContain('<script');
    expect(html).not.toContain('<img');
    expect(html).not.toContain('<link');
    expect(html).not.toContain('href="http');
    expect(html).not.toContain('src="http');
    expect(html).not.toContain('@import');
    expect(html).not.toMatch(/<script\b/i);
    expect(html).toContain('Content-Security-Policy');
    expect(html.match(/class="story-card/g)).toHaveLength(12);
  });

  it('escapes Markdown control characters, HTML and table pipes and blocks link/HTML injection', () => {
    const text = escapeMarkdown('**bold**\n# title | `<x>` [click](javascript:alert(1)) <script>');
    expect(text).not.toMatch(/\n# title/);
    expect(text).not.toContain('<script>');
    expect(text).toContain('\\|');
    expect(text).toContain('\\*\\*');

    const data = createFictionalSampleYearbook();
    const cards = generateStoryCards(data);
    cards[0].front.userText = '**不是加粗**\n## 伪造标题\n<script>bad()</script>';
    const md = renderMarkdownExport({ data, cards });
    expect(md).toContain('# 2026');
    expect(md).not.toContain('\n## 伪造标题');
    expect(md).not.toContain('<script>');
    expect(md).toContain('机器留痕，人来署名');
  });

  it('exports round-trippable project JSON', () => {
    const data = createFictionalSampleYearbook();
    const json = exportProjectJson(data);
    expect(importYearbookJson(json)).toEqual(data);
  });

  it('builds a strict whitelist projection for public and trusted instead of forwarding card free text', () => {
    const data = createFictionalSampleYearbook();
    const cards = generateStoryCards(data);
    for (const card of cards) card.privacy = 'public';
    const canaries = [
      '08:55', '23:41', '演示音乐会员', 'SECRET-SUBSCRIPTION-CANARY',
      '¥987654.32', 'CANARY_USER_TEXT', 'CANARY_HEADLINE', 'CANARY_TITLE',
      'CANARY_SYMBOL', 'CANARY_ACT', 'CANARY_FORMULA', 'CANARY_COVERAGE',
      'CANARY_BOUNDARY', 'CANARY_EXCLUSION', 'CANARY_LEGEND', 'CANARY_DATA_TITLE', 'CANARY_DEMO_NOTICE',
    ];
    cards[1].metrics.medianLocalTime = '08:55';
    cards[2].back.legend[0].label = 'SECRET-SUBSCRIPTION-CANARY';
    cards[0].front.userText = 'CANARY_USER_TEXT 08:55 演示音乐会员';
    cards[0].front.headline = 'CANARY_HEADLINE 23:41 ¥987654.32';
    cards[0].title = 'CANARY_TITLE';
    cards[0].front.symbol = 'CANARY_SYMBOL';
    cards[0].actTitle = 'CANARY_ACT';
    cards[0].back.formula = 'CANARY_FORMULA';
    cards[0].back.coverage = ['CANARY_COVERAGE'];
    cards[0].back.boundaries = ['CANARY_BOUNDARY'];
    cards[0].back.exclusions = ['CANARY_EXCLUSION'];
    cards[0].back.legend[0].value = 'CANARY_LEGEND';

    const projected = prepareCardsForAudience(cards, 'public');
    const serializedProjection = JSON.stringify(projected);
    for (const canary of canaries) {
      expect(serializedProjection, `projection leaked ${canary}`).not.toContain(canary);
    }

    data.title = 'CANARY_DATA_TITLE';
    data.demoNotice = 'CANARY_DEMO_NOTICE 08:55';
    const html = renderStandaloneHtml({ data, cards, audience: 'public' });
    const md = renderMarkdownExport({ data, cards, audience: 'public' });
    for (const canary of canaries) {
      expect(html).not.toContain(canary);
      expect(md).not.toContain(canary);
    }
    expect(html).not.toMatch(/\b\d{2}:\d{2}\b/);
    expect(md).not.toMatch(/\b\d{2}:\d{2}\b/);
    expect(html.match(/class="story-card/g)).toHaveLength(12);
    expect(md).toContain('季度');
    expect(serializedProjection).not.toContain('¥');

    const trustedCards = cards.map((c) => ({ ...c, privacy: 'trusted' as const }));
    const trustedProjected = prepareCardsForAudience(trustedCards, 'trusted');
    expect(JSON.stringify(trustedProjected)).not.toContain('CANARY_FORMULA');
    expect(JSON.stringify(trustedProjected)).not.toContain('SECRET-SUBSCRIPTION-CANARY');
  });

  it('applies audience privacy gates and strips exact money for public audience', () => {
    const data = createFictionalSampleYearbook();
    const cards = generateStoryCards(data);
    cards[0].privacy = 'public';
    cards[0].back.legend[0].value = '¥12,345.67';
    cards[0].front.userText = '公开签名句 <b>x</b>';

    const publicHtml = renderStandaloneHtml({ data, cards, audience: 'public' });
    expect(publicHtml).not.toContain('公开签名句');
    expect(publicHtml).not.toContain('¥12,345.67');
    expect(publicHtml).not.toContain('<b>x</b>');
    expect(publicHtml).toContain('本人签名档按受众白名单重新生成');
    // Non-public cards default to self and stay out of a public build.
    expect(publicHtml.match(/class="story-card/g)).toHaveLength(1);

    const publicMd = renderMarkdownExport({ data, cards, audience: 'public' });
    expect(publicMd).not.toContain('¥12,345.67');
    expect(publicMd).not.toContain('cards[1]');
  });
});
