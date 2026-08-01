import { REDDIT_LIMITS } from '../../shared/constants';
import type {
  CommunityType,
  RulesTemplate,
  TemplateRule,
} from '../../shared/schema';
import type { ResolvedConfiguration, RuleSelections } from '../../shared/types';

const unresolvedPattern = /\{\{[A-Z][A-Z0-9_]*\}\}/;
const slashMarkerPattern = /\/{5}|\\{5}/;
const archivePattern =
  /(?:^|\n)\s*OR\s*(?:\n|$)|OLD\s*\/\s*OUTDATED|Removed Rules|DISABLED RULE/i;

export const normalizeSentence = (
  value: unknown,
  rule: TemplateRule,
  inputName: string
): string => {
  const definition = rule.inputs.find((input) => input.name === inputName);
  if (!definition)
    throw new Error(`${rule.id} has no input named ${inputName}`);
  if (typeof value !== 'string') {
    throw new Error(`${rule.shortName}: ${definition.label} is required`);
  }
  let normalized = value.trim().replace(/\s+/g, ' ');
  if (!normalized) {
    throw new Error(`${rule.shortName}: ${definition.label} is required`);
  }
  if (normalized === definition.example.trim()) {
    throw new Error(
      `${rule.shortName}: replace the example for ${definition.label}`
    );
  }
  if (normalized.length < (definition.minLength ?? 1)) {
    throw new Error(
      `${rule.shortName}: ${definition.label} must be at least ${definition.minLength} characters`
    );
  }
  if (
    slashMarkerPattern.test(normalized) ||
    unresolvedPattern.test(normalized)
  ) {
    throw new Error(
      `${rule.shortName}: ${definition.label} contains an unresolved placeholder`
    );
  }
  if (!/[.!?]$/.test(normalized)) normalized += '.';
  return normalized;
};

export const defaultSelections = (
  template: RulesTemplate,
  communityType: CommunityType
): RuleSelections =>
  Object.fromEntries(
    template.communityTypes[communityType].rules.map((rule) => [
      rule.id,
      {
        enabled: rule.enabledByDefault,
        inputs: {},
        variant: rule.variantSelector?.defaultValue ?? null,
      },
    ])
  );

const replaceTokens = (
  text: string,
  rule: TemplateRule,
  values: Record<string, string>,
  subredditName: string,
  bulletStandaloneTokens = false
): string => {
  let resolved = text.replaceAll('{community_name}', `r/${subredditName}`);
  for (const input of rule.inputs) {
    const value = values[input.name];
    if (!value) continue;
    if (bulletStandaloneTokens) {
      const escapedToken = input.token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const standaloneToken = new RegExp(
        `(^|\\n)([\\t ]*)${escapedToken}[\\t ]*(?=\\n|$)`,
        'g'
      );
      resolved = resolved.replace(
        standaloneToken,
        (_match, lineStart: string, indentation: string) =>
          `${lineStart}${indentation}- ${value}`
      );
    }
    resolved = resolved.replaceAll(input.token, value);
  }
  return resolved;
};

const assertLength = (
  ruleId: string,
  field: string,
  value: string,
  limit: number
): void => {
  if (!value.trim()) throw new Error(`${ruleId}.${field} must not be empty`);
  if (value.length > limit) {
    throw new Error(
      `${ruleId}.${field} is ${value.length} characters; the limit is ${limit}`
    );
  }
  if (unresolvedPattern.test(value)) {
    throw new Error(`${ruleId}.${field} contains an unresolved token`);
  }
  if (slashMarkerPattern.test(value) || archivePattern.test(value)) {
    throw new Error(`${ruleId}.${field} contains an obsolete source marker`);
  }
};

export const resolveConfiguration = (
  template: RulesTemplate,
  communityType: CommunityType,
  selections: RuleSelections,
  subredditName: string
): ResolvedConfiguration => {
  const community = template.communityTypes[communityType];
  const result: ResolvedConfiguration = {
    communityType,
    communityLabel: community.label,
    rules: [],
    removalReasons: [],
    enabledTitles: [],
    skippedTitles: [],
    selectedPolicies: [],
    customSentences: [],
  };

  for (const rule of community.rules) {
    const selection = selections[rule.id] ?? {
      enabled: rule.enabledByDefault,
      inputs: {},
      variant: rule.variantSelector?.defaultValue ?? null,
    };
    if (!selection.enabled) {
      result.skippedTitles.push(rule.shortName);
      continue;
    }

    const inputs: Record<string, string> = {};
    for (const input of rule.inputs) {
      if (input.required) {
        inputs[input.name] = normalizeSentence(
          selection.inputs[input.name],
          rule,
          input.name
        );
        result.customSentences.push(inputs[input.name]!);
      }
    }

    let content = {
      shortName: rule.shortName,
      violationReason: rule.violationReason,
      description: rule.description,
      removalReason: rule.removalReason,
    };
    if (rule.variantSelector && rule.variants) {
      const selected = selection.variant ?? rule.variantSelector.defaultValue;
      const variant = rule.variants[selected];
      if (!variant) {
        throw new Error(`${rule.id} has no variant named "${selected}"`);
      }
      content = variant;
      const option = rule.variantSelector.options.find(
        (candidate) => candidate.value === selected
      );
      result.selectedPolicies.push(
        `${rule.variantSelector.label}: ${option?.label ?? selected}`
      );
    }

    const shortName = replaceTokens(
      content.shortName,
      rule,
      inputs,
      subredditName
    );
    const violationReason = replaceTokens(
      content.violationReason,
      rule,
      inputs,
      subredditName
    );
    const description = replaceTokens(
      content.description,
      rule,
      inputs,
      subredditName,
      true
    );
    const removalTitle = replaceTokens(
      content.removalReason.title,
      rule,
      inputs,
      subredditName
    );
    const removalMessage = replaceTokens(
      content.removalReason.message,
      rule,
      inputs,
      subredditName
    );

    assertLength(rule.id, 'shortName', shortName, REDDIT_LIMITS.ruleShortName);
    assertLength(
      rule.id,
      'violationReason',
      violationReason,
      REDDIT_LIMITS.ruleViolationReason
    );
    assertLength(
      rule.id,
      'description',
      description,
      REDDIT_LIMITS.ruleDescription
    );
    assertLength(
      rule.id,
      'removalReason.title',
      removalTitle,
      REDDIT_LIMITS.removalReasonTitle
    );
    assertLength(
      rule.id,
      'removalReason.message',
      removalMessage,
      REDDIT_LIMITS.removalReasonMessage
    );

    result.rules.push({
      sourceId: rule.id,
      shortName,
      violationReason,
      description,
      kind: rule.kind,
    });
    result.removalReasons.push({
      sourceId: rule.id,
      title: removalTitle,
      message: removalMessage,
    });
    result.enabledTitles.push(shortName);
  }

  if (result.rules.length > REDDIT_LIMITS.rules) {
    throw new Error(`The selected template exceeds Reddit’s rule limit`);
  }
  if (result.removalReasons.length > REDDIT_LIMITS.removalReasons) {
    throw new Error(
      `The selected template exceeds Reddit’s removal reason limit`
    );
  }
  if (result.rules.length !== result.removalReasons.length) {
    throw new Error('Every enabled rule must have one removal reason');
  }
  const names = result.rules.map((rule) => rule.shortName.toLocaleLowerCase());
  if (new Set(names).size !== names.length) {
    throw new Error('Enabled rule names must be unique');
  }
  JSON.stringify(result);
  return result;
};
