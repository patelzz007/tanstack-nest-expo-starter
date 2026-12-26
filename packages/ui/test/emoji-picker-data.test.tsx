import {
  DEFAULT_EMOJI_PICKER_I18N,
  EMOJI_PICKER_DATA_URL,
  findEmoji,
  getEmojiValue,
  isEmojiValue,
  loadEmojiPickerData,
  mergeEmojiPickerI18n,
  normalizeEmojibaseData,
  searchEmojis,
  useEmojiPickerData,
  type EmojiPickerDataOptions,
  type EmojiPickerEmoji,
  type EmojiPickerShortcodePreset,
  type UseEmojiPickerDataOptions,
} from '@repo/ui/components/emoji-picker';
import type { DataValue } from '@repo/ui/lib/types';
import { act, renderHook, waitFor } from '@testing-library/react';

const ROW = { hexcode: 'A', emoji: 'a', label: 'alpha', group: 0 };

const emoji = (overrides: Partial<EmojiPickerEmoji> & { id: string }): EmojiPickerEmoji => ({
  emoji: overrides.id,
  label: overrides.id,
  tags: [],
  shortcodes: [],
  category: 'smileys',
  version: 1,
  ...overrides,
});

const toned = (tones: number[]) => tones.map((tone) => ({ emoji: `t${tone}`, tone, version: 3 }));

const response = (body: DataValue, status = 200) => new Response(JSON.stringify(body), { status });

