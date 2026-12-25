import type { PrivacyLevel, StoryScene, YearbookData } from '../types/yearbook';
import { escapeHtml } from './export';
import { isSafeStoryPhotoSrc } from './import';
import { buildStoryScenes, STORY_SCENE_SPECS } from './story';

const STORY_CSS = `
:root{--paper:#F4F0E6;--ink:#171916;--rule:#C8BFAE;--red:#C83E2B;--green:#1D4E45;--muted:#5B5E57;}
*{box-sizing:border-box;}
html{margin:0;padding:0;background:var(--paper);color:var(--ink);scroll-snap-type:y mandatory;scroll-behavior:smooth;-webkit-text-size-adjust:100%;}
body{margin:0;padding:0;background:var(--paper);color:var(--ink);font-family:"Noto Sans SC","PingFang SC","Microsoft YaHei",sans-serif;line-height:1.6;}
main{margin:0;padding:0;}
.story-scene{position:relative;min-height:100vh;min-height:100svh;scroll-snap-align:start;scroll-snap-stop:always;display:flex;flex-direction:column;justify-content:space-between;padding:28px 24px 32px;border-bottom:1px solid var(--rule);overflow:hidden;}
.story-scene:nth-child(4n+2){background:#EFE9DC;}
.story-scene:nth-child(4n+3){background:#F8F5EE;}
.scene-top{display:flex;align-items:center;justify-content:space-between;gap:12px;border-bottom:1px solid var(--ink);padding-bottom:12px;font-size:13px;letter-spacing:.12em;color:var(--green);}
.scene-index{font-variant-numeric:tabular-nums;font-weight:700;color:var(--ink);}
.scene-title{margin:0;font-weight:600;}
.scene-body{width:100%;max-width:680px;margin:auto 0;padding:36px 0 24px;}
.scene-kicker{font-size:13px;letter-spacing:.18em;color:var(--red);margin:0 0 14px;}
h1.scene-headline,h2.scene-headline{font-family:"Source Han Serif SC","Noto Serif CJK SC","Songti SC",serif;font-size:clamp(28px,8vw,48px);line-height:1.28;margin:0 0 22px;font-weight:700;letter-spacing:.01em;overflow-wrap:anywhere;}
.scene-line{font-size:17px;line-height:1.7;margin:8px 0;max-width:34em;overflow-wrap:anywhere;}
.scene-facts{display:flex;flex-wrap:wrap;gap:10px;margin-top:24px;}
.scene-fact{border:1px solid var(--rule);background:rgba(244,240,230,.72);padding:8px 12px;border-radius:2px;min-width:96px;}
.scene-fact-label{display:block;font-size:11px;color:var(--muted);letter-spacing:.06em;}
.scene-fact-value{display:block;font-size:14px;font-weight:600;color:var(--ink);margin-top:2px;overflow-wrap:anywhere;}
.scene-photos{display:grid;gap:12px;margin-top:24px;}
.scene-photos.count-2{grid-template-columns:repeat(2,minmax(0,1fr));}
.scene-photos.count-3{grid-template-columns:repeat(3,minmax(0,1fr));}
.scene-photo{margin:0;}
.scene-photo img{display:block;width:100%;max-height:36svh;object-fit:cover;border:1px solid var(--rule);background:#E6DFD1;}
.scene-photo figcaption{font-size:12px;color:var(--muted);margin-top:6px;overflow-wrap:anywhere;}
.scene-bottom{display:flex;justify-content:space-between;align-items:center;gap:12px;font-size:11px;color:var(--muted);letter-spacing:.08em;padding-top:10px;border-top:1px solid var(--rule);}
.demo-badge{color:var(--red);border:1px solid var(--red);padding:1px 6px;font-size:11px;letter-spacing:.08em;}
.demo-notice{max-width:680px;margin:0 auto;padding:12px 24px;font-size:12px;color:var(--red);}
@media (min-width:720px){.story-scene{padding:44px 64px 40px;}.scene-body{max-width:840px;}}
@media (prefers-reduced-motion:reduce){html{scroll-behavior:auto;scroll-snap-type:y proximity;}.story-scene{scroll-snap-stop:normal;}*,*::before,*::after{animation:none!important;transition:none!important;}}
`;

export interface RenderStoryHtmlOptions {
  data?: YearbookData;
  scenes?: readonly StoryScene[];
  audience?: PrivacyLevel;
}

function isYearbookData(value: unknown): value is YearbookData {
  return (
    typeof value === 'object' &&
    value !== null &&
    'schemaVersion' in value &&
    'transactions' in value &&
    'settings' in value
  );
}

function renderPhotoHtml(photo: StoryScene['photos'][number], audience: PrivacyLevel): string {
  if (!isSafeStoryPhotoSrc(photo.src)) return '';
  const alt = audience === 'self' && photo.caption ? photo.caption : '年度故事照片';
  const caption =
    audience === 'self' && photo.caption
      ? `<figcaption>${escapeHtml(photo.caption)}</figcaption>`
      : '';
  return `<figure class="scene-photo"><img src="${escapeHtml(photo.src)}" alt="${escapeHtml(alt)}" loading="lazy" decoding="async">${caption}</figure>`;
}

