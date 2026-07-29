import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocked = vi.hoisted(() => {
  const values = new Map<string, string>();
  const redis = {
    get: vi.fn(async (key: string) => values.get(key)),
    set: vi.fn(
      async (
        key: string,
        value: string,
        options?: { nx?: boolean; xx?: boolean }
      ) => {
        if (options?.nx && values.has(key)) return '';
        if (options?.xx && !values.has(key)) return '';
        values.set(key, value);
        return 'OK';
      }
    ),
    del: vi.fn(async (...keys: string[]) => {
      for (const key of keys) values.delete(key);
    }),
    watch: vi.fn(async () => {
      const queued: string[] = [];
      return {
        unwatch: vi.fn(async () => undefined),
        multi: vi.fn(async () => undefined),
        set: vi.fn(async (key: string, value: string) => {
          values.set(key, value);
          return undefined;
        }),
        del: vi.fn(async (key: string) => {
          queued.push(key);
          return undefined;
        }),
        exec: vi.fn(async () => {
          for (const key of queued) values.delete(key);
          return [];
        }),
      };
    }),
  };
  return { redis, values };
});

vi.mock('@devvit/web/server', () => ({ redis: mocked.redis }));

import { acquireOperationLock, releaseOperationLock } from './operationLock';
import {
  createWorkflow,
  getActiveWorkflow,
  saveWorkflow,
} from './workflowStore';

const workflowInput = {
  subredditId: 't5_sub',
  subredditName: 'ExampleSub',
  moderatorId: 't2_mod',
  communityType: 'content' as const,
  templateRevisionId: 'revision',
  templateHash: 'hash',
  page: 0,
  selections: {},
};

describe('workflow and operation isolation', () => {
  beforeEach(() => {
    mocked.values.clear();
    vi.clearAllMocks();
  });

  it('rejects a concurrent operation lock', async () => {
    await acquireOperationLock('t5_sub');
    await expect(acquireOperationLock('t5_sub')).rejects.toThrow(
      /already running/
    );
  });

  it('does not release a lock now owned by another operation', async () => {
    const lock = await acquireOperationLock('t5_sub');
    mocked.values.set(lock.key, 'replacement-owner');
    await releaseOperationLock(lock);
    expect(mocked.values.get(lock.key)).toBe('replacement-owner');
  });

  it('rejects a workflow user mismatch', async () => {
    await createWorkflow(workflowInput);
    await expect(getActiveWorkflow('t5_sub', 't2_other')).rejects.toThrow(
      /expired/
    );
  });

  it('rejects a workflow subreddit mismatch', async () => {
    const workflow = await createWorkflow(workflowInput);
    mocked.values.set(
      'rule-replacer:workflow-active:t5_other:t2_mod',
      workflow.id
    );
    await expect(getActiveWorkflow('t5_other', 't2_mod')).rejects.toThrow(
      /another moderator or subreddit/
    );
  });

  it('rejects an expired workflow', async () => {
    const workflow = await createWorkflow(workflowInput);
    workflow.expiresAt = new Date(Date.now() - 1000).toISOString();
    mocked.values.set(
      `rule-replacer:workflow:${workflow.id}`,
      JSON.stringify(workflow)
    );
    await expect(getActiveWorkflow('t5_sub', 't2_mod')).rejects.toThrow(
      /expired/
    );
  });

  it('rejects saving an expired workflow', async () => {
    const workflow = await createWorkflow(workflowInput);
    workflow.expiresAt = new Date(Date.now() - 1000).toISOString();
    await expect(saveWorkflow(workflow)).rejects.toThrow(/expired/);
  });

  it('rejects a reused completed workflow', async () => {
    const workflow = await createWorkflow(workflowInput);
    workflow.completed = true;
    mocked.values.set(
      `rule-replacer:workflow:${workflow.id}`,
      JSON.stringify(workflow)
    );
    await expect(getActiveWorkflow('t5_sub', 't2_mod')).rejects.toThrow(
      /already been completed/
    );
  });
});
