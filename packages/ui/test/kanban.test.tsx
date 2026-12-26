import {
  Kanban,
  KanbanBoard,
  KanbanColumn,
  KanbanColumnContent,
  KanbanColumnHandle,
  KanbanItem,
  KanbanItemHandle,
  KanbanOverlay,
} from '@repo/ui/components/kanban';
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { renderToString } from 'react-dom/server';

type Columns = Record<string, string[]>;

const INITIAL: Columns = { todo: ['write', 'test'], done: ['plan'] };

type Props = Partial<React.ComponentProps<typeof Kanban<string>>> & {
  overlay?: boolean;
  initial?: Columns;
};

const Board = ({ onValueChange, overlay, initial = INITIAL, ...props }: Props) => {
  const [columns, setColumns] = useState<Columns>(initial);
  return (
    <Kanban
      {...props}
      value={columns}
      getItemValue={(item) => item}
      onValueChange={(next) => {
        setColumns(next);
        onValueChange?.(next);
      }}
    >
      <KanbanBoard>
        {Object.entries(columns).map(([name, items]) => (
          <KanbanColumn key={name} value={name}>
            <KanbanColumnHandle>move {name}</KanbanColumnHandle>
            <KanbanColumnContent value={name}>
              {items.map((item) => (
                <KanbanItem key={item} value={item}>
                  <KanbanItemHandle>{item}</KanbanItemHandle>
                </KanbanItem>
              ))}
            </KanbanColumnContent>
          </KanbanColumn>
        ))}
      </KanbanBoard>
      {overlay && (
        <KanbanOverlay>
          {({ value, variant }) => (
            <div>
              ghost {variant} {value}
            </div>
          )}
        </KanbanOverlay>
      )}
    </Kanban>
  );
};

const layoutOf = () =>
  Object.fromEntries(
    Array.from(document.querySelectorAll('[data-slot="kanban-column"]'), (column) => [
      column.getAttribute('data-value'),
      Array.from(column.querySelectorAll('[data-slot="kanban-item"]'), (node) =>
        node.getAttribute('data-value'),
      ),
    ]),
  );

const element = (selector: string) => {
  const node = document.querySelector<HTMLElement>(selector);
  if (!node) throw new Error(`no element ${selector}`);
  return node;
};

const indexInParent = (node: Element) =>
  node.parentElement ? Array.from(node.parentElement.children).indexOf(node) : 0;

// The keyboard sensor attaches its document listener on a timeout.
const tick = () => act(() => new Promise((resolve) => setTimeout(resolve, 20)));

const press = async (keys: string) => {
  await userEvent.keyboard(keys);
  await tick();
};

/** Presses the mouse on a node, then walks the pointer through the points. */
const mouseDrag = async (node: Element, ...points: [number, number][]) => {
  const box = node.getBoundingClientRect();
  fireEvent.mouseDown(node, { button: 0, clientX: box.x + 5, clientY: box.y + 5 });
  // The sensor uses the first move past its distance only to start the drag.
  fireEvent.mouseMove(document, { clientX: box.x + 20, clientY: box.y + 5 });
  await tick();
  for (const [clientX, clientY] of points) {
    fireEvent.mouseMove(document, { clientX, clientY });
    await tick();
  }
};

const drop = async () => {
  fireEvent.mouseUp(document);
  await tick();
};

const itemNode = (value: string) => element(`[data-slot="kanban-item"][data-value="${value}"]`);
const handle = (value: string) =>
  element(`[data-value="${value}"] [data-slot="kanban-item-handle"]`);

