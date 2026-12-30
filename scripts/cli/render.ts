import { existsSync, mkdirSync, mkdtempSync, renameSync, rmSync, statSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import type { PrivacyLevel, YearbookData } from '../../src/types/yearbook';
import { generateStoryCards } from '../../src/lib/cards';
import { buildStoryScenes } from '../../src/lib/story';
import { exportProjectJson, renderMarkdownExport } from '../../src/lib/export';
import { renderStoryHtml } from '../../src/lib/storyExport';
import type { Browser } from 'playwright';
import { EXIT_CODES, CliError } from './exitCodes';
import {
  canonicalPath,
  isSameOrInsideCanonical,
  readProtectedSourcePaths,
  writeFileAtomic,
  type WorkspacePaths,
} from './workspace';

export type RenderFormat = 'html' | 'markdown' | 'json' | 'png' | 'a5';
export type RenderAudience = PrivacyLevel;

const RENDER_FORMATS: readonly RenderFormat[] = ['html', 'markdown', 'json', 'png', 'a5'];
const AUDIENCES: readonly RenderAudience[] = ['self', 'trusted', 'public'];

const PNG_CAPTURE_CSS = `
html, body { height: auto !important; overflow: visible !important; }
.museum-shell, .museum-offline { height: auto !important; overflow: visible !important; }
.story-scroll, .museum-offline .story-scroll { height: auto !important; overflow: visible !important; scroll-snap-type: none !important; display: block !important; }
.museum-shell .story-scene, .story-scene { width: 1080px !important; height: 1920px !important; min-height: 1920px !important; max-height: 1920px !important; overflow: hidden !important; margin: 0 !important; break-after: page; page-break-after: always; }
.story-scene:last-child { break-after: auto !important; page-break-after: auto !important; }
.museum-offline-top, .demo-notice { display: none !important; }
`;

const A5_PRINT_CSS = `
@page { size: 148mm 210mm; margin: 0; }
html, body { width: 148mm !important; height: auto !important; overflow: visible !important; }
.museum-shell, .museum-offline { height: auto !important; overflow: visible !important; }
.story-scroll, .museum-offline .story-scroll { width: 148mm !important; height: auto !important; overflow: visible !important; scroll-snap-type: none !important; display: block !important; }
.museum-shell .story-scene, .story-scene { width: 148mm !important; height: 210mm !important; min-height: 210mm !important; max-height: 210mm !important; padding: 12mm 12mm 12mm 10mm !important; overflow: hidden !important; margin: 0 !important; break-after: page; page-break-after: always; break-inside: avoid; }
.story-scene:last-child { break-after: auto !important; page-break-after: auto !important; }
.museum-offline-top, .museum-scene-bottom-actions, .museum-persona-actions, .demo-notice { display: none !important; }
`;

function assertSafeOutputTarget(paths: WorkspacePaths, target: string, format: RenderFormat): void {
  const targetCanonical = canonicalPath(target);
  const protectedDirs = [paths.dataDir, paths.photosDir].map((p) => canonicalPath(p));
  const protectedFiles = [
    paths.dataPath,
    paths.guidePath,
    ...readProtectedSourcePaths(paths),
  ].map((p) => canonicalPath(p));

  const unsafe = (reason: string): never => {
    throw new CliError(EXIT_CODES.USAGE, 'UNSAFE_OUT_PATH', `--out 不安全（${reason}）：${target}`);
  };

  for (const dirCanonical of protectedDirs) {
    if (isSameOrInsideCanonical(targetCanonical, dirCanonical)) {
      unsafe('位于受保护的 data/ 或 photos/ 目录内');
    }
    if (format === 'png' && isSameOrInsideCanonical(dirCanonical, targetCanonical)) {
      unsafe('PNG 目标目录与受保护的 data/ 或 photos/ 目录重叠');
    }
  }

  if (format === 'png' && existsSync(target) && !statSync(target).isDirectory()) {
    unsafe('PNG 的 --out 必须是目录路径，不能指向文件');
  }

  for (const fileCanonical of protectedFiles) {
    if (targetCanonical === fileCanonical) {
      unsafe('不能覆盖工作区文件或已导入/使用的源文件');
    }
    if (existsSync(target) && existsSync(fileCanonical) && statSync(target).isFile()) {
      const a = statSync(target);
      const b = statSync(fileCanonical);
      if (a.ino !== 0 && b.ino !== 0 && a.dev === b.dev && a.ino === b.ino) {
        unsafe('与受保护源文件指向同一文件');
      }
    }
  }
}

async function launchChromium(): Promise<Browser> {
  type LaunchOptions = { headless: boolean; channel?: string };
  let mod: { chromium?: { launch: (opts: LaunchOptions) => Promise<Browser> } };
  try {
    const specifier = 'playwright';
    mod = (await import(specifier)) as typeof mod;
  } catch (error) {
    throw new CliError(
      EXIT_CODES.DEPENDENCY,
      'PLAYWRIGHT_UNAVAILABLE',
      `缺少 Playwright 依赖。请在项目根目录运行 npm install 和 npx playwright install chromium 后重试。原始错误：${error instanceof Error ? error.message : String(error)}`,
    );
  }
  if (!mod?.chromium) {
    throw new CliError(
      EXIT_CODES.DEPENDENCY,
      'PLAYWRIGHT_UNAVAILABLE',
      'Playwright 模块未导出 chromium；请重新安装：npm install -D playwright && npx playwright install chromium',
    );
  }
  let lastError: unknown;
  for (const launchOptions of [{ headless: true }, { headless: true, channel: 'chromium' }]) {
    try {
      return await mod.chromium.launch(launchOptions);
    } catch (error) {
      lastError = error;
    }
  }
  const error = lastError;
  throw new CliError(
    EXIT_CODES.DEPENDENCY,
    'PLAYWRIGHT_UNAVAILABLE',
    `无法启动 Playwright Chromium（浏览器二进制或系统依赖缺失）。请在项目根目录执行：npx playwright install chromium（Linux 另需 npx playwright install-deps chromium）。原始错误：${error instanceof Error ? error.message : String(error)}`,
  );
}

export async function runRenderCommand(
  paths: WorkspacePaths,
  formatInput: string,
  audienceInput: string,
  outInput: string | undefined,
  data: YearbookData,
  cwd: string,
): Promise<Record<string, unknown>> {
  if (!(RENDER_FORMATS as readonly string[]).includes(formatInput)) {
    throw new CliError(
      EXIT_CODES.USAGE,
      'INVALID_FORMAT',
      `不支持的 --format：${formatInput}（可选 ${RENDER_FORMATS.join(' | ')}）`,
    );
  }
  if (!(AUDIENCES as readonly string[]).includes(audienceInput)) {
    throw new CliError(EXIT_CODES.USAGE, 'INVALID_AUDIENCE', `不支持的 --audience：${audienceInput}（可选 self | trusted | public）`);
  }
  const format = formatInput as RenderFormat;
  const audience = audienceInput as RenderAudience;
  if (format === 'json' && audience !== 'self') {
    throw new CliError(
      EXIT_CODES.USAGE,
      'JSON_AUDIENCE_RESTRICTED',
      `JSON 导出是包含暗卡、照片与改写的完整未裁剪备份，仅允许 --audience self；当前收到 ${audience}。请改用 self，或导出 html/markdown 的对应受众版本。`,
    );
  }

  const defaultFile =
    format === 'html'
      ? `${data.year}-story-${audience}.html`
      : format === 'markdown'
        ? `${data.year}-story-${audience}.md`
        : format === 'json'
          ? `${data.year}-project.json`
          : format === 'a5'
            ? `${data.year}-story-${audience}-A5.pdf`
            : '';

  let target: string;
  if (outInput !== undefined) {
    const resolvedOut = resolve(cwd, outInput);
    if (format !== 'png' && existsSync(resolvedOut) && statSync(resolvedOut).isDirectory()) {
      target = join(resolvedOut, defaultFile);
    } else {
      target = resolvedOut;
    }
  } else {
    target = format === 'png' ? join(paths.outDir, `story-${audience}-png`) : join(paths.outDir, defaultFile);
  }

  assertSafeOutputTarget(paths, target, format);

  if (format !== 'png') {
    const text =
      format === 'html'
        ? renderStoryHtml({ data, audience })
        : format === 'markdown'
          ? renderMarkdownExport({ data, cards: generateStoryCards(data), audience })
          : format === 'json'
            ? exportProjectJson(data)
            : undefined;
    if (text !== undefined) {
      try {
        writeFileAtomic(target, text);
      } catch (error) {
        throw new CliError(EXIT_CODES.FAILURE, 'RENDER_WRITE_FAILED', `写入导出文件失败：${error instanceof Error ? error.message : String(error)}`);
      }
      return {
        format,
        audience,
        out: target,
        files: [relative(paths.dir, target)],
        bytes: Buffer.byteLength(text),
      };
    }
  }

  const browser = await launchChromium();
  mkdirSync(dirname(target), { recursive: true });
  const stagingDir = mkdtempSync(join(dirname(target), `.render-${process.pid}-`));
  try {
    const page = await browser.newPage({
      viewport: format === 'png' ? { width: 1080, height: 1920 } : { width: 560, height: 794 },
      deviceScaleFactor: 1,
    });
    page.setDefaultTimeout(30_000);
    const html = renderStoryHtml({ data, audience });
    await page.setContent(html, { waitUntil: 'load' });
    await page.addStyleTag({ content: format === 'png' ? PNG_CAPTURE_CSS : A5_PRINT_CSS });
    await page.evaluate(async () => {
      for (const img of Array.from(document.images)) img.loading = 'eager';
      await Promise.race([
        (async () => {
          await document.fonts.ready;
          await Promise.all(
            Array.from(document.images).map((img) =>
              img.complete
                ? Promise.resolve()
                : new Promise<void>((resolveImg) => {
                    img.addEventListener('load', () => resolveImg(), { once: true });
                    img.addEventListener('error', () => resolveImg(), { once: true });
                  }),
            ),
          );
        })(),
        new Promise<void>((resolveTimeout) => setTimeout(resolveTimeout, 15_000)),
      ]);
    });

    const produced: string[] = [];
    if (format === 'png') {
      const expectedScenes = buildStoryScenes(data, audience);
      const scenes = page.locator('.story-scene');
      const actualCount = await scenes.count();
      if (actualCount !== expectedScenes.length) {
        throw new CliError(
          EXIT_CODES.FAILURE,
          'RENDER_SCENE_COUNT',
          `预期 ${expectedScenes.length} 屏场景节点，实际 ${actualCount} 个`,
        );
      }
      for (const scene of expectedScenes) {
        const locator = page.locator(`[data-scene="${scene.id}"]`);
        const numbered = `${scene.indexLabel}-${scene.id}.png`;
        const stageFile = join(stagingDir, numbered);
        await locator.screenshot({ path: stageFile, type: 'png', animations: 'disabled' });
        produced.push(numbered);
      }
      mkdirSync(target, { recursive: true });
      const finalPaths: string[] = [];
      for (const name of produced) {
        const finalPath = join(target, name);
        renameSync(join(stagingDir, name), finalPath);
        finalPaths.push(finalPath);
      }
      return {
        format,
        audience,
        out: target,
        files: finalPaths.map((p) => relative(paths.dir, p)),
      };
    }

    await page.emulateMedia({ media: 'print' });
    const stagePdf = join(stagingDir, basename(target));
    await page.pdf({ path: stagePdf, width: '148mm', height: '210mm', printBackground: true, preferCSSPageSize: true });
    mkdirSync(dirname(target), { recursive: true });
    const finalPdf = target;
    renameSync(stagePdf, finalPdf);
    return {
      format,
      audience,
      out: finalPdf,
      files: [relative(paths.dir, finalPdf)],
      bytes: statSync(finalPdf).size,
    };
  } catch (error) {
    if (error instanceof CliError) throw error;
    throw new CliError(
      EXIT_CODES.FAILURE,
      'RENDER_PLAYWRIGHT_FAILED',
      `Playwright 渲染失败：${error instanceof Error ? error.message : String(error)}`,
    );
  } finally {
    await browser.close().catch(() => undefined);
    rmSync(stagingDir, { recursive: true, force: true });
  }
}
