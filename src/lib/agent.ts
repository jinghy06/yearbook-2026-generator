import type { AgentEvent, AgentUsage, TaskLayer } from '../types/yearbook';
import { getZonedDateParts } from './finance';

const USER_ACTIVE_WINDOW_MS = 15 * 60 * 1000;

export function unionIntervalsMs(intervals: readonly (readonly [number, number])[]): number {
  const valid = intervals
    .filter(([start, end]) => Number.isFinite(start) && Number.isFinite(end) && end >= start)
    .map(([start, end]) => [start, end] as [number, number])
    .sort((a, b) => a[0] - b[0]);
  if (valid.length === 0) return 0;
  let total = 0;
  let [curStart, curEnd] = valid[0];
  for (let i = 1; i < valid.length; i += 1) {
    const [start, end] = valid[i];
    if (start <= curEnd) {
      curEnd = Math.max(curEnd, end);
    } else {
      total += curEnd - curStart;
      curStart = start;
      curEnd = end;
    }
  }
  return total + (curEnd - curStart);
}

function maxConcurrent(intervals: readonly (readonly [number, number])[]): number {
  const events: Array<{ t: number; delta: number }> = [];
  for (const [start, end] of intervals) {
    if (end <= start) continue;
    events.push({ t: start, delta: 1 }, { t: end, delta: -1 });
  }
  events.sort((a, b) => a.t - b.t || a.delta - b.delta);
  let current = 0;
  let peak = 0;
  for (const e of events) {
    current += e.delta;
    peak = Math.max(peak, current);
  }
  return peak;
}

export function isHumanPromptEvent(event: AgentEvent): boolean {
  if (event.kind !== 'prompt' || event.isSidechain) return false;
  if (event.inputKind && event.inputKind !== 'human') return false;
  return event.inputKind === 'human' || Boolean(event.promptText?.trim());
}

function percentileRounded(values: readonly number[], p: number): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  const raw = sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
  return Math.round(raw);
}

function totalTokens(u?: AgentUsage): number {
  if (!u) return 0;
  return u.inputTokens + u.outputTokens + u.cacheReadInputTokens + u.cacheCreationInputTokens;
}

export interface TaskLayerStats {
  taskCount: number;
  verifiableCount: number;
  failedVerifiableCount: number;
  rescuedCount: number;
  rescueRate: number | null;
  sampleSufficient: boolean;
  passAt1: number | null;
}

export interface AgentMetrics {
  sampleMinDenominator: number;
  usageDedup: { inputUsageRecords: number; uniqueLogicalRequests: number; removedCount: number };
  tokens: { input: number; output: number; cacheRead: number; cacheCreation: number };
  cost: {
    apiEquivalentEstimateCents: number;
    directPaidCents: number;
    basisNote: string;
  };
  prompts: {
    humanTurns: number;
    nonEmptyHumanPrompts: number;
    excludedSystemOrTool: number;
    firstNonEmptyPrompt?: { id: string; ts: string; text: string; evidenceIds: string[] };
  };
  time: {
    wallClockUnionMs: number;
    machineActiveUnionMs: number;
    userActiveUnionMs: number;
    maxConcurrentSessions: number;
    sessionCount: number;
  };
  permissions: {
    allow: number;
    deny: number;
    decisionDenominator: number;
    allowShare: number | null;
    modeSnapshotsIgnored: number;
  };
  toolBursts: { bursts: number[]; p50: number | null; p90: number | null; max: number };
  toolOutcomes: {
    success: number;
    failure: number;
    unknown: number;
    knownOutcomeDenominator: number;
    failureRate: number | null;
  };
  repeatedFailureLoops: {
    count: number;
    maxLength: number;
    loops: Array<{
      sessionId: string;
      taskId?: string;
      toolName: string;
      argsFingerprint: string;
      length: number;
      startId: string;
      endId: string;
      evidenceIds: string[];
    }>;
  };
  tasks: {
    verifiableCount: number;
    failedVerifiableCount: number;
    rescuedCount: number;
    rescueRate: number | null;
    rescueDenominatorNote: string;
    sampleSufficient: boolean;
    passAt1: number | null;
    caseStudies: Array<{
      taskId: string;
      failedCalls: number;
      passedVerification: boolean;
      evidenceIds: string[];
      summary: string;
    }>;
  };
  byTaskLayer: Record<TaskLayer, TaskLayerStats>;
  compact: { count: number; per100HumanPrompts: number | null };
  monthly: Record<number, { promptCount: number; toolCallCount: number; failureRate: number | null }>;
  evidenceIds: string[];
}

