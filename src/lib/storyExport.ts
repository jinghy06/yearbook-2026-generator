import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import type { PrivacyLevel, StoryPhoto, StoryScene, StorySceneKey, YearbookData } from '../types/yearbook';
import { escapeHtml } from './export';
import { isSafeStoryPhotoSrc } from './import';
import { STORY_SCENE_SPECS } from './story';
import { buildStoryShowcase, type SceneShowcase } from './storyShowcase';
import { createEmptyYearbook } from '../data/empty';
import { MuseumSceneContent } from '../components/story/MuseumSceneContent';
import { MUSEUM_INLINE_ARTS } from './museumInlineArts';
import { MUSEUM_CSS } from './museumCss';

const OFFLINE_BASE_CSS = `
html, body { margin: 0; padding: 0; width: 100%; height: 100dvh; overflow: hidden; background: #120d08; -webkit-text-size-adjust: 100%; }
body { font-family: "PingFang SC", "Microsoft YaHei", system-ui, sans-serif; }
* { box-sizing: border-box; }
.story-scroll { height: 100dvh; overflow-y: auto; overflow-x: hidden; position: relative; }
.museum-offline .museum-scene-bottom-actions a { text-decoration: none; }
@media (prefers-reduced-motion: reduce) { html { scroll-behavior: auto; } .story-scroll { scroll-behavior: auto !important; } }
`;

const OFFLINE_STAGE_CSS = `
.museum-offline .story-scene { padding-bottom: 52px; }
.museum-offline .museum-offline-top { position: fixed; top: 12px; right: 14px; z-index: 70; }
.museum-offline .museum-demo-notice { bottom: 10px; font-size: 10.5px; max-width: min(92vw, 640px); }
@media (min-width: 1100px) {
  .museum-offline { display: flex; justify-content: center; background: radial-gradient(ellipse 55% 70% at 50% 42%, #2f2113 0%, #16100a 62%, #0c0906 100%); }
  .museum-offline .museum-scroll { width: min(100vw, calc(92dvh * 9 / 17)); height: 92dvh; margin: 4dvh 0; border-radius: 30px; outline: 7px solid rgba(232, 194, 106, 0.55); box-shadow: 0 32px 90px rgba(0,0,0,0.68); }
  .museum-offline .story-scene { height: 100%; min-height: 100%; padding-bottom: 34px; }
}
`;

export interface RenderStoryHtmlOptions {
  data?: YearbookData;
  scenes?: readonly StoryScene[];
  audience?: PrivacyLevel;
}

function isYearbookData(value: unknown): value is YearbookData {
  return typeof value === 'object' && value !== null && 'schemaVersion' in value && 'transactions' in value && 'settings' in value;
}

function assertFixedTwelveScenes(scenes: readonly StoryScene[]): void {
  if (!Array.isArray(scenes) || scenes.length !== 12) {
    throw new Error(`故事场景必须恰好为固定 12 屏，当前数量：${Array.isArray(scenes) ? scenes.length : '非数组'}（应为 12）`);
  }
  for (let i = 0; i < STORY_SCENE_SPECS.length; i += 1) {
    const spec = STORY_SCENE_SPECS[i];
    const scene = scenes[i];
    if (!scene || scene.id !== spec.key || scene.number !== spec.number) {
      throw new Error(`故事场景第 ${i + 1} 屏顺序/标识无效：应为 id="${spec.key}" number=${spec.number}，固定 12 屏顺序不可变`);
    }
  }
}

function sanitizeUserPhoto(scene: StoryScene, audience: PrivacyLevel): StoryPhoto | undefined {
  if (audience === 'public') return undefined;
  const found = (scene.photos ?? []).find((p) => p && typeof p.src === 'string' && isSafeStoryPhotoSrc(p.src));
  if (!found) return undefined;
  return { ...found, caption: audience === 'self' ? found.caption : undefined };
}

function fallbackShowcaseFromScenes(scenes: readonly StoryScene[], audience: PrivacyLevel): SceneShowcase[] {
  const base = buildStoryShowcase(createEmptyYearbook(2026), 'self').scenes;
  return base.map((item, i) => {
    const scene = scenes[i];
    return {
      ...item,
      scene,
      status: scene.status,
      hasData: scene.status !== 'awaiting_input',
      userPhoto: sanitizeUserPhoto(scene, audience),
    };
  });
}

