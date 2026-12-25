import { describe, expect, it, vi } from 'vitest';
import { generateStoryCards } from '../src/lib/cards';
import { createFictionalSampleYearbook } from '../src/data/sample';
import { canvasToPngBlob, drawShareCard, SHARE_CARD_HEIGHT, SHARE_CARD_WIDTH, wrapCanvasText } from '../src/lib/shareCard';

function fakeCanvas() {
  const calls: string[] = [];
  const texts: string[] = [];
  const events: string[] = [];
  const ctx = {
    fillStyle: '', strokeStyle: '', lineWidth: 1, font: '',
    _textBaseline: 'alphabetic',
    get textBaseline() { return this._textBaseline; },
    set textBaseline(value: string) { this._textBaseline = value; events.push(`baseline:${value}`); },
    fillRect: (x: number, y: number, w: number, h: number) => { events.push('fillRect'); calls.push(`fillRect:${x},${y},${w},${h}`); },
    strokeRect: () => calls.push('strokeRect'),
    beginPath: () => calls.push('beginPath'),
    moveTo: () => calls.push('moveTo'),
    lineTo: () => calls.push('lineTo'),
    arc: () => calls.push('arc'),
    closePath: () => calls.push('closePath'),
    stroke: () => calls.push('stroke'),
    fill: () => calls.push('fill'),
    setLineDash: () => calls.push('setLineDash'),
    save: () => calls.push('save'),
    restore: () => calls.push('restore'),
    fillText: (text: string) => { events.push('fillText'); texts.push(text); calls.push('fillText'); },
    measureText: (text: string) => ({ width: [...text].length * 28 }),
    __events: events,
  };
  const canvas = {
    width: 0,
    height: 0,
    getContext: (kind: string) => (kind === '2d' ? ctx : null),
    toDataURL: () => 'data:image/png;base64,fake',
    toBlob: (cb: (blob: Blob | null) => void) => cb(new Blob(['png'], { type: 'image/png' })),
  } as unknown as HTMLCanvasElement;
  return { canvas, calls, texts, ctx, events };
}

describe('1080x1920 native Canvas share card', () => {
  it('draws fixed 1080x1920 ticket with native primitives and never calls drawImage or network', () => {
    const sample = createFictionalSampleYearbook();
    const card = generateStoryCards(sample)[2];
    card.front.userText = '<script>drawTextOnly()</script>';
    const { canvas, calls, texts, ctx, events } = fakeCanvas();
    const drawImage = vi.fn();
    (fakeCanvas as unknown as { drawImage?: unknown }).drawImage = drawImage;

    drawShareCard(canvas, card);
    expect(ctx.textBaseline).toBe('top');
    expect(events.indexOf('baseline:top')).toBeGreaterThanOrEqual(0);
    expect(events.indexOf('baseline:top')).toBeLessThan(events.indexOf('fillText'));
    expect(canvas.width).toBe(SHARE_CARD_WIDTH);
    expect(canvas.height).toBe(SHARE_CARD_HEIGHT);
    expect(canvas.width).toBe(1080);
    expect(canvas.height).toBe(1920);
    expect(calls[0]).toBe('fillRect:0,0,1080,1920');
    expect(calls.filter((c) => c === 'fillText').length).toBeGreaterThan(5);
    expect(texts.join('\n')).toContain(card.title);
    expect(texts.join('\n')).toContain('机器留痕，人来署名');
    expect(texts.join('\n')).toContain('虚构演示');
    expect(drawImage).not.toHaveBeenCalled();
  });

  it('wraps long CJK and Latin text within maxWidth and caps lines with ellipsis', () => {
    const { ctx } = fakeCanvas();
    const lines = wrapCanvasText(ctx as unknown as CanvasRenderingContext2D, 'abcdefghij\n第二行中文内容很长需要换行处理才能放下', 112, 2);
    expect(lines).toHaveLength(2);
    expect(lines.every((l) => ctx.measureText(l).width <= 112)).toBe(true);
    expect(lines[1]).toMatch(/…$/);
  });

  it('converts canvas to PNG blob via native toBlob and rejects null blob', async () => {
    const { canvas } = fakeCanvas();
    const blob = await canvasToPngBlob(canvas);
    expect(blob.type).toBe('image/png');

    const bad = { toBlob: (cb: (b: Blob | null) => void) => cb(null) } as unknown as HTMLCanvasElement;
    await expect(canvasToPngBlob(bad)).rejects.toThrow(/PNG/);
  });
});
