import { randomUUID } from 'node:crypto';
import { reddit } from '@devvit/web/server';
import type { Rule } from '@devvit/web/server';
import type {
  ConfigurationSnapshot,
  OperationResult,
  RemovalReasonPayload,
  ResolvedConfiguration,
  RulePayload,
} from '../../shared/types';
import {
  acquireOperationLock,
  releaseOperationLock,
  renewOperationLock,
} from './operationLock';
import { storeSnapshot } from './workflowStore';

export const readSnapshot = async (
  subredditId: string,
  subredditName: string,
  moderatorId: string,
  operationId: string,
  operationType: 'replace' | 'remove-all'
): Promise<ConfigurationSnapshot> => {
  const [rules, removalReasons] = await Promise.all([
    reddit.getRules(subredditName),
    reddit.getSubredditRemovalReasons(subredditName),
  ]);
  return {
    subredditId,
    subredditName,
    moderatorId,
    operationId,
    operationType,
    timestamp: new Date().toISOString(),
    status: 'pending',
    rules: rules
      .map((rule) => ({
        shortName: rule.shortName,
        description: rule.description,
        violationReason: rule.violationReason,
        kind: rule.kind,
        priority: rule.priority,
      }))
      .sort((left, right) => left.priority - right.priority),
    removalReasons: removalReasons.map((reason, order) => ({
      ...reason,
      order,
    })),
  };
};

export const deleteCurrentConfiguration = async (
  subredditName: string
): Promise<void> => {
  const removalReasons = await reddit.getSubredditRemovalReasons(subredditName);
  for (const reason of removalReasons) {
    try {
      await reddit.deleteSubredditRemovalReason(subredditName, reason.id);
    } catch (error) {
      throw new Error(`Could not delete removal reason "${reason.title}"`, {
        cause: error,
      });
    }
  }
  const rules = await reddit.getRules(subredditName);
  for (const rule of rules) {
    try {
      await rule.delete();
    } catch (error) {
      throw new Error(`Could not delete rule "${rule.shortName}"`, {
        cause: error,
      });
    }
  }
};

const orderedRules = (
  fetched: Rule[],
  desired: ReadonlyArray<{ shortName: string }>
): Rule[] =>
  desired.map((item) => {
    const match = fetched.find((rule) => rule.shortName === item.shortName);
    if (!match)
      throw new Error(`Created rule "${item.shortName}" was not found`);
    return match;
  });

export const createRulesSequentially = async (
  subredditName: string,
  rules: ReadonlyArray<Omit<RulePayload, 'sourceId'> | RulePayload>
): Promise<void> => {
  for (const rule of rules) {
    try {
      await reddit.createRule(subredditName, {
        shortName: rule.shortName,
        description: rule.description,
        violationReason: rule.violationReason,
        kind: rule.kind,
      });
    } catch (error) {
      throw new Error(`Could not create rule "${rule.shortName}"`, {
        cause: error,
      });
    }
  }
  if (rules.length) {
    const fetched = await reddit.getRules(subredditName);
    await reddit.reorderRules(subredditName, orderedRules(fetched, rules));
  }
};

export const createRemovalReasonsSequentially = async (
  subredditName: string,
  reasons: ReadonlyArray<
    Omit<RemovalReasonPayload, 'sourceId'> | RemovalReasonPayload
  >
): Promise<void> => {
  for (const reason of reasons) {
    try {
      await reddit.addSubredditRemovalReason(subredditName, {
        title: reason.title,
        message: reason.message,
      });
    } catch (error) {
      throw new Error(`Could not create removal reason "${reason.title}"`, {
        cause: error,
      });
    }
  }
};

const verifyRules = async (
  subredditName: string,
  expected: ReadonlyArray<Omit<RulePayload, 'sourceId'> | RulePayload>
): Promise<boolean> => {
  const actual = (await reddit.getRules(subredditName)).sort(
    (left, right) => left.priority - right.priority
  );
  return (
    actual.length === expected.length &&
    actual.every((rule, index) => {
      const wanted = expected[index];
      return (
        wanted !== undefined &&
        rule.shortName === wanted.shortName &&
        rule.description === wanted.description &&
        rule.violationReason === wanted.violationReason &&
        rule.kind === wanted.kind
      );
    })
  );
};

const verifyRemovalReasons = async (
  subredditName: string,
  expected: ReadonlyArray<
    Omit<RemovalReasonPayload, 'sourceId'> | RemovalReasonPayload
  >
): Promise<boolean> => {
  const actual = await reddit.getSubredditRemovalReasons(subredditName);
  return (
    actual.length === expected.length &&
    actual.every((reason, index) => {
      const wanted = expected[index];
      return (
        wanted !== undefined &&
        reason.title === wanted.title &&
        reason.message === wanted.message
      );
    })
  );
};

