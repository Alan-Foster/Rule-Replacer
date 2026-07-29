import { randomUUID } from 'node:crypto';
import { redis } from '@devvit/web/server';
import {
  FAILURE_SNAPSHOT_TTL_MS,
  SUCCESS_SNAPSHOT_TTL_MS,
  WORKFLOW_TTL_MS,
} from '../../shared/constants';
import type {
  ConfigurationSnapshot,
  WorkflowSession,
} from '../../shared/types';

const activeKey = (subredditId: string, moderatorId: string) =>
  `rule-replacer:workflow-active:${subredditId}:${moderatorId}`;
const workflowKey = (id: string) => `rule-replacer:workflow:${id}`;
const snapshotKey = (subredditId: string, id: string) =>
  `rule-replacer:snapshot:${subredditId}:${id}`;

export const createWorkflow = async (
  input: Omit<
    WorkflowSession,
    'id' | 'createdAt' | 'expiresAt' | 'completed' | 'phase'
  >
): Promise<WorkflowSession> => {
  const now = new Date();
  const expiration = new Date(now.getTime() + WORKFLOW_TTL_MS);
  const workflow: WorkflowSession = {
    ...input,
    id: randomUUID(),
    createdAt: now.toISOString(),
    expiresAt: expiration.toISOString(),
    completed: false,
    phase: 'configuration',
  };
  await redis.set(workflowKey(workflow.id), JSON.stringify(workflow), {
    expiration,
  });
  await redis.set(
    activeKey(workflow.subredditId, workflow.moderatorId),
    workflow.id,
    { expiration }
  );
  return workflow;
};

export const saveWorkflow = async (
  workflow: WorkflowSession
): Promise<void> => {
  const expiration = new Date(workflow.expiresAt);
  if (expiration.getTime() <= Date.now()) {
    throw new Error('This Rule Replacer workflow expired. Start again.');
  }
  await redis.set(workflowKey(workflow.id), JSON.stringify(workflow), {
    expiration,
  });
};

export const getActiveWorkflow = async (
  subredditId: string,
  moderatorId: string
): Promise<WorkflowSession> => {
  const id = await redis.get(activeKey(subredditId, moderatorId));
  if (!id) throw new Error('This workflow expired. Start Rule Replacer again.');
  const raw = await redis.get(workflowKey(id));
  if (!raw)
    throw new Error('This workflow expired. Start Rule Replacer again.');
  const workflow = JSON.parse(raw) as WorkflowSession;
  if (
    workflow.subredditId !== subredditId ||
    workflow.moderatorId !== moderatorId
  ) {
    throw new Error('This workflow belongs to another moderator or subreddit.');
  }
  if (workflow.completed) {
    throw new Error('This workflow has already been completed.');
  }
  if (new Date(workflow.expiresAt).getTime() <= Date.now()) {
    await deleteWorkflow(workflow);
    throw new Error('This workflow expired. Start Rule Replacer again.');
  }
  return workflow;
};

export const deleteWorkflow = async (
  workflow: WorkflowSession
): Promise<void> => {
  await redis.del(
    workflowKey(workflow.id),
    activeKey(workflow.subredditId, workflow.moderatorId)
  );
};

export const storeSnapshot = async (
  snapshot: ConfigurationSnapshot
): Promise<void> => {
  const ttl =
    snapshot.status === 'failed'
      ? FAILURE_SNAPSHOT_TTL_MS
      : SUCCESS_SNAPSHOT_TTL_MS;
  await redis.set(
    snapshotKey(snapshot.subredditId, snapshot.operationId),
    JSON.stringify(snapshot),
    { expiration: new Date(Date.now() + ttl) }
  );
};
