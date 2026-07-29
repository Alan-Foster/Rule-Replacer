export const TEMPLATE_PAGE = 'rules-template';
export const SUPPORTED_SCHEMA_VERSION = 1;

export const REDDIT_LIMITS = {
  rules: 15,
  removalReasons: 50,
  ruleShortName: 100,
  ruleDescription: 500,
  ruleViolationReason: 100,
  removalReasonTitle: 100,
  removalReasonMessage: 10_000,
} as const;

export const WORKFLOW_TTL_MS = 15 * 60 * 1000;
export const LOCK_TTL_MS = 15 * 60 * 1000;
export const SUCCESS_SNAPSHOT_TTL_MS = 24 * 60 * 60 * 1000;
export const FAILURE_SNAPSHOT_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export const COMMUNITY_TYPES = ['content', 'safe-space', 'nsfw'] as const;
export const RULE_KINDS = ['all', 'link', 'comment'] as const;

export const CONFIGURATION_PAGES: Record<
  (typeof COMMUNITY_TYPES)[number],
  ReadonlyArray<readonly [number, number]>
> = {
  content: [
    [0, 4],
    [4, 8],
    [8, 12],
  ],
  'safe-space': [
    [0, 4],
    [4, 8],
    [8, 12],
  ],
  nsfw: [
    [0, 5],
    [5, 9],
    [9, 13],
  ],
};
