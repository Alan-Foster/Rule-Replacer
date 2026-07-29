import { Hono } from 'hono';
import type { Form, FormField, UiResponse } from '@devvit/web/shared';
import { COMMUNITY_TYPES, CONFIGURATION_PAGES } from '../shared/constants';
import type { CommunityType, TemplateRule } from '../shared/schema';
import type {
  ResolvedConfiguration,
  RuleSelections,
  WorkflowSession,
} from '../shared/types';
import { requireAuthorizedModerator } from '../server/services/permissions';
import {
  removeAllConfiguration,
  replaceConfiguration,
} from '../server/services/ruleManager';
import {
  defaultSelections,
  resolveConfiguration,
} from '../server/services/templateResolver';
import {
  deleteWorkflow,
  createWorkflow,
  getActiveWorkflow,
  saveWorkflow,
} from '../server/services/workflowStore';
import { loadTemplatePage } from '../server/services/wikiTemplate';

export const forms = new Hono();

type Values = Record<string, unknown>;

const toast = (error: unknown): UiResponse => ({
  showToast:
    error instanceof Error
      ? error.message
      : 'Rule Replacer could not complete that step. Try again.',
});

const selectedValue = (value: unknown): string | undefined =>
  Array.isArray(value) && typeof value[0] === 'string'
    ? value[0]
    : typeof value === 'string'
      ? value
      : undefined;

const isCommunityType = (value: string | undefined): value is CommunityType =>
  value !== undefined && (COMMUNITY_TYPES as readonly string[]).includes(value);

const enabledName = (rule: TemplateRule) => `enabled_${rule.id}`;
const inputName = (rule: TemplateRule, name: string) =>
  `input_${rule.id}_${name}`;
const variantName = (rule: TemplateRule) => `variant_${rule.id}`;

const ruleFields = (rule: TemplateRule, position: number): FormField => {
  const fields: FormField[] = [
    {
      type: 'boolean',
      name: enabledName(rule),
      label: `Include Rule ${position}: ${rule.shortName}`,
      defaultValue: rule.enabledByDefault,
    },
  ];
  for (const input of rule.inputs) {
    fields.push({
      type: 'paragraph',
      name: inputName(rule, input.name),
      label: input.label,
      helpText: `${input.helpText} Example: ${input.example}`,
      placeholder: input.example,
      lineHeight: 3,
    });
  }
  if (rule.variantSelector) {
    fields.push({
      type: 'select',
      name: variantName(rule),
      label: rule.variantSelector.label,
      helpText: rule.variantSelector.helpText,
      required: true,
      defaultValue: [rule.variantSelector.defaultValue],
      options: rule.variantSelector.options,
    });
  }
  return {
    type: 'group',
    label: `Rule ${position}`,
    fields,
  };
};

const configurationForm = (
  workflow: WorkflowSession,
  template: Awaited<ReturnType<typeof loadTemplatePage>>['template']
): Form => {
  const community = template.communityTypes[workflow.communityType];
  const pages = CONFIGURATION_PAGES[workflow.communityType];
  const bounds = pages[workflow.page];
  if (!bounds) throw new Error('The configuration page is invalid.');
  const [start, end] = bounds;
  return {
    title: `${community.label} Rules (${workflow.page + 1}/${pages.length})`,
    description:
      'Disable any rule you do not want. Custom sentences and policy choices apply only to enabled rules.',
    fields: community.rules
      .slice(start, end)
      .map((rule, index) => ruleFields(rule, start + index + 1)),
    acceptLabel:
      workflow.page === pages.length - 1 ? 'Review Changes' : 'Continue',
    cancelLabel: 'Cancel',
  };
};

