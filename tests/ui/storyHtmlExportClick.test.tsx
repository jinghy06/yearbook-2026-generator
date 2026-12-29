import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import storyViewSource from '../../src/components/story/StoryView.tsx?raw';
import exportCenterSource from '../../src/components/ExportCenter.tsx?raw';
import storyExportSource from '../../src/lib/storyExport.ts?raw';
import { createFictionalSampleYearbook } from '../../src/data/sample';
import { generateStoryCards } from '../../src/lib/cards';
import { getStudioCards } from '../../src/hooks/studioState';
import StoryView from '../../src/components/story/StoryView';
import ExportCenter from '../../src/components/ExportCenter';
import type { StudioAction } from '../../src/hooks/studioState';

const mockControl = vi.hoisted(() => {
  const control = {
    holdImport: false,
    gate: Promise.resolve(),
    resolvers: [] as Array<() => void>,
    resetGate: () => undefined,
    releaseGate: () => undefined,
    downloadTextFile: vi.fn(),
    renderStoryHtml: vi.fn(),
  };
  control.resetGate = () => {
    control.gate = new Promise<void>((resolve) => {
      control.resolvers.push(resolve);
    });
  };
  control.releaseGate = () => {
    control.resolvers.shift()?.();
  };
  control.resetGate();
  return control;
});

vi.mock('../../src/lib/export', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/lib/export')>();
  return { ...actual, downloadTextFile: mockControl.downloadTextFile };
});

vi.mock('../../src/lib/storyExport', async () => {
  const gate = mockControl.gate;
  if (mockControl.holdImport) await gate;
  return { renderStoryHtml: mockControl.renderStoryHtml };
});

type AnyElement = { type?: unknown; props?: Record<string, unknown> };

function isElement(value: unknown): value is AnyElement {
  return typeof value === 'object' && value !== null && 'props' in value;
}

function collectElements(node: unknown, pred: (el: AnyElement) => boolean, out: AnyElement[] = []): AnyElement[] {
  if (Array.isArray(node)) {
    for (const item of node) collectElements(item, pred, out);
    return out;
  }
  if (!isElement(node)) return out;
  if (pred(node)) out.push(node);
  collectElements(node.props?.children, pred, out);
  return out;
}

function nodeText(node: unknown): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(nodeText).join('');
  if (isElement(node)) return nodeText(node.props?.children);
  return '';
}

function findButtonByAriaLabel(tree: unknown, label: string): AnyElement {
  const buttons = collectElements(tree, (el) => el.type === 'button' && el.props?.['aria-label'] === label);
  expect(buttons, `button aria-label="${label}"`).toHaveLength(1);
  return buttons[0];
}

function createHookHarness() {
  const internals = (React as unknown as {
    __CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE: { H: unknown };
  }).__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE;
  let slots: unknown[] = [];
  let cursor = 0;

  const dispatcher = {
    useState<T>(initial: T | (() => T)) {
      const index = cursor++;
      if (!(index in slots)) slots[index] = typeof initial === 'function' ? (initial as () => T)() : initial;
      const setState = (next: T | ((prev: T) => T)) => {
        slots[index] = typeof next === 'function' ? (next as (prev: T) => T)(slots[index] as T) : next;
      };
      return [slots[index] as T, setState] as const;
    },
    useRef<T>(initial: T) {
      const index = cursor++;
      if (!(index in slots)) slots[index] = { current: initial };
      return slots[index] as { current: T };
    },
    useMemo<T>(factory: () => T, _deps?: readonly unknown[]) {
      cursor++;
      return factory();
    },
    useCallback<T>(callback: T, _deps?: readonly unknown[]) {
      cursor++;
      return callback;
    },
    useEffect(_effect: () => unknown, _deps?: readonly unknown[]) {
      cursor++;
    },
  };

  return {
    render<R>(fn: () => R): R {
      cursor = 0;
      const previous = internals.H;
      internals.H = dispatcher;
      try {
        return fn();
      } finally {
        internals.H = previous;
      }
    },
  };
}

afterEach(() => {
  mockControl.holdImport = false;
  mockControl.releaseGate();
  mockControl.downloadTextFile.mockReset();
  mockControl.renderStoryHtml.mockReset();
});

