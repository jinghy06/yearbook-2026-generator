import { useState, type KeyboardEvent } from 'react';
import { DEFAULT_USER_TEXT_PLACEHOLDER, getMemoriesForAudience, PROJECT_STATE_LABELS } from '../lib/cards';
import {
  PRIVACY_OPTIONS,
  STATUS_BADGE,
  isCardHidden,
  type StudioAction,
} from '../hooks/studioState';
import type { PrivacyLevel, StoryCard, YearbookData } from '../types/yearbook';
import { LegendShape, MemoryList, PrivacyBadge, StatusBadge, TagBadge } from './common';

export interface CardStudioProps {
  data: YearbookData;
  cards: StoryCard[];
  selectedCardId: string;
  onDispatch: (action: StudioAction) => void;
  onGoExport: (cardId: string) => void;
}

function renderMetricValue(value: number | string | null): string {
  if (value === null) return '—';
  if (typeof value === 'number') return Number.isInteger(value) ? String(value) : value.toFixed(3).replace(/0+$/, '').replace(/\.$/, '');
  return value;
}

export default function CardStudio({ data, cards, selectedCardId, onDispatch, onGoExport }: CardStudioProps) {
  const [side, setSide] = useState<'front' | 'back'>('front');
  const [showBoth, setShowBoth] = useState(false);
  const card = cards.find((item) => item.id === selectedCardId) ?? cards[0];
  const hidden = isCardHidden(data, card.id);
  const override = data.cardOverrides.find((item) => item.cardId === card.id);
  const hasOverride = Boolean(
    override && (override.userText !== undefined || override.privacy !== undefined || override.hidden),
  );
  const index = cards.findIndex((item) => item.id === card.id);

  const stepCard = (delta: number) => {
    const nextIndex = (index + delta + cards.length) % cards.length;
    onDispatch({ type: 'open-card', cardId: cards[nextIndex].id });
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const tag = (event.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      stepCard(1);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      stepCard(-1);
    }
  };

  const metricEntries = Object.entries(card.metrics).filter(([, value]) => value === null || typeof value === 'string' || typeof value === 'number');

  const frontPanel = (
    <div className="ticket-face ticket-front">
      <div className="ticket-topline">
        <span className="ticket-no">{`NO.${String(card.number).padStart(2, '0')} / 12`}</span>
        <span className="mono-tag">{card.actTitle}</span>
      </div>
      <div className="perforation" aria-hidden="true" />
      <div className="card-tag-row">
        <TagBadge tag={card.primaryTag} />
        <PrivacyBadge level={card.privacy} />
        <StatusBadge status={card.status} hidden={hidden} />
      </div>
      <div className="symbol-stamp" aria-hidden="true">{card.front.symbol.slice(0, 1)}</div>
      <h3 className="ticket-title">{card.title}</h3>
      <p className="ticket-headline">{card.front.headline}</p>
      <blockquote className="ticket-quote">{card.front.userText}</blockquote>
      {card.id === 'card-08' ? (
        <dl className="six-state-strip">
          {Object.entries(PROJECT_STATE_LABELS).map(([key, label]) => {
            const metricKey = key === 'long_running' ? 'stateLongRunning'
              : key === 'in_progress' ? 'stateInProgress'
                : key === 'laid_down' ? 'stateLaidDown'
                  : `state${key.charAt(0).toUpperCase()}${key.slice(1)}`;
            return (
              <div key={key}>
                <dt>{label}</dt>
                <dd>{String(card.metrics[metricKey] ?? 0)}</dd>
              </div>
            );
          })}
        </dl>
      ) : null}
      <p className="visual-note">票面符号：{card.front.symbol} · {card.front.visualNote}</p>
      <div className="ticket-stub">
        <span>{card.isDemo ? '虚构演示样本' : `${data.year} 个人年结`}</span>
        <span>{STATUS_BADGE[card.status]}</span>
      </div>
    </div>
  );

  const backPanel = (
    <div className="ticket-face ticket-back">
      <div className="ticket-topline">
        <span className="ticket-no">{`NO.${String(card.number).padStart(2, '0')} · 审计背面`}</span>
        <span className="mono-tag">BACK / AUDIT</span>
      </div>
      <div className="perforation" aria-hidden="true" />
      <h4>图例与分档</h4>
      <table className="legend-table">
        <thead>
          <tr><th scope="col">图例（形状区分）</th><th scope="col">数值 / 说明</th></tr>
        </thead>
        <tbody>
          {card.back.legend.map((item, idx) => (
            <tr key={`${item.label}-${idx}`}>
              <td><LegendShape shape={item.shape} />{item.label}</td>
              <td>{item.value}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="audit-block">
        <h5>公式</h5>
        <p>{card.back.formula}</p>
        <h5>分母说明</h5>
        <p>{card.back.denominatorNote}</p>
        <h5>核心指标读数</h5>
        <dl className="metrics-dl">
          {metricEntries.map(([key, value]) => (
            <div key={key}>
              <dt>{key}</dt>
              <dd>{renderMetricValue(value)}</dd>
            </div>
          ))}
        </dl>
        <h5>数据覆盖</h5>
        <p>{card.back.coverage.length ? card.back.coverage.join('；') : '暂无已接入覆盖声明'}</p>
        <h5>未接入来源</h5>
        <p>{card.back.missingSources.length ? card.back.missingSources.join('；') : '当前声明口径内无额外缺口标记'}</p>
        <h5>排除项</h5>
        <ul>{card.back.exclusions.map((item) => <li key={item}>{item}</li>)}</ul>
        <h5>边界与红线</h5>
        <ul>{card.back.boundaries.map((item) => <li key={item}>{item}</li>)}</ul>
        <h5>证据编号（{card.evidenceIds.length} 个）</h5>
        <p className="evidence-ids-text">
          {card.evidenceIds.length ? card.evidenceIds.join('、') : '无直接证据编号（纯补录或待补录）'}
        </p>
      </div>
    </div>
  );

  return (
    <div className="card-studio">
      <div className="section-heading-row">
        <div>
          <p className="kicker">DOUBLE-SIDED TICKET · 实时重算</p>
          <h2>卡片预览与编辑</h2>
        </div>
        <p className="field-hint">支持键盘左右方向键（← / →）切换卡片（输入框聚焦时不会触发）。</p>
      </div>

      <nav className="card-number-nav" aria-label="选择要编辑的卡片">
        {cards.map((item) => {
          const itemHidden = isCardHidden(data, item.id);
          const active = item.id === card.id;
          return (
            <button
              key={item.id}
              type="button"
              className={`card-number-btn ${active ? 'is-active' : ''} ${itemHidden ? 'is-hidden' : ''}`}
              aria-current={active ? 'true' : undefined}
              onClick={() => onDispatch({ type: 'open-card', cardId: item.id })}
              title={`${item.title} · ${STATUS_BADGE[item.status]}${itemHidden ? ' · 已隐藏' : ''}`}
            >
              {String(item.number).padStart(2, '0')}
              <span className="card-number-dot" aria-hidden="true">{itemHidden ? '隐' : item.status === 'ready' ? '●' : item.status === 'degraded_cases' ? '◐' : '○'}</span>
            </button>
          );
        })}
      </nav>

      <div className="card-studio-layout">
        <div className="card-preview-column" onKeyDown={handleKeyDown}>
          <div className="preview-toolbar">
            <div className="button-row">
              <button type="button" className="btn btn-ghost btn-small" onClick={() => stepCard(-1)} aria-label="上一张卡片">
                ← 上一张
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-small"
                onClick={() => { setShowBoth(false); setSide(side === 'front' ? 'back' : 'front'); }}
                aria-pressed={side === 'back' && !showBoth}
              >
                {side === 'front' && !showBoth ? '翻到背面 · 看公式分母' : '翻回正面 · 看票面'}
              </button>
              <button type="button" className="btn btn-ghost btn-small" onClick={() => stepCard(1)} aria-label="下一张卡片">
                下一张 →
              </button>
            </div>
            <label className="checkbox-inline">
              <input type="checkbox" name="showBothFaces" checked={showBoth} onChange={(event) => setShowBoth(event.target.checked)} />
              正背双面并排
            </label>
          </div>

          {hidden ? (
            <div className="alert-box alert-warn" role="note">
              <strong>此卡当前为隐藏状态。</strong>
              <p>隐藏卡不会进入导出 HTML / Markdown / 打印册，但覆盖内容仍保存在项目 JSON 里。</p>
              <button type="button" className="btn btn-secondary btn-small" onClick={() => onDispatch({ type: 'set-card-hidden', cardId: card.id, hidden: false })}>
                恢复此卡进入导出
              </button>
            </div>
          ) : null}

          <div className={`ticket-pair ${showBoth ? 'show-both' : ''}`}>
            {showBoth || side === 'front' ? frontPanel : null}
            {showBoth || side === 'back' ? backPanel : null}
          </div>

          {card.number === 12 ? (
            <section className="panel-card card-12-memory-preview" aria-label="第 12 卡补录明细预览">
              <h4>十二个月补录明细（本人预览）</h4>
              <p className="field-hint">本人预览展示全部补录与暗卡；导出时按各条记忆的可见范围、旁观者同意与受众档位过滤。</p>
              <MemoryList memories={getMemoriesForAudience(data.memories, 'self')} />
            </section>
          ) : null}
        </div>

        <aside className="card-editor-panel" aria-labelledby="card-editor-heading">
          <h3 id="card-editor-heading">编辑第 {card.number} 卡 · {card.title}</h3>
          <p className="field-hint">每次输入都会立即写入内存并重算卡片指标与预览，不需要点保存。</p>

          <form onSubmit={(event) => event.preventDefault()}>
            <div className="field-group">
              <label htmlFor={`user-text-${card.id}`} className="field-label">本人正文（一句话，替换票面签名句）</label>
              <textarea
                id={`user-text-${card.id}`}
                name="userText"
                rows={5}
                value={override?.userText ?? ''}
                placeholder={card.front.userText !== DEFAULT_USER_TEXT_PLACEHOLDER ? card.front.userText : DEFAULT_USER_TEXT_PLACEHOLDER}
                onChange={(event) => onDispatch({ type: 'set-card-user-text', cardId: card.id, userText: event.target.value })}
              />
              <p className="field-hint">
                {override?.userText?.trim()
                  ? '当前票面使用你填写的覆盖正文；清空输入框将回落到默认占位提示。'
                  : card.front.userText !== DEFAULT_USER_TEXT_PLACEHOLDER
                    ? `未填写覆盖时，票面展示默认文案：「${card.front.userText}」`
                    : '机器不代写感受；空白时票面显示“待本人补写”提示。'}
              </p>
            </div>

            <fieldset className="radio-fieldset">
              <legend>隐私档位（决定进入哪些受众版本）</legend>
              {PRIVACY_OPTIONS.map((option) => (
                <label key={option.value} className="radio-card">
                  <input
                    type="radio"
                    name={`privacy-${card.id}`}
                    value={option.value}
                    checked={card.privacy === option.value}
                    onChange={() => onDispatch({ type: 'set-card-privacy', cardId: card.id, privacy: option.value as PrivacyLevel })}
                  />
                  <span>
                    <strong>{option.label}</strong>
                    <small>{option.description}</small>
                  </span>
                </label>
              ))}
            </fieldset>

            <div className="editor-action-stack">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => onDispatch({ type: 'set-card-hidden', cardId: card.id, hidden: !hidden })}
                aria-pressed={hidden}
              >
                {hidden ? '恢复此卡（取消隐藏）' : '隐藏此卡（不进导出）'}
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                disabled={!hasOverride}
                onClick={() => onDispatch({ type: 'reset-card-override', cardId: card.id })}
              >
                重置覆盖（恢复默认正文/隐私/显示）
              </button>
              <button type="button" className="btn btn-primary" onClick={() => onGoExport(card.id)}>
                去导出中心导出此卡 →
              </button>
            </div>
          </form>
        </aside>
      </div>
    </div>
  );
}