/** Serves each path ending from `files`; anything else is a 404. */
const serve = (files: Record<string, DataValue>) => {
  const fetchMock = vi.fn((url: string) => {
    const path = Object.keys(files).find((name) => url.endsWith(name));
    return Promise.resolve(path ? response(files[path]) : response(null, 404));
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('mergeEmojiPickerI18n', () => {
  it('returns the defaults themselves when nothing is overridden', () => {
    expect(mergeEmojiPickerI18n()).toBe(DEFAULT_EMOJI_PICKER_I18N);
    expect(mergeEmojiPickerI18n({})).toBe(DEFAULT_EMOJI_PICKER_I18N);
  });

  it('merges a label and a function independently', () => {
    const labels = mergeEmojiPickerI18n({ labels: { search: 'Find' } });
    expect(labels.labels.search).toBe('Find');
    expect(labels.labels.list).toBe('Emoji');

    const functions = mergeEmojiPickerI18n({ functions: { formatSelected: (name) => `+${name}` } });
    expect(functions.functions.formatSelected('x')).toBe('+x');
    expect(functions.functions.formatResultCount(1)).toBe('1 emoji found');
    expect(functions.functions.formatResultCount(2)).toBe('2 emoji found');
    expect(functions.functions.formatLabel('dog')).toBe('Dog');
  });
});

describe('normalizeEmojibaseData', () => {
  it('keeps only rows with a known group, an emoji and a hexcode, in `order`', () => {
    const data = normalizeEmojibaseData([
      { ...ROW, hexcode: 'late', order: 2 },
      { ...ROW, hexcode: 'early', order: 1 },
      null,
      'junk',
      { ...ROW, group: 2 },
      { ...ROW, group: 42 },
      { ...ROW, group: -1 },
      { ...ROW, group: 'smileys' },
      { ...ROW, emoji: 5 },
      { ...ROW, hexcode: undefined },
    ]);

    expect(data.locale).toBe('en');
    expect(data.emojis.map((entry) => entry.id)).toEqual(['early', 'late']);
  });

  it('defaults unreadable optional fields', () => {
    const [entry] = normalizeEmojibaseData([
      { ...ROW, label: 4, tags: 7, version: 'new', order: Number.NaN, skins: 'no' },
    ]).emojis;

    expect(entry).toEqual({
      id: 'A',
      emoji: 'a',
      label: '',
      tags: [],
      shortcodes: [],
      category: 'smileys',
      version: 0,
    });
  });

  it('accepts a single tag and drops tags that are not text', () => {
    const data = normalizeEmojibaseData([
      { ...ROW, tags: 'one' },
      { ...ROW, hexcode: 'B', tags: ['two', 3, null] },
    ]);

    expect(data.emojis.map((entry) => entry.tags)).toEqual([['one'], ['two']]);
  });

  it('keeps skins only when all five tones are readable', () => {
    const data = normalizeEmojibaseData([
      {
        ...ROW,
        version: 1,
        skins: [
          ...toned([1, 2, 3, 4, 5]),
          null,
          { emoji: 'mixed', tone: [1, 2] },
          { emoji: 'zero', tone: 0 },
          { emoji: 'six', tone: 6 },
          { tone: 1 },
        ],
      },
      { ...ROW, hexcode: 'B', skins: toned([1, 2, 3, 4]) },
      { ...ROW, hexcode: 'C', version: 3, skins: toned([1, 2, 3, 4, 5]) },
    ]);
    const [later, partial, same] = data.emojis;

    expect(later?.skins).toEqual(['t1', 't2', 't3', 't4', 't5']);
    expect(later?.skinVersion).toBe(3);
    expect(partial?.skins).toBeUndefined();
    expect(same?.skins).toHaveLength(5);
    expect(same?.skinVersion).toBeUndefined();
  });

  it('merges shortcode files without repeats and ignores unreadable ones', () => {
    const [entry] = normalizeEmojibaseData([ROW], {
      shortcodes: [{ A: 'one' }, null, 'junk', { A: ['one', 'two', 3] }],
    }).emojis;

    expect(entry?.shortcodes).toEqual(['one', 'two']);
  });

  it('takes category names from the messages, capitalized for the locale', () => {
    const data = normalizeEmojibaseData([ROW], {
      locale: 'tr',
      messages: {
        groups: [
          { key: 'smileys-emotion', message: 'ifadeler' },
          { key: 'flags', message: '' },
          { key: 'objects', message: 3 },
          { key: 'component', message: 'skipped' },
          { key: 'constructor', message: 'skipped' },
          null,
        ],
      },
    });

    expect(data.locale).toBe('tr');
    expect(data.categories).toEqual({ smileys: 'İfadeler' });
    expect(Object.keys(data.categories)).toHaveLength(1);
  });

  it('has no category names when the messages are unreadable', () => {
    expect(normalizeEmojibaseData([ROW], { messages: { groups: 'x' } }).categories).toEqual({});
    expect(normalizeEmojibaseData([ROW], { messages: 'x' }).categories).toEqual({});
  });

  it('rejects data that is not a list', () => {
    expect(() => normalizeEmojibaseData({})).toThrow('Unexpected emoji data');
  });
});

describe('searchEmojis', () => {
  const list = [
    emoji({ id: 'substring-tag', label: 'zzz', tags: ['bobcat'] }),
    emoji({ id: 'substring-label', label: 'bobcat' }),
    emoji({ id: 'substring-code', label: 'yyy', shortcodes: ['bobcat'] }),
    emoji({ id: 'prefix-tag', label: 'xxx', tags: ['category'] }),
    emoji({ id: 'exact-tag', label: 'www', tags: ['cat'] }),
    emoji({ id: 'word-prefix', label: 'big cats' }),
    emoji({ id: 'label-prefix', label: 'catfish' }),
    emoji({ id: 'code-prefix', label: 'vvv', shortcodes: ['cats'] }),
    emoji({ id: 'exact-code', label: 'uuu', shortcodes: ['cat'] }),
    emoji({ id: 'exact-label', label: 'cat' }),
    emoji({ id: 'none', label: 'dog', tags: ['pup'], shortcodes: ['pup'] }),
  ];

  it('ranks exact over prefix over substring and keeps input order on ties', () => {
    expect(searchEmojis(list, 'cat').map((entry) => entry.id)).toEqual([
      'exact-code',
      'exact-label',
      'code-prefix',
      'label-prefix',
      'word-prefix',
      'exact-tag',
      'prefix-tag',
      'substring-label',
      'substring-code',
      'substring-tag',
    ]);
  });

  it('requires every word and honours a limit', () => {
    expect(searchEmojis(list, 'big cat').map((entry) => entry.id)).toEqual(['word-prefix']);
    expect(searchEmojis(list, 'big dog')).toEqual([]);
    expect(searchEmojis(list, 'cat', { limit: 2 })).toHaveLength(2);
  });

  it('puts the emoji itself first and folds accents and hiragana', () => {
    const data = [
      emoji({ id: 'n', emoji: '🐱', label: 'ネコ' }),
      emoji({ id: 'e', label: 'Éclair' }),
    ];

    expect(searchEmojis(data, ' 🐱 ').map((entry) => entry.id)).toEqual(['n']);
    expect(searchEmojis(data, 'ねこ').map((entry) => entry.id)).toEqual(['n']);
    expect(searchEmojis(data, 'eclair').map((entry) => entry.id)).toEqual(['e']);
  });
});

describe('emoji values', () => {
  const thumb = emoji({ id: 'thumb', emoji: '👍️', skins: ['a', 'b', 'c', 'd', 'e'] });
  const custom = emoji({ id: 'parrot', emoji: '', src: '/p.png', shortcodes: ['partyparrot'] });
  const bareCustom = emoji({ id: 'bare', emoji: '', src: '/b.png' });

  it('writes a custom emoji as its first shortcode, or its id', () => {
    expect(getEmojiValue(custom)).toBe(':partyparrot:');
    expect(getEmojiValue(bareCustom)).toBe(':bare:');
    expect(getEmojiValue(thumb)).toBe('👍️');
  });

  it('matches any tone, with or without the variation selector', () => {
    expect(isEmojiValue(thumb, '👍')).toBe(true);
    expect(isEmojiValue(thumb, 'c')).toBe(true);
    expect(isEmojiValue(thumb, 'z')).toBe(false);
    expect(findEmoji([thumb, custom], ':partyparrot:')).toBe(custom);
    expect(findEmoji([thumb], '')).toBeUndefined();
  });
});

describe('loadEmojiPickerData', () => {
  it('fetches data, names and codes once per request shape', async () => {
    const fetchMock = serve({
      '/de/data.json': [ROW],
      '/de/messages.json': { groups: [{ key: 'flags', message: 'flaggen' }] },
      '/en/shortcodes/github.json': { A: 'gh' },
      '/de/shortcodes/cldr.json': { A: 'kurz' },
    });
    const options: EmojiPickerDataOptions = { url: 'https://one.test//', locale: 'de' };
    const shortcodes: EmojiPickerShortcodePreset[] = ['github', 'cldr'];

    const first = loadEmojiPickerData({ ...options, shortcodes: [...shortcodes] });
    const second = loadEmojiPickerData({ ...options, shortcodes: [...shortcodes] });
    const data = await first;

    expect(second).toBe(first);
    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(fetchMock).toHaveBeenCalledWith('https://one.test/de/data.json');
    expect(data.categories.flags).toBe('Flaggen');
    expect(data.emojis.at(0)?.shortcodes).toEqual(['gh', 'kurz']);
  });

  it('uses the pinned release by default and does without the optional files', async () => {
    const fetchMock = serve({ '/en/data.json': [ROW] });

    const data = await loadEmojiPickerData();

    expect(fetchMock).toHaveBeenCalledWith(`${EMOJI_PICKER_DATA_URL}/en/data.json`);
    expect(data.categories).toEqual({});
    expect(data.emojis.at(0)?.shortcodes).toEqual([]);
  });

  it('skips the shortcode request when asked to', async () => {
    const fetchMock = serve({ '/en/data.json': [ROW] });

    await loadEmojiPickerData({ url: 'https://two.test', shortcodes: false });

    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('refuses a locale that is not a language tag', async () => {
    const fetchMock = serve({});

    await expect(loadEmojiPickerData({ locale: '../x' })).rejects.toMatchObject({
      message: 'Invalid emoji locale: ../x',
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('forgets a failed load so the next call retries', async () => {
    serve({});
    const url = 'https://three.test';
    await expect(loadEmojiPickerData({ url })).rejects.toMatchObject({
      message: '404 for en/data.json',
    });

    serve({ '/en/data.json': [ROW] });

    await expect(loadEmojiPickerData({ url })).resolves.toMatchObject({ locale: 'en' });
  });
});

describe('useEmojiPickerData', () => {
  const use = (options?: UseEmojiPickerDataOptions) =>
    renderHook(() => useEmojiPickerData(options));

  it('hands back provided data without fetching', () => {
    const fetchMock = serve({});
    const provided = { locale: 'en', emojis: [], categories: {} };

    const { result } = use({ data: provided });

    expect(result.current).toMatchObject({ data: provided, status: 'ready' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('stays idle until enabled', () => {
    const fetchMock = serve({});

    const { result } = use({ enabled: false, url: 'https://idle.test' });

    expect(result.current.data).toBeNull();
    expect(result.current.status).toBe('idle');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('loads, then serves a second caller straight from the cache', async () => {
    const fetchMock = serve({ '/en/data.json': [ROW] });
    const options: UseEmojiPickerDataOptions = { url: 'https://hook.test', shortcodes: false };

    const first = use(options);
    expect(first.result.current.status).toBe('loading');
    await waitFor(() => expect(first.result.current.status).toBe('ready'));
    const second = use(options);

    expect(second.result.current.status).toBe('ready');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('reports a failure and loads again on retry', async () => {
    serve({});
    const { result } = use({ url: 'https://retry.test' });
    await waitFor(() => expect(result.current.status).toBe('error'));
    expect(result.current.error?.message).toBe('404 for en/data.json');

    serve({ '/en/data.json': [ROW] });
    act(() => result.current.retry());

    await waitFor(() => expect(result.current.status).toBe('ready'));
  });

  it('ignores a load that settles after the caller is gone', async () => {
    serve({ '/en/data.json': [ROW] });
    const ok = use({ url: 'https://gone.test' });
    const bad = use({ url: 'https://gone-bad.test', locale: '!' });
    ok.unmount();
    bad.unmount();

    await act(() => loadEmojiPickerData({ url: 'https://gone.test' }));

    expect(ok.result.current.status).toBe('loading');
    expect(bad.result.current.status).toBe('loading');
  });
});
