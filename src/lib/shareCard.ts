import type { PrivacyLevel, StoryCard, YearbookData } from '../types/yearbook';
import { getMemoriesForAudience, isDarkMemory, memoryDateLabel, memoryTitleLabel } from './cards';

export const SHARE_CARD_WIDTH = 1080;
export const SHARE_CARD_HEIGHT = 1920;

const SERIF = '"Source Han Serif SC", "Noto Serif CJK SC", "Songti SC", serif';
const SANS = '"Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif';
const MONO = '"IBM Plex Mono", "SFMono-Regular", Consolas, monospace';

const STATUS_TEXT: Record<StoryCard['status'], string> = {
  ready: '证据就绪 · 背面见分母',
  degraded_cases: '样本不足 · 只展示真实案例',
  awaiting_input: '待本人补录',
};

function ellipsize(ctx: CanvasRenderingContext2D, line: string, maxWidth: number): string {
  let result = line;
  while (result.length > 0 && ctx.measureText(`${result}…`).width > maxWidth) {
    result = result.slice(0, -1);
  }
  return result.length > 0 ? `${result}…` : '…';
}

export function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  if (maxLines <= 0) return [];
  const lines: string[] = [];
  const paragraphs = text.split(/\r?\n/);
  for (const paragraph of paragraphs) {
    let current = '';
    for (const char of paragraph) {
      if (!current) {
        current = char;
        continue;
      }
      if (ctx.measureText(current + char).width <= maxWidth) {
        current += char;
      } else {
        lines.push(current);
        current = char;
      }
    }
    lines.push(current);
  }
  const nonEmpty = lines.length > 0 ? lines : [''];
  if (nonEmpty.length <= maxLines) return nonEmpty;
  const sliced = nonEmpty.slice(0, maxLines);
  const lastIndex = maxLines - 1;
  sliced[lastIndex] = ellipsize(ctx, sliced[lastIndex], maxWidth);
  return sliced;
}

