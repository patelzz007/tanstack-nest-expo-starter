import {
  EmojiPicker,
  EmojiPickerCategories,
  EmojiPickerContent,
  EmojiPickerFooter,
  EmojiPickerList,
  EmojiPickerPanel,
  EmojiPickerPreview,
  EmojiPickerSearch,
  EmojiPickerSkinTone,
  EmojiPickerTrigger,
  EmojiPickerValue,
  useEmojiPicker,
  type EmojiPickerData,
  type EmojiPickerEmoji,
  type EmojiPickerProps,
} from '@repo/ui/components/emoji-picker';
import { act, createEvent, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef, type ReactElement, type ReactNode } from 'react';
import { renderToString } from 'react-dom/server';

const emoji = (
  id: string,
  category: string,
  overrides: Partial<EmojiPickerEmoji> = {},
): EmojiPickerEmoji => ({
  id,
  emoji: id,
  label: id,
  tags: [],
  shortcodes: [],
  category,
  version: 1,
  ...overrides,
});

const SKINS = ['h1', 'h2', 'h3', 'h4', 'h5'];
const smileys = Array.from({ length: 20 }, (_, index) => emoji(`s${index}`, 'smileys'));
const DATA: EmojiPickerData = {
  locale: 'en',
  categories: {},
  emojis: [
    ...smileys,
    emoji('hand', 'people', { skins: SKINS, shortcodes: ['wave'] }),
    ...Array.from({ length: 30 }, (_, index) => emoji(`n${index}`, 'nature')),
    ...Array.from({ length: 30 }, (_, index) => emoji(`f${index}`, 'food')),
    emoji('🇪🇺', 'flags'),
  ],
};

const PARROT = { id: 'parrot', label: 'party parrot', src: '/parrot.png' };

type Props = EmojiPickerProps & { panel?: ReactNode };

function Inline({ panel, ...props }: Props): ReactElement {
  return (
    <EmojiPicker
      data={DATA}
      emojiVersion={100}
      recentStorageKey={null}
      skinToneStorageKey={null}
      {...props}
    >
      {panel ?? <EmojiPickerPanel />}
    </EmojiPicker>
  );
}

const search = () => screen.getByRole('combobox');
const list = () => screen.getByRole('listbox');
const option = (name: string) => screen.getByRole('option', { name });
const press = (key: string, target = search(), init: KeyboardEventInit = {}) =>
  fireEvent.keyDown(target, { key, ...init });

/** The id of the emoji the grid has highlighted. */
const highlighted = () => {
  const id = list().getAttribute('aria-activedescendant');
  return id ? document.getElementById(id)?.getAttribute('aria-label') : null;
};

const section = (id: string) => document.querySelector(`[data-section="${id}"]`);

const scrollTo = (top: number) => {
  list().scrollTop = top;
  fireEvent.scroll(list());
};

afterEach(() => {
  vi.restoreAllMocks();
  window.localStorage.clear();
});

