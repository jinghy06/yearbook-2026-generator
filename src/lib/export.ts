import type { PrivacyLevel, StoryCard, YearbookData } from '../types/yearbook';

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function escapeMarkdown(value: string): string {
  return value
    .replace(/\r?\n+/g, ' / ')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\\/g, '\\\\')
    .replace(/`/g, '\\`')
    .replace(/\*/g, '\\*')
    .replace(/_/g, '\\_')
    .replace(/#/g, '\\#')
    .replace(/\|/g, '\\|')
    .replace(/\[/g, '\\[')
    .replace(/\]/g, '\\]')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

const STATUS_LABEL: Record<StoryCard['status'], string> = {
  ready: '证据就绪',
  degraded_cases: '样本不足 · 真实案例',
  awaiting_input: '待本人补录',
};

export function privacyAllows(cardPrivacy: PrivacyLevel, audience: PrivacyLevel): boolean {
  if (audience === 'self') return true;
  if (audience === 'trusted') return cardPrivacy === 'trusted' || cardPrivacy === 'public';
  return cardPrivacy === 'public';
}

function scrubMoney(text: string): string {
  return text.replace(/¥\s?\d[\d,]*(?:\.\d+)?/g, '金额档位（略）');
}

export function prepareCardsForAudience(cards: readonly StoryCard[], audience: PrivacyLevel): StoryCard[] {
  return cards
    .filter((card) => privacyAllows(card.privacy, audience))
    .map((card) => {
      if (audience === 'self') return card;
      const stripMoneyText = (value: string) => (audience === 'public' || audience === 'trusted' ? scrubMoney(value) : value);
      return {
        ...card,
        evidenceIds: [],
        caseStudyIds: [],
        front: {
          ...card.front,
          headline: stripMoneyText(card.front.headline),
          userText: stripMoneyText(card.front.userText),
        },
        back: {
          ...card.back,
          legend: card.back.legend.map((item) => ({
            ...item,
            label: stripMoneyText(item.label),
            value: stripMoneyText(item.value),
          })),
          denominatorNote: stripMoneyText(card.back.denominatorNote),
          exclusions: card.back.exclusions.map(stripMoneyText),
        },
      };
    });
}

const HTML_CSS = `
:root{--paper:#F4F0E6;--ink:#171916;--rule:#C8BFAE;--red:#C83E2B;--green:#1D4E45;--muted:#5B5E57;}
*{box-sizing:border-box;}
html,body{margin:0;padding:0;background:var(--paper);color:var(--ink);font-family:"Noto Sans SC","Source Han Sans SC","PingFang SC","Microsoft YaHei",sans-serif;line-height:1.65;}
header,main,footer{max-width:1120px;margin:0 auto;padding:0 32px;}
header{padding-top:56px;padding-bottom:32px;border-bottom:2px solid var(--ink);}
.kicker{font-size:13px;letter-spacing:.16em;color:var(--green);text-transform:uppercase;}
h1{font-family:"Source Han Serif SC","Noto Serif CJK SC","Songti SC",serif;font-size:44px;line-height:1.2;margin:12px 0;}
.slogan{font-size:20px;color:var(--red);font-weight:600;letter-spacing:.08em;}
.notice{border:1px solid var(--red);padding:12px 16px;margin:24px 0;background:#FBF8F1;font-size:14px;}
.act{margin-top:48px;}
h2{font-family:"Source Han Serif SC","Noto Serif CJK SC","Songti SC",serif;font-size:30px;border-bottom:1px solid var(--rule);padding-bottom:8px;}
.card-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(320px,1fr));gap:24px;margin-top:24px;}
.story-card{border:1px solid var(--ink);background:#FAF7F0;break-inside:avoid;margin-bottom:16px;}
.card-front{padding:24px;border-bottom:1px dashed var(--rule);}
.card-back{padding:20px 24px 24px;font-size:13px;background:#EFEADF;}
.card-meta{display:flex;justify-content:space-between;gap:8px;font-size:12px;color:var(--muted);}
.badge{display:inline-block;border:1px solid var(--green);padding:2px 6px;color:var(--green);font-size:11px;margin-right:6px;}
.badge-candidate{border-color:var(--red);color:var(--red);}
h3{font-family:"Source Han Serif SC","Noto Serif CJK SC","Songti SC",serif;font-size:24px;margin:12px 0;}
.user-words{font-size:19px;line-height:1.55;margin:16px 0;padding-left:12px;border-left:3px solid var(--red);}
.visual-note{font-size:12px;color:var(--muted);}
table.legend{width:100%;border-collapse:collapse;margin:8px 0 12px;font-size:12px;}
table.legend td{border-bottom:1px solid var(--rule);padding:5px 4px;vertical-align:top;}
.shape-mark{display:inline-block;width:12px;height:12px;border:1px solid var(--ink);margin-right:6px;vertical-align:-1px;}
.shape-solid{background:var(--ink);}
.shape-hollow{background:transparent;}
.shape-hatch{border-style:dashed;background:#E3DDD0;}
details summary{cursor:pointer;font-weight:600;color:var(--green);margin-bottom:8px;}
ul{padding-left:18px;margin:6px 0;}
.footer-line{margin-top:56px;padding:24px 0 48px;border-top:2px solid var(--ink);font-size:12px;color:var(--muted);}
@media print{.story-card{break-inside:avoid;page-break-inside:avoid;}body{background:#fff;}}
`;

function renderList(items: readonly string[]): string {
  if (items.length === 0) return '<li>无特别记录</li>';
  return items.map((item) => `<li>${escapeHtml(item)}</li>`).join('');
}

function renderCardHtml(card: StoryCard, audience: PrivacyLevel): string {
  const legendRows = card.back.legend
    .map(
      (item) =>
        `<tr><td><span class="shape-mark shape-${escapeHtml(item.shape)}"></span>${escapeHtml(item.label)}</td><td>${escapeHtml(item.value)}</td></tr>`,
    )
    .join('');
  const evidenceText =
    audience === 'self'
      ? card.evidenceIds.map((id) => escapeHtml(id)).join('、') || '无直接证据编号（纯补录或待补录）'
      : `${card.evidenceIds.length} 项证据（公开档省略内部编号）`;

  return `<article class="story-card" id="${escapeHtml(card.id)}" data-status="${escapeHtml(card.status)}" data-privacy="${escapeHtml(card.privacy)}">
  <section class="card-front">
    <div class="card-meta"><span>${escapeHtml(card.actTitle)}</span><span>NO.${String(card.number).padStart(2, '0')} / 12</span></div>
    <div><span class="badge">${escapeHtml(card.primaryTag)}</span><span class="badge badge-candidate">${escapeHtml(STATUS_LABEL[card.status])}</span></div>
    <h3>${escapeHtml(card.title)}</h3>
    <p><strong>${escapeHtml(card.front.headline)}</strong></p>
    <p class="user-words">${escapeHtml(card.front.userText)}</p>
    <p class="visual-note">符号：${escapeHtml(card.front.symbol)} ｜ ${escapeHtml(card.front.visualNote)}</p>
  </section>
  <section class="card-back">
    <details open>
      <summary>背面 · 公式、分母与证据</summary>
      <table class="legend"><tbody>${legendRows}</tbody></table>
      <p><strong>公式：</strong>${escapeHtml(card.back.formula)}</p>
      <p><strong>分母：</strong>${escapeHtml(card.back.denominatorNote)}</p>
      <p><strong>证据编号：</strong>${evidenceText}</p>
      <p><strong>数据覆盖：</strong>${card.back.coverage.length ? card.back.coverage.map(escapeHtml).join('；') : '见补录说明'}</p>
      <p><strong>未接入来源：</strong>${card.back.missingSources.length ? card.back.missingSources.map(escapeHtml).join('；') : '当前声明口径内无缺口标记'}</p>
      <p><strong>排除项：</strong></p><ul>${renderList(card.back.exclusions)}</ul>
      <p><strong>边界：</strong></p><ul>${renderList(card.back.boundaries)}</ul>
    </details>
  </section>
</article>`;
}

export function renderStandaloneHtml(input: {
  data: YearbookData;
  cards: readonly StoryCard[];
  audience?: PrivacyLevel;
}): string {
  const audience = input.audience ?? 'self';
  const cards = prepareCardsForAudience(input.cards, audience);
  const acts: Array<{ id: string; title: string }> = [];
  for (const card of cards) {
    if (!acts.some((a) => a.id === card.actId)) acts.push({ id: card.actId, title: card.actTitle });
  }
  const sections = acts
    .map((act) => {
      const inAct = cards.filter((c) => c.actId === act.id);
      return `<section class="act"><h2>${escapeHtml(act.title)}</h2><div class="card-grid">${inAct.map((c) => renderCardHtml(c, audience)).join('\n')}</div></section>`;
    })
    .join('\n');

  const demoBlock = input.data.isFictionalDemo
    ? `<div class="notice"><strong>虚构演示：</strong>${escapeHtml(input.data.demoNotice ?? '本页展示虚构演示数据，非真实个人事实。')}</div>`
    : '';
  const audienceLabel = audience === 'self' ? '私享本地版' : audience === 'trusted' ? '指定朋友版' : '公网粗粒度版';

  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'">
<title>${escapeHtml(input.data.title)} · 机器留痕，人来署名</title>
<style>${HTML_CSS}</style>
</head>
<body>
<header>
  <div class="kicker">2026 PERSONAL YEARBOOK · ${escapeHtml(audienceLabel)}</div>
  <h1>${escapeHtml(input.data.title)}</h1>
  <p class="slogan">机器留痕，人来署名。</p>
  ${demoBlock}
  <p>双面票卡式个人纪录片。每张卡正面留给本人一句话，背面公开公式、分母、证据覆盖与排除项。</p>
</header>
<main>
${sections || '<p>当前受众档位下没有已放行的卡片。</p>'}
</main>
<footer><div class="footer-line">本文件为完全本地静态页面，不发起网络请求，不加载远程字体或分析脚本。渲染卡片 ${cards.length} / 12 张。</div></footer>
</body>
</html>`;
}

export function renderMarkdownExport(input: {
  data: YearbookData;
  cards: readonly StoryCard[];
  audience?: PrivacyLevel;
}): string {
  const audience = input.audience ?? 'self';
  const cards = prepareCardsForAudience(input.cards, audience);
  const lines: string[] = [
    `# ${escapeMarkdown(input.data.title)}`,
    '',
    '> **机器留痕，人来署名。**',
    '',
  ];
  if (input.data.isFictionalDemo) {
    lines.push(`> 虚构演示：${escapeMarkdown(input.data.demoNotice ?? '本数据为虚构演示，非真实个人事实。')}`, '');
  }
  let currentAct = '';
  for (const card of cards) {
    if (card.actTitle !== currentAct) {
      currentAct = card.actTitle;
      lines.push('', `## ${escapeMarkdown(currentAct)}`, '');
    }
    lines.push(
      `### ${String(card.number).padStart(2, '0')} · ${escapeMarkdown(card.title)}`,
      '',
      `- 标签：${escapeMarkdown(card.primaryTag)}（原始记录 / 候选关联 / 我的补录）`,
      `- 状态：${escapeMarkdown(STATUS_LABEL[card.status])} ｜ 隐私档位：${escapeMarkdown(card.privacy)}`,
      '',
      `> ${escapeMarkdown(card.front.userText)}`,
      '',
      `**正面读数**：${escapeMarkdown(card.front.headline)}`,
      '',
      '| 图例 | 数值 |',
      '| --- | --- |',
      ...card.back.legend.map((item) => `| ${escapeMarkdown(item.label)} | ${escapeMarkdown(item.value)} |`),
      '',
      `- 公式：${escapeMarkdown(card.back.formula)}`,
      `- 分母：${escapeMarkdown(card.back.denominatorNote)}`,
      `- 证据编号：${audience === 'self' ? card.evidenceIds.map(escapeMarkdown).join('、') || '无' : '按隐私档位省略内部编号'}`,
      `- 数据覆盖：${card.back.coverage.map(escapeMarkdown).join('；') || '见补录说明'}`,
      `- 未接入来源：${card.back.missingSources.map(escapeMarkdown).join('；') || '无额外缺口标记'}`,
      `- 排除项：${card.back.exclusions.map(escapeMarkdown).join('；')}`,
      `- 边界：${card.back.boundaries.map(escapeMarkdown).join('；')}`,
      '',
    );
  }
  return `${lines.join('\n')}\n`;
}

export function exportProjectJson(data: YearbookData): string {
  return `${JSON.stringify(data, null, 2)}\n`;
}

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: `${mimeType};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = 'noopener';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
