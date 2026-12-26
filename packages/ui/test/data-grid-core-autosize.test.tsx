import { act } from '@testing-library/react';

import {
  COLUMNS,
  renderGrid,
  stubLayout,
  type Columns,
  type GridProps,
} from './data-grid-core.fixtures';

const column = (
  id: string,
  extra: { minSize?: number; maxSize?: number } = {},
): Columns[number] => ({
  id,
  header: id,
  accessorFn: () => id,
  meta: { autoSize: true },
  ...extra,
});

// Three columns of 150 make a table 450 wide; the first one absorbs free space.
const SIZED: Columns = [column('a'), ...COLUMNS.slice(1)];

const mount = (width: number, props: GridProps = {}) => {
  const layout = stubLayout(width);
  const grid = renderGrid({
    columns: SIZED,
    tableLayout: { columnsResizable: true },
    ...props,
  });
  const sizes = () => grid.table().state.columnSizing;
  const controller = () => {
    const { autoSize } = grid.context();
    if (!autoSize) throw new Error('no controller');
    return autoSize;
  };
  return { ...layout, grid, sizes, controller };
};

const wait = (ms = 200) => act(() => vi.advanceTimersByTime(ms));

describe('meta.autoSize', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('absorbs the free space, then follows the container', async () => {
    const { sizes, resize } = mount(550);
    expect(sizes()).toEqual({ a: 250 });

    await resize(750);
    await wait();
    expect(sizes()).toEqual({ a: 450 });

    await resize(300);
    await wait();
    // No minimum of its own: it stops at the width it started with.
    expect(sizes()).toEqual({ a: 150 });
  });

  it('commits a streaming resize once at the start and once when it settles', async () => {
    const { sizes, resize } = mount(550);
    // The mount's own trailing commit fires first; this is a quiet period after it.
    await wait();
    await wait();

    await resize(650);
    expect(sizes()).toEqual({ a: 350 });
    await resize(700);
    await resize(800);
    expect(sizes()).toEqual({ a: 350 });
    await wait();
    expect(sizes()).toEqual({ a: 500 });
  });

  it('shrinks to a minimum size the column set', async () => {
    const { sizes, resize } = mount(550, {
      columns: [column('a', { minSize: 60 }), ...SIZED.slice(1)],
    });

    await resize(100);
    await wait();

    expect(sizes()).toEqual({ a: 60 });
  });

  it('shrinks to a default minimum size the consumer set', async () => {
    const { sizes, resize } = mount(550, { options: { defaultColumn: { minSize: 70 } } });

    await resize(100);
    await wait();

    expect(sizes()).toEqual({ a: 70 });
  });

  it('keeps its starting width as the floor when the minimum is explicitly unset', async () => {
    const { sizes, resize } = mount(550, {
      columns: [column('a', { minSize: undefined }), ...SIZED.slice(1)],
      options: { defaultColumn: { minSize: 70 } },
    });

    await resize(100);
    await wait();

    expect(sizes()).toEqual({ a: 150 });
  });

  it('previews the reflow without committing, capped at the maximum size', () => {
    const { sizes, controller } = mount(550, {
      columns: [column('a', { maxSize: 260 }), ...SIZED.slice(1)],
    });

    expect(controller().preview(500)).toEqual({ columnId: 'a', current: 250, size: 260 });
    expect(sizes()).toEqual({ a: 250 });
  });

  it('previews without a cap when the maximum size is unset', () => {
    const { controller } = mount(550, {
      columns: [column('a', { maxSize: undefined }), ...SIZED.slice(1)],
    });

    expect(controller().preview(500)).toEqual({ columnId: 'a', current: 250, size: 750 });
  });

  it('ignores changes under a pixel', async () => {
    const { sizes, controller } = mount(550);
    await wait();

    act(() => {
      expect(controller().apply(0.5)).toBe(false);
    });

    expect(sizes()).toEqual({ a: 250 });
  });

  it('keeps reflowing a width the caller adopts, and stands down for any other', () => {
    const { grid, controller } = mount(550);

    act(() => controller().adopt('team', 999));
    expect(controller().preview(0)).toEqual({ columnId: 'a', current: 250, size: 250 });

    act(() => {
      controller().adopt('a', 300);
      grid.table().setColumnSizing({ a: 300 });
    });
    expect(controller().preview(0)).toEqual(expect.objectContaining({ current: 300 }));
  });

  it('leaves a width the user dragged alone until it is reset', async () => {
    const { grid, sizes, resize, controller } = mount(550);
    await resize(650);
    act(() => grid.table().setColumnSizing({ a: 180 }));
    await wait();

    expect(controller().preview(100)).toBeNull();
    await resize(900);
    await wait();
    expect(sizes()).toEqual({ a: 180 });

    act(() => grid.table().resetColumnSizing());
    await wait();
    // 900 wide, 450 taken: the column fills again.
    expect(sizes()).toEqual({ a: 600 });
  });

  it('does not overwrite a width that was set before it first measured', () => {
    const { sizes } = mount(550, { options: { initialState: { columnSizing: { a: 120 } } } });

    expect(sizes()).toEqual({ a: 120 });
  });

  it('does nothing without an autoSize column or without free space', () => {
    const plain = mount(900, { columns: COLUMNS });
    expect(plain.sizes()).toEqual({});
    plain.grid.unmount();

    const crowded = mount(300);
    expect(crowded.sizes()).toEqual({});
    expect(crowded.controller().preview(100)).toBeNull();
  });

  it('hands its growth back when another column takes over', async () => {
    const { grid, sizes } = mount(550, { columns: [column('a'), column('b'), ...SIZED.slice(2)] });
    expect(sizes()).toEqual({ a: 250 });

    act(() => grid.table().getColumn('a')?.toggleVisibility(false));
    await wait();

    expect(sizes()).toEqual({ a: 150, b: expect.any(Number) });
  });

  it('keeps a width the user gave the old column when another takes over', async () => {
    const { grid, sizes } = mount(550, { columns: [column('a'), column('b'), ...SIZED.slice(2)] });

    act(() => {
      grid.table().setColumnSizing({ a: 200 });
      grid.table().getColumn('a')?.toggleVisibility(false);
    });
    await wait();

    expect(sizes().a).toBe(200);
  });

  it('has nothing to preview once its column is hidden', () => {
    const { grid, controller } = mount(550);

    act(() => grid.table().getColumn('a')?.toggleVisibility(false));

    expect(controller().preview(100)).toBeNull();
  });
});
