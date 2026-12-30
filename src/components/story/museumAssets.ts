import type { StorySceneKey } from '../../types/yearbook';

export const MUSEUM_BADGE_BG_FILE = 'museum-art/badge-bg.webp';

export function resolveMuseumFileUrl(file: string, baseUrl = import.meta.env.BASE_URL): string {
  const cleanBase = (baseUrl || '/').replace(/\/+$/, '');
  const cleanFile = file.replace(/^\/+/, '');
  return cleanBase ? `${cleanBase}/${cleanFile}` : `/${cleanFile}`;
}

export function museumArtFile(key: StorySceneKey): string {
  return `museum-art/${key}.webp`;
}
