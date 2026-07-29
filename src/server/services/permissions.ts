import { context, reddit } from '@devvit/web/server';

export type AuthorizedContext = {
  subredditId: string;
  subredditName: string;
  moderatorId: string;
};

export const requireAuthorizedModerator =
  async (): Promise<AuthorizedContext> => {
    if (!context.userId || !context.subredditId || !context.subredditName) {
      throw new Error('Sign in as a moderator and try again.');
    }
    const user = await reddit.getCurrentUser();
    if (!user || user.id !== context.userId) {
      throw new Error('Your moderator identity could not be verified.');
    }
    const permissions = await user.getModPermissionsForSubreddit(
      context.subredditName
    );
    const authorized =
      permissions.includes('all') ||
      (permissions.includes('config') && permissions.includes('wiki'));
    if (!authorized) {
      throw new Error(
        'You need Manage Settings and Manage Wiki Pages permissions to use Rule Replacer.'
      );
    }
    return {
      subredditId: context.subredditId,
      subredditName: context.subredditName,
      moderatorId: context.userId,
    };
  };