describe('story HTML export click paths lazy-load and await storyExport', () => {
  it('uses dynamic import only in click handlers (no static storyExport import or inline data in UI modules)', () => {
    for (const source of [storyViewSource, exportCenterSource]) {
      expect(source).not.toMatch(/import\s*\{[^}]*renderStoryHtml[^}]*\}\s*from\s*['"][^'"]*storyExport/);
      expect(source).toMatch(/import\(\s*['"][^'"]*lib\/storyExport['"]\s*\)/);
    }
    expect(storyExportSource).toContain("from './storyInlineVisuals'");
    expect(storyViewSource).not.toContain('data:image/webp;base64');
    expect(exportCenterSource).not.toContain('data:image/webp;base64');
  });

  it('StoryView topbar click waits for the dynamic storyExport import before downloading and showing notice', async () => {
    mockControl.resetGate();
    mockControl.holdImport = true;
    const sentinel = '<!doctype html><title>STORY_VIEW_SENTINEL</title>';
    mockControl.renderStoryHtml.mockReturnValue(sentinel);
    const data = createFictionalSampleYearbook();
    const harness = createHookHarness();
    const props = {
      data,
      onDispatch: (_action: StudioAction) => undefined,
      onOpenWorkbench: () => undefined,
      onQuickSave: () => undefined,
    };

    const initialTree = harness.render(() => StoryView(props));
    const button = findButtonByAriaLabel(initialTree, '下载故事 HTML');
    expect(button.props?.disabled).toBe(false);

    const clickPromise = Promise.resolve((button.props?.onClick as () => unknown)());
    expect(mockControl.renderStoryHtml).not.toHaveBeenCalled();
    expect(mockControl.downloadTextFile).not.toHaveBeenCalled();

    const busyTree = harness.render(() => StoryView(props));
    expect(findButtonByAriaLabel(busyTree, '下载故事 HTML').props?.disabled).toBe(true);

    mockControl.holdImport = false;
    mockControl.releaseGate();
    await clickPromise;

    expect(mockControl.renderStoryHtml).toHaveBeenCalledTimes(1);
    expect(mockControl.renderStoryHtml).toHaveBeenCalledWith({ data, audience: 'self' });
    expect(mockControl.downloadTextFile).toHaveBeenCalledTimes(1);
    expect(mockControl.downloadTextFile).toHaveBeenCalledWith(`${data.year}-story-12screens-self.html`, sentinel, 'text/html');
    const doneTree = harness.render(() => StoryView(props));
    expect(findButtonByAriaLabel(doneTree, '下载故事 HTML').props?.disabled).toBe(false);
    const notices = collectElements(doneTree, (el) => el.props?.className === 'story-notice-strip');
    expect(notices.map((n) => nodeText(n.props?.children)).join('')).toContain('12 屏故事 HTML 已生成并下载');
  });

  it('ExportCenter button click awaits dynamic import, renders for selected audience and downloads before success notice', async () => {
    mockControl.holdImport = false;
    const sentinel = '<!doctype html><title>EXPORT_CENTER_SENTINEL</title>';
    mockControl.renderStoryHtml.mockReturnValue(sentinel);
    const data = createFictionalSampleYearbook();
    data.storyOverrides = [{ sceneId: 'cover', text: 'PRIVATE_CLICK_CANARY' }];
    const rawCards = generateStoryCards(data);
    const allCards = getStudioCards(data);
    const audience = 'public' as const;
    const harness = createHookHarness();
    const props = {
      data,
      rawCards,
      allCards,
      audience,
      preferredCardId: 'card-01',
      screenPreview: false,
      onAudienceChange: () => undefined,
      onToggleScreenPreview: () => undefined,
      onDispatch: (_action: StudioAction) => undefined,
    };

    const initialTree = harness.render(() => ExportCenter(props));
    const button = findButtonByAriaLabel(initialTree, '导出 12 屏故事 HTML');
    expect(button.props?.disabled).toBe(false);
    mockControl.renderStoryHtml.mockClear();

    const clickPromise = Promise.resolve((button.props?.onClick as () => unknown)());
    expect(mockControl.renderStoryHtml).not.toHaveBeenCalled();
    expect(mockControl.downloadTextFile).not.toHaveBeenCalled();

    const busyTree = harness.render(() => ExportCenter(props));
    expect(findButtonByAriaLabel(busyTree, '导出 12 屏故事 HTML').props?.disabled).toBe(true);

    await clickPromise;

    expect(mockControl.renderStoryHtml).toHaveBeenCalledTimes(1);
    expect(mockControl.renderStoryHtml).toHaveBeenCalledWith({ data, audience });
    expect(mockControl.downloadTextFile).toHaveBeenCalledTimes(1);
    expect(mockControl.downloadTextFile).toHaveBeenCalledWith(`${data.year}-story-12screens-${audience}.html`, sentinel, 'text/html');

    const doneTree = harness.render(() => ExportCenter(props));
    expect(findButtonByAriaLabel(doneTree, '导出 12 屏故事 HTML').props?.disabled).toBe(false);
    const status = collectElements(doneTree, (el) => el.props?.role === 'status').map((el) => nodeText(el.props?.children)).join(' ');
    expect(status).toContain('12 屏故事 HTML 已生成下载');

    mockControl.renderStoryHtml.mockImplementationOnce(() => {
      throw new Error('EXPORT_RENDER_FAILED');
    });
    const retryButton = findButtonByAriaLabel(doneTree, '导出 12 屏故事 HTML');
    await (retryButton.props?.onClick as () => Promise<unknown>)();
    expect(mockControl.downloadTextFile).toHaveBeenCalledTimes(1);
    const errorTree = harness.render(() => ExportCenter(props));
    const alerts = collectElements(errorTree, (el) => el.props?.role === 'alert').map((el) => nodeText(el.props?.children));
    expect(alerts.join(' ')).toContain('EXPORT_RENDER_FAILED');
  });
});