describe('keyboard navigation', () => {
  it('moves through the grid from the search and picks with Enter', () => {
    const onValueChange = vi.fn();
    render(<Inline value={null} onValueChange={onValueChange} categories={['smileys']} />);
    act(() => search().focus());

    press('ArrowLeft');
    press('Enter');
    expect(highlighted()).toBeNull();
    expect(onValueChange).not.toHaveBeenCalled();

    press('ArrowDown');
    expect(highlighted()).toBe('S0');
    expect(list()).toHaveAttribute('data-keyboard');
    press('ArrowLeft');
    expect(highlighted()).toBe('S0');
    press('ArrowRight');
    expect(highlighted()).toBe('S1');
    press('ArrowLeft');
    press('ArrowDown');
    expect(highlighted()).toBe('S8');
    press('ArrowLeft');
    expect(highlighted()).toBe('S7');
    press('ArrowRight');
    expect(highlighted()).toBe('S8');

    press('Home');
    press(' ');
    expect(highlighted()).toBe('S8');
    press('Enter');
    expect(onValueChange).toHaveBeenCalledWith('s8');
    press('a');
    expect(highlighted()).toBe('S8');
  });

  it('keeps the goal column across a short row and leaves the grid from the top', () => {
    render(<Inline categories={['smileys', 'people']} />);

    press('ArrowUp');
    expect(highlighted()).toBeNull();
    press('ArrowDown');
    for (let step = 0; step < 6; step++) press('ArrowRight');
    press('ArrowDown');
    press('ArrowDown');
    expect(highlighted()).toBe('S19');
    press('ArrowDown');
    expect(highlighted()).toBe('Hand');
    press('ArrowDown');
    expect(highlighted()).toBe('Hand');
    press('ArrowUp');
    expect(highlighted()).toBe('S19');
    press('ArrowUp');
    expect(highlighted()).toBe('S14');
    press('ArrowUp');
    expect(highlighted()).toBe('S6');
    press('ArrowUp');
    expect(highlighted()).toBeNull();
  });

  it('forgets the goal column once an arrow moves sideways', () => {
    render(<Inline categories={['smileys', 'people']} />);
    press('ArrowDown');
    for (let step = 0; step < 3; step++) press('ArrowRight');
    press('ArrowDown');
    press('ArrowDown');
    press('ArrowDown');
    press('ArrowRight');
    expect(highlighted()).toBe('Hand');

    press('ArrowUp');

    expect(highlighted()).toBe('S16');
  });

  it('pages, and jumps to the ends from the grid', () => {
    render(<Inline />);
    act(() => list().focus());
    expect(highlighted()).toBe('S0');

    press('ArrowLeft', list());
    expect(highlighted()).toBe('S0');
    press('End', list());
    expect(highlighted()).toBe('🇪🇺');
    press('ArrowRight', list());
    press('PageDown', list());
    expect(highlighted()).toBe('🇪🇺');
    press('Home', list());
    expect(highlighted()).toBe('S0');
    press('PageUp', list());
    expect(highlighted()).toBe('S0');
    press('PageDown', list());
    expect(highlighted()).toBe('F8');
    press('PageUp', list());
    expect(highlighted()).toBe('S0');
  });

  it('starts at the last emoji or in view when nothing is highlighted', () => {
    render(<Inline />);
    press('End', list());
    expect(highlighted()).toBe('🇪🇺');

    scrollTo(0);
    act(() => list().focus());
    fireEvent.pointerMove(option('S1'));
    expect(highlighted()).toBe('S1');
  });

  it('starts below the sticky header, or at the last row past the end', () => {
    render(<Inline />);

    scrollTo(40);
    press('ArrowDown');
    expect(highlighted()).toBe('S16');

    scrollTo(100_000);
    press('ArrowUp', list());
    expect(highlighted()).not.toBeNull();
  });

  it('keeps a keyboard cell in view and releases it on a user scroll', () => {
    render(<Inline />);
    act(() => search().focus());

    press('ArrowDown');
    press('PageDown');
    expect(list().scrollTop).toBeGreaterThan(0);
    expect(list()).toHaveAttribute('data-keyboard');
    fireEvent.scroll(list());
    expect(list()).toHaveAttribute('data-keyboard');
    press('PageUp');
    expect(list().scrollTop).toBe(0);

    scrollTo(200);
    expect(list()).not.toHaveAttribute('data-keyboard');
    scrollTo(210);
    expect(highlighted()).toBe('S0');
  });

  it('mirrors Left and Right in a right-to-left panel', () => {
    render(<Inline />);
    const real = window.getComputedStyle.bind(window);
    vi.spyOn(window, 'getComputedStyle').mockImplementation((element) => {
      const style = real(element);
      Object.defineProperty(style, 'direction', { value: 'rtl' });
      return style;
    });

    press('ArrowDown');
    press('ArrowLeft');

    expect(highlighted()).toBe('S1');
    press('ArrowRight');
    expect(highlighted()).toBe('S0');
  });

  it('leaves composing and modified keys alone', () => {
    const onKeyDown = vi.fn();
    render(
      <Inline
        panel={
          <EmojiPickerPanel>
            <EmojiPickerSearch onKeyDown={onKeyDown} />
            <EmojiPickerList />
          </EmojiPickerPanel>
        }
      />,
    );

    press('ArrowDown', search(), { isComposing: true });
    press('ArrowDown', search(), { altKey: true });
    press('ArrowDown', search(), { ctrlKey: true });
    press('ArrowDown', search(), { metaKey: true });
    onKeyDown.mockImplementationOnce((event: KeyboardEvent) => event.preventDefault());
    press('ArrowDown');

    expect(highlighted()).toBeNull();
    expect(onKeyDown).toHaveBeenCalledTimes(5);
  });

  it('does nothing when there is nothing to move through', async () => {
    render(<Inline />);
    await userEvent.type(search(), 'qqqq');

    press('ArrowDown');

    expect(highlighted()).toBeNull();
    expect(list()).toHaveAttribute('tabindex', '-1');
  });

  it('sends typing in the grid to the search', () => {
    const onKeyDown = vi.fn();
    render(
      <Inline
        panel={
          <EmojiPickerPanel>
            <EmojiPickerSearch />
            <EmojiPickerList onKeyDown={onKeyDown} />
          </EmojiPickerPanel>
        }
      />,
    );
    const inGrid = (key: string, init?: KeyboardEventInit) => {
      act(() => list().focus());
      press(key, list(), init);
    };

    for (const init of [
      { altKey: true },
      { ctrlKey: true },
      { metaKey: true },
      { isComposing: true },
    ]) {
      inGrid('a', init);
      expect(list()).toHaveFocus();
    }
    inGrid(' ');
    expect(list()).toHaveFocus();
    inGrid('a');
    expect(search()).toHaveFocus();
    inGrid('Backspace');
    expect(search()).toHaveFocus();

    act(() => list().focus());
    onKeyDown.mockImplementationOnce((event: KeyboardEvent) => event.preventDefault());
    press('a', list());
    press('a', option('S0'));
    expect(list()).toHaveFocus();
  });

  it('works on a grid with no search field', () => {
    render(
      <Inline
        panel={
          <EmojiPickerPanel>
            <EmojiPickerList />
          </EmojiPickerPanel>
        }
      />,
    );
    act(() => list().focus());

    press('a', list());

    expect(list()).toHaveFocus();
    expect(highlighted()).toBe('S0');
  });

  it('clears an inline search with Escape, and only then', async () => {
    render(<Inline />);
    press('Escape');
    await userEvent.type(search(), 's1');

    press('Escape');

    expect(search()).toHaveValue('');
  });
});

