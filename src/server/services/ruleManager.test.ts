import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocked = vi.hoisted(() => {
  type RuleData = {
    shortName: string;
    description: string;
    violationReason: string;
    kind: 'all' | 'link' | 'comment';
    priority: number;
  };
  type ReasonData = { id: string; title: string; message: string };
  const state: {
    rules: RuleData[];
    reasons: ReasonData[];
    events: string[];
    failCreateName: string | undefined;
    failDeleteRuleOnce: boolean;
  } = {
    rules: [],
    reasons: [],
    events: [],
    failCreateName: undefined,
    failDeleteRuleOnce: false,
  };
  const ruleObjects = () =>
    state.rules.map((data) => ({
      ...data,
      delete: vi.fn(async () => {
        state.events.push(`delete-rule:${data.shortName}`);
        if (state.failDeleteRuleOnce) {
          state.failDeleteRuleOnce = false;
          throw new Error('delete failed');
        }
        state.rules = state.rules.filter(
          (candidate) => candidate.shortName !== data.shortName
        );
      }),
    }));
  const reddit = {
    getRules: vi.fn(async () => ruleObjects()),
    getSubredditRemovalReasons: vi.fn(async () =>
      state.reasons.map((reason) => ({ ...reason }))
    ),
    deleteSubredditRemovalReason: vi.fn(
      async (_subreddit: string, id: string) => {
        state.events.push(`delete-reason:${id}`);
        state.reasons = state.reasons.filter((reason) => reason.id !== id);
      }
    ),
    createRule: vi.fn(
      async (_subreddit: string, value: Omit<RuleData, 'priority'>) => {
        state.events.push(`create-rule:${value.shortName}`);
        if (state.failCreateName === value.shortName) {
          state.failCreateName = undefined;
          throw new Error('create failed');
        }
        state.rules.push({ ...value, priority: state.rules.length });
      }
    ),
    reorderRules: vi.fn(async (_subreddit: string, rules: RuleData[]) => {
      state.rules = rules.map((rule, priority) => ({
        shortName: rule.shortName,
        description: rule.description,
        violationReason: rule.violationReason,
        kind: rule.kind,
        priority,
      }));
    }),
    addSubredditRemovalReason: vi.fn(
      async (_subreddit: string, value: { title: string; message: string }) => {
        state.events.push(`create-reason:${value.title}`);
        const id = `new-${state.reasons.length}`;
        state.reasons.push({ id, ...value });
        return id;
      }
    ),
  };
  const redisValues = new Map<string, string>();
  const redis = {
    get: vi.fn(async (key: string) => redisValues.get(key)),
    set: vi.fn(
      async (
        key: string,
        value: string,
        options?: { nx?: boolean; xx?: boolean }
      ) => {
        if (options?.nx && redisValues.has(key)) return '';
        if (options?.xx && !redisValues.has(key)) return '';
        redisValues.set(key, value);
        return 'OK';
      }
    ),
    del: vi.fn(async (...keys: string[]) => {
      for (const key of keys) redisValues.delete(key);
    }),
    watch: vi.fn(async () => {
      const queued: string[] = [];
      return {
        unwatch: vi.fn(async () => undefined),
        multi: vi.fn(async () => undefined),
        set: vi.fn(async (key: string, value: string) => {
          redisValues.set(key, value);
          return undefined;
        }),
        del: vi.fn(async (key: string) => {
          queued.push(key);
          return undefined;
        }),
        exec: vi.fn(async () => {
          for (const key of queued) redisValues.delete(key);
          return [];
        }),
      };
    }),
  };
  return { reddit, redis, redisValues, state };
});

vi.mock('@devvit/web/server', () => ({
  reddit: mocked.reddit,
  redis: mocked.redis,
}));

import type { ResolvedConfiguration } from '../../shared/types';
import {
  deleteCurrentConfiguration,
  readSnapshot,
  removeAllConfiguration,
  replaceConfiguration,
} from './ruleManager';

