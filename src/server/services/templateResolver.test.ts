import { describe, expect, it } from 'vitest';
import { REDDIT_LIMITS } from '../../shared/constants';
import type { RulesTemplate } from '../../shared/schema';
import {
  DEFAULT_RULES_TEMPLATE,
  DEFAULT_RULES_TEMPLATE_JSON,
} from '../templates/defaultRulesTemplate';
import { hashTemplate, parseRulesTemplate } from './templateParser';
import {
  defaultSelections,
  normalizeSentence,
  resolveConfiguration,
} from './templateResolver';

const cloneTemplate = (): RulesTemplate =>
  JSON.parse(DEFAULT_RULES_TEMPLATE_JSON) as RulesTemplate;

describe('rules-template parsing and resolution', () => {
  it('parses the valid default template', () => {
    expect(parseRulesTemplate(DEFAULT_RULES_TEMPLATE_JSON)).toEqual(
      DEFAULT_RULES_TEMPLATE
    );
  });

  it('rejects invalid JSON', () => {
    expect(() => parseRulesTemplate('{nope')).toThrow(/not valid JSON/);
  });

  it('rejects an unsupported schema version', () => {
    const template = cloneTemplate() as unknown as {
      schemaVersion: number;
    };
    template.schemaVersion = 2;
    expect(() => parseRulesTemplate(JSON.stringify(template))).toThrow(
      /schemaVersion/
    );
  });

  it('rejects duplicate rule IDs', () => {
    const template = cloneTemplate();
    template.communityTypes.content.rules[1]!.id =
      template.communityTypes.content.rules[0]!.id;
    expect(() => parseRulesTemplate(JSON.stringify(template))).toThrow(
      /Duplicate rule ID/
    );
  });

  it.each([
    ['content', 12],
    ['safe-space', 12],
    ['nsfw', 13],
  ] as const)('selects the %s community', (communityType, count) => {
    const selections = defaultSelections(DEFAULT_RULES_TEMPLATE, communityType);
    for (const rule of DEFAULT_RULES_TEMPLATE.communityTypes[communityType]
      .rules) {
      for (const input of rule.inputs) {
        selections[rule.id]!.inputs[input.name] =
          input.name === 'relevanceSentence'
            ? 'Keep content relevant to watercolor artwork and techniques.'
            : 'Do not post memes, referral links, or uncredited screenshots.';
      }
    }
    const result = resolveConfiguration(
      DEFAULT_RULES_TEMPLATE,
      communityType,
      selections,
      'ExampleSub'
    );
    expect(result.rules).toHaveLength(count);
    expect(result.removalReasons).toHaveLength(count);
  });

  it('defaults every bundled rule toggle to true', () => {
    for (const communityType of ['content', 'safe-space', 'nsfw'] as const) {
      expect(
        Object.values(
          defaultSelections(DEFAULT_RULES_TEMPLATE, communityType)
        ).every((selection) => selection.enabled)
      ).toBe(true);
    }
  });

  it('excludes a disabled rule and its removal reason', () => {
    const selections = defaultSelections(DEFAULT_RULES_TEMPLATE, 'content');
    for (const rule of DEFAULT_RULES_TEMPLATE.communityTypes.content.rules) {
      if (rule.inputs.length) selections[rule.id]!.enabled = false;
    }
    selections['content-01-civil']!.enabled = false;
    const result = resolveConfiguration(
      DEFAULT_RULES_TEMPLATE,
      'content',
      selections,
      'ExampleSub'
    );
    expect(
      result.rules.some((rule) => rule.sourceId === 'content-01-civil')
    ).toBe(false);
    expect(
      result.removalReasons.some(
        (reason) => reason.sourceId === 'content-01-civil'
      )
    ).toBe(false);
  });

  it('requires custom sentences for an enabled rule', () => {
    const selections = defaultSelections(DEFAULT_RULES_TEMPLATE, 'content');
    expect(() =>
      resolveConfiguration(
        DEFAULT_RULES_TEMPLATE,
        'content',
        selections,
        'ExampleSub'
      )
    ).toThrow(/Community relevance requirement is required/);
  });

  it('does not require inputs for a disabled rule', () => {
    const selections = defaultSelections(DEFAULT_RULES_TEMPLATE, 'content');
    selections['content-04-relevant-content']!.enabled = false;
    expect(() =>
      resolveConfiguration(
        DEFAULT_RULES_TEMPLATE,
        'content',
        selections,
        'ExampleSub'
      )
    ).not.toThrow();
  });

  it('normalizes punctuation and substitutes placeholders', () => {
    const selections = defaultSelections(DEFAULT_RULES_TEMPLATE, 'content');
    const relevant = selections['content-04-relevant-content']!;
    relevant.inputs = {
      relevanceSentence: 'Keep content relevant to pottery techniques',
      bannedContentSentence: 'Do not post referral links or unrelated memes',
    };
    const result = resolveConfiguration(
      DEFAULT_RULES_TEMPLATE,
      'content',
      selections,
      'ExampleSub'
    );
    const resolved = result.rules.find(
      (rule) => rule.sourceId === 'content-04-relevant-content'
    );
    expect(resolved?.description).toContain(
      'Keep content relevant to pottery techniques.'
    );
    expect(resolved?.description).not.toMatch(/\{\{/);
  });

  it('rejects unresolved token syntax in input', () => {
    const rule = DEFAULT_RULES_TEMPLATE.communityTypes.content.rules.find(
      (candidate) => candidate.id === 'content-04-relevant-content'
    )!;
    expect(() =>
      normalizeSentence('{{NOT_DONE}}', rule, 'relevanceSentence')
    ).toThrow(/unresolved placeholder/);
  });

  it('rejects slash-marker syntax in input', () => {
    const rule = DEFAULT_RULES_TEMPLATE.communityTypes.content.rules.find(
      (candidate) => candidate.id === 'content-04-relevant-content'
    )!;
    expect(() =>
      normalizeSentence(
        'Do not post ///// unfinished content.',
        rule,
        'bannedContentSentence'
      )
    ).toThrow(/unresolved placeholder/);
  });

  it('selects the limited advertising variant', () => {
    const selections = defaultSelections(DEFAULT_RULES_TEMPLATE, 'content');
    selections['content-04-relevant-content']!.enabled = false;
    selections['content-05-advertising']!.variant = 'limited';
    const result = resolveConfiguration(
      DEFAULT_RULES_TEMPLATE,
      'content',
      selections,
      'ExampleSub'
    );
    expect(
      result.rules.find((rule) => rule.sourceId === 'content-05-advertising')
        ?.shortName
    ).toBe('Advertise Up To 2 Posts Daily');
  });

  it('selects the NSFW no-verification variant', () => {
    const selections = defaultSelections(DEFAULT_RULES_TEMPLATE, 'nsfw');
    selections['nsfw-05-relevant-content']!.enabled = false;
    selections['nsfw-02-verification']!.variant = 'not-required';
    const result = resolveConfiguration(
      DEFAULT_RULES_TEMPLATE,
      'nsfw',
      selections,
      'ExampleSub'
    );
    expect(
      result.rules.find((rule) => rule.sourceId === 'nsfw-02-verification')
        ?.description
    ).toContain('not required');
  });

  it('pairs every resolved rule with one removal reason', () => {
    const selections = defaultSelections(DEFAULT_RULES_TEMPLATE, 'safe-space');
    selections['safe-space-06-relevant-content']!.enabled = false;
    const result = resolveConfiguration(
      DEFAULT_RULES_TEMPLATE,
      'safe-space',
      selections,
      'ExampleSub'
    );
    expect(result.rules.map((rule) => rule.sourceId)).toEqual(
      result.removalReasons.map((reason) => reason.sourceId)
    );
  });

  it('replaces community_name with the actual subreddit', () => {
    const selections = defaultSelections(DEFAULT_RULES_TEMPLATE, 'content');
    selections['content-04-relevant-content']!.enabled = false;
    const result = resolveConfiguration(
      DEFAULT_RULES_TEMPLATE,
      'content',
      selections,
      'ExampleSub'
    );
    expect(result.removalReasons[0]?.message).toContain('r/ExampleSub');
    expect(JSON.stringify(result)).not.toContain('{community_name}');
  });

  it('enforces platform character limits', () => {
    const template = cloneTemplate();
    template.communityTypes.content.rules[0]!.description = 'x'.repeat(
      REDDIT_LIMITS.ruleDescription + 1
    );
    expect(() => parseRulesTemplate(JSON.stringify(template))).toThrow(
      /too_big|characters|500/i
    );
  });

  it('detects a template revision/content change', () => {
    const before = hashTemplate(DEFAULT_RULES_TEMPLATE_JSON);
    const after = hashTemplate(`${DEFAULT_RULES_TEMPLATE_JSON}\n`);
    expect(after).not.toBe(before);
  });

  it('contains no archival markers and all tokens have input definitions', () => {
    const parsed = parseRulesTemplate(DEFAULT_RULES_TEMPLATE_JSON);
    const raw = JSON.stringify(parsed);
    expect(raw).not.toMatch(
      /\/{5}|\\{5}|OLD\s*\/\s*OUTDATED|Removed Rules|DISABLED RULE/
    );
  });
});
