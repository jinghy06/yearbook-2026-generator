import { useEffect, useState } from 'react';
import type { StoryScene } from '../../types/yearbook';

export interface StoryOverrideEditorProps {
  scene: StoryScene;
  isOverridden: boolean;
  onSave: (text: string) => void;
  onReset: () => void;
  onClose: () => void;
}

export function StoryOverrideEditor({ scene, isOverridden, onSave, onReset, onClose }: StoryOverrideEditorProps) {
  const [draft, setDraft] = useState(scene.headline);

  useEffect(() => {
    setDraft(scene.headline);
  }, [scene.headline, scene.id]);

  const trimmed = draft.replace(/\s+/g, ' ').trim();

  return (
    <form
      className="story-override-editor"
      aria-label={`改写第 ${scene.number} 屏文案`}
      onSubmit={(event) => {
        event.preventDefault();
        if (!trimmed) return;
        onSave(trimmed);
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.stopPropagation();
          onClose();
        }
      }}
    >
      <div className="story-override-field">
        <label className="field-label" htmlFor={`story-override-${scene.id}`}>
          第 {scene.number} 屏主文案（留一句你自己的话）
        </label>
        <textarea
          id={`story-override-${scene.id}`}
          name={`story-override-${scene.id}`}
          rows={2}
          maxLength={120}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
        />
        <div className="story-override-meta">
          <span className="field-hint">仅自己可见的私享改写 · {draft.length} / 120 字 · 不改动原始记录</span>
          {isOverridden ? <span className="story-edited-tag">已本人改写</span> : null}
        </div>
      </div>
      <div className="button-row">
        <button type="submit" className="btn btn-primary btn-small" disabled={!trimmed}>保存改写</button>
        {isOverridden ? (
          <button type="button" className="btn btn-ghost btn-small" onClick={onReset}>恢复默认文案</button>
        ) : null}
        <button type="button" className="btn btn-ghost btn-small" onClick={onClose}>取消</button>
      </div>
    </form>
  );
}
