import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { downloadTextFile } from '../../lib/export';
import { buildStoryShowcase } from '../../lib/storyShowcase';
import { downloadPersonaPoster } from '../../lib/personaPoster';
import type { StudioAction, StudioSection } from '../../hooks/studioState';
import type { StoryScene, StorySceneKey, StoryPhoto, YearbookData } from '../../types/yearbook';
import { StoryOverrideEditor } from './StoryOverrideEditor';
import { MuseumSceneContent, agentExhibitTitle } from './MuseumSceneContent';
import { museumArtFile, resolveMuseumFileUrl, MUSEUM_BADGE_BG_FILE } from './museumAssets';
import { STORY_PHOTO_SLOTS, getSlotPhotos, reencodeStoryPhoto, removeSlotPhoto, upsertSlotPhoto } from './storyPhotos';
import { MUSEUM_CSS } from '../../lib/museumCss';

export interface StoryViewProps {
  data: YearbookData;
  notice?: string;
  error?: string;
  onDispatch: (action: StudioAction) => void;
  onOpenWorkbench: (section?: StudioSection) => void;
  onQuickSave: () => void;
  onClearError?: () => void;
}

export function pickStorySupplement(scene: StoryScene): string | null {
  const headline = scene.headline.trim();
  const line = scene.lines.map((item) => item.trim()).find((item) => item && !(headline.includes(item) || item.includes(headline)));
  return line ?? null;
}

function isPhotoSlotScene(key: StorySceneKey): boolean {
  return STORY_PHOTO_SLOTS.some((s) => s.sceneId === key);
}

