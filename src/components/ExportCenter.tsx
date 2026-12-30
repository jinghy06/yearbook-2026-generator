import { useEffect, useMemo, useRef, useState } from 'react';
import {
  downloadTextFile,
  exportProjectJson,
  prepareCardsForAudienceWithMemories,
  renderMarkdownExport,
  renderStandaloneHtml,
} from '../lib/export';
import {
  canvasToPngBlob,
  downloadShareCardPng,
  drawShareCard,
  SHARE_CARD_HEIGHT,
  SHARE_CARD_WIDTH,
} from '../lib/shareCard';
import { PRIVACY_OPTIONS, type StudioAction } from '../hooks/studioState';
import type { PrivacyLevel, StoryCard, YearbookData } from '../types/yearbook';
import { PrivacyBadge, StatusBadge } from './common';
import PrintBooklet, { AUDIENCE_LABEL } from './PrintBooklet';
import { buildStoryScenes } from '../lib/story';

export interface ExportCenterProps {
  data: YearbookData;
  rawCards: StoryCard[];
  allCards: StoryCard[];
  audience: PrivacyLevel;
  preferredCardId: string;
  screenPreview: boolean;
  onAudienceChange: (audience: PrivacyLevel) => void;
  onToggleScreenPreview: () => void;
  onDispatch: (action: StudioAction) => void;
}

