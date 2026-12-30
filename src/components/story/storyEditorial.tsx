import type { CSSProperties, ReactNode } from 'react';
import { getStoryVisual, type StoryVisual } from '../../lib/storyVisuals';
import type { StoryPhoto, StoryScene, StorySceneKey } from '../../types/yearbook';
import { StoryMotif } from './storyMotifs';

export const STORY_SCENE_LAYOUTS = [
  'cover-fullbleed',
  'hero-ticket',
  'split-left',
  'night-immersive',
  'triptych-collage',
  'footprint-route',
  'object-stage',
  'weave-frame',
  'before-after',
  'project-index',
  'polaroid-wide',
  'memory-wall',
] as const;

export type StoryEditorialLayout = (typeof STORY_SCENE_LAYOUTS)[number];

export const STORY_LAYOUT_BY_SCENE_KEY: Readonly<Record<StorySceneKey, StoryEditorialLayout>> = {
  cover: 'cover-fullbleed',
  beginning: 'hero-ticket',
  ritual: 'split-left',
  night: 'night-immersive',
  'ordinary-day': 'triptych-collage',
  footprint: 'footprint-route',
  objects: 'object-stage',
  delegation: 'weave-frame',
  rescue: 'before-after',
  'keep-release': 'project-index',
  memory: 'polaroid-wide',
  signature: 'memory-wall',
};

export function isFullBleedStoryLayout(layout: StoryEditorialLayout): boolean {
  return layout === 'cover-fullbleed' || layout === 'night-immersive';
}

export function isDarkStoryLayout(layout: StoryEditorialLayout): boolean {
  return isFullBleedStoryLayout(layout);
}

export function resolveStoryAssetUrl(src: string, baseUrl = import.meta.env.BASE_URL): string {
  const cleanBase = (baseUrl || '/').replace(/\/+$/, '');
  const cleanSrc = src.replace(/^\/+/, '');
  return cleanBase ? `${cleanBase}/${cleanSrc}` : `/${cleanSrc}`;
}

type ObjectPositionStyle = CSSProperties & {
  '--story-object-position'?: string;
  '--story-mobile-object-position'?: string;
};

function objectPositionStyle(desktop: string, mobile = desktop): ObjectPositionStyle {
  return { '--story-object-position': desktop, '--story-mobile-object-position': mobile };
}

interface LocalVisualPictureProps {
  visual: StoryVisual;
  isFirst?: boolean;
  decorative?: boolean;
  cropDesktop?: string;
  cropMobile?: string;
  className?: string;
}

export function LocalVisualPicture({
  visual,
  isFirst = false,
  decorative = false,
  cropDesktop,
  cropMobile,
  className,
}: LocalVisualPictureProps) {
  const pos = cropDesktop
    ? objectPositionStyle(cropDesktop, cropMobile ?? cropDesktop)
    : objectPositionStyle(visual.layout.objectPosition, visual.layout.mobileObjectPosition);
  return (
    <picture className={className ? `story-picture ${className}` : 'story-picture'}>
      <source media="(max-width: 760px)" srcSet={resolveStoryAssetUrl(visual.mobile.src)} />
      <img
        className="story-visual-img"
        src={resolveStoryAssetUrl(visual.desktop.src)}
        width={visual.desktop.width}
        height={visual.desktop.height}
        alt={decorative ? '' : visual.alt}
        aria-hidden={decorative ? true : undefined}
        loading={isFirst ? 'eager' : 'lazy'}
        fetchPriority={isFirst ? 'high' : 'low'}
        decoding="async"
        style={pos}
      />
    </picture>
  );
}

interface UserPhotoImageProps {
  photo: StoryPhoto;
  sceneTitle: string;
  isFirst?: boolean;
  decorative?: boolean;
}

function UserPhotoImage({ photo, sceneTitle, isFirst = false, decorative = false }: UserPhotoImageProps) {
  return (
    <img
      className="story-visual-img story-user-photo-img"
      src={photo.src}
      alt={decorative ? '' : (photo.caption || `${sceneTitle} · 本人本地照片`)}
      aria-hidden={decorative ? true : undefined}
      loading={isFirst ? 'eager' : 'lazy'}
      fetchPriority={isFirst ? 'high' : 'low'}
      decoding="async"
    />
  );
}

interface MainVisualFigureProps {
  scene: StoryScene;
  visual: StoryVisual;
  userPhoto?: StoryPhoto;
  isDemo: boolean;
  isFirst: boolean;
  className?: string;
  captionClassName?: string;
  showCaptionText?: boolean;
  overlay?: ReactNode;
}