describe('pointer and focus', () => {
  it('highlights on hover and takes focus where it helps', () => {
    render(<Inline />);
    fireEvent.pointerMove(option('S0'));
    fireEvent.pointerMove(option('S0'));
    fireEvent.pointerMove(option('S1'));
    expect(highlighted()).toBe('S1');

    fireEvent.pointerDown(option('S1'), { pointerType: 'mouse' });
    expect(search()).toHaveFocus();
    fireEvent.pointerDown(option('S1'));
    expect(search()).toHaveFocus();
  });

  it('focuses the grid on touch without a highlight', () => {
    render(<Inline />);
    const touch = createEvent.pointerDown(option('S0'));
    Object.defineProperty(touch, 'pointerType', { value: 'touch' });

    fireEvent(option('S0'), touch);

    expect(list()).toHaveFocus();
    expect(highlighted()).toBeNull();
    fireEvent.pointerDown(option('S0'));
    expect(list()).toHaveFocus();
  });

  it('keeps a pointer focus and a child focus from moving the highlight', () => {
    const onPointerDown = vi.fn();
    const onFocus = vi.fn();
    const onBlur = vi.fn();
    render(
      <Inline
        panel={
          <EmojiPickerPanel>
            <EmojiPickerList onPointerDown={onPointerDown} onFocus={onFocus} onBlur={onBlur} />
          </EmojiPickerPanel>
        }
      />,
    );

    fireEvent.pointerDown(list());
    fireEvent.focus(list());
    expect(highlighted()).toBeNull();
    fireEvent.blur(list());

    onPointerDown.mockImplementationOnce((event: PointerEvent) => event.preventDefault());
    fireEvent.pointerDown(list());
    fireEvent.focus(option('S0'));
    expect(highlighted()).toBeNull();
    fireEvent.focus(list());
    expect(highlighted()).toBe('S0');
    fireEvent.focus(list());
    expect(highlighted()).toBe('S0');
    expect(onBlur).toHaveBeenCalled();
    expect(onFocus).toHaveBeenCalled();
  });

  it('treats focus on a touch screen as a pointer focus', () => {
    const real = window.matchMedia.bind(window);
    vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({
      ...real(query),
      matches: true,
    }));
    render(<Inline />);

    act(() => list().focus());

    expect(highlighted()).toBeNull();
  });

  it('forwards the search and list events and refs', async () => {
    const searchRef = createRef<HTMLInputElement>();
    const listRef = createRef<HTMLDivElement>();
    const handlers = { onChange: vi.fn(), onFocus: vi.fn(), onBlur: vi.fn(), onScroll: vi.fn() };
    render(
      <Inline
        panel={
          <EmojiPickerPanel>
            <EmojiPickerSearch
              ref={searchRef}
              placeholder="Find"
              onChange={handlers.onChange}
              onFocus={handlers.onFocus}
              onBlur={handlers.onBlur}
            />
            <EmojiPickerList ref={listRef} onScroll={handlers.onScroll} />
          </EmojiPickerPanel>
        }
      />,
    );

    expect(searchRef.current).toBe(search());
    expect(listRef.current).toBe(list());
    await userEvent.type(screen.getByPlaceholderText('Find'), 's1');
    await userEvent.tab();
    scrollTo(10);

    for (const handler of Object.values(handlers)) expect(handler).toHaveBeenCalled();
    // A caller's ref must not cost the grid its own: the keyboard still scrolls it.
    await userEvent.clear(search());
    press('End', list());
    expect(list().scrollTop).toBeGreaterThan(100);
  });
});

describe('categories', () => {
  it('jumps to a section and follows the scroll', async () => {
    render(<Inline />);
    const tab = (name: string) => screen.getByRole('tab', { name });
    expect(tab('Smileys & emotion')).toHaveAttribute('aria-selected', 'true');

    await userEvent.click(tab('Food & drink'));

    expect(list().scrollTop).toBeGreaterThan(0);
    expect(section('food')).toBeInTheDocument();
    expect(tab('Food & drink')).toHaveAttribute('aria-selected', 'true');
  });

  it('clears a search when a tab is used', async () => {
    render(<Inline />);
    await userEvent.type(search(), 's1');
    expect(screen.getByRole('tab', { selected: false, name: 'Flags' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('tab', { name: 'Flags' }));

    expect(search()).toHaveValue('');
    expect(section('flags')).toBeInTheDocument();
  });

  it('waits for results a controlled query keeps on screen', async () => {
    const onQueryChange = vi.fn();
    render(<Inline query="hand" onQueryChange={onQueryChange} />);

    await userEvent.click(screen.getByRole('tab', { name: 'Flags' }));

    expect(onQueryChange).toHaveBeenCalledWith('');
    expect(section('search')).toBeInTheDocument();
    expect(highlighted()).toBe('Hand');
  });

  it('orders sections as asked, custom ones first by default', () => {
    render(
      <Inline
        customEmojis={[
          PARROT,
          {
            ...PARROT,
            id: 'cat',
            label: 'team cat',
            category: 'team',
            tags: ['x'],
            shortcodes: ['kitty'],
          },
        ]}
        customCategories={[{ id: 'team', label: 'Team', icon: <span>T</span> }]}
      />,
    );
    const names = screen.getAllByRole('tab').map((tab) => tab.getAttribute('aria-label'));

    expect(names.slice(0, 3)).toEqual(['Team', 'Custom', 'Smileys & emotion']);
    expect(option('Party parrot')).toBeInTheDocument();
  });

  it('names categories from the data language unless a label overrides it', () => {
    const data = { ...DATA, locale: 'de', categories: { smileys: 'Gesichter', food: 'Essen' } };
    render(<Inline data={data} i18n={{ labels: { food: 'Snacks' } }} />);

    expect(screen.getByRole('tab', { name: 'Gesichter' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Snacks' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Flags' })).toBeInTheDocument();
  });

  it('shows disabled stand-ins while loading', () => {
    vi.stubGlobal('fetch', () => new Promise(() => {}));
    render(
      <Inline
        data={undefined}
        dataUrl="https://slow.test"
        categories={['smileys', 'recent', 'team']}
      />,
    );

    const tabs = screen.getAllByRole('tab');
    expect(tabs).toHaveLength(1);
    expect(tabs.at(0)).toHaveAttribute('data-disabled');
    expect(screen.getByRole('status', { name: 'Loading emoji' })).toBeInTheDocument();
    expect(list()).toHaveAttribute('aria-busy', 'true');
  });

  it('has no current tab before any section exists', () => {
    render(<Inline categories={[]} />);

    expect(screen.queryAllByRole('tab')).toHaveLength(0);
    expect(screen.getByText('No emoji found')).toBeInTheDocument();
  });

  it('offers a retry when the data fails', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(new Response('', { status: 500 })));
    vi.stubGlobal('fetch', fetchMock);
    render(<Inline data={undefined} dataUrl="https://down.test" shortcodes={false} />);

    await userEvent.click(await screen.findByRole('button', { name: 'Try again' }));

    await screen.findByText("Couldn't load emoji");
    expect(fetchMock.mock.calls.length).toBeGreaterThan(2);
  });
});

