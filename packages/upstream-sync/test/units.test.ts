import { afterEach, describe, expect, it, vi } from 'vitest';

import { flatten } from '../src/add.ts';
import { createContext } from '../src/context.ts';
import { listFiles } from '../src/files.ts';
import { vendoredPath } from '../src/layout.ts';
import { download, fetchIndex } from '../src/registry.ts';
import { formatFiles, mergeFile, ToolError, transformItems } from '../src/tools.ts';
import { createRepository, item } from './fixtures/repository.ts';

const URL = 'https://registry.test/x.json';

/** A network that gives the listed answers in turn; an `Error` is a dropped connection. */
function network(...answers: (Response | Error)[]): {
  fetch: () => Promise<Response>;
  sleep: (milliseconds: number) => Promise<void>;
  waits: number[];
} {
  const waits: number[] = [];
  return {
    waits,
    fetch: async () => {
      const answer = answers.shift() ?? new Response('', { status: 429 });
      if (answer instanceof Error) throw answer;
      return answer;
    },
    sleep: async (milliseconds) => {
      waits.push(milliseconds);
    },
  };
}

afterEach(() => vi.unstubAllGlobals());

describe('download', () => {
  it('backs off after rate limits, server errors and dropped connections', async () => {
    const http = network(
      new Response('', { status: 429, headers: { 'retry-after': '3' } }),
      new Response('', { status: 503 }),
      new Error('reset'),
      new Response('ok'),
    );

    const response = await download(http, URL);

    expect(await response?.text()).toBe('ok');
    expect(http.waits).toEqual([3000, 2000, 4000]);
  });

  it('returns nothing for a missing document and throws on other refusals', async () => {
    expect(await download(network(new Response('', { status: 404 })), URL)).toBeUndefined();
    await expect(download(network(new Response('', { status: 403 })), URL)).rejects.toThrow('403');
  });

  it('gives up after repeated rate limits', async () => {
    await expect(download(network(), URL)).rejects.toThrow('still fails');
  });

  it('refuses a registry without an index', async () => {
    const components = {
      style: 'base',
      aliases: {},
      registries: { '@reui': URL, '@svgl': URL },
    };

    await expect(
      fetchIndex(network(new Response('', { status: 404 })), components, 'reui'),
    ).rejects.toThrow('does not exist');
  });
});

describe('vendoredPath', () => {
  const file = { path: 'registry/base/x.ts', type: 'registry:hook' };

  it('places a file by its target or else by its type', () => {
    expect(vendoredPath(file)).toBe('hooks/x.ts');
    expect(vendoredPath({ ...file, target: 'components/reui/a/x.tsx' })).toBe('components/a/x.tsx');
  });

  it.each([
    [{ ...file, type: 'registry:font' }],
    [{ ...file, target: '../x.ts' }],
    [{ ...file, target: '~/x.ts' }],
    [{ ...file, target: '/x.ts' }],
    [{ ...file, target: 'styles/x.css' }],
  ])('ignores %j', (other) => {
    expect(vendoredPath(other)).toBeUndefined();
  });
});

describe('flatten', () => {
  it('copes with a package that has nothing to move', () => {
    const repository = createRepository();

    flatten(`${repository.context.root}/packages/ui/src`);

    expect(listFiles(`${repository.context.root}/packages/ui/src`)).toEqual([]);
    repository.remove();
  });
});

describe('tools', () => {
  it('places a file that names no target by its type', () => {
    const repository = createRepository();
    const hook = {
      name: 'x',
      type: 'registry:hook',
      files: [{ path: 'a/x.ts', type: 'registry:hook' }],
    };

    expect([...transformItems(repository.context, [hook]).keys()]).toEqual(['components/x.ts']);
    repository.remove();
  });

  it('refuses a downloaded path that leaves the project', () => {
    const repository = createRepository();

    expect(() => transformItems(repository.context, [item('bad', { '../../bad.ts': '' })])).toThrow(
      ToolError,
    );
    repository.remove();
  });

  it('reports a formatter or merge that fails', () => {
    const repository = createRepository();
    const { context } = repository;

    expect(() => formatFiles(context, new Map([['a.ts', 'const =']]))).toThrow(ToolError);
    expect(() => mergeFile(context, '\0', '\0a', '\0b')).toThrow('git merge-file failed');
    expect(listFiles(`${context.root}/packages/ui/upstream/.tmp`)).toEqual([]);
    repository.remove();
  });
});

describe('createContext', () => {
  it('uses the real network, clock, console and installed tools', async () => {
    const fetched = vi.fn(async () => new Response('ok'));
    const logged = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    vi.stubGlobal('fetch', fetched);
    const context = createContext('/repository');

    await context.http.fetch(URL);
    await context.http.sleep(0);
    context.log('line');

    expect(fetched).toHaveBeenCalledWith(URL);
    expect(logged).toHaveBeenCalledWith('line');
    expect(context.shadcn.at(1)).toContain('/repository/packages/ui/node_modules/shadcn');
    logged.mockRestore();
  });
});

describe('bin', () => {
  it('runs the command from the process arguments in this repository', async () => {
    const spy = vi.fn(async () => 3);
    vi.doMock('../src/cli.ts', () => ({ run: spy }));
    await import('../src/bin.ts');

    expect(spy).toHaveBeenCalledWith(
      process.argv.slice(2),
      expect.objectContaining({ root: expect.any(String) }),
    );
    expect(process.exitCode).toBe(3);
    process.exitCode = 0;
    vi.doUnmock('../src/cli.ts');
  });
});
