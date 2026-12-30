import { describe, expect, it } from 'vitest';
import { createEmptyYearbook } from '../src/data/empty';
import { createFictionalSampleYearbook } from '../src/data/sample';
import { isSafeStoryPhotoSrc } from '../src/lib/import';
import { buildStoryScenes, STORY_SCENE_SPECS } from '../src/lib/story';
import { buildStoryShowcase } from '../src/lib/storyShowcase';
import { renderStoryHtml } from '../src/lib/storyExport';
import type { StoryScene, StorySceneKey } from '../src/types/yearbook';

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

function getSections(html: string, expectedScenes: readonly StoryScene[]): HtmlElementNode[] {
  const sections = getSectionsFromTree(parseHtmlDocument(html));
  expect(sections).toHaveLength(expectedScenes.length);
  expectedScenes.forEach((scene, index) => {
    expect(sections[index].attrs['data-scene-key']).toBe(scene.id);
    expect(sections[index].attrs.id).toBe(`scene-${scene.indexLabel}`);
    expect(sections[index].attrs['data-story-position']).toBe(String(index));
  });
  return sections;
}

function sectionByKey(sections: HtmlElementNode[], key: StorySceneKey): HtmlElementNode {
  const section = sections.find((candidate) => candidate.attrs['data-scene-key'] === key);
  expect(section, `missing scene ${key}`).toBeTruthy();
  return section!;
}

