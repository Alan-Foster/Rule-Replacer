import type { RulesTemplate, TemplateRule } from '../../shared/schema';

const source = {
  name: 'Alan Foster Reddit Rules Template',
  repository:
    'https://github.com/Alan-Foster/Alan-Foster-Reddit-Rules-Template',
};

const commonEnding =
  'If you have any questions, please send the moderation team a message. We’re grateful for your participation in the community and encourage you to post again!';

const rule = (
  id: string,
  shortName: string,
  description: string,
  removalTitle: string,
  removalMessage: string,
  extras: Partial<TemplateRule> = {}
): TemplateRule => ({
  id,
  enabledByDefault: true,
  kind: 'all',
  shortName,
  violationReason: shortName,
  description,
  removalReason: {
    title: removalTitle,
    message: removalMessage,
  },
  inputs: [],
  variantSelector: null,
  variants: null,
  ...extras,
});

const relevanceInputs: TemplateRule['inputs'] = [
  {
    name: 'relevanceSentence',
    token: '{{RELEVANCE_SENTENCE}}',
    label: 'Community relevance requirement',
    helpText:
      'Write one complete sentence describing what belongs in this community.',
    example:
      'Keep content relevant to handmade furniture, woodworking techniques, and tool recommendations.',
    required: true,
    minLength: 10,
  },
  {
    name: 'bannedContentSentence',
    token: '{{BANNED_CONTENT_SENTENCE}}',
    label: 'Banned content requirement',
    helpText:
      'Write one complete sentence describing content that is not allowed.',
    example:
      'Do not post AI-generated images, memes, referral links, or screenshots without context.',
    required: true,
    minLength: 10,
  },
];

