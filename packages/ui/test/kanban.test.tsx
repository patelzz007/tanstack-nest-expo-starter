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
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';

type Columns = Record<string, string[]>;

const INITIAL: Columns = { todo: ['write', 'test'], done: ['plan'] };

type Props = Partial<React.ComponentProps<typeof Kanban<string>>> & { overlay?: boolean };

const Board = ({ onValueChange, overlay, ...props }: Props) => {
  const [columns, setColumns] = useState<Columns>(INITIAL);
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
const press = async (keys: string) => {
  await userEvent.keyboard(keys);
  await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
};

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
});
