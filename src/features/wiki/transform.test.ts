import { describe, expect, it } from 'vitest';
import {
  BASE_TOKEN,
  escapeHtml,
  extractImageRefs,
  extractWikiLinkTargets,
  HIDDEN_LABEL,
  isHiddenPinTarget,
  isPlayerVisible,
  keyList,
  leafletToPercent,
  linkPage,
  parseFrontmatter,
  parseLeafletBlock,
  processBoxes,
  processImages,
  processMaps,
  processSecrets,
  processWikiLinks,
  pinHtml,
  renderMap,
  renderInfobox,
  slugify,
  validateFrontmatterKeys,
  wikiFacts,
  wrapMap,
} from './transform';

describe('parseFrontmatter', () => {
  it('rejects an unclosed frontmatter block', () => {
    expect(() => parseFrontmatter('---\nvisibility: dm\nPrivate')).toThrow(
      'Unclosed frontmatter',
    );
  });
  it('extracts key/value pairs and the body', () => {
    const { data, body } = parseFrontmatter(
      '---\ntitle: Silverhaven\nvisibility: player\npublish: false\n---\nThe city.',
    );
    expect(data.title).toBe('Silverhaven');
    expect(data.visibility).toBe('player');
    expect(data.publish).toBe(false);
    expect(body).toBe('The city.');
  });

  it('returns the raw text when there is no frontmatter', () => {
    expect(parseFrontmatter('No frontmatter').body).toBe('No frontmatter');
  });

  it('parses inline arrays', () => {
    const { data } = parseFrontmatter('---\ntags: [Elf, Wizard, "Guild Member"]\n---\n');
    expect(data.tags).toEqual(['Elf', 'Wizard', 'Guild Member']);
  });

  it('parses a nested facts map via indentation', () => {
    const { data } = parseFrontmatter(
      '---\ntitle: Aria\nfacts:\n  Race: Elf\n  Class: Wizard\nsummary: A mage.\n---\nBody.',
    );
    expect(data.facts).toEqual({ Race: 'Elf', Class: 'Wizard' });
    expect(data.title).toBe('Aria');
    expect(data.summary).toBe('A mage.');
  });

  it('skips blank and malformed frontmatter lines', () => {
    const { data } = parseFrontmatter(
      '---\n\nnot a pair\n  ignored\nfacts:\n  invalid\nfacts:\n  Role: Guide\n---\n',
    );
    expect(data.facts).toEqual({ Role: 'Guide' });
  });
});

describe('escapeHtml', () => {
  it('escapes HTML-significant characters', () => {
    expect(escapeHtml(`<b>"Tom & Jerry's"</b>`)).toBe(
      '&lt;b&gt;&quot;Tom &amp; Jerry&#39;s&quot;&lt;/b&gt;',
    );
  });
});

describe('isPlayerVisible', () => {
  it('rejects ambiguous privacy settings', () => {
    expect(() => isPlayerVisible({ visibility: 'DM' })).toThrow('Invalid visibility');
    expect(() => isPlayerVisible({ publish: 'yes' })).toThrow('Invalid publish');
  });
  it('hides DM-only and unpublished pages', () => {
    expect(isPlayerVisible({ visibility: 'dm' })).toBe(false);
    expect(isPlayerVisible({ publish: false })).toBe(false);
    expect(isPlayerVisible({ title: 'Town' })).toBe(true);
  });
});

describe('processSecrets', () => {
  it('rejects unclosed or unmatched private blocks and hides nested content', () => {
    expect(() => processSecrets(':::secret\nPrivate')).toThrow('Unclosed');
    expect(() => processSecrets('Public\n:::')).toThrow('Unexpected');
    expect(() =>
      processSecrets(':::secret\nPrivate\n:::Secret\nMore private text'),
    ).toThrow('Invalid private block ending');
    expect(processSecrets('Before\n:::secret\nA\n:::locked\nB\n:::\nC\n:::\nAfter')).toBe(
      'Before\n\nAfter',
    );
    expect(processSecrets(':::locked\nA\n:::secret\nB\n:::\nC\n:::')).not.toMatch(
      /[ABC]/,
    );
  });
  it('removes :::secret blocks entirely', () => {
    const out = processSecrets('Before\n:::secret\nhidden lore\n:::\nAfter');
    expect(out).not.toContain('hidden lore');
    expect(out).toContain('Before');
    expect(out).toContain('After');
  });

  it('replaces :::locked blocks with a placeholder', () => {
    const out = processSecrets(':::locked\nsecret\n:::');
    expect(out).toContain('wiki-locked');
    expect(out).not.toContain('secret');
  });
});

