import { useMemo, useState, type ChangeEvent } from 'react';
import { createFictionalSampleYearbook } from './data/sample';
import { computeAgentMetrics } from './lib/agent';
import { generateStoryCards, PROJECT_STATE_LABELS } from './lib/cards';
import { computeFinanceMetrics } from './lib/finance';
import { computeGitMetrics } from './lib/git';
import { downloadTextFile, exportProjectJson, renderMarkdownExport, renderStandaloneHtml } from './lib/export';
import { importYearbookJson } from './lib/import';
import type { YearbookData } from './types/yearbook';

const STATUS_TEXT = {
  ready: '证据就绪',
  degraded_cases: '样本不足 · 真实案例',
  awaiting_input: '待本人补录',
} as const;

function yuan(cents: number): string {
  return `¥${(cents / 100).toFixed(2)}`;
}

export default function App() {
  const [data, setData] = useState<YearbookData>(() => createFictionalSampleYearbook());
  const [error, setError] = useState<string>('');
  const [showBacks, setShowBacks] = useState(true);

  const cards = useMemo(() => generateStoryCards(data), [data]);
  const finance = useMemo(() => computeFinanceMetrics(data.transactions, { year: data.year }), [data]);
  const agent = useMemo(() => computeAgentMetrics(data.agentEvents, { year: data.year }), [data]);
  const git = useMemo(
    () => computeGitMetrics(data.gitCommits, { year: data.year, timeZone: data.timeZone, settings: data.settings, pullRequests: data.gitPullRequests }),
    [data],
  );

  const handleImport = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const imported = importYearbookJson(await file.text());
      setData(imported);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      event.target.value = '';
    }
  };

  const groupedActs = useMemo(() => {
    const acts: Array<{ id: string; title: string }> = [];
    for (const card of cards) {
      if (!acts.some((act) => act.id === card.actId)) acts.push({ id: card.actId, title: card.actTitle });
    }
    return acts;
  }, [cards]);

  return (
    <div className="app-shell">
      <header className="site-header">
        <div className="kicker">YEARBOOK GENERATOR · LOCAL FIRST</div>
        <h1>{data.title}</h1>
        <p className="slogan">机器留痕，人来署名。</p>
        <p className="lede">
          当前为最小核心冒烟页。所有解析、计算与导出都在浏览器本地完成，不上传任何账单、日志或代码记录。
        </p>
        {data.isFictionalDemo ? (
          <div className="demo-banner" role="note">
            <strong>虚构演示数据</strong>
            <span>{data.demoNotice}</span>
          </div>
        ) : null}
      </header>

      <section className="toolbar" aria-label="本地数据与导出">
        <div className="toolbar-group">
          <label className="file-label">
            导入本地项目 JSON
            <input type="file" accept=".json,application/json" onChange={handleImport} />
          </label>
          <button type="button" className="secondary" onClick={() => { setData(createFictionalSampleYearbook()); setError(''); }}>
            恢复虚构演示
          </button>
          <label className="toggle-label">
            <input type="checkbox" checked={showBacks} onChange={(e) => setShowBacks(e.target.checked)} />
            展开审计背面
          </label>
        </div>
        <div className="toolbar-group">
          <button type="button" onClick={() => downloadTextFile(`${data.year}-yearbook.html`, renderStandaloneHtml({ data, cards }), 'text/html')}>
            导出独立 HTML
          </button>
          <button type="button" onClick={() => downloadTextFile(`${data.year}-yearbook.md`, renderMarkdownExport({ data, cards }), 'text/markdown')}>
            导出 Markdown
          </button>
          <button type="button" className="secondary" onClick={() => downloadTextFile(`${data.year}-yearbook.json`, exportProjectJson(data), 'application/json')}>
            导出项目 JSON
          </button>
        </div>
        {error ? <pre className="error-box" role="alert">{error}</pre> : null}
      </section>

      <section className="metrics-strip" aria-label="核心口径摘要">
        <div>
          <span>日常净消费（分口径）</span>
          <strong>{yuan(finance.netConsumptionCents)}</strong>
          <small>已排除转账/还款/理财本金 {yuan(finance.excludedMoneyMovementCents)}</small>
        </div>
        <div>
          <span>API 等价估算 ≠ 实付</span>
          <strong>{yuan(agent.cost.apiEquivalentEstimateCents)}</strong>
          <small>显式实付字段合计 {yuan(agent.cost.directPaidCents)}；订阅以账单为准</small>
        </div>
        <div>
          <span>非 Bot 提交归因分母</span>
          <strong>{git.attributionDenominator} 个</strong>
          <small>CI bot {git.byBucket.ci_bot} 个已剔除；未知归因保留</small>
        </div>
      </section>

      <main>
        {groupedActs.map((act) => (
          <section key={act.id} className="act-section">
            <h2>{act.title}</h2>
            <div className="cards-grid">
              {cards.filter((card) => card.actId === act.id).map((card) => (
                <article key={card.id} className="yearbook-card">
                  <div className="card-front">
                    <div className="card-topline">
                      <span>{`NO.${String(card.number).padStart(2, '0')}`}</span>
                      <span>{STATUS_TEXT[card.status]}</span>
                    </div>
                    <div className="tag-row">
                      <span className={`tag tag-${card.primaryTag}`}>{card.primaryTag}</span>
                      <span className="symbol-label">{card.front.symbol}</span>
                    </div>
                    <h3>{card.title}</h3>
                    <p className="headline">{card.front.headline}</p>
                    <blockquote>{card.front.userText}</blockquote>
                    <p className="visual-note">{card.front.visualNote}</p>
                    {card.id === 'card-08' ? (
                      <ul className="mini-legend">
                        {Object.entries(PROJECT_STATE_LABELS).map(([key, label]) => (
                          <li key={key}>{label}：{String(card.metrics[`state${key === 'long_running' ? 'LongRunning' : key === 'in_progress' ? 'InProgress' : key === 'laid_down' ? 'LaidDown' : key.charAt(0).toUpperCase() + key.slice(1)}`] ?? 0)}</li>
                        ))}
                      </ul>
                    ) : null}
                  </div>
                  {showBacks ? (
                    <div className="card-back">
                      <table>
                        <tbody>
                          {card.back.legend.map((item, index) => (
                            <tr key={`${item.label}-${index}`}>
                              <th scope="row">{item.label}</th>
                              <td>{item.value}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      <details>
                        <summary>公式、分母与排除项</summary>
                        <p><strong>公式：</strong>{card.back.formula}</p>
                        <p><strong>分母：</strong>{card.back.denominatorNote}</p>
                        <p><strong>证据数：</strong>{card.evidenceIds.length} 个编号</p>
                        {card.back.exclusions.length > 0 ? (
                          <ul>{card.back.exclusions.map((item) => <li key={item}>{item}</li>)}</ul>
                        ) : null}
                        <p><strong>边界：</strong>{card.back.boundaries.join('；')}</p>
                      </details>
                    </div>
                  ) : null}
                </article>
              ))}
            </div>
          </section>
        ))}
      </main>

      <footer className="site-footer">
        <span>本地离线运行 · 无远程字体 · 无分析脚本 · 无数据上传</span>
        <span>已生成 {cards.length} / 12 张双面卡</span>
      </footer>
    </div>
  );
}
