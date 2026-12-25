import { useEffect, useMemo, useState } from 'react';
import { CSV_FORMAT_SPECS } from '../lib/import';
import { downloadTextFile } from '../lib/export';
import {
  CSV_KIND_INFO,
  getSourceCoverageSummary,
  validateMetaInput,
  type CsvKind,
  type CsvMergeReport,
  type StudioAction,
} from '../hooks/studioState';
import type { YearbookData } from '../types/yearbook';
import { TextFilePicker } from './common';

export interface DataWorkbenchProps {
  data: YearbookData;
  csvReports: Partial<Record<CsvKind, CsvMergeReport>>;
  onDispatch: (action: StudioAction) => void;
  onImportJsonText: (text: string, filename: string) => void;
  onError: (message: string) => void;
}

const COMMON_TIMEZONES = [
  'Asia/Shanghai', 'Asia/Tokyo', 'Asia/Singapore', 'Asia/Taipei', 'Asia/Hong_Kong',
  'Europe/London', 'Europe/Berlin', 'Europe/Paris', 'America/New_York', 'America/Chicago',
  'America/Los_Angeles', 'Australia/Sydney', 'UTC',
];

function listToText(list: readonly string[]): string {
  return list.join(', ');
}

function parseList(text: string): string[] {
  return text.split(/[,，;；\s]+/).map((item) => item.trim()).filter(Boolean);
}

interface CsvPanelProps {
  kind: CsvKind;
  report?: CsvMergeReport;
  demoBlocked: boolean;
  onDispatch: (action: StudioAction) => void;
  onError: (message: string) => void;
}

