import { rmSync } from 'node:fs';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { run } from '../src/cli.ts';
import { record } from '../src/record.ts';
import { update } from '../src/update.ts';
import { createRepository, item, type Repository } from './fixtures/repository.ts';

const SRC = 'packages/ui/src';
const UPSTREAM = 'packages/ui/upstream';

/** Seven lines, so that edits at both ends do not touch each other. */
const source = (first: string, last: string): string =>
  `export const first = '${first}';\n\n// one\n// two\n// three\n\nexport const last = '${last}';\n`;

const accordion = (content: string): ReturnType<typeof item> =>
  item('accordion', { 'components/reui/accordion.tsx': content });

let repository: Repository;

beforeEach(() => {
  repository = createRepository();
});

afterEach(() => repository.remove());

/** Installs the first version, as `add` would, and records its upstream copy. */
async function install(): Promise<void> {
  repository.publish({ reui: [accordion(source('a', 'z'))] });
  repository.write(`${SRC}/components/accordion.tsx`, source('a', 'z'));
  await record(repository.context, ['components/accordion.tsx']);
}

describe('record', () => {
  it('stores formatted upstream copies and reports exact, differing and unmapped files', async () => {
    repository.publish({
      reui: [
        accordion('export const a = "a"\n'),
        item('badge', { 'components/reui/badge.tsx': 'export const reui = 1\n' }),
      ],
      shadcn: [
        item('theme', { 'styles/theme.css': '' }),
        item('badge', { 'components/badge.tsx': 'export const shadcn = 1\n' }),
        item('button', {
          'components/button.tsx': 'import "@upstream-scratch/components/reui/badge"\n',
        }),
      ],
      svgl: [item('logo', { 'components/ui/svgs/logo.tsx': 'export const logo = 1\n' })],
    });
    repository.write(`${SRC}/components/accordion.tsx`, "export const a = 'a';\n");
    repository.write(`${SRC}/components/badge.tsx`, 'export const shadcn = 1\n');
    repository.write(`${SRC}/components/button.tsx`, 'export const edited = 1\n');
    repository.write(`${SRC}/components/svgs/logo.tsx`, 'export const logo = 1\n');
    repository.write(`${SRC}/lib/types.ts`, 'export type Own = string;\n');

    expect(await run(['snapshot'], repository.context)).toBe(0);

    expect(repository.lines).toEqual([
      'exact: 3',
      'differing: 1',
      '  components/button.tsx',
      'unmapped: 1',
      '  lib/types.ts',
    ]);
    expect(repository.read(`${UPSTREAM}/components/button.tsx`)).toBe(
      "import '@repo/ui/components/badge';\n",
    );
    expect(JSON.parse(repository.read(`${UPSTREAM}/manifest.json`) ?? '')).toEqual({
      'components/accordion.tsx': { registry: 'reui', item: 'accordion' },
      'components/badge.tsx': { registry: 'shadcn', item: 'badge' },
      'components/button.tsx': { registry: 'shadcn', item: 'button' },
      'components/svgs/logo.tsx': { registry: 'svgl', item: 'logo' },
    });
  });

  it('refuses a second snapshot, which would hide upstream changes', async () => {
    await install();

    expect(await run(['snapshot'], repository.context)).toBe(1);
    expect(repository.lines.at(0)).toContain('Use `update`');
  });

  it('lets the first registry win when neither copy matches', async () => {
    repository.publish({
      reui: [
        item('badge', {
          'components/reui/badge.tsx': 'export const reui = 1\n',
          'components/reui/badge-part.tsx': 'export const part = 1\n',
        }),
      ],
      shadcn: [item('badge', { 'components/badge.tsx': 'export const shadcn = 1\n' })],
    });
    repository.write(`${SRC}/components/badge.tsx`, 'export const edited = 1\n');

    await record(repository.context, ['components/badge.tsx']);

    expect(repository.read(`${UPSTREAM}/components/badge.tsx`)).toBe('export const reui = 1;\n');
  });
});

