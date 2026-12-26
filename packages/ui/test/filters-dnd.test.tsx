import {
  cancelActiveFilterDrags,
  isFilterDropNoop,
  resolveFilterDrop,
  useFilterRowDrag,
  wasRecentFilterDrag,
  FILTER_DND_ACTIVATION,
  type FilterDropBox,
  type FilterDropDetails,
  type FilterRowDragOptions,
} from '@repo/ui/components/filters/filters-dnd';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { useRef } from 'react';

const box = (top: number, parentId: string, index: number, depth = 0): FilterDropBox => ({
  top,
  bottom: top + 20,
  left: 0,
  right: 100,
  parentId,
  index,
  depth,
});

describe('drop resolution', () => {
  const rows = [box(0, 'root', 0), box(30, 'root', 1), box(30, 'g', 0, 1), box(30, 'x', 0, 0)];

  it('prefers the deepest zone, then the deepest row and its half', () => {
    const zones = [box(0, 'a', 0), box(0, 'b', 0, 2), box(0, 'c', 0, 1), box(200, 'd', 0)];

    expect(resolveFilterDrop(zones, rows, 5, 5)).toMatchObject({
      edge: null,
      target: { parentId: 'b' },
    });
    expect(resolveFilterDrop([], rows, 5, 35)).toMatchObject({
      edge: 'before',
      target: { parentId: 'g', index: 0 },
    });
    expect(resolveFilterDrop([], rows, 5, 45)).toMatchObject({
      edge: 'after',
      target: { parentId: 'g', index: 1 },
    });
    expect(resolveFilterDrop([], rows, 5, 500)).toBeNull();
    expect(resolveFilterDrop([], rows, 500, 5)).toBeNull();
    expect(resolveFilterDrop([], rows, -1, 5)).toBeNull();
    expect(resolveFilterDrop([], rows, 5, -50)).toBeNull();
    expect(resolveFilterDrop([], rows, 5, -3)).not.toBeNull();
    expect(resolveFilterDrop([], rows, 5, -3, 0)).toBeNull();
  });

  it('calls a drop into its own slot a no-op, except for a copy', () => {
    const at = (parentId: string, index: number) => ({
      target: box(0, parentId, index),
      edge: null,
    });
    const origin = { parentId: 'root', index: 1 };

    expect(isFilterDropNoop(at('root', 1), origin, false)).toBe(true);
    expect(isFilterDropNoop(at('root', 2), origin, false)).toBe(true);
    expect(isFilterDropNoop(at('root', 0), origin, false)).toBe(false);
    expect(isFilterDropNoop(at('g', 1), origin, false)).toBe(false);
    expect(isFilterDropNoop(at('root', 1), origin, true)).toBe(false);
    expect(isFilterDropNoop(null, origin, false)).toBe(false);
    expect(isFilterDropNoop(at('root', 1), null, false)).toBe(false);
  });
});

/* A panel laid out by hand: jsdom measures nothing. Rows are 20px tall. */
const tops: Record<string, number> = {
  a: 0,
  b: 40,
  group: 80,
  child: 110,
  zone: 140,
  bare: 170,
  blank: 200,
  loner: 260,
};

interface PanelProps {
  options: Partial<FilterRowDragOptions>;
}

const Panel = ({ options }: PanelProps) => {
  const ref = useRef<HTMLDivElement>(null);
  const drag = useFilterRowDrag({
    root: () => ref.current,
    onDrop: () => {},
    ...options,
  });
  return (
    <div data-testid="scroller">
      <div ref={ref} data-testid="panel">
        <div data-slot="filter-row" data-testid="a" data-parent-id="root" data-index="0">
          <button id="grip" data-node-id="a" data-filter-cell="drag" {...drag('a')}>
            drag a
          </button>
        </div>
        <div data-slot="filter-row" data-testid="b" data-parent-id="root" data-index="1">
          <button {...drag('b')}>drag b</button>
        </div>
        <div data-slot="filter-group">
          <div data-slot="filter-row" data-testid="group" data-parent-id="root" data-index="2">
            <button {...drag('g')}>drag g</button>
            <div data-slot="filter-row" data-testid="child" data-parent-id="g" data-index="0" />
            <div data-testid="zone" data-drop-parent="g" data-drop-index="1" />
          </div>
        </div>
        <div data-slot="filter-row" data-testid="loner" data-parent-id="h">
          <button {...drag('h')}>drag h</button>
        </div>
        <div data-testid="bare" data-drop-parent="far" />
        <div data-testid="blank" data-drop-parent="" />
        <div data-slot="filter-row">
          <button {...drag('orphan')}>drag orphan</button>
        </div>
      </div>
      <button {...drag('loose')}>drag loose</button>
    </div>
  );
};

