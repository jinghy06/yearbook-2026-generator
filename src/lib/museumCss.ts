// Shared visual system for the live story and the self-contained offline export.
export const MUSEUM_CSS = String.raw`
.museum-shell {
  --ink: #17264a;
  --paper: #fffaf0;
  --coral: #f25c54;
  --blue: #3159e8;
  --green: #23936f;
  --yellow: #f6c84c;
  --pink: #f5a6b8;
  --sans-display: "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans SC", system-ui, sans-serif;
  --mono-display: ui-monospace, "SFMono-Regular", Consolas, monospace;
  position: relative;
  width: 100%;
  height: 100vh;
  height: 100dvh;
  overflow: hidden;
  background: #dfeae1;
  color: var(--ink);
  font-family: var(--sans-display);
  -webkit-font-smoothing: antialiased;
}
.museum-shell *, .museum-shell *::before, .museum-shell *::after { box-sizing: border-box; }
.museum-shell button, .museum-shell select, .museum-shell input { font-family: inherit; }
.museum-shell button { cursor: pointer; min-height: 0; appearance: none; }
.museum-shell button:focus-visible, .museum-shell summary:focus-visible, .museum-shell a:focus-visible, .museum-shell select:focus-visible {
  outline: 3px solid var(--coral); outline-offset: 3px;
}
.museum-shell img { -webkit-user-drag: none; }
.museum-sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; border: 0; clip: rect(0,0,0,0); white-space: nowrap; }
.museum-hall {
  width: 100%; height: 100%; display: grid; grid-template-columns: 220px minmax(0, auto) 252px;
  align-items: center; justify-content: center; gap: 28px; padding: 22px 26px;
  background: #dfeae1;
}
.museum-side-nav, .museum-side-panel { display: flex; flex-direction: column; min-height: 0; max-height: 92dvh; }
.museum-brand-block { padding: 0 0 18px; border-bottom: 2px solid var(--ink); margin-bottom: 14px; }
.museum-brand-row { display: flex; align-items: center; gap: 11px; }
.museum-seal {
  display: inline-flex; align-items: center; justify-content: center; width: 38px; height: 38px;
  border-radius: 45% 55% 48% 52%; background: var(--coral); color: #fffaf0; font-weight: 900; font-size: 18px;
  transform: rotate(-7deg); box-shadow: 3px 3px 0 var(--ink);
}
.museum-brand-title { margin: 0; font-size: 18px; font-weight: 900; letter-spacing: -0.03em; color: var(--ink); }
.museum-brand-sub { margin: 4px 0 0; font-size: 11px; color: #42516c; letter-spacing: 0.03em; }
.museum-chapter-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 3px; overflow-y: auto; scrollbar-width: none; }
.museum-chapter-list button {
  width: 100%; display: flex; align-items: center; gap: 10px; min-height: 34px;
  padding: 6px 10px; border: 0; border-radius: 11px 16px 12px 15px; background: transparent;
  color: #344463; font-size: 12.5px; text-align: left; transition: transform 180ms ease, background-color 180ms ease, color 180ms ease;
}
.museum-chapter-list button:hover { background: #fffaf0; color: var(--ink); transform: translateX(3px) rotate(-1deg); }
.museum-chapter-list button.is-active { background: var(--yellow); color: var(--ink); font-weight: 900; transform: rotate(-1.5deg); box-shadow: 3px 3px 0 var(--ink); }
.museum-chapter-num { font-family: var(--mono-display); font-size: 11px; opacity: 0.72; }
.museum-hall-footnote { margin: auto 0 0; padding-top: 16px; font-size: 12px; font-weight: 800; color: #334565; }
.museum-stage-frame { padding: 0; border-radius: 34px 28px 38px 30px; transform: rotate(-0.35deg); }
.museum-stage-viewport {
  position: relative; height: min(93dvh, 900px); aspect-ratio: 4 / 5; max-width: 66vw;
  border-radius: 34px 28px 38px 30px; overflow: hidden; background: var(--paper); isolation: isolate;
  container-type: inline-size; border: 2px solid var(--ink); box-shadow: 10px 12px 0 rgba(23,38,74,.16);
}
.museum-panel-card {
  background: #fffaf0; border: 2px solid var(--ink); border-radius: 20px 25px 18px 24px;
  padding: 20px 18px 16px; box-shadow: 6px 7px 0 rgba(23,38,74,.14); transform: rotate(1deg);
}
.museum-panel-eyebrow { margin: 0 0 8px; font-family: var(--mono-display); font-size: 12px; color: #52617c; letter-spacing: 0.12em; }
.museum-panel-title { margin: 0 0 12px; font-size: 27px; line-height: 1.1; font-weight: 900; color: var(--ink); letter-spacing: -0.04em; }
.museum-panel-tags { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 12px; }
.museum-panel-tags:empty { display: none; }
.museum-mini-tag { font-size: 11px; padding: 3px 8px; border-radius: 999px; background: #f5a6b8; color: #17264a; }
.museum-panel-btns { display: flex; flex-direction: column; gap: 8px; }
.museum-panel-btns .museum-btn-ghost, .museum-panel-btns .museum-btn-gold { justify-content: center; width: 100%; }
.museum-panel-divider { height: 2px; background: #d9d4c8; margin: 6px 0; }
.museum-floating-bar {
  position: absolute; top: 0; left: 0; right: 0; z-index: 40; display: flex; align-items: center; justify-content: space-between;
  padding: calc(10px + env(safe-area-inset-top, 0px)) 14px 8px; pointer-events: none;
}
.museum-floating-bar > * { pointer-events: auto; }
.museum-mini-brand, .museum-pill-btn, .museum-catalog > summary {
  display: inline-flex; align-items: center; justify-content: center; gap: 5px; min-height: 36px;
  padding: 5px 11px; border-radius: 999px; background: #fffaf0; color: #17264a; border: 1.5px solid #17264a;
  font-size: 11px; font-weight: 800; box-shadow: 2px 2px 0 rgba(23,38,74,.16);
}
.museum-mini-brand i { width: 8px; height: 8px; border-radius: 50%; background: var(--coral); display: inline-block; }
.museum-floating-actions { display: flex; align-items: center; gap: 6px; margin-left: auto; }
.museum-pill-btn { transition: transform 160ms ease, background-color 160ms ease; }
.museum-pill-btn:hover, .museum-catalog > summary:hover { background: var(--yellow); transform: translateY(-2px) rotate(-1deg); }
.museum-pill-btn:disabled { opacity: 0.55; cursor: wait; }
.museum-catalog { position: relative; }
.museum-catalog > summary { list-style: none; cursor: pointer; }
.museum-catalog > summary::-webkit-details-marker { display: none; }
.museum-catalog-pop {
  position: absolute; top: 44px; right: 0; width: 260px; max-height: min(70dvh, 560px); overflow-y: auto;
  background: #fffaf0; color: #17264a; border: 2px solid #17264a; border-radius: 18px;
  padding: 12px; box-shadow: 7px 8px 0 rgba(23,38,74,.2);
}
.museum-catalog-pop label { display: block; font-size: 12px; color: #43516b; margin-bottom: 5px; }
.museum-jump-select { width: 100%; min-height: 40px; padding: 7px 9px; border-radius: 10px; font-size: 12.5px; background: #fff; color: #17264a; border: 1.5px solid #17264a; }
.museum-catalog-links { list-style: none; padding: 0; margin: 10px 0 0; display: grid; gap: 3px; }
.museum-catalog-links a, .museum-catalog-links button {
  display: flex; width: 100%; min-height: 34px; justify-content: space-between; align-items: center; padding: 7px 9px;
  border-radius: 9px; text-decoration: none; color: #17264a; background: transparent; border: 0; font-size: 12.5px;
}
.museum-catalog-links a:hover, .museum-catalog-links button:hover, .museum-catalog-links .is-active { background: #f6c84c; }
.museum-catalog-extra { margin-top: 10px; padding-top: 10px; border-top: 1px solid #c9c2b4; display: grid; gap: 6px; }
.museum-progress-rail {
  position: absolute; right: 7px; top: 50%; transform: translateY(-50%); z-index: 35;
  display: flex; flex-direction: column; gap: 1px; padding: 5px 3px; border-radius: 999px;
  background: rgba(255,250,240,.72); color: #17264a !important; border: 1px solid rgba(23,38,74,.25);
}
.museum-rail-dot { width: 26px; height: 26px; min-height: 0; padding: 0; border: 0; border-radius: 50%; background: transparent; position: relative; }
.museum-rail-dot::after { content: ''; position: absolute; inset: 8px; border-radius: 50%; background: currentColor; opacity: 0.3; transition: transform 180ms ease, opacity 180ms ease, background-color 180ms ease; }
.museum-rail-dot.is-current::after { inset: 5px; opacity: 1; background: var(--coral); transform: rotate(45deg); border-radius: 35% 65% 40% 60%; }
.museum-shell .story-scroll { position: relative; height: 100%; width: 100%; overflow-y: auto; overflow-x: hidden; scroll-snap-type: y mandatory; scroll-behavior: smooth; scrollbar-width: none; outline: none; }
.museum-shell .story-scroll::-webkit-scrollbar { display: none; }
.museum-shell .story-scene {
  position: relative; flex: none; width: 100%; height: 100%; min-height: 100%; scroll-snap-align: start; scroll-snap-stop: always;
  overflow: hidden; display: flex; flex-direction: column; padding: 66px 30px 16px; border: 0; outline: none;
  background: var(--scene-bg); color: var(--fg);
}
.museum-shell .story-scene::before { display: none; }
.museum-theme-vault { --fg: #17264a; --muted: #4e5570; --accent: #f25c54; --card-bg: #fffaf0; --card-border: #17264a; --scene-bg: #f6c84c; }
.museum-theme-sand { --fg: #17264a; --muted: #53617a; --accent: #f25c54; --card-bg: #fffaf0; --card-border: #17264a; --scene-bg: #f8df9e; }
.museum-theme-celadon { --fg: #17264a; --muted: #4a6170; --accent: #23936f; --card-bg: #fffaf0; --card-border: #17264a; --scene-bg: #bfe4ce; }
.museum-theme-slate { --fg: #17264a; --muted: #53617a; --accent: #3159e8; --card-bg: #fffaf0; --card-border: #17264a; --scene-bg: #c7d9f6; }
.museum-theme-starry { --fg: #fffaf0; --muted: #e8ecff; --accent: #f6c84c; --card-bg: #fffaf0; --card-border: #17264a; --scene-bg: #2947a8; }
.museum-theme-map { --fg: #17264a; --muted: #4b5f76; --accent: #f25c54; --card-bg: #fffaf0; --card-border: #17264a; --scene-bg: #b9e3ed; }
.museum-theme-amber { --fg: #17264a; --muted: #615368; --accent: #f25c54; --card-bg: #fffaf0; --card-border: #17264a; --scene-bg: #f8c7a6; }
.museum-theme-crimson { --fg: #17264a; --muted: #625467; --accent: #f25c54; --card-bg: #fffaf0; --card-border: #17264a; --scene-bg: #f4a6a0; }
.museum-theme-medal { --fg: #17264a; --muted: #53617a; --accent: #3159e8; --card-bg: #fffaf0; --card-border: #17264a; --scene-bg: #c8d5fa; }
.museum-shell .story-scene::after {
  content: ''; position: absolute; inset: 0; z-index: 0; pointer-events: none; opacity: .2;
  background-image: radial-gradient(circle at 20% 30%, currentColor .55px, transparent .8px), radial-gradient(circle at 70% 60%, currentColor .45px, transparent .75px);
  background-size: 9px 11px, 13px 15px;
}
.museum-shell .story-scene-inner, .museum-shell .museum-scene-inner { position: relative; z-index: 2; display: block; width: 100%; height: 100%; min-height: 0; }
.agent-paint-marks { position: absolute; inset: 0; z-index: -1; pointer-events: none; overflow: hidden; }
.agent-mark { position: absolute; display: block; opacity: .22; }
.agent-mark-a { width: 42%; aspect-ratio: 1; right: -17%; top: 8%; border-radius: 43% 57% 62% 38%; background: var(--accent); transform: rotate(19deg); }
.agent-mark-b { width: 32%; height: 12%; left: -13%; top: 56%; border-radius: 48% 52% 35% 65%; background: var(--yellow); transform: rotate(-28deg); }
.agent-mark-c { width: 18px; height: 18px; left: 8%; top: 20%; background: var(--blue); transform: rotate(23deg); }
.museum-scene-head { position: relative; z-index: 8; width: 82%; }
.museum-tag-row { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; min-height: 0; }
.museum-tag-row:empty { display: none; }
.museum-tag-row.center { justify-content: center; }
.museum-edited-pill, .museum-demo-pill { display: inline-block; font-size: 10px; padding: 3px 8px; border-radius: 999px; border: 1px solid currentColor; color: #9f2f35; background: #fffaf0; }
.museum-exhibit-kicker { margin: 0 0 7px; font-family: var(--mono-display); font-size: clamp(10px, 2.5cqw, 13px); font-weight: 800; letter-spacing: 0.12em; color: var(--accent); }
.museum-exhibit-title { margin: 0; font-size: clamp(30px, 8.5cqw, 54px); line-height: .98; font-weight: 950; letter-spacing: -0.07em; color: var(--fg); }
.museum-shell .story-headline.museum-headline { margin: 10px 0 0; font-family: var(--sans-display); font-weight: 800; font-size: clamp(15px, 3.9cqw, 23px); line-height: 1.35; color: var(--fg); max-width: 100%; overflow-wrap: anywhere; }
.museum-shell .story-headline.museum-quote { width: 94%; font-size: clamp(19px, 5.4cqw, 31px); line-height: 1.45; letter-spacing: -0.03em; }
.museum-art-wrap { position: absolute; z-index: 2; display: block; pointer-events: none; }
.museum-pedestal-glow { display: none; }
.museum-art-img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; filter: none; }
.museum-specimen-no { display: none; }
.museum-bigstat { position: absolute; z-index: 6; display: flex; flex-direction: column; align-items: flex-start; gap: 2px; padding: 0; }
.museum-bigstat-main { display: flex; align-items: baseline; gap: 5px; flex-shrink: 0; }
.museum-bigstat-main strong { font-size: clamp(42px, 13cqw, 82px); line-height: .9; font-weight: 950; letter-spacing: -0.08em; color: var(--accent); font-variant-numeric: tabular-nums; }
.museum-bigstat-unit { font-size: clamp(14px, 3.5cqw, 21px); font-weight: 900; color: var(--fg); }
.museum-bigstat p { margin: 5px 0 0; font-size: clamp(11px, 2.8cqw, 14px); font-weight: 800; color: var(--fg); }
.museum-viz-card {
  position: absolute; z-index: 5; background: var(--card-bg); border: 2px solid var(--card-border); border-radius: 20px 25px 18px 23px;
  padding: 13px 15px; color: #17264a; box-shadow: 5px 6px 0 rgba(23,38,74,.14); --fg: #17264a; --muted: #52617a;
}
.museum-viz-card.is-empty { border-style: dashed; }
.museum-empty-hint { margin: 6px 0 0; font-size: 12px; font-weight: 800; color: #52617a; }
.museum-scene-bottom-actions { position: absolute; z-index: 12; left: 0; right: 0; bottom: 0; display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.museum-bottom-left, .museum-bottom-right { display: flex; align-items: center; gap: 7px; }
.museum-text-btn { min-height: 32px; border: 0; background: transparent; color: var(--fg); font-size: 11px; font-weight: 800; padding: 5px 4px; text-decoration: underline; text-decoration-color: currentColor; text-underline-offset: 3px; }
.museum-text-btn:hover { color: var(--coral); transform: rotate(-2deg); }
.museum-page-cue { font-family: var(--mono-display); font-size: 10px; color: var(--fg); display: inline-flex; align-items: center; gap: 5px; text-decoration: none; }
.museum-page-cue .chev { display: inline-block; color: var(--accent); }
/* Shared data drawings */
.museum-anchors-track { display: grid; grid-template-columns: repeat(3, 1fr); align-items: center; margin-top: 2px; }
.museum-anchor-node { display: flex; align-items: center; }
.museum-anchor-dot { width: 32px; height: 32px; border-radius: 46% 54% 40% 60%; flex-shrink: 0; display: inline-flex; align-items: center; justify-content: center; font-size: 13px; font-weight: 900; border: 2px dashed var(--muted); color: var(--muted); background: #fffaf0; }
.museum-anchor-node.is-on .museum-anchor-dot { background: var(--coral); border: 2px solid #17264a; color: #fffaf0; }
.museum-anchor-line { flex: 1; height: 3px; margin: 0 4px; }
.museum-anchor-line.solid { background: #17264a; }
.museum-anchor-line.dash { border-top: 2px dashed #52617a; opacity: .6; }
.museum-anchors-labels { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; margin-top: 10px; }
.museum-anchor-item { display: flex; flex-direction: column; gap: 3px; }
.museum-anchor-item strong { font-size: clamp(11px, 2.7cqw, 14px); font-weight: 900; color: #17264a; }
.museum-anchor-item span { font-size: clamp(10px, 2.4cqw, 12px); color: #52617a; }
.museum-viz-footnote { margin: 8px 0 0; font-size: clamp(10px, 2.5cqw, 12px); font-weight: 700; color: var(--muted); line-height: 1.4; }
.museum-bars12 { display: grid; grid-template-columns: repeat(12, 1fr); gap: 5px; height: clamp(72px, 14dvh, 124px); }
.museum-bar12-col { display: flex; flex-direction: column; align-items: center; height: 100%; justify-content: flex-end; }
.museum-bar12-track { width: 100%; flex: 1; display: flex; align-items: flex-end; background: #e5e7df; border-radius: 7px 7px 3px 3px; overflow: hidden; }
.museum-bar12-fill { width: 100%; background: var(--green); border-radius: 7px 7px 3px 3px; transform-origin: bottom; }
.museum-bar12-col:nth-child(3n+1) .museum-bar12-fill { background: #f25c54; }
.museum-bar12-col:nth-child(3n+2) .museum-bar12-fill { background: #3159e8; }
.museum-bar12-col > span { font-size: 10px; color: #52617a; margin-top: 4px; font-family: var(--mono-display); }
.museum-night-strip { display: flex; align-items: center; justify-content: space-between; padding: 8px 3px 10px; }
.museum-night-star { display: inline-block; border-radius: 45% 55% 48% 52%; background: #d9dce7; }
.museum-night-star.lit { background: #f6c84c; border: 1px solid #17264a; }
.museum-night-axis { display: flex; justify-content: space-between; font-size: 10px; color: #52617a; }
.museum-day-svg { width: 100%; height: auto; max-height: clamp(100px, 19dvh, 172px); display: block; color: #17264a; }
.museum-day-svg rect { transform-box: fill-box; transform-origin: bottom; }
.museum-legend-row { display: flex; flex-wrap: wrap; gap: 8px; justify-content: space-between; font-size: 11px; font-weight: 800; color: #43516b; margin-top: 6px; }
.museum-legend-row i { display: inline-block; width: 9px; height: 9px; border-radius: 2px; margin-right: 4px; }
.museum-footprint { width: 100%; }
.museum-map-svg { width: 100%; height: auto; max-height: clamp(180px, 31dvh, 280px); display: block; overflow: visible; }
.museum-city-chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 2px; }
.museum-city-chips > span { font-size: 11px; font-weight: 800; padding: 3px 9px; border-radius: 999px; background: #f6c84c; color: #17264a; border: 1px solid #17264a; }
.museum-city-chips > span.museum-map-note { background: #fffaf0; }
.museum-verdict-row { display: grid; grid-template-columns: 62px 1fr 25px; align-items: center; gap: 8px; margin: 8px 0; }
.museum-verdict-label { font-size: 12px; font-weight: 800; color: #17264a; }
.museum-verdict-bar { height: 13px; border-radius: 999px; background: #e6e1d9; overflow: hidden; border: 1px solid #17264a; }
.museum-verdict-bar i { display: block; height: 100%; border-radius: 999px; transform-origin: left; }
.museum-verdict-row strong { font-size: 14px; text-align: right; font-variant-numeric: tabular-nums; }
.museum-ratio-head { display: flex; justify-content: space-between; gap: 8px; font-size: 12px; font-weight: 900; color: #17264a; margin-bottom: 8px; }
.museum-ratio-bar { display: flex; height: 18px; border-radius: 999px; overflow: hidden; background: #e4e2dc; border: 1.5px solid #17264a; }
.museum-ratio-bar i { display: block; height: 100%; transform-origin: left; }
.museum-ratio-bar .allow { background: #f25c54; }
.museum-ratio-bar .deny { background: #3159e8; }
.museum-ratio-bar .empty { width: 100%; background: #e4e2dc; }
.museum-delegation-tiles { display: grid; grid-template-columns: repeat(3, 1fr); gap: 7px; margin-top: 11px; }
.museum-delegation-tiles div { background: #e8eefc; border: 1px solid #17264a; border-radius: 10px; padding: 7px; display: flex; flex-direction: column; }
.museum-delegation-tiles span { font-size: 10px; color: #52617a; }
.museum-delegation-tiles strong { font-size: 15px; color: #17264a; }
.museum-rescue { display: flex; align-items: center; gap: 12px; }
.museum-ring-wrap { width: clamp(86px, 22cqw, 128px); flex-shrink: 0; }
.museum-ring-svg { width: 100%; height: auto; display: block; overflow: visible; }
.museum-rescue-flow { flex: 1; display: flex; align-items: center; justify-content: space-around; }
.museum-rescue-flow div { display: flex; flex-direction: column; align-items: center; }
.museum-rescue-flow strong { font-size: clamp(25px, 7cqw, 38px); font-weight: 950; color: #17264a; font-variant-numeric: tabular-nums; }
.museum-rescue-flow div.gold strong { color: #f25c54; }
.museum-rescue-flow span { font-size: 11px; font-weight: 800; color: #52617a; }
.museum-rescue-arrow { font-style: normal; color: #f25c54; font-size: 24px; }
.museum-project-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
.museum-project-cell { background: #fffaf0; border: 1.5px solid #17264a; border-radius: 10px 14px 9px 13px; padding: 8px; display: flex; flex-direction: column; }
.museum-project-cell:nth-child(even) { transform: translateY(5px) rotate(1deg); }
.museum-project-cell strong { font-size: 23px; line-height: 1; font-weight: 950; color: #17264a; }
.museum-project-cell span { font-size: 10px; color: #52617a; margin-top: 4px; }
.museum-retain-bar { margin-top: 12px; font-size: 11px; font-weight: 800; color: #43516b; }
.museum-retain-bar > div { height: 9px; border-radius: 999px; background: #e5e1d9; margin-top: 4px; overflow: hidden; border: 1px solid #17264a; }
.museum-retain-bar i { display: block; height: 100%; background: #f25c54; transform-origin: left; }
.museum-month-tokens { display: grid; grid-template-columns: repeat(12, 1fr); gap: 5px; }
.museum-month-token { aspect-ratio: 1; border-radius: 46% 54% 42% 58%; display: inline-flex; align-items: center; justify-content: center; font-size: 10px; font-weight: 900; border: 1.5px dashed #7a8497; color: #52617a; background: #fffaf0; }
.museum-month-token.st-recorded { background: #f6c84c; color: #17264a; border: 1.5px solid #17264a; }
.museum-month-token.st-dark { background: #3159e8; color: #fffaf0; border: 1.5px solid #17264a; }
/* Ten deliberately different compositions */
.museum-layout-beginning .museum-art-wrap { width: 64%; height: 45%; right: -5%; top: 23%; transform: rotate(3deg); }
.museum-layout-beginning .museum-bigstat { left: 1%; top: 40%; transform: rotate(-5deg); }
.museum-layout-beginning .museum-viz-card { left: 0; right: 0; bottom: 43px; transform: rotate(-1deg); }
.museum-layout-ritual .museum-art-wrap { width: 48%; height: 34%; right: -10%; top: 20%; transform: rotate(7deg); }
.museum-layout-ritual .museum-bigstat { left: 0; top: 31%; transform: rotate(3deg); }
.museum-layout-ritual .museum-viz-card { left: -1%; right: -1%; top: 49%; height: 218px; transform: rotate(1.2deg); }
.museum-layout-ritual .museum-bars12 { height: 138px; max-height: none; }
.museum-layout-night .museum-art-wrap { width: 84%; height: 48%; right: -13%; top: 22%; transform: rotate(-3deg); }
.museum-layout-night .museum-bigstat { left: 1%; top: 45%; transform: rotate(-4deg); }
.museum-layout-night .museum-viz-card { left: 3%; right: 3%; bottom: 43px; transform: rotate(1deg); --accent: #f25c54; }
.museum-layout-ordinary-day .museum-art-wrap { width: 54%; height: 37%; right: -10%; top: 19%; transform: rotate(5deg); }
.museum-layout-ordinary-day .museum-bigstat { left: 0; top: 31%; transform: rotate(-4deg); }
.museum-layout-ordinary-day .museum-viz-card { left: 0; right: 0; top: 47%; height: 228px; transform: rotate(-1deg); }
.museum-layout-ordinary-day .museum-day-svg { height: 174px; max-height: 100%; }
.museum-layout-footprint .museum-scene-head { width: 64%; }
.museum-layout-footprint .museum-art-wrap { width: 38%; height: 27%; right: -11%; top: 17%; opacity: .6; transform: rotate(9deg); }
.museum-layout-footprint .museum-bigstat { right: 2%; top: 21%; align-items: flex-end; transform: rotate(4deg); }
.museum-layout-footprint .museum-viz-card { left: -3%; right: 1%; top: 36%; bottom: 43px; background: transparent; border: 0; box-shadow: none; padding: 0; }
.museum-layout-footprint .museum-map-svg { height: calc(100% - 44px); max-height: 100%; }
.museum-layout-objects .museum-scene-head { width: 68%; }
.museum-layout-objects .museum-art-wrap { width: 70%; height: 44%; left: -12%; top: 23%; transform: rotate(-4deg); }
.museum-layout-objects .museum-bigstat { right: 1%; top: 33%; align-items: flex-end; transform: rotate(4deg); }
.museum-layout-objects .museum-viz-card { left: 9%; right: -1%; bottom: 43px; transform: rotate(1deg); }
.museum-layout-delegation .museum-art-wrap { width: 92%; height: 41%; left: 4%; top: 22%; transform: rotate(-2deg); }
.museum-layout-delegation .museum-bigstat { left: 0; top: 48%; transform: rotate(-4deg); }
.museum-layout-delegation .museum-viz-card { left: 0; right: 0; bottom: 43px; transform: rotate(-1deg); }
.museum-layout-rescue .museum-art-wrap { width: 66%; height: 43%; right: -15%; top: 18%; transform: rotate(4deg); }
.museum-layout-rescue .museum-bigstat { left: 0; top: 29%; transform: rotate(-4deg); }
.museum-layout-rescue .museum-viz-card { left: 0; right: 0; top: 53%; height: 170px; display: flex; align-items: center; transform: rotate(1.5deg); }
.museum-layout-rescue .museum-rescue { width: 100%; }
.museum-layout-keep-release .museum-art-wrap { width: 58%; height: 39%; right: -9%; top: 18%; transform: rotate(4deg); }
.museum-layout-keep-release .museum-bigstat { left: 0; top: 30%; transform: rotate(-4deg); }
.museum-layout-keep-release .museum-viz-card { left: 0; right: 0; top: 50%; height: 218px; transform: rotate(-1deg); }
.museum-layout-memory .museum-art-wrap { width: 58%; height: 42%; right: -14%; top: 35%; opacity: .68; transform: rotate(6deg); }
.museum-layout-memory .museum-bigstat { left: 0; top: 55%; transform: rotate(-4deg); }
.museum-layout-memory .museum-viz-card { left: 0; right: 0; bottom: 43px; transform: rotate(1deg); }
.museum-shell .story-scene[data-scene-key="memory"] { --scene-bg: #f4b7c5; --fg: #17264a; --muted: #5d4e67; --accent: #f25c54; }
.museum-shell .story-scene[data-scene-key="keep-release"] { --scene-bg: #d9e6b5; }
/* Cover */
.museum-inner-cover { display: flex !important; flex-direction: column; align-items: flex-start; text-align: left; }
.museum-cover-head { position: relative; z-index: 8; flex: 0 0 auto; width: 100%; }
.museum-cover-eyebrow { margin: 0 0 9px; font-family: var(--mono-display); font-size: clamp(10px, 2.7cqw, 14px); letter-spacing: .12em; color: #17264a; font-weight: 900; }
.museum-cover-bigtitle { margin: 0; max-width: 92%; font-family: var(--sans-display); font-weight: 950; font-size: clamp(42px, 11cqw, 70px); line-height: .98; letter-spacing: -0.08em; color: #17264a; }
.museum-cover-bigtitle span { display: inline-block; color: #f25c54; transform: translateY(5px) rotate(-3deg); }
.museum-shell .story-headline.museum-cover-subtitle { margin: 11px 0 0; font-family: var(--sans-display); font-weight: 800; font-size: clamp(16px, 4.2cqw, 25px); line-height: 1.3; color: #17264a; }
.museum-cover-head .museum-demo-pill { position: absolute; right: 0; top: 0; }
.cover-art-wrap { position: absolute !important; width: 82% !important; height: 49% !important; right: -4%; top: 31%; transform: rotate(2deg); }
.museum-cover-halo { position: absolute; width: 45%; aspect-ratio: 1; left: -12%; bottom: 4%; border-radius: 45% 55% 62% 38%; background: #f5a6b8; opacity: .7; }
.museum-art-img.cover-art { width: 100%; height: 100%; filter: none; }
.museum-ticket-stub-card { position: absolute; left: -8%; bottom: 5%; z-index: 4; display: flex; flex-direction: column; align-items: flex-start; gap: 2px; padding: 10px 15px; border-radius: 8px 13px 9px 12px; background: #fffaf0; color: #17264a; box-shadow: 4px 5px 0 #17264a; transform: rotate(-8deg); border: 2px solid #17264a; }
.museum-ticket-stub-card span { font-size: 9px; letter-spacing: .1em; font-weight: 900; }
.museum-ticket-stub-card strong { font-size: 25px; font-weight: 950; font-family: var(--mono-display); }
.museum-ticket-stub-card i { width: 68px; height: 10px; background: repeating-linear-gradient(90deg, #17264a 0 2px, transparent 2px 4px, #17264a 4px 5px, transparent 5px 8px); }
.museum-cover-bottom { position: absolute; z-index: 12; left: 0; right: 0; bottom: 0; display: flex; flex-direction: column; align-items: flex-start; gap: 8px; }
.museum-motto { margin: 0; font-size: clamp(12px, 3cqw, 16px); font-weight: 900; letter-spacing: .08em; color: #17264a; }
.museum-cover-cta { display: inline-flex; align-items: center; justify-content: center; gap: 10px; min-height: 46px; padding: 10px 27px; border-radius: 999px; border: 2px solid #17264a; background: #f25c54; color: #fffaf0; font-size: 15px; font-weight: 900; letter-spacing: .08em; text-decoration: none; box-shadow: 4px 5px 0 #17264a; transition: transform 180ms ease, box-shadow 180ms ease; }
.museum-cover-cta:hover { transform: translateY(-3px) rotate(-2deg); box-shadow: 7px 8px 0 #17264a; }
.museum-cover-note { position: absolute; right: 0; bottom: 5px; margin: 0; font-size: 11px; font-weight: 800; color: #17264a; }
/* Finale */
.museum-inner-persona { display: block; }
.museum-persona-head { position: relative; z-index: 8; width: 100%; text-align: left; }
.museum-persona-kicker { margin: 0 0 8px; font-family: var(--mono-display); font-size: 11px; letter-spacing: .12em; color: #3159e8; font-weight: 900; }
.museum-persona-heading { margin: 0; font-size: clamp(32px, 8.5cqw, 54px); line-height: 1; font-weight: 950; color: #17264a; letter-spacing: -.07em; }
.museum-shell .story-headline.museum-persona-lead { margin: 9px 0 0; font-size: clamp(15px, 3.9cqw, 23px); font-weight: 800; color: #17264a; }
.museum-persona-card { position: absolute; z-index: 4; left: 0; right: 0; top: 24%; bottom: 108px; border-radius: 24px 30px 22px 28px; border: 2px solid #17264a; background: #fffaf0; box-shadow: 7px 8px 0 #17264a; overflow: hidden; transform: rotate(-1deg); }
.museum-persona-ribbon { position: absolute; right: -14%; top: -8%; width: 72%; aspect-ratio: 1; border-radius: 43% 57% 38% 62%; background: #f6c84c; transform: rotate(12deg); }
.museum-persona-inner { position: relative; z-index: 3; height: 100%; display: flex; flex-direction: column; padding: 18px; text-align: left; }
.museum-persona-topline { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
.museum-persona-badge { font-size: 10px; font-weight: 900; padding: 4px 10px; border-radius: 999px; background: #f25c54; color: #fffaf0; border: 1.5px solid #17264a; }
.museum-persona-no { font-family: var(--mono-display); font-size: 10px; color: #52617a; }
.museum-persona-title { width: 55%; margin: 16px 0 8px; font-size: clamp(29px, 7.5cqw, 46px); line-height: 1.05; font-weight: 950; color: #17264a; letter-spacing: -.06em; overflow-wrap: anywhere; }
.museum-persona-medal-img.museum-art-img { inset: auto -12% 12% auto; width: 62%; height: 70%; margin: 0; filter: none; transform: rotate(5deg); }
.museum-persona-metrics { margin-top: auto; display: grid; grid-template-columns: 1fr 1fr; gap: 9px; width: 100%; }
.museum-persona-metrics div { background: #e9eefc; border: 1.5px solid #17264a; border-radius: 12px; padding: 9px; display: flex; flex-direction: column; }
.museum-persona-metrics span { font-size: 11px; color: #52617a; }
.museum-persona-metrics strong { font-size: clamp(15px, 3.8cqw, 21px); color: #17264a; font-weight: 950; }
.museum-persona-foot { margin-top: 10px; }
.museum-persona-at { font-size: 11px; font-weight: 900; color: #17264a; }
.museum-persona-actions { position: absolute; z-index: 10; left: 0; right: 0; bottom: 0; display: flex; flex-direction: column; gap: 4px; }
.museum-persona-btn-row { display: flex; gap: 10px; }
.museum-persona-btn-row .museum-btn-gold, .museum-persona-btn-row .museum-btn-ghost { flex: 1; padding: 8px 10px; }
.museum-btn-gold, .museum-btn-ghost { display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-height: 42px; padding: 8px 16px; border-radius: 999px; font-size: 12px; font-weight: 900; border: 1.5px solid #17264a; transition: transform 160ms ease, box-shadow 160ms ease; text-decoration: none; white-space: nowrap; }
.museum-btn-gold { background: #f25c54; color: #fffaf0; box-shadow: 3px 3px 0 #17264a; }
.museum-btn-ghost { background: #fffaf0; color: #17264a; }
.museum-btn-gold:hover, .museum-btn-ghost:hover { transform: translateY(-2px) rotate(-1deg); box-shadow: 4px 5px 0 #17264a; }
.museum-btn-gold:disabled { opacity: .55; cursor: wait; }
.museum-persona-subrow { display: flex; justify-content: center; gap: 14px; align-items: center; }
.museum-persona-subrow .museum-text-btn { color: #17264a; }
/* Photos stay playful paper stickers */
.museum-photo-card { position: absolute; z-index: 9; margin: 0; width: 45%; padding: 7px 7px 9px; background: #fffaf0; border: 1.5px solid #17264a; border-radius: 7px; box-shadow: 4px 5px 0 rgba(23,38,74,.28); transform: rotate(-5deg); }
.museum-photo-card img { width: 100%; height: clamp(70px, 13dvh, 120px); object-fit: cover; border-radius: 4px; display: block; }
.museum-photo-card figcaption { margin-top: 5px; font-size: 10px; color: #17264a; text-align: center; }
.museum-art-wrap.has-photo .museum-art-img { width: 66%; left: auto; right: 0; }
.museum-art-wrap.has-photo .museum-photo-card { left: 4%; bottom: 5%; }
.cover-photo-card { right: auto; left: -5%; bottom: 2%; width: 43%; }
.cover-art-wrap.has-photo .cover-art { width: 76%; left: auto; right: -5%; }
.museum-photo-badge { font-weight: 900; color: #d64248; }
/* Entrance and data motion: only the active scene animates */
.museum-shell .story-scene.is-current .museum-exhibit-title, .museum-shell .story-scene.is-current .museum-persona-heading { animation: agentTitleIn 620ms cubic-bezier(.16,1,.3,1) both; }
.museum-shell .story-scene.is-current .museum-headline, .museum-shell .story-scene.is-current .museum-cover-subtitle, .museum-shell .story-scene.is-current .museum-persona-lead { animation: agentHeadlineIn 560ms 70ms cubic-bezier(.16,1,.3,1) both; }
.museum-shell .story-scene.is-current .museum-art-wrap { animation: agentArtIn 760ms 90ms cubic-bezier(.16,1,.3,1) both; }
.museum-shell .story-scene.is-current .museum-art-img { animation: agentFloat 5.5s 900ms ease-in-out infinite alternate; }
.museum-shell .story-scene.is-current .museum-bigstat { animation: agentNumberIn 650ms 150ms cubic-bezier(.16,1,.3,1) both; }
.museum-shell .story-scene.is-current .museum-viz-card { animation: agentCardIn 650ms 120ms cubic-bezier(.16,1,.3,1) both; }
.museum-shell .story-scene.is-current .agent-mark-a { animation: agentMarkDrift 7s ease-in-out infinite alternate; }
.museum-shell .story-scene.is-current .agent-mark-b { animation: agentMarkDrift 8s 300ms ease-in-out infinite alternate-reverse; }
.museum-shell .story-scene.is-current .museum-bar12-fill { animation: agentGrowY 650ms cubic-bezier(.16,1,.3,1) both; }
.museum-shell .story-scene.is-current .museum-bar12-col:nth-child(2n) .museum-bar12-fill { animation-delay: 90ms; }
.museum-shell .story-scene.is-current .museum-bar12-col:nth-child(3n) .museum-bar12-fill { animation-delay: 170ms; }
.museum-shell .story-scene.is-current .museum-anchor-dot, .museum-shell .story-scene.is-current .museum-night-star, .museum-shell .story-scene.is-current .museum-month-token { animation: agentPop 480ms cubic-bezier(.16,1,.3,1) both; }
.museum-shell .story-scene.is-current .museum-day-svg rect { animation: agentGrowY 600ms cubic-bezier(.16,1,.3,1) both; }
.museum-shell .story-scene.is-current .museum-route-arc { animation: agentDash 10s linear infinite; }
.museum-shell .story-scene.is-current .museum-verdict-bar i, .museum-shell .story-scene.is-current .museum-ratio-bar i, .museum-shell .story-scene.is-current .museum-retain-bar i { animation: agentGrowX 700ms cubic-bezier(.16,1,.3,1) both; }
.museum-shell .story-scene.is-current .agent-rescue-ring { animation: agentRing 900ms cubic-bezier(.16,1,.3,1) both; }
.museum-shell .story-scene.is-current .museum-project-cell { animation: agentCellIn 500ms cubic-bezier(.16,1,.3,1) both; }
.museum-shell .story-scene.is-current .museum-project-cell:nth-child(2n) { animation-delay: 80ms; }
.museum-shell .story-scene.is-current .museum-project-cell:nth-child(3n) { animation-delay: 150ms; }
.museum-shell .story-scene.is-current .museum-persona-card { animation: agentStamp 720ms cubic-bezier(.16,1,.3,1) both; }
.museum-shell .story-scene.is-current .museum-cover-cta { animation: agentCtaIn 550ms 240ms cubic-bezier(.16,1,.3,1) both; }
.museum-shell .story-scene.is-current .museum-page-cue .chev { animation: agentChev 1.6s ease-in-out infinite; }
@keyframes agentTitleIn { from { opacity: 0; transform: translateY(18px) rotate(-3deg) scale(.95); } to { opacity: 1; transform: translateY(0) rotate(0) scale(1); } }
@keyframes agentHeadlineIn { from { opacity: 0; transform: translateY(12px) scale(.97); } to { opacity: 1; transform: translateY(0) scale(1); } }
@keyframes agentArtIn { from { opacity: 0; transform: translateY(35px) rotate(-5deg) scale(.92); } }
@keyframes agentFloat { from { transform: translateY(0) rotate(-1deg); } to { transform: translateY(-8px) rotate(1deg); } }
@keyframes agentNumberIn { from { opacity: 0; transform: translateX(-18px) rotate(-7deg) scale(.9); } }
@keyframes agentCardIn { from { opacity: 0; transform: translateY(25px) rotate(2deg) scale(.96); } }
@keyframes agentMarkDrift { from { transform: translate3d(0,0,0) rotate(12deg); } to { transform: translate3d(10px,-14px,0) rotate(22deg); } }
@keyframes agentGrowY { from { opacity: .2; transform: scaleY(0); } to { opacity: 1; transform: scaleY(1); } }
@keyframes agentGrowX { from { opacity: .2; transform: scaleX(0); } to { opacity: 1; transform: scaleX(1); } }
@keyframes agentPop { from { opacity: 0; transform: scale(.4) rotate(-20deg); } to { opacity: 1; transform: scale(1) rotate(0); } }
@keyframes agentDash { to { stroke-dashoffset: -140; } }
@keyframes agentRing { from { opacity: .2; stroke-dashoffset: 276; } to { opacity: 1; stroke-dashoffset: 0; } }
@keyframes agentCellIn { from { opacity: 0; transform: translateY(18px) rotate(-4deg) scale(.92); } }
@keyframes agentStamp { from { opacity: 0; transform: translateY(-25px) rotate(-6deg) scale(1.08); } to { opacity: 1; transform: translateY(0) rotate(-1deg) scale(1); } }
@keyframes agentCtaIn { from { opacity: 0; transform: translateY(14px) scale(.95); } }
@keyframes agentChev { 0%,100% { transform: translateY(-1px); } 50% { transform: translateY(4px); } }
/* Dialogs and notifications */
.museum-modal-backdrop { position: fixed; inset: 0; z-index: 90; background: rgba(23,38,74,.5); display: flex; align-items: center; justify-content: center; padding: 18px; }
.museum-sheet { width: 100%; max-width: 480px; max-height: min(86dvh,720px); overflow-y: auto; background: #fffaf0; color: #17264a; border-radius: 22px; padding: 20px; border: 2px solid #17264a; box-shadow: 8px 9px 0 rgba(23,38,74,.35); }
.museum-sheet-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; margin-bottom: 12px; }
.museum-sheet-title { margin: 0; font-size: 19px; font-weight: 950; color: #17264a; }
.museum-sheet-sub { margin: 4px 0 0; font-size: 12.5px; color: #52617a; line-height: 1.5; }
.museum-sheet-close { border: 1.5px solid #17264a; background: #f6c84c; color: #17264a; width: 36px; height: 36px; border-radius: 50%; font-size: 17px; flex-shrink: 0; }
.museum-sheet .story-override-editor { margin: 0; padding: 0; background: transparent; border: 0; max-width: none; color: #17264a; }
.museum-sheet textarea { width: 100%; margin: 6px 0 8px; padding: 10px 12px; border-radius: 12px; font-size: 14px; line-height: 1.6; border: 1.5px solid #17264a; background: #fff; color: #17264a; }
.museum-sheet .story-override-meta { display: flex; justify-content: space-between; gap: 8px; flex-wrap: wrap; margin-bottom: 12px; font-size: 11.5px; color: #52617a; }
.museum-sheet .button-row { display: flex; flex-wrap: wrap; gap: 8px; }
.museum-label-tag { position: relative; background: #fff; border: 1.5px solid #17264a; border-radius: 14px; padding: 13px; margin-bottom: 10px; }
.museum-label-tag h4 { margin: 0 0 5px; font-size: 12px; color: #d64248; }
.museum-label-tag p { margin: 0; font-size: 12.5px; line-height: 1.65; color: #17264a; overflow-wrap: anywhere; }
.museum-shell .story-notice-strip { position: fixed; left: 50%; top: calc(50px + env(safe-area-inset-top,0px)); transform: translateX(-50%) rotate(-1deg); z-index: 45; padding: 5px 12px; border-radius: 999px; font-size: 11px; font-weight: 900; background: #f6c84c; color: #17264a; border: 1.5px solid #17264a; box-shadow: 3px 3px 0 #17264a; max-width: calc(100vw - 28px); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; pointer-events: none; }
.museum-shell .story-alert { position: fixed; left: 16px; right: 16px; top: 56px; z-index: 115; max-width: 520px; margin: 0 auto; background: #fff3f0; color: #7f1d1d; border: 1.5px solid #7f1d1d; border-radius: 14px; padding: 10px 12px; font-size: 12.5px; }
.museum-shell .story-alert pre { white-space: pre-wrap; word-break: break-word; margin: 6px 0 0; font-size: 11px; }
.museum-shell .museum-sheet .field-label { display: block; font-weight: 800; font-size: 13px; color: #17264a; }
.museum-shell .museum-sheet .btn { min-height: 40px; padding: 7px 14px; border-radius: 999px; font-size: 13px; cursor: pointer; }
.museum-shell .museum-sheet .btn-primary { background: #f25c54; color: #fffaf0; border: 1.5px solid #17264a; }
.museum-shell .museum-sheet .btn-ghost { background: #fffaf0; color: #17264a; border: 1.5px solid #17264a; }
/* Offline export */
.museum-offline { width: 100%; height: 100dvh; background: #dfeae1; }
.museum-offline .story-scroll { height: 100dvh; }
.museum-offline .story-scene { height: 100dvh; min-height: 100dvh; flex: none; }
.museum-offline-demo-note, .museum-demo-notice { position: fixed; left: 50%; bottom: 8px; transform: translateX(-50%); z-index: 80; width: fit-content; max-width: calc(100vw - 32px); margin: 0; padding: 4px 12px; border-radius: 999px; font-size: 10px; color: #17264a; background: #fffaf0; border: 1px solid #17264a; text-align: center; pointer-events: none; }
.museum-offline-top { position: fixed; top: 10px; right: 12px; z-index: 70; display: flex; gap: 8px; align-items: center; }
.museum-offline-alt { margin-top: 4px; display: flex; flex-wrap: wrap; gap: 5px; }
.museum-offline-alt span { font-size: 10px; color: #17264a; border: 1px solid #17264a; background: #fffaf0; border-radius: 999px; padding: 3px 8px; }
/* Responsive */
@media (max-width: 1240px) {
  .museum-hall { grid-template-columns: 184px minmax(0,auto) 218px; gap: 20px; padding: 18px 20px; }
  .museum-brand-title { font-size: 16px; }
  .museum-panel-card { padding: 16px 14px; }
}
@media (max-width: 1099px) {
  .museum-hall { display: block; padding: 0; background: #dfeae1; }
  .museum-side-nav, .museum-side-panel { display: none; }
  .museum-stage-frame { width: 100%; height: 100%; transform: none; }
  .museum-stage-viewport { width: 100vw; max-width: none; height: 100dvh; aspect-ratio: auto; border-radius: 0; border: 0; box-shadow: none; }
  .museum-shell .story-scene { padding-top: calc(70px + env(safe-area-inset-top,0px)); padding-bottom: calc(16px + env(safe-area-inset-bottom,0px)); }
  .museum-floating-bar { background: transparent; }
}
@media (min-width: 1100px) {
  .museum-floating-bar { left: auto; right: 0; top: 8px; padding: 0 16px 0 0; }
  .museum-floating-bar .museum-mini-brand { display: none; }
}
@media (max-width: 560px) {
  .museum-mini-brand { display: none; }
  .museum-floating-actions { width: 100%; justify-content: flex-end; }
  .museum-shell .story-scene { padding-left: 22px; padding-right: 25px; }
  .museum-pill-btn, .museum-catalog > summary { min-height: 40px; padding: 5px 9px; font-size: 10px; }
  .museum-progress-rail { right: 3px; }
  .museum-rail-dot { width: 28px; height: 28px; }
  .museum-cover-note { display: none; }
  .museum-persona-card { bottom: 116px; }
  .museum-persona-title { width: 59%; }
  .museum-persona-medal-img.museum-art-img { width: 58%; right: -10%; }
}
@media (max-height: 700px) {
  .museum-shell .story-scene { padding-top: calc(58px + env(safe-area-inset-top,0px)); padding-bottom: 10px; }
  .museum-exhibit-title { font-size: clamp(27px, 7.5cqw, 42px); }
  .museum-shell .story-headline.museum-headline { margin-top: 6px; font-size: clamp(14px, 3.5cqw, 19px); }
  .museum-bigstat-main strong { font-size: clamp(35px, 11cqw, 62px); }
  .museum-layout-ritual .museum-art-wrap, .museum-layout-ordinary-day .museum-art-wrap, .museum-layout-keep-release .museum-art-wrap { opacity: .55; }
  .museum-viz-card { padding: 9px 11px; }
  .museum-layout-ritual .museum-viz-card { height: 180px; }
  .museum-layout-ritual .museum-bars12 { height: 108px; }
  .museum-layout-ordinary-day .museum-viz-card { height: 194px; }
  .museum-layout-ordinary-day .museum-day-svg { height: 142px; }
  .museum-layout-rescue .museum-viz-card { height: 142px; }
  .museum-layout-keep-release .museum-viz-card { height: 190px; }
  .museum-bars12 { height: 76px; }
  .museum-delegation-tiles { margin-top: 7px; }
  .museum-persona-card { top: 25%; bottom: 100px; }
  .museum-persona-title { margin-top: 8px; }
  .museum-persona-medal-img.museum-art-img { opacity: .72; }
}
@media (max-height: 500px) and (orientation: landscape) {
  .museum-shell .story-scene { padding-top: 54px; }
  .museum-art-wrap { opacity: .35; }
  .museum-exhibit-title { font-size: 30px; }
  .museum-shell .story-headline.museum-headline { font-size: 15px; }
  .museum-bigstat-main strong { font-size: 40px; }
}
@media (prefers-reduced-motion: reduce) {
  .museum-shell .story-scroll { scroll-behavior: auto !important; }
  .museum-shell *, .museum-shell *::before, .museum-shell *::after { animation: none !important; transition: none !important; }
}
`;