function renderStaticScene(
  item: SceneShowcase,
  year: number,
  isDemo: boolean,
  audience: PrivacyLevel,
  personas: ReturnType<typeof buildStoryShowcase>['personas'],
  isOverridden: boolean,
): string {
  const scene = item.scene;
  const isFirst = scene.number === 1;
  const nextScene = STORY_SCENE_SPECS[scene.number] ?? null;
  const effectiveItem: SceneShowcase = { ...item, userPhoto: sanitizeUserPhoto(scene, audience) };
  const actionNode = scene.id === 'cover'
    ? createElement('a', { className: 'museum-cover-cta', href: '#scene-02' }, '翻开报告 ', createElement('span', { 'aria-hidden': 'true' }, '→'))
    : scene.id === 'signature'
      ? createElement('div', { style: { display: 'contents' } },
          createElement('div', { className: 'museum-persona-subrow' }, createElement('span', { className: 'museum-persona-at' }, '纯本地静态版 · 截图即可保存称号卡')),
          createElement('div', { className: 'museum-offline-alt' }, personas.slice(1, 4).map((p) => createElement('span', { key: p.id }, `备选称号：${p.title}`))),
        )
      : createElement('div', { style: { display: 'contents' } },
          createElement('div', { className: 'museum-bottom-left' }, createElement('span', { className: 'museum-page-cue' }, item.primaryTag)),
          createElement('div', { className: 'museum-bottom-right' },
            nextScene ? createElement('a', { className: 'museum-page-cue', href: `#scene-${nextScene.number.toString().padStart(2, '0')}` }, '继续下一页 ⌄') : null,
            createElement('span', { className: 'museum-page-cue' }, `${scene.indexLabel} / 12`),
          ),
        );

  const innerHtml = renderToStaticMarkup(
    createElement(MuseumSceneContent, {
      item: effectiveItem,
      year,
      isDemo,
      isOverridden,
      persona: personas[0],
      personaIndex: 1,
      resolveArt: (key: StorySceneKey) => MUSEUM_INLINE_ARTS[key],
      resolveBadgeBg: () => MUSEUM_INLINE_ARTS['badge-bg'],
      actionSlot: actionNode,
    }),
  );

  const sectionClasses = [
    'story-scene',
    'museum-scene',
    `museum-theme-${item.theme}`,
    item.isDark ? 'museum-scene-is-dark' : '',
    isFirst ? 'is-current' : '',
  ].filter(Boolean).join(' ');

  return `<section class="${sectionClasses}" id="scene-${escapeHtml(scene.indexLabel)}" data-scene="${escapeHtml(scene.id)}" data-scene-key="${escapeHtml(scene.id)}" data-story-position="${scene.number - 1}" aria-label="${escapeHtml(`${scene.indexLabel} · ${scene.title}`)}" tabindex="-1">${innerHtml}</section>`;
}

export function renderStoryHtml(
  input: RenderStoryHtmlOptions | YearbookData | readonly StoryScene[],
  audienceArg?: PrivacyLevel,
): string {
  let audience: PrivacyLevel = audienceArg ?? 'self';
  let data: YearbookData | undefined;
  let scenesInput: readonly StoryScene[] | undefined;

  if (Array.isArray(input)) {
    scenesInput = input;
    assertFixedTwelveScenes(scenesInput);
    if (audience !== 'self') {
      throw new Error(`非 self 受众（${audience}）导出必须提供原始 data 按受众重建，不支持仅传 scenes`);
    }
  } else if (isYearbookData(input)) {
    data = input;
  } else {
    const opts = input as RenderStoryHtmlOptions;
    audience = opts.audience ?? audienceArg ?? 'self';
    data = opts.data;
    scenesInput = opts.scenes;
    if (scenesInput !== undefined) {
      if (audience !== 'self' && !data) {
        throw new Error(`非 self 受众（${audience}）导出必须提供原始 data 按受众重建，不支持仅传 scenes`);
      }
      assertFixedTwelveScenes(scenesInput);
    }
  }

  if (!data && !scenesInput) {
    throw new Error('renderStoryHtml 需要提供原始 data 或固定 12 屏 scenes');
  }

  let items: SceneShowcase[];
  let personas: ReturnType<typeof buildStoryShowcase>['personas'];
  let year: number;
  let isDemo: boolean;

  if (data) {
    const showcase = buildStoryShowcase(data, audience);
    personas = showcase.personas;
    year = data.year;
    isDemo = data.isFictionalDemo;
    if (scenesInput && audience === 'self') {
      items = showcase.scenes.map((item, i) => ({
        ...item,
        scene: scenesInput[i],
        status: scenesInput[i].status,
        userPhoto: sanitizeUserPhoto(scenesInput[i], audience),
      }));
    } else {
      items = showcase.scenes.map((item) => ({ ...item, userPhoto: sanitizeUserPhoto(item.scene, audience) }));
    }
  } else {
    items = fallbackShowcaseFromScenes(scenesInput!, audience);
    const emptyShowcase = buildStoryShowcase(createEmptyYearbook(2026), 'self');
    personas = emptyShowcase.personas;
    year = scenesInput![0].headline.match(/\d{4}/)?.[0] ? Number(scenesInput![0].headline.match(/\d{4}/)![0]) : 2026;
    isDemo = scenesInput![0].isDemo;
  }


  const overriddenIds = new Set(
    audience === 'self' && data ? (data.storyOverrides ?? []).filter((o) => o.text.trim()).map((o) => o.sceneId) : [],
  );
  const sectionsHtml = items.map((item) => renderStaticScene(item, year, isDemo, audience, personas, overriddenIds.has(item.scene.id))).join('\n');

  const catalogLinks = items.map((item) =>
    `<li><a href="#scene-${escapeHtml(item.scene.indexLabel)}"><span>${escapeHtml(item.scene.indexLabel)} · ${escapeHtml(item.scene.title)}</span><span>${escapeHtml(item.exhibitTitle)}</span></a></li>`,
  ).join('');

  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; object-src 'none'; base-uri 'none'; form-action 'none'">
<title>${escapeHtml(`${year} 年度agent报告`)}（${audience === 'self' ? '私享本地版' : audience === 'trusted' ? '指定朋友版' : '公网粗粒度版'}）</title>
<style>${OFFLINE_BASE_CSS}${MUSEUM_CSS}${OFFLINE_STAGE_CSS}</style>
</head>
<body>
<div class="museum-shell museum-offline">
<div class="museum-offline-top">
<details class="museum-catalog"><summary>报告目录</summary><div class="museum-catalog-pop"><ul class="museum-catalog-links">${catalogLinks}</ul></div></details>
</div>
<main class="story-scroll museum-scroll" id="story-main" aria-label="${escapeHtml(`${year} 年度agent报告`)}">
${sectionsHtml}
</main>
${isDemo ? '<p class="museum-demo-notice demo-notice" aria-label="虚构演示">虚构演示</p>' : ''}
</div>
</body>
</html>`;
}
