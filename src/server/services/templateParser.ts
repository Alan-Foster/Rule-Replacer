import { createHash } from 'node:crypto';
import { ZodError } from 'zod';
import {
  rulesTemplateSchema,
  type RulesTemplate,
  type TemplateRule,
} from '../../shared/schema';

const tokenPattern = /\{\{[A-Z][A-Z0-9_]*\}\}/g;
const forbiddenMarkerPattern =
  /\/{5}|\\{5}|(?:^|\n)\s*OR\s*(?:\n|$)|OLD\s*\/\s*OUTDATED|Removed Rules|DISABLED RULE/i;

const allRuleText = (rule: TemplateRule): string[] => {
  const values = [
    rule.shortName,
    rule.violationReason,
    rule.description,
    rule.removalReason.title,
    rule.removalReason.message,
  ];
  for (const variant of Object.values(rule.variants ?? {})) {
    values.push(
      variant.shortName,
      variant.violationReason,
      variant.description,
      variant.removalReason.title,
      variant.removalReason.message
    );
  }
  return values;
};

const validateTemplateTokens = (template: RulesTemplate): void => {
  for (const community of Object.values(template.communityTypes)) {
    for (const rule of community.rules) {
      const defined = new Set(rule.inputs.map((input) => input.token));
      const used = new Set(
        allRuleText(rule).flatMap((text) => text.match(tokenPattern) ?? [])
      );
      for (const token of used) {
        if (!defined.has(token)) {
          throw new Error(
            `${rule.id} uses ${token} without an input definition`
          );
        }
      }
      for (const token of defined) {
        if (!used.has(token)) {
          throw new Error(`${rule.id} defines unused input token ${token}`);
        }
      }
      const forbidden = allRuleText(rule).find((text) =>
        forbiddenMarkerPattern.test(text)
      );
      if (forbidden) {
        throw new Error(`${rule.id} contains an archival or source marker`);
      }
    }
  }
};

const formatZodError = (error: ZodError): string =>
  error.issues
    .map((issue) => {
      const path = issue.path.length ? issue.path.join('.') : 'template';
      return `${path}: ${issue.message}`;
    })
    .join('; ');

export const parseRulesTemplate = (raw: string): RulesTemplate => {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch (error) {
    const detail =
      error instanceof Error ? error.message : 'Unknown JSON error';
    throw new Error(`rules-template is not valid JSON: ${detail}`, {
      cause: error,
    });
  }

  const result = rulesTemplateSchema.safeParse(value);
  if (!result.success) {
    throw new Error(
      `rules-template is invalid: ${formatZodError(result.error)}`
    );
  }
  validateTemplateTokens(result.data);
  return result.data;
};

export const hashTemplate = (raw: string): string =>
  createHash('sha256').update(raw, 'utf8').digest('hex');
