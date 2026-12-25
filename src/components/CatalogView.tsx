import type { StoryCard, YearbookData } from '../types/yearbook';
import { isCardHidden } from '../hooks/studioState';
import { PrivacyBadge, StatusBadge, TagBadge } from './common';

export interface CatalogViewProps {
  data: YearbookData;
  cards: StoryCard[];
  financeNetCents: number;
  financeExcludedCents: number;
  agentApiCents: number;
  gitAttributionDenominator: number;
  onOpenCard: (cardId: string) => void;
  onToggleHidden: (cardId: string, hidden: boolean) => void;
  onNavigateSection: (section: 'data' | 'manual' | 'export') => void;
}

const ACT_DESCRIPTIONS: Record<string, string> = {
  'act-1': '账单与订阅回答“钱怎样流动”，但不能替生活下结论；钱移动与日常消费分开计算。',
  'act-2': '工具调用、权限快照与救场记录；分母不达标时降级为真实案例，不硬算 Pass@1。',
  'act-3': '冬眠与放下只由本人署名，归因保留 unknown，缺 PR 数据时明确标缺口。',
  'act-4': '把数字记录放回具体的一天与十二个月里；暗卡可以不挂任何证据。',
};

function formatYuan(cents: number): string {
  return `¥${(cents / 100).toFixed(2)}`;
}

export default function CatalogView({
  data,
  cards,
  financeNetCents,
  financeExcludedCents,
  agentApiCents,
  gitAttributionDenominator,
  onOpenCard,
  onToggleHidden,
  onNavigateSection,
}: CatalogViewProps) {
  const hiddenCount = cards.filter((card) => isCardHidden(data, card.id)).length;
  const publicCount = cards.filter((card) => !isCardHidden(data, card.id) && card.privacy === 'public').length;
  const trustedOrPublic = cards.filter((card) => !isCardHidden(data, card.id) && (card.privacy === 'trusted' || card.privacy === 'public')).length;
  const acts: Array<{ id: string; title: string }> = [];
  for (const card of cards) {
    if (!acts.some((act) => act.id === card.actId)) acts.push({ id: card.actId, title: card.actTitle });
  }

  return (
    <div className="catalog-view">
      <div className="section-heading-row">
        <div>
          <p className="kicker">ACT INDEX · 4 幕 / 12 卡</p>
          <h2>四幕十二卡目录</h2>
        </div>
        <p className="field-hint">点“编辑双面卡”修改本人正文、隐私档位或隐藏状态；所有修改实时重算。</p>
      </div>

      {data.isFictionalDemo ? (
        <div className="demo-banner" role="note">
          <strong>虚构演示数据</strong>
          <span>{data.demoNotice ?? '当前展示虚构样本，非真实个人事实。'}</span>
          <button type="button" className="btn btn-small btn-secondary" onClick={() => onNavigateSection('data')}>
            去清除演示并准备导入真实数据
          </button>
        </div>
      ) : null}

      <section className="metrics-strip" aria-label="核心指标口径摘要">
        <div>
          <span>日常净消费（CNY 口径）</span>
          <strong>{formatYuan(financeNetCents)}</strong>
          <small>已排除转账/还款/理财等本金流动 {formatYuan(financeExcludedCents)}</small>
        </div>
        <div>
          <span>API 等价估算 ≠ 实付</span>
          <strong>{formatYuan(agentApiCents)}</strong>
          <small>订阅与实付以账单为准，估算仅供内部参考</small>
        </div>
        <div>
          <span>非 Bot 提交归因分母</span>
          <strong>{gitAttributionDenominator} 个</strong>
          <small>CI bot 已剔除；无法确认的保留 unknown</small>
        </div>
        <div>
          <span>受众放行概览</span>
          <strong>{publicCount} / {trustedOrPublic}</strong>
          <small>public 可出 / trusted 及以上可出（共 12 张，隐藏 {hiddenCount} 张）</small>
        </div>
      </section>

      <div className="quick-entry-bar">
        <span>当前状态：{12 - hiddenCount} 张卡参与导出，{hiddenCount} 张已隐藏。</span>
        <div className="button-row">
          <button type="button" className="btn btn-ghost btn-small" onClick={() => onNavigateSection('manual')}>
            去手动补录与认领
          </button>
          <button type="button" className="btn btn-ghost btn-small" onClick={() => onNavigateSection('export')}>
            去导出中心做隐私检查
          </button>
        </div>
      </div>

      {acts.map((act) => {
        const actCards = cards.filter((card) => card.actId === act.id);
        return (
          <section key={act.id} className="catalog-act" aria-labelledby={`${act.id}-heading`}>
            <div className="act-header">
              <h3 id={`${act.id}-heading`}>{act.title}</h3>
              <p>{ACT_DESCRIPTIONS[act.id]}</p>
            </div>
            <div className="catalog-grid">
              {actCards.map((card) => {
                const hidden = isCardHidden(data, card.id);
                return (
                <article
                  key={card.id}
                  className={`catalog-card ${hidden ? 'is-hidden' : ''}`}
                  data-card-id={card.id}
                >
                  <div className="ticket-topline">
                    <span className="ticket-no">{`NO.${String(card.number).padStart(2, '0')}`}</span>
                    <StatusBadge status={card.status} hidden={hidden} />
                  </div>
                  <div className="card-tag-row">
                    <TagBadge tag={card.primaryTag} />
                    <PrivacyBadge level={card.privacy} />
                  </div>
                  <h4>{card.title}</h4>
                  <p className="card-headline">{card.front.headline}</p>
                  <blockquote className="card-quote">{card.front.userText}</blockquote>
                  <div className="card-evidence-meta">
                    <span>证据编号 {card.evidenceIds.length} 个</span>
                    {card.status === 'degraded_cases' && card.caseStudyIds.length > 0 ? (
                      <span> · 真实案例 {card.caseStudyIds.length} 个</span>
                    ) : null}
                  </div>
                  <div className="card-actions">
                    <button
                      type="button"
                      className="btn btn-primary btn-small"
                      onClick={() => onOpenCard(card.id)}
                      aria-label={`编辑第 ${card.number} 卡：${card.title}`}
                    >
                      编辑双面卡
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-small"
                      onClick={() => onToggleHidden(card.id, !hidden)}
                      aria-pressed={hidden}
                    >
                      {hidden ? '恢复此卡' : '隐藏此卡'}
                    </button>
                  </div>
                </article>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
