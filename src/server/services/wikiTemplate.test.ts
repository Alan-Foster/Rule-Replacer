import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocked = vi.hoisted(() => ({
  page: {
    name: 'rules-template',
    content: '{}',
    revisionId: 'revision-id',
  },
  reddit: {
    getWikiPages: vi.fn(),
    getWikiPage: vi.fn(),
    createWikiPage: vi.fn(),
    updateWikiPageSettings: vi.fn(),
  },
}));

vi.mock('@devvit/web/server', () => ({ reddit: mocked.reddit }));

import { DEFAULT_RULES_TEMPLATE_JSON } from '../templates/defaultRulesTemplate';
import { ensureTemplatePage } from './wikiTemplate';

describe('rules-template lifecycle', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocked.reddit.getWikiPage.mockResolvedValue(mocked.page);
    mocked.reddit.createWikiPage.mockResolvedValue(mocked.page);
    mocked.reddit.updateWikiPageSettings.mockResolvedValue({});
  });

  it('preserves an existing rules-template page', async () => {
    mocked.reddit.getWikiPages.mockResolvedValue(['rules-template']);
    const result = await ensureTemplatePage('ExampleSub');
    expect(result.created).toBe(false);
    expect(mocked.reddit.createWikiPage).not.toHaveBeenCalled();
    expect(mocked.reddit.updateWikiPageSettings).not.toHaveBeenCalled();
  });

  it('creates and secures a missing rules-template page', async () => {
    mocked.reddit.getWikiPages.mockResolvedValue([]);
    const result = await ensureTemplatePage('ExampleSub');
    expect(result.created).toBe(true);
    expect(mocked.reddit.createWikiPage).toHaveBeenCalledWith(
      expect.objectContaining({
        subredditName: 'ExampleSub',
        page: 'rules-template',
        content: DEFAULT_RULES_TEMPLATE_JSON,
      })
    );
    expect(mocked.reddit.updateWikiPageSettings).toHaveBeenCalledWith({
      subredditName: 'ExampleSub',
      page: 'rules-template',
      listed: false,
      permLevel: 2,
    });
  });
});
