import { act, fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { nth, renderExample } from './examples-e3.fixtures';

// jsdom has no layout, so Embla cannot measure anything here. This stand-in keeps the slides the
// example renders and lets each test say how far the row can scroll.
const embla = vi.hoisted(() => {
  const state = {
    viewport: document.createElement('div'),
    canPrev: false,
    canNext: true,
    inView: [0, 1, 2, 3, 4],
    watchFocus: (_api: object, _event: FocusEvent): boolean => true,
  };
  const listeners = new Map<string, Set<(source: object) => void>>();
  const emit = (name: string): void => listeners.get(name)?.forEach((listener) => listener(api));
  const api = {
    rootNode: () => state.viewport,
    slideNodes: () => [...state.viewport.querySelectorAll('[data-slot="carousel-item"]')],
    scrollSnapList: () => [0, 0.5, 1],
    scrollTo: vi.fn<(index: number, jump: boolean) => void>(),
    scrollPrev: vi.fn<(jump: boolean) => void>(),
    scrollNext: vi.fn<(jump: boolean) => void>(),
    canScrollPrev: () => state.canPrev,
    canScrollNext: () => state.canNext,
    slidesInView: () => state.inView,
    on: (name: string, listener: (source: object) => void) => {
      listeners.set(name, (listeners.get(name) ?? new Set()).add(listener));
      return api;
    },
    off: (name: string, listener: (source: object) => void) => {
      listeners.get(name)?.delete(listener);
      return api;
    },
  };
  const ref = (node: HTMLDivElement | null): void => {
    if (node) state.viewport = node;
  };

  return { state, listeners, emit, api, ref };
});

vi.mock('embla-carousel-react', () => ({
  default: (options: { watchFocus?: (api: object, event: FocusEvent) => boolean }) => {
    if (options.watchFocus) embla.state.watchFocus = options.watchFocus;

    return [embla.ref, embla.api];
  },
}));

function row(): Element {
  const region = document.querySelector('[data-slot="carousel"]');
  if (!region) throw new Error('no carousel');

  return region;
}

/** A focus event aimed at `target`, as Embla's focus watcher receives it. */
function focusOn(target: Node): FocusEvent {
  const event = new FocusEvent('focus');
  Object.defineProperty(event, 'target', { value: target });

  return event;
}

/** A pointer event carrying what the row reads: the device, the buttons and the position. */
function pointer(type: string, x: number, pointerType = 'mouse', buttons = 0): void {
  const event = new MouseEvent(type, { bubbles: true, clientX: x, buttons });
  Object.defineProperty(event, 'pointerType', { value: pointerType });
  fireEvent(row(), event);
}

beforeEach(() => {
  embla.state.canPrev = false;
  embla.state.canNext = true;
  embla.state.inView = [0, 1, 2, 3, 4];
  embla.listeners.clear();
  embla.api.scrollTo.mockClear();
  embla.api.scrollPrev.mockClear();
  embla.api.scrollNext.mockClear();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('c-stepper-18 row', () => {
  it('fades only the edges that have more row past them', async () => {
    const view = await renderExample('c-stepper-18');
    expect(row()).toHaveAttribute('data-next', 'true');
    expect(row()).not.toHaveAttribute('data-prev');

    embla.state.canPrev = true;
    act(() => embla.emit('scroll'));
    expect(row()).toHaveAttribute('data-prev', 'true');
    act(() => embla.emit('reInit'));
    expect(row()).toHaveAttribute('data-prev', 'true');

    view.unmount();
    expect(embla.listeners.get('scroll')?.size).toBe(0);
  });

  it('brings a stage that is out of view into it, to the last snap at most', async () => {
    const user = userEvent.setup();
    embla.state.inView = [0];
    await renderExample('c-stepper-18');
    expect(embla.api.scrollTo).toHaveBeenLastCalledWith(2, false);

    await user.click(screen.getByRole('button', { name: 'Previous' }));
    await user.click(screen.getByRole('button', { name: 'Previous' }));
    await user.click(screen.getByRole('button', { name: 'Previous' }));
    expect(embla.api.scrollTo).toHaveBeenLastCalledWith(1, false);
  });

  it('scrolls a focused stage into view through Embla', async () => {
    await renderExample('c-stepper-18');
    const slide = nth(embla.api.slideNodes(), 4);
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element,
    ) {
      if (this === embla.state.viewport) return new DOMRect(0, 0, 100, 20);

      return this === slide ? new DOMRect(200, 0, 50, 20) : new DOMRect(10, 0, 50, 20);
    });
    embla.state.viewport.scrollLeft = 40;

    expect(embla.state.watchFocus(embla.api, focusOn(slide))).toBe(false);
    expect(embla.state.viewport.scrollLeft).toBe(0);
    expect(embla.api.scrollTo).toHaveBeenLastCalledWith(2, false);

    embla.api.scrollTo.mockClear();
    embla.state.watchFocus(embla.api, focusOn(nth(embla.api.slideNodes(), 0)));
    embla.state.watchFocus(embla.api, focusOn(document.createElement('p')));
    embla.state.watchFocus(embla.api, focusOn(document));
    expect(embla.api.scrollTo).not.toHaveBeenCalled();
  });

  it('steps the row while a mouse rests by a faded edge', async () => {
    embla.state.canPrev = true;
    await renderExample('c-stepper-18');
    vi.useFakeTimers();
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, 0, 400, 20),
    );

    pointer('pointermove', 390);
    expect(embla.api.scrollNext).toHaveBeenCalledTimes(1);
    // Resting on the same side does not restart the beat.
    pointer('pointermove', 395);
    act(() => vi.advanceTimersByTime(600));
    expect(embla.api.scrollNext).toHaveBeenCalledTimes(2);

    pointer('pointermove', 5);
    expect(embla.api.scrollPrev).toHaveBeenCalledTimes(1);

    // The row reaching its end stops the beat.
    embla.state.canPrev = false;
    act(() => vi.advanceTimersByTime(1800));
    expect(embla.api.scrollPrev).toHaveBeenCalledTimes(1);

    pointer('pointermove', 390);
    pointer('pointermove', 200);
    act(() => vi.advanceTimersByTime(1800));
    expect(embla.api.scrollNext).toHaveBeenCalledTimes(3);

    pointer('pointermove', 390, 'touch');
    pointer('pointermove', 390, 'mouse', 1);
    expect(embla.api.scrollNext).toHaveBeenCalledTimes(3);

    pointer('pointermove', 390);
    pointer('pointerout', 390);
    act(() => vi.advanceTimersByTime(1800));
    expect(embla.api.scrollNext).toHaveBeenCalledTimes(4);
  });

  it('does not step past an edge that has nothing more', async () => {
    embla.state.canNext = false;
    await renderExample('c-stepper-18');
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, 0, 400, 20),
    );

    pointer('pointermove', 390);
    pointer('pointermove', 5);

    expect(embla.api.scrollNext).not.toHaveBeenCalled();
    expect(embla.api.scrollPrev).not.toHaveBeenCalled();
  });
});