const rectAt = (top: number, width = 100, height = 20) => new DOMRect(0, top, width, height);

const layout = (size = { width: 100, height: 20 }) => {
  for (const [id, top] of Object.entries(tops)) {
    screen.getByTestId(id).getBoundingClientRect = () => rectAt(top, size.width, size.height);
  }
};

const setup = (options: Partial<FilterRowDragOptions> = {}) => {
  const onDrop = vi.fn<(nodeId: string, details: FilterDropDetails) => void>();
  const view = render(<Panel options={{ onDrop, ...options }} />);
  layout();
  return { ...view, onDrop };
};

const mouse = { pointerId: 1, pointerType: 'mouse', button: 0 };

const press = (name: string, y: number, extra: object = {}) =>
  fireEvent.pointerDown(screen.getByRole('button', { name }), {
    ...mouse,
    clientX: 10,
    clientY: y,
    ...extra,
  });

const move = (y: number, extra: object = {}) =>
  fireEvent.pointerMove(window, { ...mouse, clientX: 10, clientY: y, ...extra });

const release = (extra: object = {}) => fireEvent.pointerUp(window, { ...mouse, ...extra });

const carry = () => document.querySelector<HTMLElement>('[data-slot="filters-drag-carry"]');
const badge = () => document.querySelector<HTMLElement>('[data-slot="filters-drag-copy"]');
// The carried copy repeats the test ids, so look inside the panel only.
const row = (id: string) => within(screen.getByTestId('panel')).getByTestId(id);

beforeEach(() => {
  // A drag arms a one-off click swallower; spend any left by the test before.
  fireEvent.click(document.body);
  vi.useFakeTimers();
});
afterEach(() => {
  cancelActiveFilterDrags();
  vi.useRealTimers();
});

