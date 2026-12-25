import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import App from '../src/App';
import { createInitialStudioState, studioReducer } from '../src/hooks/studioState';
import { createFictionalSampleYearbook } from '../src/data/sample';
import { buildStoryScenes } from '../src/lib/story';

describe('App entry and default story flow', () => {
  it('starts on a compact landing with a short title, slogan and three entries', () => {
    const html = renderToStaticMarkup(<App />);
    expect(html).toContain('把这一年，慢慢翻一遍。');
    expect(html).toContain('机器留痕，人来署名');
    expect(html).toContain('虚构演示');
    expect(html).toContain('新建空白年结');
    expect(html).toContain('选择本地项目 JSON 文件');
    expect(html).not.toMatch(/https?:\/\/[^"']*(fonts|googleapis|analytics)/i);
  });

  it('enters 12-screen story scenes after demo load with fixed scene order', () => {
    let state = createInitialStudioState();
    state = studioReducer(state, { type: 'enter-demo' });
    expect(state.entered).toBe(true);
    expect(state.viewMode).toBe('story');
    const scenes = buildStoryScenes(state.data, 'self');
    expect(scenes).toHaveLength(12);
    expect(scenes[0].headline).toContain(String(state.data.year));
    expect(state.data.isFictionalDemo).toBe(true);
    expect(createFictionalSampleYearbook().isFictionalDemo).toBe(true);
  });
});
