import { useMemo, useRef, useState } from 'react';
import { buildStoryScenes } from '../../lib/story';
import { downloadTextFile } from '../../lib/export';
import type { StudioAction, StudioSection } from '../../hooks/studioState';
import { useStoryScroll } from '../../hooks/useStoryScroll';
import type { StoryScene, StorySceneKey, StoryPhoto, YearbookData } from '../../types/yearbook';
import { StoryMotif } from './storyMotifs';
import { StoryOverrideEditor } from './StoryOverrideEditor';
import {
  STORY_LAYOUT_BY_SCENE_KEY,
  StoryEditorialVisuals,
  isDarkStoryLayout,
  isFullBleedStoryLayout,
} from './storyEditorial';
import {
  STORY_PHOTO_SLOTS,
  getSlotPhotos,
  reencodeStoryPhoto,
  removeSlotPhoto,
  upsertSlotPhoto,
} from './storyPhotos';

export interface StoryViewProps {
  data: YearbookData;
  notice?: string;
  error?: string;
  onDispatch: (action: StudioAction) => void;
  onOpenWorkbench: (section?: StudioSection) => void;
  onQuickSave: () => void;
  onClearError?: () => void;
}

function isRedundantLine(line: string, headline: string): boolean {
  if (headline.includes(line) || line.includes(headline)) return true;
  const dateRe = /\d{4}-\d{2}-\d{2}/;
  const headlineDate = headline.match(dateRe)?.[0];
  const lineDate = line.match(dateRe)?.[0];
  return Boolean(headlineDate && lineDate && headlineDate === lineDate);
}