const capturePageSelections = (
  workflow: WorkflowSession,
  rules: TemplateRule[],
  values: Values
): RuleSelections => {
  const selections = structuredClone(workflow.selections);
  for (const rule of rules) {
    const enabled = values[enabledName(rule)] === true;
    const inputs: Record<string, string> = {};
    if (enabled) {
      for (const input of rule.inputs) {
        const value = values[inputName(rule, input.name)];
        if (typeof value === 'string') inputs[input.name] = value;
      }
    }
    selections[rule.id] = {
      enabled,
      inputs,
      variant: rule.variantSelector
        ? (selectedValue(values[variantName(rule)]) ??
          rule.variantSelector.defaultValue)
        : null,
    };
  }
  return selections;
};

const reviewForm = (
  workflow: WorkflowSession,
  resolved: ResolvedConfiguration
): Form => {
  const summary = [
    `Subreddit: r/${workflow.subredditName}`,
    `Community type: ${resolved.communityLabel}`,
    `Rules to create: ${resolved.rules.length}`,
    `Removal reasons to create: ${resolved.removalReasons.length}`,
    '',
    `Enabled rules:\n${resolved.enabledTitles.map((title) => `• ${title}`).join('\n') || 'None'}`,
    '',
    `Skipped rules:\n${resolved.skippedTitles.map((title) => `• ${title}`).join('\n') || 'None'}`,
    resolved.selectedPolicies.length
      ? `\nSelected policies:\n${resolved.selectedPolicies.map((item) => `• ${item}`).join('\n')}`
      : '',
    resolved.customSentences.length
      ? `\nCustom sentences:\n${resolved.customSentences.map((item) => `• ${item}`).join('\n')}`
      : '',
  ]
    .filter((part) => part !== '')
    .join('\n');
  return {
    title: 'Review Rule Replacement',
    description:
      'All existing rules and removal reasons will be deleted and replaced with the configuration below.',
    fields: [
      {
        type: 'paragraph',
        name: 'summary',
        label: 'Replacement summary',
        defaultValue: summary,
        disabled: true,
        lineHeight: 12,
      },
      {
        type: 'boolean',
        name: 'confirmed',
        label:
          'I understand this deletes all existing rules and removal reasons',
        defaultValue: false,
      },
      {
        type: 'string',
        name: 'confirmationText',
        label: 'Type REPLACE to confirm',
        required: true,
      },
    ],
    acceptLabel: 'Replace Rules',
    cancelLabel: 'Cancel',
  };
};

const loadMatchingWorkflow = async () => {
  const authorized = await requireAuthorizedModerator();
  const workflow = await getActiveWorkflow(
    authorized.subredditId,
    authorized.moderatorId
  );
  if (
    workflow.subredditName.toLocaleLowerCase() !==
    authorized.subredditName.toLocaleLowerCase()
  ) {
    throw new Error('This workflow belongs to another subreddit.');
  }
  const loaded = await loadTemplatePage(authorized.subredditName);
  if (
    loaded.page.revisionId !== workflow.templateRevisionId ||
    loaded.hash !== workflow.templateHash
  ) {
    await deleteWorkflow(workflow);
    throw new Error(
      'rules-template changed during this workflow. Start Rule Replacer again.'
    );
  }
  return { authorized, workflow, loaded };
};

forms.post('/replace/community', async (c) => {
  try {
    const values = await c.req.json<Values>();
    const communityType = selectedValue(values.communityType);
    if (!isCommunityType(communityType)) {
      throw new Error('Choose Content, Safe Space, or NSFW.');
    }
    const authorized = await requireAuthorizedModerator();
    const loaded = await loadTemplatePage(authorized.subredditName);
    const workflow = await createWorkflow({
      subredditId: authorized.subredditId,
      subredditName: authorized.subredditName,
      moderatorId: authorized.moderatorId,
      communityType,
      templateRevisionId: loaded.page.revisionId,
      templateHash: loaded.hash,
      page: 0,
      selections: defaultSelections(loaded.template, communityType),
    });
    return c.json<UiResponse>({
      showForm: {
        name: 'replaceConfigure',
        form: configurationForm(workflow, loaded.template),
      },
    });
  } catch (error) {
    return c.json<UiResponse>(toast(error));
  }
});