describe('processImages', () => {
  it('converts Obsidian embeds to markdown images via the resolver', () => {
    const out = processImages(
      '![[map.svg|World Map]]',
      (f) => `${BASE_TOKEN}wiki-assets/${f}`,
    );
    expect(out).toBe('![World Map](%BASE%wiki-assets/map.svg)');
    expect(processImages('![[icon.png]]', (f) => f)).toBe('![](icon.png)');
  });
});

describe('processWikiLinks', () => {
  const resolve = (title: string) => (title === 'Silverhaven' ? 'silverhaven' : null);

  it('links to player-visible pages', () => {
    const out = processWikiLinks('Visit [[Silverhaven]].', resolve);
    expect(out).toContain('data-wiki-link="silverhaven"');
    expect(out).toContain('href="%BASE%wiki/silverhaven"');
  });

  it('uses the alias as link text', () => {
    expect(processWikiLinks('[[Silverhaven|the city]]', resolve)).toContain('>the city<');
  });

  it('degrades unknown/secret targets to plain text', () => {
    expect(processWikiLinks('[[Hidden Vault]]', resolve)).toBe('Hidden Vault');
    expect(processWikiLinks('[[|Alias]]', resolve)).toBe('Alias');
  });
});

describe('processMaps', () => {
  const block = [
    '```fumble-map',
    'image: world.svg',
    'marker: 25,40 | Silverhaven | [[Silverhaven]]',
    'marker: 70,60 | Secret Lair | dm',
    '```',
  ].join('\n');

  it('renders player markers and hides DM markers', () => {
    const html = processMaps(
      block,
      (f) => `${BASE_TOKEN}wiki-assets/${f}`,
      () => 'silverhaven',
    );
    expect(html).toContain('wiki-map');
    expect(html).toContain('Silverhaven');
    expect(html).not.toContain('Secret Lair');
  });

  it('handles plain, external, unresolved and invalid markers', () => {
    const html = renderMap(
      [
        'ignored',
        'image: map.png',
        'marker: invalid',
        'marker: 5,10',
        'marker: 10,20 | Plain',
        'marker: 20,30 | Site | https://example.com',
        'marker: 30,40 | Missing | [[Missing]]',
      ].join('\n'),
      (file) => file,
      () => null,
    );
    expect(html).toContain('Plain');
    expect(html).toContain('https://example.com');
    expect(html).toContain('Missing');
    expect(wrapMap('', [])).toBe('');
    expect(pinHtml(1, 2, 'No target', null, () => null)).toContain('<span');
    expect(pinHtml(1, 2, 'Plain target', 'Elsewhere', () => null)).toContain('<span');
  });
});

describe('parseLeafletBlock', () => {
  it('parses the image and markers from an Obsidian leaflet block', () => {
    const block = parseLeafletBlock(
      [
        'image: [[world.svg]]',
        'marker: default, 310, 224, [[Silverhaven]]',
        'marker: dm, 1, 1',
      ].join('\n'),
    );
    expect(block.image).toBe('world.svg');
    expect(block.markers).toHaveLength(2);
    expect(block.markers[0]).toEqual({
      type: 'default',
      lat: 310,
      lng: 224,
      target: '[[Silverhaven]]',
    });
    expect(block.markers[1]!.type).toBe('dm');
  });

  it('skips malformed leaflet lines and supports missing targets', () => {
    const block = parseLeafletBlock(
      [
        'ignored',
        'marker: default, nope, 2',
        'marker: default, 1, nope',
        'marker: , 1, 2',
      ].join('\n'),
    );
    expect(block.image).toBeNull();
    expect(block.markers).toEqual([{ type: '', lat: 1, lng: 2, target: null }]);
  });
});

