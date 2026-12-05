import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

const directory = mkdtempSync(join(tmpdir(), 'fumble-wiki-'));
const first = join(directory, 'first');
const setting = join(directory, 'Setting');
const cli = resolve('node_modules/tsx/dist/cli.mjs');
const script = resolve('scripts/wiki/build.ts');
const output = join(directory, 'src/data/generated/wiki.json');
const run = (...inputs: string[]) =>
  spawnSync(
    process.execPath,
    [cli, script, ...inputs.flatMap((input) => ['--input', input])],
    { cwd: directory, env: { ...process.env, WIKI_VAULT: '' }, encoding: 'utf8' },
  );
const write = (path: string, content: string) => {
  mkdirSync(join(path, '..'), { recursive: true });
  writeFileSync(path, content);
};
const settingsNote = (revealed: string[]) =>
  `---\nwiki: settings\ndefault-visibility: dm\nhidden-links: mask\nrevealed:\n${revealed.map((key) => `  - ${key}`).join('\n')}\n---\n`;

afterAll(() => {
  if (!directory.startsWith(`${resolve(tmpdir())}${sep}fumble-wiki-`))
    throw new Error('Invalid test directory');
  rmSync(directory, { recursive: true });
});

describe('wiki publication from a private setting vault', () => {
  it('combines vaults, hides by default, reveals by key and reports changes', () => {
    write(join(first, 'Old Campaign', 'Town.md'), '---\ntitle: Old Town\n---\nOld');
    write(join(setting, 'Setting.md'), '---\nvisibility: player\n---\nSee [[Avatar]].');
    write(join(setting, 'Settings.md'), settingsNote([]));
    write(
      join(setting, 'Gods', 'Sun.md'),
      [
        '---',
        'visibility: player',
        'aliases:',
        '  - The Bright One',
        'facts:',
        '  - "Patron: [[Avatar]]"',
        '---',
        'Faith %%real truth%% burns.',
        '> [!locked|truth]',
        '> Made of faith.',
        '```statblock',
        'name: Sun Avatar',
        '```',
      ].join('\n'),
    );
    write(
      join(setting, 'Gods', 'Truth.md'),
      '---\nreveal: truth\n---\n[[The Bright One]]',
    );
    write(join(setting, 'Gods', 'Draft.md'), 'No visibility chosen');
    write(join(setting, 'Avatars', 'Avatar.md'), '---\nvisibility: dm\n---\nWrath');
    write(
      join(setting, '_templates', 'Npc.md'),
      '---\nvisibility: player\n---\nTemplate',
    );

    const firstBuild = run(first, setting);
    expect(firstBuild.status).toBe(0);
    expect(firstBuild.stdout).toContain('Newly visible to players (3)');
    const published = readFileSync(output, 'utf8');
    const data = JSON.parse(published) as {
      campaigns: { id: string; pages: { slug: string; html: string }[] }[];
    };
    expect(data.campaigns.map((campaign) => campaign.id)).toEqual([
      'old-campaign',
      'setting',
    ]);
    const pages = data.campaigns[1]!.pages.map((page) => page.slug).sort();
    expect(pages).toEqual(['setting', 'sun']);
    for (const text of [
      'Avatar',
      'real truth',
      'Made of faith',
      'Sun Avatar',
      'Template',
      'No visibility',
      'wiki: settings',
    ])
      expect(published).not.toContain(text);
    expect(published).toContain('???');
    expect(published).toContain('data-wiki-locked');

    write(join(setting, 'Settings.md'), settingsNote(['truth']));
    const revealBuild = run(first, setting);
    expect(revealBuild.status).toBe(0);
    expect(revealBuild.stdout).toContain('Newly visible to players (1)');
    expect(revealBuild.stdout).toContain('+ Setting / Truth');
    const revealed = readFileSync(output, 'utf8');
    expect(revealed).toContain('Made of faith');
    expect(revealed).toContain('data-wiki-link=\\"setting/sun\\"');

    const removedBuild = run(setting);
    expect(removedBuild.stdout).toContain('No longer published (1)');
    expect(removedBuild.stdout).toContain('- Old Campaign / Old Town');
  }, 60000);

  it('stops on duplicate campaigns and duplicate settings notes', () => {
    const before = readFileSync(output, 'utf8');
    const duplicate = run(setting, setting);
    expect(duplicate.status).not.toBe(0);
    expect(duplicate.stderr).toContain('Duplicate campaign "setting"');
    write(join(setting, 'More Settings.md'), settingsNote([]));
    const twice = run(setting);
    expect(twice.status).not.toBe(0);
    expect(twice.stderr).toContain('More than one wiki settings note');
    expect(readFileSync(output, 'utf8')).toBe(before);
  }, 60000);

  it('reads several vaults from WIKI_VAULT', () => {
    rmSync(join(setting, 'More Settings.md'));
    const result = execFileSync(process.execPath, [cli, script], {
      cwd: directory,
      env: { ...process.env, WIKI_VAULT: `${first}; ${setting}` },
      encoding: 'utf8',
    });
    expect(result).toContain('2 campaigns');
  }, 60000);
});
