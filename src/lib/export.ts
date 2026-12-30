import type { CardLegendItem, PrivacyLevel, StoryCard, YearbookData } from '../types/yearbook';
import { getMemoriesForAudience, isDarkMemory, memoryDateLabel, memoryTitleLabel, STORY_CARD_SPECS } from './cards';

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

function numMetric(card: StoryCard, key: string): number | null {
  const value = card.metrics[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function countBucket(value: number | null, unit = '个'): string {
  if (value === null || value <= 0) return `0 ${unit}（未记录或不足）`;
  if (value < 10) return `0–9 ${unit}`;
  if (value < 50) return `10–49 ${unit}`;
  if (value < 200) return `50–199 ${unit}`;
  return `200 ${unit}以上`;
}

function ratioBucket(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return '比例暂不展示';
  const clamped = Math.max(0, Math.min(1, value));
  if (clamped < 0.25) return '0%–25% 宽档';
  if (clamped < 0.5) return '25%–50% 宽档';
  if (clamped < 0.75) return '50%–75% 宽档';
  return '75%–100% 宽档';
}

function ratioFromMetrics(card: StoryCard, ratioKey: string, numeratorKey?: string, denominatorKey?: string): number | null {
  const direct = numMetric(card, ratioKey);
  if (direct !== null && direct >= 0 && direct <= 1) return direct;
  if (numeratorKey && denominatorKey) {
    const n = numMetric(card, numeratorKey);
    const d = numMetric(card, denominatorKey);
    if (n !== null && d !== null && d > 0) return n / d;
  }
  return null;
}

function timeSlotBucket(raw: unknown): string {
  if (typeof raw !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(raw)) return '时段待补';
  const hour = Number(raw.slice(0, 2));
  if (hour < 5) return '深夜宽区间';
  if (hour < 9) return '早间时段';
  if (hour < 12) return '上午时段';
  if (hour < 14) return '午间时段';
  if (hour < 18) return '下午时段';
  if (hour < 21) return '傍晚时段';
  return '夜间宽区间';
}

function quarterFromMonthValue(raw: unknown): string {
  if (typeof raw !== 'string') return '季度待补';
  const monthPart = raw.includes('-') ? raw.slice(raw.lastIndexOf('-') + 1) : raw;
  const month = Number(monthPart);
  if (!Number.isInteger(month) || month < 1 || month > 12) return '季度待补';
  return `第 ${Math.ceil(month / 3)} 季度`;
}

function quarterFromDate(raw: unknown): string {
  return typeof raw === 'string' && /^\d{4}-\d{2}/.test(raw) ? quarterFromMonthValue(raw.slice(0, 7)) : '季度待补';
}

const SAFE_ROLE_LABELS = new Set(['守摊', '开荒', '亲手盯', '放手委托', '混合值守']);
const KNOWN_MISSING_SOURCES = ['账单', 'Agent 日志', 'Git 本地仓库', 'GitHub API', '手动补录'];

interface ProjectionCopy {
  formula: string;
  denominatorNote: string;
  headline: (card: StoryCard) => string;
  legend: (card: StoryCard) => CardLegendItem[];
}

const PROJECTION_COPY: Record<number, ProjectionCopy> = {
  1: {
    formula: '公开档只保留三个首次锚点所在的季度分布与净消费计数档位，不展示精确日期时刻、商户或 prompt。',
    denominatorNote: '固定三类锚点（非刚需消费、人类非空 prompt、有效提交）；缺失类型不补齐。',
    headline: (c) => {
      const q1 = quarterFromDate(c.metrics.firstNonEssentialDate);
      const q2 = quarterFromDate(c.metrics.firstPromptDate);
      const q3 = quarterFromDate(c.metrics.firstCommitDate);
      return `三类首次锚点季度分布：${q1} / ${q2} / ${q3}`;
    },
    legend: (c) => [
      { label: '非刚需首笔季度', value: quarterFromDate(c.metrics.firstNonEssentialDate), shape: 'solid' },
      { label: '首条 prompt 季度', value: quarterFromDate(c.metrics.firstPromptDate), shape: 'hollow' },
      { label: '首个提交季度', value: quarterFromDate(c.metrics.firstCommitDate), shape: 'hollow' },
    ],
  },
  2: {
    formula: '公开档仅给时段宽区间与季度迁移趋势；不输出精确 HH:MM、固定路线或商户清单。',
    denominatorNote: '分母为候选周期品类记录频次宽档，未接入线下或现金时段不补齐。',
    headline: (c) => `高频日常锚点的时段宽档为「${timeSlotBucket(c.metrics.medianLocalTime)}」，迁移落在${quarterFromMonthValue(c.metrics.migrationMonth)}`,
    legend: (c) => [
      { label: '记录频次档位', value: countBucket(numMetric(c, 'ritualCount'), '次'), shape: 'solid' },
      { label: '时段宽档', value: timeSlotBucket(c.metrics.medianLocalTime), shape: 'hollow' },
      { label: '迁移季度', value: quarterFromMonthValue(c.metrics.migrationMonth), shape: 'hatch' },
    ],
  },
  3: {
    formula: '公开档将订阅付费月份与活跃月份按宽档和比例区间对照，会员实付与 API 估值均不展示精确金额。',
    denominatorNote: '比例分母为年内订阅付费月份宽档；扣款止不等于退订成功。',
    headline: (c) => {
      const paid = numMetric(c, 'totalPaidMonths');
      const active = numMetric(c, 'totalActiveMonths');
      return `订阅付费 ${countBucket(paid, '个月')}，活跃对照为付费月份的 ${ratioBucket(paid && paid > 0 && active !== null ? active / paid : null)}`;
    },
    legend: (c) => {
      const paid = numMetric(c, 'totalPaidMonths');
      const active = numMetric(c, 'totalActiveMonths');
      return [
        { label: '付费月份宽档', value: countBucket(paid, '个月'), shape: 'solid' },
        { label: '活跃月份宽档', value: countBucket(active, '个月'), shape: 'hollow' },
        { label: '活跃/付费比例区间', value: ratioBucket(paid && paid > 0 && active !== null ? active / paid : null), shape: 'hatch' },
      ];
    },
  },
  4: {
    formula: '四选判词仅按本人勾选数量换算宽档；耐用品节点只给区间计数，不给物品精确价格。',
    denominatorNote: '只统计本人主动勾选的复议条目；未勾选物品不推定判词。',
    headline: (c) => `本人勾选复议 ${countBucket(numMetric(c, 'userPickedCount'), '件')}，物品节点 ${countBucket(numMetric(c, 'durableEventCount'), '个')}`,
    legend: (c) => [
      { label: '复议条目档位', value: countBucket(numMetric(c, 'userPickedCount'), '件'), shape: 'solid' },
      { label: '物品节点档位', value: countBucket(numMetric(c, 'durableEventCount'), '个'), shape: 'hollow' },
    ],
  },
  5: {
    formula: '公开档只给权限决定 allow 比例宽档与任务样本宽档；精确 P50/P90 和原文片段不进入公开档。',
    denominatorNote: '明确批准比例仅以 allow/(allow+deny) 为分母；权限模式快照不计入。',
    headline: (c) => `明确 allow 比例落在 ${ratioBucket(ratioFromMetrics(c, 'allowShare'))}，人类轮次 ${countBucket(numMetric(c, 'humanTurns'), '轮')}`,
    legend: (c) => [
      { label: 'allow 比例区间', value: ratioBucket(ratioFromMetrics(c, 'allowShare')), shape: 'solid' },
      { label: '人类轮次宽档', value: countBucket(numMetric(c, 'humanTurns'), '轮'), shape: 'hollow' },
    ],
  },
  6: {
    formula: '公开档以宽区间展示工具失败与救场比例；失败截图与原始日志默认零引用。',
    denominatorNote: '失败率分母为已知成败结果调用；救场率分母为曾失败且可验证任务。',
    headline: (c) => `工具失败比例 ${ratioBucket(ratioFromMetrics(c, 'failureRate'))}，救场比例 ${ratioBucket(numMetric(c, 'rescueRate'))}`,
    legend: (c) => [
      { label: '工具失败比例', value: ratioBucket(ratioFromMetrics(c, 'failureRate')), shape: 'solid' },
      { label: '救场比例', value: ratioBucket(numMetric(c, 'rescueRate')), shape: 'hollow' },
    ],
  },
  7: {
    formula: '公开档只展示区间化的近似留存和测试文档 clean diff 占比；不展示代码片段与精确行数。',
    denominatorNote: '近似留存以带后续快照测量的非 merge 提交为分母；未达标时显示比例暂不展示。',
    headline: (c) => `近似留存区间 ${ratioBucket(numMetric(c, 'approxRetainedRatio'))}，测试文档占比 ${ratioBucket(numMetric(c, 'testDocShare'))}`,
    legend: (c) => [
      { label: '近似留存区间', value: ratioBucket(numMetric(c, 'approxRetainedRatio')), shape: 'hollow' },
      { label: '测试文档占比', value: ratioBucket(numMetric(c, 'testDocShare')), shape: 'solid' },
    ],
  },
  8: {
    formula: '公开档只给项目六态的宽档计数，私库与项目名替换为无关联计数。',
    denominatorNote: '分母为登记的非 fork 项目宽档；冬眠与放下只认本人标记。',
    headline: (c) => `项目总数 ${countBucket(numMetric(c, 'projectCount'))}，其中长跑/放下等项目按六态宽档汇总`,
    legend: (c) => [
      { label: '新生 + 在途宽档', value: countBucket((numMetric(c, 'stateNewborn') ?? 0) + (numMetric(c, 'stateInProgress') ?? 0)), shape: 'solid' },
      { label: '长跑 + 重启宽档', value: countBucket((numMetric(c, 'stateLongRunning') ?? 0) + (numMetric(c, 'stateRestarted') ?? 0)), shape: 'hollow' },
      { label: '冬眠 + 光荣放下宽档', value: countBucket((numMetric(c, 'stateHibernating') ?? 0) + (numMetric(c, 'stateLaidDown') ?? 0)), shape: 'hatch' },
    ],
  },
  9: {
    formula: '公开档仅给非 Bot 提交中三桶归因比例宽区间，CI bot 单独说明，不展示私库轨迹与精确提交数。',
    denominatorNote: '归因比例分母为非 Bot 去重提交；PR 口径在接入时另给粗区间。',
    headline: (c) => `非 Bot 提交粗比例：人 ${ratioBucket(numMetric(c, 'humanShare'))} · Agent ${ratioBucket(numMetric(c, 'agentShare'))} · 未知 ${ratioBucket(numMetric(c, 'unknownShare'))}`,
    legend: (c) => [
      { label: '人比例区间', value: ratioBucket(numMetric(c, 'humanShare')), shape: 'solid' },
      { label: 'Agent 比例区间', value: ratioBucket(numMetric(c, 'agentShare')), shape: 'hollow' },
      { label: '未知比例区间', value: ratioBucket(numMetric(c, 'unknownShare')), shape: 'hatch' },
    ],
  },
  10: {
    formula: '公开档只给证据链宽档计数与实虚线构成，节点名称、订单金额与本机路径全部省略。',
    denominatorNote: '强标识确认边画实线；候选或时间相邻边只计入虚线宽档。',
    headline: (c) => `证据链 ${countBucket(numMetric(c, 'chainCount'), '条')}，实线连接 ${countBucket(numMetric(c, 'confirmedEdges'), '段')}、虚线候选 ${countBucket(numMetric(c, 'dashedEdges'), '段')}`,
    legend: (c) => [
      { label: '证据链条数宽档', value: countBucket(numMetric(c, 'chainCount'), '条'), shape: 'solid' },
      { label: '虚线候选宽档', value: countBucket(numMetric(c, 'dashedEdges'), '段'), shape: 'hatch' },
    ],
  },
  11: {
    formula: '公开档只给角色候选枚举与季度级反例提示；同日卷宗不展示具体日期、商户或原文。',
    denominatorNote: '角色需满足 3 维月度分位阈值、跨 ≥2 源与反例月，未达标标为候选。',
    headline: (c) => `角色候选为「${typeof c.metrics.roleLabel === 'string' && SAFE_ROLE_LABELS.has(c.metrics.roleLabel) ? c.metrics.roleLabel : '待本人命名'}」，并排天数 ${countBucket(numMetric(c, 'selectedDaysCount'), '天')}`,
    legend: (c) => [
      { label: '角色候选标签', value: typeof c.metrics.roleLabel === 'string' && SAFE_ROLE_LABELS.has(c.metrics.roleLabel) ? c.metrics.roleLabel : '待本人命名', shape: 'hollow' },
      { label: '并排天数宽档', value: countBucket(numMetric(c, 'selectedDaysCount'), '天'), shape: 'solid' },
    ],
  },
  12: {
    formula: '公开档只给 12 个月补录完成比例区间与暗卡存在与否的宽档计数，不展示任何暗卡或记忆原文。',
    denominatorNote: '固定 12 个月槽位；暗卡内容默认 self，公开档只展示非私密的聚合档位。',
    headline: (c) => {
      const recorded = numMetric(c, 'recordedMonths');
      return `年度补录月份覆盖 ${ratioBucket(recorded !== null ? recorded / 12 : null)}`;
    },
    legend: (c) => {
      const recorded = numMetric(c, 'recordedMonths');
      return [
        { label: '补录覆盖比例', value: ratioBucket(recorded !== null ? recorded / 12 : null), shape: 'solid' },
        { label: '暗卡数量档位', value: (numMetric(c, 'darkCardCount') ?? 0) > 0 ? '设有无痕暗卡（数量从略）' : '未设暗卡', shape: 'hollow' },
      ];
    },
  },
};

export function prepareCardsForAudience(cards: readonly StoryCard[], audience: PrivacyLevel): StoryCard[] {
  return cards
    .filter((card) => privacyAllows(card.privacy, audience))
    .flatMap((card) => {
      if (audience === 'self') return [card];
      const spec = STORY_CARD_SPECS.find((s) => s.number === card.number);
      const copy = spec ? PROJECTION_COPY[spec.number] : undefined;
      if (!spec || !copy) return [];
      const status: StoryCard['status'] =
        card.status === 'ready' || card.status === 'degraded_cases' ? card.status : 'awaiting_input';
      const missingSources = KNOWN_MISSING_SOURCES
        .filter((label) => card.back.missingSources.includes(`${label}未接入`))
        .map((label) => `${label}未接入`);
      return [{
        id: spec.id,
        number: spec.number,
        actId: spec.actId,
        actTitle: spec.actTitle,
        title: spec.title,
        primaryTag: card.primaryTag === '原始记录' || card.primaryTag === '候选关联' || card.primaryTag === '我的补录' ? card.primaryTag : '原始记录',
        tags: ['原始记录', '候选关联', '我的补录'],
        status,
        metricKey: spec.metricKey,
        metrics: {},
        denominators: {},
        evidenceIds: [],
        caseStudyIds: [],
        front: {
          symbol: spec.symbol,
          headline: copy.headline(card),
          userText: '本人签名档按受众白名单重新生成；精确金额、时刻、商户与原文请回到私享版核对。',
          visualNote: '公开/朋友档展示比例区间、宽档计数与季度趋势，符号为本地固定几何图形。',
        },
        back: {
          legend: copy.legend(card),
          formula: copy.formula,
          denominatorNote: copy.denominatorNote,
          coverage: ['年度粗粒度汇总口径（精确覆盖起止日与内部文件位置已省略）'],
          missingSources,
          exclusions: ['精确金额、精确时刻、商户明细、私库名、Prompt/commit 原文与内部证据编号均已省略'],
          boundaries: ['共现不等于因果；样本不足处只给宽档或待补录，不补写个人意义'],
        },
        privacy: audience === 'public' ? 'public' : card.privacy === 'public' ? 'public' : 'trusted',
        isDemo: Boolean(card.isDemo),
      }];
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
.memory-details{margin:12px 0 16px;border-top:1px solid var(--ink);padding-top:10px;}
.memory-details h4{margin:4px 0 10px;font-family:"Source Han Serif SC","Noto Serif CJK SC","Songti SC",serif;font-size:17px;}
.memory-entry{border:1px dashed var(--rule);padding:10px 12px;margin-bottom:8px;background:#FAF7F0;}
.memory-entry p{margin:4px 0;}
.memory-meta{font-size:12px;color:var(--muted);}
@media print{.story-card{break-inside:avoid;page-break-inside:avoid;}body{background:#fff;}}
`;

function renderList(items: readonly string[]): string {
  if (items.length === 0) return '<li>无特别记录</li>';
  return items.map((item) => `<li>${escapeHtml(item)}</li>`).join('');
}

function renderMemoryDetailsHtml(memories: readonly ReturnType<typeof getMemoriesForAudience>[number][]): string {
  if (memories.length === 0) return '';
  const items = memories.map((m) => {
    const darkNote = isDarkMemory(m) ? '（无痕暗卡，不挂任何证据）' : '';
    const sensoryHtml = m.sensory?.trim() ? `<p><strong>感官线索：</strong>${escapeHtml(m.sensory)}</p>` : '';
    const skippedNote = m.skipped ? '<p class="memory-meta">状态：本月已跳过/不答</p>' : '';
    return `<div class="memory-entry">
  <p><strong>${escapeHtml(memoryTitleLabel(m))}</strong>${darkNote}</p>
  <p class="memory-meta">日期：${escapeHtml(memoryDateLabel(m))}</p>
  <p>${escapeHtml(m.text)}</p>
  ${sensoryHtml}${skippedNote}
</div>`;
  }).join('');
  return `<section class="memory-details"><h4>月度补录明细</h4>${items}</section>`;
}

function renderCardHtml(card: StoryCard, audience: PrivacyLevel, data?: YearbookData): string {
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
  const memoryHtml = card.number === 12 && data && audience !== 'public'
    ? renderMemoryDetailsHtml(getMemoriesForAudience(data.memories, audience))
    : '';

  return `<article class="story-card" id="${escapeHtml(card.id)}" data-status="${escapeHtml(card.status)}" data-privacy="${escapeHtml(card.privacy)}">
  <section class="card-front">
    <div class="card-meta"><span>${escapeHtml(card.actTitle)}</span><span>NO.${String(card.number).padStart(2, '0')} / 12</span></div>
    <div><span class="badge">${escapeHtml(card.primaryTag)}</span><span class="badge badge-candidate">${escapeHtml(STATUS_LABEL[card.status])}</span></div>
    <h3>${escapeHtml(card.title)}</h3>
    <p><strong>${escapeHtml(card.front.headline)}</strong></p>
    <p class="user-words">${escapeHtml(card.front.userText)}</p>
    ${memoryHtml}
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

export function prepareCardsForAudienceWithMemories(
  data: YearbookData,
  rawCards: readonly StoryCard[],
  audience: PrivacyLevel,
): StoryCard[] {
  const projected = prepareCardsForAudience(rawCards, audience);
  if (audience !== 'trusted' || projected.some((c) => c.number === 12)) return projected;
  const hasTrustedMemories = getMemoriesForAudience(data.memories, 'trusted').length > 0;
  const rawCard12 = rawCards.find((c) => c.number === 12);
  if (!hasTrustedMemories || !rawCard12) return projected;
  const shell = prepareCardsForAudience([{ ...rawCard12, privacy: 'trusted' }], 'trusted');
  return [...projected, ...shell].sort((a, b) => a.number - b.number);
}

export function renderStandaloneHtml(input: {
  data: YearbookData;
  cards: readonly StoryCard[];
  audience?: PrivacyLevel;
}): string {
  const audience = input.audience ?? 'self';
  const cards = prepareCardsForAudienceWithMemories(input.data, input.cards, audience);
  const acts: Array<{ id: string; title: string }> = [];
  for (const card of cards) {
    if (!acts.some((a) => a.id === card.actId)) acts.push({ id: card.actId, title: card.actTitle });
  }
  const sections = acts
    .map((act) => {
      const inAct = cards.filter((c) => c.actId === act.id);
      return `<section class="act"><h2>${escapeHtml(act.title)}</h2><div class="card-grid">${inAct.map((c) => renderCardHtml(c, audience, input.data)).join('\n')}</div></section>`;
    })
    .join('\n');

  const safeTitle = audience === 'self'
    ? input.data.title
    : audience === 'public' ? `${input.data.year} 年度agent报告 · 公开粗粒度版` : `${input.data.year} 年度agent报告 · 指定朋友版`;
  const safeDemoNotice = audience === 'self'
    ? input.data.demoNotice ?? '本页展示虚构演示数据，非真实个人事实。'
    : '本文件展示虚构演示数据，非真实个人事实。';
  const demoBlock = input.data.isFictionalDemo
    ? `<div class="notice"><strong>虚构演示：</strong>${escapeHtml(safeDemoNotice)}</div>`
    : '';
  const audienceLabel = audience === 'self' ? '私享本地版' : audience === 'trusted' ? '指定朋友版' : '公网粗粒度版';

  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'">
<title>${escapeHtml(safeTitle)} · 机器留痕，人来署名</title>
<style>${HTML_CSS}</style>
</head>
<body>
<header>
  <div class="kicker">2026 PERSONAL YEARBOOK · ${escapeHtml(audienceLabel)}</div>
  <h1>${escapeHtml(safeTitle)}</h1>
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
  const cards = prepareCardsForAudienceWithMemories(input.data, input.cards, audience);
  const safeTitle = audience === 'self'
    ? input.data.title
    : audience === 'public' ? `${input.data.year} 年度agent报告 · 公开粗粒度版` : `${input.data.year} 年度agent报告 · 指定朋友版`;
  const lines: string[] = [
    `# ${escapeMarkdown(safeTitle)}`,
    '',
    '> **机器留痕，人来署名。**',
    '',
  ];
  if (input.data.isFictionalDemo) {
    const notice = audience === 'self' ? input.data.demoNotice ?? '本数据为虚构演示，非真实个人事实。' : '本文件为虚构演示数据，非真实个人事实。';
    lines.push(`> 虚构演示：${escapeMarkdown(notice)}`, '');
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
    );
    if (card.number === 12 && audience !== 'public') {
      const visibleMemories = getMemoriesForAudience(input.data.memories, audience);
      if (visibleMemories.length > 0) {
        lines.push('#### 月度补录明细', '');
        for (const m of visibleMemories) {
          const darkNote = isDarkMemory(m) ? ' · 无痕暗卡，不挂任何证据' : '';
          const sensoryPart = m.sensory?.trim() ? `；感官：${escapeMarkdown(m.sensory)}` : '';
          lines.push(`- **${escapeMarkdown(memoryTitleLabel(m))}**（${escapeMarkdown(memoryDateLabel(m))}${darkNote}）：${escapeMarkdown(m.text)}${sensoryPart}`);
        }
        lines.push('');
      }
    }
    lines.push(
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
