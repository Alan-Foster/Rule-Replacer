import type { CommunityType, RuleKind } from './schema';

export type RuleSelections = Record<
  string,
  {
    enabled: boolean;
    inputs: Record<string, string>;
    variant: string | null;
  }
>;

export type WorkflowSession = {
  id: string;
  subredditId: string;
  subredditName: string;
  moderatorId: string;
  communityType: CommunityType;
  templateRevisionId: string;
  templateHash: string;
  page: number;
  phase: 'configuration' | 'review';
  selections: RuleSelections;
  createdAt: string;
  expiresAt: string;
  completed: boolean;
};

export type RulePayload = {
  sourceId: string;
  shortName: string;
  description: string;
  violationReason: string;
  kind: RuleKind;
};

export type RemovalReasonPayload = {
  sourceId: string;
  title: string;
  message: string;
};

export type ResolvedConfiguration = {
  communityType: CommunityType;
  communityLabel: string;
  rules: RulePayload[];
  removalReasons: RemovalReasonPayload[];
  enabledTitles: string[];
  skippedTitles: string[];
  selectedPolicies: string[];
  customSentences: string[];
};

export type RuleSnapshot = Omit<RulePayload, 'sourceId'> & {
  priority: number;
};

export type RemovalReasonSnapshot = {
  id: string;
  title: string;
  message: string;
  order: number;
};

export type ConfigurationSnapshot = {
  subredditId: string;
  subredditName: string;
  operationId: string;
  timestamp: string;
  moderatorId: string;
  operationType: 'replace' | 'remove-all';
  rules: RuleSnapshot[];
  removalReasons: RemovalReasonSnapshot[];
  status: 'pending' | 'success' | 'failed';
  failedStep?: string;
};

export type OperationResult = {
  success: boolean;
  rules: number;
  removalReasons: number;
  rollback: 'not-needed' | 'succeeded' | 'partial' | 'failed';
  error?: string;
};