export const restoreSnapshot = async (
  snapshot: ConfigurationSnapshot
): Promise<'succeeded' | 'partial' | 'failed'> => {
  let cleanupSucceeded = true;
  try {
    await deleteCurrentConfiguration(snapshot.subredditName);
  } catch {
    cleanupSucceeded = false;
  }

  let rulesCreated = false;
  let reasonsCreated = false;
  try {
    await createRulesSequentially(snapshot.subredditName, snapshot.rules);
    rulesCreated = true;
  } catch (error) {
    console.error('Rule rollback failed', error);
  }
  try {
    await createRemovalReasonsSequentially(
      snapshot.subredditName,
      [...snapshot.removalReasons].sort((a, b) => a.order - b.order)
    );
    reasonsCreated = true;
  } catch (error) {
    console.error('Removal reason rollback failed', error);
  }

  const [rulesVerified, reasonsVerified] = await Promise.all([
    verifyRules(snapshot.subredditName, snapshot.rules).catch(() => false),
    verifyRemovalReasons(
      snapshot.subredditName,
      [...snapshot.removalReasons].sort((a, b) => a.order - b.order)
    ).catch(() => false),
  ]);
  if (cleanupSucceeded && rulesVerified && reasonsVerified) return 'succeeded';
  if (rulesCreated || reasonsCreated || rulesVerified || reasonsVerified) {
    return 'partial';
  }
  return 'failed';
};

type OperationContext = {
  subredditId: string;
  subredditName: string;
  moderatorId: string;
};

const executeOperation = async (
  context: OperationContext,
  type: 'replace' | 'remove-all',
  targetSource?: ResolvedConfiguration | (() => Promise<ResolvedConfiguration>),
  preflight?: () => Promise<void>
): Promise<OperationResult> => {
  const operationId = randomUUID();
  const lock = await acquireOperationLock(context.subredditId);
  let snapshot: ConfigurationSnapshot | undefined;
  let destructiveStarted = false;
  let failedStep = 'initialization';
  try {
    await preflight?.();
    failedStep = 'revalidate template and target';
    const target =
      typeof targetSource === 'function' ? await targetSource() : targetSource;

    failedStep = 'snapshot existing configuration';
    snapshot = await readSnapshot(
      context.subredditId,
      context.subredditName,
      context.moderatorId,
      operationId,
      type
    );
    await storeSnapshot(snapshot);
    await renewOperationLock(lock);

    failedStep = 'delete existing removal reasons and rules';
    destructiveStarted = true;
    await deleteCurrentConfiguration(context.subredditName);
    await renewOperationLock(lock);

    if (target) {
      failedStep = 'create replacement rules';
      await createRulesSequentially(context.subredditName, target.rules);
      await renewOperationLock(lock);
      failedStep = 'create replacement removal reasons';
      await createRemovalReasonsSequentially(
        context.subredditName,
        target.removalReasons
      );
      await renewOperationLock(lock);
      failedStep = 'verify replacement';
      const [rulesVerified, reasonsVerified] = await Promise.all([
        verifyRules(context.subredditName, target.rules),
        verifyRemovalReasons(context.subredditName, target.removalReasons),
      ]);
      if (!rulesVerified || !reasonsVerified) {
        throw new Error('Reddit returned a configuration that did not match');
      }
    } else {
      failedStep = 'verify removal';
      const [rules, reasons] = await Promise.all([
        reddit.getRules(context.subredditName),
        reddit.getSubredditRemovalReasons(context.subredditName),
      ]);
      if (rules.length || reasons.length) {
        throw new Error('Reddit still reports rules or removal reasons');
      }
    }

    snapshot.status = 'success';
    await storeSnapshot(snapshot);
    const result = {
      success: true,
      rules: target?.rules.length ?? snapshot.rules.length,
      removalReasons:
        target?.removalReasons.length ?? snapshot.removalReasons.length,
      rollback: 'not-needed' as const,
    };
    console.info(
      JSON.stringify({
        event: `rule-replacer-${type}-success`,
        operationId,
        subredditId: context.subredditId,
        rules: result.rules,
        removalReasons: result.removalReasons,
      })
    );
    return result;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    let rollback: OperationResult['rollback'] = 'not-needed';
    if (snapshot && destructiveStarted) {
      rollback = await restoreSnapshot(snapshot);
      snapshot.status = 'failed';
      snapshot.failedStep = failedStep;
      await storeSnapshot(snapshot);
    }
    console.error(
      JSON.stringify({
        event: `rule-replacer-${type}-failed`,
        operationId,
        subredditId: context.subredditId,
        failedStep,
        rollback,
        error: message,
      })
    );
    return {
      success: false,
      rules: 0,
      removalReasons: 0,
      rollback,
      error: `${failedStep}: ${message}`,
    };
  } finally {
    await releaseOperationLock(lock).catch((error) =>
      console.error('Could not release Rule Replacer lock', error)
    );
  }
};

export const replaceConfiguration = (
  context: OperationContext,
  target: ResolvedConfiguration | (() => Promise<ResolvedConfiguration>)
): Promise<OperationResult> => executeOperation(context, 'replace', target);

export const removeAllConfiguration = (
  context: OperationContext,
  preflight?: () => Promise<void>
): Promise<OperationResult> =>
  executeOperation(context, 'remove-all', undefined, preflight);