describe('selection', () => {
  it('keeps an uncontrolled value and only reports changes', async () => {
    const onValueChange = vi.fn();
    render(<Inline defaultValue="s1" onValueChange={onValueChange} />);
    expect(option('S1')).toHaveAttribute('aria-selected', 'true');

    await userEvent.click(option('S1'));
    expect(onValueChange).not.toHaveBeenCalled();
    await userEvent.click(screen.getAllByRole('option', { name: 'S2' }).at(-1) ?? document.body);

    expect(onValueChange).toHaveBeenCalledExactlyOnceWith('s2');
  });

  it('holds several values, marks toned ones and clears them', async () => {
    const onValueChange = vi.fn();
    function Clear(): ReactElement {
      const picker = useEmojiPicker();
      return (
        <>
          <button type="button" onClick={picker.clear}>
            wipe
          </button>
          <button type="button" onClick={() => picker.emojis.slice(0, 1).forEach(picker.select)}>
            first
          </button>
          <span data-testid="state">
            {[
              picker.value,
              picker.values.length,
              picker.recent.length,
              picker.status,
              picker.open,
            ].join('|')}
          </span>
        </>
      );
    }
    render(
      <Inline
        multiple
        defaultValue={['h3']}
        onValueChange={onValueChange}
        panel={
          <>
            <Clear />
            <EmojiPickerPanel />
          </>
        }
      />,
    );
    expect(list()).toHaveAttribute('aria-multiselectable', 'true');
    expect(option('Hand')).toHaveAttribute('data-selected', 'true');
    expect(screen.getByTestId('state')).toHaveTextContent('h3|1|0|ready|false');

    await userEvent.click(screen.getByRole('button', { name: 'first' }));
    expect(onValueChange).toHaveBeenLastCalledWith(['h3', 's0']);
    expect(screen.getByText('S0 selected')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'wipe' }));
    expect(onValueChange).toHaveBeenLastCalledWith([]);
  });

  it('reports an empty single value as null', async () => {
    const onValueChange = vi.fn();
    function Clear(): ReactElement {
      const { clear, value } = useEmojiPicker();
      return (
        <button type="button" onClick={clear}>
          {value ?? 'empty'}
        </button>
      );
    }
    render(<Inline defaultValue="s1" onValueChange={onValueChange} panel={<Clear />} />);

    await userEvent.click(screen.getByRole('button', { name: 's1' }));

    expect(onValueChange).toHaveBeenCalledWith(null);
    expect(screen.getByRole('button', { name: 'empty' })).toBeInTheDocument();
  });

  it('ignores every pick while disabled', () => {
    const onValueChange = vi.fn();
    render(<Inline disabled onValueChange={onValueChange} />);

    fireEvent.click(option('S0'));
    press('ArrowDown');
    press('Enter');

    expect(onValueChange).not.toHaveBeenCalled();
    expect(list()).toHaveAttribute('tabindex', '-1');
    expect(screen.getByRole('group', { name: 'Emoji picker' })).toHaveAttribute('data-disabled');
  });

  it('hides emoji the device or the filter rules out', () => {
    const data = {
      ...DATA,
      emojis: [
        emoji('old', 'smileys'),
        emoji('new', 'smileys', { version: 20 }),
        emoji('toned', 'smileys', { skins: SKINS, skinVersion: 20 }),
        emoji('plain', 'smileys', { skins: SKINS }),
        emoji('no', 'smileys'),
      ],
    };
    render(
      <Inline
        data={data}
        emojiVersion={15}
        skinTone={1}
        filter={(entry) => entry.id !== 'no' && entry.id !== 'parrot'}
        customEmojis={[PARROT]}
      />,
    );

    expect(screen.getAllByRole('option').map((node) => node.textContent)).toEqual([
      'old',
      'toned',
      'h1',
    ]);
  });
});

describe('skin tone', () => {
  const trigger = () => screen.getByRole('button', { name: /^Skin tone/ });
  const choose = async (name: string) => {
    await userEvent.click(trigger());
    await userEvent.click(await screen.findByRole('menuitemradio', { name }));
  };

  it('is chosen from the menu, kept in memory and hands focus back', async () => {
    const onSkinToneChange = vi.fn();
    const ref = createRef<HTMLButtonElement>();
    render(
      <Inline
        onSkinToneChange={onSkinToneChange}
        panel={
          <EmojiPickerPanel>
            <EmojiPickerSkinTone ref={ref} />
            <EmojiPickerList />
          </EmojiPickerPanel>
        }
      />,
    );
    expect(ref.current).toBe(trigger());

    await choose('Dark');

    expect(onSkinToneChange).toHaveBeenCalledWith(5);
    expect(trigger()).toHaveAccessibleName('Skin tone: Dark');
    expect(option('Hand')).toHaveTextContent('h5');
    await waitFor(() => expect(trigger()).toHaveFocus());
  });

  it('is remembered under its storage key', async () => {
    window.localStorage.setItem('tone', '2');
    render(<Inline skinToneStorageKey="tone" defaultSkinTone={1} />);
    expect(trigger()).toHaveAccessibleName('Skin tone: Medium-light');

    await choose('Medium');

    expect(window.localStorage.getItem('tone')).toBe('3');
    expect(trigger()).toHaveAccessibleName('Skin tone: Medium');
  });

  it('falls back to the default for an unreadable stored tone', () => {
    window.localStorage.setItem('bad-tone', '9');

    render(<Inline skinToneStorageKey="bad-tone" defaultSkinTone={1} />);

    expect(trigger()).toHaveAccessibleName('Skin tone: Light');
  });

  it('leaves a controlled tone to its owner', async () => {
    const onSkinToneChange = vi.fn();
    render(<Inline skinTone={4} onSkinToneChange={onSkinToneChange} />);

    await choose('Light');

    expect(onSkinToneChange).toHaveBeenCalledWith(1);
    expect(trigger()).toHaveAccessibleName('Skin tone: Medium-dark');
  });
});

