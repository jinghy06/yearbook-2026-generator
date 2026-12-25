import type { ChainStage, CrossSourceLink } from '../types/yearbook';

export interface TriageParts {
  sameRepo: boolean;
  pathOverlap: boolean;
  timeOverlap: boolean;
  hashMatch: boolean;
}

export function triageScore(parts: TriageParts): number {
  const score =
    (parts.sameRepo ? 0.35 : 0) +
    (parts.pathOverlap ? 0.35 : 0) +
    (parts.timeOverlap ? 0.2 : 0) +
    (parts.hashMatch ? 0.1 : 0);
  return Math.round(score * 1000) / 1000;
}

export function rankCandidateLinks(links: readonly CrossSourceLink[]): CrossSourceLink[] {
  return links
    .filter((link) => link.status === 'proposed')
    .sort((a, b) => b.triageScore - a.triageScore || a.id.localeCompare(b.id));
}

export function linkLineStyle(link: CrossSourceLink): 'solid' | 'dashed' | 'hidden' {
  if (link.status === 'rejected') return 'hidden';
  if (
    link.status === 'confirmed' &&
    (link.method === 'explicit_id' || link.method === 'path' || link.method === 'manual')
  ) {
    return 'solid';
  }
  return 'dashed';
}

export interface EvidenceChain {
  nodes: string[];
  links: CrossSourceLink[];
  allSolid: boolean;
}

const NEXT_STAGES: readonly ChainStage[] = ['session', 'diff', 'verification'];

export function findEvidenceChains(links: readonly CrossSourceLink[], maxChains = 5): EvidenceChain[] {
  const active = links.filter((l) => l.status !== 'rejected');
  const chains: EvidenceChain[] = [];
  const starts = active.filter((l) => l.stage === 'config');

  for (const start of starts) {
    const queue: Array<{ node: string; chainLinks: CrossSourceLink[]; nodes: string[] }> = [
      { node: start.dst, chainLinks: [start], nodes: [start.src, start.dst] },
    ];
    while (queue.length > 0 && chains.length < maxChains) {
      const current = queue.shift()!;
      const nextStageIndex = current.chainLinks.length;
      if (nextStageIndex >= 4) {
        chains.push({
          nodes: current.nodes,
          links: current.chainLinks,
          allSolid: current.chainLinks.every((l) => linkLineStyle(l) === 'solid'),
        });
        continue;
      }
      const expectedStage = NEXT_STAGES[nextStageIndex - 1];
      const outgoing = active.filter(
        (l) => l.src === current.node && l.stage === expectedStage && !current.nodes.includes(l.dst),
      );
      for (const next of outgoing) {
        queue.push({
          node: next.dst,
          chainLinks: [...current.chainLinks, next],
          nodes: [...current.nodes, next.dst],
        });
      }
    }
  }
  return chains;
}