function getMainFigure(section: HtmlElementNode): HtmlElementNode {
  const found = byClass(section, 'museum-art-wrap');
  expect(found.length, `${section.attrs['data-scene-key']} main visual`).toBeGreaterThanOrEqual(1);
  return found[0];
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

function expectDefaultMainVisual(section: HtmlElementNode, key: StorySceneKey, _isDemo: boolean) {
  const wrap = key === 'signature' ? section : getMainFigure(section);
  const imgs = descendants(wrap, (el) => el.tag === 'img' && hasClass(el, 'museum-art-img'));
  expect(imgs.length, `${key} artifact image`).toBeGreaterThanOrEqual(1);
  expectWebpDataUri(imgs[0].attrs.src);
  expect(imgs[0].attrs.alt).toContain('平面彩绘');
}

describe('renderStoryHtml museum offline HTML (CSP / privacy / self-contained)', () => {
  it('renders every data-eligible scene with strict CSP, no scripts and no external URLs', () => {
    const data = createFictionalSampleYearbook();
    const expectedScenes = buildStoryScenes(data, 'self');
    const html = renderStoryHtml({ data, audience: 'self' });
    const root = parseHtmlDocument(html);

    expect(html).toMatch(/^<!doctype html>/i);
    expect(descendants(root, (el) => el.tag === 'html')[0].attrs.lang).toBe('zh-CN');
    expect(descendants(root, (el) => el.tag === 'meta' && el.attrs.name === 'viewport')).toHaveLength(1);
    const csp = descendants(root, (el) => el.tag === 'meta' && el.attrs['http-equiv'] === 'Content-Security-Policy')[0];
    expect(csp?.attrs.content).toContain("default-src 'none'");
    expect(csp?.attrs.content).toContain('img-src data:');
    expect(csp?.attrs.content).not.toContain('script-src');
    expectNoScriptsOrExternalResources(root, html);
    expect(html).toContain('scroll-snap-type');
    expect(html).toContain('prefers-reduced-motion');

    const sections = getSectionsFromTree(root);
    expect(sections).toHaveLength(expectedScenes.length);
    expectedScenes.forEach((scene, index) => {
      expect(sections[index].attrs['data-scene-key']).toBe(scene.id);
      expect(sections[index].attrs['data-scene']).toBe(scene.id);
      expect(sections[index].attrs.id).toBe(`scene-${scene.indexLabel}`);
      expect(sections[index].attrs['aria-label']).toContain(scene.indexLabel);
      expect(sections[index].attrs['data-story-position']).toBe(String(index));
    });
    expect(textContent(sections[0])).toContain('年度agent报告');
    expect(textContent(sections[0])).toContain('翻开报告');
    expect(textContent(sectionByKey(sections, 'signature'))).toContain('年度落款');

    const allImgs = descendants(root, (el) => el.tag === 'img');
    expect(allImgs.length).toBeGreaterThanOrEqual(expectedScenes.length);
    for (const img of allImgs) {
      expect(img.attrs.src.startsWith('data:image/')).toBe(true);
      expect(isSafeStoryPhotoSrc(img.attrs.src) || /^data:image\/webp;base64,/.test(img.attrs.src)).toBe(true);
    }
  });

  it('embeds a WebP data URI in every scene without external assets', () => {
    const data = createFictionalSampleYearbook();
    const scenes = buildStoryScenes(data, 'self');
    const html = renderStoryHtml({ data, audience: 'self' });
    const sections = getSections(html, scenes);
    const nonSignatureScenes = scenes.filter((scene) => scene.id !== 'signature');
    const uris = nonSignatureScenes.map((scene) =>
      descendants(sectionByKey(sections, scene.id), (el) => el.tag === 'img' && hasClass(el, 'museum-art-img'))[0]?.attrs.src,
    );
    expect(uris).toHaveLength(nonSignatureScenes.length);
    expect(new Set(uris).size).toBeGreaterThanOrEqual(Math.min(9, nonSignatureScenes.length));
    for (const uri of uris) expectWebpDataUri(uri);
    const sigImgs = descendants(sectionByKey(sections, 'signature'), (el) => el.tag === 'img');
    expect(sigImgs.length).toBeGreaterThanOrEqual(1);
    for (const im of sigImgs) expectWebpDataUri(im.attrs.src);
  });

  it('matches React showcase themes, renders each visualization and persona card DOM, and avoids nested sections', () => {
    const data = createFictionalSampleYearbook();
    data.storyPhotos = [{ id: 'm1', src: 'data:image/png;base64,AAAA', sceneId: 'memory' }];
    const scenes = buildStoryScenes(data, 'self');
    const html = renderStoryHtml({ data, audience: 'self' });
    const sections = getSections(html, scenes);
    const showcase = buildStoryShowcase(data, 'self');
    sections.forEach((sec, i) => {
      expect(hasClass(sec, `museum-theme-${showcase.scenes[i].theme}`)).toBe(true);
      expect(descendants(sec, (el) => el.tag === 'section')).toHaveLength(0);
      expect(byClass(sec, 'story-scene-inner')).toHaveLength(1);
    });
    expect(byClass(sectionByKey(sections, 'cover'), 'museum-cover-cta')).toHaveLength(1);
    expect(byClass(sectionByKey(sections, 'beginning'), 'life-consumption-viz')).toHaveLength(1);
    for (const key of ['ritual', 'footprint', 'rescue'] as const) {
      expect(byClass(sectionByKey(sections, key), 'life-activity-viz')).toHaveLength(1);
    }
    expect(byClass(sectionByKey(sections, 'ordinary-day'), 'life-day-viz')).toHaveLength(1);
    expect(descendants(sectionByKey(sections, 'ordinary-day'), (el) => el.tag === 'svg')).toHaveLength(1);
    expect(byClass(sectionByKey(sections, 'delegation'), 'life-agent-viz')).toHaveLength(1);
    expect(byClass(sectionByKey(sections, 'keep-release'), 'life-project-grid')).toHaveLength(1);
    expect(byClass(sectionByKey(sections, 'memory'), 'life-memory-viz')).toHaveLength(1);
    expect(byClass(sectionByKey(sections, 'memory'), 'museum-photo-card')).toHaveLength(1);
    expect(byClass(sectionByKey(sections, 'signature'), 'museum-persona-card')).toHaveLength(1);
    expect(textContent(sectionByKey(sections, 'signature'))).toContain('年度落款');
  });

  it('labels painted visuals and user photos with safe captions', () => {
    const data = createFictionalSampleYearbook();
    data.storyPhotos = [
      { id: 'p1', src: 'data:image/png;base64,iVBORw0KGgo=', sceneId: 'cover', caption: '我家窗台 <晴天>' },
      { id: 'p2', src: 'data:image/jpeg;base64,/9j/4AAQ', sceneId: 'footprint' },
    ];
    const scenes = buildStoryScenes(data, 'self');
    const html = renderStoryHtml({ data, audience: 'self' });
    const sections = getSections(html, scenes);
    const coverPhoto = descendants(sectionByKey(sections, 'cover'), (el) => el.tag === 'img' && el.attrs.src === 'data:image/png;base64,iVBORw0KGgo=')[0];
    expect(coverPhoto.attrs.alt).toBe('我家窗台 <晴天>');
    expect(textContent(sectionByKey(sections, 'cover'))).toContain('我家窗台 <晴天>');
    expect(textContent(sectionByKey(sections, 'cover'))).not.toContain('<img');
    expect(textContent(sectionByKey(sections, 'footprint'))).toContain('本人照片');
    expect(byClass(sectionByKey(sections, 'beginning'), 'museum-photo-card')).toHaveLength(0);
    expect(descendants(sectionByKey(sections, 'beginning'), (el) => el.tag === 'img' && hasClass(el, 'museum-art-img'))[0].attrs.alt).toContain('平面彩绘');
  });

  it('rejects SVG/HTTP user photos back to default artifact WebP and escapes photo captions', () => {
    const data = createFictionalSampleYearbook();
    data.isFictionalDemo = false;
    const scenes = buildStoryScenes(data, 'self');
    const cover = scenes.find((scene) => scene.id === 'cover')!;
    const beginning = scenes.find((scene) => scene.id === 'beginning')!;
    cover.photos = [
      { id: 'svg', src: 'data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9YWxlcnQoMSk+', sceneId: 'cover' },
      { id: 'http', src: 'https://evil.example/x.png', sceneId: 'cover' },
    ];
    beginning.photos = [
      { id: 'bad', src: 'data:image/svg+xml;base64,PHN2Zz4=', sceneId: 'beginning' },
      { id: 'good', src: 'data:image/png;base64,AAAA', sceneId: 'beginning', caption: '有效本地图' },
    ];
    const html = renderStoryHtml({ scenes, data, audience: 'self' });
    const root = parseHtmlDocument(html);
    const sections = getSectionsFromTree(root);
    expect(html).not.toContain('image/svg');
    expect(html).not.toContain('evil.example');
    expectWebpDataUri(descendants(getMainFigure(sectionByKey(sections, 'cover')), (el) => el.tag === 'img')[0].attrs.src);
    expect(textContent(sectionByKey(sections, 'cover'))).not.toContain('本人照片');
    expect(textContent(sectionByKey(sections, 'beginning'))).toContain('有效本地图');
    const safePhoto = descendants(sectionByKey(sections, 'beginning'), (el) => el.tag === 'img' && el.attrs.src === 'data:image/png;base64,AAAA')[0];
    expect(safePhoto.attrs.alt).toBe('有效本地图');

    beginning.photos[1].caption = '<script>alert(9)</script>';
    const withSafeCaption = renderStoryHtml({ scenes, data, audience: 'self' });
    expect(textContent(parseHtmlDocument(withSafeCaption))).toContain('<script>alert(9)</script>');
    expect(descendants(parseHtmlDocument(withSafeCaption), (el) => el.tag === 'script')).toHaveLength(0);
  });

  it('keeps natural dynamic story copy, demo badges and audience-coarsened private details', () => {
    const data = createFictionalSampleYearbook();
    const scenes = buildStoryScenes(data, 'self');
    const html = renderStoryHtml({ data, audience: 'self' });
    const sections = getSections(html, scenes);
    for (const scene of scenes) {
      expect(textContent(sectionByKey(sections, scene.id))).toContain(scene.headline);
      expect(textContent(sectionByKey(sections, scene.id))).toContain('虚构演示');
    }
    expect(html).not.toMatch(/>ready<|>degraded_cases<|>awaiting_input</);
    expect(sectionByKey(sections, 'cover').attrs['aria-label']).toContain('封面');
    expect(sectionByKey(sections, 'signature').attrs['aria-label']).toContain('署名');

    const publicScenes = buildStoryScenes(data, 'public');
    const publicHtml = renderStoryHtml({ data, audience: 'public' });
    getSections(publicHtml, publicScenes);
    expect(publicHtml).not.toContain('23:47');
    expect(publicHtml).not.toContain('上海');
    expect(publicHtml).not.toContain('杭州');
    expect(publicHtml).not.toContain('苏州');
    expect(publicHtml).not.toContain('把窗台上的旧杯子挪到了书桌右手边');
    expect(publicHtml).toContain('虚构');
  });

  it('escapes all scene free text and only emits validated png/jpeg user photo URLs', () => {
    const data = createEmptyYearbook(2026);
    data.storyPhotos = [
      { id: 'ok', src: 'data:image/jpeg;base64,/9j/AAAA', caption: '窗边 <script>alert(1)</script>', sceneId: 'cover' },
      { id: 'bad-http', src: 'https://evil.example/a.png', sceneId: 'cover' },
      { id: 'bad-svg', src: 'data:image/svg+xml;base64,PHN2Zz4=', sceneId: 'cover' },
    ];
    data.storyOverrides = [{ sceneId: 'cover', text: '</style><img src=x onerror=alert(1)> "封面"' }];
    const scenes = buildStoryScenes(data, 'self');
    scenes.at(-1)!.lines.push('<script>alert(2)</script>');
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

  it('strips user photos, captions and private text from public HTML while keeping every public-scene artifact visual', () => {
    const data = createFictionalSampleYearbook();
    data.storyPhotos = [{ id: 'p', src: 'data:image/png;base64,AAAA', sceneId: 'cover', caption: 'PUBLIC_PHOTO_CAPTION' }];
    data.storyOverrides = [{ sceneId: 'cover', text: 'PUBLIC_OVERRIDE_CANARY' }];
    const selfScenes = buildStoryScenes(data, 'self');
    const publicScenes = buildStoryScenes(data, 'public');
    const html = renderStoryHtml({ scenes: selfScenes, data, audience: 'public' });
    const sections = getSections(html, publicScenes);
    expect(html).not.toContain('data:image/png;base64,AAAA');
    expect(html).not.toContain('PUBLIC_PHOTO_CAPTION');
    expect(html).not.toContain('PUBLIC_OVERRIDE_CANARY');
    expect(html).not.toContain('把窗台上的旧杯子挪到了书桌右手边');
    expect(html).not.toContain('本人照片');
    publicScenes.forEach((scene) => expectDefaultMainVisual(sectionByKey(sections, scene.id), scene.id, true));
  });

  it('keeps user photo privacy by audience: trusted allows image without private caption, public uses defaults', () => {
    const data = createFictionalSampleYearbook();
    data.storyPhotos = [{ id: 'p', src: 'data:image/jpeg;base64,/9j/AAAA', sceneId: 'cover', caption: 'PRIVATE_CAPTION_CANARY' }];
    const trusted = renderStoryHtml({ data, audience: 'trusted' });
    expect(trusted).toContain('data:image/jpeg;base64,/9j/AAAA');
    expect(trusted).not.toContain('PRIVATE_CAPTION_CANARY');
    expect(trusted).toContain('本人照片');

    const publicScenes = buildStoryScenes(data, 'public');
    const publicHtml = renderStoryHtml(data, 'public');
    expect(publicHtml).not.toContain('data:image/jpeg;base64,/9j/AAAA');
    expect(publicHtml).not.toContain('本人照片');
    const publicSections = getSections(publicHtml, publicScenes);
    publicScenes.forEach((scene) => expectDefaultMainVisual(sectionByKey(publicSections, scene.id), scene.id, true));
  });

  it('accepts (data, audience) and (scenes, audience) call forms and rebuilds non-self audiences from data', () => {
    const data = createFictionalSampleYearbook();
    data.storyOverrides = [{ sceneId: 'cover', text: 'PRIVATE_OVERRIDE 23:59' }];
    data.memories.push({
      id: 'private-canary', month: 12, dateText: '2026-12-20', datePrecision: 'exact',
      text: 'PRIVATE_MEMORY 23:59', linkedIds: [], visibility: 'self',
      allowEvidenceLink: true, bystanderConsent: true,
    });
    const selfScenes = buildStoryScenes(data, 'self');
    expect(JSON.stringify(selfScenes)).toContain('PRIVATE_OVERRIDE');

    const publicScenes = buildStoryScenes(data, 'public');
    expect(getSections(renderStoryHtml(selfScenes), selfScenes)).toHaveLength(selfScenes.length);
    expect(getSections(renderStoryHtml(data, 'public'), publicScenes)).toHaveLength(publicScenes.length);

    for (const audience of ['public', 'trusted'] as const) {
      expect(() => renderStoryHtml(selfScenes, audience)).toThrow(/data|原始数据|受众/);
      expect(() => renderStoryHtml({ scenes: selfScenes, audience })).toThrow(/data|原始数据|受众/);
    }
    const dataOutputs = [
      { html: renderStoryHtml(data, 'public'), audience: 'public' as const },
      { html: renderStoryHtml({ data, audience: 'public' }), audience: 'public' as const },
      { html: renderStoryHtml({ scenes: selfScenes, data, audience: 'public' }), audience: 'public' as const },
      { html: renderStoryHtml({ scenes: selfScenes, data, audience: 'trusted' }), audience: 'trusted' as const },
    ];
    for (const { html, audience } of dataOutputs) {
      const expectedScenes = buildStoryScenes(data, audience);
      expect(getSections(html, expectedScenes)).toHaveLength(expectedScenes.length);
      expect(html).not.toContain('PRIVATE_OVERRIDE');
      expect(html).not.toContain('PRIVATE_MEMORY');
      expect(html).not.toContain('23:59');
    }
  });

  it('validates scenes-only calls for 2–10 ordered, uniquely numbered scenes with cover and signature boundaries', () => {
    const selfScenes = buildStoryScenes(createFictionalSampleYearbook(), 'self');
    expect(selfScenes.map((scene) => scene.id)).toEqual(STORY_SCENE_SPECS.map((spec) => spec.key));
    const minimalScenes = buildStoryScenes(createEmptyYearbook(2026), 'self');
    expect(minimalScenes.map((scene) => scene.id)).toEqual(['cover', 'signature']);
    expect(getSections(renderStoryHtml(minimalScenes), minimalScenes)).toHaveLength(2);

    const withoutRitual = selfScenes
      .filter((scene) => scene.id !== 'ritual')
      .map((scene, index) => ({ ...scene, number: index + 1, indexLabel: String(index + 1).padStart(2, '0') }));
    expect(getSections(renderStoryHtml(withoutRitual), withoutRitual)).toHaveLength(selfScenes.length - 1);

    expect(() => renderStoryHtml([], 'self')).toThrow(/2–10/);
    expect(() => renderStoryHtml({ scenes: [], audience: 'self' })).toThrow(/2–10/);
    expect(() => renderStoryHtml(selfScenes.slice(0, 1))).toThrow(/2–10/);
    expect(() => renderStoryHtml({ scenes: [...selfScenes, { ...selfScenes[0] }] })).toThrow(/2–10|顺序|编号/);
    expect(() => renderStoryHtml(selfScenes.slice(0, -1))).toThrow(/封面|署名/);

    const swapped = [...selfScenes];
    [swapped[0], swapped[1]] = [swapped[1], swapped[0]];
    expect(() => renderStoryHtml(swapped)).toThrow(/2–10|顺序|id|number|封面|署名/);
    const wrongNumber = selfScenes.map((s, i) => (i === 2 ? { ...s, number: 9 } : s));
    expect(() => renderStoryHtml(wrongNumber)).toThrow(/2–10|顺序|id|number|编号/);
    const wrongId = selfScenes.map((s, i) => (i === 0 ? { ...s, id: 'night' as const } : s));
    expect(() => renderStoryHtml({ scenes: wrongId })).toThrow(/2–10|顺序|id|number|封面|署名/);
    const duplicate = selfScenes.map((scene, index) => index === 1 ? { ...scene, id: 'cover' as const } : scene);
    expect(() => renderStoryHtml(duplicate)).toThrow(/顺序|编号/);
  });

  it('has non-flow demo notice, fixed outer viewport, native scroll-snap and reduced-motion rules in CSS', () => {
    const data = createFictionalSampleYearbook();
    data.demoNotice = 'CUSTOM_SELF_DEMO_NOTICE';
    const html = renderStoryHtml({ data, audience: 'self' });
    const root = parseHtmlDocument(html);
    const body = descendants(root, (el) => el.tag === 'body')[0];
    const mains = descendants(body, (el) => el.tag === 'main');
    expect(mains).toHaveLength(1);
    const mainChildren = elementChildren(mains[0]);
    expect(mainChildren).toHaveLength(buildStoryScenes(data, 'self').length);
    expect(mainChildren.every((el) => el.tag === 'section' && hasClass(el, 'story-scene'))).toBe(true);

    const notices = descendants(body, (el) => hasClass(el, 'demo-notice'));
    expect(notices).toHaveLength(1);
    expect(textContent(notices[0])).toContain('虚构演示');
    expect(html).not.toContain('CUSTOM_SELF_DEMO_NOTICE');
    expect(notices[0].attrs['aria-label']).toBeTruthy();
    for (const section of mainChildren) expect(textContent(section)).toContain('虚构演示');

    const css = textContent(descendants(root, (el) => el.tag === 'style')[0]);
    expect(css).not.toContain('@import');
    const baseCss = getBaseScope(css);
    expect(getRuleDecls(baseCss, 'html, body').height).toBe('100dvh');
    expect(getRuleDecls(baseCss, 'html, body').overflow).toBe('hidden');
    const scrollRule = getRuleDecls(baseCss, '.story-scroll');
    expect(scrollRule.height).toBe('100dvh');
    expect(scrollRule['overflow-y']).toBe('auto');
    const noticeRule = getRuleDecls(baseCss, '.museum-offline-demo-note, .museum-demo-notice');
    expect(noticeRule.position).toBe('fixed');
    expect(Number(noticeRule['z-index'])).toBeGreaterThanOrEqual(10);
    expect(noticeRule.background).toBeTruthy();
    expect(noticeRule.border).toBeTruthy();
    const reduced = getMediaScope(css, 'prefers-reduced-motion: reduce');
    expect(reduced).toContain('scroll-behavior: auto');
    expect(reduced).toContain('animation: none');

    const publicHtml = renderStoryHtml({ data, audience: 'public' });
    expect(publicHtml).not.toContain('CUSTOM_SELF_DEMO_NOTICE');
    expect(textContent(parseHtmlDocument(publicHtml))).toContain('虚构演示');
  });

  it('keeps the single self-contained HTML within a bounded size budget', () => {
    const html = renderStoryHtml({ data: createFictionalSampleYearbook(), audience: 'self' });
    const bytes = new TextEncoder().encode(html).byteLength;
    expect(bytes).toBeGreaterThan(600 * 1024);
    expect(bytes).toBeLessThan(3 * 1024 * 1024);
  });
});
