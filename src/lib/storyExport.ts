import type { PrivacyLevel, StoryPhoto, StoryScene, StorySceneKey, YearbookData } from '../types/yearbook';
import { escapeHtml } from './export';
import { isSafeStoryPhotoSrc } from './import';
import { STORY_INLINE_VISUALS, type StoryInlineImageSource, type StoryInlineVisualAsset } from './storyInlineVisuals';
import { buildStoryScenes, STORY_SCENE_SPECS } from './story';
import { getStoryVisual, type StoryVisual } from './storyVisuals';

const STORY_LAYOUT_BY_KEY = {
  cover: 'cover-fullbleed',
  beginning: 'hero-ticket',
  ritual: 'split-left',
  night: 'night-immersive',
  'ordinary-day': 'triptych-collage',
  footprint: 'footprint-route',
  objects: 'object-stage',
  delegation: 'weave-frame',
  rescue: 'before-after',
  'keep-release': 'project-index',
  memory: 'polaroid-wide',
  signature: 'memory-wall',
} as const;

type StoryHtmlLayout = (typeof STORY_LAYOUT_BY_KEY)[StorySceneKey];

function isFullBleedLayout(layout: StoryHtmlLayout): boolean {
  return layout === 'cover-fullbleed' || layout === 'night-immersive';
}

function isDarkLayout(layout: StoryHtmlLayout): boolean {
  return isFullBleedLayout(layout);
}