describe('row dragging', () => {
  it('starts only after the pointer travels and drops beside a row', () => {
    const { onDrop } = setup();
    press('drag a', 5);
    move(7);
    expect(carry()).toBeNull();

    move(55);
    expect(row('a')).toHaveAttribute('data-dragging');
    expect(row('b')).toHaveAttribute('data-drop-edge', 'after');
    expect(document.body.style.cursor).toBe('grabbing');
    expect(carry()?.style.transform).toBe('translate3d(0px, 50px, 0px)');
    release();

    expect(onDrop).toHaveBeenCalledWith('a', { parentId: 'root', index: 2, copy: false });
    expect(carry()).toBeNull();
    expect(row('a')).not.toHaveAttribute('data-dragging');
    expect(row('b')).not.toHaveAttribute('data-drop-edge');
    expect(document.body.style.cursor).toBe('');
  });

  it('carries a sanitised copy of the row', () => {
    setup();
    press('drag a', 5);
    move(55);

    const ghost = carry();
    expect(ghost).toHaveAttribute('aria-hidden', 'true');
    expect(ghost?.querySelector('[id], [data-node-id], [data-filter-cell]')).toBeNull();
    expect(ghost?.querySelector('[data-slot="filter-row"]')).toBeNull();
    expect(ghost?.querySelector('button')).toHaveAttribute('tabindex', '-1');
    expect(ghost?.querySelector('div')).toHaveStyle({ width: '100px', height: '20px' });
    expect(badge()?.hidden).toBe(true);
  });

  it('sizes nothing when the row measures zero and survives a zero pixel ratio', () => {
    setup();
    layout({ width: 0, height: 0 });
    vi.stubGlobal('devicePixelRatio', 0);
    press('drag a', 5);
    move(55);

    expect(carry()?.querySelector('div')?.getAttribute('style')).toBeNull();
    vi.stubGlobal('devicePixelRatio', 1);
  });

  it('drops into a zone and marks its group', () => {
    const { onDrop } = setup();
    press('drag a', 5);
    move(150);

    expect(row('zone')).toHaveAttribute('data-drop-into');
    expect(row('group').parentElement).toHaveAttribute('data-drop-into');
    move(175);
    expect(row('zone')).not.toHaveAttribute('data-drop-into');
    expect(row('bare')).toHaveAttribute('data-drop-into');
    release();

    expect(onDrop).toHaveBeenCalledWith('a', { parentId: 'far', index: 0, copy: false });
  });

  it('refuses a drop into its own subtree and over nothing', () => {
    const { onDrop } = setup();
    press('drag g', 85);
    move(96);
    // The child is inside the dragged group, so the group's own slot answers.
    expect(row('group')).toHaveAttribute('data-drop-noop');
    move(400);
    expect(document.body.style.cursor).toBe('no-drop');
    expect(carry()).toHaveAttribute('data-drop-invalid');
    expect(row('group')).not.toHaveAttribute('data-drop-noop');
    release();

    expect(onDrop).not.toHaveBeenCalled();
  });

  it('copies with Alt, from the keyboard or the pointer', () => {
    const { onDrop } = setup();
    press('drag a', 5);
    move(8);
    fireEvent.keyDown(window, { key: 'Alt' });
    fireEvent.keyUp(window, { key: 'Alt' });
    move(12);
    expect(badge()?.hidden).toBe(true);
    fireEvent.keyDown(window, { key: 'Alt' });
    expect(badge()?.hidden).toBe(false);
    expect(document.body.style.cursor).toBe('copy');
    fireEvent.keyUp(window, { key: 'x' });
    fireEvent.keyDown(window, { key: 'x' });
    fireEvent.keyUp(window, { key: 'Alt' });
    expect(badge()?.hidden).toBe(true);
    move(12, { altKey: true });
    release();

    expect(onDrop).toHaveBeenCalledWith('a', { parentId: 'root', index: 1, copy: true });
  });

  it('notes Alt pressed before the pointer has moved', () => {
    setup();
    press('drag a', 5);
    fireEvent.keyDown(window, { key: 'Alt' });

    expect(carry()).toBeNull();
    move(55, { altKey: true });
    expect(badge()?.hidden).toBe(false);
  });

  it('starts as a copy when Alt is already held', () => {
    const { onDrop } = setup();
    press('drag b', 45, { altKey: true });
    move(5, { altKey: true });

    expect(badge()?.hidden).toBe(false);
    release();

    expect(onDrop).toHaveBeenCalledWith('b', { parentId: 'root', index: 0, copy: true });
  });

  it('reads a row without an index as the first of its list', () => {
    const { onDrop } = setup();
    press('drag h', 265);
    move(275);

    // Just after itself, which only index 0 makes a no-op.
    expect(row('loner')).toHaveAttribute('data-drop-noop');
    release();

    expect(onDrop).not.toHaveBeenCalled();
  });

  it('gives a row without a parent no origin to be a no-op against', () => {
    const { onDrop } = setup();
    press('drag orphan', 225);
    move(5);
    release();

    expect(onDrop).toHaveBeenCalledWith('orphan', { parentId: 'root', index: 0, copy: false });
  });

  it('ignores other buttons, a disabled hook and a handle outside any row', () => {
    const { unmount } = setup();
    press('drag a', 5, { button: 2 });
    press('drag loose', 5);
    move(55);
    expect(carry()).toBeNull();
    unmount();

    setup({ disabled: true });
    press('drag a', 5);
    move(55);
    expect(carry()).toBeNull();
  });

  it('does nothing when the panel is not there', () => {
    setup({ root: () => null });
    press('drag a', 5);
    move(55);

    expect(carry()).toBeNull();
  });

  it('ignores a second pointer', () => {
    const { onDrop } = setup();
    press('drag a', 5);
    move(55, { pointerId: 2 });
    expect(carry()).toBeNull();
    move(55);
    release({ pointerId: 2 });
    fireEvent.pointerCancel(window, { ...mouse, pointerId: 2 });
    expect(carry()).not.toBeNull();

    fireEvent.pointerCancel(window, mouse);
    release();

    expect(carry()).toBeNull();
    expect(onDrop).not.toHaveBeenCalled();
  });

  it('leaves a press that never moved as a click', () => {
    const { onDrop } = setup();
    const onClick = vi.fn();
    screen.getByRole('button', { name: 'drag a' }).addEventListener('click', onClick);
    press('drag a', 5);
    release();
    fireEvent.click(screen.getByRole('button', { name: 'drag a' }));

    expect(onClick).toHaveBeenCalled();
    expect(onDrop).not.toHaveBeenCalled();
  });

  it('swallows only the click that trails a drag', () => {
    setup();
    const onClick = vi.fn();
    const target = screen.getByRole('button', { name: 'drag a' });
    target.addEventListener('click', onClick);

    press('drag a', 5);
    move(55);
    release();
    expect(wasRecentFilterDrag()).toBe(true);
    fireEvent.click(target);
    expect(onClick).not.toHaveBeenCalled();

    press('drag a', 5);
    move(55);
    release();
    act(() => vi.advanceTimersByTime(300));
    fireEvent.click(target);

    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['Escape', () => fireEvent.keyDown(window, { key: 'Escape' })],
    ['a window blur', () => fireEvent.blur(window)],
    ['the panel unmounting', () => cancelActiveFilterDrags()],
  ])('cancels on %s without dropping', (_why, cancel) => {
    const { onDrop } = setup();
    press('drag a', 5);
    move(55);

    act(() => void cancel());
    release();

    expect(carry()).toBeNull();
    expect(onDrop).not.toHaveBeenCalled();
  });

  it('keeps a press alive through Escape until it is a drag', () => {
    const { onDrop } = setup();
    press('drag a', 5);
    fireEvent.keyDown(window, { key: 'Escape' });
    move(55);
    release();

    expect(onDrop).toHaveBeenCalled();
  });

  it('cancels when its panel unmounts', () => {
    const { unmount } = setup();
    press('drag a', 5);
    move(55);

    unmount();

    expect(carry()).toBeNull();
  });
});

