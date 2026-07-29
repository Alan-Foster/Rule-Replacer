import { z } from 'zod';
import {
  COMMUNITY_TYPES,
  REDDIT_LIMITS,
  RULE_KINDS,
  SUPPORTED_SCHEMA_VERSION,
} from './constants';

const nonempty = (label: string, max: number) =>
  z.string().trim().min(1, `${label} must not be empty`).max(max);

export const removalReasonSchema = z.object({
  title: nonempty('Removal reason title', REDDIT_LIMITS.removalReasonTitle),
  message: nonempty(
    'Removal reason message',
    REDDIT_LIMITS.removalReasonMessage
  ),
});

export const inputDefinitionSchema = z.object({
  name: z.string().regex(/^[a-z][A-Za-z0-9]*$/),
  token: z.string().regex(/^\{\{[A-Z][A-Z0-9_]*\}\}$/),
  label: z.string().trim().min(1),
  helpText: z.string().trim().min(1),
  example: z.string().trim().min(1),
  required: z.boolean(),
  minLength: z.number().int().min(1).optional(),
});

const variantContentSchema = z.object({
  shortName: nonempty('Rule name', REDDIT_LIMITS.ruleShortName),
  violationReason: nonempty(
    'Violation reason',
    REDDIT_LIMITS.ruleViolationReason
  ),
  description: nonempty('Rule description', REDDIT_LIMITS.ruleDescription),
  removalReason: removalReasonSchema,
});

export const variantSelectorSchema = z.object({
  name: z.string().regex(/^[a-z][A-Za-z0-9]*$/),
  label: z.string().trim().min(1),
  helpText: z.string().trim().min(1),
  defaultValue: z.string().trim().min(1),
  options: z
    .array(
      z.object({
        label: z.string().trim().min(1),
        value: z.string().trim().min(1),
      })
    )
    .min(2),
});

export const templateRuleSchema = z
  .object({
    id: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
    enabledByDefault: z.boolean(),
    kind: z.enum(RULE_KINDS),
    shortName: nonempty('Rule name', REDDIT_LIMITS.ruleShortName),
    violationReason: nonempty(
      'Violation reason',
      REDDIT_LIMITS.ruleViolationReason
    ),
    description: nonempty('Rule description', REDDIT_LIMITS.ruleDescription),
    removalReason: removalReasonSchema,
    inputs: z.array(inputDefinitionSchema),
    variantSelector: variantSelectorSchema.nullable(),
    variants: z.record(z.string(), variantContentSchema).nullable(),
  })
  .superRefine((rule, ctx) => {
    const selector = rule.variantSelector;
    const variants = rule.variants;
    if ((selector === null) !== (variants === null)) {
      ctx.addIssue({
        code: 'custom',
        message: 'variantSelector and variants must either both be set or null',
      });
      return;
    }
    if (!selector || !variants) return;

    const values = selector.options.map((option) => option.value);
    if (new Set(values).size !== values.length) {
      ctx.addIssue({
        code: 'custom',
        message: 'Variant option values must be unique',
      });
    }
    if (!values.includes(selector.defaultValue)) {
      ctx.addIssue({
        code: 'custom',
        message: `Default variant "${selector.defaultValue}" is not an option`,
      });
    }
    for (const value of values) {
      if (!variants[value]) {
        ctx.addIssue({
          code: 'custom',
          message: `Variant "${value}" is missing`,
        });
      }
    }
    for (const value of Object.keys(variants)) {
      if (!values.includes(value)) {
        ctx.addIssue({
          code: 'custom',
          message: `Variant "${value}" has no selector option`,
        });
      }
    }
  });

const communitySchema = z.object({
  label: z.string().trim().min(1),
  rules: z.array(templateRuleSchema).min(1).max(REDDIT_LIMITS.rules),
});

export const rulesTemplateSchema = z
  .object({
    schemaVersion: z.literal(SUPPORTED_SCHEMA_VERSION),
    templateVersion: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    source: z.object({
      name: z.string().trim().min(1),
      repository: z.url(),
    }),
    communityTypes: z.object({
      content: communitySchema,
      'safe-space': communitySchema,
      nsfw: communitySchema,
    }),
  })
  .superRefine((template, ctx) => {
    const seen = new Set<string>();
    for (const communityType of COMMUNITY_TYPES) {
      const rules = template.communityTypes[communityType].rules;
      for (const [index, rule] of rules.entries()) {
        if (seen.has(rule.id)) {
          ctx.addIssue({
            code: 'custom',
            path: ['communityTypes', communityType, 'rules', index, 'id'],
            message: `Duplicate rule ID: ${rule.id}`,
          });
        }
        seen.add(rule.id);
      }
    }
  });

export type RulesTemplate = z.infer<typeof rulesTemplateSchema>;
export type TemplateRule = z.infer<typeof templateRuleSchema>;
export type CommunityType = (typeof COMMUNITY_TYPES)[number];
export type RuleKind = (typeof RULE_KINDS)[number];
