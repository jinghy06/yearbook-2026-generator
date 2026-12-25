import { useState, type ChangeEvent } from 'react';
import { readLocalTextFile } from '../hooks/useYearbookStudio';
import { PRIVACY_BADGE, STATUS_BADGE } from '../hooks/studioState';
import type { PrivacyLevel, StoryCard, StoryCardTag } from '../types/yearbook';

export function PrivacyBadge({ level }: { level: PrivacyLevel }) {
  return <span className={`privacy-badge privacy-${level}`}>{PRIVACY_BADGE[level]}</span>;
}

export function StatusBadge({ status, hidden = false }: { status: StoryCard['status']; hidden?: boolean }) {
  return (
    <span className="status-badges">
      {hidden ? <span className="status-badge status-hidden">已隐藏</span> : null}
      <span className={`status-badge status-${status}`}>{STATUS_BADGE[status]}</span>
    </span>
  );
}

export function TagBadge({ tag }: { tag: StoryCardTag }) {
  const cls = tag === '原始记录' ? 'tag-record' : tag === '候选关联' ? 'tag-candidate' : 'tag-memory';
  return <span className={`tag-chip ${cls}`}>{tag}</span>;
}

export function LegendShape({ shape }: { shape: 'solid' | 'hollow' | 'hatch' }) {
  return <span aria-hidden="true" className={`legend-shape shape-${shape}`} />;
}

interface TextFilePickerProps {
  id: string;
  label: string;
  accept: string;
  onLoaded: (text: string, filename: string) => void;
  onError: (message: string) => void;
  hint?: string;
  buttonText?: string;
}

export function TextFilePicker({ id, label, accept, onLoaded, onError, hint, buttonText }: TextFilePickerProps) {
  const [busy, setBusy] = useState(false);

  const handleChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setBusy(true);
    try {
      const text = await readLocalTextFile(file);
      onLoaded(text, file.name);
    } catch (err) {
      onError(`读取文件失败：${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setBusy(false);
      event.target.value = '';
    }
  };

  return (
    <div className="file-picker">
      <label htmlFor={id} className="file-picker-label">
        {label}
        {hint ? <span className="field-hint">{hint}</span> : null}
      </label>
      <div className="file-input-wrap">
        <input id={id} name={id} type="file" accept={accept} disabled={busy} onChange={handleChange} />
        {busy && buttonText ? <span className="field-hint">{buttonText}</span> : null}
      </div>
    </div>
  );
}

export interface ConfirmDiscardDialogProps {
  label: string;
  onConfirm: () => void;
  onCancel: () => void;
  onBackupAndConfirm: () => void;
}

export function ConfirmDiscardDialog({ label, onConfirm, onCancel, onBackupAndConfirm }: ConfirmDiscardDialogProps) {
  return (
    <div className="dialog-backdrop no-print" role="presentation">
      <div
        className="confirm-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-discard-title"
        aria-describedby="confirm-discard-desc"
      >
        <p className="kicker">未导出修改保护</p>
        <h2 id="confirm-discard-title">当前有尚未导出的修改</h2>
        <p id="confirm-discard-desc">
          继续「{label}」会替换内存中的年结数据。本工具不使用任何浏览器持久化存储，刷新或关闭页面后未导出的内容将无法找回。
        </p>
        <div className="dialog-actions">
          <button type="button" className="btn btn-primary" onClick={onBackupAndConfirm}>
            先导出项目 JSON 备份并继续
          </button>
          <button type="button" className="btn btn-secondary" onClick={onConfirm}>
            不备份，直接替换
          </button>
          <button type="button" className="btn btn-ghost" onClick={onCancel} autoFocus>
            取消，保留当前修改
          </button>
        </div>
      </div>
    </div>
  );
}
