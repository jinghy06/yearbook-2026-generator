import { useEffect, useRef, useState, type ChangeEvent, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { isDarkMemory, memoryDateLabel, memoryTitleLabel } from '../lib/cards';
import { readLocalTextFile } from '../hooks/useYearbookStudio';
import { PRIVACY_BADGE, STATUS_BADGE } from '../hooks/studioState';
import type { MonthlyMemory, PrivacyLevel, StoryCard, StoryCardTag } from '../types/yearbook';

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

export function MemoryList({ memories, compact = false }: { memories: readonly MonthlyMemory[]; compact?: boolean }) {
  if (memories.length === 0) {
    return <p className="field-hint">当前受众范围内还没有可展示的补录记忆。</p>;
  }
  return (
    <ul className={`memory-list ${compact ? 'memory-list-compact' : ''}`}>
      {memories.map((m) => {
        const dark = isDarkMemory(m);
        return (
          <li key={m.id} className={`memory-list-item ${dark ? 'is-dark-card' : ''}`}>
            <div className="memory-list-head">
              <strong>{memoryTitleLabel(m)}</strong>
              <span className="mono-tag">{memoryDateLabel(m)}</span>
            </div>
            <div className="card-tag-row">
              {dark ? <span className="tag-chip">暗卡 · 不挂证据</span> : null}
              {m.skipped ? <span className="tag-chip">已跳过 / 不答</span> : null}
              <PrivacyBadge level={m.visibility} />
            </div>
            {m.text.trim() ? <p className="memory-list-text">{m.text}</p> : null}
            {m.sensory?.trim() ? <p className="memory-list-sensory">感官：{m.sensory}</p> : null}
          </li>
        );
      })}
    </ul>
  );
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

export interface KeyLikeEvent {
  key: string;
  shiftKey: boolean;
  preventDefault: () => void;
}

export function handleDialogKeydown<T extends { focus: () => void }>(
  event: KeyLikeEvent,
  focusables: readonly T[],
  activeIndex: number,
  onCancel: () => void,
): void {
  if (event.key === 'Escape') {
    event.preventDefault();
    onCancel();
    return;
  }
  if (event.key !== 'Tab' || focusables.length === 0) return;
  event.preventDefault();
  const nextIndex = activeIndex < 0
    ? 0
    : event.shiftKey
      ? (activeIndex - 1 + focusables.length) % focusables.length
      : (activeIndex + 1) % focusables.length;
  focusables[nextIndex].focus();
}

export interface ConfirmDiscardDialogProps {
  label: string;
  onConfirm: () => void;
  onCancel: () => void;
  onBackupAndConfirm: () => void;
}

export function ConfirmDiscardDialog({ label, onConfirm, onCancel, onBackupAndConfirm }: ConfirmDiscardDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const cancelButtonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return undefined;
    const previousActive = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const backgroundRoot = document.querySelector('.screen-app');

    try {
      if (typeof dialog.showModal === 'function' && !dialog.open) {
        dialog.showModal();
      } else if (!dialog.open) {
        dialog.setAttribute('open', '');
      }
    } catch {
      dialog.setAttribute('open', '');
    }
    backgroundRoot?.setAttribute('inert', '');
    cancelButtonRef.current?.focus();

    return () => {
      backgroundRoot?.removeAttribute('inert');
      try {
        if (dialog.open && typeof dialog.close === 'function') dialog.close();
      } catch {
        dialog.removeAttribute('open');
      }
      if (previousActive && previousActive.isConnected) {
        previousActive.focus();
      }
    };
  }, []);

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDialogElement>) => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const focusables = Array.from(
      dialog.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [href]'),
    );
    const activeIndex = focusables.indexOf(document.activeElement as HTMLElement);
    handleDialogKeydown(event, focusables, activeIndex, onCancel);
  };

  return (
    <dialog
      ref={dialogRef}
      className="confirm-dialog"
      aria-labelledby="confirm-discard-title"
      aria-describedby="confirm-discard-desc"
      onCancel={(event) => {
        event.preventDefault();
        onCancel();
      }}
      onKeyDown={onKeyDown}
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
        <button type="button" className="btn btn-ghost" ref={cancelButtonRef} onClick={onCancel}>
          取消，保留当前修改
        </button>
      </div>
    </dialog>
  );
}
