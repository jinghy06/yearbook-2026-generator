import { STORY_SCENE_KEYS, type StorySceneKey } from '../types/yearbook';

export type StoryVisualKind = 'photo' | 'artwork' | 'texture';
export type StoryVisualLayoutMode = 'full-bleed' | 'hero' | 'split-left' | 'split-right' | 'framed';
export type StoryVisualTone = 'light' | 'warm' | 'dark';
export type StoryVisualScrim = 'none' | 'dark-gradient' | 'light-gradient' | 'paper-card';
export type StoryVisualTextPlacement = 'overlay-bottom' | 'overlay-left' | 'overlay-right' | 'adjacent' | 'below';
export type StoryVisualPriority = 'high' | 'low';

export interface StoryVisualSource {
  /** 本地运行时 URL（public 下绝对路径，纯本地，无 http(s)） */
  src: string;
  /** 相对于 public/（构建后相对于 dist/）的文件路径，供离线 HTML 读取并编码为 data:image/webp;base64,... */
  file: string;
  width: number;
  height: number;
  bytes: number;
}

export interface StoryVisualCredit {
  author: string;
  source: string;
  license: string;
  /** 不带协议 scheme 的来源定位，保证映射 JSON 中不出现 http(s) 字符串 */
  sourceRef: string;
  /** 可直接展示给用户的短署名，含示例标记 */
  label: string;
}

export interface StoryVisualLayout {
  mode: StoryVisualLayoutMode;
  tone: StoryVisualTone;
  scrim: StoryVisualScrim;
  objectPosition: string;
  mobileObjectPosition: string;
  textPlacement: StoryVisualTextPlacement;
  /** cover 为 high（对应 eager / fetchpriority=high），其余为 low（lazy） */
  priority: StoryVisualPriority;
  caption: string;
}

export interface StoryVisual {
  sceneKey: StorySceneKey;
  number: number;
  assetId: string;
  kind: 'photo' | 'artwork';
  /** 默认（桌面）路径，等于 desktop.src */
  src: string;
  alt: string;
  /** 所有默认视觉均为示例素材而非用户本人照片 */
  isExample: true;
  /** 本批素材全部为非扩散模型产出（9 张授权照片 + 3 张 Pillow 原创艺术图） */
  isAiGenerated: boolean;
  credit: StoryVisualCredit;
  desktop: StoryVisualSource;
  mobile: StoryVisualSource;
  layout: StoryVisualLayout;
}

export interface StoryVisualTexture extends StoryVisualSource {
  id: string;
  kind: 'texture';
  alt: string;
  isExample: true;
  credit: StoryVisualCredit;
}

function photoCredit(author: string, slug: string, id: number, labelExtra: string): StoryVisualCredit {
  return {
    author,
    source: 'Pexels',
    license: 'Pexels License',
    sourceRef: `pexels.com/photo/${slug}-${id}/`,
    label: `示例图 · ${labelExtra} · 摄影 ${author} / Pexels`,
  };
}

const ORIGINAL_CREDIT: StoryVisualCredit = {
  author: 'Yearbook 原创生成',
  source: 'Yearbook 原创生成 (Pillow)',
  license: 'CC0 1.0',
  sourceRef: 'scripts/generate-story-art.py',
  label: '示例视觉 · 原创生成艺术图',
};

