import {
  reddit,
  type WikiPage,
  type WikiPagePermissionLevel,
} from '@devvit/web/server';
import { TEMPLATE_PAGE } from '../../shared/constants';
import { DEFAULT_RULES_TEMPLATE_JSON } from '../templates/defaultRulesTemplate';
import { hashTemplate, parseRulesTemplate } from './templateParser';

export type LoadedWikiTemplate = {
  page: WikiPage;
  template: ReturnType<typeof parseRulesTemplate>;
  hash: string;
};

export const ensureTemplatePage = async (
  subredditName: string
): Promise<{ created: boolean; page: WikiPage }> => {
  const pages = await reddit.getWikiPages(subredditName);
  const existingName = pages.find(
    (page) => page.toLocaleLowerCase() === TEMPLATE_PAGE
  );
  if (existingName) {
    const page = await reddit.getWikiPage(subredditName, existingName);
    console.info(
      JSON.stringify({
        event: 'rules-template-preserved',
        subreddit: subredditName,
        revisionId: page.revisionId,
      })
    );
    return { created: false, page };
  }

  try {
    const page = await reddit.createWikiPage({
      subredditName,
      page: TEMPLATE_PAGE,
      content: DEFAULT_RULES_TEMPLATE_JSON,
      reason: 'Create the default Rule Replacer template',
    });
    await reddit.updateWikiPageSettings({
      subredditName,
      page: TEMPLATE_PAGE,
      listed: false,
      // The installed server barrel exposes this enum as a type-only export.
      permLevel: 2 as WikiPagePermissionLevel,
    });
    console.info(
      JSON.stringify({
        event: 'rules-template-created',
        subreddit: subredditName,
        revisionId: page.revisionId,
      })
    );
    return { created: true, page };
  } catch (error) {
    // An install/menu race may have created the page after the initial listing.
    const after = await reddit.getWikiPages(subredditName);
    if (after.some((page) => page.toLocaleLowerCase() === TEMPLATE_PAGE)) {
      return {
        created: false,
        page: await reddit.getWikiPage(subredditName, TEMPLATE_PAGE),
      };
    }
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(
      `Could not create r/${subredditName}/wiki/${TEMPLATE_PAGE}. Confirm the app has wiki access and that the subreddit wiki is enabled. ${detail}`,
      { cause: error }
    );
  }
};

export const loadTemplatePage = async (
  subredditName: string
): Promise<LoadedWikiTemplate> => {
  const { page } = await ensureTemplatePage(subredditName);
  return {
    page,
    template: parseRulesTemplate(page.content),
    hash: hashTemplate(page.content),
  };
};
