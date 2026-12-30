import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import type { PrivacyLevel, StoryPhoto, StoryScene, StorySceneKey, YearbookData } from '../types/yearbook';
import { escapeHtml } from './export';
import { isSafeStoryPhotoSrc } from './import';
import { STORY_SCENE_SPECS } from './story';
import { buildStoryShowcase, type SceneShowcase, type ShowcaseViz } from './storyShowcase';
import { createEmptyYearbook } from '../data/empty';
import { MuseumSceneContent } from '../components/story/MuseumSceneContent';
import { MUSEUM_INLINE_ARTS } from './museumInlineArts';
import { MUSEUM_CSS } from './museumCss';

const OFFLINE_BASE_CSS = `
html, body { margin: 0; padding: 0; width: 100%; height: 100dvh; overflow: hidden; background: #dce9df; -webkit-text-size-adjust: 100%; }
body { font-family: "PingFang SC", "Microsoft YaHei", system-ui, sans-serif; }
* { box-sizing: border-box; }
.story-scroll { height: 100dvh; overflow-y: auto; overflow-x: hidden; position: relative; }
.museum-offline .museum-scene-bottom-actions a { text-decoration: none; }
@media (prefers-reduced-motion: reduce) { html { scroll-behavior: auto; } .story-scroll { scroll-behavior: auto !important; } }
`;

