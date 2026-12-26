import {
  EmojiPicker,
  EmojiPickerPanel,
  findEmoji,
  getEmojiValue,
  normalizeEmojibaseData,
  searchEmojis,
  type EmojiPickerData,
  type EmojiPickerProps,
} from '@repo/ui/components/emoji-picker';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const RAW = [
  {
    hexcode: '1F600',
    emoji: '😀',
    label: 'grinning face',
    tags: ['smile'],
    group: 0,
    order: 1,
    version: 1,
  },
  {
    hexcode: '1F44D',
    emoji: '👍',
    label: 'thumbs up',
    tags: ['yes'],
    group: 1,
    order: 2,
    version: 1,
    skins: ['👍🏻', '👍🏼', '👍🏽', '👍🏾', '👍🏿'].map((emoji, index) => ({ emoji, tone: index + 1 })),
  },
  {
    hexcode: '1F436',
    emoji: '🐶',
    label: 'dog face',
    tags: ['pet'],
    group: 3,
    order: 3,
    version: 1,
  },
];

const DATA: EmojiPickerData = normalizeEmojibaseData(RAW, {
  shortcodes: [{ '1F44D': ['+1', 'thumbsup'] }],
});

const byLabel = (label: string) => {
  const emoji = DATA.emojis.find((entry) => entry.label === label);
  if (!emoji) throw new Error(`no emoji ${label}`);
  return emoji;
};

const Inline = (props: EmojiPickerProps) => (
  <EmojiPicker
    data={DATA}
    emojiVersion={100}
    recentStorageKey={null}
    skinToneStorageKey={null}
    {...props}
  >
    <EmojiPickerPanel />
  </EmojiPicker>
);

describe('emoji data helpers', () => {
  it('normalizes emojibase rows and drops unreadable ones', () => {
    const data = normalizeEmojibaseData([
      ...RAW,
      { label: 'broken', group: 0 },
      { hexcode: 'x', emoji: 'x' },
    ]);

    expect(data.emojis.map((emoji) => emoji.id)).toEqual(['1F600', '1F44D', '1F436']);
    expect(data.emojis.at(1)?.skins).toHaveLength(5);
    expect(() => normalizeEmojibaseData('nope')).toThrow('Unexpected emoji data');
  });

  it('searches by label, tag and shortcode', () => {
    expect(searchEmojis(DATA.emojis, 'dog').at(0)?.emoji).toBe('🐶');
    expect(searchEmojis(DATA.emojis, ':thumbsup:').at(0)?.emoji).toBe('👍');
    expect(searchEmojis(DATA.emojis, 'smile').at(0)?.emoji).toBe('😀');
    expect(searchEmojis(DATA.emojis, '   ')).toEqual([]);
  });

  it('applies skin tones and finds an emoji from any toned value', () => {
    expect(getEmojiValue(byLabel('thumbs up'), 2)).toBe('👍🏼');
    expect(getEmojiValue(byLabel('dog face'), 2)).toBe('🐶');
    expect(findEmoji(DATA.emojis, '👍🏿')?.label).toBe('thumbs up');
    expect(findEmoji(DATA.emojis, null)).toBeUndefined();
  });
});

describe('EmojiPicker', () => {
  it('lists the emoji and picks one on click', async () => {
    const onValueChange = vi.fn();
    const onEmojiSelect = vi.fn();
    render(<Inline value={null} onValueChange={onValueChange} onEmojiSelect={onEmojiSelect} />);

    expect(screen.getAllByRole('option')).toHaveLength(3);
    await userEvent.click(screen.getByRole('option', { name: 'Dog face' }));

    expect(onValueChange).toHaveBeenCalledExactlyOnceWith('🐶');
    expect(onEmojiSelect).toHaveBeenCalledWith(
      expect.objectContaining({ value: '🐶', skinTone: 0 }),
    );
  });

  it('filters as the user types, picks the best match with Enter and can be cleared', async () => {
    const onValueChange = vi.fn();
    render(<Inline value={null} onValueChange={onValueChange} />);
    const search = screen.getByRole('combobox', { name: 'Search emoji' });

    await userEvent.type(search, 'thumb');
    expect(screen.getAllByRole('option')).toHaveLength(1);
    await userEvent.keyboard('{Enter}');
    expect(onValueChange).toHaveBeenCalledWith('👍');

    await userEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(search).toHaveValue('');
    expect(search).toHaveFocus();
  });

  it('shows an empty state when nothing matches', async () => {
    render(<Inline />);

    await userEvent.type(screen.getByRole('combobox', { name: 'Search emoji' }), 'zzzz');

    expect(screen.queryAllByRole('option')).toHaveLength(0);
    expect(screen.getByText('No emoji found')).toBeInTheDocument();
  });

  it('uses the chosen skin tone', async () => {
    const onValueChange = vi.fn();
    render(<Inline skinTone={5} onValueChange={onValueChange} value={null} />);

    await userEvent.click(screen.getByRole('option', { name: 'Thumbs up' }));

    expect(onValueChange).toHaveBeenCalledWith('👍🏿');
  });

  it('toggles values in multiple mode and stops at max', async () => {
    const onValueChange = vi.fn();
    render(<Inline multiple max={1} onValueChange={onValueChange} />);

    await userEvent.click(screen.getByRole('option', { name: 'Dog face' }));
    expect(onValueChange).toHaveBeenLastCalledWith(['🐶']);

    // The first pick pins the recent list, so each emoji still appears once.
    await userEvent.click(screen.getByRole('option', { name: 'Grinning face' }));
    expect(onValueChange).toHaveBeenCalledTimes(1);

    await userEvent.click(screen.getByRole('option', { name: 'Dog face' }));
    expect(onValueChange).toHaveBeenLastCalledWith([]);
  });

  it('records recent picks and submits the value under its name', async () => {
    const onRecentChange = vi.fn();
    const { container } = render(<Inline name="reaction" onRecentChange={onRecentChange} />);

    await userEvent.click(screen.getByRole('option', { name: 'Grinning face' }));

    expect(onRecentChange).toHaveBeenCalledWith([{ id: '1F600', count: 1 }]);
    expect(container.querySelector('input[name="reaction"]')).toHaveValue('😀');
  });

  it('opens from its trigger and closes after a pick', async () => {
    const onOpenChange = vi.fn();
    render(
      <EmojiPicker
        data={DATA}
        emojiVersion={100}
        recentStorageKey={null}
        onOpenChange={onOpenChange}
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: /add emoji/i }));
    await userEvent.click(await screen.findByRole('option', { name: 'Dog face' }));

    expect(onOpenChange.mock.calls.map(([open]) => open)).toEqual([true, false]);
  });
});
