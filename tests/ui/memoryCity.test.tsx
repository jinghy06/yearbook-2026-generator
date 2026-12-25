import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { createEmptyYearbook } from '../../src/data/empty';
import { upsertMonthlyMemory } from '../../src/hooks/studioState';
import type { MonthlyMemory, YearbookData } from '../../src/types/yearbook';

const hookHarness = vi.hoisted(() => {
  const states: unknown[] = [];
  let cursor = 0;
  return {
    reset() {
      states.length = 0;
      cursor = 0;
    },
    begin() {
      cursor = 0;
    },
    useState<T>(initial: T | (() => T)): [T, (next: T | ((prev: T) => T)) => void] {
      const idx = cursor++;
      if (!(idx in states)) {
        states[idx] = typeof initial === 'function' ? (initial as () => T)() : initial;
      }
      const setState = (next: T | ((prev: T) => T)) => {
        states[idx] = typeof next === 'function'
          ? (next as (prev: T) => T)(states[idx] as T)
          : next;
      };
      return [states[idx] as T, setState];
    },
  };
});

vi.mock('react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react')>();
  return {
    ...actual,
    useState: hookHarness.useState,
    useMemo: <T,>(factory: () => T) => factory(),
  };
});

import ManualEntry from '../../src/components/ManualEntry';
import type { StudioAction } from '../../src/hooks/studioState';

interface ElementLike {
  type?: unknown;
  props?: Record<string, unknown> & { children?: ReactNode };
}

function walk(node: ReactNode, visit: (el: ElementLike) => void) {
  if (Array.isArray(node)) {
    for (const child of node) walk(child, visit);
    return;
  }
  if (!node || typeof node !== 'object') return;
  const el = node as ElementLike;
  if (!el.props) return;
  visit(el);
  walk(el.props.children, visit);
}

function textOf(node: ReactNode): string {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).join('');
  const el = node as ElementLike;
  return el.props ? textOf(el.props.children) : '';
}

function mountMemoryForm(existing: MonthlyMemory | undefined, initialData?: YearbookData) {
  const data = initialData ?? createEmptyYearbook(2026);
  if (existing) data.memories = [existing];
  const dispatched: MonthlyMemory[] = [];
  const onDispatch = (action: StudioAction) => {
    if (action.type === 'save-memory') dispatched.push(action.memory);
  };

  const renderEditorTree = () => {
    hookHarness.begin();
    const root = (ManualEntry as unknown as (props: Record<string, unknown>) => ReactNode)({
      data, selectedMonth: existing?.month ?? 3, onDispatch,
    });
    let editorFn: ((props: Record<string, unknown>) => ReactNode) | undefined;
    let editorProps: Record<string, unknown> = {};
    walk(root, (el) => {
      if (typeof el.type === 'function' && 'existing' in (el.props ?? {}) && el.props?.month !== undefined) {
        editorFn = el.type as (props: Record<string, unknown>) => ReactNode;
        editorProps = el.props!;
      }
    });
    if (!editorFn) throw new Error('MemoryEditor element not found');
    return editorFn(editorProps);
  };

  hookHarness.reset();
  renderEditorTree();

  const findInput = (id: string) => {
    let found: ElementLike | undefined;
    walk(renderEditorTree(), (el) => {
      if (el.props?.id === id) found = el;
    });
    if (!found) throw new Error(`Input #${id} not found`);
    return found;
  };

  const clickButton = (labelPart: string) => {
    let button: ElementLike | undefined;
    walk(renderEditorTree(), (el) => {
      if (el.type === 'button' && textOf(el.props?.children).includes(labelPart)) button = el;
    });
    if (!button) throw new Error(`Button "${labelPart}" not found`);
    (button.props!.onClick as () => void)();
  };

  return {
    getCityInputValue: () => findInput('memory-city').props!.value as string,
    changeCity: (value: string) => {
      (findInput('memory-city').props!.onChange as (e: { target: { value: string } }) => void)({ target: { value } });
    },
    save: () => clickButton('保存本月记忆'),
    skip: () => clickButton('直接标为'),
    saved: () => {
      expect(dispatched).toHaveLength(1);
      return dispatched[0];
    },
    data,
  };
}

