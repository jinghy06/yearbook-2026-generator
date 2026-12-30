import { describe, expect, it } from 'vitest';
import { createEmptyYearbook } from '../src/data/empty';
import { createFictionalSampleYearbook } from '../src/data/sample';
import { isSafeStoryPhotoSrc } from '../src/lib/import';
import { buildStoryScenes } from '../src/lib/story';
import { renderStoryHtml } from '../src/lib/storyExport';
import { STORY_VISUALS } from '../src/lib/storyVisuals';
import { STORY_LAYOUT_BY_SCENE_KEY } from '../src/components/story/storyEditorial';
import { STORY_SCENE_KEYS, type StorySceneKey } from '../src/types/yearbook';

interface HtmlElementNode {
  kind: 'element';
  tag: string;
  attrs: Record<string, string>;
  children: HtmlNode[];
}

interface HtmlTextNode {
  kind: 'text';
  value: string;
}

type HtmlNode = HtmlElementNode | HtmlTextNode;

const VOID_TAGS = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr',
]);

function decodeEntities(value: string): string {
  return value
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&');
}

function parseHtmlDocument(html: string): HtmlElementNode {
  const root: HtmlElementNode = { kind: 'element', tag: '#root', attrs: {}, children: [] };
  const stack: HtmlElementNode[] = [root];
  const tokenRe = /<!--[\s\S]*?-->|<![^>]*>|<\/[^>]+>|<[A-Za-z][^>]*>|[^<]+/g;
  let consumed = 0;

  for (const match of html.matchAll(tokenRe)) {
    const token = match[0];
    expect((match.index ?? 0), 'HTML parser must not skip unparsed markup').toBe(consumed);
    consumed = (match.index ?? 0) + token.length;
    if (token.startsWith('<!--') || token.startsWith('<!')) continue;

    if (token.startsWith('</')) {
      const closeTag = token.slice(2, -1).trim().toLowerCase();
      const top = stack[stack.length - 1];
      expect(top.tag, `unexpected closing </${closeTag}>`).toBe(closeTag);
      stack.pop();
      continue;
    }

    if (token.startsWith('<')) {
      const body = token.slice(1, -1).replace(/\/\s*$/, '').trim();
      const nameMatch = body.match(/^([A-Za-z0-9-]+)/);
      expect(nameMatch, `invalid start tag: ${token}`).not.toBeNull();
      const tag = nameMatch![1].toLowerCase();
      const attrSource = body.slice(nameMatch![0].length);
      const attrs: Record<string, string> = {};
      const attrRe = /([A-Za-z_:][A-Za-z0-9_:\-.]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
      for (const attrMatch of attrSource.matchAll(attrRe)) {
        const key = attrMatch[1].toLowerCase();
        attrs[key] = decodeEntities(attrMatch[2] ?? attrMatch[3] ?? attrMatch[4] ?? '');
      }
      const el: HtmlElementNode = { kind: 'element', tag, attrs, children: [] };
      stack[stack.length - 1].children.push(el);
      const selfClosing = /\/\s*>$/.test(token);
      if (!VOID_TAGS.has(tag) && !selfClosing) stack.push(el);
      continue;
    }

    stack[stack.length - 1].children.push({ kind: 'text', value: decodeEntities(token) });
  }

  expect(consumed).toBe(html.length);
  expect(stack.map((n) => n.tag), 'unclosed non-void tags').toEqual(['#root']);
  return root;
}

function elementChildren(node: HtmlElementNode): HtmlElementNode[] {
  return node.children.filter((n): n is HtmlElementNode => n.kind === 'element');
}

function descendants(node: HtmlElementNode, pred?: (el: HtmlElementNode) => boolean): HtmlElementNode[] {
  const out: HtmlElementNode[] = [];
  for (const child of elementChildren(node)) {
    if (!pred || pred(child)) out.push(child);
    out.push(...descendants(child, pred));
  }
  return out;
}

function hasClass(el: HtmlElementNode, className: string): boolean {
  return (el.attrs.class ?? '').split(/\s+/).includes(className);
}

function byTagAndClass(node: HtmlElementNode, tag: string, className: string): HtmlElementNode[] {
  return descendants(node, (el) => el.tag === tag && hasClass(el, className));
}

function byClass(node: HtmlElementNode, className: string): HtmlElementNode[] {
  return descendants(node, (el) => hasClass(el, className));
}

function textContent(node: HtmlNode): string {
  if (node.kind === 'text') return node.value;
  return node.children.map(textContent).join('');
}

function getSectionsFromTree(root: HtmlElementNode): HtmlElementNode[] {
  return descendants(root, (el) => el.tag === 'section' && hasClass(el, 'story-scene'));
}

function getSections(html: string): HtmlElementNode[] {
  const sections = getSectionsFromTree(parseHtmlDocument(html));
  expect(sections).toHaveLength(12);
  return sections;
}

function getMainFigure(section: HtmlElementNode): HtmlElementNode {
  const figures = byTagAndClass(section, 'figure', 'story-photo-figure');
  expect(figures.length, `${section.attrs['data-scene-key']} main figure`).toBeGreaterThanOrEqual(1);
  return figures[0];
}

function decodeBase64Payload(dataUri: string): Uint8Array {
  const base64 = dataUri.slice(dataUri.indexOf(',') + 1);
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function expectWebpDataUri(src: string | undefined) {
  expect(src, 'expected a data:image/webp base64 URI').toBeTruthy();
  expect(src).toMatch(/^data:image\/webp;base64,[A-Za-z0-9+/]+={0,2}$/);
  const bytes = decodeBase64Payload(src!);
  expect(bytes.length).toBeGreaterThan(512);
  expect(String.fromCharCode(...bytes.slice(0, 4))).toBe('RIFF');
  expect(String.fromCharCode(...bytes.slice(8, 12))).toBe('WEBP');
  expect(isSafeStoryPhotoSrc(src)).toBe(false);
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function getMediaScope(css: string, query: string): string {
  const re = new RegExp(`@media\\s*\\(?\\s*${escapeRegExp(query)}\\s*\\)?\\s*\\{`, 'g');
  const parts: string[] = [];
  for (const match of css.matchAll(re)) {
    const open = (match.index ?? 0) + match[0].length - 1;
    let depth = 0;
    for (let i = open; i < css.length; i += 1) {
      if (css[i] === '{') depth += 1;
      if (css[i] === '}') {
        depth -= 1;
        if (depth === 0) {
          parts.push(css.slice(open + 1, i));
          break;
        }
      }
    }
  }
  expect(parts.length, `missing @media ${query}`).toBeGreaterThan(0);
  return parts.join('\n');
}

function getBaseScope(css: string): string {
  let out = '';
  let i = 0;
  while (i < css.length) {
    if (css.slice(i).match(/^@(media|keyframes)\b/)) {
      const open = css.indexOf('{', i);
      let depth = 0;
      for (let j = open; j < css.length; j += 1) {
        if (css[j] === '{') depth += 1;
        if (css[j] === '}') {
          depth -= 1;
          if (depth === 0) { i = j + 1; break; }
        }
      }
      continue;
    }
    out += css[i];
    i += 1;
  }
  return out;
}

function getRuleDecls(scopeCss: string, selector: string): Record<string, string> {
  const re = new RegExp(`(?:^|\\n)\\s*${escapeRegExp(selector)}\\s*\\{([^}]*)\\}`, 'g');
  const matches = [...scopeCss.matchAll(re)];
  expect(matches.length, `missing CSS rule ${selector}`).toBeGreaterThan(0);
  const decls: Record<string, string> = {};
  for (const match of matches) {
    for (const raw of match[1].split(';')) {
      const colon = raw.indexOf(':');
      if (colon > 0) decls[raw.slice(0, colon).trim()] = raw.slice(colon + 1).trim();
    }
  }
  return decls;
}

function expectNoScriptsOrExternalResources(root: HtmlElementNode, html: string) {
  expect(descendants(root, (el) => el.tag === 'script')).toHaveLength(0);
  for (const tag of ['link', 'iframe', 'object', 'form', 'embed']) {
    expect(descendants(root, (el) => el.tag === tag), `forbidden <${tag}>`).toHaveLength(0);
  }
  for (const el of descendants(root)) {
    for (const [key, value] of Object.entries(el.attrs)) {
      expect(key.startsWith('on'), `inline event handler ${key}`).toBe(false);
      expect(value).not.toMatch(/https?:\/\//i);
      expect(value).not.toMatch(/javascript:/i);
    }
  }
  expect(html).not.toMatch(/https?:\/\//i);
  expect(html).not.toMatch(/@import|url\s*\(\s*['"]?https?:/i);
}

function expectDefaultMainVisual(section: HtmlElementNode, key: StorySceneKey, isDemo: boolean) {
  const visual = STORY_VISUALS[key];
  const figure = getMainFigure(section);
  const pictures = descendants(figure, (el) => el.tag === 'picture');
  expect(pictures.length, `${key} default picture`).toBeGreaterThanOrEqual(1);
  const picture = pictures.find((p) =>
    elementChildren(p).some((el) => el.tag === 'img' && el.attrs.alt === visual.alt),
  ) ?? pictures[0];
  const source = elementChildren(picture).find((el) => el.tag === 'source');
  const img = elementChildren(picture).find((el) => el.tag === 'img');
  expect(source, `${key} responsive source`).toBeTruthy();
  expect(source?.attrs.media).toBe('(max-width: 760px)');
  expectWebpDataUri(source?.attrs.srcset);
  expect(img).toBeTruthy();
  expectWebpDataUri(img?.attrs.src);
  expect(Number(img?.attrs.width)).toBeGreaterThan(0);
  expect(Number(img?.attrs.height)).toBeGreaterThan(0);
  expect(img?.attrs.alt).toBe(visual.alt);
  expect(img?.attrs.decoding).toBe('async');

  const badges = byClass(figure, 'story-visual-badge').map(textContent);
  expect(badges, `${key} visual badge`).toContain(isDemo ? '示例配图' : '意象图');
  expect(badges.join(' ')).not.toContain('本人照片');
  expect(byClass(figure, 'story-user-badge')).toHaveLength(0);
}

describe('renderStoryHtml standalone editorial HTML', () => {
  it('renders a real parsed 12-screen image-led document with CSP, no scripts and no external URLs', () => {
    const data = createFictionalSampleYearbook();
    const html = renderStoryHtml({ data, audience: 'self' });
    const root = parseHtmlDocument(html);

    expect(html).toMatch(/^<!doctype html>/i);
    const htmlEl = descendants(root, (el) => el.tag === 'html')[0];
    expect(htmlEl.attrs.lang).toBe('zh-CN');
    expect(descendants(root, (el) => el.tag === 'meta' && el.attrs.name === 'viewport')).toHaveLength(1);
    const csp = descendants(root, (el) => el.tag === 'meta' && el.attrs['http-equiv'] === 'Content-Security-Policy')[0];
    expect(csp?.attrs.content).toContain("default-src 'none'");
    expect(csp?.attrs.content).toContain('img-src data:');
    expect(csp?.attrs.content).not.toContain('script-src');

    expectNoScriptsOrExternalResources(root, html);
    expect(html).toContain('scroll-snap-type');
    expect(html).toContain('scroll-snap-align');
    expect(html).toContain('prefers-reduced-motion');

    const sections = getSectionsFromTree(root);
    expect(sections).toHaveLength(12);
    STORY_SCENE_KEYS.forEach((key, index) => {
      expect(sections[index].attrs['data-scene-key']).toBe(key);
      expect(sections[index].attrs.id).toBe(`scene-${String(index + 1).padStart(2, '0')}`);
      expect(sections[index].attrs['aria-label']).toContain(`0${index + 1}`.slice(-2));
    });
    expect(textContent(sections[0])).toContain('封面');
    expect(textContent(sections[11])).toContain('署名');

    const allImgs = descendants(root, (el) => el.tag === 'img');
    expect(allImgs.length).toBeGreaterThanOrEqual(12);
    for (const img of allImgs) {
      expect(img.attrs.src.startsWith('data:image/')).toBe(true);
      expect(isSafeStoryPhotoSrc(img.attrs.src) || /^data:image\/webp;base64,/.test(img.attrs.src)).toBe(true);
    }
    for (const source of descendants(root, (el) => el.tag === 'source')) {
      expectWebpDataUri(source.attrs.srcset);
    }
  });

  it('embeds 12 distinct local WebP desktop visuals plus mobile variants and explicit dimensions on every screen', () => {
    const html = renderStoryHtml({ data: createFictionalSampleYearbook(), audience: 'self' });
    const sections = getSections(html);
    const desktopUris: string[] = [];
    const mobileUris: string[] = [];

    STORY_SCENE_KEYS.forEach((key, index) => {
      expectDefaultMainVisual(sections[index], key, true);
      const figure = getMainFigure(sections[index]);
      const picture = descendants(figure, (el) => el.tag === 'picture')[0];
      const source = elementChildren(picture).find((el) => el.tag === 'source')!;
      const img = elementChildren(picture).find((el) => el.tag === 'img')!;
      desktopUris.push(img.attrs.src);
      mobileUris.push(source.attrs.srcset);
    });

    expect(new Set(desktopUris).size).toBe(12);
    expect(new Set(mobileUris).size).toBe(12);
    const desktopTotal = desktopUris.reduce((sum, uri) => sum + decodeBase64Payload(uri).byteLength, 0);
    const mobileTotal = mobileUris.reduce((sum, uri) => sum + decodeBase64Payload(uri).byteLength, 0);
    expect(mobileTotal).toBeLessThan(desktopTotal);
  });

  it('matches all 12 React editorial layout classes and signature DOM structures without nested sections', () => {
    const data = createFictionalSampleYearbook();
    data.storyPhotos = [
      { id: 'c1', src: 'data:image/png;base64,iVBORw0KGgo=', sceneId: 'cover' },
      { id: 'm1', src: 'data:image/png;base64,AAAA', sceneId: 'memory' },
    ];
    const html = renderStoryHtml({ data, audience: 'self' });
    const root = parseHtmlDocument(html);
    const sections = getSectionsFromTree(root);

    STORY_SCENE_KEYS.forEach((key, index) => {
      const layout = STORY_LAYOUT_BY_SCENE_KEY[key];
      expect(hasClass(sections[index], `story-layout-${layout}`)).toBe(true);
      expect(descendants(sections[index], (el) => el.tag === 'section')).toHaveLength(0);
    });

    for (const index of [0, 3]) {
      const section = sections[index];
      expect(hasClass(section, 'story-scene-dark')).toBe(true);
      const firstEl = elementChildren(section)[0];
      expect(firstEl.tag).toBe('figure');
      expect(hasClass(firstEl, 'story-cover-stage')).toBe(true);
      const inner = elementChildren(section).find((el) => hasClass(el, 'story-scene-inner'));
      expect(section.children.indexOf(firstEl)).toBeLessThan(section.children.indexOf(inner!));
    }

    const ticketFigure = getMainFigure(sections[1]);
    const stage = byClass(ticketFigure, 'story-figure-stage')[0];
    const ticket = byClass(ticketFigure, 'story-ticket-stub')[0];
    expect(stage).toBeTruthy();
    expect(descendants(stage).includes(ticket)).toBe(true);
    expect(byTagAndClass(ticketFigure, 'figcaption', 'story-visual-caption').length).toBe(1);

    expect(byClass(sections[4], 'story-triptych-pane')).toHaveLength(3);
    expect(byClass(sections[5], 'story-city-group')).toHaveLength(1);
    expect(byClass(sections[5], 'story-route-map').length).toBeGreaterThanOrEqual(1);
    expect(descendants(sections[5], (el) => el.tag === 'svg').length).toBeGreaterThanOrEqual(1);
    expect(byClass(sections[6], 'story-object-stage')).toHaveLength(1);
    expect(byClass(sections[7], 'story-weave-frame')).toHaveLength(1);
    expect(byClass(sections[8], 'story-compare-pane')).toHaveLength(2);
    expect(byClass(sections[9], 'story-project-tags')).toHaveLength(1);
    expect(byClass(sections[10], 'story-polaroid-frame')).toHaveLength(1);

    const thumbs = byClass(sections[11], 'story-wall-thumb');
    expect(thumbs).toHaveLength(11);
    for (const thumb of thumbs) {
      expect(thumb.attrs.src.startsWith('data:image/')).toBe(true);
      expect(thumb.attrs.loading).toBe('lazy');
      expect(thumb.attrs['aria-hidden']).toBe('true');
    }
    expect(textContent(sections[11])).toContain('含本人照片与示例配图');
  });

  it('labels non-demo default visuals as 意象图 and keeps user-photo overrides exclusive to their main figures', () => {
    const realUser = createEmptyYearbook(2026);
    realUser.isFictionalDemo = false;
    const realSections = getSections(renderStoryHtml({ data: realUser, audience: 'self' }));
    realSections.forEach((section, index) => {
      expectDefaultMainVisual(section, STORY_SCENE_KEYS[index], false);
    });

    const data = createFictionalSampleYearbook();
    const coverPng = 'data:image/png;base64,iVBORw0KGgo=';
    const footJpeg = 'data:image/jpeg;base64,/9j/4AAQ';
    const memoryPng = 'data:image/png;base64,iVBORw0KGgoAAA';
    data.storyPhotos = [
      { id: 'p1', src: coverPng, sceneId: 'cover', caption: '我家窗台 <晴天>' },
      { id: 'p2', src: footJpeg, sceneId: 'footprint' },
      { id: 'p3', src: memoryPng, sceneId: 'memory' },
    ];
    const html = renderStoryHtml({ data, audience: 'self' });
    const sections = getSections(html);
    const expectedUser: Partial<Record<StorySceneKey, string>> = {
      cover: coverPng,
      footprint: footJpeg,
      memory: memoryPng,
    };

    STORY_SCENE_KEYS.forEach((key, index) => {
      const figure = getMainFigure(sections[index]);
      const userSrc = expectedUser[key];
      if (userSrc) {
        const directImgs = descendants(figure, (el) => el.tag === 'img' && el.attrs.src === userSrc);
        expect(directImgs.length).toBeGreaterThanOrEqual(1);
        expect(descendants(figure, (el) => el.tag === 'picture')).toHaveLength(0);
        expect(byClass(figure, 'story-user-badge').map(textContent)).toContain('本人照片');
        expect(byClass(figure, 'story-visual-badge')).toHaveLength(0);
        expect(textContent(figure)).not.toContain('示例配图');
      } else {
        expectDefaultMainVisual(sections[index], key, true);
        expect(textContent(figure)).not.toContain('我家窗台');
      }
    });
    expect(textContent(sections[0])).toContain('我家窗台 <晴天>');
    expect(textContent(sections[0])).not.toContain('<img');

    const coverMainImg = descendants(getMainFigure(sections[0]), (el) => el.tag === 'img')[0];
    expect(coverMainImg.attrs.loading).toBe('eager');
    expect(coverMainImg.attrs.fetchpriority).toBe('high');
    for (const section of sections.slice(1)) {
      for (const img of descendants(section, (el) => el.tag === 'img')) {
        expect(img.attrs.loading).toBe('lazy');
        expect(img.attrs.fetchpriority).not.toBe('high');
      }
    }
  });

  it('never feeds default WebP through photo validation and rejects user SVG/HTTP images back to safe defaults', () => {
    const data = createEmptyYearbook(2026);
    data.isFictionalDemo = false;
    const scenes = buildStoryScenes(data, 'self');
    scenes[0].photos = [
      { id: 'svg', src: 'data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9YWxlcnQoMSk+', sceneId: 'cover' },
      { id: 'http', src: 'https://evil.example/x.png', sceneId: 'cover' },
    ];
    scenes[1].photos = [
      { id: 'bad', src: 'data:image/svg+xml;base64,PHN2Zz4=', sceneId: 'beginning' },
      { id: 'good', src: 'data:image/png;base64,AAAA', sceneId: 'beginning', caption: '有效本地图' },
    ];
    const html = renderStoryHtml({ scenes, data, audience: 'self' });
    const root = parseHtmlDocument(html);
    const sections = getSectionsFromTree(root);

    expect(html).not.toContain('image/svg');
    expect(html).not.toContain('evil.example');
    expectWebpDataUri(descendants(getMainFigure(sections[0]), (el) => el.tag === 'img')[0].attrs.src);
    expect(descendants(getMainFigure(sections[0]), (el) => el.tag === 'picture').length).toBeGreaterThanOrEqual(1);
    const secondFigure = getMainFigure(sections[1]);
    expect(descendants(secondFigure, (el) => el.tag === 'img').some((img) => img.attrs.src === 'data:image/png;base64,AAAA')).toBe(true);
    expect(descendants(secondFigure, (el) => el.tag === 'picture')).toHaveLength(0);
    expect(textContent(secondFigure)).toContain('有效本地图');
    expect(textContent(secondFigure)).toContain('本人照片');
    expect(textContent(sections[0])).not.toContain('本人照片');

    scenes[1].photos[1].caption = '<script>alert(9)</script>';
    const withSafeCaption = renderStoryHtml({ scenes: [scenes[0], scenes[1], ...scenes.slice(2)], data, audience: 'self' });
    expect(textContent(parseHtmlDocument(withSafeCaption))).toContain('<script>alert(9)</script>');
    expect(descendants(parseHtmlDocument(withSafeCaption), (el) => el.tag === 'script')).toHaveLength(0);
  });

  it('syncs natural story copy, first-screen-only cue, clean headings and fictional 23:47/city moments', () => {
    const data = createFictionalSampleYearbook();
    const html = renderStoryHtml({ data, audience: 'self' });
    const sections = getSections(html);
    expect(textContent(sections[0])).toContain('你的2026，藏在一些小事里。');
    expect(textContent(sections[0])).toContain('上滑，慢慢翻');
    expect((html.match(/上滑，慢慢翻/g) ?? [])).toHaveLength(1);
    for (const section of sections.slice(1)) expect(textContent(section)).not.toContain('上滑');
    expect(html).not.toContain('NO.');
    expect(html).not.toContain('继续上滑');
    expect(html).not.toMatch(/>ready<|>degraded_cases<|>awaiting_input</);
    expect(textContent(parseHtmlDocument(html))).not.toMatch(/非刚需|明确批准|可验证|人类轮次|时刻口径/);
    expect(html).toContain('23:47');
    expect(html).toContain('今年，你去过3个城市。');
    expect(html).toContain('虚构演示');
    expect(sections[0].attrs['aria-label']).toContain('封面');
    expect(sections[11].attrs['aria-label']).toContain('署名');

    const publicHtml = renderStoryHtml({ data, audience: 'public' });
    expect(publicHtml).not.toContain('23:47');
    expect(publicHtml).not.toContain('上海');
    expect(publicHtml).not.toContain('杭州');
    expect(publicHtml).not.toContain('苏州');
    expect(publicHtml).toContain('虚构');
  });

  it('escapes all scene free text and only emits validated png/jpeg user photo URLs', () => {
    const data = createEmptyYearbook(2026);
    data.storyPhotos = [
      { id: 'ok', src: 'data:image/jpeg;base64,/9j/AAAA', caption: '窗边 <script>alert(1)</script>', sceneId: 'cover' },
      { id: 'bad-http', src: 'https://evil.example/a.png', sceneId: 'cover' },
      { id: 'bad-svg', src: 'data:image/svg+xml;base64,PHN2Zz4=', sceneId: 'cover' },
    ];
    data.storyOverrides = [
      { sceneId: 'cover', text: '</style><img src=x onerror=alert(1)> "封面"' },
    ];
    const scenes = buildStoryScenes(data, 'self');
    scenes[1].lines.push('<script>alert(2)</script>');
    const html = renderStoryHtml({ scenes, data, audience: 'self' });
    const root = parseHtmlDocument(html);

    expectNoScriptsOrExternalResources(root, html);
    expect(html).not.toContain('</style><img');
    const text = textContent(root);
    expect(text).toContain('<img src=x onerror=alert(1)>');
    expect(text).toContain('<script>alert(1)</script>');
    const allImgs = descendants(root, (el) => el.tag === 'img');
    expect(allImgs.some((img) => img.attrs.src === 'data:image/jpeg;base64,/9j/AAAA')).toBe(true);
    expect(html).not.toContain('evil.example');
    expect(html).not.toContain('image/svg');
  });

  it('strips user photos, captions and private text from public HTML while keeping default visuals on all 12 screens', () => {
    const data = createFictionalSampleYearbook();
    data.storyPhotos = [{ id: 'p', src: 'data:image/png;base64,AAAA', caption: 'PUBLIC_PHOTO_CAPTION' }];
    data.storyOverrides = [{ sceneId: 'cover', text: 'PUBLIC_OVERRIDE_CANARY' }];
    const scenes = buildStoryScenes(data, 'self');
    const html = renderStoryHtml({ scenes, data, audience: 'public' });
    const sections = getSections(html);

    expect(html).not.toContain('data:image/png;base64,AAAA');
    expect(html).not.toContain('PUBLIC_PHOTO_CAPTION');
    expect(html).not.toContain('PUBLIC_OVERRIDE_CANARY');
    expect(html).not.toContain('把窗台上的旧杯子挪到了书桌右手边');
    expect(html).not.toContain('本人照片');
    STORY_SCENE_KEYS.forEach((key, index) => {
      expectDefaultMainVisual(sections[index], key, true);
    });
  });

  it('keeps user photo privacy by audience: trusted allows image without private caption, public uses defaults', () => {
    const data = createFictionalSampleYearbook();
    data.storyPhotos = [{ id: 'p', src: 'data:image/jpeg;base64,/9j/AAAA', sceneId: 'cover', caption: 'PRIVATE_CAPTION_CANARY' }];
    const trusted = renderStoryHtml({ data, audience: 'trusted' });
    expect(trusted).toContain('data:image/jpeg;base64,/9j/AAAA');
    expect(trusted).not.toContain('PRIVATE_CAPTION_CANARY');
    expect(trusted).toContain('本人照片');

    const publicHtml = renderStoryHtml(data, 'public');
    expect(publicHtml).not.toContain('data:image/jpeg;base64,/9j/AAAA');
    expect(publicHtml).not.toContain('本人照片');
    getSections(publicHtml).forEach((section, i) => expectDefaultMainVisual(section, STORY_SCENE_KEYS[i], true));
  });

  it('also accepts (data, audience) and (scenes, audience) call forms', () => {
    const data = createFictionalSampleYearbook();
    const byData = renderStoryHtml(data, 'public');
    expect(getSections(byData)).toHaveLength(12);
    expect(byData).not.toContain('把窗台上的旧杯子挪到了书桌右手边');

    const scenes = buildStoryScenes(data, 'self');
    const byScenes = renderStoryHtml(scenes);
    expect(getSections(byScenes)).toHaveLength(12);
  });

  it('rejects non-self scenes-only calls in array and options forms and rebuilds data paths safely', () => {
    const data = createFictionalSampleYearbook();
    data.storyOverrides = [{ sceneId: 'cover', text: 'PRIVATE_OVERRIDE 23:59' }];
    data.memories.push({
      id: 'private-canary', month: 12, dateText: '2026-12-20', datePrecision: 'exact',
      text: 'PRIVATE_MEMORY 23:59', linkedIds: [], visibility: 'self',
      allowEvidenceLink: true, bystanderConsent: true,
    });
    const selfScenes = buildStoryScenes(data, 'self');
    expect(JSON.stringify(selfScenes)).toContain('PRIVATE_OVERRIDE');

    for (const audience of ['public', 'trusted'] as const) {
      expect(() => renderStoryHtml(selfScenes, audience)).toThrow(/data|原始数据|受众/);
      expect(() => renderStoryHtml({ scenes: selfScenes, audience })).toThrow(/data|原始数据|受众/);
    }

    const dataOutputs = [
      renderStoryHtml(data, 'public'),
      renderStoryHtml({ data, audience: 'public' }),
      renderStoryHtml({ scenes: selfScenes, data, audience: 'public' }),
      renderStoryHtml({ scenes: selfScenes, data, audience: 'trusted' }),
    ];
    for (const html of dataOutputs) {
      expect(getSections(html)).toHaveLength(12);
      expect(html).not.toContain('PRIVATE_OVERRIDE');
      expect(html).not.toContain('PRIVATE_MEMORY');
      expect(html).not.toContain('23:59');
    }
  });

  it('validates scenes-only calls for exactly 12 scenes in the fixed id/number order', () => {
    const data = createFictionalSampleYearbook();
    const selfScenes = buildStoryScenes(data, 'self');

    expect(() => renderStoryHtml([], 'self')).toThrow(/12/);
    expect(() => renderStoryHtml({ scenes: [], audience: 'self' })).toThrow(/12/);
    expect(() => renderStoryHtml(selfScenes.slice(0, 11))).toThrow(/12/);
    expect(() => renderStoryHtml({ scenes: [...selfScenes, { ...selfScenes[0] }] })).toThrow(/12/);

    const swapped = [...selfScenes];
    [swapped[0], swapped[1]] = [swapped[1], swapped[0]];
    expect(() => renderStoryHtml(swapped)).toThrow(/12|顺序|id|number/);

    const wrongNumber = selfScenes.map((s, i) => (i === 2 ? { ...s, number: 9 } : s));
    expect(() => renderStoryHtml(wrongNumber)).toThrow(/12|顺序|id|number/);

    const wrongId = selfScenes.map((s, i) => (i === 0 ? { ...s, id: 'night' as const } : s));
    expect(() => renderStoryHtml({ scenes: wrongId })).toThrow(/12|顺序|id|number/);

    expect(getSections(renderStoryHtml({ scenes: selfScenes, data, audience: 'self' }))).toHaveLength(12);
  });

  it('preserves 760px responsive layout semantics and reduced-motion rules in parsed CSS', () => {
    const html = renderStoryHtml(createFictionalSampleYearbook());
    const root = parseHtmlDocument(html);
    const styleEl = descendants(root, (el) => el.tag === 'style')[0];
    const css = textContent(styleEl);
    expect(css).not.toContain('719px');
    expect(css).not.toContain('@import');

    const baseCss = getBaseScope(css);
    expect(getRuleDecls(baseCss, '.story-scene').overflow ?? '').not.toBe('hidden');
    expect(getRuleDecls(baseCss, '.story-picture').overflow ?? '').not.toBe('hidden');
    expect(getRuleDecls(baseCss, '.story-scene').position).toBe('relative');
    expect(getRuleDecls(baseCss, '.story-cover-stage').position).toBe('absolute');
    expect(getRuleDecls(baseCss, '.story-cover-stage > .story-figure-stage').position).toBe('absolute');
    expect(getRuleDecls(baseCss, '.story-visual-img')['object-fit']).toBe('cover');
    expect(getRuleDecls(baseCss, '.story-visual-img')['object-position']).toContain('--story-object-position');
    expect(getRuleDecls(baseCss, '.story-scene')['min-height']).toContain('100');

    const mobileCss = getMediaScope(css, 'max-width: 760px');
    expect(getRuleDecls(mobileCss, '.story-visual-img')['object-position']).toMatch(/^var\(--story-mobile-object-position,/);
    const mobileGrid = getRuleDecls(mobileCss, '.story-scene .story-layout-grid');
    expect(mobileGrid['grid-template-columns']).toBe('minmax(0, 1fr)');
    expect(getRuleDecls(mobileCss, '.story-layout-grid-object-stage .story-object-stage')['grid-column']).toBe('1');
    expect(getRuleDecls(mobileCss, '.story-layout-grid-object-stage .story-scene-body')['grid-column']).toBe('1');

    const reducedCss = getMediaScope(css, 'prefers-reduced-motion: reduce');
    expect(reducedCss).toContain('scroll-behavior: auto');
    expect(reducedCss).toContain('transition: none');
    expect(getRuleDecls(reducedCss, '.story-polaroid-frame, .story-ticket-stub, .story-triptych-detail-a, .story-triptych-detail-b').transform).toContain('none');

    for (const section of getSectionsFromTree(root)) {
      for (const source of descendants(section, (el) => el.tag === 'source')) {
        expect(source.attrs.media).toBe('(max-width: 760px)');
      }
    }
  });

  it('keeps outer document flow at exactly one viewport with 12 main scroll sections and a non-flow demo notice', () => {
    const data = createFictionalSampleYearbook();
    data.demoNotice = 'CUSTOM_SELF_DEMO_NOTICE';
    const html = renderStoryHtml({ data, audience: 'self' });
    const root = parseHtmlDocument(html);
    const body = descendants(root, (el) => el.tag === 'body')[0];
    const main = descendants(body, (el) => el.tag === 'main')[0];

    expect(main.attrs.class?.split(/\s+/)).toContain('story-scroll');
    const mainElementChildren = elementChildren(main);
    expect(mainElementChildren).toHaveLength(12);
    expect(mainElementChildren.every((el) => el.tag === 'section' && hasClass(el, 'story-scene'))).toBe(true);
    expect(body.children.filter((n) => n.kind === 'text' && n.value.trim()).length).toBe(0);

    const bodyElements = elementChildren(body);
    expect(bodyElements.filter((el) => el.tag === 'main')).toHaveLength(1);
    const notices = descendants(body, (el) => hasClass(el, 'demo-notice'));
    expect(notices).toHaveLength(1);
    expect(textContent(notices[0])).toContain('CUSTOM_SELF_DEMO_NOTICE');
    expect(notices[0].attrs['aria-label']).toBeTruthy();

    const css = textContent(descendants(root, (el) => el.tag === 'style')[0]);
    const baseCss = getBaseScope(css);
    const outerRule = getRuleDecls(baseCss, 'html, body');
    expect(outerRule.height).toBe('100dvh');
    expect(outerRule.overflow).toBe('hidden');
    const scrollRule = getRuleDecls(baseCss, '.story-scroll');
    expect(scrollRule.position).toBe('relative');
    expect(scrollRule.height).toBe('100dvh');
    expect(scrollRule['overflow-y']).toBe('auto');
    const noticeRule = getRuleDecls(baseCss, '.demo-notice');
    expect(noticeRule.position).toBe('fixed');
    expect(Number(noticeRule['z-index'])).toBeGreaterThanOrEqual(10);
    expect(noticeRule.background).toBeTruthy();
    expect(noticeRule.border).toBeTruthy();
    expect(noticeRule.transform ?? '').toBe('');
    for (const section of mainElementChildren) {
      expect(textContent(section)).toContain('虚构演示');
    }

    const publicHtml = renderStoryHtml({ data, audience: 'public' });
    expect(publicHtml).not.toContain('CUSTOM_SELF_DEMO_NOTICE');
    const publicRoot = parseHtmlDocument(publicHtml);
    const publicBody = descendants(publicRoot, (el) => el.tag === 'body')[0];
    const publicMain = descendants(publicBody, (el) => el.tag === 'main')[0];
    expect(elementChildren(publicMain)).toHaveLength(12);
    expect(textContent(publicRoot)).toContain('本页展示虚构演示数据，非真实个人事实。');
  });

  it('keeps full-bleed caption overlay clear of top-right demo/rewrite tags on desktop and mobile', () => {
    const data = createFictionalSampleYearbook();
    data.storyOverrides = [
      { sceneId: 'cover', text: '封面本人改写文案' },
      { sceneId: 'night', text: '那晚本人改写文案' },
    ];
    const html = renderStoryHtml({ data, audience: 'self' });
    const root = parseHtmlDocument(html);
    const css = textContent(descendants(root, (el) => el.tag === 'style')[0]);

    for (const section of getSectionsFromTree(root).filter((el) => hasClass(el, 'story-layout-cover-fullbleed') || hasClass(el, 'story-layout-night-immersive'))) {
      expect(byClass(section, 'demo-badge').length).toBeGreaterThan(0);
      expect(byClass(section, 'story-edited-tag').length).toBeGreaterThan(0);
      expect(byClass(section, 'story-visual-caption-overlay')).toHaveLength(1);
    }

    const paddingEdges = (decls: Record<string, string>) => {
      const parts = (decls.padding ?? '').trim().split(/\s+/).filter(Boolean);
      const toPx = (raw: string | undefined) => {
        const m = raw?.match(/^(\d+(?:\.\d+)?)px$/);
        expect(m, `expected px padding in ${raw}`).not.toBeNull();
        return Number(m?.[1] ?? 0);
      };
      return {
        top: toPx(decls['padding-top'] ?? parts[0]),
        right: toPx(decls['padding-right'] ?? (parts.length >= 2 ? parts[1] : parts[0])),
      };
    };

    const baseOverlay = getRuleDecls(getBaseScope(css), '.story-visual-caption-overlay');
    expect(baseOverlay.position).toBe('absolute');
    expect(baseOverlay.bottom).toBe('auto');
    for (const scope of [getBaseScope(css), getMediaScope(css, '(max-width: 760px)')]) {
      const pad = paddingEdges(getRuleDecls(scope, '.story-scene'));
      const overlay = { ...baseOverlay, ...getRuleDecls(scope, '.story-visual-caption-overlay') };
      expect(overlay.left).toBe('auto');
      expect(Number(overlay.right.replace('px', ''))).toBe(pad.right);
      expect(Number(overlay.top.replace('px', ''))).toBeGreaterThanOrEqual(pad.top + 28 + 8);
    }
  });

  it('keeps the single self-contained HTML within a bounded size budget', () => {
    const html = renderStoryHtml({ data: createFictionalSampleYearbook(), audience: 'self' });
    const bytes = new TextEncoder().encode(html).byteLength;
    expect(bytes).toBeGreaterThan(600 * 1024);
    expect(bytes).toBeLessThan(3 * 1024 * 1024);
  });
});
