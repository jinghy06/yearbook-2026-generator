import { useMemo } from 'react';
import { getMemoriesForAudience, isDarkMemory, memoryDateLabel, memoryTitleLabel } from '../lib/cards';
import { prepareCardsForAudienceWithMemories } from '../lib/export';
import type { PrivacyLevel, StoryCard, YearbookData } from '../types/yearbook';

export interface PrintBookletProps {
  data: YearbookData;
  cards: readonly StoryCard[];
  audience: PrivacyLevel;
  screenPreview: boolean;
}

export const AUDIENCE_LABEL: Record<PrivacyLevel, string> = {
  self: '私享完整版（仅限本人本地留存）',
  trusted: '指定朋友版（白名单粗粒度投影）',
  public: '公网粗粒度版（仅比例与宽档）',
};

export const AUDIENCE_DEMO_NOTICE = '本文件展示虚构演示数据，非真实个人事实。';

export default function PrintBooklet({ data, cards, audience, screenPreview }: PrintBookletProps) {
  const projected = useMemo(() => prepareCardsForAudienceWithMemories(data, cards, audience), [data, cards, audience]);
  const title = audience === 'self'
    ? data.title
    : audience === 'trusted'
      ? `${data.year} 年度agent报告 · 指定朋友版`
      : `${data.year} 年度agent报告 · 公开粗粒度版`;

  return (
    <div className={`print-booklet-wrap ${screenPreview ? 'is-screen-preview' : ''}`}>
      <section className="print-booklet" aria-label="A5 可打印小册">
        <div className="a5-cover">
          <p className="kicker">PERSONAL YEARBOOK · A5 BOOKLET</p>
          <h1>{title}</h1>
          <p className="slogan">机器留痕，人来署名。</p>
          <p>受众版本：{AUDIENCE_LABEL[audience]}</p>
          <p>本册收录 {projected.length} 张双面卡（隐藏卡与未通过该隐私档位的卡已物理排除）。</p>
          {data.isFictionalDemo ? (
            <p className="a5-notice">虚构演示数据：{audience === 'self' ? data.demoNotice : AUDIENCE_DEMO_NOTICE}</p>
          ) : null}
        </div>
        {projected.map((card) => (
          <article key={card.id} className="a5-card">
            <div className="a5-card-head">
              <span>NO.{String(card.number).padStart(2, '0')} / 12</span>
              <span>{card.actTitle}</span>
            </div>
            <h2>{card.title}</h2>
            <p className="a5-headline">{card.front.headline}</p>
            <blockquote className="a5-quote">{card.front.userText}</blockquote>
            {card.number === 12 && audience !== 'public' ? (() => {
              const memories = getMemoriesForAudience(data.memories, audience);
              if (memories.length === 0) return null;
              return (
                <div className="a5-memories">
                  <h3>月度补录明细</h3>
                  {memories.map((m) => (
                    <div key={m.id} className="a5-memory-item">
                      <p className="a5-memory-title">
                        <strong>{memoryTitleLabel(m)}</strong>
                        {isDarkMemory(m) ? '（暗卡，不挂证据）' : ''}
                        {m.skipped ? '（已跳过）' : ''}
                      </p>
                      <p className="a5-small">{memoryDateLabel(m)}</p>
                      {m.text.trim() ? <p className="a5-memory-text">{m.text}</p> : null}
                      {m.sensory?.trim() ? <p className="a5-small">感官：{m.sensory}</p> : null}
                    </div>
                  ))}
                </div>
              );
            })() : null}
            <table className="a5-legend">
              <tbody>
                {card.back.legend.slice(0, 5).map((item, idx) => (
                  <tr key={`${item.label}-${idx}`}>
                    <th scope="row">{item.label}</th>
                    <td>{item.value}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="a5-small"><strong>公式：</strong>{card.back.formula}</p>
            <p className="a5-small"><strong>分母：</strong>{card.back.denominatorNote}</p>
            <p className="a5-small">
              <strong>缺口与边界：</strong>
              {[...card.back.missingSources, ...card.back.boundaries].join('；') || '见原始记录口径说明'}
            </p>
          </article>
        ))}
      </section>
    </div>
  );
}