describe('touch dragging', () => {
  const touch = { pointerType: 'touch' };

  it('starts after a long press, where the finger rests', () => {
    const { onDrop } = setup();
    press('drag a', 5, touch);
    move(8, touch);
    expect(carry()).toBeNull();

    act(() => vi.advanceTimersByTime(FILTER_DND_ACTIVATION.touchDelayMs));
    expect(carry()).not.toBeNull();
    move(55, touch);
    release(touch);

    expect(onDrop).toHaveBeenCalled();
  });

  it('starts a long press that never moved', () => {
    setup();
    press('drag a', 5, touch);

    act(() => vi.advanceTimersByTime(FILTER_DND_ACTIVATION.touchDelayMs));

    expect(carry()).not.toBeNull();
  });

  it('leaves a swipe as a scroll', () => {
    setup();
    press('drag a', 5, touch);
    move(40, touch);

    act(() => vi.advanceTimersByTime(FILTER_DND_ACTIVATION.touchDelayMs));

    expect(carry()).toBeNull();
  });

  it('activates once even if the timer fires after travel', () => {
    setup();
    press('drag a', 5, { pointerType: 'mouse' });
    move(55);
    move(60);

    expect(document.querySelectorAll('[data-slot="filters-drag-carry"]')).toHaveLength(1);
  });
});

describe('dragging inside a scroller', () => {
  /** A 100px window over 300px of rows, clamped the way a browser clamps. */
  const scrollable = () => {
    const scroller = screen.getByTestId('scroller');
    scroller.style.overflowY = 'auto';
    let top = 0;
    Object.defineProperties(scroller, {
      scrollHeight: { value: 300 },
      clientHeight: { value: 100 },
      scrollTop: {
        get: () => top,
        set: (next: number) => {
          top = Math.max(0, Math.min(200, next));
        },
      },
    });
    scroller.getBoundingClientRect = () => rectAt(0, 100, 100);
    return scroller;
  };
  const frame = () => act(() => vi.advanceTimersToNextFrame());

  it('scrolls near an edge until the extent stops it', () => {
    setup();
    const scroller = scrollable();
    press('drag a', 50);
    move(95);
    frame();
    frame();
    expect(scroller.scrollTop).toBeGreaterThan(0);

    for (let step = 0; step < 40; step += 1) frame();
    expect(scroller.scrollTop).toBe(200);
    move(5);
    frame();
    expect(scroller.scrollTop).toBeLessThan(200);
    move(50);
    const settled = scroller.scrollTop;
    frame();

    expect(scroller.scrollTop).toBe(settled);
  });

  it('stops a running scroll when the row is released', () => {
    setup();
    const scroller = scrollable();
    press('drag a', 50);
    move(95);
    frame();

    release();
    const settled = scroller.scrollTop;
    frame();

    expect(scroller.scrollTop).toBe(settled);
  });

  it('stays put outside the panel', () => {
    setup();
    const scroller = scrollable();
    press('drag a', 50);
    move(500);
    move(-20);
    frame();

    expect(scroller.scrollTop).toBe(0);
  });

  it('re-reads the drop when the user scrolls under a still pointer', () => {
    setup();
    const scroller = scrollable();
    press('drag a', 50);
    fireEvent.scroll(scroller);
    move(55);
    expect(row('b')).toHaveAttribute('data-drop-edge', 'after');

    scroller.scrollTop = 100;
    fireEvent.scroll(scroller);

    expect(row('b')).not.toHaveAttribute('data-drop-edge');
    expect(row('zone')).toHaveAttribute('data-drop-into');
  });

  it('ignores a scroll before the pointer has moved', () => {
    setup();
    const scroller = scrollable();
    press('drag a', 5, { pointerType: 'touch' });
    act(() => vi.advanceTimersByTime(FILTER_DND_ACTIVATION.touchDelayMs));

    fireEvent.scroll(scroller);

    expect(row('a')).toHaveAttribute('data-dragging');
    cancelActiveFilterDrags();
  });
});
