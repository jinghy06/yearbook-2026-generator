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
  totalScenes?: number;
  resolveArt: (key: StorySceneKey) => string;
  resolveBadgeBg: () => string;
  actionSlot?: ReactNode;
  topExtraSlot?: ReactNode;
}

const SCENE_TITLES: Record<StorySceneKey, string> = {
  cover: '年度agent报告',
  beginning: '消费图鉴',
  ritual: '活力轨迹',
  night: '夜间时刻',
  'ordinary-day': '平常一天',
  footprint: '旅行切片',
  objects: '物品档案',
  delegation: 'Agent 协作',
  rescue: '学习收获',
  'keep-release': '项目作品',
  memory: '生活手记',
  signature: '年度落款',
};

export function agentExhibitTitle(key: StorySceneKey): string {
  return SCENE_TITLES[key];
}

function PaintMarks() {
  return (
    <div className="agent-paint-marks" aria-hidden="true">
      <i className="agent-mark agent-mark-a" />
      <i className="agent-mark agent-mark-b" />
      <i className="agent-mark agent-mark-c" />
      <i className="agent-mark agent-mark-d" />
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
  totalScenes = 10,
  resolveArt,
  actionSlot,
}: MuseumSceneContentProps) {
  const { scene } = item;
  const HeadTag = scene.number === 1 ? 'h1' : 'h2';
  const photo = item.userPhoto;
  const title = agentExhibitTitle(scene.id);

  if (scene.id === 'cover') {
    return (
      <div className="story-scene-inner museum-scene-inner museum-inner-cover agent-layout-cover">
        <PaintMarks />
        <header className="museum-cover-head">
          <p className="museum-cover-eyebrow">{year} · LIFE IN REVIEW</p>
          {isDemo ? <span className="museum-demo-pill">虚构演示</span> : null}
          <p className="museum-cover-bigtitle">年度<span>agent</span>报告</p>
          <HeadTag className="story-headline museum-cover-subtitle">{scene.headline}</HeadTag>
        </header>

        <div className={`museum-art-wrap cover-art-wrap ${photo ? 'has-photo' : ''}`}>
          <div className="museum-cover-halo" aria-hidden="true" />
          <img className="museum-art-img cover-art" src={resolveArt('cover')} alt="年度生活的平面彩绘" loading="eager" />
          {photo ? <figure className="museum-photo-card cover-photo-card story-photo-figure"><img src={photo.src} alt={photo.caption || '封面本人照片'} /><figcaption>{photo.caption || '本人照片'}</figcaption></figure> : null}
          <div className="museum-ticket-stub-card" aria-hidden="true"><span>ANNUAL REPORT</span><strong>{year}</strong><i /></div>
        </div>

        <div className="life-cover-total"><strong>{item.bigValue}</strong><span>{item.bigUnit}</span></div>
        <div className="life-cover-topics">
          {item.stats.map((stat, index) => <div key={stat.label} data-index={index}><span>{stat.label}</span><strong>{stat.value}</strong></div>)}
        </div>
        <div className="museum-cover-bottom">{actionSlot}</div>
      </div>
    );
  }

  if (scene.id === 'signature') {
    const p = persona;
    return (
      <div className="story-scene-inner museum-scene-inner museum-inner-persona agent-layout-signature">
        <PaintMarks />
        <header className="museum-persona-head">
          <p className="museum-persona-kicker">{year} · FINAL PAGE {isDemo ? <span className="museum-demo-pill">虚构演示</span> : null}</p>
          <p className="museum-persona-heading">{title}</p>
          <HeadTag className="story-headline museum-persona-lead">{scene.headline}</HeadTag>
        </header>
        <div className="museum-persona-card" data-persona-id={p?.id ?? 'default'}>
          <div className="museum-persona-ribbon" aria-hidden="true" />
          <img className="museum-art-img museum-persona-medal-img" src={resolveArt('signature')} alt="年度落款平面彩绘" />
          <div className="museum-persona-inner">
            <div className="museum-persona-topline"><span className="museum-persona-badge">{p?.badge ?? '年度纪念章'}</span><span className="museum-persona-no">NO.{year}-{String(personaIndex).padStart(2, '0')}</span></div>
            <h3 className="museum-persona-title">{p?.title ?? '亲笔落款人'}</h3>
            <p className="life-persona-subtitle">{p?.subtitle ?? `${year}，由你落款`}</p>
            <div className="museum-persona-metrics">
              {(p?.metrics ?? [{ label: '年份', value: String(year) }]).slice(0, 2).map((metric) => <div key={metric.label}><span>{metric.label}</span><strong>{metric.value}</strong></div>)}
            </div>
            <div className="museum-persona-foot"><span className="museum-persona-at">@ {year} 年度agent报告</span></div>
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
        <p className="museum-exhibit-kicker">{scene.indexLabel} / {String(totalScenes).padStart(2, '0')}</p>
        <p className="museum-exhibit-title">{title}</p>
        <HeadTag className="story-headline museum-headline">{scene.headline}</HeadTag>
      </header>

      <div className={`museum-art-wrap ${photo ? 'has-photo' : ''} art-${scene.id}`}>
        <img className="museum-art-img" src={resolveArt(scene.id)} alt={`${title}平面彩绘`} loading={scene.number < 4 ? 'eager' : 'lazy'} />
        {photo ? <figure className="museum-photo-card story-photo-figure"><img src={photo.src} alt={photo.caption || `${scene.title}本人照片`} /><figcaption>{photo.caption || '本人照片'}</figcaption></figure> : null}
      </div>

      <div className="museum-bigstat">
        <div className="museum-bigstat-main"><strong>{item.bigValue}</strong>{item.bigUnit ? <span className="museum-bigstat-unit">{item.bigUnit}</span> : null}</div>
        <p>{item.bigLabel}</p>
      </div>

      <div className="museum-viz-card"><MuseumViz viz={item.viz} /></div>

      <div className="life-stat-strip">
        {item.stats.slice(0, 3).map((stat) => <div key={stat.label}><span>{stat.label}</span><strong>{stat.value}</strong></div>)}
      </div>

      {item.events.length > 0 ? (
        <div className="life-event-strip" aria-label={`${scene.title}具体记录`}>
          {item.events.slice(0, 3).map((event, index) => (
            <article key={event.id} className="life-event-card" data-index={index}>
              <time>{event.date}</time>
              <h3>{event.title}</h3>
              {event.value ? <p>{event.value}</p> : null}
            </article>
          ))}
        </div>
      ) : null}

      {actionSlot ? <div className="museum-scene-bottom-actions">{actionSlot}</div> : null}
    </div>
  );
}
