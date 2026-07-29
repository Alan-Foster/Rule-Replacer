import { Hono } from 'hono';
import { reddit } from '@devvit/web/server';
import type { FormField, UiResponse } from '@devvit/web/shared';
import { requireAuthorizedModerator } from '../server/services/permissions';
import { ensureTemplatePage } from '../server/services/wikiTemplate';

export const menu = new Hono();

const communityFields: FormField[] = [
  {
    type: 'select',
    name: 'communityType',
    label: 'Community type',
    required: true,
    defaultValue: ['content'],
    options: [
      { label: 'Content', value: 'content' },
      { label: 'Safe Space', value: 'safe-space' },
      { label: 'NSFW', value: 'nsfw' },
    ],
    helpText:
      'Content is for topic and discussion communities. Safe Space is for support communities serving vulnerable users. NSFW is for adult-content communities.',
  },
];

const errorResponse = (error: unknown): UiResponse => ({
  showToast:
    error instanceof Error
      ? error.message
      : 'Rule Replacer could not start. Try again.',
});

menu.post('/replace-rules', async (c) => {
  try {
    const authorized = await requireAuthorizedModerator();
    await ensureTemplatePage(authorized.subredditName);
    return c.json<UiResponse>({
      showForm: {
        name: 'replaceCommunity',
        form: {
          title: 'Rule Replacer: Replace Rules',
          description:
            'Choose a template. Existing rules and removal reasons will not be modified until final confirmation.',
          fields: communityFields,
          acceptLabel: 'Configure Rules',
          cancelLabel: 'Cancel',
        },
      },
    });
  } catch (error) {
    return c.json<UiResponse>(errorResponse(error));
  }
});

menu.post('/remove-all-rules', async (c) => {
  try {
    const authorized = await requireAuthorizedModerator();
    await ensureTemplatePage(authorized.subredditName);
    const [rules, removalReasons] = await Promise.all([
      reddit.getRules(authorized.subredditName),
      reddit.getSubredditRemovalReasons(authorized.subredditName),
    ]);
    return c.json<UiResponse>({
      showForm: {
        name: 'removeAll',
        form: {
          title: 'Rule Replacer: Remove All Rules',
          description: `r/${authorized.subredditName} currently has ${rules.length} rules and ${removalReasons.length} removal reasons. This permanently removes all of them. It does not modify the rules-template wiki page or any other subreddit settings.`,
          fields: [
            {
              type: 'boolean',
              name: 'confirmed',
              label:
                'I understand all rules and removal reasons will be removed',
              defaultValue: false,
            },
            {
              type: 'string',
              name: 'confirmationText',
              label: 'Type REMOVE ALL to confirm',
              required: true,
            },
          ],
          acceptLabel: 'Remove All',
          cancelLabel: 'Cancel',
        },
      },
    });
  } catch (error) {
    return c.json<UiResponse>(errorResponse(error));
  }
});