const STORY_CSS = `
:root { --paper: #F4F0E6; --paper-card: #FAF7F0; --ink: #171916; --rule: #C8BFAE; --red: #C83E2B; --green: #1D4E45; --muted: #5B5E57; --serif: "Source Han Serif SC", "Noto Serif CJK SC", "Songti SC", serif; --mono: ui-monospace, "SFMono-Regular", Consolas, monospace; }
* { box-sizing: border-box; }
html { margin: 0; padding: 0; background: var(--paper); color: var(--ink); scroll-behavior: smooth; -webkit-text-size-adjust: 100%; }
body { margin: 0; padding: 0; background: var(--paper); color: var(--ink); font-family: "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif; line-height: 1.6; }
html, body { width: 100%; height: 100dvh; overflow: hidden; }
.sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; border: 0; clip: rect(0, 0, 0, 0); white-space: nowrap; }
.story-scroll { position: relative; height: 100vh; height: 100dvh; overflow-y: auto; overflow-x: hidden; scroll-snap-type: y proximity; scroll-snap-align: start; scroll-behavior: smooth; scrollbar-width: thin; scrollbar-color: var(--rule) transparent; outline: none; }
.story-scene { position: relative; min-height: 100vh; min-height: 100dvh; scroll-snap-align: start; scroll-snap-stop: normal; display: flex; flex-direction: column; padding: 76px 100px 28px 100px; border-bottom: 1px solid rgba(200, 191, 174, 0.7); outline: none; }
.story-scene-inner { width: 100%; max-width: 1320px; position: relative; z-index: 1; margin: auto 0; flex: 1; display: flex; flex-direction: column; justify-content: space-between; gap: 8px; opacity: 1; transform: none; }
.story-scene-top { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
.story-scene-kicker { font-family: var(--mono); font-size: 12px; letter-spacing: 0.14em; color: var(--green); }
.story-top-tags { display: inline-flex; align-items: center; gap: 6px; }
.demo-badge { color: var(--red); border: 1px solid rgba(200, 62, 43, 0.5); background: rgba(250, 247, 240, 0.85); padding: 1px 6px; font-size: 11px; letter-spacing: 0.08em; }
.story-edited-tag { font-size: 11px; color: var(--red); border: 1px solid rgba(200, 62, 43, 0.5); background: rgba(250, 247, 240, 0.85); padding: 1px 6px; }
.demo-notice { position: fixed; left: 8px; right: 8px; top: 6px; z-index: 30; width: auto; margin: 0; padding: 3px 10px; font-size: 11px; line-height: 1.35; color: var(--red); background: rgba(250, 247, 240, 0.97); border: 1px solid rgba(200, 62, 43, 0.65); box-shadow: 0 2px 10px rgba(23, 25, 22, 0.08); text-align: center; }
.story-scene-body { min-width: 0; max-width: none; margin: 0; padding: 0; }
.story-headline { font-family: var(--serif); font-size: clamp(26px, 2.7vw, 42px); line-height: 1.28; letter-spacing: 0.01em; max-width: 16em; margin: 0 0 14px; overflow-wrap: anywhere; }
.story-scene-body .story-headline { font-size: clamp(26px, 2.7vw, 42px); line-height: 1.28; margin: 0 0 14px; max-width: 16em; }
.story-supplement { font-family: var(--serif); font-size: clamp(15px, 1.25vw, 18px); line-height: 1.7; color: #383C36; max-width: 34em; margin: 0; overflow-wrap: anywhere; }
.story-scene-bottom { display: flex; justify-content: space-between; align-items: center; gap: 10px 20px; border-top: 1px solid rgba(200, 191, 174, 0.85); padding-top: 8px; font-size: 12px; }
.story-scroll-cue { letter-spacing: 0.12em; color: var(--muted); }
.story-bottom-page { margin-left: auto; font-family: var(--mono); color: var(--muted); font-size: 11px; }
.story-photo-figure { margin: 0; max-width: 100%; min-width: 0; width: 100%; position: relative; }
.story-picture { display: block; width: 100%; height: 100%; }
.story-visual-img { display: block; width: 100%; height: 100%; max-width: 100%; max-height: none; object-fit: cover; background: #E6E0D2; border: 0; padding: 0; object-position: var(--story-object-position, 50% 50%); }
.story-visual-figure { display: flex; flex-direction: column; margin: 0; max-width: none; }
.story-figure-stage { position: relative; flex: 1 1 0; min-height: 0; width: 100%; }
.story-figure-stage > img.story-visual-img { width: 100%; height: 100%; }
.story-visual-caption { display: flex; align-items: baseline; flex-wrap: wrap; gap: 4px 10px; margin-top: 10px; font-size: 12px; line-height: 1.5; color: var(--muted); overflow-wrap: anywhere; }
.story-visual-badge { flex-shrink: 0; display: inline-block; font-size: 11px; font-weight: 600; letter-spacing: 0.06em; color: var(--green); border: 1px solid rgba(29, 78, 69, 0.5); background: rgba(250, 247, 240, 0.94); padding: 1px 6px; }
.story-user-badge { flex-shrink: 0; display: inline-block; font-size: 11px; font-weight: 600; letter-spacing: 0.06em; color: #FAF7F0; background: var(--green); padding: 1px 6px; }
.story-visual-caption-overlay { position: absolute; top: 112px; right: 100px; bottom: auto; left: auto; z-index: 3; margin: 0; padding: 6px 10px; max-width: min(360px, calc(100% - 140px)); background: rgba(250, 247, 240, 0.93); color: #383C36; }
.story-layout-grid { flex: 1; min-height: 0; width: 100%; display: grid; align-items: center; gap: 32px; margin: 12px 0; }
.story-layout-cover-fullbleed, .story-layout-night-immersive { background: #111815; }
.story-layout-grid-cover-fullbleed, .story-layout-grid-night-immersive { display: flex; flex-direction: column; justify-content: flex-end; position: static; margin: 0; }
.story-layout-cover-fullbleed .story-scene-body, .story-layout-night-immersive .story-scene-body { position: relative; z-index: 2; max-width: 760px; padding: 0 0 22px; }
.story-layout-cover-fullbleed .story-scene-body .story-headline, .story-layout-night-immersive .story-scene-body .story-headline { font-size: clamp(34px, 4.4vw, 62px); max-width: 15em; color: #FBF6EB; }
.story-cover-stage { display: block; position: absolute; inset: 0; width: 100%; height: auto; max-width: none; margin: 0; z-index: 0; }
.story-cover-stage > .story-figure-stage { position: absolute; inset: 0; width: 100%; height: 100%; }
.story-cover-stage::after { content: ''; position: absolute; inset: 0; background: linear-gradient(180deg, rgba(11, 16, 14, 0.68) 0%, rgba(11, 16, 14, 0.22) 28%, rgba(11, 16, 14, 0.26) 50%, rgba(11, 16, 14, 0.9) 100%); pointer-events: none; }
.story-scene-dark .story-scene-kicker { color: #F3CD9B; background: rgba(11, 16, 14, 0.48); padding: 2px 8px; }
.story-scene-dark .story-supplement { color: #E9E2D4; }
.story-scene-dark .story-scene-bottom { border-top-color: rgba(250, 247, 240, 0.26); }
.story-scene-dark .story-scroll-cue, .story-scene-dark .story-bottom-page { color: rgba(250, 247, 240, 0.78); }
.story-scene-dark .story-edited-tag { background: rgba(11, 16, 14, 0.72); color: #FFB59F; }
.story-layout-hero-ticket { background: #F4F0E6; }
.story-layout-grid-hero-ticket { grid-template-columns: minmax(0, 1fr); gap: 14px; margin: 10px 0; }
.story-layout-grid-hero-ticket .story-visual-figure { height: min(56dvh, 560px); }
.story-ticket-stub { position: absolute; right: 18px; bottom: 18px; z-index: 4; width: 152px; display: flex; flex-direction: column; gap: 3px; padding: 12px 14px 10px 20px; background: #FBF8EF; border: 1px solid #171916; box-shadow: 5px 5px 0 rgba(23, 25, 22, 0.16); transform: rotate(2.5deg); }
.story-ticket-stub::before { content: ''; position: absolute; left: 7px; top: 8px; bottom: 8px; border-left: 2px dashed #C8BFAE; }
.story-ticket-label { font-family: var(--mono); font-size: 11px; color: var(--muted); }
.story-ticket-number { font-family: var(--serif); font-size: 30px; line-height: 1.1; color: var(--red); }
.story-ticket-title { font-family: var(--serif); font-size: 14px; font-weight: 700; }
.story-ticket-bars { height: 18px; margin-top: 4px; background: repeating-linear-gradient(90deg, #171916 0 2px, transparent 2px 5px, #171916 5px 6px, transparent 6px 10px); }
.story-layout-grid-hero-ticket .story-scene-body, .story-layout-grid-triptych-collage .story-scene-body, .story-layout-grid-before-after .story-scene-body { display: flex; align-items: flex-start; gap: 32px; }
.story-layout-grid-hero-ticket .story-scene-body .story-headline, .story-layout-grid-triptych-collage .story-scene-body .story-headline, .story-layout-grid-before-after .story-scene-body .story-headline { flex: 1.35; margin: 0; font-size: clamp(24px, 2.4vw, 36px); }
.story-layout-grid-hero-ticket .story-scene-body .story-supplement, .story-layout-grid-triptych-collage .story-scene-body .story-supplement, .story-layout-grid-before-after .story-scene-body .story-supplement { flex: 1; border-left: 2px solid var(--green); padding-left: 22px; max-width: 32em; }
.story-layout-split-left { background: #EFE9DC; }
.story-layout-grid-split-left { grid-template-columns: minmax(0, 3fr) minmax(0, 1fr); }
.story-layout-grid-split-left .story-visual-figure { height: min(72dvh, 680px); }
.story-layout-grid-split-left .story-picture { border-left: 5px solid var(--red); }
.story-layout-triptych-collage { background: #F7F3EB; }
.story-layout-grid-triptych-collage { grid-template-columns: minmax(0, 1fr); gap: 16px; margin: 10px 0; }
.story-triptych-group { min-width: 0; height: min(54dvh, 540px); display: grid; grid-template-columns: minmax(0, 1.7fr) minmax(0, 1fr) minmax(0, 1fr); grid-template-rows: minmax(0, 1fr); gap: 12px; align-items: start; }
.story-triptych-main { height: 100%; }
.story-triptych-detail-a, .story-triptych-detail-b { min-height: 0; min-width: 0; background: #E6E0D2; }
.story-triptych-detail-a .story-picture, .story-triptych-detail-b .story-picture { height: 100%; }
.story-triptych-detail-a { height: min(46dvh, 460px); margin-top: 18px; transform: rotate(1.1deg); }
.story-triptych-detail-b { height: min(49dvh, 490px); transform: rotate(-0.9deg); }
.story-layout-footprint-route { background: #EDE7DA; }
.story-layout-grid-footprint-route { grid-template-columns: minmax(0, 3fr) minmax(0, 1fr); }
.story-city-group { min-width: 0; display: grid; grid-template-columns: minmax(0, 2.2fr) minmax(0, 1fr); grid-template-rows: auto auto; column-gap: 14px; row-gap: 10px; align-items: start; }
.story-city-main { grid-column: 1; grid-row: 1; height: min(56dvh, 560px); }
.story-city-secondary { grid-column: 2; grid-row: 1; height: min(38dvh, 380px); margin-top: 32px; border: 5px solid #FAF7F0; box-shadow: 0 6px 18px rgba(23, 25, 22, 0.14); }
.story-city-secondary .story-picture { height: 100%; }
.story-city-secondary img.story-user-photo-img { height: 100%; }
.story-route-map { grid-column: 1 / -1; grid-row: 2; padding: 0 6px; }
.story-route-svg { width: 100%; height: 44px; display: block; }
.story-route-path { fill: none; stroke: var(--green); stroke-width: 2.4; stroke-dasharray: 6 5; stroke-linecap: round; }
.story-route-stop-dot { fill: #FAF7F0; stroke: var(--green); stroke-width: 2.5; }
.story-route-end-dot { fill: var(--red); }
.story-route-stops { display: flex; justify-content: space-between; font-family: var(--mono); font-size: 11px; color: var(--muted); }
.story-layout-object-stage { background: #F4EFE4; }
.story-layout-grid-object-stage { grid-template-columns: minmax(0, 1fr) minmax(0, 3fr); }
.story-layout-grid-object-stage .story-object-stage { grid-column: 2; grid-row: 1; height: min(72dvh, 680px); }
.story-layout-grid-object-stage .story-scene-body { grid-column: 1; grid-row: 1; }
.story-object-stage .story-picture { box-shadow: 0 12px 28px rgba(74, 48, 24, 0.18); }
.story-layout-weave-frame { background: #F2EDE2; }
.story-layout-grid-weave-frame { grid-template-columns: minmax(0, 3fr) minmax(0, 1fr); }
.story-weave-frame { min-width: 0; background: #FAF7F0; border: 1px solid #171916; box-shadow: 8px 8px 0 rgba(29, 78, 69, 0.14); }
.story-weave-chrome { display: flex; align-items: center; gap: 12px; padding: 6px 12px; background: #E9E3D5; border-bottom: 1px solid #171916; }
.story-weave-dots { display: inline-flex; gap: 5px; }
.story-weave-dots i { width: 9px; height: 9px; border-radius: 50%; background: var(--red); display: inline-block; }
.story-weave-dots i:nth-child(2) { background: var(--green); }
.story-weave-dots i:nth-child(3) { background: #C8BFAE; }
.story-weave-chrome-label { font-family: var(--mono); font-size: 11px; color: var(--muted); letter-spacing: 0.1em; }
.story-weave-figure { height: min(72dvh, 680px); padding: 12px 12px 2px; }
.story-layout-before-after { background: #EFE8DA; }
.story-layout-grid-before-after { grid-template-columns: minmax(0, 1fr); gap: 14px; margin: 10px 0; }
.story-compare-figure { height: auto; }
.story-compare-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); height: min(54dvh, 540px); border: 1px solid #171916; background: #171916; }
.story-compare-pane { position: relative; min-width: 0; min-height: 0; }
.story-compare-pane .story-picture { height: 100%; }
.story-compare-pane > img.story-visual-img { height: 100%; }
.story-compare-before .story-visual-img { filter: grayscale(0.85) brightness(0.82) contrast(0.95); }
.story-compare-before { border-right: 2px solid #D8B25C; }
.story-compare-label { position: absolute; left: 12px; top: 12px; background: rgba(20, 24, 21, 0.82); color: #F7EFE0; font-size: 12px; letter-spacing: 0.1em; padding: 3px 10px; }
.story-layout-project-index { background: #F5F0E4; }
.story-layout-grid-project-index { grid-template-columns: minmax(0, 3fr) minmax(0, 1fr); }
.story-project-visual { position: relative; min-width: 0; padding-top: 20px; }
.story-project-visual .story-visual-figure { height: min(72dvh, 680px); }
.story-project-tags { position: absolute; top: 0; left: 22px; z-index: 4; display: flex; gap: 8px; }
.story-project-tag { display: inline-flex; gap: 6px; align-items: center; background: #FBF8EF; border: 1px solid #171916; border-bottom: 0; padding: 5px 14px; font-size: 12px; box-shadow: 3px -2px 0 rgba(23, 25, 22, 0.08); }
.story-project-tag b { font-family: var(--mono); color: var(--red); }
.story-layout-polaroid-wide { background: #EAE3D3; }
.story-layout-grid-polaroid-wide { grid-template-columns: minmax(0, 2.8fr) minmax(0, 1fr); }
.story-polaroid-frame { min-width: 0; width: 100%; background: #FCFBF7; padding: 20px 20px 12px; border: 1px solid rgba(23, 25, 22, 0.12); box-shadow: 0 16px 34px rgba(23, 25, 22, 0.16), 0 2px 6px rgba(23, 25, 22, 0.08); transform: rotate(-1.3deg); }
.story-polaroid-figure { height: min(62dvh, 620px); }
.story-layout-memory-wall { background: #F6F1E7; }
.story-layout-grid-memory-wall { grid-template-columns: minmax(0, 3fr) minmax(0, 1fr); }
.story-wall-wrap { min-width: 0; }
.story-memory-wall { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); grid-template-rows: repeat(3, minmax(0, 1fr)); gap: 8px; height: min(45dvh, 430px); }
.story-wall-thumb { display: block; width: 100%; height: 100%; max-width: 100%; object-fit: cover; border: 3px solid #FCFBF7; box-shadow: 0 1px 4px rgba(23, 25, 22, 0.14); }
.story-wall-seal { display: flex; align-items: center; justify-content: center; background: #EDE6D6; border: 1px dashed #C8BFAE; }
.story-motif { width: 76px; height: 50px; overflow: visible; }
.story-motif path { fill: none; stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; }
.story-motif .motif-ink { stroke: var(--ink); }
.story-motif .motif-red-fill { fill: var(--red); stroke: none; opacity: 0.88; }
.story-wall-note { margin: 6px 0 10px; font-size: 11.5px; color: var(--muted); }
.story-signature-figure { height: 140px; }
@media (max-width: 760px) {
.story-scene { padding: 76px 14px 24px 24px; }
.story-visual-img { object-position: var(--story-mobile-object-position, var(--story-object-position, 50% 50%)); }
.story-scene .story-layout-grid { grid-template-columns: minmax(0, 1fr); gap: 14px; margin: 10px 0 12px; align-content: start; }
.story-scene-body .story-headline { font-size: clamp(24px, 7.2vw, 31px); margin-bottom: 10px; }
.story-scene-body .story-supplement { font-size: 14.5px; line-height: 1.65; }
.story-scene .story-visual-figure { height: min(36dvh, 330px); }
.story-visual-caption { font-size: 11.5px; margin-top: 6px; gap: 4px 8px; }
.story-visual-caption-text { overflow-wrap: anywhere; }
.story-layout-grid-cover-fullbleed, .story-layout-grid-night-immersive { margin: 0; }
.story-layout-cover-fullbleed .story-scene-body, .story-layout-night-immersive .story-scene-body { padding-bottom: 10px; max-width: 100%; }
.story-layout-cover-fullbleed .story-scene-body .story-headline, .story-layout-night-immersive .story-scene-body .story-headline { font-size: clamp(29px, 8.6vw, 38px); }
.story-scene .story-cover-stage { display: block; position: absolute; inset: 0; width: 100%; max-width: none; height: auto; }
.story-visual-caption-overlay { top: 114px; right: 14px; left: auto; max-width: min(280px, calc(100% - 48px)); padding: 4px 8px; }
.story-layout-grid-hero-ticket .story-scene-body, .story-layout-grid-triptych-collage .story-scene-body, .story-layout-grid-before-after .story-scene-body { display: block; }
.story-layout-grid-hero-ticket .story-scene-body .story-headline, .story-layout-grid-triptych-collage .story-scene-body .story-headline, .story-layout-grid-before-after .story-scene-body .story-headline { margin-bottom: 8px; }
.story-layout-grid-hero-ticket .story-scene-body .story-supplement, .story-layout-grid-triptych-collage .story-scene-body .story-supplement, .story-layout-grid-before-after .story-scene-body .story-supplement { border-left: 0; padding-left: 0; }
.story-scene .story-layout-grid-hero-ticket .story-visual-figure { height: min(30dvh, 270px); }
.story-ticket-stub { right: 10px; bottom: 10px; width: 108px; padding: 8px 10px 8px 15px; transform: rotate(2deg); }
.story-ticket-number { font-size: 22px; }
.story-ticket-bars { height: 12px; margin-top: 2px; }
.story-triptych-group { grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr) minmax(0, 1fr); height: min(28dvh, 240px); gap: 6px; }
.story-scene .story-triptych-main { height: 100%; }
.story-triptych-detail-a { height: min(24dvh, 200px); margin-top: 10px; }
.story-triptych-detail-b { height: min(27dvh, 230px); }
.story-city-group { grid-template-columns: minmax(0, 2fr) minmax(0, 1fr); column-gap: 8px; row-gap: 8px; }
.story-scene .story-city-main { height: min(30dvh, 260px); }
.story-city-secondary { height: min(23dvh, 200px); margin-top: 18px; border-width: 3px; }
.story-route-svg { height: 28px; }
.story-route-stops { font-size: 10px; }
.story-layout-grid-object-stage .story-object-stage { grid-column: 1; grid-row: auto; }
.story-layout-grid-object-stage .story-scene-body { grid-column: 1; grid-row: auto; }
.story-weave-chrome { padding: 5px 10px; }
.story-scene .story-weave-figure { height: min(32dvh, 280px); padding: 8px 8px 0; }
.story-compare-grid { height: min(30dvh, 260px); }
.story-compare-label { left: 8px; top: 8px; font-size: 11px; padding: 2px 7px; }
.story-project-visual { padding-top: 16px; }
.story-project-tags { left: 12px; }
.story-project-tag { padding: 3px 10px; font-size: 11px; }
.story-scene .story-project-visual .story-visual-figure { height: min(34dvh, 300px); }
.story-polaroid-frame { padding: 10px 10px 6px; transform: rotate(-0.8deg); }
.story-scene .story-polaroid-figure { height: min(34dvh, 300px); }
.story-memory-wall { height: min(24dvh, 210px); gap: 5px; }
.story-wall-thumb { border-width: 2px; }
.story-motif { width: 50px; height: 34px; }
.story-wall-note { margin: 4px 0 6px; font-size: 10.5px; }
.story-scene .story-signature-figure { height: 96px; }
}
@media (prefers-reduced-motion: reduce) {
html { scroll-behavior: auto; }
.story-scroll { scroll-behavior: auto !important; scroll-snap-type: y proximity; }
.story-scene-inner { opacity: 1 !important; transform: none !important; transition: none !important; }
.story-polaroid-frame, .story-ticket-stub, .story-triptych-detail-a, .story-triptych-detail-b { transform: none !important; }
*, *::before, *::after { animation: none !important; transition: none !important; }
}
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

function getInlineVisual(key: StorySceneKey): StoryInlineVisualAsset {
  const inline = STORY_INLINE_VISUALS[key];
  if (!inline) throw new Error(`缺少离线内联视觉素材: ${key}`);
  return inline;
}

function getSafeUserPhoto(scene: StoryScene, audience: PrivacyLevel): StoryPhoto | undefined {
  if (audience === 'public') return undefined;
  return scene.photos.find((photo) => Boolean(photo) && isSafeStoryPhotoSrc(photo.src));
}

function userCaption(photo: StoryPhoto, audience: PrivacyLevel): string | undefined {
  return audience === 'self' && photo.caption ? photo.caption : undefined;
}

function renderUserPhotoImage(photo: StoryPhoto, sceneTitle: string, isFirst: boolean, audience: PrivacyLevel, decorative = false): string {
  const caption = userCaption(photo, audience);
  const alt = decorative ? '' : escapeHtml(caption || `${sceneTitle} · 本人本地照片`);
  return `<img class="story-visual-img story-user-photo-img" src="${escapeHtml(photo.src)}" alt="${alt}"${decorative ? ' aria-hidden="true"' : ''} loading="${isFirst ? 'eager' : 'lazy'}" fetchpriority="${isFirst ? 'high' : 'low'}" decoding="async">`;
}

function renderLocalPicture(
  visual: StoryVisual,
  inline: StoryInlineVisualAsset,
  options: { isFirst?: boolean; decorative?: boolean; cropDesktop?: string; cropMobile?: string; className?: string } = {},
): string {
  const isFirst = options.isFirst ?? false;
  const decorative = options.decorative ?? false;
  const desktopPos = options.cropDesktop ?? visual.layout.objectPosition;
  const mobilePos = options.cropDesktop ? (options.cropMobile ?? options.cropDesktop) : visual.layout.mobileObjectPosition;
  const style = `--story-object-position:${escapeHtml(desktopPos)};--story-mobile-object-position:${escapeHtml(mobilePos)}`;
  const pictureClass = options.className ? `story-picture ${options.className}` : 'story-picture';
  return `<picture class="${pictureClass}"><source media="(max-width: 760px)" srcset="${inline.mobile.src}"><img class="story-visual-img" src="${inline.desktop.src}" width="${inline.desktop.width}" height="${inline.desktop.height}" alt="${decorative ? '' : escapeHtml(visual.alt)}"${decorative ? ' aria-hidden="true"' : ''} loading="${isFirst ? 'eager' : 'lazy'}" fetchpriority="${isFirst ? 'high' : 'low'}" decoding="async" style="${style}"></picture>`;
}

interface FigureRenderOptions {
  className?: string;
  captionClassName?: string;
  showCaptionText?: boolean;
  overlay?: string;
}

function renderMainFigure(
  scene: StoryScene,
  visual: StoryVisual,
  inline: StoryInlineVisualAsset,
  userPhoto: StoryPhoto | undefined,
  isDemo: boolean,
  audience: PrivacyLevel,
  options: FigureRenderOptions = {},
): string {
  const isFirst = scene.number === 1;
  const figureClass = ['story-photo-figure', 'story-visual-figure', options.className].filter(Boolean).join(' ');
  const captionClass = ['story-visual-caption', options.captionClassName].filter(Boolean).join(' ');
  const media = userPhoto
    ? renderUserPhotoImage(userPhoto, scene.title, isFirst, audience)
    : renderLocalPicture(visual, inline, { isFirst });
  const captionText = userPhoto ? userCaption(userPhoto, audience) : undefined;
  const captionInner = userPhoto
    ? `<span class="story-user-badge">本人照片</span>${captionText ? `<span class="story-visual-caption-text">${escapeHtml(captionText)}</span>` : ''}`
    : `<span class="story-visual-badge">${isDemo ? '示例配图' : '意象图'}</span>${options.showCaptionText !== false ? `<span class="story-visual-caption-text">${escapeHtml(visual.layout.caption)}</span>` : ''}`;
  return `<figure class="${figureClass}"><div class="story-figure-stage">${media}${options.overlay ?? ''}</div><figcaption class="${captionClass}">${captionInner}</figcaption></figure>`;
}

function renderDecorativeVisual(
  visual: StoryVisual,
  inline: StoryInlineVisualAsset,
  userPhoto: StoryPhoto | undefined,
  cropDesktop: string,
  cropMobile: string | undefined,
  className: string,
): string {
  const content = userPhoto
    ? `<img class="story-visual-img" src="${escapeHtml(userPhoto.src)}" alt="" aria-hidden="true" loading="lazy" fetchpriority="low" decoding="async" style="--story-object-position:${escapeHtml(cropDesktop)}">`
    : renderLocalPicture(visual, inline, { decorative: true, cropDesktop, cropMobile });
  return `<div class="${className}">${content}</div>`;
}

function renderCompareFigure(
  scene: StoryScene,
  visual: StoryVisual,
  inline: StoryInlineVisualAsset,
  userPhoto: StoryPhoto | undefined,
  isDemo: boolean,
  audience: PrivacyLevel,
): string {
  const isFirst = scene.number === 1;
  const before = userPhoto
    ? renderUserPhotoImage(userPhoto, scene.title, false, audience, true)
    : renderLocalPicture(visual, inline, { decorative: true, cropDesktop: '44% 50%' });
  const after = userPhoto
    ? renderUserPhotoImage(userPhoto, scene.title, isFirst, audience)
    : renderLocalPicture(visual, inline, { isFirst, cropDesktop: '58% 50%' });
  const caption = userPhoto
    ? '<span class="story-user-badge">本人照片</span>'
    : `<span class="story-visual-badge">${isDemo ? '示例配图' : '意象图'}</span><span class="story-visual-caption-text">同一画面前后对照构图</span>`;
  return `<figure class="story-photo-figure story-visual-figure story-compare-figure"><div class="story-compare-grid"><div class="story-compare-pane story-compare-before">${before}<span class="story-compare-label">之前</span></div><div class="story-compare-pane story-compare-after">${after}<span class="story-compare-label">之后</span></div></div><figcaption class="story-visual-caption">${caption}</figcaption></figure>`;
}

const SIGNATURE_SEAL_SVG = '<svg class="story-motif story-motif-signature" viewBox="0 0 120 80" width="120" height="80" aria-hidden="true" focusable="false"><path class="motif-ink" d="M16 54 C28 26, 36 24, 34 50 C33 62, 45 32, 52 34 C59 36, 56 54, 66 46 C75 39, 83 45, 91 41"></path><rect class="motif-red-fill" x="88" y="16" width="20" height="20" rx="1"></rect></svg>';

function renderEditorialVisuals(
  scene: StoryScene,
  scenes: readonly StoryScene[],
  year: number,
  isDemo: boolean,
  audience: PrivacyLevel,
): string {
  const layout = STORY_LAYOUT_BY_KEY[scene.id];
  const visual = getStoryVisual(scene.id);
  const inline = getInlineVisual(scene.id);
  const userPhoto = getSafeUserPhoto(scene, audience);

  switch (layout) {
    case 'cover-fullbleed':
      return renderMainFigure(scene, visual, inline, userPhoto, isDemo, audience, {
        className: 'story-cover-stage story-cover-stage-full',
        captionClassName: 'story-visual-caption-overlay',
        showCaptionText: false,
      });
    case 'night-immersive':
      return renderMainFigure(scene, visual, inline, userPhoto, isDemo, audience, {
        className: 'story-cover-stage story-night-stage',
        captionClassName: 'story-visual-caption-overlay',
      });
    case 'hero-ticket':
      return renderMainFigure(scene, visual, inline, userPhoto, isDemo, audience, {
        overlay: `<aside class="story-ticket-stub" aria-label="${escapeHtml(`${scene.title}票根`)}"><span class="story-ticket-label">票根 · ${escapeHtml(String(year))}</span><strong class="story-ticket-number">${escapeHtml(scene.indexLabel)}</strong><span class="story-ticket-title">${escapeHtml(scene.title)}</span><span class="story-ticket-bars" aria-hidden="true"></span></aside>`,
      });
    case 'triptych-collage':
      return `<div class="story-triptych-group">${renderMainFigure(scene, visual, inline, userPhoto, isDemo, audience, { className: 'story-triptych-pane story-triptych-main', showCaptionText: false })}${renderDecorativeVisual(visual, inline, userPhoto, '22% 28%', '30% 30%', 'story-triptych-pane story-triptych-detail-a')}${renderDecorativeVisual(visual, inline, userPhoto, '78% 74%', '75% 72%', 'story-triptych-pane story-triptych-detail-b')}</div>`;
    case 'footprint-route':
      return `<div class="story-city-group">${renderMainFigure(scene, visual, inline, userPhoto, isDemo, audience, { className: 'story-city-main', showCaptionText: false })}${renderDecorativeVisual(visual, inline, userPhoto, '68% 40%', '64% 42%', 'story-city-secondary')}<div class="story-route-map"><svg class="story-route-svg" viewBox="0 0 420 64" aria-hidden="true" focusable="false"><path class="story-route-path" d="M14 46 C95 12, 155 58, 224 30 S340 10, 404 34"></path><circle class="story-route-stop-dot" cx="14" cy="46" r="5"></circle><circle class="story-route-stop-dot" cx="224" cy="30" r="5"></circle><circle class="story-route-end-dot" cx="404" cy="34" r="6"></circle></svg><div class="story-route-stops" aria-hidden="true"><span>出发</span><span>沿途</span><span>抵达</span></div></div></div>`;
    case 'split-left':
      return renderMainFigure(scene, visual, inline, userPhoto, isDemo, audience, { className: 'story-split-figure' });
    case 'object-stage':
      return renderMainFigure(scene, visual, inline, userPhoto, isDemo, audience, { className: 'story-object-stage' });
    case 'weave-frame':
      return `<div class="story-weave-frame"><div class="story-weave-chrome" aria-hidden="true"><span class="story-weave-dots"><i></i><i></i><i></i></span><span class="story-weave-chrome-label">一来一回</span></div>${renderMainFigure(scene, visual, inline, userPhoto, isDemo, audience, { className: 'story-weave-figure', showCaptionText: false })}</div>`;
    case 'before-after':
      return renderCompareFigure(scene, visual, inline, userPhoto, isDemo, audience);
    case 'project-index':
      return `<div class="story-project-visual"><div class="story-project-tags" aria-hidden="true"><span class="story-project-tag"><b>01</b> 留下</span><span class="story-project-tag"><b>02</b> 放下</span></div>${renderMainFigure(scene, visual, inline, userPhoto, isDemo, audience, { showCaptionText: false })}</div>`;
    case 'polaroid-wide':
      return `<div class="story-polaroid-frame">${renderMainFigure(scene, visual, inline, userPhoto, isDemo, audience, { className: 'story-polaroid-figure', showCaptionText: false })}</div>`;
    case 'memory-wall': {
      const wallScenes = scenes.filter((s) => s.id !== scene.id).slice(0, 11);
      const wallItems = wallScenes.map((prev) => {
        const prevPhoto = getSafeUserPhoto(prev, audience);
        const prevThumb: StoryInlineImageSource = getInlineVisual(prev.id).thumbnail;
        if (prevPhoto) {
          return `<img class="story-wall-thumb" src="${escapeHtml(prevPhoto.src)}" width="${prevThumb.width}" height="${prevThumb.height}" alt="" aria-hidden="true" loading="lazy" fetchpriority="low" decoding="async">`;
        }
        return `<img class="story-wall-thumb" src="${prevThumb.src}" width="${prevThumb.width}" height="${prevThumb.height}" alt="" aria-hidden="true" loading="lazy" fetchpriority="low" decoding="async">`;
      }).join('');
      const hasUserThumb = wallScenes.some((s) => Boolean(getSafeUserPhoto(s, audience)));
      const kindLabel = isDemo ? '示例配图' : '意象图';
      const wallNote = hasUserThumb ? `前文缩略 · 含本人照片与${kindLabel}` : `前文缩略 · ${kindLabel}`;
      return `<div class="story-wall-wrap"><div class="story-memory-wall" role="group" aria-label="前文画面缩略照片墙">${wallItems}<div class="story-wall-seal" aria-hidden="true">${SIGNATURE_SEAL_SVG}</div></div><p class="story-wall-note">${escapeHtml(wallNote)}</p>${renderMainFigure(scene, visual, inline, userPhoto, isDemo, audience, { className: 'story-signature-figure', showCaptionText: false })}</div>`;
    }
  }
}

function isRedundantLine(line: string, headline: string): boolean {
  if (headline.includes(line) || line.includes(headline)) return true;
  const dateRe = /\d{4}-\d{2}-\d{2}/;
  const lineDate = line.match(dateRe)?.[0];
  const headlineDate = headline.match(dateRe)?.[0];
  return Boolean(headlineDate && lineDate && headlineDate === lineDate);
}

function pickStorySupplement(scene: StoryScene): string | null {
  const headline = scene.headline.trim();
  return scene.lines.map((item) => item.trim()).find((item) => item && !isRedundantLine(item, headline)) ?? null;
}

function renderSceneHtml(
  scene: StoryScene,
  index: number,
  scenes: readonly StoryScene[],
  audience: PrivacyLevel,
  year: number,
  isDemo: boolean,
  isOverridden: boolean,
): string {
  const layout = STORY_LAYOUT_BY_KEY[scene.id];
  const fullBleed = isFullBleedLayout(layout);
  const visuals = renderEditorialVisuals(scene, scenes, year, isDemo, audience);
  const headingTag = scene.number === 1 ? 'h1' : 'h2';
  const supplement = pickStorySupplement(scene);
  const sectionClass = [
    'story-scene',
    `story-layout-${layout}`,
    isDarkLayout(layout) ? 'story-scene-dark' : '',
    index === 0 ? 'is-current' : '',
  ].filter(Boolean).join(' ');
  const label = `${scene.indexLabel} · ${scene.title}`;
  const headingId = `story-heading-${scene.id}`;
  const topTags = [
    scene.isDemo ? '<span class="demo-badge">虚构演示</span>' : '',
    isOverridden ? '<span class="story-edited-tag">本人改写</span>' : '',
  ].filter(Boolean).join('');
  const topHtml = `<div class="story-scene-top"><span class="story-scene-kicker">${escapeHtml(scene.title)}</span>${topTags ? `<span class="story-top-tags">${topTags}</span>` : ''}</div>`;
  const bodyHtml = `<div class="story-scene-body"><${headingTag} id="${headingId}" class="story-headline"><span class="sr-only">第 ${scene.number} 屏 / 12 · ${escapeHtml(scene.title)}：</span>${escapeHtml(scene.headline)}</${headingTag}>${supplement ? `<p class="story-supplement">${escapeHtml(supplement)}</p>` : ''}</div>`;
  const bottomHtml = `<div class="story-scene-bottom">${scene.number === 1 ? '<span class="story-scroll-cue">上滑，慢慢翻</span>' : ''}<span class="story-bottom-page">${escapeHtml(scene.indexLabel)} / 12</span></div>`;
  const innerHtml = `<div class="story-scene-inner">${topHtml}<div class="story-layout-grid story-layout-grid-${layout}">${fullBleed ? '' : visuals}${bodyHtml}</div>${bottomHtml}</div>`;

  return `<section class="${sectionClass}" id="scene-${escapeHtml(scene.indexLabel)}" data-scene="${escapeHtml(scene.id)}" data-scene-key="${escapeHtml(scene.id)}" data-story-position="${index}" aria-label="${escapeHtml(label)}" aria-labelledby="${headingId}" tabindex="-1">${fullBleed ? visuals : ''}${innerHtml}</section>`;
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

  const displayYear = year ?? 2026;
  const isDemo = dataForNotice ? dataForNotice.isFictionalDemo : (scenes[0]?.isDemo ?? false);
  const overriddenIds = new Set(
    audience === 'self' ? (dataForNotice?.storyOverrides ?? []).filter((o) => o.text.trim()).map((o) => o.sceneId) : [],
  );
  const safeTitle = year ? `${year} 年度故事` : '年度故事';
  const audienceLabel = audience === 'self' ? '私享本地版' : audience === 'trusted' ? '指定朋友版' : '公网粗粒度版';
  const demoNotice = dataForNotice?.isFictionalDemo
    ? `<p class="demo-notice" aria-label="虚构演示声明">${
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
<title>${escapeHtml(safeTitle)} · ${escapeHtml(year ? `${year}年度小事` : '年度小事')}（${escapeHtml(audienceLabel)}）</title>
<style>${STORY_CSS}</style>
</head>
<body>
<main class="story-scroll" id="story-main" aria-label="${escapeHtml(`${displayYear} 年十二屏连续故事`)}">
${scenes.map((s, index) => renderSceneHtml(s, index, scenes, audience, displayYear, isDemo, overriddenIds.has(s.id))).join('\n')}
</main>
${demoNotice}
</body>
</html>`;
}
