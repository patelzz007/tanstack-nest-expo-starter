import type { Http } from './context.ts';
import {
  IndexSchema,
  ItemSchema,
  type Components,
  type Item,
  type RegistryName,
} from './schemas.ts';

const ATTEMPTS = 7;
const FIRST_DELAY_MS = 1000;
const CONCURRENCY = 6;
const NOT_FOUND = 404;
const TOO_MANY_REQUESTS = 429;
const SERVER_ERROR = 500;

export class RegistryError extends Error {
  public override readonly name = 'RegistryError';
}

/** How long the server asked us to wait, or else an exponential backoff. */
function delayMs(response: Response | undefined, attempt: number): number {
  const seconds = Number(response?.headers.get('retry-after') ?? Number.NaN);
  return Number.isFinite(seconds) ? seconds * FIRST_DELAY_MS : FIRST_DELAY_MS * 2 ** attempt;
}

/**
 * Downloads one document. Rate limits, server errors and dropped connections are retried.
 * A missing document is `undefined`; anything else that fails throws, so a partial run never
 * looks like a complete one.
 */
export async function download(http: Http, url: string): Promise<Response | undefined> {
  for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
    const response = await http.fetch(url).catch(() => undefined);
    if (response?.ok) return response;
    if (response?.status === NOT_FOUND) return undefined;
    if (response && response.status !== TOO_MANY_REQUESTS && response.status < SERVER_ERROR) {
      throw new RegistryError(`${url} answered ${response.status}`);
    }
    await http.sleep(delayMs(response, attempt));
  }
  throw new RegistryError(`${url} still fails after ${ATTEMPTS} attempts`);
}

/** Runs a task for every input, a few at a time, and keeps the input order. */
export async function mapLimited<TInput, TOutput>(
  inputs: TInput[],
  task: (input: TInput) => Promise<TOutput>,
): Promise<TOutput[]> {
  const results: TOutput[] = [];
  const queue = inputs.entries();
  const worker = async (): Promise<void> => {
    for (const [index, input] of queue) results[index] = await task(input);
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  return results;
}

/** The URL template of each registry, with `{name}` still to be filled in. */
function templates(components: Components): Record<RegistryName, string> {
  const styled = (template: string): string => template.replace('{style}', components.style);
  return {
    reui: styled(components.registries['@reui']),
    shadcn: styled('https://ui.shadcn.com/r/styles/{style}/{name}.json'),
    svgl: styled(components.registries['@svgl']),
  };
}

/** Lists what a registry offers. Index entries name their files but carry no content. */
export async function fetchIndex(
  http: Http,
  components: Components,
  registry: RegistryName,
): Promise<Item[]> {
  const url = templates(components)[registry].replace('{name}', 'registry');
  const response = await download(http, url);
  if (!response) throw new RegistryError(`${url} does not exist`);
  return IndexSchema.parse(await response.json()).items;
}

/** Downloads the named items of one registry, leaving out those it no longer has. */
export async function fetchItems(
  http: Http,
  components: Components,
  registry: RegistryName,
  names: string[],
): Promise<Item[]> {
  const template = templates(components)[registry];
  const items = await mapLimited(names, async (name) => {
    const response = await download(http, template.replace('{name}', encodeURIComponent(name)));
    return response ? ItemSchema.parse(await response.json()) : undefined;
  });
  return items.filter((item) => item !== undefined);
}
