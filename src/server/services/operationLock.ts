import { randomUUID } from 'node:crypto';
import { redis } from '@devvit/web/server';
import { LOCK_TTL_MS } from '../../shared/constants';

export type OperationLock = {
  key: string;
  owner: string;
};

export const acquireOperationLock = async (
  subredditId: string
): Promise<OperationLock> => {
  const lock = {
    key: `rule-replacer:operation-lock:${subredditId}`,
    owner: randomUUID(),
  };
  const result = await redis.set(lock.key, lock.owner, {
    nx: true,
    expiration: new Date(Date.now() + LOCK_TTL_MS),
  });
  if (result !== 'OK') {
    throw new Error(
      'Another Rule Replacer operation is already running for this subreddit.'
    );
  }
  return lock;
};

export const renewOperationLock = async (
  lock: OperationLock
): Promise<void> => {
  const transaction = await redis.watch(lock.key);
  const current = await redis.get(lock.key);
  if (current !== lock.owner) {
    await transaction.unwatch();
    throw new Error('The operation lock expired. Rollback will be attempted.');
  }
  await transaction.multi();
  await transaction.set(lock.key, lock.owner, {
    xx: true,
    expiration: new Date(Date.now() + LOCK_TTL_MS),
  });
  await transaction.exec();
};

export const releaseOperationLock = async (
  lock: OperationLock
): Promise<void> => {
  const transaction = await redis.watch(lock.key);
  const current = await redis.get(lock.key);
  if (current !== lock.owner) {
    await transaction.unwatch();
    return;
  }
  await transaction.multi();
  await transaction.del(lock.key);
  await transaction.exec();
};
