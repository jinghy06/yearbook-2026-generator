import { useMemo, useState } from 'react';
import { createFictionalSampleYearbook, FICTIONAL_DEMO_NOTICE } from '../data/sample';
import { generateStoryCards } from '../lib/cards';
import { STATUS_BADGE } from '../hooks/studioState';
import { PrivacyBadge, TextFilePicker } from './common';

export interface LandingPageProps {
  hasSession: boolean;
  dirty: boolean;
  error: string;
  onLoadDemo: () => void;
  onCreateBlank: (year: number) => void;
  onImportJsonText: (text: string, filename: string) => void;
  onError: (message: string) => void;
  onResume: () => void;
}

const ACT_INTROS: Record<string, string> = {
  '第一幕 · 钱与日常': '消费、仪式与订阅：钱去了哪里，日常怎样变形。',
  '第二幕 · 委托与协作': '把多少事交给 Agent：介入、翻车与留下的痕迹。',
  '第三幕 · 项目与归因': '项目的六种状态，人与 Agent 的边界与留白。',
  '第四幕 · 同日与补录': '同一天的卷宗、十二个月的记忆与只属于本人的暗卡。',
};

export default function LandingPage({
  hasSession,
  dirty,
  error,
  onLoadDemo,
  onCreateBlank,
  onImportJsonText,
  onError,
  onResume,
}: LandingPageProps) {
  const [blankYear, setBlankYear] = useState('2026');
  const [yearError, setYearError] = useState('');
  const previewSample = useMemo(() => createFictionalSampleYearbook(), []);
  const previewCards = useMemo(() => generateStoryCards(previewSample), [previewSample]);

  const acts = useMemo(() => {
    const list: Array<{ id: string; title: string }> = [];
    for (const card of previewCards) {
      if (!list.some((act) => act.id === card.actId)) list.push({ id: card.actId, title: card.actTitle });
    }
    return list;
  }, [previewCards]);

  const submitBlank = () => {
    const year = Number(blankYear);
    if (!Number.isInteger(year) || year < 1900 || year > 2200) {
      setYearError('年份须为 1900–2200 之间的整数。');
      return;
    }
    setYearError('');
    onCreateBlank(year);
  };

  return (
    <div className="landing-page">
      <header className="landing-hero">
        <div className="masthead-line">
          <span className="kicker">PERSONAL YEARBOOK STUDIO · 本地离线年结工作台</span>
          <span className="mono-tag">ISSUE 2026 · 双面票卡</span>
        </div>
        <div className="hero-grid">
          <div className="hero-main">
            <h1>{`2026 个人合订本`}</h1>
            <p className="slogan">机器留痕，人来署名。</p>
            <p className="lede">
              把账单、AI Agent 工作记录、Git 提交与只有本人记得的小事，装订成四幕十二张双面票卡。
              机器只摆证据、算清口径；感受、认领与公开范围，全部由你署名决定。
            </p>
          </div>
          <aside className="privacy-manifesto" aria-labelledby="privacy-manifesto-title">
            <div className="stamp-mark" aria-hidden="true">LOCAL<br />ONLY</div>
            <h2 id="privacy-manifesto-title">本地隐私承诺</h2>
            <ul>
              <li><strong>仅内存处理：</strong>所有解析、计算与渲染都在当前标签页内存中完成。</li>
              <li><strong>刷新即清空：</strong>不使用任何浏览器持久化存储；关闭或刷新页面前请先导出项目 JSON。</li>
              <li><strong>零外部请求：</strong>不联网上传数据，不加载外部字体、脚本或统计服务。</li>
              <li><strong>显式保存恢复：</strong>导出「项目 JSON」即可完整备份，随时在本地重新导入恢复。</li>
            </ul>
          </aside>
        </div>

        {hasSession ? (
          <div className="resume-banner" role="status">
            <span>{dirty ? '你有一份尚未导出的内存年结，修改仍保留。' : '你已有一个打开的年结。'}</span>
            <button type="button" className="btn btn-secondary" onClick={onResume}>继续当前年结</button>
          </div>
        ) : null}
      </header>

      <main className="landing-main">
        <section aria-labelledby="entry-heading">
          <div className="section-heading-row">
            <h2 id="entry-heading">选择起点，进入工作台</h2>
            <span className="mono-tag">三步之一 · 立即可用</span>
          </div>

          {error ? (
            <div className="alert-box alert-error" role="alert" aria-live="assertive">
              <strong>导入未完成</strong>
              <pre>{error}</pre>
            </div>
          ) : null}

          <div className="entry-grid">
            <article className="entry-card entry-demo">
              <div className="entry-ticket-top">
                <span className="mono-tag">ENTRY A</span>
                <span className="stamp-outline">虚构演示</span>
              </div>
              <h3>加载虚构演示年结</h3>
              <p>
                使用程序从零生成的完整示例：含 12 个月账单、Agent 事件、Git 提交、候选关联与暗卡，方便先体验编辑、认领与导出全流程。
              </p>
              <p className="demo-notice-text">{FICTIONAL_DEMO_NOTICE}</p>
              <button type="button" className="btn btn-primary" onClick={onLoadDemo}>
                加载虚构演示进入工作台
              </button>
            </article>

            <article className="entry-card">
              <div className="entry-ticket-top">
                <span className="mono-tag">ENTRY B</span>
                <span className="mono-tag">从 0 开始</span>
              </div>
              <h3>新建空白年结</h3>
              <p>
                不预填任何虚构记录。创建后通过数据工作台导入你自己的 CSV / JSON，或直接在“手动补录”里写下十二月记忆。
              </p>
              <div className="field-group">
                <label htmlFor="blank-year" className="field-label">统计年份</label>
                <input
                  id="blank-year"
                  name="blankYear"
                  type="number"
                  min={1900}
                  max={2200}
                  step={1}
                  value={blankYear}
                  aria-invalid={Boolean(yearError)}
                  aria-describedby={yearError ? 'blank-year-error' : undefined}
                  onChange={(event) => { setBlankYear(event.target.value); setYearError(''); }}
                />
                <div aria-live="polite" className="field-error">
                  {yearError ? <span id="blank-year-error">{yearError}</span> : null}
                </div>
              </div>
              <button type="button" className="btn btn-primary" onClick={submitBlank}>
                新建空白年结
              </button>
            </article>

            <article className="entry-card">
              <div className="entry-ticket-top">
                <span className="mono-tag">ENTRY C</span>
                <span className="mono-tag">恢复存档</span>
              </div>
              <h3>导入项目 JSON</h3>
              <p>
                选择此前在本工作台导出的「项目 JSON」文件。导入前会通过核心 schema 严格校验字段、时区与重复 ID，原样恢复所有补录与覆盖。
              </p>
              <TextFilePicker
                id="landing-json-file"
                label="选择本地项目 JSON 文件（仅本地读取）"
                accept=".json,application/json"
                onLoaded={onImportJsonText}
                onError={onError}
              />
              <p className="field-hint">文件不会离开你的电脑；如当前有未导出修改，替换前会再次向你确认。</p>
            </article>
          </div>
        </section>

        <section className="landing-preview" aria-labelledby="preview-index-heading">
          <div className="section-heading-row">
            <h2 id="preview-index-heading">四幕十二卡 · 票面预览目录</h2>
            <span className="field-hint">以下序列为虚构演示样本生成的预览</span>
          </div>
          {acts.map((act) => (
            <section key={act.id} className="preview-act">
              <h3>{act.title}</h3>
              <p className="act-intro">{ACT_INTROS[act.title]}</p>
              <div className="preview-ticket-grid">
                {previewCards.filter((card) => card.actId === act.id).map((card) => (
                  <article key={card.id} className="preview-ticket">
                    <div className="ticket-topline">
                      <span className="ticket-no">{`NO.${String(card.number).padStart(2, '0')}`}</span>
                      <span className={`status-badge status-${card.status}`}>{STATUS_BADGE[card.status]}</span>
                    </div>
                    <h4>{card.title}</h4>
                    <p>{card.front.headline}</p>
                    <div className="ticket-foot">
                      <PrivacyBadge level={card.privacy} />
                    </div>
                  </article>
                ))}
              </div>
            </section>
          ))}
        </section>
      </main>

      <footer className="site-footer">
        <span>暖纸油墨 × Riso 票根 · 所有资源本地化</span>
        <span>机器留痕，人来署名</span>
      </footer>
    </div>
  );
}