describe('recent emoji', () => {
  const recent = () =>
    Array.from(section('recent')?.querySelectorAll('[role="option"]') ?? [], (node) =>
      node.getAttribute('aria-label'),
    );
  const stored = JSON.stringify([
    { id: 's3', count: 1 },
    null,
    { id: 7 },
    { id: 's4', count: 'x' },
    { id: 's5', count: 9 },
  ]);

  it('orders the stored list by use, skipping unreadable entries', () => {
    window.localStorage.setItem('recent', stored);

    render(<Inline recentStorageKey="recent" />);

    expect(recent()).toEqual(['S5', 'S3', 'S4']);
  });

  it('keeps the stored order in recent mode and honours the limit', () => {
    window.localStorage.setItem('recent', stored);

    render(<Inline recentStorageKey="recent" recentMode="recent" recentLimit={2} />);

    expect(recent()).toEqual(['S3', 'S4']);
    expect(screen.getByRole('tab', { name: 'Recently used' })).toBeInTheDocument();
  });

  it.each(['not json', '{"id":"s1"}', ''])('falls back to the default list for %j', (value) => {
    window.localStorage.setItem('broken', value);

    render(<Inline recentStorageKey="broken" defaultRecent={[{ id: 's2', count: 1 }]} />);

    expect(recent()).toEqual(['S2']);
  });

  it('has no recent section for an unreadable list without a default', () => {
    window.localStorage.setItem('broken', '{}');

    render(<Inline recentStorageKey="broken" />);

    expect(section('recent')).toBeNull();
  });

  it('records a pick, moving it to the front without shifting the open grid', async () => {
    window.localStorage.setItem('mine', JSON.stringify([{ id: 's1', count: 1 }]));
    render(<Inline recentStorageKey="mine" />);

    await userEvent.click(screen.getAllByRole('option', { name: 'S2' }).at(-1) ?? document.body);
    await userEvent.click(screen.getAllByRole('option', { name: 'S2' }).at(-1) ?? document.body);

    expect(window.localStorage.getItem('mine')).toBe(
      '[{"id":"s2","count":2},{"id":"s1","count":1}]',
    );
    expect(recent()).toEqual(['S1']);
  });

  it('keeps the list in memory without a key, and leaves a controlled one alone', async () => {
    const onRecentChange = vi.fn();
    const first = render(<Inline onRecentChange={onRecentChange} />);
    await userEvent.click(option('S0'));
    expect(onRecentChange).toHaveBeenLastCalledWith([{ id: 's0', count: 1 }]);
    first.unmount();

    render(<Inline recent={[{ id: 's9', count: 1 }]} onRecentChange={onRecentChange} />);
    await userEvent.click(option('S0'));

    expect(onRecentChange).toHaveBeenLastCalledWith([
      { id: 's0', count: 1 },
      { id: 's9', count: 1 },
    ]);
    expect(recent()).toEqual(['S9']);
  });

  it('follows writes from another tab', () => {
    render(<Inline recentStorageKey="shared" />);
    const write = (key: string | null) => {
      window.localStorage.setItem('shared', JSON.stringify([{ id: 's7', count: 1 }]));
      act(() => {
        window.dispatchEvent(new StorageEvent('storage', { key }));
      });
    };

    write('other');
    expect(section('recent')).toBeNull();
    write('shared');
    expect(recent()).toEqual(['S7']);
    window.localStorage.clear();
    act(() => {
      window.dispatchEvent(new StorageEvent('storage', { key: null }));
    });
    expect(section('recent')).toBeNull();
  });

  it('remembers within the visit when storage refuses', async () => {
    const blocked = () => {
      throw new Error('blocked');
    };
    const read = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(blocked);
    const write = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(blocked);
    const first = render(<Inline recentStorageKey="private" />);
    expect(section('recent')).toBeNull();
    await userEvent.click(option('S0'));
    first.unmount();

    render(<Inline recentStorageKey="private" />);

    expect(recent()).toEqual(['S0']);
    expect(read).toHaveBeenCalled();
    expect(write).toHaveBeenCalled();
  });
});