function drawTicketMotif(ctx: CanvasRenderingContext2D, card: StoryCard, x: number, y: number): void {
  ctx.save();
  ctx.strokeStyle = '#1D4E45';
  ctx.lineWidth = 5;
  const motif = ((card.number - 1) % 4) + 1;
  if (motif === 1) {
    for (let i = 0; i < 3; i += 1) {
      ctx.strokeRect(x + i * 34, y + (2 - i) * 26, 250, 140);
    }
  } else if (motif === 2) {
    ctx.beginPath();
    ctx.arc(x + 130, y + 90, 86, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x + 190, y + 90, 86, 0, Math.PI * 2);
    ctx.stroke();
  } else if (motif === 3) {
    for (let i = 0; i < 5; i += 1) {
      ctx.strokeRect(x + i * 50, y + 150 - (i + 1) * 28, 32, (i + 1) * 28);
    }
  } else {
    ctx.setLineDash([16, 12]);
    ctx.beginPath();
    ctx.moveTo(x, y + 120);
    ctx.lineTo(x + 90, y + 120);
    ctx.lineTo(x + 140, y + 30);
    ctx.lineTo(x + 320, y + 30);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();
}

export function drawShareCard(
  canvas: HTMLCanvasElement,
  card: StoryCard,
  options: { demoLabel?: string; data?: YearbookData; audience?: PrivacyLevel } = {},
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('当前环境不支持 Canvas 2D，无法绘制分享卡');

  canvas.width = SHARE_CARD_WIDTH;
  canvas.height = SHARE_CARD_HEIGHT;
  ctx.textBaseline = 'top';

  ctx.fillStyle = '#F4F0E6';
  ctx.fillRect(0, 0, SHARE_CARD_WIDTH, SHARE_CARD_HEIGHT);

  ctx.strokeStyle = '#171916';
  ctx.lineWidth = 3;
  ctx.strokeRect(54, 54, SHARE_CARD_WIDTH - 108, SHARE_CARD_HEIGHT - 108);
  ctx.lineWidth = 1;
  ctx.strokeRect(68, 68, SHARE_CARD_WIDTH - 136, SHARE_CARD_HEIGHT - 136);

  ctx.fillStyle = '#1D4E45';
  ctx.font = `600 26px ${MONO}`;
  ctx.fillText(`${card.actTitle}  ·  NO.${String(card.number).padStart(2, '0')} / 12`, 116, 124);

  ctx.fillStyle = '#C83E2B';
  ctx.strokeStyle = '#C83E2B';
  ctx.lineWidth = 3;
  ctx.strokeRect(820, 108, 146, 52);
  ctx.font = `600 24px ${SANS}`;
  ctx.fillText(card.primaryTag, 844, 120);

  drawTicketMotif(ctx, card, 120, 230);

  ctx.fillStyle = '#171916';
  ctx.font = `700 76px ${SERIF}`;
  ctx.fillText(card.title, 116, 450, 860);

  ctx.fillStyle = '#171916';
  ctx.font = `600 40px ${SANS}`;
  const headlineLines = wrapCanvasText(ctx, card.front.headline, 840, 3);
  headlineLines.forEach((line, i) => ctx.fillText(line, 116, 580 + i * 58, 850));

  const audience = options.audience ?? 'self';
  const card12Memories = card.number === 12 && options.data
    ? getMemoriesForAudience(options.data.memories, audience)
    : [];

  if (card12Memories.length > 0) {
    ctx.fillStyle = '#1D4E45';
    ctx.font = `600 26px ${SANS}`;
    ctx.fillText('月度补录明细 · 本人署名记忆（暗卡无证据关联）', 116, 752, 848);

    const maxItems = 5;
    const shown = card12Memories.slice(0, maxItems);
    shown.forEach((m, i) => {
      const baseY = 804 + i * 156;
      ctx.fillStyle = '#1D4E45';
      ctx.font = `600 24px ${SANS}`;
      const darkTag = isDarkMemory(m) ? '【暗卡】' : '';
      const header = `${darkTag}${memoryTitleLabel(m)} ｜ ${memoryDateLabel(m)}`;
      wrapCanvasText(ctx, header, 828, 1).forEach((line) => ctx.fillText(line, 116, baseY, 828));

      ctx.fillStyle = '#171916';
      ctx.font = `400 28px ${SERIF}`;
      const bodyLines = wrapCanvasText(ctx, m.text.trim() || '（本月跳过或未填正文）', 828, 2);
      bodyLines.forEach((line, j) => ctx.fillText(line, 116, baseY + 36 + j * 38, 828));

      if (m.sensory?.trim()) {
        ctx.fillStyle = '#5B5E57';
        ctx.font = `22px ${SANS}`;
        wrapCanvasText(ctx, `感官：${m.sensory}`, 828, 1).forEach((line) => {
          ctx.fillText(line, 116, baseY + 36 + bodyLines.length * 38 + 2, 828);
        });
      }
    });

    if (card12Memories.length > maxItems) {
      ctx.fillStyle = '#5B5E57';
      ctx.font = `22px ${SANS}`;
      ctx.fillText(`其余 ${card12Memories.length - maxItems} 个月补录请见 HTML / Markdown 完整版`, 116, 1660, 828);
    }
  } else {
    ctx.strokeStyle = '#C8BFAE';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(116, 790);
    ctx.lineTo(964, 790);
    ctx.stroke();

    ctx.fillStyle = '#C83E2B';
    ctx.fillRect(116, 850, 10, 560);

    ctx.fillStyle = '#171916';
    ctx.font = `500 46px ${SERIF}`;
    const safeQuote = card.number === 12 && audience !== 'self' && options.data
      ? '本受众档位仅展示白名单聚合比例与补录覆盖档位，不展示任何记忆原文。'
      : card.front.userText;
    const userLines = wrapCanvasText(ctx, safeQuote, 790, 8);
    userLines.forEach((line, i) => ctx.fillText(line, 156, 866 + i * 68, 800));

    ctx.fillStyle = '#1D4E45';
    ctx.font = `600 28px ${SANS}`;
    ctx.fillText('正面一句话 · 我的补录', 156, 1450);

    ctx.strokeStyle = '#171916';
    ctx.lineWidth = 2;
    ctx.strokeRect(116, 1520, 848, 210);
    ctx.fillStyle = '#171916';
    ctx.font = `600 26px ${SANS}`;
    const preview = card.back.legend.slice(0, 2);
    preview.forEach((item, i) => {
      const line = `${item.label}：${item.value}`;
      wrapCanvasText(ctx, line, 790, 1).forEach((wrapped) => ctx.fillText(wrapped, 144, 1552 + i * 72, 790));
    });
    ctx.font = `24px ${SANS}`;
    ctx.fillStyle = '#5B5E57';
    ctx.fillText(STATUS_TEXT[card.status], 144, 1690, 790);
  }

  ctx.fillStyle = '#171916';
  ctx.font = `600 34px ${SERIF}`;
  ctx.fillText('机器留痕，人来署名。', 116, 1784);

  const demoLabel = options.demoLabel ?? (card.isDemo ? '虚构演示' : undefined);
  if (demoLabel) {
    ctx.strokeStyle = '#C83E2B';
    ctx.lineWidth = 4;
    ctx.strokeRect(770, 1758, 200, 64);
    ctx.fillStyle = '#C83E2B';
    ctx.font = `700 30px ${SANS}`;
    ctx.fillText(demoLabel, 798, 1772);
  }
}

export function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise<Blob>((resolve, reject) => {
    if (typeof canvas.toBlob !== 'function') {
      reject(new Error('当前环境不支持 Canvas.toBlob PNG 导出'));
      return;
    }
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Canvas 导出 PNG 失败：toBlob 返回空值'));
    }, 'image/png');
  });
}

export function downloadShareCardPng(blob: Blob, filename = 'share-card-1080x1920.png'): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = 'noopener';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
