import { useMemo, useState } from 'react';
import { PROJECT_STATE_LABELS } from '../lib/cards';
import { currentDateInTimeZone, zonedDateToIso } from '../hooks/studioState';
import {
  DATE_PRECISION_LABEL,
  LINK_METHOD_LABEL,
  LINK_STATUS_LABEL,
  MONTH_THEMES,
  PRIVACY_OPTIONS,
  REVIEW_VERDICTS,
  STAGE_LABEL,
  getProjectStateSummary,
  linkVisualLabel,
  sortLinksForReview,
  type LinkDecision,
  type ProjectClaimAction,
  type StudioAction,
} from '../hooks/studioState';
import type {
  ChainStage,
  DatePrecision,
  LinkMethod,
  MonthlyMemory,
  PrivacyLevel,
  ProjectState,
  ReviewVerdict,
  YearbookData,
} from '../types/yearbook';

export type SubSection = 'memory' | 'projects' | 'links' | 'review';

export interface ManualEntryProps {
  data: YearbookData;
  selectedMonth: number;
  onDispatch: (action: StudioAction) => void;
  initialSubSection?: SubSection;
}

interface MemoryEditorProps {
  data: YearbookData;
  month: number;
  existing?: MonthlyMemory;
  onDispatch: (action: StudioAction) => void;
}

