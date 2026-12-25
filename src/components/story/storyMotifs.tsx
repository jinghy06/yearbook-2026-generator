import type { StorySceneKey } from '../../types/yearbook';

export function StoryMotif({ sceneKey }: { sceneKey: StorySceneKey }) {
  return (
    <svg
      className={`story-motif story-motif-${sceneKey}`}
      viewBox="0 0 120 80"
      width="120"
      height="80"
      aria-hidden="true"
      focusable="false"
    >
      {renderMotifPaths(sceneKey)}
    </svg>
  );
}

function renderMotifPaths(sceneKey: StorySceneKey) {
  switch (sceneKey) {
    case 'cover':
      return (
        <>
          <path className="motif-ink" d="M18 24 C38 19, 52 22, 60 28 C68 22, 82 19, 102 24 L101 60 C82 56, 68 58, 60 63 C52 58, 38 56, 19 60 Z" />
          <path className="motif-green" d="M60 28 C59 40, 61 52, 60 63" />
          <circle className="motif-red" cx="88" cy="17" r="9" />
        </>
      );
    case 'beginning':
      return (
        <>
          <path className="motif-ink" d="M60 64 C59 49, 61 36, 58 22" />
          <path className="motif-green" d="M59 38 C45 38, 38 28, 40 20 C50 20, 58 26, 59 38 Z" />
          <path className="motif-green" d="M60 31 C72 31, 80 23, 78 15 C69 15, 62 21, 60 31 Z" />
          <path className="motif-red" d="M36 64 C48 61, 72 61, 84 64" />
        </>
      );
    case 'ritual':
      return (
        <>
          <path className="motif-ink" d="M36 34 L42 61 C51 65, 70 65, 79 61 L85 34 Z" />
          <path className="motif-ink" d="M85 39 C98 36, 99 54, 83 53" />
          <path className="motif-red" d="M48 27 C44 21, 52 18, 49 12" />
          <path className="motif-green" d="M64 27 C60 21, 68 18, 65 12" />
        </>
      );
    case 'night':
      return (
        <>
          <path className="motif-ink" d="M76 14 C58 14, 45 29, 47 45 C49 61, 67 68, 81 60 C66 60, 58 48, 61 35 C63 25, 69 19, 76 14 Z" />
          <path className="motif-red" d="M30 18 L30 24 M27 21 L33 21" />
          <circle className="motif-green" cx="89" cy="48" r="2.5" />
        </>
      );
    case 'ordinary-day':
      return (
        <>
          <circle className="motif-ink" cx="48" cy="40" r="24" />
          <path className="motif-ink" d="M48 25 L48 40 L60 46" />
          <path className="motif-red" d="M82 26 L98 26 M82 40 L95 40 M82 54 L100 54" />
        </>
      );
    case 'footprint':
      return (
        <>
          <path className="motif-green" d="M16 62 C35 56, 41 32, 63 38 C84 44, 89 22, 105 16" />
          <ellipse className="motif-ink" cx="37" cy="46" rx="6" ry="10" transform="rotate(24 37 46)" />
          <ellipse className="motif-ink" cx="53" cy="28" rx="6" ry="10" transform="rotate(-14 53 28)" />
          <circle className="motif-red" cx="105" cy="16" r="5" />
        </>
      );
    case 'objects':
      return (
        <>
          <path className="motif-ink" d="M22 39 C34 14, 86 14, 98 39 C85 35, 74 36, 60 39 C46 36, 35 35, 22 39 Z" />
          <path className="motif-green" d="M60 38 L60 62 C60 69, 49 69, 48 63" />
          <path className="motif-red" d="M33 26 L36 29 M82 25 L79 29" />
        </>
      );
    case 'delegation':
      return (
        <>
          <circle className="motif-ink" cx="28" cy="40" r="12" />
          <circle className="motif-green" cx="92" cy="40" r="12" />
          <path className="motif-ink" d="M42 35 C58 28, 66 29, 78 34 M73 29 L79 34 L72 38" />
          <path className="motif-red" d="M78 47 C63 53, 55 52, 42 47 M47 43 L41 47 L48 50" />
        </>
      );
    case 'rescue':
      return (
        <>
          <circle className="motif-ink" cx="60" cy="40" r="24" />
          <circle className="motif-green" cx="60" cy="40" r="11" />
          <path className="motif-red" d="M42 22 L49 29 M71 51 L78 58 M78 22 L71 29 M49 51 L42 58" />
        </>
      );
    case 'keep-release':
      return (
        <>
          <path className="motif-ink" d="M30 66 C46 50, 63 34, 86 16" />
          <path className="motif-green" d="M52 46 C39 45, 34 36, 36 30 C45 30, 52 36, 52 46 Z" />
          <path className="motif-green" d="M68 32 C72 19, 82 16, 87 18 C86 27, 78 32, 68 32 Z" />
          <path className="motif-red" d="M85 52 C92 55, 95 61, 92 66 C85 64, 82 58, 85 52 Z" />
        </>
      );
    case 'memory':
      return (
        <>
          <rect className="motif-ink" x="26" y="22" width="68" height="40" rx="2" />
          <path className="motif-green" d="M27 23 L60 47 L93 23" />
          <circle className="motif-red" cx="60" cy="44" r="6" />
        </>
      );
    case 'signature':
      return (
        <>
          <path className="motif-ink" d="M16 54 C28 26, 36 24, 34 50 C33 62, 45 32, 52 34 C59 36, 56 54, 66 46 C75 39, 83 45, 91 41" />
          <rect className="motif-red-fill" x="88" y="16" width="20" height="20" rx="1" />
        </>
      );
  }
}