function CsvImportPanel({ kind, report, demoBlocked, onDispatch, onError }: CsvPanelProps) {
  const spec = CSV_FORMAT_SPECS[kind];
  const info = CSV_KIND_INFO[kind];
  const [draftText, setDraftText] = useState('');
  const [loadedName, setLoadedName] = useState('');
  const [localError, setLocalError] = useState('');

  const handleImport = () => {
    if (demoBlocked) {
      setLocalError('当前为虚构演示年结。请先点击上方「清除虚构演示并转为空白真实年结」，再导入真实 CSV。');
      return;
    }
    if (!draftText.trim()) {
      setLocalError('请先选择 CSV 文件或在文本框中粘贴 CSV 内容。');
      return;
    }
    setLocalError('');
    onDispatch({ type: 'merge-csv', kind, text: draftText, filename: loadedName || `${spec.filename}` });
  };

  return (
    <article className="csv-panel" aria-labelledby={`csv-title-${kind}`}>
      <div className="ticket-topline">
        <span className="mono-tag">{spec.filename}</span>
        <span className="mono-tag">必需 {spec.requiredColumns.length} 列</span>
      </div>
      <h4 id={`csv-title-${kind}`}>{info.title}</h4>
      <p className="field-hint">{spec.amountRule}</p>
      <details className="csv-spec-details">
        <summary>查看完整列名与格式规范</summary>
        <p className="mono-small">必需列：{spec.requiredColumns.join(', ')}</p>
        <p className="mono-small">全部支持列：{spec.headers.join(', ')}</p>
      </details>
      <div className="button-row">
        <button
          type="button"
          className="btn btn-ghost btn-small"
          onClick={() => downloadTextFile(spec.filename, `${spec.headers.join(',')}\n`, 'text/csv')}
        >
          下载空表头模板 CSV
        </button>
      </div>
      <TextFilePicker
        id={`csv-file-${kind}`}
        label={`选择${info.title}文件`}
        accept=".csv,text/csv"
        onLoaded={(text, filename) => {
          setDraftText(text);
          setLoadedName(filename);
          setLocalError('');
        }}
        onError={onError}
      />
      <div className="field-group">
        <label htmlFor={`csv-text-${kind}`} className="field-label">或直接粘贴 CSV 文本（已选 {loadedName || '未选文件'}）</label>
        <textarea
          id={`csv-text-${kind}`}
          name={`csvText-${kind}`}
          rows={4}
          className="mono-textarea"
          value={draftText}
          onChange={(event) => setDraftText(event.target.value)}
          placeholder={`${spec.headers.slice(0, 6).join(',')},...`}
        />
      </div>
      {localError ? <p className="field-error" role="alert">{localError}</p> : null}
      <div className="button-row">
        <button type="button" className="btn btn-primary" disabled={demoBlocked} onClick={handleImport} title={demoBlocked ? '虚构演示未清除，不能混入真实 CSV' : undefined}>
          解析并合并 {info.title}
        </button>
        {report ? (
          <button type="button" className="btn btn-ghost btn-small" onClick={() => onDispatch({ type: 'dismiss-csv-report', kind })}>
            收起报告
          </button>
        ) : null}
      </div>

      {report ? (
        <div
          className={`csv-report ${report.ok ? 'report-ok' : 'report-error'}`}
          role={report.ok ? 'status' : 'alert'}
          aria-live={report.ok ? 'polite' : 'assertive'}
        >
          <p><strong>{report.message}</strong></p>
          {report.ok ? (
            <ul className="report-stats">
              <li>本次解析通过：{report.totalParsed} 行</li>
              <li>实际新增合并：{report.importedCount} 行（已立即重算卡片）</li>
              <li>与现有数据重复而跳过：{report.duplicateIds.length} 行</li>
            </ul>
          ) : (
            <p className="field-error">本次有 {report.issues.length} 项校验错误，未写入任何记录。请修正后重试。</p>
          )}
          {report.duplicateIds.length > 0 ? (
            <details>
              <summary>查看跳过的重复 ID / SHA（{report.duplicateIds.length} 个）</summary>
              <p className="mono-small wrap-anywhere">{report.duplicateIds.join(', ')}</p>
            </details>
          ) : null}
          {report.issues.length > 0 ? (
            <ul className="issue-list">
              {report.issues.slice(0, 100).map((issue, idx) => (
                <li key={`${issue.path}-${idx}`}>
                  <code>{issue.path}</code>：{issue.message}
                </li>
              ))}
              {report.issues.length > 100 ? <li>其余 {report.issues.length - 100} 项错误已省略显示。</li> : null}
            </ul>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}

export default function DataWorkbench({ data, csvReports, onDispatch, onImportJsonText, onError }: DataWorkbenchProps) {
  const [title, setTitle] = useState(data.title);
  const [year, setYear] = useState(String(data.year));
  const [timeZone, setTimeZone] = useState(data.timeZone);
  const [metaErrors, setMetaErrors] = useState<Record<string, string>>({});

  const [quietDays, setQuietDays] = useState(String(data.settings.quietThresholdDays));
  const [minDenom, setMinDenom] = useState(String(data.settings.sampleMinDenominator));
  const [humanLogins, setHumanLogins] = useState(listToText(data.settings.humanLogins));
  const [humanEmails, setHumanEmails] = useState(listToText(data.settings.humanEmails));
  const [agentLogins, setAgentLogins] = useState(listToText(data.settings.agentLogins));
  const [botLogins, setBotLogins] = useState(listToText(data.settings.botLogins));
  const [settingsError, setSettingsError] = useState('');

  useEffect(() => {
    setTitle(data.title);
    setYear(String(data.year));
    setTimeZone(data.timeZone);
    setQuietDays(String(data.settings.quietThresholdDays));
    setMinDenom(String(data.settings.sampleMinDenominator));
    setHumanLogins(listToText(data.settings.humanLogins));
    setHumanEmails(listToText(data.settings.humanEmails));
    setAgentLogins(listToText(data.settings.agentLogins));
    setBotLogins(listToText(data.settings.botLogins));
    setMetaErrors({});
    setSettingsError('');
  }, [data.datasetId, data.createdAt]); // eslint-disable-line react-hooks/exhaustive-deps

  const sourceSummary = useMemo(() => getSourceCoverageSummary(data), [data]);

  const submitMeta = () => {
    const nextYear = Number(year);
    const errors = validateMetaInput({ title, year: nextYear, timeZone });
    setMetaErrors(errors);
    if (Object.keys(errors).length === 0) {
      onDispatch({ type: 'update-meta', patch: { title: title.trim(), year: nextYear, timeZone: timeZone.trim() } });
    }
  };

  const submitSettings = () => {
    const q = Number(quietDays);
    const m = Number(minDenom);
    if (!Number.isInteger(q) || q < 1 || q > 2000 || !Number.isInteger(m) || m < 1 || m > 1000) {
      setSettingsError('静默阈值须为 1–2000 的整数，样本最小分母须为 1–1000 的整数。');
      return;
    }
    setSettingsError('');
    onDispatch({
      type: 'update-settings',
      patch: {
        quietThresholdDays: q,
        sampleMinDenominator: m,
        humanLogins: parseList(humanLogins),
        humanEmails: parseList(humanEmails),
        agentLogins: parseList(agentLogins),
        botLogins: parseList(botLogins),
      },
    });
  };

  return (
    <div className="data-workbench">
      <div className="section-heading-row">
        <div>
          <p className="kicker">DATA & SOURCES · 本地解析</p>
          <h2>数据工作台</h2>
        </div>
        <span className="mono-tag">证据与记录共 {data.transactions.length + data.agentEvents.length + data.gitCommits.length} 条</span>
      </div>

      <div className="workbench-two-col">
        <section className="panel-card" aria-labelledby="meta-settings-heading">
          <h3 id="meta-settings-heading">基本设置（标题 / 年份 / 时区）</h3>
          <form onSubmit={(event) => { event.preventDefault(); submitMeta(); }}>
            <div className="field-group">
              <label htmlFor="yb-title" className="field-label">年结标题</label>
              <input
                id="yb-title" name="title" type="text" value={title}
                aria-invalid={Boolean(metaErrors.title)}
                aria-describedby={metaErrors.title ? 'yb-title-err' : undefined}
                onChange={(e) => setTitle(e.target.value)}
              />
              {metaErrors.title ? <p id="yb-title-err" className="field-error" role="alert">{metaErrors.title}</p> : null}
            </div>
            <div className="field-row-2">
              <div className="field-group">
                <label htmlFor="yb-year" className="field-label">统计年份</label>
                <input
                  id="yb-year" name="year" type="number" min={1900} max={2200} value={year}
                  aria-invalid={Boolean(metaErrors.year)}
                  aria-describedby={metaErrors.year ? 'yb-year-err' : undefined}
                  onChange={(e) => setYear(e.target.value)}
                />
                {metaErrors.year ? <p id="yb-year-err" className="field-error" role="alert">{metaErrors.year}</p> : null}
              </div>
              <div className="field-group">
                <label htmlFor="yb-tz" className="field-label">IANA 本地时区</label>
                <input
                  id="yb-tz" name="timeZone" type="text" list="tz-suggestions" value={timeZone}
                  aria-invalid={Boolean(metaErrors.timeZone)}
                  aria-describedby={metaErrors.timeZone ? 'yb-tz-err' : 'yb-tz-hint'}
                  onChange={(e) => setTimeZone(e.target.value)}
                />
                <datalist id="tz-suggestions">
                  {COMMON_TIMEZONES.map((tz) => <option key={tz} value={tz} />)}
                </datalist>
                <p id="yb-tz-hint" className="field-hint">用于跨时区日界与年度归属判断。</p>
                {metaErrors.timeZone ? <p id="yb-tz-err" className="field-error" role="alert">{metaErrors.timeZone}</p> : null}
              </div>
            </div>
            <button type="submit" className="btn btn-primary">保存并应用基本设置</button>
          </form>

          <hr className="panel-divider" />

          <h3>归因与样本门控参数</h3>
          <form onSubmit={(event) => { event.preventDefault(); submitSettings(); }}>
            <div className="field-row-2">
              <div className="field-group">
                <label htmlFor="quiet-days" className="field-label">项目静默阈值（天）</label>
                <input id="quiet-days" name="quietThresholdDays" type="number" min={1} max={2000} value={quietDays} onChange={(e) => setQuietDays(e.target.value)} />
              </div>
              <div className="field-group">
                <label htmlFor="min-denom" className="field-label">样本最小分母</label>
                <input id="min-denom" name="sampleMinDenominator" type="number" min={1} max={1000} value={minDenom} onChange={(e) => setMinDenom(e.target.value)} />
              </div>
            </div>
            <div className="field-group">
              <label htmlFor="human-logins" className="field-label">本人 Git 登录名（逗号分隔）</label>
              <input id="human-logins" name="humanLogins" type="text" value={humanLogins} onChange={(e) => setHumanLogins(e.target.value)} />
            </div>
            <div className="field-group">
              <label htmlFor="human-emails" className="field-label">本人提交邮箱（逗号分隔）</label>
              <input id="human-emails" name="humanEmails" type="text" value={humanEmails} onChange={(e) => setHumanEmails(e.target.value)} />
            </div>
            <div className="field-group">
              <label htmlFor="agent-logins" className="field-label">Agent 登录名（逗号分隔）</label>
              <input id="agent-logins" name="agentLogins" type="text" value={agentLogins} onChange={(e) => setAgentLogins(e.target.value)} />
            </div>
            <div className="field-group">
              <label htmlFor="bot-logins" className="field-label">CI Bot 登录名（逗号分隔）</label>
              <input id="bot-logins" name="botLogins" type="text" value={botLogins} onChange={(e) => setBotLogins(e.target.value)} />
            </div>
            {settingsError ? <p className="field-error" role="alert">{settingsError}</p> : null}
            <button type="submit" className="btn btn-secondary">保存归因参数</button>
          </form>
        </section>

        <section className="panel-card" aria-labelledby="json-import-heading">
          <h3 id="json-import-heading">导入项目 JSON（整体覆盖）</h3>
          <p className="field-hint">
            导入完整项目 JSON 会替换当前内存中的全部数据与补录。导入前自动校验 schema、时间格式、IANA 时区与重复 ID；若有未导出修改会先弹出确认。
          </p>
          <TextFilePicker
            id="workbench-json-file"
            label="选择项目 JSON 文件（覆盖当前年结）"
            accept=".json,application/json"
            onLoaded={onImportJsonText}
            onError={onError}
          />
          <div className="info-note">
            <strong>想保留当前版本？</strong>
            <p>请先到顶部或「导出中心」下载「项目 JSON」备份，再导入新文件。</p>
          </div>
        </section>
      </div>

      <section aria-labelledby="csv-import-heading">
        <div className="section-heading-row">
          <h3 id="csv-import-heading">三类 CSV 增量导入</h3>
          <span className="field-hint">合并时自动跳过已存在的 ID / SHA，不覆盖已有记录</span>
        </div>
        {data.isFictionalDemo ? (
          <div className="alert-box alert-warn demo-csv-guard" role="note">
            <strong>当前是虚构演示年结，已阻止把真实 CSV 混入虚构记录。</strong>
            <p>
              导入真实账单或日志前，请先清除全部虚构交易、记忆与覆盖并转为空白真实年结；系统会保留年份与时区，并将 isFictionalDemo 设为 false。
            </p>
            <div className="button-row">
              <button type="button" className="btn btn-primary" onClick={() => onDispatch({ type: 'request-convert-demo' })}>
                清除演示并转为真实年结（清空虚构记录）
              </button>
            </div>
            <p className="field-hint">若演示页面上已有你尚未导出的修改，系统会先弹出备份与确认提示。</p>
          </div>
        ) : null}
        <div className="csv-grid">
          {(['transactions', 'agentEvents', 'gitCommits'] as CsvKind[]).map((kind) => (
            <CsvImportPanel key={kind} kind={kind} report={csvReports[kind]} demoBlocked={data.isFictionalDemo} onDispatch={onDispatch} onError={onError} />
          ))}
        </div>
      </section>

      <section className="panel-card" aria-labelledby="source-coverage-heading">
        <div className="section-heading-row">
          <h3 id="source-coverage-heading">来源覆盖统计</h3>
          <span className="field-hint">未接入来源会在对应卡片背面如实标注，不用 0 填补生活</span>
        </div>
        <div className="table-scroll">
          <table className="coverage-table">
            <thead>
              <tr>
                <th scope="col">来源</th>
                <th scope="col">状态</th>
                <th scope="col">记录数</th>
                <th scope="col">时间覆盖范围</th>
                <th scope="col">备注</th>
              </tr>
            </thead>
            <tbody>
              {sourceSummary.map((source) => (
                <tr key={source.id}>
                  <th scope="row">{source.label}<small className="mono-tag block-tag">{source.kind}</small></th>
                  <td>
                    <span className={`status-badge ${source.computedConnected ? 'status-ready' : 'status-awaiting_input'}`}>
                      {source.computedConnected ? '已接入' : '未接入'}
                    </span>
                  </td>
                  <td>{source.recordCount}</td>
                  <td>{source.actualStart && source.actualEnd ? `${source.actualStart} 至 ${source.actualEnd}` : source.coverageStart || '—'}</td>
                  <td>{source.notes || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
