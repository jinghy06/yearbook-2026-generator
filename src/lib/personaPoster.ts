import type { PersonaCandidate } from './storyShowcase';

export interface PersonaPosterInput {
  year: number;
  persona: PersonaCandidate;
  headline: string;
  badgeBgUrl: string;
  artUrl: string;
  signatureArtUrl?: string;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('海报配图加载失败，请重试。'));
    img.src = src;
  });
}

function roundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawCoverImage(ctx: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number, offsetYRatio = 0.5): void {
  const scale = Math.max(w / img.width, h / img.height);
  const dw = img.width * scale;
  const dh = img.height * scale;
  const dx = x + (w - dw) / 2;
  const extraY = h - dh;
  const dy = y + extraY * Math.max(0, Math.min(1, offsetYRatio));
  ctx.drawImage(img, dx, dy, dw, dh);
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
  const chars = Array.from(text.trim());
  const lines: string[] = [];
  let cur = '';
  for (const ch of chars) {
    const next = cur + ch;
    if (ctx.measureText(next).width > maxWidth && cur) {
      lines.push(cur);
      cur = ch;
      if (lines.length === maxLines) break;
    } else {
      cur = next;
    }
  }
  if (lines.length < maxLines && cur) lines.push(cur);
  else if (lines.length === maxLines) {
    const consumed = lines.join('').length;
    if (consumed < chars.length) lines[maxLines - 1] = `${lines[maxLines - 1].slice(0, -1)}…`;
  }
  return lines;
}