describe('popover', () => {
  type ClosedProps = Omit<
    EmojiPickerProps,
    'multiple' | 'value' | 'defaultValue' | 'onValueChange' | 'max'
  >;
  const closed = (props: ClosedProps = {}) => (
    <EmojiPicker
      data={DATA}
      emojiVersion={100}
      recentStorageKey={null}
      skinToneStorageKey={null}
      {...props}
    />
  );
  const trigger = () => screen.getByRole('button', { name: /add emoji/i });

  it('focuses the search on open, closes on Escape and returns focus', async () => {
    render(closed());

    await userEvent.click(trigger());
    await waitFor(() => expect(search()).toHaveFocus());
    await userEvent.type(search(), 'hand');
    await userEvent.keyboard('{Escape}');

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(trigger()).toHaveFocus());
  });

  it('stays open on Shift+click, on request, and reports a controlled open', async () => {
    const onOpenChange = vi.fn();
    render(closed({ open: true, onOpenChange }));

    fireEvent.click(option('S0'), { shiftKey: true });
    expect(screen.getByText('S0 selected')).toBeInTheDocument();
    fireEvent.click(option('S1'));

    expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false);
  });

  it('honours closeOnSelect={false} and drops the announcement on a language change', () => {
    const view = render(closed({ defaultOpen: true, closeOnSelect: false }));
    fireEvent.click(option('S0'));
    expect(screen.getByText('S0 selected')).toBeInTheDocument();

    view.rerender(closed({ defaultOpen: true, closeOnSelect: false, locale: 'de' }));

    expect(screen.queryByText('S0 selected')).not.toBeInTheDocument();
  });

  it('cycles Tab inside the popup', async () => {
    const onKeyDown = vi.fn();
    const onClick = vi.fn();
    render(
      closed({
        defaultOpen: true,
        children: (
          <EmojiPickerContent onKeyDown={onKeyDown} onClick={onClick}>
            <EmojiPickerSearch />
            <EmojiPickerList />
          </EmojiPickerContent>
        ),
      }),
    );
    await waitFor(() => expect(search()).toHaveFocus());

    press('Tab', search());
    expect(search()).toHaveFocus();
    act(() => list().focus());
    press('Tab', list());
    expect(search()).toHaveFocus();
    press('Tab', search(), { shiftKey: true });
    expect(list()).toHaveFocus();
    press('Tab', list(), { shiftKey: true });
    expect(list()).toHaveFocus();

    for (const init of [{ altKey: true }, { ctrlKey: true }, { metaKey: true }])
      press('Tab', list(), init);
    onKeyDown.mockImplementationOnce((event: KeyboardEvent) => event.preventDefault());
    press('Tab', list());
    expect(list()).toHaveFocus();
    fireEvent.click(list());
    expect(onClick).toHaveBeenCalled();
  });

  it('focuses the grid instead of the search on touch', async () => {
    const real = window.matchMedia.bind(window);
    vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({
      ...real(query),
      matches: true,
    }));
    render(closed());

    await userEvent.click(trigger());

    await waitFor(() => expect(list()).toHaveFocus());
  });

  it('can open with neither search nor grid, named by the caller', async () => {
    render(
      closed({
        'aria-label': 'Reaction',
        children: (
          <>
            <EmojiPickerTrigger />
            <EmojiPickerContent>
              <EmojiPickerFooter>none</EmojiPickerFooter>
            </EmojiPickerContent>
          </>
        ),
      }),
    );

    await userEvent.click(screen.getByRole('button', { name: 'Reaction' }));

    expect(await screen.findByRole('dialog', { name: 'Reaction' })).toBeInTheDocument();
  });

  it('takes its name from a labelling element', () => {
    render(
      <>
        <span id="title">Mood</span>
        {closed({ defaultOpen: true, 'aria-labelledby': 'title' })}
      </>,
    );

    expect(screen.getByRole('dialog', { name: 'Mood' })).toBeInTheDocument();
    expect(document.querySelector('[data-slot="emoji-picker-trigger"]')).not.toHaveAttribute(
      'aria-label',
    );
  });

  it('names an inline panel from a labelling element or the caller', () => {
    render(
      <>
        <span id="heading">Mood</span>
        <Inline aria-labelledby="heading" />
        <Inline aria-label="Other" />
      </>,
    );

    expect(screen.getByRole('group', { name: 'Mood' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Other' })).toBeInTheDocument();
  });

  it('cannot be opened while disabled', () => {
    const onOpenChange = vi.fn();
    function Open(): ReactElement {
      const { setOpen } = useEmojiPicker();
      return (
        <button type="button" onClick={() => setOpen(true)}>
          force
        </button>
      );
    }
    render(closed({ disabled: true, onOpenChange, children: <Open /> }));

    fireEvent.click(screen.getByRole('button', { name: 'force' }));

    expect(onOpenChange).not.toHaveBeenCalled();
  });
});

describe('trigger and value', () => {
  const picker = (value: string | null, extra: ReactNode, invalid = false) => (
    <EmojiPicker
      data={DATA}
      value={value}
      invalid={invalid}
      customEmojis={[PARROT]}
      recentStorageKey={null}
    >
      {extra}
    </EmojiPicker>
  );

  it('shows and names the chosen emoji', () => {
    const view = render(picker('s1', <EmojiPickerTrigger />));
    expect(screen.getByRole('button', { name: 'Add emoji: S1' })).toHaveTextContent('s1');

    view.rerender(picker('??', <EmojiPickerTrigger />, true));
    const unknown = screen.getByRole('button', { name: 'Add emoji: ??' });
    expect(unknown).toHaveAttribute('aria-invalid', 'true');

    view.rerender(picker(':parrot:', <EmojiPickerTrigger />));
    expect(screen.getByRole('button').querySelector('img')).toHaveAttribute('src', '/parrot.png');
  });

  it('accepts its own content and handlers, and starts the load on hover or focus', () => {
    const fetchMock = vi.fn(() => new Promise<Response>(() => {}));
    vi.stubGlobal('fetch', fetchMock);
    const onPointerEnter = vi.fn();
    const onFocus = vi.fn();
    const ref = createRef<HTMLButtonElement>();
    render(
      <EmojiPicker dataUrl="https://hover.test">
        <EmojiPickerTrigger ref={ref} onPointerEnter={onPointerEnter} onFocus={onFocus}>
          React
        </EmojiPickerTrigger>
      </EmojiPicker>,
    );
    expect(fetchMock).not.toHaveBeenCalled();

    fireEvent.pointerEnter(screen.getByRole('button'));
    fireEvent.focus(screen.getByRole('button'));

    expect(fetchMock).toHaveBeenCalled();
    expect(onPointerEnter).toHaveBeenCalled();
    expect(onFocus).toHaveBeenCalled();
    expect(ref.current).toHaveTextContent('React');
  });

  it('draws a value, a placeholder or a custom rendering', () => {
    const view = render(picker(null, <EmojiPickerValue placeholder="none" />));
    expect(screen.getByText('none')).toHaveAttribute('data-placeholder');

    view.rerender(picker('s1', <EmojiPickerValue value={null} placeholder="forced" />));
    expect(screen.getByText('forced')).toBeInTheDocument();
    view.rerender(picker('s1', <EmojiPickerValue />));
    expect(screen.getByText('s1')).toBeInTheDocument();

    view.rerender(
      <EmojiPicker data={DATA} value="h2" renderEmoji={(entry, value) => `${entry.id}=${value}`}>
        <EmojiPickerValue />
      </EmojiPicker>,
    );
    expect(screen.getByText('hand=h2')).toBeInTheDocument();
  });

  it('previews the highlighted emoji, else the value', () => {
    const view = render(<Inline value={null} />);
    const preview = () => document.querySelector('[data-slot="emoji-picker-preview"]');
    expect(preview()).toHaveTextContent('Pick an emoji');

    view.rerender(<Inline value="h2" skinTone={4} />);
    expect(preview()).toHaveTextContent('h2Hand:wave:');
    fireEvent.pointerMove(option('Hand'));
    expect(preview()).toHaveTextContent('h4Hand');
    fireEvent.pointerMove(option('S0'));
    expect(preview()).toHaveTextContent('s0S0');

    view.rerender(<Inline multiple value={['h2']} panel={<EmojiPickerPreview />} />);
    expect(preview()).toHaveTextContent('s0S0');
  });

  it('throws outside a picker', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(() => render(<EmojiPickerCategories />)).toThrow(
      'EmojiPickerCategories must be used within an EmojiPicker',
    );
  });
});

