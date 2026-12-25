import { useCallback, useEffect, useMemo, useReducer } from 'react';
import { computeAgentMetrics } from '../lib/agent';
import { generateStoryCards } from '../lib/cards';
import { computeFinanceMetrics } from '../lib/finance';
import { computeGitMetrics } from '../lib/git';
import { downloadTextFile, exportProjectJson } from '../lib/export';
import {
  createInitialStudioState,
  getStudioCards,
  studioReducer,
  type StudioAction,
  type StudioState,
} from './studioState';

export function readLocalTextFile(file: File): Promise<string> {
  return file.text();
}

export function useYearbookStudio(initialState?: StudioState) {
  const [state, dispatch] = useReducer(
    studioReducer,
    initialState,
    (seed) => seed ?? createInitialStudioState(),
  );

  useEffect(() => {
    if (!state.dirty) return undefined;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [state.dirty]);

  const allCards = useMemo(() => getStudioCards(state.data), [state.data]);
  const exportCards = useMemo(() => generateStoryCards(state.data), [state.data]);
  const finance = useMemo(
    () => computeFinanceMetrics(state.data.transactions, { year: state.data.year }),
    [state.data.transactions, state.data.year],
  );
  const agent = useMemo(
    () => computeAgentMetrics(state.data.agentEvents, {
      year: state.data.year,
      sampleMinDenominator: state.data.settings.sampleMinDenominator,
    }),
    [state.data.agentEvents, state.data.year, state.data.settings.sampleMinDenominator],
  );
  const git = useMemo(
    () => computeGitMetrics(state.data.gitCommits, {
      year: state.data.year,
      timeZone: state.data.timeZone,
      settings: state.data.settings,
      pullRequests: state.data.gitPullRequests,
      prSourceConnected: state.data.sources.some((s) => s.kind === 'github_api' && s.connected),
    }),
    [state.data.gitCommits, state.data.year, state.data.timeZone, state.data.settings, state.data.gitPullRequests, state.data.sources],
  );

  const saveProjectBackup = useCallback(() => {
    downloadTextFile(
      `${state.data.year}-yearbook-project.json`,
      exportProjectJson(state.data),
      'application/json',
    );
  }, [state.data]);

  return {
    state,
    dispatch: (action: StudioAction) => dispatch(action),
    allCards,
    exportCards,
    finance,
    agent,
    git,
    saveProjectBackup,
  };
}

export type { StudioState };