const contentRules: TemplateRule[] = [
  rule(
    'content-01-civil',
    'Be Cool, Calm, and Civil',
    '- Follow Reddiquette and the Reddit Content Policy.\n- Treat everyone with respect.\n- Build a positive and helpful community.\n- Provide constructive criticism instead of complaining.\n- Do not advocate for harassment, harm, or hate.\n- Do not discriminate against anyone.\n- Report rule violations as you see them. Do not respond in the comments.',
    'Be Cool, Calm, and Civil',
    `Your content has been removed from {community_name} for violating the rule - Be Cool, Calm, and Civil.\nPlease follow Reddiquette and the Reddit Content Policy, treat everyone with respect, and do not use ALL CAPS or CrAzY cAsE. ${commonEnding}`
  ),
  rule(
    'content-02-formatting',
    'Content Formatting and English Only',
    '- This is an English-only subreddit.\n- Use short and accurate post titles.\n- Use the correct post flair.\n- Do not use ALL CAPS or CrAzY cAsE.\n- Do not include #hashtags, special characters, or emojis in post titles.\n- Please watermark all original content with your Reddit username.',
    'Content Formatting and English Only',
    `Your content has been removed from {community_name} for violating the rule - Post Formatting and English Only.\nThis is an English-only subreddit, and posts require short, accurate titles with the correct flairs. Your content might also be removed for using ALL CAPS, CrAzY CaSe, #hashtags, or special characters and emojis. ${commonEnding}`
  ),
  rule(
    'content-03-accurate-information',
    'Share Honest and Accurate Information',
    '- Ensure all info is accurate to the best of your knowledge.\n- Do not impersonate other users, public figures, or moderators.\n- Do not falsely claim to have domain expertise.\n- Do not spread false info, fake news, rumors, or unverified claims.\n- Posts may be removed if proven to be false or misleading.',
    'Share Honest and Accurate Information',
    `Your content has been removed from {community_name} for violating the rule - Post Honest and Accurate Information.\nDo not impersonate, make false claims, spread false information, or link to tabloids and fake news content. ${commonEnding}`
  ),
  rule(
    'content-04-relevant-content',
    'Post Relevant Content',
    '{{RELEVANCE_SENTENCE}}\n- Content that is NSFW must be marked with a spoiler.\n{{BANNED_CONTENT_SENTENCE}}\n- Low-value / off-topic content may be removed at any moderator’s discretion.',
    'Post Relevant Content',
    `Your content has been removed from {community_name} for violating the rule - Post Relevant Content.\nContent not properly marked as NSFW, off-topic or considered low value may be removed. ${commonEnding}`,
    { inputs: relevanceInputs }
  ),
  rule(
    'content-05-advertising',
    'No Advertising Products, Services, Polls, Surveys or Fundraisers',
    '- Your account history should not be more than 25% advertising.\n- No advertising at all in post titles, comments, or images.\n- Do not request donations or link to payment processors.\n- Do not offer to buy or sell any items or services.',
    'No Advertising Products, Services, Polls, etc',
    `Your content has been removed from {community_name} for violating the rule - No Advertising Products and Services, Data Collection, Surveys, or Fundraisers.\nDo not advertise, request donations, link to payment processors, or offer to buy/sell items or services. Polls or Surveys must be approved by the moderators to be posted. ${commonEnding}`,
    {
      variantSelector: {
        name: 'advertisingPolicy',
        label: 'Advertising policy',
        helpText: 'Choose how this community handles advertising.',
        defaultValue: 'prohibited',
        options: [
          { label: 'Prohibit advertising', value: 'prohibited' },
          { label: 'Allow limited advertising', value: 'limited' },
        ],
      },
      variants: {
        prohibited: {
          shortName:
            'No Advertising Products, Services, Polls, Surveys or Fundraisers',
          violationReason:
            'No Advertising Products, Services, Polls, Surveys or Fundraisers',
          description:
            '- Your account history should not be more than 25% advertising.\n- No advertising at all in post titles, comments, or images.\n- Do not request donations or link to payment processors.\n- Do not offer to buy or sell any items or services.',
          removalReason: {
            title: 'No Advertising Products, Services, Polls, etc',
            message: `Your content has been removed from {community_name} for violating the rule - No Advertising Products and Services, Data Collection, Surveys, or Fundraisers.\nDo not advertise, request donations, link to payment processors, or offer to buy/sell items or services. Polls or Surveys must be approved by the moderators to be posted. ${commonEnding}`,
          },
        },
        limited: {
          shortName: 'Advertise Up To 2 Posts Daily',
          violationReason: 'Advertise Up To 2 Posts Daily',
          description:
            '- The post creator can share 1 link in the comments of their own post only.\n- You may advertise in a maximum of 2 comments per 24 hours.\n- No advertising directly in post titles or images.\n- Do not request donations or link to payment processors.\n- Do not offer to buy or sell any items or services.',
          removalReason: {
            title: 'Advertise Up To 2 Posts Daily',
            message: `Your content has been removed from {community_name} for violating the rule - Advertising Restrictions.\nPlease limit ad posts to 2 per day in the comments. Do not request donations, link to payment processors, or offer to buy/sell items or services. ${commonEnding}`,
          },
        },
      },
    }
  ),
  rule(
    'content-06-disruptive-content',
    'No Political, Religious, Disruptive, or Disturbing Content',
    '- Do not post triggering or distressing content.\n- Warn users if content may be considered disturbing.\n- Avoid topics that users may find sensitive or cause arguments.\n- Do not post content that may trigger epilepsy or trauma responses.\n- Violent, pornographic, or illegal content is strictly prohibited.',
    'No Political, Religious, or Disruptive Content',
    `Your content has been removed from {community_name} for violating the rule - No Political, Religious, Disruptive or Disturbing Content.\nAvoid topics that users may find sensitive or cause arguments such as politics, religion, or other current events. Do not post content that could be triggering or distressing to others. ${commonEnding}`
  ),
  rule(
    'content-07-personal-information',
    'No Personal Information or Professional Advice',
    '- Respect the privacy of all users.\n- Do not post or solicit any personal information.\n- This includes names, addresses, phone numbers, contact information, real-world locations, and social media profiles.\n- Do not post professional advice as a lawyer, doctor, or accountant.\n- Instead, link to resources or encourage users to seek professional help.\n- Do not share addresses, phone numbers, or real-world locations unless publicly announced.',
    'No Personal Information or Professional Advice',
    `Your content has been removed from {community_name} for violating the rule - No Personal Information or Professional Advice.\nDo not post or solicit any personal information. This includes names, addresses, phone numbers, contact information, real-world locations, and social media profiles. Do not post professional advice as a lawyer, doctor, or financial accountant. Do not share addresses, phone numbers, or real-world locations unless publicly announced (such as attending a public event, etc). ${commonEnding}`
  ),
  rule(
    'content-08-obfuscated-links',
    'No Shortened or Obfuscated Links',
    '- Markdown-formatted links are allowed, but clear links are better.\n- If possible, remove extra modifying #tags or referral data.\n- Do not use obfuscated links such as Google or AmpProject.\n- Link shorteners such as bit.ly are not allowed.\n- Do not link to shock sites or other misleading content.',
    'No Shortened or Obfuscated Links',
    `Your content has been removed from {community_name} for violating the rule - No Shortened or Obfuscated Links.\nDo not use obfuscated links such as Google or AmpProject, or link shorteners such as Bit.ly. ${commonEnding}`
  ),
  rule(
    'content-09-rule-violations',
    'No Encouraging Rule Violations, Dangerous or Illegal Activities',
    '- Do not encourage other users to:\n  1. Break Reddit rules (subreddit or site-wide).\n  2. Break real-world rules (other platforms or real-world laws, including other countries).\n  3. Jeopardize their safety or the safety of others.',
    'No Encouraging Rule Violations or Bad Behavior',
    `Your content has been removed from {community_name} for violating the rule - Encouraging Rule Violations, Bad Behavior, Dangerous or Illegal Activities.\nDo not encourage other users to break the rules (subreddit, site-wide, or real-world laws). Do not encourage others to jeopardize their safety or the safety of others. ${commonEnding}`
  ),
  rule(
    'content-10-respect-moderators',
    'Treat Moderators and Volunteers with Respect',
    '- Do not speak poorly of other moderators, administrators, different subreddits, or third party platforms.\n- Do not discuss moderator actions against a specific user from ANY community.\n- Do not engage in public disputes over moderation decisions from ANY community.\n- Discussions of community rules are allowed with mod approval.',
    'Treat Moderators and Volunteers with Respect',
    `Your content has been removed from {community_name} for violating the rule - Treat Moderators and Volunteers with Respect.\nDo not speak poorly of other moderators, administrators, different subreddits, or third-party platforms. Do not discuss moderator actions taken against a specific user or engage in disputes over moderator decisions. ${commonEnding}`
  ),
  rule(
    'content-11-event-guidelines',
    'Follow Specific Event or Activity Guidelines',
    '- Additional rules may apply during special events, contests, or activities.\n- Follow all rules and terms of service for other platforms and tools used during events.',
    'Follow Specific Event or Activity Guidelines',
    `Your content has been removed from {community_name} for violating the rule - Follow Specific Event or Activity Guidelines.\nFollow all rules and terms of service for all platforms and tools used during events. ${commonEnding}`
  ),
  rule(
    'content-12-copyright',
    'Copyright and Takedown Policy',
    '- Do not falsely claim that content is yours.\n- Do not post images, videos, or content without the consent of all involved.\n- Have full permission to post as the owner or from the copyright holder.\n- Takedown requests are honored by anyone within the content, regardless of ownership.\n- To request a takedown, contact the moderators using ModMail.',
    'Copyright and Takedown Policy',
    `Your content has been removed from {community_name} for violating the rule - Copyright and Takedowns.\nDo not post images, videos, or content without the consent of all people involved. Have full permission to post as the owner or from the copyright holder. Takedown requests are honored by anyone within the content, regardless of ownership. ${commonEnding}`
  ),
];

