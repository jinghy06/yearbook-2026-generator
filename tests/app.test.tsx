import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import App from '../src/App';
import { createInitialStudioState, studioReducer, type StudioState } from '../src/hooks/studioState';

function expectExclusiveView(html: string, expected: 'landing' | 'story' | 'workbench') {
  const counts = {
    landing: (html.match(/class="landing-page/g) ?? []).length,
    story: (html.match(/class="story-shell[ "]/g) ?? []).length,
    workbench: (html.match(/class="screen-app studio-shell"/g) ?? []).length,
  };
  const storyScenes = (html.match(/class="story-scene[ "]/g) ?? []).length;

  for (const key of ['landing', 'story', 'workbench'] as const) {
    expect(counts[key], `${expected} view should render ${key} count 1/0`).toBe(key === expected ? 1 : 0);
  }
  expect(storyScenes).toBe(expected === 'story' ? 12 : 0);

  if (expected === 'landing') {
    expect(html).toContain('把这一年，慢慢翻一遍。');
    expect(html).toContain('新建空白报告');
  } else {
    expect(html).not.toContain('把这一年，慢慢翻一遍。');
    expect(html).not.toContain('新建空白报告');
    expect(html).not.toContain('加载虚构演示');
  }
  if (expected === 'workbench') {
    expect(html).toContain('工作台主导航');
    expect(html).toContain('返回 12 屏故事');
  }
}

describe('App entry and mutually exclusive story / landing / workbench views', () => {
  it('starts on a compact landing-only view with a short title and three entries', () => {
    const html = renderToStaticMarkup(<App />);
    expectExclusiveView(html, 'landing');
    expect(html).toContain('机器留痕，人来署名');
    expect(html).toContain('虚构演示');
    expect(html).toContain('选择本地项目 JSON 文件');
    expect(html).not.toMatch(/https?:\/\/[^"']*(fonts|googleapis|analytics)/i);
  });

  it('renders only StoryView (12 scenes, no landing or workbench) after enter-demo', () => {
    const state = studioReducer(createInitialStudioState(), { type: 'enter-demo' });
    const html = renderToStaticMarkup(<App initialState={state} />);
    expectExclusiveView(html, 'story');
    expect(html).toContain('机器留痕，人来署名');
    expect(html).toContain('01 / 12');
  });

  it('keeps landing, story and workbench mutually exclusive across reducer transitions', () => {
    let state: StudioState = studioReducer(createInitialStudioState(), { type: 'enter-demo' });
    state = studioReducer(state, { type: 'open-workbench', section: 'catalog' });
    expectExclusiveView(renderToStaticMarkup(<App initialState={state} />), 'workbench');

    state = studioReducer(state, { type: 'return-to-story' });
    expectExclusiveView(renderToStaticMarkup(<App initialState={state} />), 'story');

    state = studioReducer(state, { type: 'open-workbench', section: 'export' });
    state = studioReducer(state, { type: 'back-to-landing' });
    const landingHtml = renderToStaticMarkup(<App initialState={state} />);
    expectExclusiveView(landingHtml, 'landing');
    expect(landingHtml).toContain('继续当前报告');

    const legacyEntered = { ...state, entered: true, viewMode: undefined };
    expectExclusiveView(renderToStaticMarkup(<App initialState={legacyEntered} />), 'story');
  });
});