const ENTRIES: ReadonlyArray<StoryVisual> = [
  {
    sceneKey: 'cover',
    number: 1,
    assetId: 'cover-journal-window',
    kind: 'photo',
    src: '/story-visuals/cover-journal-window-desktop.webp',
    alt: '窗边圆桌上一本摊开的空白手账和一支笔，自然光落在纸面上',
    isExample: true,
    isAiGenerated: false,
    credit: photoCredit('Letícia Alvares', 'open-journal-on-wooden-table-by-a-window', 37323039, '非本人实拍'),
    desktop: { file: 'story-visuals/cover-journal-window-desktop.webp', src: '/story-visuals/cover-journal-window-desktop.webp', width: 1280, height: 1600, bytes: 42122 },
    mobile: { file: 'story-visuals/cover-journal-window-mobile.webp', src: '/story-visuals/cover-journal-window-mobile.webp', width: 960, height: 1200, bytes: 28546 },
    layout: {
      mode: 'hero',
      tone: 'light',
      scrim: 'paper-card',
      objectPosition: '50% 56%',
      mobileObjectPosition: '50% 57%',
      textPlacement: 'adjacent',
      priority: 'high',
      caption: '示例图（非本人实拍）：窗边摊开的手账，像还没写满的一年。',
    },
  },
  {
    sceneKey: 'beginning',
    number: 2,
    assetId: 'beginning-sprout-print',
    kind: 'artwork',
    src: '/story-visuals/beginning-art-desktop.webp',
    alt: '暖纸套色版画：朱红圆日与光芒下，深绿新芽从黑色地平线破土生长',
    isExample: true,
    isAiGenerated: false,
    credit: { ...ORIGINAL_CREDIT },
    desktop: { file: 'story-visuals/beginning-art-desktop.webp', src: '/story-visuals/beginning-art-desktop.webp', width: 1600, height: 1200, bytes: 92388 },
    mobile: { file: 'story-visuals/beginning-art-mobile.webp', src: '/story-visuals/beginning-art-mobile.webp', width: 960, height: 1200, bytes: 62020 },
    layout: {
      mode: 'split-left',
      tone: 'light',
      scrim: 'none',
      objectPosition: '50% 50%',
      mobileObjectPosition: '50% 50%',
      textPlacement: 'adjacent',
      priority: 'low',
      caption: '示例视觉（原创生成）：新芽与初日，对应一年里那些被记下的第一次。',
    },
  },
  {
    sceneKey: 'ritual',
    number: 3,
    assetId: 'ritual-coffee-pour',
    kind: 'photo',
    src: '/story-visuals/ritual-coffee-pour-desktop.webp',
    alt: '木桌上法压壶正往白瓷杯里倒咖啡，旁边放着胶片相机、胶卷和小本子',
    isExample: true,
    isAiGenerated: false,
    credit: photoCredit('Rachel Claire', 'coffee-pouring-in-cup-placed-on-messy-table', 4997826, '非本人实拍'),
    desktop: { file: 'story-visuals/ritual-coffee-pour-desktop.webp', src: '/story-visuals/ritual-coffee-pour-desktop.webp', width: 1600, height: 1067, bytes: 132596 },
    mobile: { file: 'story-visuals/ritual-coffee-pour-mobile.webp', src: '/story-visuals/ritual-coffee-pour-mobile.webp', width: 960, height: 1200, bytes: 95430 },
    layout: {
      mode: 'full-bleed',
      tone: 'warm',
      scrim: 'dark-gradient',
      objectPosition: '44% 50%',
      mobileObjectPosition: '42% 50%',
      textPlacement: 'overlay-bottom',
      priority: 'low',
      caption: '示例图（非本人实拍）：反复冲泡的那杯日常，木桌与胶片机陪在身边。',
    },
  },
  {
    sceneKey: 'night',
    number: 4,
    assetId: 'night-desk-lamp',
    kind: 'photo',
    src: '/story-visuals/night-desk-lamp-desktop.webp',
    alt: '深夜黑暗房间里一盏台灯照亮桌上的笔记本电脑屏幕',
    isExample: true,
    isAiGenerated: false,
    credit: photoCredit('Olaseni Omoare', 'moody-workspace-with-laptop-and-lamp', 30231780, '非本人实拍'),
    desktop: { file: 'story-visuals/night-desk-lamp-desktop.webp', src: '/story-visuals/night-desk-lamp-desktop.webp', width: 1200, height: 1500, bytes: 135760 },
    mobile: { file: 'story-visuals/night-desk-lamp-mobile.webp', src: '/story-visuals/night-desk-lamp-mobile.webp', width: 960, height: 1200, bytes: 60394 },
    layout: {
      mode: 'split-right',
      tone: 'dark',
      scrim: 'none',
      objectPosition: '42% 68%',
      mobileObjectPosition: '42% 68%',
      textPlacement: 'adjacent',
      priority: 'low',
      caption: '示例图（非本人实拍）：夜里还亮着的那盏台灯和屏幕。',
    },
  },
  {
    sceneKey: 'ordinary-day',
    number: 5,
    assetId: 'ordinary-day-bicycle',
    kind: 'photo',
    src: '/story-visuals/ordinary-day-bicycle-desktop.webp',
    alt: '阳光斜照的白墙与楼梯旁停着一辆单车，地面拉出长长的影子',
    isExample: true,
    isAiGenerated: false,
    credit: photoCredit('Emmanuel Codden', 'a-bicycle-by-the-wall-in-town', 15352508, '非本人实拍'),
    desktop: { file: 'story-visuals/ordinary-day-bicycle-desktop.webp', src: '/story-visuals/ordinary-day-bicycle-desktop.webp', width: 1600, height: 1067, bytes: 246592 },
    mobile: { file: 'story-visuals/ordinary-day-bicycle-mobile.webp', src: '/story-visuals/ordinary-day-bicycle-mobile.webp', width: 960, height: 1200, bytes: 143106 },
    layout: {
      mode: 'framed',
      tone: 'light',
      scrim: 'none',
      objectPosition: '42% 52%',
      mobileObjectPosition: '30% 56%',
      textPlacement: 'below',
      priority: 'low',
      caption: '示例图（非本人实拍）：阳光、白墙和停在路边的单车，普通一天的切面。',
    },
  },
  {
    sceneKey: 'footprint',
    number: 6,
    assetId: 'footprint-train-window',
    kind: 'photo',
    src: '/story-visuals/footprint-train-window-desktop.webp',
    alt: '列车车窗外的山野风景掠过，窗下小桌放着两杯热饮，光斑落在桌面上',
    isExample: true,
    isAiGenerated: false,
    credit: photoCredit('Darya Grey_Owl', 'table-in-train', 18492252, '非本人实拍'),
    desktop: { file: 'story-visuals/footprint-train-window-desktop.webp', src: '/story-visuals/footprint-train-window-desktop.webp', width: 1200, height: 1500, bytes: 63846 },
    mobile: { file: 'story-visuals/footprint-train-window-mobile.webp', src: '/story-visuals/footprint-train-window-mobile.webp', width: 960, height: 1200, bytes: 44166 },
    layout: {
      mode: 'split-left',
      tone: 'dark',
      scrim: 'none',
      objectPosition: '50% 56%',
      mobileObjectPosition: '50% 57%',
      textPlacement: 'adjacent',
      priority: 'low',
      caption: '示例图（非本人实拍）：车窗掠过陌生风景，小桌上的两杯热饮见证路途。',
    },
  },
  {
    sceneKey: 'objects',
    number: 7,
    assetId: 'objects-cobbler-repair',
    kind: 'photo',
    src: '/story-visuals/objects-cobbler-repair-desktop.webp',
    alt: '修鞋匠俯身用双手修补一只旧鞋，周围摆满锤子和锥子等工具',
    isExample: true,
    isAiGenerated: false,
    credit: photoCredit('Abdul basit', 'traditional-cobbler-repairing-old-shoe-in-workshop', 29828535, '非本人实拍'),
    desktop: { file: 'story-visuals/objects-cobbler-repair-desktop.webp', src: '/story-visuals/objects-cobbler-repair-desktop.webp', width: 1440, height: 1440, bytes: 357134 },
    mobile: { file: 'story-visuals/objects-cobbler-repair-mobile.webp', src: '/story-visuals/objects-cobbler-repair-mobile.webp', width: 960, height: 1200, bytes: 255178 },
    layout: {
      mode: 'split-right',
      tone: 'warm',
      scrim: 'none',
      objectPosition: '46% 50%',
      mobileObjectPosition: '48% 60%',
      textPlacement: 'adjacent',
      priority: 'low',
      caption: '示例图（非本人实拍）：旧鞋与手上的工具，对应修过、留过或转手的物件。',
    },
  },
  {
    sceneKey: 'delegation',
    number: 8,
    assetId: 'delegation-woven-threads',
    kind: 'artwork',
    src: '/story-visuals/delegation-art-desktop.webp',
    alt: '朱红与深绿两组织带上下交错编织成经纬纹理，边缘散出流苏线头',
    isExample: true,
    isAiGenerated: false,
    credit: { ...ORIGINAL_CREDIT },
    desktop: { file: 'story-visuals/delegation-art-desktop.webp', src: '/story-visuals/delegation-art-desktop.webp', width: 1600, height: 1100, bytes: 288582 },
    mobile: { file: 'story-visuals/delegation-art-mobile.webp', src: '/story-visuals/delegation-art-mobile.webp', width: 960, height: 1200, bytes: 218866 },
    layout: {
      mode: 'framed',
      tone: 'light',
      scrim: 'none',
      objectPosition: '50% 50%',
      mobileObjectPosition: '50% 50%',
      textPlacement: 'below',
      priority: 'low',
      caption: '示例视觉（原创生成）：红绿两股线一来一回交织，像和 Agent 的一轮轮来回。',
    },
  },
  {
    sceneKey: 'rescue',
    number: 9,
    assetId: 'rescue-kintsugi-gold',
    kind: 'photo',
    src: '/story-visuals/rescue-kintsugi-gold-desktop.webp',
    alt: '深色背景前的浅色陶瓷瓶，瓶身裂纹用金色金缮工艺修补成金色纹路',
    isExample: true,
    isAiGenerated: false,
    credit: photoCredit('Eky Rima Nurya Ganda', 'ceramic-object-on-display', 15050454, '非本人实拍'),
    desktop: { file: 'story-visuals/rescue-kintsugi-gold-desktop.webp', src: '/story-visuals/rescue-kintsugi-gold-desktop.webp', width: 1200, height: 1600, bytes: 45596 },
    mobile: { file: 'story-visuals/rescue-kintsugi-gold-mobile.webp', src: '/story-visuals/rescue-kintsugi-gold-mobile.webp', width: 960, height: 1280, bytes: 31748 },
    layout: {
      mode: 'split-left',
      tone: 'dark',
      scrim: 'none',
      objectPosition: '52% 50%',
      mobileObjectPosition: '52% 50%',
      textPlacement: 'adjacent',
      priority: 'low',
      caption: '示例图（非本人实拍）：碎裂处用金重新接上，像翻车之后又跑通的那次救场。',
    },
  },
  {
    sceneKey: 'keep-release',
    number: 10,
    assetId: 'keep-release-drawers',
    kind: 'photo',
    src: '/story-visuals/keep-release-drawers-desktop.webp',
    alt: '一排排带标签框和金属把手的旧木抽屉整齐排列，木纹温润',
    isExample: true,
    isAiGenerated: false,
    credit: photoCredit('Monstera Production', 'many-identical-wooden-boxes-with-round-handles', 7794456, '非本人实拍'),
    desktop: { file: 'story-visuals/keep-release-drawers-desktop.webp', src: '/story-visuals/keep-release-drawers-desktop.webp', width: 1600, height: 1067, bytes: 221160 },
    mobile: { file: 'story-visuals/keep-release-drawers-mobile.webp', src: '/story-visuals/keep-release-drawers-mobile.webp', width: 960, height: 1200, bytes: 159748 },
    layout: {
      mode: 'full-bleed',
      tone: 'warm',
      scrim: 'paper-card',
      objectPosition: '50% 50%',
      mobileObjectPosition: '48% 50%',
      textPlacement: 'overlay-left',
      priority: 'low',
      caption: '示例图（非本人实拍）：一排排木抽屉，有些项目接着做，有些先收进去。',
    },
  },
  {
    sceneKey: 'memory',
    number: 11,
    assetId: 'memory-wax-seal-letter',
    kind: 'photo',
    src: '/story-visuals/memory-wax-seal-letter-desktop.webp',
    alt: '木桌上的浅色信封盖着深色火漆封印，周围铺着旧明信片和干花叶',
    isExample: true,
    isAiGenerated: false,
    credit: photoCredit('Nur Yilmaz', 'old-envelope-and-a-letter-on-a-desk', 10834124, '非本人实拍'),
    desktop: { file: 'story-visuals/memory-wax-seal-letter-desktop.webp', src: '/story-visuals/memory-wax-seal-letter-desktop.webp', width: 1200, height: 1500, bytes: 229052 },
    mobile: { file: 'story-visuals/memory-wax-seal-letter-mobile.webp', src: '/story-visuals/memory-wax-seal-letter-mobile.webp', width: 960, height: 1200, bytes: 123262 },
    layout: {
      mode: 'split-right',
      tone: 'warm',
      scrim: 'none',
      objectPosition: '42% 48%',
      mobileObjectPosition: '42% 48%',
      textPlacement: 'adjacent',
      priority: 'low',
      caption: '示例图（非本人实拍）：封上火漆的信封，像有些只留给自己的一页。',
    },
  },
  {
    sceneKey: 'signature',
    number: 12,
    assetId: 'signature-ink-seal',
    kind: 'artwork',
    src: '/story-visuals/signature-art-desktop.webp',
    alt: '手工纸面上一笔墨色干笔圆相与一笔签名式弧线，右下方钤着朱红几何印章',
    isExample: true,
    isAiGenerated: false,
    credit: { ...ORIGINAL_CREDIT },
    desktop: { file: 'story-visuals/signature-art-desktop.webp', src: '/story-visuals/signature-art-desktop.webp', width: 1600, height: 1100, bytes: 231336 },
    mobile: { file: 'story-visuals/signature-art-mobile.webp', src: '/story-visuals/signature-art-mobile.webp', width: 960, height: 1200, bytes: 156526 },
    layout: {
      mode: 'full-bleed',
      tone: 'light',
      scrim: 'none',
      objectPosition: '50% 50%',
      mobileObjectPosition: '50% 50%',
      textPlacement: 'overlay-left',
      priority: 'low',
      caption: '示例视觉（原创生成）：一笔墨与一方朱印，为这一年落款。',
    },
  },
];