function MemoryEditor({ data, month, existing, onDispatch }: MemoryEditorProps) {
  const themeInfo = MONTH_THEMES[month - 1];
  const [text, setText] = useState(existing?.text ?? '');
  const [sensory, setSensory] = useState(existing?.sensory ?? '');
  const [city, setCity] = useState(existing?.city ?? '');
  const [datePrecision, setDatePrecision] = useState<DatePrecision>(existing?.datePrecision ?? 'month');
  const [dateText, setDateText] = useState(existing?.dateText ?? `${data.year}-${String(month).padStart(2, '0')}`);
  const [visibility, setVisibility] = useState<PrivacyLevel>(existing?.visibility ?? 'self');
  const [isDark, setIsDark] = useState(Boolean(existing?.isDarkCard || existing?.allowEvidenceLink === false));
  const [bystanderConsent, setBystanderConsent] = useState(Boolean(existing?.bystanderConsent));
  const [linkedIdsText, setLinkedIdsText] = useState(isDark ? '' : (existing?.linkedIds ?? []).join(', '));
  const [caption, setCaption] = useState(existing?.caption ?? '');
  const [whoAlias, setWhoAlias] = useState(existing?.whoAlias ?? '');
  const [skipped, setSkipped] = useState(Boolean(existing?.skipped));
  const [formError, setFormError] = useState('');

  const handleDarkToggle = (checked: boolean) => {
    setIsDark(checked);
    if (checked) {
      setVisibility('self');
      setSkipped(false);
    }
  };

  const buildMemory = (overrideSkipped?: boolean): MonthlyMemory | null => {
    const nextSkipped = overrideSkipped ?? skipped;
    if (!nextSkipped && !isDark && !text.trim()) {
      setFormError('请写下本月记得的小事；如果本月不想回答，请勾选或点击“不答 / 跳过”。');
      return null;
    }
    if (!nextSkipped && dateText.trim()) {
      if (datePrecision === 'exact' && !/^\d{4}-\d{2}-\d{2}$/.test(dateText.trim())) {
        setFormError('日期精度为“精确到日”时，日期请填 YYYY-MM-DD（如 2026-03-14）。');
        return null;
      }
      if (datePrecision === 'month' && !/^\d{4}-(0[1-9]|1[0-2])$/.test(dateText.trim())) {
        setFormError('日期精度为“只记到月”时，日期请填 YYYY-MM（如 2026-03）。');
        return null;
      }
    }
    setFormError('');
    const linkedIds = isDark ? [] : linkedIdsText.split(/[,，\s]+/).map((s) => s.trim()).filter(Boolean);
    return {
      id: existing?.id ?? `mem-${data.year}-${String(month).padStart(2, '0')}`,
      month,
      dateText: dateText.trim() || undefined,
      datePrecision,
      text: text.trim(),
      sensory: sensory.trim() || undefined,
      city: city.trim() || undefined,
      visibility,
      linkedIds,
      allowEvidenceLink: !isDark,
      bystanderConsent,
      skipped: nextSkipped,
      isDarkCard: isDark,
      theme: themeInfo.theme,
      caption: caption.trim() || undefined,
      whoAlias: whoAlias.trim() || undefined,
    };
  };

  const handleSave = () => {
    const memory = buildMemory();
    if (memory) onDispatch({ type: 'save-memory', memory });
  };

  const handleSkip = () => {
    onDispatch({
      type: 'save-memory',
      memory: {
        id: existing?.id ?? `mem-${data.year}-${String(month).padStart(2, '0')}`,
        month,
        datePrecision: 'unknown',
        text: '',
        linkedIds: [],
        visibility: 'self',
        allowEvidenceLink: true,
        bystanderConsent,
        ...(city.trim() ? { city: city.trim() } : {}),
        skipped: true,
        isDarkCard: false,
        theme: themeInfo.theme,
      },
    });
  };

  return (
    <div className="memory-editor panel-card">
      <div className="ticket-topline">
        <span className="mono-tag">{data.year} 年 {month} 月</span>
        <span className="mono-tag">每月主题 · {themeInfo.theme}</span>
      </div>
      <h4>{month} 月补录票</h4>
      <p className="memory-prompt">{themeInfo.prompt}</p>

      <div className="field-group">
        <label htmlFor="memory-text" className="field-label">本月记忆正文（写给自己，机器不代写）</label>
        <textarea
          id="memory-text" name="memoryText" rows={5} value={text}
          placeholder="一件具体的小事、一个画面、一句当时听到的话……"
          onChange={(e) => setText(e.target.value)}
        />
      </div>

      <div className="field-group">
        <label htmlFor="memory-sensory" className="field-label">感官线索（气味 / 声音 / 触感 / 光线，可选）</label>
        <input
          id="memory-sensory" name="sensory" type="text" value={sensory}
          placeholder="例如：雨后柏油路的气味、键盘青轴声、窗台晒暖的玻璃"
          onChange={(e) => setSensory(e.target.value)}
        />
      </div>

      <div className="field-group">
        <label htmlFor="memory-city" className="field-label">城市足迹（可选；留空表示不记录城市）</label>
        <input
          id="memory-city" name="city" type="text" value={city}
          placeholder="例如：杭州、成都、上海"
          onChange={(e) => setCity(e.target.value)}
        />
        <p className="field-hint">会自动带入已保存的城市；只有本人清空输入框并保存才会移除城市记录。</p>
      </div>

      <div className="field-row-2">
        <div className="field-group">
          <label htmlFor="memory-precision" className="field-label">日期精度</label>
          <select id="memory-precision" name="datePrecision" value={datePrecision} onChange={(e) => setDatePrecision(e.target.value as DatePrecision)}>
            {(Object.keys(DATE_PRECISION_LABEL) as DatePrecision[]).map((key) => (
              <option key={key} value={key}>{DATE_PRECISION_LABEL[key]}</option>
            ))}
          </select>
        </div>
        <div className="field-group">
          <label htmlFor="memory-date-text" className="field-label">日期标注（按精度填写，记不清可留空）</label>
          <input
            id="memory-date-text" name="dateText" type="text" value={dateText}
            placeholder={datePrecision === 'exact' ? 'YYYY-MM-DD' : datePrecision === 'month' ? 'YYYY-MM' : datePrecision === 'season' ? '如 2026 年春 / 第 2 季度' : '可留空'}
            onChange={(e) => setDateText(e.target.value)}
          />
        </div>
      </div>

      <div className="field-row-2">
        <div className="field-group">
          <label htmlFor="memory-visibility" className="field-label">可见范围</label>
          <select id="memory-visibility" name="visibility" value={visibility} onChange={(e) => setVisibility(e.target.value as PrivacyLevel)}>
            {PRIVACY_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
        </div>
        <div className="field-group">
          <label htmlFor="memory-caption" className="field-label">月度标题（票贴短标题，可选）</label>
          <input id="memory-caption" name="caption" type="text" value={caption} onChange={(e) => setCaption(e.target.value)} />
        </div>
      </div>

      <div className="field-group">
        <label htmlFor="memory-who-alias" className="field-label">涉及他人昵称/代号（可选；留空表示不涉及具体他人）</label>
        <input
          id="memory-who-alias" name="whoAlias" type="text" value={whoAlias}
          placeholder="留空则按上方可见范围直接放行；填写后需勾选旁观者同意"
          onChange={(e) => setWhoAlias(e.target.value)}
        />
        <p className="field-hint">只有填写了涉及他人代号，进入 trusted 朋友版才必须勾选旁观者同意；留空代号按可见范围放行。</p>
      </div>

      {!isDark ? (
        <div className="field-group">
          <label htmlFor="memory-linked" className="field-label">关联证据编号（可选，逗号分隔）</label>
          <input id="memory-linked" name="linkedIds" type="text" value={linkedIdsText} onChange={(e) => setLinkedIdsText(e.target.value)} />
        </div>
      ) : null}

      <div className="checkbox-stack">
        <label className="checkbox-card">
          <input type="checkbox" name="isDarkCard" checked={isDark} onChange={(e) => handleDarkToggle(e.target.checked)} />
          <span>
            <strong>设为无痕暗卡（不挂任何证据）</strong>
            <small>暗卡不关联证据 ID，默认仅自己可见；卡片背面只展示状态与归属，不公开暗卡内容。</small>
          </span>
        </label>
        <label className="checkbox-card">
          <input type="checkbox" name="bystanderConsent" checked={bystanderConsent} onChange={(e) => setBystanderConsent(e.target.checked)} />
          <span>
            <strong>旁观者同意标记</strong>
            <small>仅当上方填写了涉及他人代号时需要勾选：未勾选则不进入 trusted 朋友版；他人代号留空时按可见范围直接放行。</small>
          </span>
        </label>
        <label className="checkbox-card">
          <input type="checkbox" name="skipped" checked={skipped} onChange={(e) => setSkipped(e.target.checked)} />
          <span>
            <strong>本月不答 / 跳过</strong>
            <small>跳过会被记为“已跳过”，不会画成零分或低谷。</small>
          </span>
        </label>
      </div>

      {formError ? <p className="field-error" role="alert">{formError}</p> : null}

      <div className="button-row wrap-buttons">
        <button type="button" className="btn btn-primary" onClick={handleSave}>保存本月记忆</button>
        <button type="button" className="btn btn-secondary" onClick={handleSkip}>直接标为“不答 / 跳过”</button>
        {existing ? (
          <button type="button" className="btn btn-ghost" onClick={() => onDispatch({ type: 'remove-memory', month })}>
            删除本月条目（回到待补录）
          </button>
        ) : null}
      </div>
    </div>
  );
}

const CLAIM_BUTTONS: ReadonlyArray<{ claim: ProjectClaimAction; label: string }> = [
  { claim: 'hibernating', label: '冬眠' },
  { claim: 'laid_down', label: '光荣放下' },
  { claim: 'rule', label: '交回规则判定' },
];

export default function ManualEntry({ data, selectedMonth, onDispatch, initialSubSection = 'memory' }: ManualEntryProps) {
  const [subSection, setSubSection] = useState<SubSection>(initialSubSection);
  const [linkFilter, setLinkFilter] = useState<'proposed' | 'all'>(() => data.links.some((l) => l.status === 'proposed') ? 'proposed' : 'all');
  const [openShareId, setOpenShareId] = useState<string | null>(null);
  const [sharePercent, setSharePercent] = useState('50');
  const [newDst, setNewDst] = useState('');
  const [shareError, setShareError] = useState('');

  const [newProjName, setNewProjName] = useState('');
  const [newProjDate, setNewProjDate] = useState(() => currentDateInTimeZone(data.timeZone, data.year));
  const [newProjLastDate, setNewProjLastDate] = useState(() => currentDateInTimeZone(data.timeZone, data.year));
  const [restartDates, setRestartDates] = useState<Record<string, string>>({});
  const [newProjRepo, setNewProjRepo] = useState('');
  const [projError, setProjError] = useState('');

  const [linkSrc, setLinkSrc] = useState('');
  const [linkDst, setLinkDst] = useState('');
  const [linkMethod, setLinkMethod] = useState<LinkMethod>('manual');
  const [linkStage, setLinkStage] = useState<ChainStage | ''>('');
  const [linkFormError, setLinkFormError] = useState('');

  const [reviewQuery, setReviewQuery] = useState('');

  const memoryByMonth = useMemo(() => {
    const map = new Map<number, MonthlyMemory>();
    for (const m of data.memories) if (m.month) map.set(m.month, m);
    return map;
  }, [data.memories]);

  const projectClassifications = useMemo(
    () => data.projects.map((p) => getProjectStateSummary(p, data.year, data.settings.quietThresholdDays)),
    [data.projects, data.year, data.settings.quietThresholdDays],
  );

  const stateCounts = useMemo(() => {
    const counts: Record<ProjectState, number> = {
      newborn: 0, long_running: 0, restarted: 0, hibernating: 0, laid_down: 0, in_progress: 0,
    };
    for (const item of projectClassifications) if (!item.project.isFork) counts[item.state] += 1;
    return counts;
  }, [projectClassifications]);

  const sortedLinks = useMemo(() => sortLinksForReview(data.links), [data.links]);
  const visibleLinks = linkFilter === 'proposed' ? sortedLinks.filter((l) => l.status === 'proposed') : sortedLinks;
  const proposedCount = data.links.filter((l) => l.status === 'proposed').length;

  const reviewCandidates = useMemo(() => {
    const q = reviewQuery.trim().toLowerCase();
    const list = data.transactions.filter((t) => t.kind === 'purchase' || t.kind === 'fee' || t.reviewVerdict);
    return (q ? list.filter((t) => `${t.merchant} ${t.category} ${t.id}`.toLowerCase().includes(q)) : list).slice(0, 60);
  }, [data.transactions, reviewQuery]);
  const taggedReviewCount = data.transactions.filter((t) => t.reviewVerdict !== undefined).length;

  const monthStatus = (month: number) => {
    const mem = memoryByMonth.get(month);
    if (!mem) return '待补录';
    if (mem.isDarkCard || !mem.allowEvidenceLink) return '暗卡';
    if (mem.skipped || !mem.text.trim()) return '跳过';
    return '已补录';
  };

  const submitProject = () => {
    if (!newProjName.trim()) {
      setProjError('请填写项目名称。');
      return;
    }
    try {
      const createdAt = zonedDateToIso(newProjDate, data.timeZone);
      const lastActiveAt = zonedDateToIso(newProjLastDate, data.timeZone);
      setProjError('');
      const slug = newProjName.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'item';
      let id = `proj-manual-${slug}-${data.projects.length + 1}`;
      let n = 2;
      while (data.projects.some((p) => p.id === id)) id = `proj-manual-${slug}-${n++}`;
      onDispatch({
        type: 'add-project',
        project: {
          id,
          name: newProjName.trim(),
          createdAt,
          lastActiveAt,
          restartCount: 0,
          evidenceIds: [],
          ...(newProjRepo.trim() ? { repoId: newProjRepo.trim() } : {}),
        },
      });
      setNewProjName('');
    } catch (err) {
      setProjError(err instanceof Error ? err.message : String(err));
    }
  };

  const submitManualLink = () => {
    if (!linkSrc.trim() || !linkDst.trim()) {
      setLinkFormError('起点与终点节点 ID 都不能为空。');
      return;
    }
    if (linkSrc.trim() === linkDst.trim()) {
      setLinkFormError('起点与终点不能相同。');
      return;
    }
    setLinkFormError('');
    onDispatch({
      type: 'add-link',
      src: linkSrc,
      dst: linkDst,
      method: linkMethod,
      ...(linkStage ? { stage: linkStage } : {}),
    });
    setLinkSrc('');
    setLinkDst('');
  };

  const openShareEditor = (linkId: string, currentRatio?: number) => {
    if (openShareId === linkId) {
      setOpenShareId(null);
      return;
    }
    setOpenShareId(linkId);
    setSharePercent(String(Math.round((currentRatio ?? 0.5) * 100)));
    setNewDst('');
    setShareError('');
  };

  const submitShare = (linkId: string) => {
    const pct = Number(sharePercent);
    if (!Number.isFinite(pct) || pct < 0 || pct > 100) {
      setShareError('分摊比例须为 0 到 100 之间的数字。');
      return;
    }
    setShareError('');
    const decision: LinkDecision = 'share';
    onDispatch({ type: 'link-decision', linkId, decision, shareRatio: pct / 100, newDst });
    setOpenShareId(null);
  };

  return (
    <div className="manual-entry">
      <div className="section-heading-row">
        <div>
          <p className="kicker">HUMAN SIGNATURE · 本人认领</p>
          <h2>手动补录与认领</h2>
        </div>
        <p className="field-hint">每一次保存都会立即改写底层数据并重算对应卡片，不用手动刷新。</p>
      </div>

      <nav className="sub-nav" aria-label="手动补录分区">
        <button type="button" className={`sub-nav-btn ${subSection === 'memory' ? 'is-active' : ''}`} aria-pressed={subSection === 'memory'} onClick={() => setSubSection('memory')}>
          十二个月记忆与暗卡
        </button>
        <button type="button" className={`sub-nav-btn ${subSection === 'projects' ? 'is-active' : ''}`} aria-pressed={subSection === 'projects'} onClick={() => setSubSection('projects')}>
          项目六态认领（{data.projects.length}）
        </button>
        <button type="button" className={`sub-nav-btn ${subSection === 'links' ? 'is-active' : ''}`} aria-pressed={subSection === 'links'} onClick={() => setSubSection('links')}>
          跨源候选确认（待确认 {proposedCount}）
        </button>
        <button type="button" className={`sub-nav-btn ${subSection === 'review' ? 'is-active' : ''}`} aria-pressed={subSection === 'review'} onClick={() => setSubSection('review')}>
          小钱复议判词（已标 {taggedReviewCount}）
        </button>
      </nav>

      {subSection === 'memory' ? (
        <section aria-labelledby="memory-section-heading">
          <h3 id="memory-section-heading" className="sr-only">十二个月记忆与无痕暗卡</h3>
          <div className="memory-layout">
            <div className="month-picker-card" role="group" aria-label="选择月份">
              {MONTH_THEMES.map((item) => {
                const status = monthStatus(item.month);
                const active = selectedMonth === item.month;
                return (
                  <button
                    key={item.month}
                    type="button"
                    className={`month-btn ${active ? 'is-active' : ''} status-${status}`}
                    aria-pressed={active}
                    onClick={() => onDispatch({ type: 'set-selected-month', month: item.month })}
                  >
                    <span className="month-btn-num">{item.month} 月</span>
                    <span className="month-btn-theme">{item.theme}</span>
                    <span className="month-btn-status">{status}</span>
                  </button>
                );
              })}
            </div>
            <MemoryEditor
              key={`${data.datasetId}-${selectedMonth}`}
              data={data}
              month={selectedMonth}
              existing={memoryByMonth.get(selectedMonth)}
              onDispatch={onDispatch}
            />
          </div>
        </section>
      ) : null}

      {subSection === 'projects' ? (
        <section aria-labelledby="projects-section-heading">
          <div className="panel-card state-overview">
            <h3 id="projects-section-heading">项目六态认领（影响第 08 卡）</h3>
            <p className="field-hint">规则只判定新生/长跑/重启/在途；“冬眠”与“光荣放下”永远只由你本人署名，不做烂尾羞辱榜。</p>
            <ul className="six-state-summary">
              {(Object.keys(PROJECT_STATE_LABELS) as ProjectState[]).map((key) => (
                <li key={key}><strong>{stateCounts[key]}</strong> {PROJECT_STATE_LABELS[key]}</li>
              ))}
            </ul>
          </div>

          <div className="panel-card">
            <h4>登记新项目</h4>
            <div className="field-row-2">
              <div className="field-group">
                <label htmlFor="new-proj-name" className="field-label">项目名称</label>
                <input id="new-proj-name" name="projectName" type="text" value={newProjName} onChange={(e) => setNewProjName(e.target.value)} />
              </div>
              <div className="field-group">
                <label htmlFor="new-proj-date" className="field-label">创建日期（{data.timeZone} 00:00 保存）</label>
                <input id="new-proj-date" name="projectCreatedDate" type="date" value={newProjDate} onChange={(e) => setNewProjDate(e.target.value)} />
              </div>
            </div>
            <div className="field-group">
              <label htmlFor="new-proj-last-date" className="field-label">最近活跃日期（{data.timeZone} 00:00 保存）</label>
              <input id="new-proj-last-date" name="projectLastActiveDate" type="date" value={newProjLastDate} onChange={(e) => setNewProjLastDate(e.target.value)} />
            </div>
            <div className="field-group">
              <label htmlFor="new-proj-repo" className="field-label">关联仓库 ID（可选）</label>
              <input id="new-proj-repo" name="projectRepoId" type="text" value={newProjRepo} onChange={(e) => setNewProjRepo(e.target.value)} />
            </div>
            {projError ? <p className="field-error" role="alert">{projError}</p> : null}
            <button type="button" className="btn btn-primary" onClick={submitProject}>登记到项目六态</button>
          </div>

          {projectClassifications.length === 0 ? (
            <p className="empty-note">尚未登记项目。可在上方添加项目，或从 Git 提交导入后在 JSON 中维护 projects 字段。</p>
          ) : (
            <div className="project-card-grid">
              {projectClassifications.map(({ project, state, stateSource }) => (
                <article key={project.id} className="project-item" aria-label={`项目 ${project.name}`}>
                  <div className="ticket-topline">
                    <span className="mono-tag">{project.repoId || project.id}</span>
                    <span className={`status-badge ${stateSource === 'manual' ? 'status-ready' : 'status-degraded_cases'}`}>
                      {stateSource === 'manual' ? '本人标注' : '规则判定'}
                    </span>
                  </div>
                  <h4>{project.name}</h4>
                  <p className="card-headline">当前状态：{PROJECT_STATE_LABELS[state]}</p>
                  <p className="field-hint">
                    创建 {project.createdAt.slice(0, 10)} · 最近活跃 {(project.lastActiveAt ?? project.createdAt).slice(0, 10)} · 重启 {project.restartCount ?? 0} 次
                    {project.isFork ? ' · fork 不计入个人计数' : ''}
                    {project.notPlanned ? ' · 已标 not_planned（合理关闭）' : ''}
                  </p>
                  <div className="claim-btn-grid" role="group" aria-label={`认领 ${project.name} 的状态`}>
                    {CLAIM_BUTTONS.map((btn) => (
                      <button
                        key={btn.claim}
                        type="button"
                        className="btn btn-secondary btn-small"
                        onClick={() => onDispatch({ type: 'claim-project', projectId: project.id, claim: btn.claim })}
                      >
                        {btn.label}
                      </button>
                    ))}
                  </div>
                  <div className="restart-box">
                    <label htmlFor={`restart-date-${project.id}`} className="field-label">
                      重启日期（按 {data.timeZone} 当日 00:00 保存）
                    </label>
                    <div className="restart-input-row">
                      <input
                        id={`restart-date-${project.id}`}
                        name={`restartDate-${project.id}`}
                        type="date"
                        value={restartDates[project.id] ?? currentDateInTimeZone(data.timeZone, data.year)}
                        onChange={(e) => setRestartDates((prev) => ({ ...prev, [project.id]: e.target.value }))}
                      />
                      <button
                        type="button"
                        className="btn btn-secondary btn-small"
                        onClick={() => onDispatch({
                          type: 'claim-project',
                          projectId: project.id,
                          claim: 'restart',
                          activeDate: restartDates[project.id] ?? currentDateInTimeZone(data.timeZone, data.year),
                        })}
                      >
                        重启 / 回来干活
                      </button>
                    </div>
                  </div>
                  <label className="checkbox-inline">
                    <input
                      type="checkbox"
                      name={`notPlanned-${project.id}`}
                      checked={Boolean(project.notPlanned)}
                      onChange={() => onDispatch({ type: 'toggle-not-planned', projectId: project.id })}
                    />
                    标记为 not_planned（合理放下）
                  </label>
                </article>
              ))}
            </div>
          )}
        </section>
      ) : null}

      {subSection === 'links' ? (
        <section aria-labelledby="links-section-heading">
          <div className="panel-card">
            <h3 id="links-section-heading">新增手动跨源候选（影响第 10 卡）</h3>
            <p className="field-hint">可填交易 ID、订阅 ID、会话 ID、提交 SHA 或自定义节点名。新增后为“待确认”，确认后才进入实线证据。</p>
            <div className="field-row-2">
              <div className="field-group">
                <label htmlFor="link-src" className="field-label">起点节点 ID（src）</label>
                <input id="link-src" name="linkSrc" type="text" value={linkSrc} onChange={(e) => setLinkSrc(e.target.value)} placeholder="如某笔订单或订阅 ID" />
              </div>
              <div className="field-group">
                <label htmlFor="link-dst" className="field-label">终点节点 ID（dst）</label>
                <input id="link-dst" name="linkDst" type="text" value={linkDst} onChange={(e) => setLinkDst(e.target.value)} placeholder="如会话 ID 或 commit SHA" />
              </div>
            </div>
            <div className="field-row-2">
              <div className="field-group">
                <label htmlFor="link-method" className="field-label">关联依据</label>
                <select id="link-method" name="linkMethod" value={linkMethod} onChange={(e) => setLinkMethod(e.target.value as LinkMethod)}>
                  {(Object.keys(LINK_METHOD_LABEL) as LinkMethod[]).map((m) => (
                    <option key={m} value={m}>{LINK_METHOD_LABEL[m]}</option>
                  ))}
                </select>
              </div>
              <div className="field-group">
                <label htmlFor="link-stage" className="field-label">证据链环节（可选）</label>
                <select id="link-stage" name="linkStage" value={linkStage} onChange={(e) => setLinkStage(e.target.value as ChainStage | '')}>
                  <option value="">不指定环节</option>
                  {(Object.keys(STAGE_LABEL) as ChainStage[]).map((s) => (
                    <option key={s} value={s}>{STAGE_LABEL[s]}</option>
                  ))}
                </select>
              </div>
            </div>
            {linkFormError ? <p className="field-error" role="alert">{linkFormError}</p> : null}
            <button type="button" className="btn btn-primary" onClick={submitManualLink}>添加候选关联</button>
          </div>

          <div className="filter-bar">
            <div className="button-row" role="group" aria-label="筛选关联状态">
              <button type="button" className={`btn btn-small ${linkFilter === 'proposed' ? 'btn-primary' : 'btn-ghost'}`} aria-pressed={linkFilter === 'proposed'} onClick={() => setLinkFilter('proposed')}>
                仅看待确认（{proposedCount}）
              </button>
              <button type="button" className={`btn btn-small ${linkFilter === 'all' ? 'btn-primary' : 'btn-ghost'}`} aria-pressed={linkFilter === 'all'} onClick={() => setLinkFilter('all')}>
                查看全部与撤销（{data.links.length}）
              </button>
            </div>
          </div>

          {visibleLinks.length === 0 ? (
            <p className="empty-note">当前筛选下没有关联记录。切换“查看全部”可撤销已处理的判断。</p>
          ) : (
            <div className="link-list">
              {visibleLinks.map((link) => (
                <article key={link.id} className={`link-item status-${link.status}`}>
                  <div className="ticket-topline">
                    <span className="mono-tag">{LINK_METHOD_LABEL[link.method]} · 排序分 {link.triageScore}（非概率）</span>
                    <span className="status-badge status-awaiting_input">{LINK_STATUS_LABEL[link.status]}</span>
                  </div>
                  <h4 className="mono-link-line">{link.src} → {link.dst}</h4>
                  <p className="field-hint">
                    {link.stage ? `${STAGE_LABEL[link.stage]} · ` : ''}{linkVisualLabel(link)}
                    {link.userShareRatio !== undefined ? ` · 归属比例 ${(link.userShareRatio * 100).toFixed(0)}%` : ''}
                  </p>
                  <div className="link-action-grid" role="group" aria-label={`处理候选 ${link.src} 到 ${link.dst}`}>
                    <button type="button" className="btn btn-primary btn-small" onClick={() => onDispatch({ type: 'link-decision', linkId: link.id, decision: 'confirm' })}>
                      同一事
                    </button>
                    <button type="button" className="btn btn-secondary btn-small" onClick={() => onDispatch({ type: 'link-decision', linkId: link.id, decision: 'overlap' })}>
                      仅重合
                    </button>
                    <button type="button" className="btn btn-secondary btn-small" aria-expanded={openShareId === link.id} onClick={() => openShareEditor(link.id, link.userShareRatio)}>
                      分摊或改归属
                    </button>
                    <button type="button" className="btn btn-danger btn-small" onClick={() => onDispatch({ type: 'link-decision', linkId: link.id, decision: 'reject' })}>
                      拒绝并隐藏
                    </button>
                  </div>
                  {openShareId === link.id ? (
                    <div className="share-editor">
                      <div className="field-row-2">
                        <div className="field-group">
                          <label htmlFor={`share-pct-${link.id}`} className="field-label">分摊比例（%，0–100）</label>
                          <input id={`share-pct-${link.id}`} name={`sharePercent-${link.id}`} type="number" min={0} max={100} value={sharePercent} onChange={(e) => setSharePercent(e.target.value)} />
                        </div>
                        <div className="field-group">
                          <label htmlFor={`share-dst-${link.id}`} className="field-label">改归属到目标 ID（可选）</label>
                          <input id={`share-dst-${link.id}`} name={`newDst-${link.id}`} type="text" value={newDst} onChange={(e) => setNewDst(e.target.value)} placeholder={link.dst} />
                        </div>
                      </div>
                      {shareError ? <p className="field-error" role="alert">{shareError}</p> : null}
                      <div className="button-row">
                        <button type="button" className="btn btn-primary btn-small" onClick={() => submitShare(link.id)}>确认分摊 / 改归属</button>
                        <button type="button" className="btn btn-ghost btn-small" onClick={() => setOpenShareId(null)}>取消</button>
                      </div>
                    </div>
                  ) : null}
                  {link.status !== 'proposed' ? (
                    <button type="button" className="btn btn-ghost btn-small reopen-btn" onClick={() => onDispatch({ type: 'link-decision', linkId: link.id, decision: 'reopen' })}>
                      撤销判断，恢复为待确认
                    </button>
                  ) : null}
                </article>
              ))}
            </div>
          )}
        </section>
      ) : null}

      {subSection === 'review' ? (
        <section aria-labelledby="review-section-heading" className="panel-card">
          <h3 id="review-section-heading">小钱复议四选判词（影响第 04 卡）</h3>
          <p className="field-hint">模型绝不预填“冲动消费”。只有你亲自打标的交易才进入复议计数（当前已标 {taggedReviewCount} 条）。</p>
          <div className="field-group">
            <label htmlFor="review-query" className="field-label">按商户、品类或交易 ID 筛选</label>
            <input id="review-query" name="reviewQuery" type="search" value={reviewQuery} onChange={(e) => setReviewQuery(e.target.value)} placeholder="例如：手续费、会员、咖啡" />
          </div>
          {reviewCandidates.length === 0 ? (
            <p className="empty-note">暂无匹配交易。请先在数据工作台导入账单 CSV。</p>
          ) : (
            <ul className="review-list">
              {reviewCandidates.map((tx) => (
                <li key={tx.id} className="review-item">
                  <div>
                    <strong>{tx.merchant || '未标商户'}</strong>
                    <p className="field-hint">{tx.category} · ¥{(tx.amountCents / 100).toFixed(2)} · {tx.tsAuth.slice(0, 10)}</p>
                  </div>
                  <div className="field-group compact-field">
                    <label htmlFor={`verdict-${tx.id}`} className="field-label">复议判词</label>
                    <select
                      id={`verdict-${tx.id}`}
                      name={`verdict-${tx.id}`}
                      value={tx.reviewVerdict ?? ''}
                      onChange={(e) => onDispatch({
                        type: 'set-review-verdict',
                        transactionId: tx.id,
                        verdict: (e.target.value || undefined) as ReviewVerdict | undefined,
                      })}
                    >
                      <option value="">未判词</option>
                      {REVIEW_VERDICTS.map((v) => <option key={v} value={v}>{v}</option>)}
                    </select>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}
    </div>
  );
}
