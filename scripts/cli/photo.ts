import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import type { StoryPhoto, StorySceneKey } from '../../src/types/yearbook';
import { STORY_SCENE_SPECS } from '../../src/lib/story';
import { validateYearbookData } from '../../src/lib/import';
import { EXIT_CODES, CliError } from './exitCodes';
import { recordProtectedSource, writeYearbookAtomic, type WorkspacePaths } from './workspace';

const CURRENT_SCENE_KEYS = STORY_SCENE_SPECS.map((spec) => spec.key);

export async function runPhotoAddCommand(
  paths: WorkspacePaths,
  sceneInput: string,
  fileInput: string,
  data: import('../../src/types/yearbook').YearbookData,
): Promise<Record<string, unknown>> {
  if (!(CURRENT_SCENE_KEYS as readonly string[]).includes(sceneInput)) {
    throw new CliError(
      EXIT_CODES.USAGE,
      'INVALID_SCENE',
      `未知场景：${sceneInput}；可选 ${CURRENT_SCENE_KEYS.join(' | ')}`,
    );
  }
  const sceneId = sceneInput as StorySceneKey;
  const existingPhotos = data.storyPhotos ?? [];
  if (existingPhotos.length >= 3) {
    throw new CliError(
      EXIT_CODES.DATA,
      'PHOTO_LIMIT',
      `用户照片总数最多 3 张，当前已有 ${existingPhotos.length} 张；如需更换请先从 yearbook.json 移除旧照片`,
    );
  }

  let sharpModule: typeof import('sharp');
  try {
    sharpModule = await import('sharp');
  } catch (error) {
    throw new CliError(
      EXIT_CODES.DEPENDENCY,
      'SHARP_UNAVAILABLE',
      `缺少 Sharp 图像处理依赖，请运行 npm install sharp。原始错误：${error instanceof Error ? error.message : String(error)}`,
    );
  }

  let inputBuffer: Buffer;
  try {
    inputBuffer = await import('node:fs/promises').then((fs) => fs.readFile(fileInput));
  } catch (error) {
    throw new CliError(
      EXIT_CODES.FAILURE,
      'PHOTO_FILE_UNREADABLE',
      `无法读取原始照片 ${fileInput}：${error instanceof Error ? error.message : String(error)}`,
    );
  }

  let jpegBuffer: Buffer;
  let width: number | undefined;
  let height: number | undefined;
  try {
    const result = await sharpModule
      .default(inputBuffer, { failOn: 'error' })
      .rotate()
      .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 85 })
      .toBuffer({ resolveWithObject: true });
    jpegBuffer = result.data;
    width = result.info.width;
    height = result.info.height;
  } catch (error) {
    throw new CliError(
      EXIT_CODES.DATA,
      'PHOTO_PROCESS_FAILED',
      `照片无法解码或处理：${error instanceof Error ? error.message : String(error)}`,
    );
  }

  const id = `photo-${randomBytes(6).toString('hex')}`;
  const fileName = `${sceneId}-${id}.jpg`;
  const outputPath = join(paths.photosDir, fileName);
  try {
    mkdirSync(paths.photosDir, { recursive: true });
    writeFileSync(outputPath, jpegBuffer, { flag: 'wx' });
    recordProtectedSource(paths, fileInput);
    const photo: StoryPhoto = {
      id,
      src: `data:image/jpeg;base64,${jpegBuffer.toString('base64')}`,
      sceneId,
    };
    const candidate = {
      ...data,
      updatedAt: new Date().toISOString(),
      storyPhotos: [...existingPhotos, photo],
    };
    const check = validateYearbookData(candidate);
    if (!check.ok) {
      throw new CliError(EXIT_CODES.DATA, 'PHOTO_VALIDATION_FAILED', '写入照片后 schema 校验失败', check.issues);
    }
    writeYearbookAtomic(paths, check.data);
  } catch (error) {
    if (existsSync(outputPath)) {
      try {
        unlinkSync(outputPath);
      } catch {
        // best-effort rollback
      }
    }
    throw error;
  }

  return {
    photoId: id,
    scene: sceneId,
    file: relative(paths.dir, outputPath),
    bytes: jpegBuffer.length,
    width,
    height,
    photoCount: existingPhotos.length + 1,
  };
}