forms.post('/replace/configure', async (c) => {
  try {
    const values = await c.req.json<Values>();
    const { workflow, loaded } = await loadMatchingWorkflow();
    if (workflow.phase !== 'configuration') {
      throw new Error(
        'This configuration has already been submitted for review.'
      );
    }
    const pages = CONFIGURATION_PAGES[workflow.communityType];
    const bounds = pages[workflow.page];
    if (!bounds) throw new Error('The configuration page is invalid.');
    const [start, end] = bounds;
    const rules = loaded.template.communityTypes[
      workflow.communityType
    ].rules.slice(start, end);
    workflow.selections = capturePageSelections(workflow, rules, values);

    if (workflow.page < pages.length - 1) {
      workflow.page += 1;
      await saveWorkflow(workflow);
      return c.json<UiResponse>({
        showForm: {
          name: 'replaceConfigure',
          form: configurationForm(workflow, loaded.template),
        },
      });
    }

    const resolved = resolveConfiguration(
      loaded.template,
      workflow.communityType,
      workflow.selections,
      workflow.subredditName
    );
    workflow.phase = 'review';
    await saveWorkflow(workflow);
    return c.json<UiResponse>({
      showForm: {
        name: 'replaceReview',
        form: reviewForm(workflow, resolved),
      },
    });
  } catch (error) {
    return c.json<UiResponse>(toast(error));
  }
});

forms.post('/replace/review', async (c) => {
  try {
    const values = await c.req.json<Values>();
    if (values.confirmed !== true || values.confirmationText !== 'REPLACE') {
      throw new Error('Check the confirmation box and type exactly REPLACE.');
    }
    const { authorized, workflow } = await loadMatchingWorkflow();
    if (workflow.phase !== 'review') {
      throw new Error('Complete the rule configuration before confirming.');
    }
    const result = await replaceConfiguration(authorized, async () => {
      await requireAuthorizedModerator();
      const current = await loadTemplatePage(authorized.subredditName);
      if (
        current.page.revisionId !== workflow.templateRevisionId ||
        current.hash !== workflow.templateHash
      ) {
        throw new Error(
          'rules-template changed during this workflow. Start Rule Replacer again.'
        );
      }
      return resolveConfiguration(
        current.template,
        workflow.communityType,
        workflow.selections,
        authorized.subredditName
      );
    });
    if (result.success) {
      workflow.completed = true;
      await deleteWorkflow(workflow);
      const skipped = Object.values(workflow.selections).filter(
        (item) => !item.enabled
      ).length;
      return c.json<UiResponse>({
        showToast: {
          appearance: 'success',
          text: `Created ${result.rules} rules and ${result.removalReasons} removal reasons; skipped ${skipped} rules.`,
        },
      });
    }
    if (result.error?.includes('rules-template changed')) {
      await deleteWorkflow(workflow);
    }
    throw new Error(
      `Replacement failed: ${result.error}. Rollback: ${result.rollback}.`
    );
  } catch (error) {
    return c.json<UiResponse>(toast(error));
  }
});

forms.post('/remove-all', async (c) => {
  try {
    const values = await c.req.json<Values>();
    if (values.confirmed !== true || values.confirmationText !== 'REMOVE ALL') {
      throw new Error(
        'Check the confirmation box and type exactly REMOVE ALL.'
      );
    }
    const authorized = await requireAuthorizedModerator();
    const result = await removeAllConfiguration(authorized, async () => {
      await requireAuthorizedModerator();
    });
    if (!result.success) {
      throw new Error(
        `Removal failed: ${result.error}. Rollback: ${result.rollback}.`
      );
    }
    return c.json<UiResponse>({
      showToast: {
        appearance: 'success',
        text: `Removed ${result.rules} rules and ${result.removalReasons} removal reasons.`,
      },
    });
  } catch (error) {
    return c.json<UiResponse>(toast(error));
  }
});
