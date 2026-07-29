import { Hono } from 'hono';
import type {
  OnAppInstallRequest,
  OnAppUpgradeRequest,
  TriggerResponse,
} from '@devvit/web/shared';
import { ensureTemplatePage } from '../server/services/wikiTemplate';

export const triggers = new Hono();

const repairTemplate = async (subredditName: string | undefined) => {
  if (!subredditName) {
    throw new Error('The app trigger did not include a subreddit name.');
  }
  await ensureTemplatePage(subredditName);
};

triggers.post('/on-app-install', async (c) => {
  const input = await c.req.json<OnAppInstallRequest>();
  try {
    await repairTemplate(input.subreddit?.name);
  } catch (error) {
    console.error(
      'Rule Replacer installation could not prepare rules-template',
      {
        subreddit: input.subreddit?.name,
        error: error instanceof Error ? error.message : String(error),
      }
    );
  }
  return c.json<TriggerResponse>({});
});

triggers.post('/on-app-upgrade', async (c) => {
  const input = await c.req.json<OnAppUpgradeRequest>();
  try {
    await repairTemplate(input.subreddit?.name);
  } catch (error) {
    console.error('Rule Replacer upgrade could not repair rules-template', {
      subreddit: input.subreddit?.name,
      error: error instanceof Error ? error.message : String(error),
    });
  }
  return c.json<TriggerResponse>({});
});