export function computeAgentMetrics(
  events: readonly AgentEvent[],
  options: { year?: number; sampleMinDenominator?: number } = {},
): AgentMetrics {
  const minDenom = options.sampleMinDenominator ?? 10;
  const scoped = events
    .filter((e) => (options.year === undefined ? true : getZonedDateParts(e.ts, e.localTz).year === options.year))
    .map((e, index) => ({ e, index }))
    .sort((a, b) => Date.parse(a.e.ts) - Date.parse(b.e.ts) || a.index - b.index)
    .map((x) => x.e);

  const humanPrompts = scoped.filter(isHumanPromptEvent);
  const nonEmptyPrompts = humanPrompts.filter((e) => Boolean(e.promptText?.trim()));
  const promptEvents = scoped.filter((e) => e.kind === 'prompt');

  const usageCandidates = scoped.filter((e) => e.usage !== undefined || e.apiEquivalentCents !== undefined || e.paidCents !== undefined);
  const usageGroups = new Map<string, AgentEvent[]>();
  usageCandidates.forEach((e, idx) => {
    const key = e.messageId || e.requestId
      ? `req:${e.messageId ?? ''}:${e.requestId ?? ''}`
      : `row:${e.id || idx}`;
    const group = usageGroups.get(key) ?? [];
    group.push(e);
    usageGroups.set(key, group);
  });
  const tokens = { input: 0, output: 0, cacheRead: 0, cacheCreation: 0 };
  let apiEquivalentEstimateCents = 0;
  let directPaidCents = 0;
  for (const group of usageGroups.values()) {
    const best = [...group].sort((a, b) => {
      const diff = totalTokens(b.usage) - totalTokens(a.usage);
      return diff !== 0 ? diff : Date.parse(b.ts) - Date.parse(a.ts);
    })[0];
    if (best.usage) {
      tokens.input += best.usage.inputTokens;
      tokens.output += best.usage.outputTokens;
      tokens.cacheRead += best.usage.cacheReadInputTokens;
      tokens.cacheCreation += best.usage.cacheCreationInputTokens;
    }
    apiEquivalentEstimateCents += Math.max(0, ...group.map((e) => e.apiEquivalentCents ?? 0));
    directPaidCents += Math.max(0, ...group.map((e) => e.paidCents ?? 0));
  }

  const bySession = new Map<string, AgentEvent[]>();
  for (const e of scoped) {
    const list = bySession.get(e.sessionId) ?? [];
    list.push(e);
    bySession.set(e.sessionId, list);
  }
  const wallIntervals: Array<[number, number]> = [];
  const userActiveIntervals: Array<[number, number]> = [];
  const machineIntervals: Array<[number, number]> = [];
  for (const sessionEvents of bySession.values()) {
    const times = sessionEvents.flatMap((e) => {
      const start = Date.parse(e.ts);
      const end = e.endTs ? Date.parse(e.endTs) : start;
      return [start, end];
    });
    if (times.length > 0) wallIntervals.push([Math.min(...times), Math.max(...times)]);
  }
  for (const prompt of humanPrompts) {
    const start = Date.parse(prompt.ts);
    userActiveIntervals.push([start, start + USER_ACTIVE_WINDOW_MS]);
  }
  for (const e of scoped) {
    if (e.kind !== 'tool_call' && e.kind !== 'subagent') continue;
    const start = Date.parse(e.ts);
    const end = e.endTs ? Date.parse(e.endTs) : start + (e.durationMs ?? 0);
    machineIntervals.push([start, end]);
  }

  const decisions = scoped.filter((e) => e.kind === 'permission_decision' && (e.decision === 'allow' || e.decision === 'deny'));
  const allow = decisions.filter((e) => e.decision === 'allow').length;
  const deny = decisions.filter((e) => e.decision === 'deny').length;

  const bursts: number[] = [];
  let currentBurst = 0;
  for (const e of scoped) {
    if (isHumanPromptEvent(e)) {
      if (currentBurst > 0) bursts.push(currentBurst);
      currentBurst = 0;
    } else if (e.kind === 'tool_call') {
      currentBurst += 1;
    }
  }
  if (currentBurst > 0) bursts.push(currentBurst);

  const toolCalls = scoped.filter((e) => e.kind === 'tool_call');
  const success = toolCalls.filter((e) => e.outcome === 'success').length;
  const failure = toolCalls.filter((e) => e.outcome === 'failure').length;
  const unknownOutcome = toolCalls.filter((e) => !e.outcome || e.outcome === 'unknown').length;
  const knownOutcomeDenominator = success + failure;

  const loops: AgentMetrics['repeatedFailureLoops']['loops'] = [];
  for (const [sessionId, sessionEvents] of bySession) {
    const calls = sessionEvents.filter((e) => e.kind === 'tool_call');
    let run: AgentEvent[] = [];
    let key = '';
    const flush = () => {
      if (run.length >= 3) {
        const first = run[0];
        const last = run[run.length - 1];
        loops.push({
          sessionId,
          ...(first.taskId ? { taskId: first.taskId } : {}),
          toolName: first.toolName ?? 'unknown',
          argsFingerprint: first.argsFingerprint ?? '',
          length: run.length,
          startId: first.id,
          endId: last.id,
          evidenceIds: [...new Set(run.flatMap((e) => e.evidenceIds))],
        });
      }
      run = [];
      key = '';
    };
    for (const call of calls) {
      const callKey = call.outcome === 'failure' && call.argsFingerprint
        ? `${call.toolName ?? ''}::${call.argsFingerprint}`
        : '';
      if (callKey && callKey === key) run.push(call);
      else {
        flush();
        if (callKey) {
          key = callKey;
          run = [call];
        }
      }
    }
    flush();
  }

  const tasksMap = new Map<string, AgentEvent[]>();
  for (const e of scoped) {
    if (!e.taskId) continue;
    const list = tasksMap.get(e.taskId) ?? [];
    list.push(e);
    tasksMap.set(e.taskId, list);
  }
  const verifiableTasks = [...tasksMap.entries()].filter(([, list]) =>
    list.some((e) => e.kind === 'verification'),
  );
  let failedVerifiableCount = 0;
  let rescuedCount = 0;
  let firstPassCount = 0;
  const failedTaskSummaries: Array<{ taskId: string; failedCalls: number; passedVerification: boolean; firstTs: number; evidenceIds: string[] }> = [];
  const otherTasks: Array<{ taskId: string; failedCalls: number; passedVerification: boolean; firstTs: number; evidenceIds: string[] }> = [];
  const makeAcc = () => ({ taskCount: 0, verifiableCount: 0, failedVerifiableCount: 0, rescuedCount: 0, firstPassCount: 0 });
  const layerAcc: Record<TaskLayer, ReturnType<typeof makeAcc>> = {
    coding: makeAcc(),
    exploration: makeAcc(),
    unknown: makeAcc(),
  };

  for (const [taskId, list] of tasksMap) {
    const sorted = [...list].sort((a, b) => Date.parse(a.ts) - Date.parse(b.ts));
    const layer: TaskLayer = sorted.find((e) => e.taskLayer !== undefined)?.taskLayer ?? 'unknown';
    const failedCalls = sorted.filter((e) => e.kind === 'tool_call' && e.outcome === 'failure');
    const verifications = sorted.filter((e) => e.kind === 'verification');
    const firstFailureTs = failedCalls[0] ? Date.parse(failedCalls[0].ts) : Infinity;
    const passedVerification = verifications.some((v) => v.verificationPassed === true && Date.parse(v.ts) >= firstFailureTs);
    const anyPass = verifications.some((v) => v.verificationPassed === true);
    if (verifications[0]?.verificationPassed === true) firstPassCount += 1;
    const entry = {
      taskId,
      failedCalls: failedCalls.length,
      passedVerification: failedCalls.length > 0 ? passedVerification : anyPass,
      firstTs: failedCalls[0] ? Date.parse(failedCalls[0].ts) : Date.parse(sorted[0].ts),
      evidenceIds: [...new Set(sorted.flatMap((e) => e.evidenceIds))],
    };
    const isVerifiable = verifications.length > 0;
    const acc = layerAcc[layer];
    acc.taskCount += 1;
    if (isVerifiable) {
      acc.verifiableCount += 1;
      if (verifications[0]?.verificationPassed === true) acc.firstPassCount += 1;
      if (failedCalls.length > 0) {
        acc.failedVerifiableCount += 1;
        if (passedVerification) acc.rescuedCount += 1;
      }
    }
    if (isVerifiable && failedCalls.length > 0) {
      failedVerifiableCount += 1;
      if (passedVerification) rescuedCount += 1;
      failedTaskSummaries.push(entry);
    } else {
      otherTasks.push(entry);
    }
  }
  failedTaskSummaries.sort((a, b) => a.firstTs - b.firstTs);
  otherTasks.sort((a, b) => a.firstTs - b.firstTs);
  const caseStudies = [...failedTaskSummaries, ...otherTasks].slice(0, 3).map((entry) => ({
    taskId: entry.taskId,
    failedCalls: entry.failedCalls,
    passedVerification: entry.passedVerification,
    evidenceIds: entry.evidenceIds,
    summary:
      entry.failedCalls === 0
        ? `任务 ${entry.taskId} 在记录窗内未记录失败工具调用`
        : entry.passedVerification
          ? `任务 ${entry.taskId} 记录到 ${entry.failedCalls} 次失败工具调用，随后出现通过验证`
          : `任务 ${entry.taskId} 记录到 ${entry.failedCalls} 次失败工具调用，观测窗口内未见后续通过验证`,
  }));

  const monthly: AgentMetrics['monthly'] = {};
  for (const e of scoped) {
    const m = getZonedDateParts(e.ts, e.localTz).month;
    if (!monthly[m]) monthly[m] = { promptCount: 0, toolCallCount: 0, failureRate: null };
  }
  for (let m = 1; m <= 12; m += 1) {
    const monthEvents = scoped.filter((e) => getZonedDateParts(e.ts, e.localTz).month === m);
    const mCalls = monthEvents.filter((e) => e.kind === 'tool_call');
    const mFail = mCalls.filter((e) => e.outcome === 'failure').length;
    const mKnown = mCalls.filter((e) => e.outcome === 'failure' || e.outcome === 'success').length;
    monthly[m] = {
      promptCount: monthEvents.filter(isHumanPromptEvent).length,
      toolCallCount: mCalls.length,
      failureRate: mKnown > 0 ? mFail / mKnown : null,
    };
  }

  const evidenceIds = [...new Set(scoped.flatMap((e) => e.evidenceIds))];
  const compactCount = scoped.filter((e) => e.kind === 'compact').length;
  const layerStats = (layer: TaskLayer): TaskLayerStats => {
    const a = layerAcc[layer];
    return {
      taskCount: a.taskCount,
      verifiableCount: a.verifiableCount,
      failedVerifiableCount: a.failedVerifiableCount,
      rescuedCount: a.rescuedCount,
      rescueRate: a.failedVerifiableCount > 0 ? a.rescuedCount / a.failedVerifiableCount : null,
      sampleSufficient: a.verifiableCount >= minDenom,
      passAt1: a.verifiableCount >= minDenom ? a.firstPassCount / a.verifiableCount : null,
    };
  };

  return {
    sampleMinDenominator: minDenom,
    usageDedup: {
      inputUsageRecords: usageCandidates.length,
      uniqueLogicalRequests: usageGroups.size,
      removedCount: usageCandidates.length - usageGroups.size,
    },
    tokens,
    cost: {
      apiEquivalentEstimateCents,
      directPaidCents,
      basisNote: 'API 等价估算按价目表折算，不等于实际扣款；实付仅计显式 paidCents，订阅扣款以账单为准。',
    },
    prompts: {
      humanTurns: humanPrompts.length,
      nonEmptyHumanPrompts: nonEmptyPrompts.length,
      excludedSystemOrTool: promptEvents.length - humanPrompts.length,
      ...(nonEmptyPrompts[0]
        ? {
            firstNonEmptyPrompt: {
              id: nonEmptyPrompts[0].id,
              ts: nonEmptyPrompts[0].ts,
              text: nonEmptyPrompts[0].promptText ?? '',
              evidenceIds: nonEmptyPrompts[0].evidenceIds,
            },
          }
        : {}),
    },
    time: {
      wallClockUnionMs: unionIntervalsMs(wallIntervals),
      machineActiveUnionMs: unionIntervalsMs(machineIntervals),
      userActiveUnionMs: unionIntervalsMs(userActiveIntervals),
      maxConcurrentSessions: maxConcurrent(wallIntervals),
      sessionCount: bySession.size,
    },
    permissions: {
      allow,
      deny,
      decisionDenominator: decisions.length,
      allowShare: decisions.length > 0 ? allow / decisions.length : null,
      modeSnapshotsIgnored: scoped.filter((e) => e.permissionMode !== undefined).length,
    },
    toolBursts: {
      bursts,
      p50: percentileRounded(bursts, 0.5),
      p90: percentileRounded(bursts, 0.9),
      max: bursts.length > 0 ? Math.max(...bursts) : 0,
    },
    toolOutcomes: {
      success,
      failure,
      unknown: unknownOutcome,
      knownOutcomeDenominator,
      failureRate: knownOutcomeDenominator > 0 ? failure / knownOutcomeDenominator : null,
    },
    repeatedFailureLoops: {
      count: loops.length,
      maxLength: loops.reduce((max, l) => Math.max(max, l.length), 0),
      loops,
    },
    tasks: {
      verifiableCount: verifiableTasks.length,
      failedVerifiableCount,
      rescuedCount,
      rescueRate: failedVerifiableCount > 0 ? rescuedCount / failedVerifiableCount : null,
      rescueDenominatorNote: '救场率分母 = 曾失败且可验证任务（记录到工具失败且至少有 1 条 verification 事件）；未知结果调用另列，不进成败分母。',
      sampleSufficient: verifiableTasks.length >= minDenom,
      passAt1: verifiableTasks.length >= minDenom ? firstPassCount / verifiableTasks.length : null,
      caseStudies,
    },
    byTaskLayer: {
      coding: layerStats('coding'),
      exploration: layerStats('exploration'),
      unknown: layerStats('unknown'),
    },
    compact: {
      count: compactCount,
      per100HumanPrompts: humanPrompts.length > 0 ? (compactCount / humanPrompts.length) * 100 : null,
    },
    monthly,
    evidenceIds,
  };
}
