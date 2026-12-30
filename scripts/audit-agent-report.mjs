import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();
const base = process.env.AUDIT_URL || 'http://127.0.0.1:7100/';
const browser = await chromium.launch({ headless: true, executablePath: chromium.executablePath() });
const report = { base, runs: [] };

for (const device of [
  { name: 'desktop', viewport: { width: 1440, height: 900 } },
  { name: 'mobile', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
]) {
  const context = await browser.newContext({ viewport: device.viewport, isMobile: device.isMobile, hasTouch: device.hasTouch, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors = [];
  const badResponses = [];
  page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()); });
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('response', (response) => { if (response.status() >= 400) badResponses.push(`${response.status()} ${response.url()}`); });
  await page.goto(base, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: '打开虚构演示' }).click();
  await page.locator('section.story-scene').first().waitFor();
  await page.waitForTimeout(1000);
  const outDir = path.join(root, 'artifacts', 'audit', device.name);
  await mkdir(outDir, { recursive: true });
  const scenes = [];
  const count = await page.locator('section.story-scene').count();
  for (let i = 0; i < count; i += 1) {
    await page.locator('section.story-scene').nth(i).evaluate((el) => el.scrollIntoView({ behavior: 'instant', block: 'start' }));
    await page.waitForTimeout(900);
    const section = page.locator('section.story-scene').nth(i);
    const key = await section.getAttribute('data-scene-key');
    const metrics = await section.evaluate((el) => {
      const bounds = el.getBoundingClientRect();
      const selectors = ['.museum-scene-head', '.museum-cover-head', '.museum-persona-head', '.museum-bigstat', '.museum-viz-card', '.museum-cover-bottom', '.museum-persona-card', '.museum-persona-actions'];
      const boxes = selectors.flatMap((selector) => [...el.querySelectorAll(selector)].map((node) => {
        const r = node.getBoundingClientRect();
        return { selector, x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height), clipped: r.left < bounds.left - 2 || r.right > bounds.right + 2 || r.top < bounds.top - 2 || r.bottom > bounds.bottom + 2 };
      }));
      const text = [...el.querySelectorAll('.museum-exhibit-title, .museum-persona-heading, .story-headline, .museum-motto, .museum-bigstat-main, .museum-bigstat > p')]
        .map((node) => node.textContent?.trim() || '').filter(Boolean);
      return {
        viewport: { width: innerWidth, height: innerHeight },
        bodyOverflow: document.documentElement.scrollWidth > innerWidth,
        section: { x: Math.round(bounds.x), y: Math.round(bounds.y), width: Math.round(bounds.width), height: Math.round(bounds.height) },
        boxes: boxes.filter((box) => box.width || box.height),
        clipped: boxes.filter((box) => box.clipped),
        text,
        activeAnimations: el.getAnimations({ subtree: true }).filter((animation) => animation.playState === 'running').length,
      };
    });
    await page.screenshot({ path: path.join(outDir, `${String(i + 1).padStart(2, '0')}-${key}.png`), fullPage: true });
    scenes.push({ index: i + 1, key, ...metrics });
  }
  report.runs.push({ device: device.name, errors, badResponses, scenes });
  await context.close();
}
await browser.close();
await writeFile(path.join(root, 'artifacts', 'audit', 'report.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
