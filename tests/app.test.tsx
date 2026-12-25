import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import App from '../src/App';

describe('minimal smoke App', () => {
  it('renders slogan, fictional-demo notice and all twelve cards with back metrics', () => {
    const html = renderToStaticMarkup(<App />);
    expect(html).toContain('机器留痕，人来署名');
    expect(html).toContain('虚构演示');
    for (let n = 1; n <= 12; n += 1) {
      expect(html).toContain(`NO.${String(n).padStart(2, '0')}`);
    }
    expect(html).toContain('开门三笔');
    expect(html).toContain('补录与无痕卡');
    expect(html).not.toMatch(/https?:\/\/[^"']*(fonts|googleapis|analytics)/i);
  });
});