function renderSceneHtml(scene: StoryScene, audience: PrivacyLevel): string {
  const photos = audience === 'public' ? [] : scene.photos.filter((p) => isSafeStoryPhotoSrc(p.src));
  const factsHtml = scene.facts.length
    ? `<div class="scene-facts">${scene.facts
        .map(
          (f) =>
            `<div class="scene-fact"><span class="scene-fact-label">${escapeHtml(f.label)}</span><span class="scene-fact-value">${escapeHtml(f.value)}</span></div>`,
        )
        .join('')}</div>`
    : '';
  const linesHtml = scene.lines.map((line) => `<p class="scene-line">${escapeHtml(line)}</p>`).join('');
  const photosHtml = photos.length
    ? `<div class="scene-photos count-${photos.length}">${photos.map((p) => renderPhotoHtml(p, audience)).join('')}</div>`
    : '';
  const headingTag = scene.number === 1 ? 'h1' : 'h2';
  const label = `${scene.indexLabel} · ${scene.title}`;

  return `<section class="story-scene" id="scene-${escapeHtml(scene.indexLabel)}" data-scene="${escapeHtml(scene.id)}" aria-label="${escapeHtml(label)}">
  <div class="scene-top"><span class="scene-index">${escapeHtml(scene.indexLabel)} / 12</span><span class="scene-title">${escapeHtml(scene.title)}</span>${scene.isDemo ? '<span class="demo-badge">虚构演示</span>' : ''}</div>
  <div class="scene-body">
    <p class="scene-kicker">NO.${escapeHtml(scene.indexLabel)} · ${escapeHtml(scene.title)}</p>
    <${headingTag} class="scene-headline">${escapeHtml(scene.headline)}</${headingTag}>
    ${linesHtml}
    ${factsHtml}
    ${photosHtml}
  </div>
  <div class="scene-bottom"><span>${scene.number < 12 ? '继续上滑' : '机器留痕，人来署名'}</span><span>${escapeHtml(scene.status)}</span></div>
</section>`;
}

function assertFixedTwelveScenes(scenes: readonly StoryScene[]): void {
  if (!Array.isArray(scenes) || scenes.length !== 12) {
    throw new Error(`故事场景必须恰好为固定 12 屏，当前数量：${Array.isArray(scenes) ? scenes.length : '非数组'}`);
  }
  for (let i = 0; i < STORY_SCENE_SPECS.length; i += 1) {
    const spec = STORY_SCENE_SPECS[i];
    const scene = scenes[i];
    if (!scene || scene.id !== spec.key || scene.number !== spec.number) {
      throw new Error(`故事场景第 ${i + 1} 屏顺序/标识无效：应为 id="${spec.key}" number=${spec.number}，固定 12 屏顺序不可变`);
    }
  }
}

function failNonSelfScenesOnly(audience: PrivacyLevel): never {
  throw new Error(`非 self 受众（${audience}）导出必须提供原始 data 按受众重建，不支持仅传 scenes`);
}

export function renderStoryHtml(
  input: RenderStoryHtmlOptions | YearbookData | readonly StoryScene[],
  audienceArg?: PrivacyLevel,
): string {
  let scenes: readonly StoryScene[];
  let audience: PrivacyLevel = audienceArg ?? 'self';
  let year: number | undefined;
  let dataForNotice: YearbookData | undefined;

  if (Array.isArray(input)) {
    if (audience !== 'self') failNonSelfScenesOnly(audience);
    assertFixedTwelveScenes(input);
    scenes = input;
  } else if (isYearbookData(input)) {
    year = input.year;
    dataForNotice = input;
    scenes = buildStoryScenes(input, audience);
  } else {
    const opts = input as RenderStoryHtmlOptions;
    audience = opts.audience ?? audienceArg ?? 'self';
    if (opts.data) {
      year = opts.data.year;
      dataForNotice = opts.data;
    }
    if (opts.scenes !== undefined) {
      if (audience === 'self') {
        assertFixedTwelveScenes(opts.scenes);
        scenes = opts.scenes;
      } else if (opts.data) {
        scenes = buildStoryScenes(opts.data, audience);
      } else {
        failNonSelfScenesOnly(audience);
      }
    } else if (opts.data) {
      scenes = buildStoryScenes(opts.data, audience);
    } else {
      throw new Error('renderStoryHtml 需要提供原始 data 或固定 12 屏 scenes');
    }
  }

  const effectiveScenes = scenes;
  const safeTitle = year ? `${year} 年度故事` : '年度故事';
  const audienceLabel = audience === 'self' ? '私享本地版' : audience === 'trusted' ? '指定朋友版' : '公网粗粒度版';
  const demoNotice = dataForNotice?.isFictionalDemo
    ? `<p class="demo-notice">${
        escapeHtml(audience === 'self' && dataForNotice.demoNotice ? dataForNotice.demoNotice : '本页展示虚构演示数据，非真实个人事实。')
      }</p>`
    : '';

  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; object-src 'none'; base-uri 'none'; form-action 'none'">
<title>${escapeHtml(safeTitle)} · 机器留痕，人来署名（${escapeHtml(audienceLabel)}）</title>
<style>${STORY_CSS}</style>
</head>
<body>
${demoNotice}
<main>
${effectiveScenes.map((s) => renderSceneHtml(s, audience)).join('\n')}
</main>
</body>
</html>`;
}