describe('form field', () => {
  const field = () => {
    const found = document.querySelector('[data-slot="emoji-picker-field"]');
    return found instanceof HTMLInputElement ? found : null;
  };
  const reset = async (form: HTMLFormElement | null) => {
    await act(async () => {
      form?.reset();
      await new Promise((resolve) => setTimeout(resolve));
    });
  };

  it('restores the default on reset, unless a listener cancels it', async () => {
    const inputRef = createRef<HTMLInputElement>();
    render(
      <>
        <form aria-label="one">
          <Inline name="mood" multiple defaultValue={['s1']} inputRef={inputRef} />
        </form>
        <form aria-label="two" />
      </>,
    );
    const form = screen.getByRole<HTMLFormElement>('form', { name: 'one' });
    await userEvent.click(screen.getAllByRole('option', { name: 'S2' }).at(-1) ?? document.body);
    expect(inputRef.current).toHaveValue('s1,s2');

    await reset(screen.getByRole<HTMLFormElement>('form', { name: 'two' }));
    expect(field()).toHaveValue('s1,s2');
    const cancel = (event: Event) => event.preventDefault();
    form.addEventListener('reset', cancel);
    await reset(form);
    expect(field()).toHaveValue('s1,s2');
    form.removeEventListener('reset', cancel);
    await reset(form);
    expect(field()).toHaveValue('s1');
  });

  it('hands focus to the trigger, else the search, else gives it up', () => {
    const withTrigger = render(
      <EmojiPicker data={DATA} required>
        <EmojiPickerTrigger />
      </EmojiPicker>,
    );
    act(() => field()?.focus());
    expect(screen.getByRole('button')).toHaveFocus();
    withTrigger.unmount();

    const inline = render(<Inline required />);
    act(() => field()?.focus());
    expect(search()).toHaveFocus();
    inline.unmount();

    render(<Inline required panel={<span />} />);
    act(() => field()?.focus());
    expect(document.body).toHaveFocus();
  });
});

describe('grid sizing', () => {
  const panel = () => {
    const found = document.querySelector('[data-slot="emoji-picker-panel"]');
    return found instanceof HTMLElement ? found : null;
  };
  const columns = () => panel()?.style.getPropertyValue('--emoji-picker-columns');

  it('fits the columns to the width, and ignores a late resize', () => {
    const callbacks: Array<() => void> = [];
    vi.stubGlobal(
      'ResizeObserver',
      class {
        public constructor(callback: () => void) {
          callbacks.push(callback);
        }
        public observe(): void {}
        public disconnect(): void {}
      },
    );
    const width = vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(0);
    const view = render(<Inline columns="auto" />);
    expect(columns()).toBe('8');

    width.mockReturnValue(160);
    act(() => callbacks.forEach((callback) => callback()));
    expect(columns()).toBe('5');
    expect(panel()).toHaveAttribute('data-columns', 'auto');

    view.unmount();
    expect(() => callbacks.forEach((callback) => callback())).not.toThrow();
  });

  it('measures once without a ResizeObserver and never drops below one column', () => {
    vi.stubGlobal('ResizeObserver', undefined);
    vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(1);

    render(<Inline columns="auto" size="lg" />);

    expect(columns()).toBe('1');
  });

  it('marks which edges have more rows', () => {
    vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(200);
    vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockReturnValue(900);
    render(<Inline columns={0} size="sm" />);
    expect(list()).toHaveAttribute('data-overflow-end');

    scrollTo(700);

    expect(list()).toHaveAttribute('data-overflow-start');
    expect(list()).not.toHaveAttribute('data-overflow-end');
  });
});

