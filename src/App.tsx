import { useState } from 'react';
import { createEmptyYearbook } from './data/empty';
import { createFictionalSampleYearbook } from './data/sample';
import { importYearbookJson } from './lib/import';
import { useYearbookStudio } from './hooks/useYearbookStudio';
import { STUDIO_SECTIONS, type StudioSection, type StudioState } from './hooks/studioState';
import type { PrivacyLevel } from './types/yearbook';
import { ConfirmDiscardDialog } from './components/common';
import LandingPage from './components/LandingPage';
import CatalogView from './components/CatalogView';
import CardStudio from './components/CardStudio';
import DataWorkbench from './components/DataWorkbench';
import ManualEntry from './components/ManualEntry';
import ExportCenter from './components/ExportCenter';
import PrintBooklet from './components/PrintBooklet';
import StoryView from './components/story/StoryView';

export default function App({ initialState }: { initialState?: StudioState } = {}) {
  const { state, dispatch, allCards, exportCards, finance, agent, git, saveProjectBackup } = useYearbookStudio(initialState);
  const [audience, setAudience] = useState<PrivacyLevel>('self');
  const [printPreview, setPrintPreview] = useState(false);

  const handleImportJsonText = (text: string, filename: string) => {
    try {
      const imported = importYearbookJson(text);
      dispatch({
        type: 'request-replace',
        label: `项目 JSON「${filename}」`,
        nextData: imported,
        section: 'catalog',
        viewMode: 'story',
      });
    } catch (err) {
      dispatch({
        type: 'set-error',
        message: `文件「${filename}」未通过项目 JSON 校验：\n${err instanceof Error ? err.message : String(err)}`,
      });
    }
  };

  const handleQuickSave = () => {
    try {
      saveProjectBackup();
      dispatch({ type: 'mark-saved', notice: '项目 JSON 备份已下载到本地，当前修改已保存。' });
    } catch (err) {
      dispatch({ type: 'set-error', message: `导出项目 JSON 失败：${err instanceof Error ? err.message : String(err)}` });
    }
  };

  const goSection = (section: StudioSection) => dispatch({ type: 'set-section', section });

  return (
    <>
      {!state.entered ? (
        <div className="screen-app">
          <LandingPage
            hasSession={state.hasSession}
            dirty={state.dirty}
            error={state.error}
            onLoadDemo={() =>
              dispatch({
                type: 'request-replace',
                label: '虚构演示年结',
                nextData: createFictionalSampleYearbook(),
                section: 'catalog',
                viewMode: 'story',
              })
            }
            onCreateBlank={(year) =>
              dispatch({
                type: 'request-replace',
                label: `${year} 年空白年结`,
                nextData: createEmptyYearbook(year),
                section: 'data',
                viewMode: 'story',
              })
            }
            onImportJsonText={handleImportJsonText}
            onError={(message) => dispatch({ type: 'set-error', message })}
            onResume={() => dispatch({ type: 'resume-session' })}
          />
        </div>
      ) : (state.viewMode ?? 'story') === 'workbench' ? (
        <div className="screen-app studio-shell">
          <a className="skip-link" href="#studio-main">跳到主要内容</a>
          <header className="studio-header">
            <div className="studio-header-main">
              <div>
                <p className="kicker">YEARBOOK STUDIO · 本地年结工作台</p>
                <h1>{state.data.title}</h1>
                <p className="slogan-line">机器留痕，人来署名。</p>
              </div>
              <div className="header-badges">
                <span className="mono-tag">{state.data.year} · {state.data.timeZone}</span>
                <span className="privacy-memory-pill">仅内存处理 · 刷新即清空</span>
                <span className={`dirty-pill ${state.dirty ? 'is-dirty' : ''}`} role="status">
                  {state.dirty ? '● 有未导出修改' : '○ 当前已保存或未修改'}
                </span>
              </div>
            </div>
            <div className="studio-header-actions">
              <button
                type="button"
                className="btn btn-primary btn-small"
                onClick={() => dispatch({ type: 'return-to-story' })}
              >
                返回 12 屏故事
              </button>
              <button type="button" className="btn btn-secondary btn-small" onClick={handleQuickSave}>
                导出项目 JSON 备份
              </button>
              <button type="button" className="btn btn-ghost btn-small" onClick={() => dispatch({ type: 'back-to-landing' })}>
                返回首页 / 切换数据源
              </button>
            </div>
            {state.data.isFictionalDemo ? (
              <div className="demo-banner" role="note">
                <strong>虚构演示数据</strong>
                <span>{state.data.demoNotice ?? '当前为程序生成的虚构样本，不是真实个人事实。'}</span>
              </div>
            ) : null}
          </header>

          <div className="studio-layout">
            <aside className="studio-sidebar">
              <nav aria-label="工作台主导航" className="main-nav">
                <button
                  type="button"
                  className="main-nav-btn story-nav-btn"
                  onClick={() => dispatch({ type: 'return-to-story' })}
                >
                  <span className="nav-label">← 12 屏连续故事</span>
                  <span className="nav-hint">回到默认上滑呈现</span>
                </button>
                {STUDIO_SECTIONS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={`main-nav-btn ${state.section === item.id ? 'is-active' : ''}`}
                    aria-current={state.section === item.id ? 'page' : undefined}
                    onClick={() => goSection(item.id)}
                  >
                    <span className="nav-label">{item.label}</span>
                    <span className="nav-hint">{item.hint}</span>
                  </button>
                ))}
              </nav>
              <div className="sidebar-note">
                <p><strong>隐私与持久化说明</strong></p>
                <p>所有数据只存在于当前标签页内存中，不写入浏览器持久化存储，也不发出任何外部请求。</p>
                <p>离开或刷新页面前，请先导出项目 JSON。关闭标签页时如有未导出修改，浏览器会弹出系统提醒。</p>
              </div>
            </aside>

            <main id="studio-main" className="studio-main" tabIndex={-1}>
              <div className="sr-only" role="status" aria-live="polite">{state.notice}</div>
              {state.notice ? (
                <div className="notice-strip" aria-hidden="true">
                  <span>{state.notice}</span>
                </div>
              ) : null}
              {state.error ? (
                <div className="alert-box alert-error" role="alert">
                  <div className="alert-row">
                    <strong>操作未完成</strong>
                    <button type="button" className="btn btn-ghost btn-small" onClick={() => dispatch({ type: 'clear-error' })}>关闭提示</button>
                  </div>
                  <pre>{state.error}</pre>
                </div>
              ) : null}

              {state.section === 'catalog' ? (
                <CatalogView
                  data={state.data}
                  cards={allCards}
                  financeNetCents={finance.netConsumptionCents}
                  financeExcludedCents={finance.excludedMoneyMovementCents}
                  agentApiCents={agent.cost.apiEquivalentEstimateCents}
                  gitAttributionDenominator={git.attributionDenominator}
                  onOpenCard={(cardId) => dispatch({ type: 'open-card', cardId })}
                  onToggleHidden={(cardId, hidden) => dispatch({ type: 'set-card-hidden', cardId, hidden })}
                  onNavigateSection={goSection}
                />
              ) : null}
              {state.section === 'cards' ? (
                <CardStudio
                  data={state.data}
                  cards={allCards}
                  selectedCardId={state.selectedCardId}
                  onDispatch={dispatch}
                  onGoExport={() => {
                    dispatch({ type: 'set-section', section: 'export' });
                  }}
                />
              ) : null}
              {state.section === 'data' ? (
                <DataWorkbench
                  data={state.data}
                  csvReports={state.csvReports}
                  onDispatch={dispatch}
                  onImportJsonText={handleImportJsonText}
                  onError={(message) => dispatch({ type: 'set-error', message })}
                />
              ) : null}
              {state.section === 'manual' ? (
                <ManualEntry
                  data={state.data}
                  selectedMonth={state.selectedMonth}
                  onDispatch={dispatch}
                />
              ) : null}
              {state.section === 'export' ? (
                <ExportCenter
                  data={state.data}
                  rawCards={exportCards}
                  allCards={allCards}
                  audience={audience}
                  preferredCardId={state.selectedCardId}
                  screenPreview={printPreview}
                  onAudienceChange={setAudience}
                  onToggleScreenPreview={() => setPrintPreview((v) => !v)}
                  onDispatch={dispatch}
                />
              ) : null}
            </main>
          </div>

          <footer className="site-footer">
            <span>本地离线运行 · 无远程字体 · 无分析脚本 · 无浏览器持久化存储</span>
            <span>参与导出的卡片：{exportCards.length} / 12</span>
          </footer>
        </div>
      ) : (
        <StoryView
          data={state.data}
          notice={state.notice}
          error={state.error}
          onDispatch={dispatch}
          onOpenWorkbench={(section) => dispatch({ type: 'open-workbench', section })}
          onQuickSave={handleQuickSave}
          onClearError={() => dispatch({ type: 'clear-error' })}
        />
      )}

      {state.pendingReplacement ? (
        <ConfirmDiscardDialog
          label={state.pendingReplacement.label}
          onConfirm={() => dispatch({ type: 'confirm-replace' })}
          onCancel={() => dispatch({ type: 'cancel-replace' })}
          onBackupAndConfirm={() => {
            try {
              saveProjectBackup();
              dispatch({ type: 'confirm-replace' });
            } catch (err) {
              dispatch({ type: 'set-error', message: `备份导出失败，已取消替换：${err instanceof Error ? err.message : String(err)}` });
              dispatch({ type: 'cancel-replace' });
            }
          }}
        />
      ) : null}

      <PrintBooklet data={state.data} cards={exportCards} audience={audience} screenPreview={false} />
    </>
  );
}