const safeSpaceRules: TemplateRule[] = [
  rule(
    'safe-space-01-assume-vulnerability',
    'Safe Space - Assume a Context of Abuse / Vulnerability',
    '- This subreddit is a safe space where users seek care or guidance.\n- Do not dismiss experiences as fake, seeking attention, or lying.\n- Do not tell users their feelings are wrong, to “toughen up”, or “get over it”.\n- Do not defend, excuse, or minimize abusive behavior.\n- Do not blame OP for another person’s abuse.\n- Do not derail discussion by comparing trauma.\n- Do not pressure OP to forgive, reconcile, or “see both sides”.',
    'Safe Space - Assume Abuse / Vulnerability',
    `Your content has been removed from {community_name} for violating the rule - Safe Space - Assume a Context of Abuse / Vulnerability.\nThis subreddit is a safe space where users seek care or guidance. Do not dismiss experiences as fake, seeking attention, or lying. Do not tell users their feelings are wrong, to toughen up, or get over it. Do not defend, excuse, minimize, or blame OP for another person’s abuse. Do not derail the discussion by making it about yourself, comparing trauma, pressuring OP to forgive, reconcile, or see both sides. ${commonEnding}`
  ),
  rule(
    'safe-space-02-no-diagnosis',
    'No Drive-By Diagnosis or Professional Advice',
    '- Do not request a diagnosis or diagnose users / people in their lives.\n- Do not claim someone has a disorder based only on a post.\n- Instead, discuss behaviors, patterns, and resources.\n- Do not give professional advice as a doctor or mental health professional.\n- Instead, link to resources or encourage users to seek professional help.\n- Encourage professional support when appropriate.',
    'No Diagnosis or Professional Advice',
    `Your content has been removed from {community_name} for violating the rule - No Drive-By Diagnosis or Professional Advice.\nDo not request a diagnosis or diagnose users or people in their lives. Do not claim someone has a disorder based only on a post. Instead, discuss behaviors, patterns, and resources. Do not give professional advice as a doctor or mental health professional. Instead, link to resources or encourage users to seek professional help. ${commonEnding}`
  ),
  rule(
    'safe-space-03-civil',
    'Be Cool, Calm, and Civil',
    contentRules[0]!.description,
    'Be Cool, Calm, and Civil',
    `Your content has been removed from {community_name} for violating the rule - Be Cool, Calm, and Civil.\nPlease follow Reddiquette and the Reddit Content Policy, treat everyone with respect, and help build a positive and helpful community. Provide constructive criticism instead of complaining. Do not advocate for harassment, harm, hate, or discrimination. Report rule violations as you see them instead of responding in the comments. ${commonEnding}`
  ),
  rule(
    'safe-space-04-formatting',
    'Content Formatting and English Only',
    contentRules[1]!.description,
    'Content Formatting and English Only',
    `Your content has been removed from {community_name} for violating the rule - Content Formatting and English Only.\nThis is an English-only subreddit, and posts require short, accurate titles with the correct flairs. Your content might also be removed for using ALL CAPS, CrAzY CaSe, #hashtags, special characters, or emojis in post titles. Please watermark all original content with your Reddit username. ${commonEnding}`
  ),
  rule(
    'safe-space-05-accurate-information',
    'Share Honest and Accurate Information (No Alternative Medicine)',
    '- Do not promote religion, homeopathy, diets, or any treatment that does not have scientific backing.\n- Ensure all info is accurate to the best of your knowledge.\n- Do not impersonate others or falsely claim expertise.\n- Do not spread false info, fake news, rumors, or unverified claims.\n- Posts may be removed if proven false or misleading.',
    'Honest Info - No Alternative Medicine',
    `Your content has been removed from {community_name} for violating the rule - Share Honest and Accurate Information.\nDo not promote religion, homeopathy, diets, or any treatment that does not have scientific backing. Do not impersonate others, falsely claim domain expertise, spread false information, fake news, rumors, or unverified claims. Posts may be removed if proven false or misleading. ${commonEnding}`
  ),
  rule(
    'safe-space-06-relevant-content',
    'Post Relevant Content',
    '{{RELEVANCE_SENTENCE}}\n- Content that is NSFW must be marked with a spoiler.\n{{BANNED_CONTENT_SENTENCE}}\n- Low-value / off-topic content may be removed at any moderator’s discretion.',
    'Post Relevant Content',
    `Your content has been removed from {community_name} for violating the rule - Post Relevant Content.\nContent not properly marked as NSFW, off-topic, low-value, or outside the purpose of this community may be removed. {{RELEVANCE_SENTENCE}} {{BANNED_CONTENT_SENTENCE}} ${commonEnding}`,
    { inputs: relevanceInputs }
  ),
  rule(
    'safe-space-07-advertising',
    'No Advertising Products, Services, Polls, Surveys, or Fundraisers',
    '- Your account history should not be more than 25% advertising.\n- No advertising at all in post titles, comments, or images.\n- Do not request donations or link to payment processors.\n- Do not offer to buy or sell any items or services.',
    'No Advertising, Polls, or Fundraisers',
    `Your content has been removed from {community_name} for violating the rule - No Advertising Products, Services, Polls, Surveys, or Fundraisers.\nDo not advertise, request donations, link to payment processors, or offer to buy or sell items or services. Your account history should not be more than 25% advertising, and advertising is not allowed in post titles, comments, or images. Polls or surveys must be approved by the moderators to be posted. ${commonEnding}`
  ),
  rule(
    'safe-space-08-disruptive-content',
    'No Political, Religious, Disruptive, or Disturbing Content',
    '- Do not preach, proselytize, or recommend religion, prayer, or God as the solution.\n- Do not post triggering or distressing content.\n- Warn users if content may be considered disturbing.\n- Avoid topics likely to cause arguments.\n- Do not post content that may trigger epilepsy or trauma responses.\n- Violent, pornographic, or illegal content is prohibited.',
    'No Political, Religious, or Disturbing Content',
    `Your content has been removed from {community_name} for violating the rule - No Political, Religious, Disruptive, or Disturbing Content.\nAvoid topics that users may find sensitive or cause arguments, such as politics, religion, or other current events. Do not preach, proselytize, or recommend religion, prayer, or God as the solution. Do not post content that could be triggering, distressing, violent, pornographic, illegal, or likely to trigger epilepsy or trauma responses. ${commonEnding}`
  ),
  rule(
    'safe-space-09-personal-information',
    'No Personal Information or Requests to DM',
    '- Respect the privacy of all users.\n- Do not post or solicit personal information, including names, addresses, contact information, real-world locations, and social media profiles.\n- Do not request or offer to DM or move to private messaging; keep discussions public and open.\n- Do not share locations unless publicly announced.',
    'No Personal Information or DMs',
    `Your content has been removed from {community_name} for violating the rule - No Personal Information or Requests to DM.\nDo not post or solicit any personal information. This includes names, addresses, phone numbers, contact information, real-world locations, and social media profiles. Do not request or offer to DM or move to private messaging. Keep discussions public and open. Do not share addresses, phone numbers, or real-world locations unless publicly announced, such as attending a public event. ${commonEnding}`
  ),
  rule(
    'safe-space-10-obfuscated-links',
    'No Shortened or Obfuscated Links',
    contentRules[7]!.description,
    'No Shortened or Obfuscated Links',
    `Your content has been removed from {community_name} for violating the rule - No Shortened or Obfuscated Links.\nDo not use obfuscated links such as Google or AmpProject, or link shorteners such as Bit.ly. Markdown-formatted links are allowed, but clear links are better. If possible, remove extra modifying #tags or referral data. Do not link to shock sites or other misleading content. ${commonEnding}`
  ),
  rule(
    'safe-space-11-rule-violations',
    'No Encouraging Rule Violations, Dangerous or Illegal Activities',
    contentRules[8]!.description,
    'No Encouraging Rule Violations or Bad Behavior',
    `Your content has been removed from {community_name} for violating the rule - No Encouraging Rule Violations, Dangerous or Illegal Activities.\nDo not encourage other users to break subreddit rules, Reddit site-wide rules, other platform rules, real-world laws, or the laws of other countries. Do not encourage others to jeopardize their safety or the safety of others. ${commonEnding}`
  ),
  rule(
    'safe-space-12-copyright',
    'Copyright and Takedown Policy',
    contentRules[11]!.description,
    'Copyright and Takedown Policy',
    `Your content has been removed from {community_name} for violating the rule - Copyright and Takedowns.\nDo not falsely claim that content is yours. Do not post images, videos, or content without the consent of all people involved. Have full permission to post as the owner or from the copyright holder. Takedown requests are honored by anyone within the content, regardless of ownership. To request a takedown, contact the moderators using ModMail. ${commonEnding}`
  ),
];