describe('leafletToPercent', () => {
  it('flips latitude for leaflet bottom-left origin', () => {
    expect(leafletToPercent(310, 224, 800, 500)).toEqual({ x: 28, y: 38 });
  });

  it('clamps out-of-bounds coordinates', () => {
    expect(leafletToPercent(9999, 9999, 800, 500)).toEqual({ x: 100, y: 0 });
  });
});

describe('slugify', () => {
  it('produces url-safe slugs', () => {
    expect(slugify('The Sunken Temple')).toBe('the-sunken-temple');
    expect(slugify('Głód Smoka')).toBe('glod-smoka');
  });
});

describe('renderInfobox', () => {
  it('omits blank facts and cards with no meaningful fields', () => {
    expect(
      renderInfobox(
        { facts: { Blank: ' ' } },
        'Name',
        (file) => file,
        () => null,
      ),
    ).toBe('');
    expect(
      renderInfobox(
        { summary: 'Summary', facts: { Blank: ' ', '': 'value', Home: 'Town' } },
        'Name',
        (file) => file,
        () => null,
      ),
    ).not.toContain('Blank');
  });
  const resolveAsset = (f: string) => `${BASE_TOKEN}wiki-assets/${f}`;
  const resolveSlug = (title: string) => (title === 'Silverhaven' ? 'silverhaven' : null);

  it('renders an image, summary, and facts table', () => {
    const html = renderInfobox(
      {
        image: 'aria.png',
        summary: 'A traveling mage.',
        facts: { Race: 'Elf', Class: 'Wizard' },
      },
      'Aria',
      resolveAsset,
      resolveSlug,
    );
    expect(html).toContain('wiki-infobox');
    expect(html).toContain(`src="${BASE_TOKEN}wiki-assets/aria.png"`);
    expect(html).toContain('<h3>Aria</h3>');
    expect(html).toContain('A traveling mage.');
    expect(html).toContain('<th scope="row">Race</th><td>Elf</td>');
  });

  it('resolves [[wikilinks]] inside fact values', () => {
    const html = renderInfobox(
      { facts: { Home: '[[Silverhaven]]', Rival: '[[Nobody]]' } },
      'Aria',
      resolveAsset,
      resolveSlug,
    );
    expect(html).toContain('data-wiki-link="silverhaven"');
    expect(html).toContain(`href="${BASE_TOKEN}wiki/silverhaven">Silverhaven</a>`);
    expect(html).toContain('<th scope="row">Rival</th><td>Nobody</td>');
  });

  it('renders fact aliases with empty targets as plain text', () => {
    const html = renderInfobox(
      { facts: { Note: '[[|Alias]]' } },
      'Page',
      resolveAsset,
      resolveSlug,
    );
    expect(html).toContain('<td>Alias</td>');
  });

  it('escapes fact values', () => {
    const html = renderInfobox(
      { facts: { Note: '<script>x</script>' } },
      'Page',
      resolveAsset,
      resolveSlug,
    );
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
  });

  it('returns an empty string when there is nothing to show', () => {
    expect(renderInfobox({ title: 'Page' }, 'Page', resolveAsset, resolveSlug)).toBe('');
  });
});

describe('processBoxes', () => {
  const resolveAsset = (f: string) => `${BASE_TOKEN}wiki-assets/${f}`;
  const resolveSlug = () => null;

  it('renders a fumble-box block into a facts card', () => {
    const block = [
      '```fumble-box',
      'title: Quick Stats',
      'Str: 18 (+4)',
      'Dex: 12 (+1)',
      '```',
    ].join('\n');
    const html = processBoxes(block, resolveAsset, resolveSlug);
    expect(html).toContain('wiki-box');
    expect(html).toContain('<h3>Quick Stats</h3>');
    expect(html).toContain('<th scope="row">Str</th><td>18 (+4)</td>');
  });

  it('supports box images and ignores malformed lines', () => {
    const html = processBoxes(
      '```fumble-box\nignored\nimage: portrait.png\n```',
      resolveAsset,
      resolveSlug,
    );
    expect(html).toContain('portrait.png');
    expect(html).not.toContain('<h3>');
  });
});

