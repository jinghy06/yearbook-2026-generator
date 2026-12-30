import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();
const output = path.join(root, 'artifacts', 'story-audit');
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ headless: true, channel: 'msedge' });
const report = { desktop: [], mobile: [], consoleErrors: [], failedResponses: [], checks: {} };

async function auditViewport(name, viewport) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1, reducedMotion: 'reduce' });
  const page = await context.newPage();
  page.on('console', (message) => {
    if (message.type() === 'error') report.consoleErrors.push(`${name}: ${message.text()}`);
  });
  page.on('pageerror', (error) => report.consoleErrors.push(`${name}: ${error.message}`));
  page.on('response', (response) => {
    if (response.status() >= 400) report.failedResponses.push(`${name}: ${response.status()} ${response.url()}`);
  });
  await page.goto('http://127.0.0.1:7100/', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: '打开虚构演示' }).click();
  await page.waitForSelector('.story-scene[data-scene-key="cover"].is-current');
  const scenes = page.locator('.story-scene');
  const count = await scenes.count();
  const rows = [];
  for (let index = 0; index < count; index += 1) {
    await page.locator('.museum-rail-dot').nth(index).click();
    const scene = scenes.nth(index);
    const key = await scene.getAttribute('data-scene-key');
    await page.waitForFunction((k) => document.querySelector(`.story-scene[data-scene-key="${k}"]`)?.classList.contains('is-current'), key);
    await page.waitForTimeout(80);
    const metrics = await scene.evaluate((element) => {
      const sceneRect = element.getBoundingClientRect();
      const textSelectors = 'h1,h2,h3,p,span,strong,time,button';
      const clippedText = [...element.querySelectorAll(textSelectors)].flatMap((node) => {
        const style = getComputedStyle(node);
        const rect = node.getBoundingClientRect();
        if (style.display === 'none' || style.visibility === 'hidden' || node.closest('.museum-sr-only')) return [];
        const outside = rect.left < sceneRect.left - 3 || rect.right > sceneRect.right + 3 || rect.top < sceneRect.top - 3 || rect.bottom > sceneRect.bottom + 3;
        const clipped = (style.overflow === 'hidden' || style.overflowX === 'hidden' || style.overflowY === 'hidden')
          && (node.scrollWidth > node.clientWidth + 2 || node.scrollHeight > node.clientHeight + 2);
        return outside || clipped ? [{ text: (node.textContent || '').trim().slice(0, 70), outside, clipped, rect: [rect.left - sceneRect.left, rect.top - sceneRect.top, rect.right - sceneRect.left, rect.bottom - sceneRect.top].map(Math.round) }] : [];
      });
      const inner = element.querySelector('.museum-scene-inner');
      const innerRect = inner?.getBoundingClientRect();
      return {
        key: element.dataset.sceneKey,
        scene: [Math.round(sceneRect.width), Math.round(sceneRect.height)],
        innerBottom: innerRect ? Math.round(innerRect.bottom - sceneRect.top) : null,
        horizontalOverflow: element.scrollWidth - element.clientWidth,
        verticalOverflow: element.scrollHeight - element.clientHeight,
        clippedText,
      };
    });
    rows.push(metrics);
    await page.screenshot({ path: path.join(output, `${name}-${String(index + 1).padStart(2, '0')}-${key}.png`) });
  }
  report[name].push(...rows);

  await page.locator('.museum-rail-dot').first().click();
  await page.waitForSelector('.story-scene[data-scene-key="cover"].is-current');
  await page.getByRole('button', { name: '翻开报告' }).click();
  await page.waitForSelector('.story-scene[data-scene-key="beginning"].is-current');
  report.checks[`${name}CoverCta`] = true;
  await page.locator('.museum-catalog > summary').click();
  await page.locator('#story-jump-select').selectOption('6');
  await page.waitForSelector('.story-scene[data-scene-key="ordinary-day"].is-current');
  report.checks[`${name}CatalogJump`] = true;
  report.checks[`${name}DocumentOverflow`] = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  await context.close();
}

await auditViewport('desktop', { width: 1440, height: 900 });
await auditViewport('mobile', { width: 390, height: 844 });

const motionContext = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'no-preference' });
const motionPage = await motionContext.newPage();
await motionPage.goto('http://127.0.0.1:7100/', { waitUntil: 'networkidle' });
await motionPage.getByRole('button', { name: '打开虚构演示' }).click();
await motionPage.waitForSelector('.story-scene[data-scene-key="cover"].is-current');
report.checks.coverAnimation = await motionPage.locator('.cover-art').evaluate((node) => getComputedStyle(node).animationName);
await motionContext.close();
await browser.close();
await writeFile(path.join(output, 'report.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
