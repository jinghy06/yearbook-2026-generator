import { describe, expect, it } from 'vitest';
import { createEmptyYearbook, DEFAULT_SETTINGS } from '../src/data/empty';

describe('createEmptyYearbook', () => {
  it('creates a complete, empty schema-v1 yearbook without fictional facts', () => {
    const data = createEmptyYearbook(2026);
    expect(data.schemaVersion).toBe(1);
    expect(data.year).toBe(2026);
    expect(data.isFictionalDemo).toBe(false);
    expect(data.transactions).toEqual([]);
    expect(data.agentEvents).toEqual([]);
    expect(data.gitCommits).toEqual([]);
    expect(data.projects).toEqual([]);
    expect(data.memories).toEqual([]);
    expect(data.links).toEqual([]);
    expect(data.settings.quietThresholdDays).toBe(180);
    expect(data.settings.sampleMinDenominator).toBe(10);
    expect(data.sources.every((s) => !s.connected)).toBe(true);
    expect(data.storyPhotos).toEqual([]);
    expect(data.storyOverrides).toEqual([]);
  });

  it('returns independent nested collections and validates year', () => {
    const a = createEmptyYearbook(2026);
    const b = createEmptyYearbook(2026);
    a.settings.botLogins.push('custom-bot');
    a.settings.humanLogins.push('person-x');
    a.settings.humanEmails.push('person-x@example.invalid');
    a.settings.agentLogins.push('agent-x');
    a.sources.push({ id: 'x', kind: 'manual', label: '手工', connected: true });
    expect(b.settings.botLogins).not.toContain('custom-bot');
    expect(b.settings.humanLogins).not.toContain('person-x');
    expect(b.settings.humanEmails).not.toContain('person-x@example.invalid');
    expect(b.settings.agentLogins).not.toContain('agent-x');
    expect(DEFAULT_SETTINGS.humanLogins).toEqual([]);
    expect(DEFAULT_SETTINGS.humanEmails).toEqual([]);
    expect(DEFAULT_SETTINGS.agentLogins).toEqual([]);
    expect(b.sources).toHaveLength(5);
    expect(() => createEmptyYearbook(20)).toThrow(/年份无效/);
  });
});
