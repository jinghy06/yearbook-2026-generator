import type { ReactNode } from 'react';
import type { StorySceneKey } from '../../types/yearbook';
import type { PersonaCandidate, SceneShowcase } from '../../lib/storyShowcase';
import { MuseumViz } from './MuseumViz';

export interface MuseumSceneContentProps {
  item: SceneShowcase;
  year: number;
  isDemo: boolean;
  isOverridden?: boolean;
  persona?: PersonaCandidate;
  personaIndex?: number;
  resolveArt: (key: StorySceneKey) => string;
  resolveBadgeBg: () => string;
  actionSlot?: ReactNode;
  topExtraSlot?: ReactNode;
}

const SCENE_TITLES: Record<StorySceneKey, string> = {
  cover: '年度agent报告',
  beginning: '时间初印',
  ritual: '日常成诗',
  night: '那晚',
  'ordinary-day': '一日星轨',
  footprint: '山河有迹',
  objects: '旧物新章',
  delegation: '人机合拍',
  rescue: '裂痕镀金',
  'keep-release': '留下与放下',
  memory: '琥珀私语',
  signature: '年度称号',
};

const BIG_LABELS: Partial<Record<StorySceneKey, string>> = {
  beginning: '时间锚点',
  ritual: '重复记录',
  night: '夜间时刻',
  'ordinary-day': '当日记录',
  footprint: '点亮城市',
  objects: '回头判词',
  delegation: '对话轮次',
  rescue: '救场率',
  'keep-release': '登记项目',
  memory: '手写月份',
};

export function agentExhibitTitle(key: StorySceneKey): string {
  return SCENE_TITLES[key];
}

function headlineFor(item: SceneShowcase, year: number, isOverridden: boolean): string {
  const { scene } = item;
  if (isOverridden) return scene.headline;
  if (scene.id === 'memory' && scene.lines[0]) return scene.lines[0];
  if (scene.status === 'awaiting_input') {
    if (scene.id === 'memory') return '这一页，等你写。';
    return '这一页，先留白。';
  }
  const headlines: Partial<Record<StorySceneKey, string>> = {
    cover: `${year}，和 Agent 一起走过。`,
    beginning: '三个第一次，有了坐标。',
    ritual: '重复的小事，成了日常。',
    night: '还在和 Agent 改东西。',
    'ordinary-day': '普通一天，也有刻度。',
    footprint: '城市，被一一点亮。',
    objects: '旧物，也有新章。',
    delegation: '你发令，它奔跑。',
    rescue: '裂开了，也能修好。',
    'keep-release': '继续，或放下。',
    signature: `${year}，落款是你。`,
  };
  return headlines[scene.id] ?? scene.headline;
}

function PaintMarks() {
  return (
    <div className="agent-paint-marks" aria-hidden="true">
      <i className="agent-mark agent-mark-a" />
      <i className="agent-mark agent-mark-b" />
      <i className="agent-mark agent-mark-c" />
    </div>
  );
}