export async function renderPersonaPosterCanvas(input: PersonaPosterInput): Promise<HTMLCanvasElement> {
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1920;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('当前浏览器不支持 Canvas 海报绘制。');

  const bgImg = await loadImage(input.badgeBgUrl);
  const artImg = await loadImage(input.artUrl).catch(() => null);
  const sigImg = input.signatureArtUrl ? await loadImage(input.signatureArtUrl).catch(() => null) : null;

  // Backdrop
  ctx.fillStyle = '#101a33';
  ctx.fillRect(0, 0, 1080, 1920);
  drawCoverImage(ctx, bgImg, 0, 0, 1080, 1920, 0.5);

  const topGrad = ctx.createLinearGradient(0, 0, 0, 1920);
  topGrad.addColorStop(0, 'rgba(10, 16, 34, 0.55)');
  topGrad.addColorStop(0.5, 'rgba(10, 16, 34, 0.05)');
  topGrad.addColorStop(1, 'rgba(10, 16, 34, 0.65)');
  ctx.fillStyle = topGrad;
  ctx.fillRect(0, 0, 1080, 1920);

  // Outer gold frame
  roundRectPath(ctx, 44, 44, 992, 1832, 56);
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#E8C26A';
  ctx.stroke();
  roundRectPath(ctx, 56, 56, 968, 1808, 46);
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(253, 230, 138, 0.55)';
  ctx.stroke();

  // Top heading
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#FCD34D';
  ctx.font = '700 28px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillText('年度agent报告', 540, 126);

  ctx.fillStyle = '#FFF8E8';
  ctx.font = '900 68px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillText(`你的${input.year}年度称号`, 540, 214);

  // Inner badge card
  const cx = 96, cy = 300, cw = 888, ch = 1150;
  ctx.save();
  roundRectPath(ctx, cx, cy, cw, ch, 44);
  ctx.fillStyle = '#15224A';
  ctx.fill();
  ctx.clip();
  drawCoverImage(ctx, bgImg, cx, cy, cw, ch, 0.62);

  const cardShade = ctx.createLinearGradient(0, cy, 0, cy + ch);
  cardShade.addColorStop(0, 'rgba(8, 14, 32, 0.42)');
  cardShade.addColorStop(0.38, 'rgba(8, 14, 32, 0.06)');
  cardShade.addColorStop(0.62, 'rgba(8, 14, 32, 0.12)');
  cardShade.addColorStop(1, 'rgba(8, 14, 32, 0.82)');
  ctx.fillStyle = cardShade;
  ctx.fillRect(cx, cy, cw, ch);

  // Badge pill
  const pillText = input.persona.badge;
  ctx.font = '700 25px "PingFang SC", "Microsoft YaHei", sans-serif';
  const pillW = ctx.measureText(pillText).width + 56;
  roundRectPath(ctx, 540 - pillW / 2, cy + 44, pillW, 48, 24);
  ctx.fillStyle = 'rgba(252, 211, 77, 0.2)';
  ctx.fill();
  ctx.strokeStyle = '#FCD34D';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#FDE68A';
  ctx.fillText(pillText, 540, cy + 69);

  // Persona title
  ctx.fillStyle = '#FFFBEB';
  ctx.shadowColor = 'rgba(0,0,0,0.5)';
  ctx.shadowBlur = 24;
  ctx.font = '900 92px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillText(input.persona.title, 540, cy + 188);
  ctx.shadowBlur = 0;

  // Subtitle
  ctx.fillStyle = '#FDE9B8';
  ctx.font = '600 30px "PingFang SC", "Microsoft YaHei", sans-serif';
  const subLines = wrapLines(ctx, input.persona.subtitle, cw - 120, 2);
  subLines.forEach((line, i) => ctx.fillText(line, 540, cy + 272 + i * 44));

  // Medal accent centered in the starry space above the horizon arc
  if (sigImg || artImg) {
    const medal = sigImg ?? artImg!;
    ctx.save();
    ctx.shadowColor = 'rgba(252, 211, 77, 0.35)';
    ctx.shadowBlur = 36;
    ctx.drawImage(medal, 540 - 125, cy + 425, 250, 250);
    ctx.restore();
  }

  // Metrics capsules near bottom
  const metrics = input.persona.metrics.slice(0, 2);
  metrics.forEach((m, i) => {
    const bw = 360;
    const bx = i === 0 ? cx + 56 : cx + cw - 56 - bw;
    const by = cy + ch - 236;
    roundRectPath(ctx, bx, by, bw, 118, 24);
    ctx.fillStyle = 'rgba(14, 20, 40, 0.68)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(253, 230, 138, 0.4)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#D8C8A8';
    ctx.font = '400 24px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(m.label, bx + bw / 2, by + 34);
    ctx.fillStyle = '#FDE68A';
    ctx.font = '800 42px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(m.value, bx + bw / 2, by + 82);
  });

  ctx.fillStyle = '#FFF3D6';
  ctx.font = '700 26px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillText(`@ ${input.year} 年度agent报告`, 540, cy + ch - 68);
  ctx.restore();

  // Card gold border
  roundRectPath(ctx, cx, cy, cw, ch, 44);
  ctx.lineWidth = 7;
  ctx.strokeStyle = '#F3CF7A';
  ctx.stroke();

  // Bottom headline
  ctx.textAlign = 'left';
  ctx.fillStyle = '#FFF8E8';
  ctx.font = '700 34px "PingFang SC", "Microsoft YaHei", "Songti SC", serif';
  const headLines = wrapLines(ctx, input.headline, 860, 2);
  headLines.forEach((line, i) => ctx.fillText(line, 106, 1536 + i * 46));

  ctx.fillStyle = '#FCD34D';
  ctx.font = '700 24px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillText(`${input.year} 年度agent报告`, 106, 1806);

  return canvas;
}

export async function downloadPersonaPoster(input: PersonaPosterInput): Promise<void> {
  const canvas = await renderPersonaPosterCanvas(input);
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('海报导出为空，请重试。'))), 'image/png');
  });
  const url = URL.createObjectURL(blob);
  try {
    const a = document.createElement('a');
    a.href = url;
    a.download = `${input.year}-年度称号-${input.persona.title}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }
}