const oldRule = {
  shortName: 'Old Rule',
  description: 'Old description.',
  violationReason: 'Old Rule',
  kind: 'all' as const,
  priority: 0,
};
const oldReason = {
  id: 'old-reason',
  title: 'Old Reason',
  message: 'Old message.',
};
const target: ResolvedConfiguration = {
  communityType: 'content',
  communityLabel: 'Content',
  enabledTitles: ['Target One', 'Target Two'],
  skippedTitles: [],
  selectedPolicies: [],
  customSentences: [],
  rules: [
    {
      sourceId: 'one',
      shortName: 'Target One',
      description: 'First.',
      violationReason: 'Target One',
      kind: 'all',
    },
    {
      sourceId: 'two',
      shortName: 'Target Two',
      description: 'Second.',
      violationReason: 'Target Two',
      kind: 'all',
    },
  ],
  removalReasons: [
    { sourceId: 'one', title: 'First Reason', message: 'First message.' },
    { sourceId: 'two', title: 'Second Reason', message: 'Second message.' },
  ],
};
const operationContext = {
  subredditId: 't5_sub',
  subredditName: 'ExampleSub',
  moderatorId: 't2_mod',
};

describe('destructive rule operations', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocked.redisValues.clear();
    mocked.state.rules = [{ ...oldRule }];
    mocked.state.reasons = [{ ...oldReason }];
    mocked.state.events = [];
    mocked.state.failCreateName = undefined;
    mocked.state.failDeleteRuleOnce = false;
  });

  it('snapshots existing rules with priority', async () => {
    const snapshot = await readSnapshot(
      't5_sub',
      'ExampleSub',
      't2_mod',
      'operation',
      'replace'
    );
    expect(snapshot.rules).toEqual([oldRule]);
  });

  it('snapshots ordered removal reasons with IDs', async () => {
    const snapshot = await readSnapshot(
      't5_sub',
      'ExampleSub',
      't2_mod',
      'operation',
      'replace'
    );
    expect(snapshot.removalReasons).toEqual([{ ...oldReason, order: 0 }]);
  });

  it('deletes removal reasons before rules and does so sequentially', async () => {
    await deleteCurrentConfiguration('ExampleSub');
    expect(mocked.state.events).toEqual([
      'delete-reason:old-reason',
      'delete-rule:Old Rule',
    ]);
  });

  it('successfully replaces and verifies configuration', async () => {
    const result = await replaceConfiguration(operationContext, target);
    expect(result).toMatchObject({
      success: true,
      rules: 2,
      removalReasons: 2,
    });
    expect(mocked.state.rules.map((rule) => rule.shortName)).toEqual([
      'Target One',
      'Target Two',
    ]);
    expect(mocked.state.reasons.map((reason) => reason.title)).toEqual([
      'First Reason',
      'Second Reason',
    ]);
  });

  it('aborts a changed-template preflight before deletion', async () => {
    const result = await replaceConfiguration(operationContext, async () => {
      throw new Error('rules-template changed during this workflow');
    });
    expect(result.success).toBe(false);
    expect(mocked.state.events).toEqual([]);
    expect(mocked.state.rules).toEqual([oldRule]);
    expect(mocked.state.reasons).toEqual([oldReason]);
  });

  it('rolls back after partial replacement creation', async () => {
    mocked.state.failCreateName = 'Target Two';
    const result = await replaceConfiguration(operationContext, target);
    expect(result.success).toBe(false);
    expect(result.rollback).toBe('succeeded');
    expect(mocked.state.rules.map((rule) => rule.shortName)).toEqual([
      'Old Rule',
    ]);
    expect(mocked.state.reasons.map((reason) => reason.title)).toEqual([
      'Old Reason',
    ]);
  });

  it('successfully removes all rules and removal reasons', async () => {
    const result = await removeAllConfiguration(operationContext);
    expect(result).toMatchObject({
      success: true,
      rules: 1,
      removalReasons: 1,
    });
    expect(mocked.state.rules).toEqual([]);
    expect(mocked.state.reasons).toEqual([]);
  });

  it('rolls back a failed remove-all operation', async () => {
    mocked.state.failDeleteRuleOnce = true;
    const result = await removeAllConfiguration(operationContext);
    expect(result.success).toBe(false);
    expect(result.rollback).toBe('succeeded');
    expect(mocked.state.rules.map((rule) => rule.shortName)).toEqual([
      'Old Rule',
    ]);
    expect(mocked.state.reasons.map((reason) => reason.title)).toEqual([
      'Old Reason',
    ]);
  });
});