describe('update', () => {
  it('leaves a file alone when upstream has not changed, even if it was edited', async () => {
    await install();
    repository.write(`${SRC}/components/accordion.tsx`, 'export const mine = "unformatted"\n');

    expect(await run(['update'], repository.context)).toBe(0);

    expect(repository.read(`${SRC}/components/accordion.tsx`)).toBe(
      'export const mine = "unformatted"\n',
    );
    expect(repository.lines).toContain('merged: 0');
  });

  it('replaces an unedited file', async () => {
    await install();
    repository.publish({ reui: [accordion(source('new', 'z'))] });

    const report = await update(repository.context);

    expect(report.updated).toEqual(['components/accordion.tsx']);
    expect(repository.read(`${SRC}/components/accordion.tsx`)).toBe(source('new', 'z'));
  });

  it('merges cleanly when our edit and the upstream change are apart', async () => {
    await install();
    repository.write(`${SRC}/components/accordion.tsx`, source('a', 'ours'));
    repository.publish({ reui: [accordion(source('theirs', 'z'))] });

    const report = await update(repository.context);

    expect(report.merged).toEqual(['components/accordion.tsx']);
    expect(repository.read(`${SRC}/components/accordion.tsx`)).toBe(source('theirs', 'ours'));
    expect(repository.read(`${UPSTREAM}/components/accordion.tsx`)).toBe(source('theirs', 'z'));
  });

  it('leaves conflict markers, fails, and waits for them to be resolved', async () => {
    await install();
    repository.write(`${SRC}/components/accordion.tsx`, source('ours', 'z'));
    repository.publish({ reui: [accordion(source('theirs', 'z'))] });

    expect(await run(['update'], repository.context)).toBe(1);

    const merged = repository.read(`${SRC}/components/accordion.tsx`);
    expect(merged).toContain("<<<<<<< ours\nexport const first = 'ours';\n");
    expect(merged).toContain("||||||| previous upstream\nexport const first = 'a';\n");
    expect(merged).toContain("export const first = 'theirs';\n>>>>>>> new upstream\n");

    repository.publish({ reui: [accordion(source('later', 'z'))] });
    const report = await update(repository.context);

    expect(report.unresolved).toEqual(['components/accordion.tsx']);
    expect(repository.read(`${SRC}/components/accordion.tsx`)).toBe(merged);
    expect(repository.read(`${UPSTREAM}/components/accordion.tsx`)).toBe(source('theirs', 'z'));
  });

  it('adds new files of a vendored item without overwriting other files', async () => {
    await install();
    repository.write(`${SRC}/components/own.tsx`, 'export const own = 1;\n');
    const next = item('accordion', {
      'components/reui/accordion.tsx': source('a', 'z'),
      'components/reui/accordion-part.tsx': 'export const part = 1\n',
      'components/reui/own.tsx': 'export const theirs = 1\n',
      'styles/accordion.css': '',
    });
    repository.publish({ reui: [next] });

    const report = await update(repository.context);

    expect(report.added).toEqual(['components/accordion-part.tsx']);
    expect(repository.read(`${SRC}/components/accordion-part.tsx`)).toBe(
      'export const part = 1;\n',
    );
    expect(repository.read(`${SRC}/components/own.tsx`)).toBe('export const own = 1;\n');
  });

  it('reports files that were deleted here or are gone upstream', async () => {
    await install();
    repository.publish({ reui: [accordion(source('new', 'z'))] });
    rmSync(`${repository.context.root}/${SRC}/components/accordion.tsx`);

    expect((await update(repository.context)).deleted).toEqual(['components/accordion.tsx']);
    expect(repository.read(`${UPSTREAM}/components/accordion.tsx`)).toBe(source('new', 'z'));

    repository.publish({});
    expect((await update(repository.context)).gone).toEqual(['components/accordion.tsx']);
  });

  it('does nothing before the first snapshot', async () => {
    repository.publish({});

    expect(await run(['--', 'update'], repository.context)).toBe(0);
  });
});

describe('add', () => {
  it('installs, flattens and records the upstream copy of what changed', async () => {
    repository.publish({
      reui: [
        item('toggle', {
          'components/reui/toggle.tsx': 'import "@upstream-scratch/components/reui/toggle"\n',
        }),
      ],
    });
    repository.write(`${SRC}/components/untouched.tsx`, 'export const own = 1;\n');
    repository.write(`${SRC}/components/ui/svgs/logo.tsx`, 'export const logo = 1;\n');

    expect(await run(['add', 'toggle'], repository.context)).toBe(0);

    expect(repository.read(`${SRC}/components/toggle.tsx`)).toBe(
      "import '@repo/ui/components/toggle';\n",
    );
    expect(repository.read(`${SRC}/components/svgs/logo.tsx`)).toBe('export const logo = 1;\n');
    expect(repository.read(`${UPSTREAM}/components/toggle.tsx`)).toBe(
      "import '@repo/ui/components/toggle';\n",
    );
    expect(repository.lines).toEqual([
      'exact: 1',
      'differing: 0',
      'unmapped: 1',
      '  components/svgs/logo.tsx',
    ]);
  });

  it('fails when the CLI fails', async () => {
    await expect(run(['add', 'broken'], repository.context)).rejects.toThrow('shadcn add failed');
  });

  it.each([[[]], [['add']], [['remove']]])('explains its usage for %j', async (args) => {
    expect(await run(args, repository.context)).toBe(1);
    expect(repository.lines.at(0)).toMatch(/^Usage/);
  });
});