function baseMemory(extra: Partial<MonthlyMemory> = {}): MonthlyMemory {
  return {
    id: 'mem-2026-03',
    month: 3,
    dateText: '2026-03',
    datePrecision: 'month',
    text: '三月在西湖边走了很久',
    sensory: '潮湿的春风',
    caption: '春游',
    visibility: 'trusted',
    linkedIds: ['ev-1'],
    allowEvidenceLink: true,
    bystanderConsent: false,
    isDarkCard: false,
    ...extra,
  };
}

describe('ManualEntry monthly memory city persistence', () => {
  it('renders an optional city input pre-filled with the existing city and preserves city on unchanged save', () => {
    const form = mountMemoryForm(baseMemory({ city: '杭州' }));
    expect(form.getCityInputValue()).toBe('杭州');

    form.save();
    const saved = form.saved();
    expect(saved.city).toBe('杭州');

    const next = upsertMonthlyMemory(form.data, saved);
    const stored = next.memories.find((m) => m.month === 3)!;
    expect(stored.city).toBe('杭州');
    expect(stored.text).toBe('三月在西湖边走了很久');
    expect(stored.sensory).toBe('潮湿的春风');
    expect(stored.caption).toBe('春游');
    expect(stored.visibility).toBe('trusted');
    expect(stored.linkedIds).toEqual(['ev-1']);
  });

  it('saves a newly added trimmed city and leaves it undefined when left blank', () => {
    const form = mountMemoryForm(baseMemory());
    form.changeCity('  成都  ');
    expect(form.getCityInputValue()).toBe('  成都  ');
    form.save();
    expect(form.saved().city).toBe('成都');

    hookHarness.reset();
    const blankForm = mountMemoryForm(baseMemory());
    expect(blankForm.getCityInputValue()).toBe('');
    blankForm.save();
    expect(blankForm.saved().city).toBeUndefined();
  });

  it('updates city when the user edits it and removes city only when explicitly cleared', () => {
    const form = mountMemoryForm(baseMemory({ city: '杭州' }));
    form.changeCity('上海');
    form.save();
    expect(form.saved().city).toBe('上海');

    hookHarness.reset();
    const clearForm = mountMemoryForm(baseMemory({ city: '杭州' }));
    clearForm.changeCity('');
    clearForm.save();
    expect(clearForm.saved().city).toBeUndefined();
    expect(upsertMonthlyMemory(clearForm.data, clearForm.saved()).memories[0].city).toBeUndefined();
  });

  it('keeps dark-card privacy invariants unchanged while preserving or clearing city', () => {
    const darkMemory = baseMemory({
      city: '重庆',
      visibility: 'self',
      isDarkCard: true,
      allowEvidenceLink: false,
      linkedIds: [],
    });
    const form = mountMemoryForm(darkMemory);
    form.save();
    const saved = form.saved();
    expect(saved.city).toBe('重庆');
    expect(saved.isDarkCard).toBe(true);
    expect(saved.allowEvidenceLink).toBe(false);
    expect(saved.linkedIds).toEqual([]);
    expect(saved.visibility).toBe('self');

    hookHarness.reset();
    const clearDark = mountMemoryForm(darkMemory);
    clearDark.changeCity('');
    clearDark.save();
    const cleared = clearDark.saved();
    expect(cleared.city).toBeUndefined();
    expect(cleared.isDarkCard).toBe(true);
    expect(cleared.allowEvidenceLink).toBe(false);
  });

  it('does not drop an existing city when marking the month skipped via the quick-skip button', () => {
    const form = mountMemoryForm(baseMemory({ city: '西安' }));
    form.skip();
    expect(form.saved().city).toBe('西安');
    expect(form.saved().skipped).toBe(true);
  });
});