const nsfwRules: TemplateRule[] = [
  rule(
    'nsfw-01-age-of-consent',
    '18+ Age of Consent',
    '- Content must be of individuals 18+ years old.\n- You must be 18+ years old to view or post in this subreddit.',
    '18+ Age of Consent',
    `Your content has been removed for violating the rule - 18+ Age of Consent.\nContent must be of individuals 18+ years old. You must be 18+ years old to view or post in this subreddit. ${commonEnding}`
  ),
  rule(
    'nsfw-02-verification',
    'Content Verification and Impersonation',
    '- All content creators must be verified through the subreddit’s verification process.\n- Unverified content will be removed, and repeat offenders will be banned.',
    'Content Verification and Impersonation',
    `Your content has been removed for violating the rule - Content Verification and Impersonation.\nAll content creators must be properly verified through the subreddit’s verification process. ${commonEnding}`,
    {
      variantSelector: {
        name: 'verificationPolicy',
        label: 'Creator verification policy',
        helpText: 'Choose whether creators must verify before posting.',
        defaultValue: 'required',
        options: [
          { label: 'Require creator verification', value: 'required' },
          {
            label: 'No verification; prohibit impersonation',
            value: 'not-required',
          },
        ],
      },
      variants: {
        required: {
          shortName: 'Content Verification and Impersonation',
          violationReason: 'Content Verification and Impersonation',
          description:
            '- All content creators must be verified through the subreddit’s verification process.\n- Unverified content will be removed, and repeat offenders will be banned.',
          removalReason: {
            title: 'Content Verification and Impersonation',
            message: `Your content has been removed for violating the rule - Content Verification and Impersonation.\nAll content creators must be properly verified through the subreddit’s verification process. ${commonEnding}`,
          },
        },
        'not-required': {
          shortName: 'Content Verification and Impersonation',
          violationReason: 'Content Verification and Impersonation',
          description:
            '- Users are not required to verify to post content in this community.\n- Impersonation of other users is prohibited.\n- Posts implying content is self-posted (using I, Me, My, etc.) should be posted by the creator.',
          removalReason: {
            title: 'Content Verification and Impersonation',
            message: `Your content has been removed for violating the rule - Content Verification and Impersonation.\nVerification is not required, but impersonation is prohibited. Posts implying content is self-posted should be posted by the creator. ${commonEnding}`,
          },
        },
      },
    }
  ),
  rule(
    'nsfw-03-civil',
    'Be Cool, Calm, and Civil',
    contentRules[0]!.description,
    'Be Cool, Calm, and Civil',
    `Your content has been removed for violating the rule - Be Cool, Calm, and Civil.\nPlease follow Reddiquette and the Reddit Content Policy, treat everyone with respect, and do not use ALL CAPS or CrAzY cAsE. ${commonEnding}`
  ),
  rule(
    'nsfw-04-formatting',
    'Content Formatting and English Only',
    '- This is an English-only subreddit.\n- Use short and accurate post titles and correct post flair.\n- Do not use ALL CAPS or CrAzY cAsE.\n- Do not include #hashtags, special characters, or emojis in titles.\n- No large text in image / video content except watermarks.\n- Watermark original content with your Reddit username.',
    'Content Formatting and English Only',
    `Your content has been removed for violating the rule - Post Formatting and English Only.\nThis is an English-only subreddit, and posts require short, accurate titles with the correct flairs. Your content might also be removed for using ALL CAPS, CrAzY CaSe, #hashtags, or special characters and emojis. ${commonEnding}`
  ),
  rule(
    'nsfw-05-relevant-content',
    'Post Relevant Content',
    '- All content must be NSFW.\n{{RELEVANCE_SENTENCE}}\n- NSFW content must be marked with a spoiler.\n- Low-value / off-topic content may be removed at moderator discretion.\n{{BANNED_CONTENT_SENTENCE}}',
    'Post Relevant Content',
    `Your content has been removed for violating the rule - Post Relevant Content.\nContent must be properly marked as NSFW, on-topic, and contribute to the discussion. {{RELEVANCE_SENTENCE}} {{BANNED_CONTENT_SENTENCE}} ${commonEnding}`,
    { inputs: relevanceInputs }
  ),
  rule(
    'nsfw-06-advertising',
    'No Advertising Products, Services, Polls, Surveys or Fundraisers',
    contentRules[4]!.description,
    'No Advertising Products, Services, Polls, etc',
    contentRules[4]!.removalReason.message.replace(
      ' from {community_name}',
      ''
    ),
    {
      variantSelector: contentRules[4]!.variantSelector,
      variants: Object.fromEntries(
        Object.entries(contentRules[4]!.variants ?? {}).map(([key, value]) => [
          key,
          {
            ...value,
            removalReason: {
              ...value.removalReason,
              message: value.removalReason.message.replace(
                ' from {community_name}',
                ''
              ),
            },
          },
        ])
      ),
    }
  ),
  rule(
    'nsfw-07-personal-information',
    'No Personal Information',
    '- Respect the privacy of all users.\n- Do not post or solicit personal information.\n- This includes names, addresses, phone numbers, contact information, real-world locations, and social media profiles.',
    'No Personal Information',
    `Your content has been removed for violating the rule - No Personal Information.\nDo not post or solicit any personal information of the users who post, those in the content, or others. This includes names, addresses, phone numbers, contact information, real-world locations, and social media profiles. ${commonEnding}`,
    {
      variantSelector: {
        name: 'personalInformationPolicy',
        label: 'Personal information policy',
        helpText:
          'Choose whether public identities may be posted while private contact information remains prohibited.',
        defaultValue: 'strict',
        options: [
          { label: 'Prohibit personal information', value: 'strict' },
          {
            label: 'Allow public identities only',
            value: 'public-identities',
          },
        ],
      },
      variants: {
        strict: {
          shortName: 'No Personal Information',
          violationReason: 'No Personal Information',
          description:
            '- Respect the privacy of all users.\n- Do not post or solicit personal information.\n- This includes names, addresses, phone numbers, contact information, real-world locations, and social media profiles.',
          removalReason: {
            title: 'No Personal Information',
            message: `Your content has been removed for violating the rule - No Personal Information.\nDo not post or solicit any personal information of the users who post, those in the content, or others. This includes names, addresses, phone numbers, contact information, real-world locations, and social media profiles. ${commonEnding}`,
          },
        },
        'public-identities': {
          shortName: 'No Personal Contact Information',
          violationReason: 'No Personal Contact Information',
          description:
            '- Publicly identified creator names and public profiles are allowed.\n- Do not share private addresses, phone numbers, contact information, or real-world locations unless the person has publicly announced that information.',
          removalReason: {
            title: 'No Personal Contact Information',
            message: `Your content has been removed for violating the rule - No Personal Contact Information.\nPublic identities are allowed, but private addresses, phone numbers, contact information, and real-world locations are prohibited unless publicly announced. ${commonEnding}`,
          },
        },
      },
    }
  ),
  rule(
    'nsfw-08-obfuscated-links',
    'No Shortened or Obfuscated Links',
    contentRules[7]!.description,
    'No Shortened or Obfuscated Links',
    `Your content has been removed for violating the rule - No Shortened or Obfuscated Links.\nDo not use obfuscated links or link shorteners such as Bit.ly. ${commonEnding}`
  ),
  rule(
    'nsfw-09-disturbing-content',
    'No Disruptive or Disturbing Content',
    '- Do not post content that could be triggering or distressing to others.\n- When possible, warn users if content may be considered disturbing.\n- Do not post content that may trigger epilepsy or trauma responses.\n- This includes graphic images, detailed descriptions of violence, or other sensitive material.\n- Violent or illegal content is prohibited.',
    'No Disruptive or Disturbing Content',
    `Your content has been removed for violating the rule - No Disruptive or Disturbing Content.\nDo not post content that could be triggering or distressing to others. ${commonEnding}`
  ),
  rule(
    'nsfw-10-rule-violations',
    'No Encouraging Rule Violations, Dangerous or Illegal Activities',
    contentRules[8]!.description,
    'No Encouraging Dangerous or Illegal Activities',
    `Your content has been removed for violating the rule - Encouraging Rule Violations or Bad Behavior.\nDo not encourage other users to break the rules (subreddit, site-wide, or real-world laws). Do not encourage others to jeopardize their safety or the safety of others. ${commonEnding}`
  ),
  rule(
    'nsfw-11-respect-moderators',
    'Treat Moderators and Volunteers with Respect',
    contentRules[9]!.description,
    'Treat Moderators and Volunteers with Respect',
    `Your content has been removed for violating the rule - Treat Moderators and Volunteers with Respect.\nDo not speak poorly of other moderators, administrators, different subreddits, or third-party platforms. Do not discuss moderator actions taken against a specific user or engage in disputes over moderator decisions. ${commonEnding}`
  ),
  rule(
    'nsfw-12-event-guidelines',
    'Follow Specific Event or Activity Guidelines',
    contentRules[10]!.description,
    'Follow Specific Event or Activity Guidelines',
    `Your content has been removed for violating the rule - Follow Specific Event or Activity Guidelines.\nFollow all rules and terms of service for all platforms and tools used during events. ${commonEnding}`
  ),
  rule(
    'nsfw-13-copyright',
    'Involuntary Pornography, Copyright and Takedown Policy',
    '- Do not falsely claim that content is yours.\n- Do not post images, videos, or content without the consent of all involved.\n- Have full permission to post as the owner or from the copyright holder.\n- Takedown requests are honored by anyone within the content, regardless of ownership.\n- To request a takedown, contact moderators using ModMail.',
    'Copyright and Takedown Policy',
    `Your content has been removed for violating the rule - Copyright and Takedowns.\nDo not post images, videos, or content without the consent of all people involved. Have full permission to post as the owner or from the copyright holder. Takedown requests are honored by anyone within the content, regardless of ownership. ${commonEnding}`
  ),
];

export const DEFAULT_RULES_TEMPLATE: RulesTemplate = {
  schemaVersion: 1,
  templateVersion: '2026-07-27',
  source,
  communityTypes: {
    content: { label: 'Content', rules: contentRules },
    'safe-space': { label: 'Safe Space', rules: safeSpaceRules },
    nsfw: { label: 'NSFW', rules: nsfwRules },
  },
};

export const DEFAULT_RULES_TEMPLATE_JSON = JSON.stringify(
  DEFAULT_RULES_TEMPLATE,
  null,
  2
);
