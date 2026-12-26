import {
  Sortable,
  SortableItem,
  SortableItemHandle,
  SortableOverlay,
} from '@repo/ui/components/sortable';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';

type Props = Partial<React.ComponentProps<typeof Sortable<string>>> & { disabledItem?: string };

const List = ({ disabledItem, onValueChange, ...props }: Props) => {
  const [items, setItems] = useState(['alpha', 'beta', 'gamma']);
  return (
    <Sortable
      {...props}
      value={items}
      getItemValue={(item) => item}
      onValueChange={(next) => {
        setItems(next);
        onValueChange?.(next);
      }}
    >
      {items.map((item) => (
        <SortableItem key={item} value={item} disabled={item === disabledItem}>
          <SortableItemHandle>grip {item}</SortableItemHandle>
          <input aria-label={`note ${item}`} />
        </SortableItem>
      ))}
    </Sortable>
  );
};

const order = () =>
  Array.from(
    document.querySelectorAll('[data-slot="sortable"] [data-slot="sortable-item"]'),
    (node) => node.getAttribute('data-value'),
  );

const item = (value: string) => {
  const node = document.querySelector<HTMLElement>(
    `[data-slot="sortable"] [data-value="${value}"]`,
  );
  if (!node) throw new Error(`no item ${value}`);
  return node;
};

// The keyboard sensor attaches its document listener on a timeout.
const press = async (keys: string) => {
  await userEvent.keyboard(keys);
  await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
};

describe('Sortable', () => {
  beforeEach(() => {
    // jsdom has no layout: stack the items 50px apart in DOM order.
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element,
    ) {
      // A clone in the drag overlay sits where its original sits.
      const value = this.closest('[data-slot="sortable-item"]')?.getAttribute('data-value');
      const index = value ? order().indexOf(value) : 0;
      return new DOMRect(0, index * 50, 100, 40);
    });
  });
  afterEach(() => vi.restoreAllMocks());

  it('reorders an item with the keyboard and commits once', async () => {
    const onValueChange = vi.fn();
    const onValueCommit = vi.fn();
    render(<List onValueChange={onValueChange} onValueCommit={onValueCommit} />);

    item('alpha').focus();
    await press('[Space]');
    await press('[ArrowDown]');
    await press('[Space]');

    expect(order()).toEqual(['beta', 'alpha', 'gamma']);
    expect(onValueChange).toHaveBeenCalledExactlyOnceWith(['beta', 'alpha', 'gamma']);
    expect(onValueCommit).toHaveBeenCalledExactlyOnceWith(
      ['beta', 'alpha', 'gamma'],
      expect.objectContaining({
        activeIndex: 0,
        overIndex: 1,
        previousValue: ['alpha', 'beta', 'gamma'],
      }),
    );
  });

  it('hands the move to onMove instead of reordering itself', async () => {
    const onMove = vi.fn();
    const onValueChange = vi.fn();
    render(<List onMove={onMove} onValueChange={onValueChange} />);

    item('gamma').focus();
    await press('[Space]');
    await press('[ArrowUp]');
    await press('[Space]');

    expect(onMove).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ activeIndex: 2, overIndex: 1 }),
    );
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it('leaves the order alone when the drag is cancelled with Escape', async () => {
    const onDragCancel = vi.fn();
    const onValueChange = vi.fn();
    render(<List onDragCancel={onDragCancel} onValueChange={onValueChange} />);

    item('alpha').focus();
    await press('[Space]');
    await press('[ArrowDown]');
    await press('[Escape]');

    expect(onDragCancel).toHaveBeenCalledTimes(1);
    expect(onValueChange).not.toHaveBeenCalled();
    expect(order()).toEqual(['alpha', 'beta', 'gamma']);
  });

  it('does not pick an item up from keys typed into a control inside it', async () => {
    const onDragStart = vi.fn();
    render(<List onDragStart={onDragStart} />);

    await userEvent.type(screen.getByLabelText('note alpha'), 'a b{Enter}');

    expect(onDragStart).not.toHaveBeenCalled();
    expect(screen.getByLabelText('note alpha')).toHaveValue('a b');
  });

  it('marks disabled items and will not drag them', async () => {
    const onDragStart = vi.fn();
    render(<List disabledItem="beta" onDragStart={onDragStart} />);

    item('beta').focus();
    await press('[Space]');

    expect(onDragStart).not.toHaveBeenCalled();
    expect(item('beta')).toHaveAttribute('data-disabled', 'true');
    expect(screen.getByText('grip beta')).toHaveAttribute('data-disabled', 'true');
  });

  it('warns about duplicate ids', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    render(
      <Sortable value={['a', 'a']} getItemValue={(value) => value} onValueChange={() => {}}>
        <span />
      </Sortable>,
    );

    expect(warn).toHaveBeenCalledWith(expect.stringContaining('Duplicate item id "a"'));
  });

  it('shows the overlay content only while dragging', async () => {
    render(
      <Sortable value={['a']} getItemValue={(value) => value} onValueChange={() => {}}>
        <SortableItem value="a">A</SortableItem>
        <SortableOverlay>{({ value }) => <div>ghost of {value}</div>}</SortableOverlay>
      </Sortable>,
    );
    expect(screen.queryByText('ghost of a')).not.toBeInTheDocument();

    item('a').focus();
    await press('[Space]');
    expect(screen.getByText('ghost of a')).toBeInTheDocument();
    await press('[Escape]');
  });
});
