import { describe, expect, it } from 'vitest';
import type { AgentEvent } from '../src/types/yearbook';
import { computeAgentMetrics, unionIntervalsMs } from '../src/lib/agent';

function ev(id: string, kind: AgentEvent['kind'], ts: string, extra: Partial<AgentEvent> = {}): AgentEvent {
  return {
    id,
    kind,
    ts,
    sessionId: 's1',
    localTz: 'Asia/Shanghai',
    sourceTool: 'demo-agent',
    evidenceIds: [`ev-${id}`],
    ...extra,
  };
}

describe('agent metrics and denominators', () => {
  it('deduplicates usage by (messageId, requestId) keeping max snapshot and merges evidence', () => {
    const result = computeAgentMetrics([
      ev('u1', 'usage', '2026-02-01T10:00:00+08:00', {
        messageId: 'm1', requestId: 'r1',
        usage: { inputTokens: 100, outputTokens: 20, cacheReadInputTokens: 0, cacheCreationInputTokens: 5 },
        apiEquivalentCents: 10, paidCents: 20,
      }),
      ev('u2', 'usage', '2026-02-01T10:00:02+08:00', {
        messageId: 'm1', requestId: 'r1',
        usage: { inputTokens: 100, outputTokens: 80, cacheReadInputTokens: 50, cacheCreationInputTokens: 5 },
        apiEquivalentCents: 18, paidCents: 20,
      }),
      ev('u3', 'usage', '2026-02-01T10:05:00+08:00', {
        messageId: 'm2', requestId: 'r2',
        usage: { inputTokens: 50, outputTokens: 10, cacheReadInputTokens: 0, cacheCreationInputTokens: 0 },
        apiEquivalentCents: 6,
        paidCents: 20,
      }),
    ]);

    expect(result.usageDedup.removedCount).toBe(1);
    expect(result.tokens).toEqual({ input: 150, output: 90, cacheRead: 50, cacheCreation: 5 });
    expect(result.cost.apiEquivalentEstimateCents).toBe(24);
    expect(result.cost.directPaidCents).toBe(40);
    expect(result.cost.apiEquivalentEstimateCents).not.toBe(result.cost.directPaidCents);
    expect(result.evidenceIds).toEqual(expect.arrayContaining(['ev-u1', 'ev-u2', 'ev-u3']));
  });

  it('counts only human non-sidechain prompts and distinguishes wall, machine and user active time', () => {
    const result = computeAgentMetrics([
      ev('p1', 'prompt', '2026-03-01T09:00:00+08:00', { inputKind: 'human', promptText: '第一条非空指令' }),
      ev('sys', 'prompt', '2026-03-01T09:01:00+08:00', { inputKind: 'system_reminder', promptText: '<system-reminder>internal</system-reminder>' }),
      ev('toolres', 'prompt', '2026-03-01T09:02:00+08:00', { inputKind: 'tool_result' }),
      ev('side', 'prompt', '2026-03-01T09:03:00+08:00', { inputKind: 'human', isSidechain: true, promptText: 'subagent prompt' }),
      ev('p2', 'prompt', '2026-03-01T09:20:00+08:00', { inputKind: 'human', promptText: '   ' }),
      ev('t1', 'tool_call', '2026-03-01T09:00:00+08:00', { endTs: '2026-03-01T09:30:00+08:00', outcome: 'success', durationMs: 1800000 }),
      ev('t2', 'tool_call', '2026-03-01T09:15:00+08:00', { endTs: '2026-03-01T10:00:00+08:00', outcome: 'success', durationMs: 2700000, sessionId: 's2' }),
      ev('s2p', 'session_end', '2026-03-01T10:30:00+08:00', { sessionId: 's2' }),
      ev('s1e', 'session_end', '2026-03-01T10:00:00+08:00', { sessionId: 's1' }),
    ]);

    expect(result.prompts.humanTurns).toBe(2);
    expect(result.prompts.nonEmptyHumanPrompts).toBe(1);
    expect(result.prompts.firstNonEmptyPrompt?.text).toBe('第一条非空指令');
    expect(result.prompts.excludedSystemOrTool).toBe(3);
    expect(result.time.wallClockUnionMs).toBe(90 * 60 * 1000);
    expect(result.time.machineActiveUnionMs).toBe(60 * 60 * 1000);
    expect(result.time.userActiveUnionMs).toBe(20 * 60 * 1000 + 10 * 60 * 1000);
    expect(result.time.maxConcurrentSessions).toBe(2);
    expect(unionIntervalsMs([[0, 10], [5, 15], [20, 25]])).toBe(20);
  });

  it('separates explicit allow/deny from permissionMode snapshots and reports burst P50/P90', () => {
    const result = computeAgentMetrics([
      ev('p1', 'prompt', '2026-04-01T09:00:00+08:00', { inputKind: 'human' }),
      ev('c1', 'tool_call', '2026-04-01T09:01:00+08:00', { outcome: 'success' }),
      ev('c2', 'tool_call', '2026-04-01T09:02:00+08:00', { outcome: 'success' }),
      ev('c3', 'tool_call', '2026-04-01T09:03:00+08:00', { outcome: 'success' }),
      ev('p2', 'prompt', '2026-04-01T09:10:00+08:00', { inputKind: 'human' }),
      ev('c4', 'tool_call', '2026-04-01T09:11:00+08:00', { outcome: 'success' }),
      ev('pm', 'prompt', '2026-04-01T09:12:00+08:00', { permissionMode: 'bypassPermissions' }),
      ev('d1', 'permission_decision', '2026-04-01T09:13:00+08:00', { decision: 'allow', permissionMode: 'default' }),
      ev('d2', 'permission_decision', '2026-04-01T09:14:00+08:00', { decision: 'deny' }),
      ev('cp1', 'compact', '2026-04-01T09:30:00+08:00'),
    ]);

    expect(result.permissions.allow).toBe(1);
    expect(result.permissions.deny).toBe(1);
    expect(result.permissions.decisionDenominator).toBe(2);
    expect(result.permissions.allowShare).toBe(0.5);
    expect(result.permissions.modeSnapshotsIgnored).toBe(2);
    expect(result.toolBursts).toMatchObject({ bursts: [3, 1], p50: 2, p90: 3, max: 3 });
    expect(result.compact.count).toBe(1);
  });

  it('stratifies verifiable tasks and Pass@1 by taskLayer', () => {
    const events: AgentEvent[] = [];
    for (let i = 0; i < 12; i += 1) {
      const layer = i < 10 ? 'coding' : 'exploration';
      events.push(
        ev(`p-${i}`, 'prompt', `2026-06-01T10:${String(i).padStart(2, '0')}:00+08:00`, { taskId: `t-${i}`, taskLayer: layer, inputKind: 'human' }),
        ev(`c-${i}`, 'tool_call', `2026-06-01T10:${String(i).padStart(2, '0')}:30+08:00`, { taskId: `t-${i}`, outcome: i === 0 ? 'failure' : 'success' }),
        ev(`v-${i}`, 'verification', `2026-06-01T10:${String(i).padStart(2, '0')}:45+08:00`, { taskId: `t-${i}`, verificationPassed: i !== 0 && i !== 1 }),
      );
    }
    const result = computeAgentMetrics(events);
    expect(result.byTaskLayer.coding.verifiableCount).toBe(10);
    expect(result.byTaskLayer.exploration.verifiableCount).toBe(2);
    expect(result.byTaskLayer.coding.sampleSufficient).toBe(true);
    expect(result.byTaskLayer.coding.passAt1).not.toBeNull();
    expect(result.byTaskLayer.exploration.passAt1).toBeNull();
    expect(result.byTaskLayer.unknown.verifiableCount).toBe(0);
  });

  it('keeps failure, loop, verification and rescue denominators explicit and suppresses Pass@1 under 10 tasks', () => {
    const events: AgentEvent[] = [
      ev('c1', 'tool_call', '2026-05-01T10:00:00+08:00', { taskId: 'task-1', toolName: 'Bash', argsFingerprint: 'npm test', outcome: 'failure' }),
      ev('c2', 'tool_call', '2026-05-01T10:01:00+08:00', { taskId: 'task-1', toolName: 'Bash', argsFingerprint: 'npm test', outcome: 'failure' }),
      ev('c3', 'tool_call', '2026-05-01T10:02:00+08:00', { taskId: 'task-1', toolName: 'Bash', argsFingerprint: 'npm test', outcome: 'failure' }),
      ev('c4', 'tool_call', '2026-05-01T10:03:00+08:00', { taskId: 'task-1', toolName: 'Edit', argsFingerprint: 'fix1', outcome: 'unknown' }),
      ev('v1', 'verification', '2026-05-01T10:05:00+08:00', { taskId: 'task-1', verificationPassed: false }),
      ev('v2', 'verification', '2026-05-01T10:08:00+08:00', { taskId: 'task-1', verificationPassed: true }),
      ev('ok1', 'tool_call', '2026-05-02T10:00:00+08:00', { taskId: 'task-2', toolName: 'Edit', argsFingerprint: 'ok', outcome: 'success' }),
      ev('okv', 'verification', '2026-05-02T10:05:00+08:00', { taskId: 'task-2', verificationPassed: true }),
      ev('q1', 'tool_call', '2026-05-03T10:00:00+08:00', { taskId: 'task-3', toolName: 'Search', outcome: 'failure' }),
      ev('q2', 'tool_call', '2026-05-03T10:02:00+08:00', { taskId: 'task-3', toolName: 'Search', outcome: 'failure' }),
    ];
    const result = computeAgentMetrics(events);

    expect(result.toolOutcomes).toMatchObject({ success: 1, failure: 5, unknown: 1, knownOutcomeDenominator: 6 });
    expect(result.toolOutcomes.failureRate).toBeCloseTo(5 / 6, 6);
    expect(result.repeatedFailureLoops).toMatchObject({ count: 1, maxLength: 3 });
    expect(result.repeatedFailureLoops.loops[0]).toMatchObject({ taskId: 'task-1', length: 3 });
    expect(result.tasks.verifiableCount).toBe(2);
    expect(result.tasks.failedVerifiableCount).toBe(1);
    expect(result.tasks.rescuedCount).toBe(1);
    expect(result.tasks.rescueRate).toBe(1);
    expect(result.tasks.rescueDenominatorNote).toContain('曾失败且可验证任务');
    expect(result.tasks.sampleSufficient).toBe(false);
    expect(result.tasks.passAt1).toBeNull();
    expect(result.tasks.caseStudies).toHaveLength(3);
    expect(result.tasks.caseStudies.map((c) => c.taskId)).toEqual(expect.arrayContaining(['task-1', 'task-2', 'task-3']));
  });
});