export function pickStorySupplement(scene: StoryScene): string | null {
  const headline = scene.headline.trim();
  const line = scene.lines.map((item) => item.trim()).find((item) => item && !isRedundantLine(item, headline));
  return line ?? null;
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
  const scenes = useMemo(() => buildStoryScenes(data, 'self'), [data]);
  const { containerRef, sectionRefs, currentIndex, scrollToIndex } = useStoryScroll(scenes.length);
  const [photosOpen, setPhotosOpen] = useState(false);
  const [busySlot, setBusySlot] = useState<StorySceneKey | null>(null);
  const [photoError, setPhotoError] = useState('');
  const [editingId, setEditingId] = useState<StorySceneKey | null>(null);
  const [localNotice, setLocalNotice] = useState('');
  const [storyExporting, setStoryExporting] = useState(false);
  const [storyExportError, setStoryExportError] = useState('');
  const editButtonRefs = useRef<Partial<Record<StorySceneKey, HTMLButtonElement | null>>>({});

  const currentScene = scenes[currentIndex] ?? scenes[0];
  const photoCount = (data.storyPhotos ?? []).length;
  const visibleNotice = localNotice || notice;
  const overriddenIds = new Set((data.storyOverrides ?? []).filter((o) => o.text.trim()).map((o) => o.sceneId));

  const handleExportStory = async () => {
    setStoryExportError('');
    setStoryExporting(true);
    try {
      const { renderStoryHtml } = await import('../../lib/storyExport');
      const html = renderStoryHtml({ data, audience: 'self' });
      downloadTextFile(`${data.year}-story-12screens-self.html`, html, 'text/html');
      setLocalNotice('12 屏故事 HTML 已生成并下载，断网双击即可打开。');
    } catch (err) {
      setStoryExportError(err instanceof Error ? err.message : String(err));
    } finally {
      setStoryExporting(false);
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
      const photo: StoryPhoto = {
        id: `photo-${sceneId}-${Date.now().toString(36)}`,
        src,
        sceneId,
      };
      onDispatch({ type: 'set-story-photos', photos: upsertSlotPhoto(data.storyPhotos, sceneId, photo) });
      setLocalNotice(`${STORY_PHOTO_SLOTS.find((s) => s.sceneId === sceneId)?.shortLabel ?? ''}照片已放入故事。`);
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusySlot(null);
      input.value = '';
    }
  };

  const closeEditor = (sceneId: StorySceneKey) => {
    setEditingId(null);
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => editButtonRefs.current[sceneId]?.focus());
    } else {
      setTimeout(() => editButtonRefs.current[sceneId]?.focus(), 0);
    }
  };

  return (
    <div className="story-shell">
      <a className="skip-link" href={`#story-scene-${currentScene.indexLabel}`}>跳到当前故事屏</a>

      <header className="story-topbar">
        <div className="story-topbar-brand">
          <span className="story-brand-mark" aria-hidden="true" />
          <span className="story-brand-name">年度故事</span>
          <span className="story-year">{data.year}</span>
          {data.isFictionalDemo ? <span className="stamp-outline">虚构演示</span> : null}
        </div>
        <nav className="story-topbar-actions" aria-label="故事快捷操作">
          <button
            type="button"
            className="story-top-link"
            aria-expanded={photosOpen}
            aria-controls="story-photo-panel"
            onClick={() => setPhotosOpen((open) => !open)}
          >
            照片 {photoCount}/3
          </button>
          <button type="button" className="story-top-link" aria-label="下载故事 HTML" disabled={storyExporting} aria-busy={storyExporting} onClick={handleExportStory}>
            <span className="label-wide">下载故事 HTML</span>
            <span className="label-narrow">下载 HTML</span>
          </button>
          <button
            type="button"
            className="story-top-link story-workbench-link"
            onClick={() => onOpenWorkbench()}
          >
            <span className="label-wide">数据 / 编辑工作台</span>
            <span className="label-narrow">工作台</span>
          </button>
        </nav>
      </header>

      <div className="story-thread-line" aria-hidden="true">
        <svg viewBox="0 0 24 1200" preserveAspectRatio="none" focusable="false">
          <path
            d="M12 0 C9 110, 15 210, 11 320 S10 520, 13 640 S9 880, 12 1010 S14 1140, 12 1200"
            fill="none"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      </div>

      <div className="story-progress-bar" aria-hidden="true">
        <span style={{ width: `${((currentIndex + 1) / 12) * 100}%` }} />
      </div>

      {photosOpen ? (
        <section id="story-photo-panel" className="story-photo-panel" aria-labelledby="story-photo-panel-title">
          <div className="story-panel-heading">
            <div>
              <h2 id="story-photo-panel-title">本地照片 · 最多 3 张</h2>
              <p className="field-hint">仅本地 Canvas 重编码为 JPEG 去除拍摄元数据并限制在 1600px 内；分别放在封面、足迹与私人记忆。</p>
            </div>
            <button type="button" className="btn btn-ghost btn-small" onClick={() => setPhotosOpen(false)}>收起照片面板</button>
          </div>
          <div className="story-photo-slots">
            {STORY_PHOTO_SLOTS.map((slot) => {
              const assigned = getSlotPhotos(data.storyPhotos, slot.sceneId);
              const photo = assigned[0];
              const busy = busySlot === slot.sceneId;
              return (
                <div key={slot.sceneId} className="story-photo-slot">
                  <div className="story-photo-slot-head">
                    <h3>{slot.label}</h3>
                    <span className="mono-tag">{slot.sceneId === 'cover' ? '01' : slot.sceneId === 'footprint' ? '06' : '11'}</span>
                  </div>
                  {photo ? (
                    <figure className="story-photo-preview">
                      <img src={photo.src} alt={photo.caption || `${slot.label}预览`} />
                    </figure>
                  ) : (
                    <div className="story-photo-empty" aria-hidden="true">
                      <StoryMotif sceneKey={slot.sceneId} />
                      <span>未选照片时显示示例配图或意象图</span>
                    </div>
                  )}
                  <div className="field-group">
                    <label className="file-picker-label" htmlFor={`story-photo-input-${slot.sceneId}`}>
                      {photo ? `替换${slot.label}` : `选择${slot.label}`}
                    </label>
                    <input
                      id={`story-photo-input-${slot.sceneId}`}
                      name={`story-photo-${slot.sceneId}`}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      disabled={busySlot !== null}
                      aria-describedby={busy ? `story-photo-busy-${slot.sceneId}` : undefined}
                      onChange={(event) => { void handlePhotoChange(slot.sceneId, event.target); }}
                    />
                    {busy ? <span id={`story-photo-busy-${slot.sceneId}`} className="field-hint">正在本地重编码…</span> : null}
                  </div>
                  {photo ? (
                    <button
                      type="button"
                      className="btn btn-ghost btn-small"
                      onClick={() => onDispatch({ type: 'set-story-photos', photos: removeSlotPhoto(data.storyPhotos, slot.sceneId) })}
                    >
                      移除{slot.label}
                    </button>
                  ) : null}
                </div>
              );
            })}
          </div>
          {photoError ? <p className="field-error" role="alert">{photoError}</p> : null}
          <div className="button-row">
            <button type="button" className="btn btn-secondary btn-small" onClick={onQuickSave}>导出项目 JSON 备份（含改写与照片）</button>
          </div>
        </section>
      ) : null}

      {error ? (
        <div className="alert-box alert-error story-alert" role="alert">
          <div className="alert-row">
            <strong>操作未完成</strong>
            {onClearError ? <button type="button" className="btn btn-ghost btn-small" onClick={onClearError}>关闭提示</button> : null}
          </div>
          <pre>{error}</pre>
        </div>
      ) : null}
      {visibleNotice ? <div className="story-notice-strip" role="status">{visibleNotice}</div> : null}
      {storyExportError ? <div className="alert-box alert-error story-alert" role="alert">故事 HTML 导出失败：{storyExportError}</div> : null}

      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        第 {currentIndex + 1} 屏，共 12 屏：{currentScene.title}
      </div>

      <nav className="story-progress-rail" aria-label="12 屏故事直接跳转">
        <p className="story-progress-readout">{currentScene.indexLabel} / 12</p>
        <ol className="story-progress-dots">
          {scenes.map((scene, index) => (
            <li key={scene.id}>
              <button
                type="button"
                className={`story-dot-btn ${currentIndex === index ? 'is-current' : ''}`}
                aria-label={`跳到第 ${scene.number} 屏：${scene.title}`}
                aria-current={currentIndex === index ? 'step' : undefined}
                onClick={() => scrollToIndex(index, { focus: true })}
              >
                {scene.indexLabel}
              </button>
            </li>
          ))}
        </ol>
        <div className="story-rail-steppers">
          <button
            type="button"
            className="story-step-btn"
            aria-label="上一屏"
            disabled={currentIndex === 0}
            onClick={() => scrollToIndex(currentIndex - 1, { focus: true })}
          >
            ↑
          </button>
          <button
            type="button"
            className="story-step-btn"
            aria-label="下一屏"
            disabled={currentIndex === scenes.length - 1}
            onClick={() => scrollToIndex(currentIndex + 1, { focus: true })}
          >
            ↓
          </button>
        </div>
      </nav>

      <main
        id="story-main"
        ref={containerRef}
        className="story-scroll"
        tabIndex={-1}
        aria-label={`${data.year} 年十二屏连续故事`}
      >
        {scenes.map((scene, index) => {
          const supplement = pickStorySupplement(scene);
          const HeadingTag = scene.number === 1 ? 'h1' : 'h2';
          const isEditing = editingId === scene.id;
          const isOverridden = overriddenIds.has(scene.id);
          const layout = STORY_LAYOUT_BY_SCENE_KEY[scene.id];
          const isFullBleed = isFullBleedStoryLayout(layout);
          const visuals = (
            <StoryEditorialVisuals
              scene={scene}
              previousScenes={scenes}
              year={data.year}
              isDemo={data.isFictionalDemo}
            />
          );
          return (
            <section
              key={scene.id}
              id={`story-scene-${scene.indexLabel}`}
              ref={(el) => { sectionRefs.current[index] = el; }}
              className={`story-scene story-layout-${layout} ${isDarkStoryLayout(layout) ? 'story-scene-dark' : ''} ${currentIndex === index ? 'is-current' : ''}`}
              data-story-position={index}
              data-scene-key={scene.id}
              aria-labelledby={`story-heading-${scene.id}`}
              tabIndex={-1}
            >
              {isFullBleed ? visuals : null}
              <div className="story-scene-inner">
                <div className="story-scene-top">
                  <span className="story-scene-kicker">{scene.title}</span>
                  {isOverridden ? <span className="story-edited-tag">本人改写</span> : null}
                </div>

                <div className={`story-layout-grid story-layout-grid-${layout}`}>
                  {isFullBleed ? null : visuals}
                  <div className="story-scene-body">
                    <HeadingTag id={`story-heading-${scene.id}`} className="story-headline">
                      <span className="sr-only">第 {scene.number} 屏 / 12 · {scene.title}：</span>
                      {scene.headline}
                    </HeadingTag>
                    {supplement ? <p className="story-supplement">{supplement}</p> : null}
                  </div>
                </div>

                <div className={`story-scene-bottom ${scene.number === 1 ? '' : 'story-scene-bottom-actions-only'}`}>
                  {scene.number === 1 ? <span className="story-scroll-cue">上滑，慢慢翻</span> : null}
                  <div className="story-scene-actions">
                    <button
                      ref={(el) => { editButtonRefs.current[scene.id] = el; }}
                      type="button"
                      className="story-inline-btn"
                      aria-expanded={isEditing}
                      aria-controls={`story-editor-wrap-${scene.id}`}
                      onClick={() => setEditingId(isEditing ? null : scene.id)}
                    >
                      {isEditing ? '收起改写' : '改写这一句'}
                    </button>
                    {scene.number === 12 ? (
                      <>
                        <button type="button" className="story-inline-btn" onClick={() => onOpenWorkbench('data')}>数据工作台</button>
                        <button type="button" className="story-inline-btn" onClick={() => onOpenWorkbench('export')}>导出中心</button>
                      </>
                    ) : null}
                  </div>
                </div>

                <div id={`story-editor-wrap-${scene.id}`} className="story-editor-wrap">
                  {isEditing ? (
                    <StoryOverrideEditor
                      scene={scene}
                      isOverridden={isOverridden}
                      onSave={(text) => {
                        onDispatch({ type: 'set-story-override', sceneId: scene.id, text });
                        closeEditor(scene.id);
                      }}
                      onReset={() => {
                        onDispatch({ type: 'set-story-override', sceneId: scene.id, text: '' });
                        closeEditor(scene.id);
                      }}
                      onClose={() => closeEditor(scene.id)}
                    />
                  ) : null}
                </div>
              </div>
            </section>
          );
        })}
      </main>

      <div className="story-mobile-bar" role="group" aria-label="故事翻页与屏号跳转">
        <button
          type="button"
          className="story-mobile-step"
          disabled={currentIndex === 0}
          onClick={() => scrollToIndex(currentIndex - 1, { focus: true })}
        >
          上一屏
        </button>
        <label className="sr-only" htmlFor="story-jump-select">直接选择要跳转的屏号</label>
        <select
          id="story-jump-select"
          className="story-jump-select"
          value={currentIndex}
          onChange={(event) => scrollToIndex(Number(event.target.value), { focus: true })}
        >
          {scenes.map((scene, index) => (
            <option key={scene.id} value={index}>{scene.indexLabel} / 12 · {scene.title}</option>
          ))}
        </select>
        <button
          type="button"
          className="story-mobile-step"
          disabled={currentIndex === scenes.length - 1}
          onClick={() => scrollToIndex(currentIndex + 1, { focus: true })}
        >
          下一屏
        </button>
      </div>
    </div>
  );
}
