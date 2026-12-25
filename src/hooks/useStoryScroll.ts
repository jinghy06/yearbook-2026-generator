import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';

export function supportsScrollSnapChange(target: object | null | undefined): boolean {
  return Boolean(target) && 'onscrollsnapchange' in (target as object);
}

export function resolveSnapTargetIndex(
  target: EventTarget | null | undefined,
  sections: readonly (HTMLElement | null)[],
): number {
  if (!target) return -1;
  const direct = sections.indexOf(target as HTMLElement);
  if (direct >= 0) return direct;
  const closest = (target as { closest?: (selector: string) => Element | null }).closest?.('[data-story-position]');
  return closest ? sections.indexOf(closest as HTMLElement) : -1;
}

export function pickDominantSceneIndex(
  ratios: ReadonlyMap<number, number>,
  fallback: number,
  sceneCount: number,
): number {
  let bestIndex = -1;
  let bestRatio = 0;
  ratios.forEach((ratio, index) => {
    if (index < 0 || index >= sceneCount) return;
    if (ratio > bestRatio || (ratio === bestRatio && bestIndex >= 0 && index < bestIndex)) {
      bestRatio = ratio;
      bestIndex = index;
    }
  });
  if (bestIndex >= 0) return bestIndex;
  return Math.max(0, Math.min(Math.max(0, sceneCount - 1), fallback));
}

export function computeContainerScrollTop(container: HTMLElement, section: HTMLElement): number {
  return Math.max(0, section.getBoundingClientRect().top - container.getBoundingClientRect().top + container.scrollTop);
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
    : false;
}

export function useStoryScroll(sceneCount: number): {
  containerRef: RefObject<HTMLDivElement | null>;
  sectionRefs: RefObject<Array<HTMLElement | null>>;
  currentIndex: number;
  scrollToIndex: (index: number, options?: { focus?: boolean }) => void;
} {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sectionRefs = useRef<Array<HTMLElement | null>>([]);
  const [currentIndex, setCurrentIndex] = useState(0);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;

    if (supportsScrollSnapChange(container)) {
      const handleSnapChange = (event: Event) => {
        const snapTarget = (event as Event & { snapTargetBlock?: EventTarget | null }).snapTargetBlock;
        const index = resolveSnapTargetIndex(snapTarget, sectionRefs.current);
        if (index >= 0) setCurrentIndex(index);
      };
      container.addEventListener('scrollsnapchange', handleSnapChange);
      return () => container.removeEventListener('scrollsnapchange', handleSnapChange);
    }

    if (typeof IntersectionObserver !== 'undefined') {
      const ratios = new Map<number, number>();
      sectionRefs.current.forEach((section, index) => {
        if (section) ratios.set(index, 0);
      });
      const observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            const section = entry.target as HTMLElement;
            const index = sectionRefs.current.indexOf(section);
            if (index >= 0) ratios.set(index, entry.isIntersecting ? entry.intersectionRatio : 0);
          }
          setCurrentIndex((prev) => pickDominantSceneIndex(ratios, prev, sceneCount));
        },
        { root: container, threshold: [0, 0.15, 0.3, 0.5, 0.65, 0.85] },
      );
      sectionRefs.current.forEach((section) => {
        if (section) observer.observe(section);
      });
      return () => observer.disconnect();
    }

    const handleScroll = () => {
      const anchor = container.scrollTop + container.clientHeight * 0.35;
      let bestIndex = 0;
      let bestDistance = Number.POSITIVE_INFINITY;
      sectionRefs.current.forEach((section, index) => {
        if (!section) return;
        const distance = Math.abs(section.offsetTop - anchor);
        if (distance < bestDistance) {
          bestDistance = distance;
          bestIndex = index;
        }
      });
      setCurrentIndex(bestIndex);
    };
    container.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();
    return () => container.removeEventListener('scroll', handleScroll);
  }, [sceneCount]);

  const scrollToIndex = useCallback(
    (index: number, options?: { focus?: boolean }) => {
      if (!Number.isInteger(index) || sceneCount <= 0) return;
      const clamped = Math.max(0, Math.min(sceneCount - 1, index));
      const container = containerRef.current;
      const section = sectionRefs.current[clamped];
      if (container && section) {
        const top = computeContainerScrollTop(container, section);
        const behavior: ScrollBehavior = prefersReducedMotion() ? 'auto' : 'smooth';
        if (typeof container.scrollTo === 'function') {
          container.scrollTo({ top, behavior });
        } else {
          container.scrollTop = top;
        }
        if (options?.focus) {
          try {
            section.focus({ preventScroll: true });
          } catch {
            section.focus();
          }
        }
      }
      setCurrentIndex(clamped);
    },
    [sceneCount],
  );

  return { containerRef, sectionRefs, currentIndex, scrollToIndex };
}