describe('extractWikiLinkTargets', () => {
  it('collects link targets, stripping aliases', () => {
    expect(
      extractWikiLinkTargets('[[Silverhaven]] and [[The Sunken Temple|the temple]]'),
    ).toEqual(['Silverhaven', 'The Sunken Temple']);
  });

  it('excludes image embeds', () => {
    expect(extractWikiLinkTargets('![[map.svg]] [[Silverhaven]]')).toEqual([
      'Silverhaven',
    ]);
  });

  it('excludes leaflet `image:` lines that use [[file]] syntax', () => {
    const body = ['image: [[world.svg]]', 'marker: default, 1, 2, [[Silverhaven]]'].join(
      '\n',
    );
    expect(extractWikiLinkTargets(body)).toEqual(['Silverhaven']);
  });

  it('ignores blank link targets', () => {
    expect(extractWikiLinkTargets('[[   ]]')).toEqual([]);
  });
});

describe('extractImageRefs', () => {
  it('collects image embed targets, stripping alt text', () => {
    expect(extractImageRefs('![[map.svg|World Map]] ![[icon.png]]')).toEqual([
      'map.svg',
      'icon.png',
    ]);
  });

  it('ignores blank image targets', () => {
    expect(extractImageRefs('![[   ]]')).toEqual([]);
  });
});

describe('validateFrontmatterKeys', () => {
  it('flags keys outside the known allowlist', () => {
    expect(
      validateFrontmatterKeys({ title: 'A', catagory: 'B' }, ['title', 'category']),
    ).toEqual(['catagory']);
  });
});

describe('Obsidian frontmatter lists', () => {
  it('parses indented and flush dash lists', () => {
    const { data } = parseFrontmatter(
      '---\ntags:\n  - city\n  - "port"\n  -\naliases:\n- Old Name\n---\nBody',
    );
    expect(data.tags).toEqual(['city', 'port']);
    expect(data.aliases).toEqual(['Old Name']);
  });

  it('starts a new key after a list and ignores stray list items', () => {
    const { data } = parseFrontmatter('---\n- stray\ntags:\n  - a\n  title: Next\n---\n');
    expect(data.tags).toEqual(['a']);
    expect(data.title).toBe('Next');
  });
});

describe('keyList', () => {
  it('normalizes reveal keys from strings, lists and empty values', () => {
    expect(keyList(undefined)).toEqual([]);
    expect(keyList('  ')).toEqual([]);
    expect(keyList(' Truth ')).toEqual(['truth']);
    expect(keyList(['A', ' ', 'b'])).toEqual(['a', 'b']);
    expect(keyList({})).toEqual([]);
  });

  it('rejects booleans and maps', () => {
    expect(() => keyList(true)).toThrow('Invalid reveal value');
    expect(() => keyList({ a: 'b' })).toThrow('Invalid reveal value');
  });
});

describe('isPlayerVisible with vault settings', () => {
  const hidden = { defaultVisibility: 'dm' as const, revealed: new Set(['truth']) };

  it('hides pages without an explicit choice when the default is dm', () => {
    expect(isPlayerVisible({ title: 'Town' }, hidden)).toBe(false);
    expect(isPlayerVisible({ visibility: 'player' }, hidden)).toBe(true);
  });

  it('publishes reveal-keyed pages only after every key is revealed', () => {
    expect(isPlayerVisible({ reveal: 'Truth' }, hidden)).toBe(true);
    expect(isPlayerVisible({ reveal: ['truth', 'later'] }, hidden)).toBe(false);
    expect(isPlayerVisible({ reveal: 'truth', visibility: 'dm' }, hidden)).toBe(false);
    expect(isPlayerVisible({ reveal: 'truth' })).toBe(false);
  });
});