describe('Kanban', () => {
  beforeEach(() => {
    // jsdom has no layout: columns sit side by side, items stack inside them.
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element,
    ) {
      const column = this.closest('[data-slot="kanban-column"]');
      const x = column ? indexInParent(column) * 200 : 0;
      const item = this.closest('[data-slot="kanban-item"]');
      return item
        ? new DOMRect(x, 40 + indexInParent(item) * 50, 180, 40)
        : new DOMRect(x, 0, 180, 300);
    });
  });
  afterEach(() => vi.restoreAllMocks());

  it('renders every column with its own items', () => {
    render(<Board />);

    expect(layoutOf()).toEqual(INITIAL);
  });

  it('reorders items within a column from the keyboard and commits it', async () => {
    const onValueCommit = vi.fn();
    render(<Board onValueCommit={onValueCommit} />);

    element('[data-slot="kanban-item"][data-value="write"]').focus();
    await press('[Space]');
    await press('[ArrowDown]');
    await press('[Space]');

    expect(layoutOf()).toEqual({ todo: ['test', 'write'], done: ['plan'] });
    expect(onValueCommit).toHaveBeenCalledExactlyOnceWith(
      { todo: ['test', 'write'], done: ['plan'] },
      expect.objectContaining({
        kind: 'item',
        activeContainer: 'todo',
        activeIndex: 0,
        overIndex: 1,
      }),
    );
  });

  it('hands item moves to onMove and leaves the value alone', async () => {
    const onMove = vi.fn();
    const onValueChange = vi.fn();
    render(<Board onMove={onMove} onValueChange={onValueChange} />);

    element('[data-slot="kanban-item"][data-value="write"]').focus();
    await press('[Space]');
    await press('[ArrowDown]');
    await press('[Space]');

    expect(onMove).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        activeContainer: 'todo',
        activeIndex: 0,
        overContainer: 'todo',
        overIndex: 1,
      }),
    );
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it('names the dragged thing to the overlay, for items and for columns', async () => {
    render(<Board overlay />);

    element('[data-slot="kanban-item"][data-value="plan"]').focus();
    await press('[Space]');
    expect(screen.getByText('ghost item plan')).toBeInTheDocument();
    await press('[Escape]');

    screen.getByText('move todo').focus();
    await press('[Space]');
    expect(screen.getByText('ghost column todo')).toBeInTheDocument();
    await press('[Escape]');
  });

  it('reorders columns by their handle', async () => {
    const onValueCommit = vi.fn();
    const onValueChange = vi.fn();
    render(<Board onValueChange={onValueChange} onValueCommit={onValueCommit} />);

    screen.getByText('move todo').focus();
    await press('[Space]');
    await press('[ArrowRight]');
    await press('[Space]');

    expect(Object.keys(layoutOf())).toEqual(['done', 'todo']);
    expect(onValueCommit).toHaveBeenCalledExactlyOnceWith(
      { done: ['plan'], todo: ['write', 'test'] },
      expect.objectContaining({ kind: 'column', activeIndex: 0, overIndex: 1 }),
    );
  });

  it('throws a helpful error for column content naming an unknown column', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(() =>
      render(
        <Kanban value={INITIAL} getItemValue={(item) => item} onValueChange={() => {}}>
          <KanbanColumnContent value="later" />
        </Kanban>,
      ),
    ).toThrow('column "later" was not found in the Kanban value. Available columns: todo, done.');
  });

  it('gives an empty column its content without error', () => {
    render(
      <Kanban value={{ empty: [] }} getItemValue={(item: string) => item} onValueChange={() => {}}>
        <KanbanColumnContent value="empty">nothing here</KanbanColumnContent>
      </Kanban>,
    );

    expect(screen.getByText('nothing here')).toHaveAttribute('data-slot', 'kanban-column-content');
  });

  it('warns when an item id appears in two columns', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    render(
      <Kanban
        value={{ a: ['x'], b: ['x'] }}
        getItemValue={(item: string) => item}
        onValueChange={() => {}}
      >
        <span />
      </Kanban>,
    );

    expect(warn).toHaveBeenCalledWith(expect.stringContaining('Duplicate item id "x"'));
  });

  it('moves an item into another column with the mouse and commits the move once', async () => {
    const onValueCommit = vi.fn();
    const onDragStart = vi.fn();
    const onDragEnd = vi.fn();
    render(<Board onValueCommit={onValueCommit} onDragStart={onDragStart} onDragEnd={onDragEnd} />);

    await mouseDrag(handle('write'), [210, 45], [215, 46]);
    await drop();

    expect(layoutOf()).toEqual({ todo: ['test'], done: ['write', 'plan'] });
    expect(onDragStart).toHaveBeenCalledOnce();
    expect(onDragEnd).toHaveBeenCalledOnce();
    expect(onValueCommit).toHaveBeenCalledExactlyOnceWith(
      { todo: ['test'], done: ['write', 'plan'] },
      expect.objectContaining({
        kind: 'item',
        activeContainer: 'todo',
        activeIndex: 0,
        overContainer: 'done',
        overIndex: 0,
        previousValue: INITIAL,
      }),
    );
  });

  it("resolves a column's empty space to its nearest item, and appends to an empty column", async () => {
    render(<Board initial={{ todo: ['write', 'test'], done: ['plan'], later: [] }} />);

    await mouseDrag(handle('write'), [210, 280]);
    await drop();
    // It lands below the only item there, which is what the pointer is under.
    expect(layoutOf()).toEqual({ todo: ['test'], done: ['plan', 'write'], later: [] });

    await mouseDrag(handle('test'), [410, 100], [415, 105]);
    await drop();
    expect(layoutOf()).toEqual({ todo: [], done: ['plan', 'write'], later: ['test'] });
  });

  it('keeps the last target while the pointer is between columns', async () => {
    render(<Board />);

    await mouseDrag(handle('write'), [210, 45], [190, 45]);
    await drop();

    expect(layoutOf()).toEqual({ todo: ['test'], done: ['write', 'plan'] });
  });

  it('commits nothing when an item is released where it started, or over nothing', async () => {
    const onValueCommit = vi.fn();
    render(<Board onValueCommit={onValueCommit} />);

    await mouseDrag(handle('write'), [20, 60]);
    await drop();
    await mouseDrag(handle('write'), [2000, 2000]);
    await drop();

    expect(layoutOf()).toEqual(INITIAL);
    expect(onValueCommit).not.toHaveBeenCalled();
  });

  it('restores the starting layout on cancel when asked to', async () => {
    const onDragCancel = vi.fn();
    const onValueCommit = vi.fn();
    render(<Board restoreOnCancel onDragCancel={onDragCancel} onValueCommit={onValueCommit} />);

    await mouseDrag(handle('write'), [210, 45]);
    expect(layoutOf()).toEqual({ todo: ['test'], done: ['write', 'plan'] });
    await press('[Escape]');

    expect(layoutOf()).toEqual(INITIAL);
    expect(onDragCancel).toHaveBeenCalledOnce();
    expect(onValueCommit).not.toHaveBeenCalled();
  });

  it('commits the preview left visible by a cancel', async () => {
    const onValueCommit = vi.fn();
    render(<Board onValueCommit={onValueCommit} />);

    await mouseDrag(handle('write'), [210, 45]);
    await press('[Escape]');

    expect(layoutOf()).toEqual({ todo: ['test'], done: ['write', 'plan'] });
    expect(onValueCommit).toHaveBeenCalledExactlyOnceWith(
      { todo: ['test'], done: ['write', 'plan'] },
      expect.objectContaining({ kind: 'item', overContainer: 'done' }),
    );
  });

  it('leaves an item alone when it is moved up onto its own column', async () => {
    const onValueCommit = vi.fn();
    render(<Board onValueCommit={onValueCommit} />);

    itemNode('write').focus();
    await press('[Space]');
    await press('[ArrowUp]');
    await press('[Space]');

    expect(layoutOf()).toEqual(INITIAL);
    expect(onValueCommit).not.toHaveBeenCalled();
  });

  it('commits nothing when a column is dropped back in its place', async () => {
    const onValueCommit = vi.fn();
    render(<Board onValueCommit={onValueCommit} />);

    screen.getByText('move todo').focus();
    await press('[Space]');
    await press('[Space]');

    expect(Object.keys(layoutOf())).toEqual(['todo', 'done']);
    expect(onValueCommit).not.toHaveBeenCalled();
  });

  it('reports an onMove drop on another column as appending to it', async () => {
    const onMove = vi.fn();
    render(<Board onMove={onMove} initial={{ todo: ['write'], done: [] }} />);

    await mouseDrag(handle('write'), [210, 100]);
    await drop();

    expect(onMove).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ activeContainer: 'todo', overContainer: 'done', overIndex: 0 }),
    );
  });

  it('ignores a dragged item that the value does not hold', async () => {
    const onValueCommit = vi.fn();
    const onValueChange = vi.fn();
    const onMove = vi.fn();
    const stray = (
      <KanbanItem value="stray">
        <KanbanItemHandle>stray</KanbanItemHandle>
      </KanbanItem>
    );
    const common = { getItemValue: (value: string) => value, onValueChange, onValueCommit };
    const { rerender } = render(
      <Kanban {...common} value={INITIAL}>
        <KanbanBoard>
          <KanbanColumn value="done">
            <KanbanColumnContent value="done">{stray}</KanbanColumnContent>
          </KanbanColumn>
        </KanbanBoard>
      </Kanban>,
    );

    await mouseDrag(handle('stray'), [30, 60]);
    await drop();
    rerender(
      <Kanban {...common} value={INITIAL} onMove={onMove}>
        <KanbanBoard>
          <KanbanColumn value="done">
            <KanbanColumnContent value="done">{stray}</KanbanColumnContent>
          </KanbanColumn>
        </KanbanBoard>
      </Kanban>,
    );
    await mouseDrag(handle('stray'), [30, 60]);
    await drop();

    expect(onValueChange).not.toHaveBeenCalled();
    expect(onValueCommit).not.toHaveBeenCalled();
    expect(onMove).not.toHaveBeenCalled();
  });

  it('commits an item that the value gains in the middle of its drag', async () => {
    const onValueCommit = vi.fn();
    const board = (value: Columns) => (
      <Kanban
        value={value}
        getItemValue={(entry: string) => entry}
        onValueChange={() => {}}
        onValueCommit={onValueCommit}
      >
        <KanbanItem value="new">
          <KanbanItemHandle>new</KanbanItemHandle>
        </KanbanItem>
      </Kanban>
    );
    const { rerender } = render(board({ todo: [] }));

    await mouseDrag(handle('new'), [2000, 2000]);
    rerender(board({ todo: ['new'] }));
    await drop();

    expect(onValueCommit).toHaveBeenCalledExactlyOnceWith(
      { todo: ['new'] },
      expect.objectContaining({ activeContainer: 'todo', activeIndex: -1, overIndex: 0 }),
    );
  });

  it('commits nothing for a commit handler that arrives during a drag', async () => {
    const onValueCommit = vi.fn();
    const { rerender } = render(<Board />);

    await mouseDrag(handle('write'), [210, 45]);
    rerender(<Board onValueCommit={onValueCommit} />);
    await drop();

    expect(onValueCommit).not.toHaveBeenCalled();
  });

  it('commits nothing when the dragged column leaves the value before a cancel', async () => {
    const onValueCommit = vi.fn();
    const board = (value: Columns) => (
      <Kanban
        value={value}
        getItemValue={(entry: string) => entry}
        onValueChange={() => {}}
        onValueCommit={onValueCommit}
      >
        <KanbanColumn value="todo">
          <KanbanColumnHandle>move todo</KanbanColumnHandle>
        </KanbanColumn>
      </Kanban>
    );
    const { rerender } = render(board(INITIAL));
    screen.getByText('move todo').focus();
    await press('[Space]');

    rerender(board({ done: ['plan'] }));
    await press('[Escape]');

    expect(onValueCommit).not.toHaveBeenCalled();
  });

  it('shows static children in the overlay while something is dragged', async () => {
    render(
      <Kanban value={INITIAL} getItemValue={(entry: string) => entry} onValueChange={() => {}}>
        <KanbanItem value="write">
          <KanbanItemHandle cursor={false}>write</KanbanItemHandle>
        </KanbanItem>
        <KanbanOverlay>
          <KanbanColumn value="ghost">
            <KanbanColumnHandle cursor={false}>ghost handle</KanbanColumnHandle>
            <KanbanItem value="ghost-item">ghost body</KanbanItem>
          </KanbanColumn>
        </KanbanOverlay>
      </Kanban>,
    );
    expect(screen.queryByText('ghost body')).not.toBeInTheDocument();

    itemNode('write').focus();
    await press('[Space]');

    expect(screen.getByText('ghost handle')).toHaveAttribute('data-dragging', 'true');
    expect(screen.getByText('ghost body')).toHaveAttribute('data-value', 'ghost-item');
    await press('[Escape]');
  });

  it('does not pick up a disabled item from the keyboard', async () => {
    const onDragStart = vi.fn();
    render(
      <Kanban
        value={INITIAL}
        getItemValue={(entry: string) => entry}
        onValueChange={() => {}}
        onDragStart={onDragStart}
      >
        <KanbanColumn value="todo" disabled>
          <KanbanItem value="write" disabled>
            write
          </KanbanItem>
        </KanbanColumn>
      </Kanban>,
    );

    itemNode('write').focus();
    await press('[Space]');

    expect(onDragStart).not.toHaveBeenCalled();
    expect(itemNode('write')).toHaveAttribute('data-disabled', 'true');
  });

  it('skips the duplicate id check in production', () => {
    vi.stubEnv('NODE_ENV', 'production');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    render(<Board initial={{ a: ['x'], b: ['x'] }} />);

    expect(warn).not.toHaveBeenCalled();
    vi.unstubAllEnvs();
  });

  it('leaves the overlay out of server rendered markup', () => {
    const html = renderToString(
      <Kanban value={INITIAL} getItemValue={(entry: string) => entry} onValueChange={() => {}}>
        <KanbanOverlay>ghost</KanbanOverlay>
      </Kanban>,
    );

    expect(html).toContain('data-slot="kanban"');
    expect(html).not.toContain('ghost');
  });

  it('reports a release over nothing for a press that never met a drop target', async () => {
    const onDragEnd = vi.fn();
    const onValueCommit = vi.fn();
    render(<Board onDragEnd={onDragEnd} onValueCommit={onValueCommit} />);

    // The pointer starts and stays outside every column, and carries the item away with it.
    fireEvent.mouseDown(handle('write'), { button: 0, clientX: 2000, clientY: 2000 });
    fireEvent.mouseMove(document, { clientX: 2020, clientY: 2000 });
    await tick();
    fireEvent.mouseMove(document, { clientX: 4000, clientY: 4000 });
    await tick();
    await drop();

    expect(onDragEnd).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ over: null }));
    expect(onValueCommit).not.toHaveBeenCalled();
    expect(layoutOf()).toEqual(INITIAL);
  });

  it('has no items to give column content rendered outside a board', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(() => render(<KanbanColumnContent value="todo" />)).toThrow(
      'Available columns: (none).',
    );
  });

  const columnsOnly = (value: Columns, onValueChange: () => void, onValueCommit: () => void) => (
    <Kanban
      value={value}
      getItemValue={(entry: string) => entry}
      onValueChange={onValueChange}
      onValueCommit={onValueCommit}
    >
      <KanbanBoard>
        {Object.keys(value).map((name) => (
          <KanbanColumn key={name} value={name}>
            <KanbanColumnHandle>move {name}</KanbanColumnHandle>
          </KanbanColumn>
        ))}
      </KanbanBoard>
    </Kanban>
  );

  it('commits nothing when the value moved under the drag and the column ends where it began', async () => {
    const onValueChange = vi.fn();
    const onValueCommit = vi.fn();
    const { rerender } = render(columnsOnly({ todo: [], done: [] }, onValueChange, onValueCommit));
    await mouseDrag(screen.getByText('move todo'), [20, 8]);

    rerender(columnsOnly({ done: [], todo: [] }, onValueChange, onValueCommit));
    fireEvent.mouseMove(document, { clientX: 20, clientY: 10 });
    await tick();
    await drop();

    expect(onValueChange).toHaveBeenCalledExactlyOnceWith({ todo: [], done: [] });
    expect(onValueCommit).not.toHaveBeenCalled();
  });

  it('leaves the other columns alone when the dragged one leaves the value', async () => {
    const onValueChange = vi.fn();
    const onValueCommit = vi.fn();
    const { rerender } = render(
      columnsOnly({ todo: [], done: [], later: [] }, onValueChange, onValueCommit),
    );
    await mouseDrag(screen.getByText('move todo'), [20, 8]);

    rerender(columnsOnly({ done: [], later: [] }, onValueChange, onValueCommit));
    fireEvent.mouseMove(document, { clientX: 20, clientY: 10 });
    await tick();
    await drop();

    expect(onValueChange).not.toHaveBeenCalled();
    expect(onValueCommit).not.toHaveBeenCalled();
  });

  it('lets keys pressed in a control inside an item pass by', async () => {
    const onDragStart = vi.fn();
    render(
      <Kanban
        value={INITIAL}
        getItemValue={(entry: string) => entry}
        onValueChange={() => {}}
        onDragStart={onDragStart}
      >
        <KanbanItem value="write">
          <input aria-label="title" />
        </KanbanItem>
      </Kanban>,
    );

    screen.getByLabelText('title').focus();
    await press('[Space]');

    expect(onDragStart).not.toHaveBeenCalled();
    expect(screen.getByLabelText('title')).toHaveValue(' ');
  });

  it('reorders columns with no commit handler, or one that arrives during the drag', async () => {
    const onValueCommit = vi.fn();
    const { rerender } = render(<Board />);
    screen.getByText('move todo').focus();
    await press('[Space]');
    await press('[ArrowRight]');
    await press('[Space]');
    expect(Object.keys(layoutOf())).toEqual(['done', 'todo']);

    screen.getByText('move todo').focus();
    await press('[Space]');
    rerender(<Board onValueCommit={onValueCommit} />);
    await press('[ArrowLeft]');
    await press('[Space]');

    expect(Object.keys(layoutOf())).toEqual(['todo', 'done']);
    expect(onValueCommit).not.toHaveBeenCalled();
  });
});