export default function StoryView({
  data,
  notice = '',
  error = '',
  onDispatch,
  onOpenWorkbench,
  onQuickSave,
  onClearError,
}: StoryViewProps) {
  const showcase = useMemo(() => buildStoryShowcase(data, 'self'), [data]);
  const scenes = useMemo(() => showcase.scenes.map((s) => s.scene), [showcase]);

  const containerRef = useRef<HTMLElement | null>(null);
  const sectionRefs = useRef<Array<HTMLElement | null>>([]);
  const [currentIndex, setCurrentIndex] = useState(0);

  const scrollToIndex = useCallback((index: number, options?: { focus?: boolean }) => {
    const count = scenes.length;
    if (count <= 0) return;
    const clamped = Math.max(0, Math.min(count - 1, index));
    const container = containerRef.current;
    if (container) {
      const reduced = typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
      container.scrollTo({ top: clamped * container.clientHeight, behavior: reduced ? 'auto' : 'smooth' });
    }
    setCurrentIndex(clamped);
    if (options?.focus) {
      sectionRefs.current[clamped]?.focus({ preventScroll: true });
    }
  }, [scenes.length]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;
    let raf = 0;
    const sync = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const h = container.clientHeight || 1;
        const idx = Math.max(0, Math.min(scenes.length - 1, Math.round(container.scrollTop / h)));
        setCurrentIndex(idx);
      });
    };
    container.addEventListener('scroll', sync, { passive: true });
    return () => { cancelAnimationFrame(raf); container.removeEventListener('scroll', sync); };
  }, [scenes.length]);

  const [photosOpen, setPhotosOpen] = useState(false);
  const [busySlot, setBusySlot] = useState<StorySceneKey | null>(null);
  const [photoError, setPhotoError] = useState('');
  const [editingId, setEditingId] = useState<StorySceneKey | null>(null);
  const [labelId, setLabelId] = useState<StorySceneKey | null>(null);
  const [localNotice, setLocalNotice] = useState('');
  const [storyExporting, setStoryExporting] = useState(false);
  const [storyExportError, setStoryExportError] = useState('');
  const [personaCursor, setPersonaCursor] = useState(0);
  const [posterSaving, setPosterSaving] = useState(false);
  const catalogRef = useRef<HTMLDetailsElement | null>(null);

  const currentShowcase = showcase.scenes[currentIndex] ?? showcase.scenes[0];
  const currentScene = currentShowcase.scene;
  const photoCount = (data.storyPhotos ?? []).length;
  const visibleNotice = localNotice || notice;
  const [noticeDismissed, setNoticeDismissed] = useState(false);
  useEffect(() => {
    setNoticeDismissed(false);
    if (!visibleNotice) return undefined;
    const timer = window.setTimeout(() => setNoticeDismissed(true), 2600);
    return () => window.clearTimeout(timer);
  }, [visibleNotice]);
  const overriddenIds = new Set((data.storyOverrides ?? []).filter((o) => o.text.trim()).map((o) => o.sceneId));
  const editingShowcase = editingId ? showcase.scenes.find((s) => s.scene.id === editingId) : null;
  const labelShowcase = labelId ? showcase.scenes.find((s) => s.scene.id === labelId) : null;
  const personaCount = Math.max(1, showcase.personas.length);
  const activePersona = showcase.personas[personaCursor % personaCount];

  const closeCatalog = () => { if (catalogRef.current) catalogRef.current.open = false; };

  const handleExportStory = async () => {
    setStoryExportError('');
    setStoryExporting(true);
    try {
      const { renderStoryHtml } = await import('../../lib/storyExport');
      const html = renderStoryHtml({ data, audience: 'self' });
      downloadTextFile(`${data.year}-story-12screens-self.html`, html, 'text/html');
      setLocalNotice('12 屏故事 HTML 已生成并下载，断网双击即可打开。');
      closeCatalog();
    } catch (err) {
      setStoryExportError(err instanceof Error ? err.message : String(err));
    } finally {
      setStoryExporting(false);
    }
  };

  const handleSavePoster = async () => {
    if (!activePersona || posterSaving) return;
    setPosterSaving(true);
    setStoryExportError('');
    try {
      await downloadPersonaPoster({
        year: data.year,
        persona: activePersona,
        headline: currentScene.id === 'signature' ? currentScene.headline : `${data.year}年，落款是你。`,
        badgeBgUrl: resolveMuseumFileUrl(MUSEUM_BADGE_BG_FILE),
        artUrl: resolveMuseumFileUrl(museumArtFile('cover')),
        signatureArtUrl: resolveMuseumFileUrl(museumArtFile('signature')),
      });
      setLocalNotice('年度称号海报已导出为 PNG 图片。');
    } catch (err) {
      setStoryExportError(err instanceof Error ? err.message : String(err));
    } finally {
      setPosterSaving(false);
    }
  };

  const handlePhotoChange = async (sceneId: StorySceneKey, input: HTMLInputElement) => {
    const file = input.files?.[0];
    if (!file) return;
    setBusySlot(sceneId);
    setPhotoError('');
    setLocalNotice('');
    try {
      const src = await reencodeStoryPhoto(file);
      const photo: StoryPhoto = { id: `photo-${sceneId}-${Date.now().toString(36)}`, src, sceneId };
      onDispatch({ type: 'set-story-photos', photos: upsertSlotPhoto(data.storyPhotos, sceneId, photo) });
      setLocalNotice('本人照片已放入对应展柜（仅本地处理，已去 EXIF）。');
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusySlot(null);
      input.value = '';
    }
  };

  const handleStageKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (editingId || labelId || photosOpen) return;
    const tag = (event.target as HTMLElement | null)?.tagName?.toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
    if (event.key === 'ArrowDown' || event.key === 'PageDown') {
      event.preventDefault();
      scrollToIndex(Math.min(scenes.length - 1, currentIndex + 1));
    } else if (event.key === 'ArrowUp' || event.key === 'PageUp') {
      event.preventDefault();
      scrollToIndex(Math.max(0, currentIndex - 1));
    } else if (event.key === 'Home') {
      event.preventDefault();
      scrollToIndex(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      scrollToIndex(scenes.length - 1);
    }
  };

  return (
    <div className="story-shell museum-shell" data-museum-theme={currentShowcase.theme}>
      <style>{MUSEUM_CSS}</style>
      <a className="skip-link museum-sr-only" href={`#story-scene-${currentScene.indexLabel}`}>跳到当前展厅</a>

      <div className="museum-hall">
        <aside className="museum-side-nav museum-side-nav-left" aria-label="十二个展厅导航">
          <div className="museum-brand-block">
            <div className="museum-brand-row">
              <span className="museum-seal" aria-hidden="true">留</span>
              <div>
                <p className="museum-brand-title">年度agent报告</p>
                <p className="museum-brand-sub">{data.year} · 人与 Agent 的这一年</p>
              </div>
            </div>
          </div>
          <ol className="museum-chapter-list">
            {showcase.scenes.map((s, i) => (
              <li key={s.scene.id}>
                <button
                  type="button"
                  className={i === currentIndex ? 'is-active' : ''}
                  aria-current={i === currentIndex ? 'step' : undefined}
                  onClick={() => scrollToIndex(i, { focus: false })}
                >
                  <span className="museum-chapter-num">{s.scene.indexLabel}</span>
                  <span>{agentExhibitTitle(s.scene.id)}</span>
                </button>
              </li>
            ))}
          </ol>
          <p className="museum-hall-footnote">把协作，翻成故事。</p>
        </aside>

        <div className="museum-stage-frame">
          <div
            className="museum-stage-viewport"
            onKeyDown={handleStageKeyDown}
            role="region"
            aria-label={`${data.year} 年度故事展厅`}
          >
            <div className="museum-floating-bar">
              <span className="museum-mini-brand"><i aria-hidden="true" />年度agent报告 · {data.year}{data.isFictionalDemo ? ' · 演示' : ''}</span>
              <div className="museum-floating-actions">
                <button type="button" className="museum-pill-btn on-dark-glass" onClick={() => setPhotosOpen(true)} aria-haspopup="dialog">
                  照片 {photoCount}/3
                </button>
                <button
                  type="button"
                  className="museum-pill-btn on-dark-glass"
                  aria-label="下载故事 HTML"
                  disabled={storyExporting}
                  aria-busy={storyExporting}
                  onClick={handleExportStory}
                >
                  {storyExporting ? '打包中…' : '下载 HTML'}
                </button>
                <details className="museum-catalog" ref={catalogRef}>
                  <summary aria-label="打开目录">目录</summary>
                  <div className="museum-catalog-pop">
                    <label htmlFor="story-jump-select">跳转</label>
                    <select
                      id="story-jump-select"
                      className="museum-jump-select"
                      value={currentIndex}
                      onChange={(event) => { scrollToIndex(Number(event.target.value), { focus: false }); closeCatalog(); }}
                    >
                      {scenes.map((scene, index) => (
                        <option key={scene.id} value={index}>{scene.indexLabel} / 12 · {scene.title}</option>
                      ))}
                    </select>
                    <ul className="museum-catalog-links">
                      {scenes.map((scene, index) => (
                        <li key={scene.id}>
                          <button type="button" className={index === currentIndex ? 'is-active' : ''} onClick={() => { scrollToIndex(index); closeCatalog(); }}>
                            <span>{scene.indexLabel} · {scene.title}</span>
                            <span>→</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                    <div className="museum-catalog-extra">
                      <button type="button" className="museum-btn-ghost" onClick={() => { setPhotosOpen(true); closeCatalog(); }}>管理 3 个照片展位</button>
                      <button type="button" className="museum-btn-gold" onClick={() => { onOpenWorkbench(); closeCatalog(); }}>进入数据 / 编辑工作台</button>
                    </div>
                  </div>
                </details>
              </div>
            </div>

            <main
              id="story-main"
              ref={containerRef}
              className="story-scroll museum-scroll"
              tabIndex={-1}
              aria-label={`${data.year} 年十二屏馆藏故事`}
            >
              {showcase.scenes.map((item, index) => {
                const isCurrent = index === currentIndex;
                const isSig = item.scene.id === 'signature';
                const actionSlot = item.scene.id === 'cover' ? (
                  <button type="button" className="museum-cover-cta" onClick={() => scrollToIndex(1)}>
                    翻开报告 <span aria-hidden="true">→</span>
                  </button>
                ) : isSig ? (
                  <>
                    <div className="museum-persona-btn-row">
                      <button type="button" className="museum-btn-ghost" onClick={() => setPersonaCursor((c) => (c + 1) % personaCount)}>
                        ↻ 换一换
                      </button>
                      <button type="button" className="museum-btn-gold" disabled={posterSaving} aria-busy={posterSaving} onClick={handleSavePoster}>
                        {posterSaving ? '生成海报中…' : '保存称号卡'}
                      </button>
                    </div>
                    <div className="museum-persona-subrow">
                      <button type="button" className="museum-text-btn" onClick={() => setEditingId(item.scene.id)}>改写</button>
                      <button type="button" className="museum-text-btn" onClick={() => setLabelId(item.scene.id)}>数据</button>
                      <button type="button" className="museum-text-btn" onClick={() => scrollToIndex(0)}>回封面</button>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="museum-bottom-left">
                      <button type="button" className="museum-text-btn" onClick={() => setEditingId(item.scene.id)}>改写</button>
                      <button type="button" className="museum-text-btn" onClick={() => setLabelId(item.scene.id)}>展签</button>
                      {isPhotoSlotScene(item.scene.id) ? (
                        <button type="button" className="museum-text-btn" onClick={() => setPhotosOpen(true)}>放照片</button>
                      ) : null}
                    </div>
                    <div className="museum-bottom-right">
                      {index < scenes.length - 1 ? (
                        <span className="museum-page-cue">上滑 <span className="chev" aria-hidden="true">⌄</span></span>
                      ) : null}
                      <span className="museum-page-cue">{item.scene.indexLabel} / 12</span>
                    </div>
                  </>
                );

                return (
                  <section
                    key={item.scene.id}
                    id={`story-scene-${item.scene.indexLabel}`}
                    ref={(el) => { sectionRefs.current[index] = el; }}
                    className={`story-scene museum-scene museum-theme-${item.theme} ${item.isDark ? 'museum-scene-is-dark' : ''} ${isCurrent ? 'is-current' : ''}`}
                    data-story-position={index}
                    data-scene-key={item.scene.id}
                    aria-labelledby={`story-heading-${item.scene.id}`}
                    aria-hidden={!isCurrent}
                    tabIndex={-1}
                  >
                    <MuseumSceneContent
                      item={item}
                      year={data.year}
                      isDemo={data.isFictionalDemo}
                      isOverridden={overriddenIds.has(item.scene.id)}
                      persona={activePersona}
                      personaIndex={(personaCursor % personaCount) + 1}
                      resolveArt={(key) => resolveMuseumFileUrl(museumArtFile(key))}
                      resolveBadgeBg={() => resolveMuseumFileUrl(MUSEUM_BADGE_BG_FILE)}
                      actionSlot={actionSlot}
                    />
                    <span id={`story-heading-${item.scene.id}`} className="museum-sr-only">第 {item.scene.number} 屏：{item.scene.title}</span>
                  </section>
                );
              })}
            </main>

            <nav className="museum-progress-rail" aria-label="展厅快速跳转" style={{ color: currentShowcase.isDark ? '#FDE68A' : '#7C5320' }}>
              {scenes.map((scene, index) => (
                <button
                  key={scene.id}
                  type="button"
                  className={`museum-rail-dot ${index === currentIndex ? 'is-current' : ''}`}
                  aria-label={`跳到第 ${scene.number} 屏：${scene.title}`}
                  aria-current={index === currentIndex ? 'true' : undefined}
                  onClick={() => scrollToIndex(index)}
                />
              ))}
            </nav>
          </div>
        </div>

        <aside className="museum-side-panel" aria-label="当前展厅信息与操作">
          <div className="museum-panel-card">
            <p className="museum-panel-eyebrow">{currentScene.indexLabel} / 12</p>
            <h2 className="museum-panel-title">{agentExhibitTitle(currentScene.id)}</h2>
            <div className="museum-panel-tags">
              {overriddenIds.has(currentScene.id) ? <span className="museum-mini-tag">本人改写</span> : null}
              {data.isFictionalDemo ? <span className="museum-mini-tag">虚构演示</span> : null}
            </div>
            <div className="museum-panel-btns">
              <button type="button" className="museum-btn-gold" onClick={() => setEditingId(currentScene.id)}>改写这一句</button>
              <button type="button" className="museum-btn-ghost" onClick={() => setLabelId(currentScene.id)}>查看展签与数据口径</button>
              {isPhotoSlotScene(currentScene.id) ? (
                <button type="button" className="museum-btn-ghost" onClick={() => setPhotosOpen(true)}>
                  {itemHasPhoto(data.storyPhotos, currentScene.id) ? '替换本屏本人照片' : '给本屏放一张本人照片'}
                </button>
              ) : null}
              {currentScene.id === 'signature' ? (
                <button type="button" className="museum-btn-ghost" onClick={handleSavePoster} disabled={posterSaving}>下载称号海报 PNG</button>
              ) : null}
              <div className="museum-panel-divider" />
              <button type="button" className="museum-btn-ghost" onClick={() => onOpenWorkbench()}>数据 / 编辑工作台</button>
              <button type="button" className="museum-btn-ghost" onClick={onQuickSave}>导出项目 JSON 备份</button>
            </div>
          </div>
        </aside>
      </div>

      {error ? (
        <div className="story-alert" role="alert">
          <strong>操作未完成</strong> {onClearError ? <button type="button" className="museum-text-btn" onClick={onClearError}>关闭</button> : null}
          <pre>{error}</pre>
        </div>
      ) : null}
      {visibleNotice && !noticeDismissed ? <div className="story-notice-strip" role="status">{visibleNotice}</div> : null}
      {storyExportError ? <div className="story-alert" role="alert">导出失败：{storyExportError}</div> : null}

      <div className="museum-sr-only" role="status" aria-live="polite" aria-atomic="true">
        第 {currentIndex + 1} 屏，共 12 屏：{currentScene.title}
      </div>

      {editingShowcase ? (
        <div className="museum-modal-backdrop" role="presentation" onClick={() => setEditingId(null)}>
          <div className="museum-sheet" role="dialog" aria-modal="true" aria-label={`改写第 ${editingShowcase.scene.number} 屏文案`} onClick={(e) => e.stopPropagation()}>
            <div className="museum-sheet-head">
              <div>
                <h3 className="museum-sheet-title">给「{editingShowcase.exhibitTitle}」写一句你的话</h3>
                <p className="museum-sheet-sub">只改写故事里的这一句说明，不改原始账单、日志或提交记录。</p>
              </div>
              <button type="button" className="museum-sheet-close" aria-label="关闭改写弹窗" onClick={() => setEditingId(null)}>×</button>
            </div>
            <StoryOverrideEditor
              scene={editingShowcase.scene}
              isOverridden={overriddenIds.has(editingShowcase.scene.id)}
              onSave={(text) => {
                onDispatch({ type: 'set-story-override', sceneId: editingShowcase.scene.id, text });
                setEditingId(null);
              }}
              onReset={() => {
                onDispatch({ type: 'set-story-override', sceneId: editingShowcase.scene.id, text: '' });
                setEditingId(null);
              }}
              onClose={() => setEditingId(null)}
            />
          </div>
        </div>
      ) : null}

      {labelShowcase ? (
        <div className="museum-modal-backdrop" role="presentation" onClick={() => setLabelId(null)}>
          <div className="museum-sheet" role="dialog" aria-modal="true" aria-label="展品展签与数据口径" onClick={(e) => e.stopPropagation()}>
            <div className="museum-sheet-head">
              <div>
                <h3 className="museum-sheet-title">展签 · {labelShowcase.exhibitTitle}</h3>
                <p className="museum-sheet-sub">{labelShowcase.gallery} · 标签：{labelShowcase.primaryTag} · 证据编号 {labelShowcase.scene.evidenceIds.length} 条</p>
              </div>
              <button type="button" className="museum-sheet-close" aria-label="关闭展签弹窗" onClick={() => setLabelId(null)}>×</button>
            </div>
            <div className="museum-label-tag"><h4>计算口径与公式</h4><p>{labelShowcase.formulaNote || '按年内清洗后记录汇总。'}</p></div>
            <div className="museum-label-tag"><h4>分母与样本说明</h4><p>{labelShowcase.denominatorNote || '分母为对应非敏感有效记录数。'}</p></div>
            {labelShowcase.missingSources.length > 0 ? (
              <div className="museum-label-tag"><h4>未接入数据来源</h4><p>{labelShowcase.missingSources.join('、')}（未接入来源不硬算补齐）</p></div>
            ) : null}
            {labelShowcase.boundaries.length > 0 ? (
              <div className="museum-label-tag"><h4>边界与留白原则</h4><p>{labelShowcase.boundaries.join('；')}</p></div>
            ) : null}
          </div>
        </div>
      ) : null}

      {photosOpen ? (
        <div className="museum-modal-backdrop" role="presentation" onClick={() => setPhotosOpen(false)}>
          <div className="museum-sheet" role="dialog" aria-modal="true" aria-labelledby="story-photo-panel-title" onClick={(e) => e.stopPropagation()}>
            <div className="museum-sheet-head">
              <div>
                <h3 className="museum-sheet-title" id="story-photo-panel-title">本人照片 · 三个特展位</h3>
                <p className="museum-sheet-sub">分别放进序厅封面、第五展厅足迹与第十展厅记忆。仅在本地重编码为 JPEG、去除拍摄元数据，不上传。</p>
              </div>
              <button type="button" className="museum-sheet-close" aria-label="关闭照片面板" onClick={() => setPhotosOpen(false)}>×</button>
            </div>
            <section id="story-photo-panel" className="museum-photo-section">
              <div className="museum-photo-grid">
                {STORY_PHOTO_SLOTS.map((slot) => {
                  const photo = getSlotPhotos(data.storyPhotos, slot.sceneId)[0];
                  const busy = busySlot === slot.sceneId;
                  return (
                    <div key={slot.sceneId} className="museum-label-tag">
                      <h4>{slot.label}（第 {slot.sceneId === 'cover' ? '01' : slot.sceneId === 'footprint' ? '06' : '11'} 屏）</h4>
                      {photo ? (
                        <figure className="museum-photo-slot-preview" style={{ margin: '8px 0' }}>
                          <img src={photo.src} alt={`${slot.label}预览`} style={{ width: '100%', maxHeight: 160, objectFit: 'cover', borderRadius: 8 }} />
                        </figure>
                      ) : null}
                      <label className="museum-btn-ghost" htmlFor={`story-photo-input-${slot.sceneId}`} style={{ color: '#7c4a0d', borderColor: 'rgba(150,100,30,.4)', background: '#fff6df', minHeight: 36, fontSize: 12 }}>
                        {busy ? '处理中…' : photo ? `替换${slot.shortLabel}照片` : `选择${slot.shortLabel}照片`}
                      </label>
                      <input
                        id={`story-photo-input-${slot.sceneId}`}
                        name={`story-photo-${slot.sceneId}`}
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        disabled={busySlot !== null}
                        style={{ display: 'block', marginTop: 6, fontSize: 11, maxWidth: '100%' }}
                        onChange={(event) => { void handlePhotoChange(slot.sceneId, event.target); }}
                      />
                      {photo ? (
                        <button type="button" className="museum-text-btn" style={{ color: '#9f2d1f' }} onClick={() => onDispatch({ type: 'set-story-photos', photos: removeSlotPhoto(data.storyPhotos, slot.sceneId) })}>
                          移除这张
                        </button>
                      ) : null}
                    </div>
                  );
                })}
              </div>
              {photoError ? <p role="alert" style={{ color: '#b42318', fontSize: 12 }}>{photoError}</p> : null}
            </section>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function itemHasPhoto(photos: readonly StoryPhoto[] | undefined, sceneId: StorySceneKey): boolean {
  return (photos ?? []).some((p) => (p.sceneId ?? 'cover') === sceneId);
}
