import {
  Sortable,
  SortableItem,
  SortableItemHandle,
  SortableOverlay,
} from '@repo/ui/components/sortable';
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { renderToString } from 'react-dom/server';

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

beforeEach(() => {
  // jsdom has no layout: stack the items 50px apart in DOM order.
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    // A clone in the drag overlay sits where its original sits.
    const value = this.closest('[data-slot="sortable-item"]')?.getAttribute('data-value');
    const index = value ? order().indexOf(value) : 0;
    return new DOMRect(0, index * 50, 100, 40);
  });
});
afterEach(() => vi.restoreAllMocks());

describe('Sortable', () => {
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

const tick = () => act(() => new Promise((resolve) => setTimeout(resolve, 20)));

/** Drags the item holding the handle `node` vertically by `distance` pixels with the mouse and drops it. */
const mouseDrag = async (node: HTMLElement, distance: number) => {
  fireEvent.mouseDown(node, { button: 0, clientX: 0, clientY: 0 });
  // The first move passes the activation distance, the second reports the position.
  fireEvent.mouseMove(document, { clientX: 0, clientY: distance });
  await tick();
  fireEvent.mouseMove(document, { clientX: 0, clientY: distance });
  await tick();
  fireEvent.mouseUp(document, { clientX: 0, clientY: distance });
  await tick();
};

describe('Sortable edges', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it('renders on the server without the portalled overlay', () => {
    const html = renderToString(
      <Sortable value={['a']} getItemValue={(value) => value} onValueChange={() => {}}>
        <SortableItem value="a">A</SortableItem>
        <SortableOverlay>ghost</SortableOverlay>
      </Sortable>,
    );

    expect(html).toContain('data-value="a"');
    expect(html).not.toContain('ghost');
  });

  it('stays quiet about duplicate ids in production', () => {
    vi.stubEnv('NODE_ENV', 'production');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    render(
      <Sortable value={['a', 'a']} getItemValue={(value) => value} onValueChange={() => {}}>
        <span />
      </Sortable>,
    );

    expect(warn).not.toHaveBeenCalled();
  });

  // Items wrapped in another element are not copied into the built-in overlay, so the
  // dragged item's own position decides what it is over.
  const Wrapped = ({
    ids,
    ...props
  }: { ids: string[] } & Pick<Props, 'onDragEnd' | 'onValueChange'>) => (
    <Sortable
      value={ids.filter((id) => id !== 'stray')}
      getItemValue={(value) => value}
      onDragEnd={props.onDragEnd}
      onValueChange={(next) => props.onValueChange?.(next)}
    >
      {ids.map((id) => (
        <div key={id}>
          <SortableItem value={id}>
            <SortableItemHandle>grip {id}</SortableItemHandle>
          </SortableItem>
        </div>
      ))}
    </Sortable>
  );

  const droppedOn = (id: string) =>
    expect.objectContaining({ over: expect.objectContaining({ id }) });

  it('reports the drag but keeps the order when an item is dropped where it was', async () => {
    const onDragEnd = vi.fn();
    const onValueChange = vi.fn();
    render(<Wrapped ids={['alpha', 'beta']} onDragEnd={onDragEnd} onValueChange={onValueChange} />);

    await mouseDrag(screen.getByText('grip alpha'), 12);

    expect(onDragEnd).toHaveBeenCalledExactlyOnceWith(droppedOn('alpha'));
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it('ignores a drop outside every item', async () => {
    const onDragEnd = vi.fn();
    const onValueChange = vi.fn();
    render(<Wrapped ids={['alpha', 'beta']} onDragEnd={onDragEnd} onValueChange={onValueChange} />);

    await mouseDrag(screen.getByText('grip alpha'), 500);

    expect(onDragEnd).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ over: null }));
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it('ignores a drop onto an item that is no longer in the list', async () => {
    const onValueChange = vi.fn();
    const Shrinking = ({ values }: { values: string[] }) => (
      <Sortable value={values} getItemValue={(value) => value} onValueChange={onValueChange}>
        <SortableItem value="alpha">alpha</SortableItem>
        <SortableItem value="beta">beta</SortableItem>
      </Sortable>
    );
    const { rerender } = render(<Shrinking values={['alpha', 'beta']} />);

    item('alpha').focus();
    await press('[Space]');
    await press('[ArrowDown]');
    rerender(<Shrinking values={['beta']} />);
    await press('[Space]');

    expect(onValueChange).not.toHaveBeenCalled();
  });

  it('ignores dragging an item that is not part of the value', async () => {
    const onDragEnd = vi.fn();
    const onValueChange = vi.fn();
    render(
      <Wrapped ids={['stray', 'alpha']} onDragEnd={onDragEnd} onValueChange={onValueChange} />,
    );

    await mouseDrag(screen.getByText('grip stray'), 50);

    expect(onDragEnd).toHaveBeenCalledExactlyOnceWith(droppedOn('alpha'));
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it('shows a copy of the dragged item in the built-in overlay and takes plain overlay content', async () => {
    render(
      <Sortable value={['a', 'b']} getItemValue={(value) => value} onValueChange={() => {}}>
        <SortableItem value="a" className="row">
          A
        </SortableItem>
        <SortableItem value="b">B</SortableItem>
        <SortableOverlay>plain ghost</SortableOverlay>
      </Sortable>,
    );

    item('a').focus();
    await press('[Space]');

    expect(screen.getByText('plain ghost')).toBeInTheDocument();
    const copy = [...document.querySelectorAll('[data-value="a"]')].find((node) =>
      node.classList.contains('z-50'),
    );
    expect(copy).toHaveClass('row');
    await press('[Escape]');
  });

  it('gives the handle no grab cursor when cursor is off', () => {
    render(
      <Sortable value={['a']} getItemValue={(value) => value} onValueChange={() => {}}>
        <SortableItem value="a">
          <SortableItemHandle cursor={false}>grip</SortableItemHandle>
        </SortableItem>
      </Sortable>,
    );

    expect(screen.getByText('grip').className).not.toContain('cursor-grab');
  });
});
