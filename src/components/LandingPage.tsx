import { useMemo, useState } from 'react';
import { createFictionalSampleYearbook, FICTIONAL_DEMO_NOTICE } from '../data/sample';
import { generateStoryCards } from '../lib/cards';
import { TextFilePicker } from './common';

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
  const previewCards = useMemo(() => generateStoryCards(createFictionalSampleYearbook()), []);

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
    <div className="landing-page landing-page-minimal">
      <header className="landing-hero-minimal">
        <p className="kicker">LOCAL YEARBOOK · 本地年度故事</p>
        <h1>把这一年，慢慢翻一遍。</h1>
        <p className="slogan">机器留痕，人来署名。</p>
        <svg className="landing-rule-sketch" viewBox="0 0 320 14" width="320" height="14" aria-hidden="true" focusable="false">
          <path d="M2 8 C60 4, 118 11, 178 7 S280 5, 318 8" fill="none" />
          <circle cx="92" cy="7" r="2.5" />
        </svg>
        <p className="landing-privacy-line">
          <strong>本地隐私承诺</strong>：仅内存处理，零外部请求，刷新即清空；需要留存请先导出项目 JSON。
        </p>
      </header>

      {hasSession ? (
        <div className="resume-banner" role="status">
          <span>{dirty ? '有一份尚未导出的内存年结，修改仍保留。' : '你已有一个打开的年结。'}</span>
          <button type="button" className="btn btn-secondary" onClick={onResume}>继续当前年结</button>
        </div>
      ) : null}

      <main className="landing-main-minimal">
        {error ? (
          <div className="alert-box alert-error" role="alert" aria-live="assertive">
            <strong>导入未完成</strong>
            <pre>{error}</pre>
          </div>
        ) : null}

        <section className="landing-entries" aria-label="三个开始入口">
          <article className="landing-entry">
            <span className="mono-tag">01 · 先看故事</span>
            <h2>翻一遍示例</h2>
            <p>用虚构样本看完整 12 屏连续故事，再决定怎么写自己的。</p>
            <p className="demo-notice-text">{FICTIONAL_DEMO_NOTICE}</p>
            <button type="button" className="btn btn-primary" onClick={onLoadDemo}>
              加载虚构演示进入工作台（先看故事）
            </button>
          </article>

          <article className="landing-entry">
            <span className="mono-tag">02 · 从零开始</span>
            <h2>新建空白年结</h2>
            <p>不带任何虚构记录，从空白故事起步，之后去工作台导入 CSV。</p>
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
            <button type="button" className="btn btn-primary" onClick={submitBlank}>新建空白年结</button>
          </article>

          <article className="landing-entry">
            <span className="mono-tag">03 · 接着上次</span>
            <h2>导入项目 JSON</h2>
            <p>读回此前导出的项目 JSON，补录、照片与每屏改写一起恢复。</p>
            <TextFilePicker
              id="landing-json-file"
              label="选择本地项目 JSON 文件（仅本地读取）"
              accept=".json,application/json"
              onLoaded={onImportJsonText}
              onError={onError}
            />
          </article>
        </section>

        <details className="landing-card-archive">
          <summary>查看原四幕十二卡票面目录（工作台内仍可编辑）</summary>
          <ol className="landing-card-archive-list">
            {previewCards.map((card) => (
              <li key={card.id}>
                <span className="ticket-no">NO.{String(card.number).padStart(2, '0')}</span>
                <span>{card.title}</span>
              </li>
            ))}
          </ol>
        </details>
      </main>

      <footer className="site-footer">
        <span>暖纸 · 油墨 · 朱砂 / 深绿 · 无外部资源</span>
        <span>机器留痕，人来署名</span>
      </footer>
    </div>
  );
}