export default function ExportCenter({
  data,
  rawCards,
  allCards,
  audience,
  preferredCardId,
  screenPreview,
  onAudienceChange,
  onToggleScreenPreview,
  onDispatch,
}: ExportCenterProps) {
  const audienceCards = useMemo(() => prepareCardsForAudienceWithMemories(data, rawCards, audience), [data, rawCards, audience]);
  const storySceneCount = useMemo(() => buildStoryScenes(data, audience).length, [data, audience]);
  const [pngCardId, setPngCardId] = useState(preferredCardId);
  const [notice, setNotice] = useState('');
  const [pngError, setPngError] = useState('');
  const [exportingPng, setExportingPng] = useState(false);
  const [exportingStory, setExportingStory] = useState(false);
  const [storyExportError, setStoryExportError] = useState('');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const pngCard = audienceCards.find((card) => card.id === pngCardId) ?? audienceCards[0];

  useEffect(() => {
    if (!pngCard) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      drawShareCard(canvas, pngCard, {
        demoLabel: data.isFictionalDemo ? '虚构演示' : undefined,
        data,
        audience,
      });
    } catch {
      // Canvas preview unavailable (e.g. non-DOM test environment); export button surfaces errors explicitly.
    }
  }, [pngCard, data, audience]);

  const allowedCardIds = new Set(audienceCards.map((card) => card.id));
  const hiddenCount = allCards.filter((card) => {
    const rawOverride = data.cardOverrides.find((o) => o.cardId === card.id);
    return Boolean(rawOverride?.hidden);
  }).length;
  const filteredByPrivacy = allCards.filter((card) => {
    const rawOverride = data.cardOverrides.find((o) => o.cardId === card.id);
    return !rawOverride?.hidden && !allowedCardIds.has(card.id);
  }).length;

  const exportHtml = () => {
    const html = renderStandaloneHtml({ data, cards: rawCards, audience });
    downloadTextFile(`${data.year}-yearbook-${audience}.html`, html, 'text/html');
    setNotice(`独立 HTML 已生成下载（${audienceCards.length} 张卡，完全离线自包含）。`);
  };

  const exportStoryHtml = async () => {
    setStoryExportError('');
    setExportingStory(true);
    try {
      const { renderStoryHtml } = await import('../lib/storyExport');
      const html = renderStoryHtml({ data, audience });
      downloadTextFile(`${data.year}-annual-report-${audience}.html`, html, 'text/html');
      setNotice(`年度报告 HTML 已生成下载（${storySceneCount} 页，受众：${AUDIENCE_LABEL[audience]}，完全离线自包含）。`);
    } catch (err) {
      setStoryExportError(err instanceof Error ? err.message : String(err));
    } finally {
      setExportingStory(false);
    }
  };

  const exportMarkdown = () => {
    const md = renderMarkdownExport({ data, cards: rawCards, audience });
    downloadTextFile(`${data.year}-yearbook-${audience}.md`, md, 'text/markdown');
    setNotice(`Markdown 年结已生成下载（受众：${AUDIENCE_LABEL[audience]}）。`);
  };

  const exportJson = () => {
    downloadTextFile(`${data.year}-yearbook-project.json`, exportProjectJson(data), 'application/json');
    onDispatch({ type: 'mark-saved', notice: '项目 JSON 已导出，当前未导出修改已落盘保存。' });
    setNotice('项目 JSON 已导出，完整包含补录、暗卡与覆盖，请妥善本地保存。');
  };

  const exportPng = async () => {
    setPngError('');
    setExportingPng(true);
    try {
      if (!pngCard || !canvasRef.current) {
        throw new Error('当前受众下没有可导出的卡片。请切换受众档位，或将某张卡提升为对应隐私档位。');
      }
      const canvas = canvasRef.current;
      drawShareCard(canvas, pngCard, {
        demoLabel: data.isFictionalDemo ? '虚构演示' : undefined,
        data,
        audience,
      });
      const blob = await canvasToPngBlob(canvas);
      downloadShareCardPng(blob, `${data.year}-NO${String(pngCard.number).padStart(2, '0')}-1080x1920.png`);
      setNotice(`第 ${pngCard.number} 卡《${pngCard.title}》1080×1920 PNG 已生成下载。`);
    } catch (err) {
      setPngError(err instanceof Error ? err.message : String(err));
    } finally {
      setExportingPng(false);
    }
  };

  const handlePrint = () => {
    if (typeof window !== 'undefined' && typeof window.print === 'function') {
      window.print();
    }
  };

  return (
    <div className="export-center">
      <div className="section-heading-row">
        <div>
          <p className="kicker">DELIVERY · 三次独立构建</p>
          <h2>导出中心</h2>
        </div>
        <span className="mono-tag">当前受众出卡 {audienceCards.length} / 12</span>
      </div>

      <section className="panel-card audience-panel" aria-labelledby="audience-heading">
        <h3 id="audience-heading">第一步：选择导出受众</h3>
        <div className="audience-radio-grid" role="radiogroup" aria-label="导出受众档位">
          {PRIVACY_OPTIONS.map((option) => (
            <label key={option.value} className={`radio-card audience-card ${audience === option.value ? 'is-selected' : ''}`}>
              <input
                type="radio"
                name="export-audience"
                value={option.value}
                checked={audience === option.value}
                onChange={() => onAudienceChange(option.value)}
              />
              <span>
                <strong>{option.label}</strong>
                <small>{option.description}</small>
              </span>
            </label>
          ))}
        </div>
        <div className="audience-summary">
          <p><strong>当前档位：</strong>{AUDIENCE_LABEL[audience]}</p>
          <p>放行 {audienceCards.length} 张 · 隐私档位拦截 {filteredByPrivacy} 张 · 已隐藏排除 {hiddenCount} 张。</p>
          {audience !== 'self' ? (
            <p className="field-hint">
              朋友版与公开版使用核心白名单投影：不输出精确金额、精确时刻、商户明细、私库名、原文或证据编号，卡片正文会被替换为粗粒度说明。
            </p>
          ) : (
            <p className="field-hint">私享完整版包含精确金额与原文，仅限本机打开，请勿直接发布到公网。</p>
          )}
          {data.isFictionalDemo ? (
            <p className="field-hint">当前为虚构演示数据，导出成品会自动带上“虚构演示”标注。</p>
          ) : null}
        </div>
      </section>

      <section className="panel-card story-export-panel" aria-labelledby="story-export-heading">
        <div>
          <p className="kicker">DEFAULT VIEW · {storySceneCount} 页年度报告</p>
          <h3 id="story-export-heading">年度报告 HTML</h3>
          <p className="field-hint">
            按当前记录生成单文件离线 H5，没有记录的主题自动留空。私享版含本人改写与照片，朋友版保留照片但替换本人改写，公开版剥离照片与改写。
          </p>
        </div>
        <div>
          <button type="button" className="btn btn-primary" aria-label="导出年度报告 HTML" disabled={exportingStory} aria-busy={exportingStory} onClick={exportStoryHtml}>
            {exportingStory ? '正在生成报告…' : `导出 ${storySceneCount} 页年度报告 HTML`}
          </button>
          {storyExportError ? <p className="field-error" role="alert">{storyExportError}</p> : null}
        </div>
      </section>

      <div className="export-buttons-grid">
        <article className="export-action-card">
          <span className="mono-tag">FORMAT 01 · HTML</span>
          <h3>独立离线 HTML</h3>
          <p>单文件自包含样式与内容，带严格 CSP（禁脚本、禁外链），断网双击即可打开。</p>
          <button type="button" className="btn btn-primary" onClick={exportHtml}>导出独立 HTML</button>
        </article>

        <article className="export-action-card">
          <span className="mono-tag">FORMAT 02 · MARKDOWN</span>
          <h3>Markdown 年结</h3>
          <p>适合归档到本地笔记库；已转义 HTML 与 Markdown 控制符，按所选受众投影。</p>
          <button type="button" className="btn btn-primary" onClick={exportMarkdown}>导出 Markdown</button>
        </article>

        <article className="export-action-card">
          <span className="mono-tag">FORMAT 03 · ARCHIVE JSON</span>
          <h3>项目 JSON（完整备份）</h3>
          <p>包含全部原始记录、补录、暗卡与覆盖（不受上方受众限制），可用于下次完整恢复。</p>
          <button type="button" className="btn btn-secondary" onClick={exportJson}>导出项目 JSON 并标记已保存</button>
        </article>

        <article className="export-action-card">
          <span className="mono-tag">FORMAT 04 · PRINT / PDF</span>
          <h3>A5 打印小册 / PDF</h3>
          <p>通过浏览器打印排版为 A5 竖版页面；在打印对话框中选择“另存为 PDF”即可得到 PDF。</p>
          <div className="button-column">
            <button type="button" className="btn btn-primary" onClick={handlePrint}>打印 / 另存为 A5 PDF</button>
            <button type="button" className="btn btn-ghost btn-small" onClick={onToggleScreenPreview} aria-pressed={screenPreview}>
              {screenPreview ? '收起屏幕上的 A5 预览' : '在屏幕上预览 A5 版式'}
            </button>
          </div>
        </article>
      </div>

      <section className="panel-card png-export-panel" aria-labelledby="png-export-heading">
        <div className="png-preview-wrap">
          <div className="png-canvas-frame">
            <canvas
              ref={canvasRef}
              width={SHARE_CARD_WIDTH}
              height={SHARE_CARD_HEIGHT}
              aria-label={pngCard ? `第 ${pngCard.number} 卡分享图预览：${pngCard.title}` : '暂无分享图预览'}
            />
          </div>
        </div>
        <div className="png-controls">
          <p className="kicker">FORMAT 05 · NATIVE CANVAS</p>
          <h3 id="png-export-heading">当前卡 1080 × 1920 PNG</h3>
          <p className="field-hint">使用核心 Canvas 绘制函数直接生成 9:16 像素图，不经过网页截图，不含元数据与外部资源。预览卡同样受当前受众档位约束。</p>
          {audienceCards.length > 0 ? (
            <>
              <div className="field-group">
                <label htmlFor="png-card-select" className="field-label">选择要绘制为分享图的卡片</label>
                <select id="png-card-select" name="pngCardId" value={pngCard?.id ?? ''} onChange={(e) => setPngCardId(e.target.value)}>
                  {audienceCards.map((card) => (
                    <option key={card.id} value={card.id}>
                      NO.{String(card.number).padStart(2, '0')} · {card.title}（{card.privacy}）
                    </option>
                  ))}
                </select>
              </div>
              <p className="field-hint">当前绘制：NO.{pngCard ? String(pngCard.number).padStart(2, '0') : '--'} · {pngCard?.title}</p>
              <button type="button" className="btn btn-primary" disabled={exportingPng || !pngCard} onClick={exportPng}>
                {exportingPng ? '正在绘制 PNG…' : '导出当前卡 1080×1920 PNG'}
              </button>
            </>
          ) : (
            <p className="empty-note">当前受众下没有已放行的卡片。可将某张卡隐私设为 public，或切换回 self 私享版。</p>
          )}
          {pngError ? <p className="field-error" role="alert">{pngError}</p> : null}
        </div>
      </section>

      <section className="panel-card" aria-labelledby="privacy-audit-heading">
        <h3 id="privacy-audit-heading">逐卡隐私检查清单</h3>
        <p className="field-hint">对照上方选择的受众，检查每一张卡的原始档位、隐藏标记与实际放行结果。</p>
        <div className="table-scroll">
          <table className="coverage-table privacy-audit-table">
            <thead>
              <tr>
                <th scope="col">卡片</th>
                <th scope="col">就绪状态</th>
                <th scope="col">本人设定档位</th>
                <th scope="col">在此受众下</th>
                <th scope="col">导出处理</th>
              </tr>
            </thead>
            <tbody>
              {allCards.map((card) => {
                const hidden = Boolean(data.cardOverrides.find((o) => o.cardId === card.id)?.hidden);
                const allowed = allowedCardIds.has(card.id);
                return (
                  <tr key={card.id}>
                    <th scope="row">NO.{String(card.number).padStart(2, '0')} {card.title}</th>
                    <td><StatusBadge status={card.status} hidden={hidden} /></td>
                    <td><PrivacyBadge level={card.privacy} /></td>
                    <td>
                      <span className={`status-badge ${allowed ? 'status-ready' : 'status-awaiting_input'}`}>
                        {allowed ? '会导出' : hidden ? '因隐藏排除' : '因隐私档位排除'}
                      </span>
                    </td>
                    <td className="audit-mode-text">
                      {allowed ? (audience === 'self' ? '完整原文与精确数值（私享）' : '白名单粗粒度投影，原文与金额省略') : hidden ? '不进入任何导出成品' : '切换受众或调整卡片档位后可放行'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {screenPreview ? (
        <section className="panel-card a5-screen-preview-panel" aria-label="A5 版式屏幕预览">
          <div className="section-heading-row">
            <h3>A5 版式屏幕预览</h3>
            <span className="mono-tag">与打印输出同一投影与分页组件</span>
          </div>
          <PrintBooklet data={data} cards={rawCards} audience={audience} screenPreview />
        </section>
      ) : null}

      <div className="export-notice-bar" aria-live="polite" role="status">
        {notice ? <p>{notice}</p> : <p className="field-hint">所有导出均在本地内存生成 Blob 后触发浏览器下载，不会向服务器发送任何内容。</p>}
      </div>
    </div>
  );
}