function MainVisualFigure({
  scene,
  visual,
  userPhoto,
  isDemo,
  isFirst,
  className = '',
  captionClassName = '',
  showCaptionText = true,
  overlay,
}: MainVisualFigureProps) {
  const classes = ['story-photo-figure', 'story-visual-figure', className].filter(Boolean).join(' ');
  return (
    <figure className={classes}>
      <div className="story-figure-stage">
        {userPhoto ? (
          <UserPhotoImage photo={userPhoto} sceneTitle={scene.title} isFirst={isFirst} />
        ) : (
          <LocalVisualPicture visual={visual} isFirst={isFirst} />
        )}
        {overlay}
      </div>
      <figcaption className={['story-visual-caption', captionClassName].filter(Boolean).join(' ')}>
        {userPhoto ? (
          <>
            <span className="story-user-badge">本人照片</span>
            {userPhoto.caption ? <span className="story-visual-caption-text">{userPhoto.caption}</span> : null}
          </>
        ) : (
          <>
            <span className="story-visual-badge">{isDemo ? '示例配图' : '意象图'}</span>
            {showCaptionText ? <span className="story-visual-caption-text">{visual.layout.caption}</span> : null}
          </>
        )}
      </figcaption>
    </figure>
  );
}

function DecorativeVisual({
  visual,
  userPhoto,
  cropDesktop,
  cropMobile,
  className,
}: {
  visual: StoryVisual;
  userPhoto?: StoryPhoto;
  cropDesktop: string;
  cropMobile?: string;
  className: string;
}) {
  return (
    <div className={className}>
      {userPhoto ? (
        <img
          className="story-visual-img"
          src={userPhoto.src}
          alt=""
          aria-hidden="true"
          loading="lazy"
          fetchPriority="low"
          decoding="async"
        />
      ) : (
        <LocalVisualPicture
          visual={visual}
          isFirst={false}
          decorative
          cropDesktop={cropDesktop}
          cropMobile={cropMobile}
        />
      )}
    </div>
  );
}

export interface StoryEditorialVisualsProps {
  scene: StoryScene;
  previousScenes: readonly StoryScene[];
  year: number;
  isDemo: boolean;
}