describe('device support', () => {
  type Glyph = 'color' | 'missing' | 'wide' | 'blank';

  /** A canvas that draws each listed text as described; colour glyphs ignore fillStyle. */
  const stubCanvas = (glyphs: Record<string, Glyph>) => {
    let fill = '';
    let drawn: Glyph = 'blank';
    const context = {
      set fillStyle(value: string) {
        fill = value;
      },
      clearRect: () => {},
      fillText: (text: string) => {
        drawn = glyphs[text] ?? 'color';
      },
      getImageData: () => {
        const data = new Uint8ClampedArray(8);
        if (drawn === 'blank') return { data };
        const tint = drawn === 'missing' ? fill : '#777';
        data.set([tint === '#f00' ? 255 : 0, 0, tint === '#00f' ? 255 : 0, 255]);
        return { data };
      },
      measureText: () => ({ width: drawn === 'wide' ? 60 : 20 }),
    };
    // jsdom has no canvas, and `defineProperty` takes a partial stand-in for the context.
    const getContext = vi.fn(() => context);
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
      configurable: true,
      value: getContext,
    });
    return getContext;
  };

  const original = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, 'getContext') ?? {};
  afterEach(() => {
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', original);
  });

  const versions = (): EmojiPickerData => ({
    locale: 'en',
    categories: {},
    emojis: [
      emoji('v1', 'smileys', { version: 1 }),
      emoji('v1b', 'smileys', { version: 1 }),
      emoji('v12', 'smileys', { version: 12 }),
      emoji('v15', 'smileys', { version: 15 }),
      emoji('🇪🇺', 'flags'),
      emoji('pic', 'smileys', { version: 99, src: '/x.png' }),
    ],
  });
  const shown = () => screen.getAllByRole('option').map((node) => node.getAttribute('aria-label'));
  const auto = (data: EmojiPickerData) => <Inline data={data} emojiVersion="auto" />;

  it.each<[string, Record<string, Glyph>, string[]]>([
    ['everything', {}, ['V1', 'V1b', 'V12', 'V15', '🇪🇺']],
    ['no newest version', { v15: 'wide' }, ['V1', 'V1b', 'V12', '🇪🇺']],
    ['no flags', { v15: 'missing', '🇪🇺': 'blank' }, ['V1', 'V1b', 'V12']],
    [
      'an unreliable canvas',
      { v1: 'blank', v12: 'blank', v15: 'blank' },
      ['V1', 'V1b', 'V12', 'V15', '🇪🇺'],
    ],
  ])('draws %s', (_, glyphs, expected) => {
    stubCanvas(glyphs);

    render(auto({ ...versions(), emojis: versions().emojis.filter((entry) => !entry.src) }));

    expect(shown()).toEqual(expected);
  });

  it('probes a data set once and skips custom images', () => {
    const getContext = stubCanvas({});
    const data = versions();

    const view = render(auto(data));
    view.unmount();
    render(auto(data));

    expect(getContext).toHaveBeenCalledTimes(1);
  });
});

describe('edges', () => {
  const panelOf = (...parts: ReactElement[]) => <EmojiPickerPanel>{parts}</EmojiPickerPanel>;

  it('renders on the server with full support and nothing stored', () => {
    window.localStorage.setItem('ssr-recent', '[{"id":"s3","count":1}]');
    window.localStorage.setItem('ssr-tone', '5');

    const html = renderToString(
      <Inline emojiVersion="auto" recentStorageKey="ssr-recent" skinToneStorageKey="ssr-tone" />,
    );

    expect(html).toContain('Skin tone: Default');
    expect(html).not.toContain('data-section="recent"');
  });

  it('calls a callback ref', () => {
    const inputRef = vi.fn();

    render(<Inline required inputRef={inputRef} />);

    expect(inputRef).toHaveBeenCalledWith(expect.any(HTMLInputElement));
  });

  it('keeps the hidden field on the picked value', () => {
    render(<Inline name="mood" defaultValue="s1" />);
    const field = document.querySelector('[data-slot="emoji-picker-field"]');

    fireEvent.change(field ?? document.body, { target: { value: 'typed' } });

    expect(field).toHaveValue('s1');
  });

  it('skips a recent emoji the data no longer has', () => {
    render(
      <Inline
        recent={[
          { id: 'gone', count: 2 },
          { id: 's1', count: 1 },
        ]}
      />,
    );

    expect(section('recent')?.querySelectorAll('[role="option"]')).toHaveLength(1);
  });

  it('gives a custom category without an icon the default one', () => {
    render(<Inline customEmojis={[{ ...PARROT, category: 'team' }]} />);

    expect(screen.getByRole('tab', { name: 'Custom' }).querySelector('svg')).toBeInTheDocument();
  });

  it('refuses a keyboard pick past max', () => {
    const onValueChange = vi.fn();
    render(<Inline multiple max={1} defaultValue={['s5']} onValueChange={onValueChange} />);

    press('ArrowDown');
    press('Enter');

    expect(highlighted()).toBe('S0');
    expect(option('S0')).toHaveAttribute('aria-disabled', 'true');
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it('moves a highlight from a search that has no grid', () => {
    render(<Inline panel={panelOf(<EmojiPickerSearch key="search" />)} />);

    press('ArrowDown');

    expect(search()).toHaveAttribute('aria-activedescendant');
  });

  it('starts from the grid with ArrowUp', () => {
    render(<Inline />);
    fireEvent.pointerDown(list());
    fireEvent.focus(list());

    press('ArrowUp', list());

    expect(highlighted()).toBe('S0');
  });

  it('focuses the grid from a pointer when there is no search', () => {
    render(<Inline panel={panelOf(<EmojiPickerList key="list" />)} />);

    fireEvent.pointerDown(option('S0'), { pointerType: 'mouse' });

    expect(list()).toHaveFocus();
  });

  it('keeps the plain trigger in multiple mode', () => {
    render(
      <EmojiPicker data={DATA} multiple value={['s1']}>
        <EmojiPickerTrigger />
      </EmojiPicker>,
    );

    expect(screen.getByRole('button', { name: 'Add emoji' })).toHaveAttribute('data-placeholder');
  });

  it('takes focus back only when closing the tone menu strands it on the page', async () => {
    render(
      <Inline
        panel={panelOf(<EmojiPickerSkinTone key="tone" />, <EmojiPickerSearch key="search" />)}
      />,
    );
    const trigger = screen.getByRole('button', { name: /^Skin tone/ });
    const real = window.requestAnimationFrame.bind(window);
    /** Closes the menu, moving focus by `move` right before each frame it waits for. */
    const closeWith = async (move: () => void) => {
      await userEvent.click(trigger);
      await screen.findByRole('menu');
      const spy = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((frame) =>
        real((time) => {
          move();
          frame(time);
        }),
      );
      await userEvent.keyboard('{Escape}');
      await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
      await act(() => new Promise((resolve) => setTimeout(resolve, 100)));
      spy.mockRestore();
    };

    await closeWith(() => trigger.blur());
    expect(trigger).toHaveFocus();

    await closeWith(() => search().focus());
    expect(search()).toHaveFocus();
  });
});