function freezeVisual(v: StoryVisual): StoryVisual {
  return Object.freeze({
    ...v,
    credit: Object.freeze({ ...v.credit }),
    desktop: Object.freeze({ ...v.desktop }),
    mobile: Object.freeze({ ...v.mobile }),
    layout: Object.freeze({ ...v.layout }),
  });
}

const FROZEN_LIST = ENTRIES.map(freezeVisual);

export const STORY_VISUALS: Readonly<Record<StorySceneKey, StoryVisual>> = Object.freeze(
  Object.fromEntries(FROZEN_LIST.map((v) => [v.sceneKey, v])) as Record<StorySceneKey, StoryVisual>,
);

export const STORY_VISUAL_LIST: readonly StoryVisual[] = Object.freeze(
  STORY_SCENE_KEYS.map((key) => STORY_VISUALS[key]),
);

export const STORY_VISUAL_TEXTURES: readonly StoryVisualTexture[] = Object.freeze([
  Object.freeze({
    id: 'paper-grain',
    kind: 'texture',
    src: '/story-visuals/paper-grain-texture.webp',
    file: 'story-visuals/paper-grain-texture.webp',
    width: 1024,
    height: 1024,
    bytes: 73232,
    alt: '温暖的米色手工纸纹理，带细腻纤维与自然斑驳',
    isExample: true,
    credit: Object.freeze({
      ...ORIGINAL_CREDIT,
      label: '原创生成纸纹背景 · 可平铺',
    }),
  }),
]);

export function getStoryVisual(key: StorySceneKey): StoryVisual {
  const visual = STORY_VISUALS[key];
  if (!visual) {
    throw new Error(`未知的故事场景视觉 key: ${String(key)}`);
  }
  return visual;
}