const OFFLINE_STAGE_CSS = `
.museum-offline .story-scene { padding-bottom: 48px; }
.museum-offline .museum-offline-top { position: fixed; top: 12px; right: 14px; z-index: 70; }
.museum-offline .museum-demo-notice { bottom: 10px; font-size: 10.5px; max-width: min(92vw, 640px); }
@media (min-width: 1100px) {
  .museum-offline { display: flex; justify-content: center; background: #dce9df; }
  .museum-offline .museum-scroll { width: min(96vw, calc(92dvh * 3 / 2)); height: 92dvh; margin: 4dvh 0; border: 2px solid #17264a; border-radius: 28px; box-shadow: 10px 12px 0 rgba(23,38,74,.16); }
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

function assertValidScenes(scenes: readonly StoryScene[]): void {
  if (!Array.isArray(scenes) || scenes.length < 2 || scenes.length > STORY_SCENE_SPECS.length) {
    throw new Error(`年度报告应为 2–${STORY_SCENE_SPECS.length} 页，当前数量：${Array.isArray(scenes) ? scenes.length : '非数组'}`);
  }
  const ids = new Set<StorySceneKey>();
  let previousOrder = -1;
  scenes.forEach((scene, index) => {
    const order = STORY_SCENE_SPECS.findIndex((spec) => spec.key === scene.id);
    if (order < 0 || order <= previousOrder || ids.has(scene.id) || scene.number !== index + 1 || scene.indexLabel !== String(index + 1).padStart(2, '0')) {
      throw new Error(`年度报告第 ${index + 1} 页顺序或编号无效`);
    }
    ids.add(scene.id);
    previousOrder = order;
  });
  if (scenes[0].id !== 'cover' || scenes[scenes.length - 1].id !== 'signature') {
    throw new Error('年度报告必须以封面开始、署名结束');
  }
}

function sanitizeUserPhoto(scene: StoryScene, audience: PrivacyLevel): StoryPhoto | undefined {
  if (audience === 'public') return undefined;
  const found = (scene.photos ?? []).find((p) => p && typeof p.src === 'string' && isSafeStoryPhotoSrc(p.src));
  if (!found) return undefined;
  return { ...found, caption: audience === 'self' ? found.caption : undefined };
}

function fallbackViz(scene: StoryScene): ShowcaseViz {
  if (scene.id === 'cover') return { kind: 'cover', totalEvents: 0 };
  if (scene.id === 'signature') return { kind: 'persona' };
  if (scene.id === 'memory') return { kind: 'memory', months: Array.from({ length: 12 }, () => 'pending'), recordedCount: 0 };
  if (scene.id === 'keep-release') return { kind: 'projects', states: [], retainedRatio: null };
  if (scene.id === 'ordinary-day') return { kind: 'day', dateLabel: '', bars: Array.from({ length: 24 }, (_, hour) => ({ hour, bill: 0, agent: 0, git: 0 })), totals: { bill: 0, agent: 0, git: 0 } };
  if (scene.id === 'delegation') return { kind: 'agent', months: Array.from({ length: 12 }, () => 0), tools: [], allow: 0, deny: 0, failures: 0, rescued: 0, passAt1: null };
  if (scene.id === 'beginning') return { kind: 'consumption', months: Array.from({ length: 12 }, () => 0), categories: [] };
  return { kind: 'activity', months: Array.from({ length: 12 }, () => 0), label: scene.title, unit: '条', segments: [] };
}

function fallbackShowcaseFromScenes(scenes: readonly StoryScene[], audience: PrivacyLevel): SceneShowcase[] {
  return scenes.map((scene) => ({
    scene,
    theme: scene.id === 'cover' ? 'vault' : scene.id === 'ritual' ? 'celadon' : scene.id === 'footprint' ? 'map' : scene.id === 'rescue' ? 'amber' : scene.id === 'keep-release' || scene.id === 'ordinary-day' ? 'slate' : scene.id === 'delegation' ? 'crimson' : scene.id === 'signature' ? 'medal' : 'sand',
    isDark: scene.id === 'cover', gallery: scene.title, kicker: scene.title, exhibitTitle: scene.title,
    bigValue: scene.facts[0]?.value ?? '—', bigUnit: '', bigLabel: scene.facts[0]?.label ?? scene.title,
    stats: scene.facts.slice(1, 4), events: [], hasData: scene.status !== 'awaiting_input',
    userPhoto: sanitizeUserPhoto(scene, audience), viz: fallbackViz(scene), primaryTag: '原始记录', status: scene.status,
    formulaNote: '按传入页面内容渲染。', denominatorNote: '', missingSources: [], boundaries: [],
  }));
}

function renderStaticScene(
  item: SceneShowcase,
  year: number,
  isDemo: boolean,
  audience: PrivacyLevel,
  personas: ReturnType<typeof buildStoryShowcase>['personas'],
  isOverridden: boolean,
  nextScene: StoryScene | undefined,
  totalScenes: number,
): string {
  const scene = item.scene;
  const effectiveItem: SceneShowcase = { ...item, userPhoto: sanitizeUserPhoto(scene, audience) };
  const actionNode = scene.id === 'cover'
    ? createElement('a', { className: 'museum-cover-cta', href: nextScene ? `#scene-${nextScene.indexLabel}` : '#story-main' }, '翻开报告 ', createElement('span', { 'aria-hidden': 'true' }, '→'))
    : scene.id === 'signature'
      ? createElement('div', { style: { display: 'contents' } },
          createElement('div', { className: 'museum-persona-subrow' }, createElement('span', { className: 'museum-persona-at' }, '离线年度报告')),
          createElement('div', { className: 'museum-offline-alt' }, personas.slice(1, 4).map((p) => createElement('span', { key: p.id }, p.title))),
        )
      : createElement('div', { style: { display: 'contents' } },
          createElement('div', { className: 'museum-bottom-left' }, createElement('span', { className: 'museum-page-cue' }, item.primaryTag)),
          createElement('div', { className: 'museum-bottom-right' },
            nextScene ? createElement('a', { className: 'museum-page-cue', href: `#scene-${nextScene.indexLabel}` }, '下一页 ⌄') : null,
            createElement('span', { className: 'museum-page-cue' }, `${scene.indexLabel} / ${totalScenes}`),
          ),
        );

  const innerHtml = renderToStaticMarkup(createElement(MuseumSceneContent, {
    item: effectiveItem, year, isDemo, isOverridden, persona: personas[0], personaIndex: 1, totalScenes,
    resolveArt: (key: StorySceneKey) => MUSEUM_INLINE_ARTS[key], resolveBadgeBg: () => MUSEUM_INLINE_ARTS['badge-bg'], actionSlot: actionNode,
  }));
  const classes = ['story-scene', 'museum-scene', `museum-theme-${item.theme}`, item.isDark ? 'museum-scene-is-dark' : '', scene.number === 1 ? 'is-current' : ''].filter(Boolean).join(' ');
  return `<section class="${classes}" id="scene-${escapeHtml(scene.indexLabel)}" data-scene="${escapeHtml(scene.id)}" data-scene-key="${escapeHtml(scene.id)}" data-story-position="${scene.number - 1}" aria-label="${escapeHtml(`${scene.indexLabel} · ${scene.title}`)}" tabindex="-1">${innerHtml}</section>`;
}

