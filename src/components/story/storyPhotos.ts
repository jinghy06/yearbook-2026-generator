import { isSafeStoryPhotoSrc } from '../../lib/import';
import type { StoryPhoto, StorySceneKey } from '../../types/yearbook';

export const STORY_PHOTO_MAX_DIMENSION = 1600;
export const STORY_PHOTO_FALLBACK_DIMENSION = 1200;
export const STORY_PHOTO_MAX_SOURCE_BYTES = 25 * 1024 * 1024;

export const STORY_PHOTO_SLOTS: ReadonlyArray<{ sceneId: StorySceneKey; label: string; shortLabel: string }> = [
  { sceneId: 'cover', label: '封面照片', shortLabel: '封面' },
  { sceneId: 'footprint', label: '足迹照片', shortLabel: '足迹' },
  { sceneId: 'memory', label: '私人记忆照片', shortLabel: '私人记忆' },
];

export function computeStoryPhotoDimensions(
  sourceWidth: number,
  sourceHeight: number,
  maxDimension = STORY_PHOTO_MAX_DIMENSION,
): { width: number; height: number } {
  if (![sourceWidth, sourceHeight, maxDimension].every((n) => Number.isFinite(n) && n > 0)) {
    throw new Error('照片尺寸无效，无法读取宽高。');
  }
  const scale = Math.min(1, maxDimension / Math.max(sourceWidth, sourceHeight));
  return {
    width: Math.max(1, Math.round(sourceWidth * scale)),
    height: Math.max(1, Math.round(sourceHeight * scale)),
  };
}

export function getSlotPhotos(photos: readonly StoryPhoto[] | undefined, sceneId: StorySceneKey): StoryPhoto[] {
  return (photos ?? []).filter((p) => (p.sceneId ?? 'cover') === sceneId);
}

export function upsertSlotPhoto(
  photos: readonly StoryPhoto[] | undefined,
  sceneId: StorySceneKey,
  nextPhoto: StoryPhoto,
): StoryPhoto[] {
  const others = (photos ?? []).filter((p) => (p.sceneId ?? 'cover') !== sceneId && p.id !== nextPhoto.id);
  return [{ ...nextPhoto, sceneId }, ...others].slice(0, 3);
}

export function removeSlotPhoto(
  photos: readonly StoryPhoto[] | undefined,
  sceneId: StorySceneKey,
): StoryPhoto[] {
  return (photos ?? []).filter((p) => (p.sceneId ?? 'cover') !== sceneId);
}

interface DecodedSource {
  width: number;
  height: number;
  drawable: CanvasImageSource;
  close?: () => void;
}

async function decodeLocalPhoto(
  file: Blob,
  doc: Document,
  bitmapFactory?: (blob: Blob, options?: Record<string, unknown>) => Promise<ImageBitmap>,
): Promise<DecodedSource> {
  if (bitmapFactory) {
    try {
      const bitmap = await bitmapFactory(file, { imageOrientation: 'from-image' });
      return { width: bitmap.width, height: bitmap.height, drawable: bitmap, close: () => bitmap.close() };
    } catch {
      const bitmap = await bitmapFactory(file);
      return { width: bitmap.width, height: bitmap.height, drawable: bitmap, close: () => bitmap.close() };
    }
  }

  const view = doc.defaultView;
  const ImageCtor = view?.Image ?? (globalThis as unknown as { Image?: typeof Image }).Image;
  if (!ImageCtor || typeof URL.createObjectURL !== 'function') {
    throw new Error('当前浏览器不支持本地照片解码，请换用最新版 Chrome、Edge 或 Safari。');
  }
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new ImageCtor();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('照片文件无法解码，请选择 JPG、PNG 或 WebP 图片。'));
      image.src = url;
    });
    const width = img.naturalWidth || img.width;
    const height = img.naturalHeight || img.height;
    return { width, height, drawable: img };
  } finally {
    URL.revokeObjectURL(url);
  }
}

function drawAndEncode(
  source: DecodedSource,
  doc: Document,
  maxDimension: number,
  quality: number,
): string {
  const { width, height } = computeStoryPhotoDimensions(source.width, source.height, maxDimension);
  const canvas = doc.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('当前环境不支持 Canvas 图像重编码。');
  ctx.fillStyle = '#F4F0E6';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(source.drawable, 0, 0, width, height);
  const result = canvas.toDataURL('image/jpeg', quality);
  if (!isSafeStoryPhotoSrc(result)) {
    throw new Error('照片重编码结果无效，请换一张 JPG 或 PNG 照片。');
  }
  return result;
}

export async function reencodeStoryPhoto(
  file: Blob,
  deps?: {
    document?: Document;
    createImageBitmap?: (blob: Blob, options?: Record<string, unknown>) => Promise<ImageBitmap>;
  },
): Promise<string> {
  if (typeof file.size === 'number' && file.size > STORY_PHOTO_MAX_SOURCE_BYTES) {
    throw new Error('照片原文件过大（超过 25MB），请先压缩后再选择。');
  }
  const doc = deps?.document ?? (typeof document !== 'undefined' ? document : undefined);
  if (!doc) throw new Error('当前环境不支持本地照片处理。');
  const defaultFactory = (blob: Blob, options?: Record<string, unknown>): Promise<ImageBitmap> =>
    options ? createImageBitmap(blob, options as ImageBitmapOptions) : createImageBitmap(blob);
  const bitmapFactory =
    deps?.createImageBitmap ??
    (typeof createImageBitmap === 'function' ? defaultFactory : undefined);

  const decoded = await decodeLocalPhoto(file, doc, bitmapFactory);
  try {
    const primary = drawAndEncode(decoded, doc, STORY_PHOTO_MAX_DIMENSION, 0.86);
    if (primary.length <= 6_000_000) return primary;
    return drawAndEncode(decoded, doc, STORY_PHOTO_FALLBACK_DIMENSION, 0.72);
  } finally {
    decoded.close?.();
  }
}