export function StoryEditorialVisuals({ scene, previousScenes, year, isDemo }: StoryEditorialVisualsProps) {
  const layout = STORY_LAYOUT_BY_SCENE_KEY[scene.id];
  const visual = getStoryVisual(scene.id);
  const userPhoto = scene.photos[0];
  const isFirst = scene.number === 1;
  const figProps = { scene, visual, userPhoto, isDemo, isFirst };

  switch (layout) {
    case 'cover-fullbleed':
      return (
        <MainVisualFigure
          {...figProps}
          className="story-cover-stage story-cover-stage-full"
          captionClassName="story-visual-caption-overlay"
          showCaptionText={false}
        />
      );
    case 'night-immersive':
      return (
        <MainVisualFigure
          {...figProps}
          className="story-cover-stage story-night-stage"
          captionClassName="story-visual-caption-overlay"
        />
      );
    case 'hero-ticket':
      return (
        <MainVisualFigure
          {...figProps}
          overlay={(
            <aside className="story-ticket-stub" aria-label={`${scene.title}票根`}>
              <span className="story-ticket-label">票根 · {year}</span>
              <strong className="story-ticket-number">{scene.indexLabel}</strong>
              <span className="story-ticket-title">{scene.title}</span>
              <span className="story-ticket-bars" aria-hidden="true" />
            </aside>
          )}
        />
      );
    case 'triptych-collage':
      return (
        <div className="story-triptych-group">
          <MainVisualFigure
            {...figProps}
            className="story-triptych-pane story-triptych-main"
            showCaptionText={false}
          />
          <DecorativeVisual
            visual={visual}
            userPhoto={userPhoto}
            cropDesktop="22% 28%"
            cropMobile="30% 30%"
            className="story-triptych-pane story-triptych-detail-a"
          />
          <DecorativeVisual
            visual={visual}
            userPhoto={userPhoto}
            cropDesktop="78% 74%"
            cropMobile="75% 72%"
            className="story-triptych-pane story-triptych-detail-b"
          />
        </div>
      );
    case 'footprint-route':
      return (
        <div className="story-city-group">
          <MainVisualFigure {...figProps} className="story-city-main" showCaptionText={false} />
          <DecorativeVisual
            visual={visual}
            userPhoto={userPhoto}
            cropDesktop="68% 40%"
            cropMobile="64% 42%"
            className="story-city-secondary"
          />
          <div className="story-route-map">
            <svg className="story-route-svg" viewBox="0 0 420 64" aria-hidden="true" focusable="false">
              <path className="story-route-path" d="M14 46 C95 12, 155 58, 224 30 S340 10, 404 34" />
              <circle className="story-route-stop-dot" cx="14" cy="46" r="5" />
              <circle className="story-route-stop-dot" cx="224" cy="30" r="5" />
              <circle className="story-route-end-dot" cx="404" cy="34" r="6" />
            </svg>
            <div className="story-route-stops" aria-hidden="true">
              <span>出发</span>
              <span>沿途</span>
              <span>抵达</span>
            </div>
          </div>
        </div>
      );
    case 'split-left':
      return <MainVisualFigure {...figProps} className="story-split-figure" />;
    case 'object-stage':
      return <MainVisualFigure {...figProps} className="story-object-stage" />;
    case 'weave-frame':
      return (
        <div className="story-weave-frame">
          <div className="story-weave-chrome" aria-hidden="true">
            <span className="story-weave-dots"><i /><i /><i /></span>
            <span className="story-weave-chrome-label">一来一回</span>
          </div>
          <MainVisualFigure {...figProps} className="story-weave-figure" showCaptionText={false} />
        </div>
      );
    case 'before-after':
      return (
        <figure className="story-photo-figure story-visual-figure story-compare-figure">
          <div className="story-compare-grid">
            <div className="story-compare-pane story-compare-before">
              {userPhoto ? (
                <UserPhotoImage photo={userPhoto} sceneTitle={scene.title} decorative />
              ) : (
                <LocalVisualPicture visual={visual} decorative cropDesktop="44% 50%" />
              )}
              <span className="story-compare-label">之前</span>
            </div>
            <div className="story-compare-pane story-compare-after">
              {userPhoto ? (
                <UserPhotoImage photo={userPhoto} sceneTitle={scene.title} isFirst={isFirst} />
              ) : (
                <LocalVisualPicture visual={visual} isFirst={isFirst} cropDesktop="58% 50%" />
              )}
              <span className="story-compare-label">之后</span>
            </div>
          </div>
          <figcaption className="story-visual-caption">
            {userPhoto ? (
              <span className="story-user-badge">本人照片</span>
            ) : (
              <>
                <span className="story-visual-badge">{isDemo ? '示例配图' : '意象图'}</span>
                <span className="story-visual-caption-text">同一画面前后对照构图</span>
              </>
            )}
          </figcaption>
        </figure>
      );
    case 'project-index':
      return (
        <div className="story-project-visual">
          <div className="story-project-tags" aria-hidden="true">
            <span className="story-project-tag"><b>01</b> 留下</span>
            <span className="story-project-tag"><b>02</b> 放下</span>
          </div>
          <MainVisualFigure {...figProps} showCaptionText={false} />
        </div>
      );
    case 'polaroid-wide':
      return (
        <div className="story-polaroid-frame">
          <MainVisualFigure {...figProps} className="story-polaroid-figure" showCaptionText={false} />
        </div>
      );
    case 'memory-wall': {
      const wallScenes = previousScenes.filter((s) => s.id !== scene.id).slice(0, 11);
      const hasUserThumb = wallScenes.some((s) => Boolean(s.photos[0]));
      const wallNote = hasUserThumb
        ? `前文缩略 · 含本人照片与${isDemo ? '示例配图' : '意象图'}`
        : `前文缩略 · ${isDemo ? '示例配图' : '意象图'}`;
      return (
        <div className="story-wall-wrap">
          <div className="story-memory-wall" role="group" aria-label="前文画面缩略照片墙">
            {wallScenes.map((prev) => {
              const prevVisual = getStoryVisual(prev.id);
              const prevUserPhoto = prev.photos[0];
              if (prevUserPhoto) {
                return (
                  <img
                    key={prev.id}
                    className="story-wall-thumb"
                    src={prevUserPhoto.src}
                    width={prevVisual.mobile.width}
                    height={prevVisual.mobile.height}
                    alt=""
                    aria-hidden="true"
                    loading="lazy"
                    fetchPriority="low"
                    decoding="async"
                  />
                );
              }
              return (
                <img
                  key={prev.id}
                  className="story-wall-thumb"
                  src={resolveStoryAssetUrl(prevVisual.mobile.src)}
                  srcSet={`${resolveStoryAssetUrl(prevVisual.mobile.src)} ${prevVisual.mobile.width}w, ${resolveStoryAssetUrl(prevVisual.desktop.src)} ${prevVisual.desktop.width}w`}
                  sizes="(max-width: 760px) 22vw, 13vw"
                  width={prevVisual.mobile.width}
                  height={prevVisual.mobile.height}
                  alt=""
                  aria-hidden="true"
                  loading="lazy"
                  fetchPriority="low"
                  decoding="async"
                />
              );
            })}
            <div className="story-wall-seal" aria-hidden="true">
              <StoryMotif sceneKey="signature" />
            </div>
          </div>
          <p className="story-wall-note">{wallNote}</p>
          <MainVisualFigure {...figProps} className="story-signature-figure" showCaptionText={false} />
        </div>
      );
    }
  }
}