export function MuseumSceneContent({
  item,
  year,
  isDemo,
  isOverridden = false,
  persona,
  personaIndex = 1,
  resolveArt,
  actionSlot,
}: MuseumSceneContentProps) {
  const { scene } = item;
  const HeadTag = scene.number === 1 ? 'h1' : 'h2';
  const photo = item.userPhoto;
  const title = agentExhibitTitle(scene.id);
  const headline = headlineFor(item, year, isOverridden);

  if (scene.id === 'cover') {
    return (
      <div className="story-scene-inner museum-scene-inner museum-inner-cover agent-layout-cover">
        <PaintMarks />
        <header className="museum-cover-head">
          <p className="museum-cover-eyebrow">{year} · AGENT IN REVIEW</p>
          {isDemo ? <span className="museum-demo-pill">虚构演示</span> : null}
          <p className="museum-cover-bigtitle">年度<span>agent</span>报告</p>
          <HeadTag className="story-headline museum-cover-subtitle">{headline}</HeadTag>
        </header>

        <div className={`museum-art-wrap cover-art-wrap ${photo ? 'has-photo' : ''}`}>
          <div className="museum-cover-halo" aria-hidden="true" />
          <img
            className="museum-art-img cover-art"
            src={resolveArt('cover')}
            alt="人物与 Agent 抛起彩纸的平面彩绘"
            loading="eager"
          />
          {photo ? (
            <figure className="museum-photo-card cover-photo-card story-photo-figure">
              <img src={photo.src} alt={photo.caption || '封面本人照片'} />
              <figcaption><span className="museum-photo-badge">本人照片</span>{photo.caption ? ` · ${photo.caption}` : ''}</figcaption>
            </figure>
          ) : null}
          <div className="museum-ticket-stub-card" aria-hidden="true">
            <span>ANNUAL REPORT</span>
            <strong>{year}</strong>
            <i />
          </div>
        </div>

        <div className="museum-cover-bottom">
          <p className="museum-motto">把协作，翻成故事。</p>
          {actionSlot}
          <p className="museum-cover-note">{item.bigValue} {item.bigUnit} 时间锚点</p>
        </div>
      </div>
    );
  }

  if (scene.id === 'signature') {
    const p = persona;
    return (
      <div className="story-scene-inner museum-scene-inner museum-inner-persona agent-layout-signature">
        <PaintMarks />
        <header className="museum-persona-head">
          <p className="museum-persona-kicker">{year} · FINAL CHAPTER {isDemo ? <span className="museum-demo-pill">虚构演示</span> : null}</p>
          <p className="museum-persona-heading">{title}</p>
          <HeadTag className="story-headline museum-persona-lead">{headline}</HeadTag>
        </header>

        <div className="museum-persona-card" data-persona-id={p?.id ?? 'default'}>
          <div className="museum-persona-ribbon" aria-hidden="true" />
          <img className="museum-art-img museum-persona-medal-img" src={resolveArt('signature')} alt="人物与 Agent 共同落款的平面彩绘" />
          <div className="museum-persona-inner">
            <div className="museum-persona-topline">
              <span className="museum-persona-badge">{p?.badge ?? '年度特藏章'}</span>
              <span className="museum-persona-no">NO.{year}-{String(personaIndex).padStart(2, '0')}</span>
            </div>
            <h3 className="museum-persona-title">{p?.title ?? '亲笔落款人'}</h3>
            <div className="museum-persona-metrics">
              {(p?.metrics ?? [{ label: '落款年份', value: String(year) }]).slice(0, 2).map((m) => (
                <div key={m.label}><span>{m.label}</span><strong>{m.value}</strong></div>
              ))}
            </div>
            <div className="museum-persona-foot">
              <span className="museum-persona-at">@ {year} 年度agent报告</span>
            </div>
          </div>
        </div>

        <div className="museum-persona-actions">{actionSlot}</div>
      </div>
    );
  }

  return (
    <div className={`story-scene-inner museum-scene-inner museum-layout-${scene.id}`}>
      <PaintMarks />
      <header className="museum-scene-head">
        <div className="museum-tag-row">
          {isDemo ? <span className="museum-demo-pill">虚构演示</span> : null}
          {isOverridden ? <span className="museum-edited-pill">本人改写</span> : null}
        </div>
        <p className="museum-exhibit-kicker">{scene.indexLabel} / 12</p>
        <p className="museum-exhibit-title">{title}</p>
        <HeadTag className={`story-headline museum-headline${scene.id === 'memory' ? ' museum-quote' : ''}`}>{headline}</HeadTag>
      </header>

      <div className={`museum-art-wrap ${photo ? 'has-photo' : ''} art-${scene.id}`}>
        <div className="museum-pedestal-glow" aria-hidden="true" />
        <img
          className="museum-art-img"
          src={resolveArt(scene.id)}
          alt={`${title}平面彩绘`}
          loading={scene.number < 4 ? 'eager' : 'lazy'}
        />
        {photo ? (
          <figure className="museum-photo-card story-photo-figure">
            <img src={photo.src} alt={photo.caption || `${scene.title}本人照片`} />
            <figcaption><span className="museum-photo-badge">本人照片</span>{photo.caption ? ` · ${photo.caption}` : ''}</figcaption>
          </figure>
        ) : null}
      </div>

      <div className="museum-bigstat">
        <div className="museum-bigstat-main">
          <strong>{item.bigValue}</strong>
          {item.bigUnit ? <span className="museum-bigstat-unit">{item.bigUnit}</span> : null}
        </div>
        <p>{BIG_LABELS[scene.id] ?? ''}</p>
      </div>

      <div className={`museum-viz-card ${item.hasData ? '' : 'is-empty'}`}>
        <MuseumViz viz={item.viz} />
        {!item.hasData && item.status === 'awaiting_input' ? <p className="museum-empty-hint">待补录</p> : null}
      </div>

      {actionSlot ? <div className="museum-scene-bottom-actions">{actionSlot}</div> : null}
    </div>
  );
}
