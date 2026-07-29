# Rule Replacer

Rule Replacer helps moderators replace all subreddit rules and matching removal reasons with a configurable template.

The app includes templates from:

- [https://github.com/Alan-Foster/Alan-Foster-Reddit-Rules-Template/blob/main/SFW-Content-Rules-List](https://github.com/Alan-Foster/Alan-Foster-Reddit-Rules-Template/blob/main/SFW-Content-Rules-List)
- [https://github.com/Alan-Foster/Alan-Foster-Reddit-Rules-Template/blob/main/Safe-Space-Rule-List](https://github.com/Alan-Foster/Alan-Foster-Reddit-Rules-Template/blob/main/Safe-Space-Rule-List)
- [https://github.com/Alan-Foster/Alan-Foster-Reddit-Rules-Template/blob/main/NSFW-Content-Rules-List](https://github.com/Alan-Foster/Alan-Foster-Reddit-Rules-Template/blob/main/NSFW-Content-Rules-List)

## Replace your rules

1. Open your subreddit's moderator menu.
2. Select **Rule Replacer: Replace Rules**.
3. Choose **Content**, **Safe Space**, or **NSFW**.
4. Choose which rules to include, complete any requested details, and review the summary.
5. Check the confirmation box, type `REPLACE`, and select **Replace Rules**.

This deletes every existing rule and removal reason before creating the selected replacements. The app saves a backup first, verifies the result, and attempts to restore the previous configuration if replacement fails.

## Remove all rules

Select **Rule Replacer: Remove All Rules** to delete every rule and removal reason without creating replacements. Check the confirmation box and type `REMOVE ALL` to continue.

## Permissions

You need both **Manage Settings** and **Manage Wiki Pages** moderator permissions, or full moderator permissions.

## Rules template

The app automatically creates an unlisted, moderators-only wiki page named `rules-template`. Reddit's newer wiki may not display it, so open it through classic Reddit:

`https://old.reddit.com/r/YOUR_SUBREDDIT/wiki/rules-template`

Replace `YOUR_SUBREDDIT` with your community's name.

Advanced users can edit this template, but its entire contents must remain valid raw JSON without Markdown code fences. An invalid template stops Rule Replacer before it deletes anything.