describe('processSecrets with reveal keys', () => {
  it('shows locked blocks whose key is revealed and keeps secrets hidden', () => {
    const revealed = new Set(['truth']);
    expect(processSecrets('A\n:::locked Truth\nB\n:::\nC', revealed)).toBe('A\n\nB\n\nC');
    expect(processSecrets(':::locked other\nB\n:::', revealed)).toContain(
      'data-wiki-locked',
    );
    expect(processSecrets(':::locked truth\nB\n:::secret\nS\n:::\n:::', revealed)).toBe(
      '\nB\n\n',
    );
    expect(
      processSecrets(':::secret truth\nS\n:::locked truth\nL\n:::\n:::', revealed),
    ).toBe('');
  });
});

describe('note embeds and heading links', () => {
  it('turns note embeds into wikilinks and keeps image embeds', () => {
    expect(processImages('![[Silverhaven#History|lore]]', (f) => f)).toBe(
      '[[Silverhaven#History|lore]]',
    );
    expect(extractImageRefs('![[Note]] ![[map.png]]')).toEqual(['map.png']);
  });

  it('resolves links to headings of a page', () => {
    expect(linkPage('Silverhaven#History')).toBe('Silverhaven');
    const resolve = (title: string) => (title === 'Silverhaven' ? 'silverhaven' : null);
    expect(processWikiLinks('[[Silverhaven#History]]', resolve)).toContain(
      'data-wiki-link="silverhaven"',
    );
    expect(processWikiLinks('[[#Local]]', resolve)).toBe('#Local');
    expect(extractWikiLinkTargets('[[Town#Gate]] [[#Local]]')).toEqual(['Town']);
  });
});

describe('masking hidden links', () => {
  const resolve = (title: string) => (title === 'Town' ? 'town' : null);

  it('masks names of hidden pages unless an alias is given', () => {
    expect(processWikiLinks('[[Avatar of Wrath]]', resolve, true)).toBe(HIDDEN_LABEL);
    expect(processWikiLinks('[[Avatar of Wrath|a stranger]]', resolve, true)).toBe(
      'a stranger',
    );
    expect(processWikiLinks('[[Town]]', resolve, true)).toContain('data-wiki-link');
  });

  it('masks hidden names in infobox and box facts', () => {
    const infobox = renderInfobox(
      { facts: { Patron: '[[Avatar of Wrath]]' } },
      'Cult',
      (f) => f,
      resolve,
      true,
    );
    expect(infobox).toContain(HIDDEN_LABEL);
    expect(infobox).not.toContain('Avatar');
    const box = processBoxes(
      '```fumble-box\nLeader: [[Secret]]\n```',
      (f) => f,
      resolve,
      true,
    );
    expect(box).toContain(HIDDEN_LABEL);
  });

  it('drops map pins that point to hidden pages', () => {
    expect(isHiddenPinTarget(null, resolve)).toBe(false);
    expect(isHiddenPinTarget('https://example.com', resolve)).toBe(false);
    expect(isHiddenPinTarget('[[Town|the town]]', resolve)).toBe(false);
    expect(isHiddenPinTarget('[[Lair]]', resolve)).toBe(true);
    const content =
      'image: map.png\nmarker: 1,2 | Town | [[Town]]\nmarker: 3,4 | Lair | [[Lair]]';
    const masked = renderMap(content, (f) => f, resolve, true);
    expect(masked).toContain('Town');
    expect(masked).not.toContain('Lair');
    expect(
      processMaps('```fumble-map\n' + content + '\n```', (f) => f, resolve, true),
    ).not.toContain('Lair');
  });
});

describe('wikiFacts', () => {
  it('reads facts from maps, Obsidian lists and missing values', () => {
    expect(wikiFacts({ Home: 'Town' })).toEqual({ Home: 'Town' });
    expect(wikiFacts(['Home: [[Town]]', 'broken', 'Size: Large'])).toEqual({
      Home: '[[Town]]',
      Size: 'Large',
    });
    expect(wikiFacts(undefined)).toEqual({});
    expect(wikiFacts('text')).toEqual({});
  });
});