export function renderStoryHtml(input: RenderStoryHtmlOptions | YearbookData | readonly StoryScene[], audienceArg?: PrivacyLevel): string {
  let audience: PrivacyLevel = audienceArg ?? 'self';
  let data: YearbookData | undefined;
  let scenesInput: readonly StoryScene[] | undefined;
  if (Array.isArray(input)) {
    scenesInput = input;
    assertValidScenes(scenesInput);
    if (audience !== 'self') throw new Error(`非 self 受众（${audience}）导出必须提供原始 data 按受众重建`);
  } else if (isYearbookData(input)) {
    data = input;
  } else {
    const opts = input as RenderStoryHtmlOptions;
    audience = opts.audience ?? audienceArg ?? 'self';
    data = opts.data;
    scenesInput = opts.scenes;
    if (scenesInput !== undefined) {
      if (audience !== 'self' && !data) throw new Error(`非 self 受众（${audience}）导出必须提供原始 data 按受众重建`);
      assertValidScenes(scenesInput);
    }
  }
  if (!data && !scenesInput) throw new Error('renderStoryHtml 需要提供原始 data 或年度报告 scenes');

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
      items = scenesInput.map((scene) => {
        const found = showcase.scenes.find((item) => item.scene.id === scene.id);
        if (!found) throw new Error(`页面 ${scene.id} 不在当前数据可见范围内`);
        return { ...found, scene, status: scene.status, userPhoto: sanitizeUserPhoto(scene, audience) };
      });
    } else {
      items = showcase.scenes.map((item) => ({ ...item, userPhoto: sanitizeUserPhoto(item.scene, audience) }));
    }
  } else {
    items = fallbackShowcaseFromScenes(scenesInput!, audience);
    const emptyShowcase = buildStoryShowcase(createEmptyYearbook(2026), 'self');
    personas = emptyShowcase.personas;
    year = Number(scenesInput![0].headline.match(/\d{4}/)?.[0] ?? 2026);
    isDemo = scenesInput![0].isDemo;
  }

  const overriddenIds = new Set(audience === 'self' && data ? (data.storyOverrides ?? []).filter((o) => o.text.trim()).map((o) => o.sceneId) : []);
  const sectionsHtml = items.map((item, index) => renderStaticScene(item, year, isDemo, audience, personas, overriddenIds.has(item.scene.id), items[index + 1]?.scene, items.length)).join('\n');
  const catalogLinks = items.map((item) => `<li><a href="#scene-${escapeHtml(item.scene.indexLabel)}"><span>${escapeHtml(item.scene.indexLabel)} · ${escapeHtml(item.scene.title)}</span><span>${escapeHtml(item.exhibitTitle)}</span></a></li>`).join('');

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
<div class="museum-offline-top"><details class="museum-catalog"><summary>报告目录</summary><div class="museum-catalog-pop"><ul class="museum-catalog-links">${catalogLinks}</ul></div></details></div>
<main class="story-scroll museum-scroll" id="story-main" aria-label="${escapeHtml(`${year} 年度agent报告`)}">
${sectionsHtml}
</main>
${isDemo ? '<p class="museum-demo-notice demo-notice" aria-label="虚构演示">虚构演示</p>' : ''}
</div>
</body>
</html>`;
}
