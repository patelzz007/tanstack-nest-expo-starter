import { DirectionProvider, useDirection } from '@base-ui/react/direction-provider';
import {
  DataGrid,
  dataGridFeatures,
  type DataGridFeatures,
} from '@repo/ui/components/data-grid/data-grid';
import {
  DataGridScrollArea,
  getStickyFooterHeight,
} from '@repo/ui/components/data-grid/data-grid-scroll-area';
import { DataGridTable } from '@repo/ui/components/data-grid/data-grid-table';
import { useTable } from '@tanstack/react-table';
import { act, fireEvent, render } from '@testing-library/react';
import type { ComponentProps, ReactNode } from 'react';

import {
  all,
  COLUMNS,
  nextFrame,
  one,
  PEOPLE,
  renderGrid,
  type GridProps,
  type Person,
} from './data-grid-core.fixtures';

/** The layout jsdom does not have. A test changes it, then scrolls or resizes. */
const box = {
  clientHeight: 200,
  clientWidth: 300,
  scrollHeight: 1000,
  scrollWidth: 900,
  header: 40,
  footer: 30,
  scrollbar: 0,
};
const DEFAULTS = { ...box };

const observers = new Set<() => void>();
class Observer {
  public constructor(private readonly callback: () => void) {}
  public observe(): void {
    observers.add(this.callback);
  }
  public unobserve(): void {}
  public disconnect(): void {
    observers.delete(this.callback);
  }
}

beforeEach(() => {
  Object.assign(box, DEFAULTS);
  observers.clear();
  vi.stubGlobal('ResizeObserver', Observer);
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockImplementation(() => box.clientHeight);
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(() => box.clientWidth);
  vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockImplementation(() => box.scrollHeight);
  vi.spyOn(Element.prototype, 'scrollWidth', 'get').mockImplementation(() => box.scrollWidth);
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(() => box.scrollbar);
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    if (this.tagName === 'THEAD') return new DOMRect(0, 0, 300, box.header);
    if (this.tagName === 'TFOOT') return new DOMRect(0, 0, 300, box.footer);
    return new DOMRect(0, 100, 300, 200);
  });
  Object.assign(HTMLElement.prototype, { setPointerCapture: vi.fn() });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  Reflect.deleteProperty(HTMLElement.prototype, 'setPointerCapture');
  document.documentElement.removeAttribute('dir');
  document.body.style.userSelect = '';
});

const area = (
  props: Partial<ComponentProps<typeof DataGridScrollArea>> = {},
  grid: GridProps = {},
  table: ReactNode = <DataGridTable />,
): GridProps => ({
  tableLayout: { headerSticky: true },
  ...grid,
  children: <DataGridScrollArea {...props}>{table}</DataGridScrollArea>,
});

const viewport = () => one('[data-slot="scroll-area-viewport"]');
const root = () => one('[data-slot="data-grid-scroll-area"]');
const overlay = () =>
  document.querySelector<HTMLElement>('[data-slot="data-grid-scroll-area"] + div');
const track = () => one('[data-slot="data-grid-scroll-area"] + div > div');
const thumb = () => one('[data-slot="data-grid-scroll-area"] + div > div > div');
const variable = (name: string) =>
  overlay()?.style.getPropertyValue(`--data-grid-scrollbar-${name}`);
const settle = async () => {
  await nextFrame();
  await nextFrame();
};
const resize = async () => {
  act(() => observers.forEach((callback) => callback()));
  await settle();
};

describe('the sticky-header scrollbar', () => {
  it('runs below the header and follows the scroll', async () => {
    renderGrid(area());
    await settle();

    expect(root()).toHaveAttribute('data-overflow-vertical', 'true');
    expect(variable('header-height')).toBe('40px');
    // 200 high, less the header and the 13 the horizontal bar covers.
    expect(variable('track-height')).toBe('147px');
    expect(variable('thumb-top')).toBe('0px');

    viewport().scrollTop = 800;
    fireEvent.scroll(viewport());
    await settle();

    expect(parseFloat(variable('thumb-top') ?? '')).toBeGreaterThan(100);
  });

  it('takes off whichever of the footer and the bar is taller', async () => {
    box.scrollbar = 9;
    renderGrid(
      area(
        {},
        {},
        <DataGridTable
          footerContent={
            <tr style={{ position: 'sticky' }}>
              <td>f</td>
            </tr>
          }
        />,
      ),
    );
    one('tfoot').style.position = 'sticky';
    await resize();

    expect(variable('track-height')).toBe('130px');
  });

  it('goes away when nothing overflows, and comes back', async () => {
    renderGrid(area());
    await settle();

    box.scrollHeight = 200;
    await resize();
    expect(overlay()).toBeNull();

    box.scrollHeight = 1000;
    box.clientHeight = 40;
    await resize();
    expect(overlay()).toBeNull();
    expect(root()).not.toHaveAttribute('data-overflow-vertical');
  });

  it('keeps a thumb that fills a short track still', async () => {
    box.clientHeight = 70;
    box.scrollWidth = 300;
    box.header = 46;
    renderGrid(area());
    await settle();

    expect(variable('thumb-height')).toBe('24px');
    expect(variable('thumb-top')).toBe('0px');
    viewport().scrollTop = 50;
    fireEvent.pointerDown(track(), { clientY: 150 });
    expect(viewport().scrollTop).toBe(0);

    viewport().scrollTop = 50;
    fireEvent.pointerDown(thumb(), { pointerId: 1, clientY: 0 });
    fireEvent.pointerMove(thumb(), { pointerId: 1, clientY: 50 });
    expect(viewport().scrollTop).toBe(50);
  });

  it('drags the thumb until the pointer lets go', async () => {
    renderGrid(area());
    await settle();

    fireEvent.pointerDown(thumb(), { pointerId: 7, clientY: 10 });
    expect(document.body.style.userSelect).toBe('none');
    fireEvent.pointerMove(thumb(), { pointerId: 8, clientY: 60 });
    expect(viewport().scrollTop).toBe(0);
    fireEvent.pointerMove(thumb(), { pointerId: 7, clientY: 60 });
    expect(viewport().scrollTop).toBeGreaterThan(0);
    fireEvent.pointerMove(thumb(), { pointerId: 7, clientY: 5000 });
    expect(viewport().scrollTop).toBe(800);

    fireEvent.pointerUp(thumb(), { pointerId: 8 });
    expect(document.body.style.userSelect).toBe('none');
    fireEvent.pointerUp(thumb(), { pointerId: 7 });
    expect(document.body.style.userSelect).toBe('');
    fireEvent.pointerMove(thumb(), { pointerId: 7, clientY: 10 });
    expect(viewport().scrollTop).toBe(800);
  });

  it('jumps to a press on the track, but not on the thumb', async () => {
    renderGrid(area());
    await settle();

    fireEvent.pointerDown(track(), { clientY: 5000 });
    expect(viewport().scrollTop).toBe(800);
    fireEvent.pointerDown(track(), { clientY: 0 });
    expect(viewport().scrollTop).toBe(0);

    // Only a press on the track itself jumps, whatever else it comes to hold.
    fireEvent.pointerDown(track().appendChild(document.createElement('span')), { clientY: 5000 });
    expect(viewport().scrollTop).toBe(0);
  });

  it('notices a table that arrives after it', async () => {
    const grid = renderGrid(area({}, {}, <p>nothing yet</p>));
    await settle();
    expect(variable('header-height')).toBe('0px');

    grid.update(area({}, {}, <p>still nothing</p>));
    await settle();
    grid.update(area());
    await settle();
    await resize();

    expect(variable('header-height')).toBe('40px');
  });

  it('syncs on scroll alone without the observers', async () => {
    vi.stubGlobal('ResizeObserver', undefined);
    vi.stubGlobal('MutationObserver', undefined);
    renderGrid(area({}, {}, <p>no table</p>));
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));

    expect(overlay()).not.toBeNull();
    expect(observers.size).toBe(0);
  });

  it('is dropped with the sticky header', async () => {
    const grid = renderGrid(area());
    await settle();

    grid.update(area({}, { tableLayout: {} }));
    await settle();

    expect(overlay()).toBeNull();
    expect(root()).not.toHaveAttribute('data-overflow-vertical');
  });

  it('is not used for a horizontal area', async () => {
    renderGrid(area({ orientation: 'horizontal' }));
    await settle();

    expect(overlay()).toBeNull();
  });
});

describe('the other scrollbars', () => {
  it('insets the horizontal bar past the pinned columns', async () => {
    renderGrid(
      area(
        {},
        {
          tableLayout: { columnsPinnable: true },
          options: { initialState: { columnPinning: { start: ['name'], end: [] } } },
        },
      ),
    );
    await resize();

    expect(one('[data-orientation="horizontal"]').style.marginInlineStart).toBe('150px');
    expect(one('[data-orientation="horizontal"]').style.marginInlineEnd).toBe('');
  });

  it('insets the far side too', async () => {
    renderGrid(
      area(
        { orientation: 'horizontal' },
        {
          tableLayout: { columnsPinnable: true },
          options: { initialState: { columnPinning: { start: [], end: ['age'] } } },
        },
      ),
    );
    await resize();

    expect(one('[data-orientation="horizontal"]').style.marginInlineEnd).toBe('150px');
  });

  it('leaves the horizontal bar out of a vertical area', () => {
    renderGrid(area({ orientation: 'vertical' }, { tableLayout: {} }));

    expect(all('[data-orientation="horizontal"][data-slot="data-grid-scrollbar"]')).toHaveLength(0);
  });
});

describe('reading direction', () => {
  const Reader = () => <p data-testid="direction">{useDirection()}</p>;
  const direction = () => one('[data-testid="direction"]').textContent;
  const rtlWhenAsked = () => {
    const style = window.getComputedStyle;
    vi.spyOn(window, 'getComputedStyle').mockImplementation((element) => {
      const computed = style(element);
      return document.documentElement.dir === 'rtl'
        ? Object.defineProperty(computed, 'direction', { value: 'rtl' })
        : computed;
    });
  };

  it('follows the page when it flips', async () => {
    rtlWhenAsked();
    const grid = renderGrid(area({}, {}, <Reader />));
    expect(direction()).toBe('ltr');

    await act(async () => {
      document.documentElement.dir = 'rtl';
      await Promise.resolve();
    });

    expect(direction()).toBe('rtl');
    grid.unmount();
  });

  it('keeps the inherited direction in a left-to-right layout', () => {
    const grid = renderGrid(area({}, {}, <Reader />));
    const tree = area({}, {}, <Reader />);
    grid.unmount();
    render(<DirectionProvider direction="rtl">{<Grid {...tree} />}</DirectionProvider>);

    expect(direction()).toBe('rtl');
  });
});

const Grid = (props: GridProps) => {
  const table = useTable<DataGridFeatures, Person>({
    features: dataGridFeatures,
    columns: COLUMNS,
    data: PEOPLE,
  });
  return (
    <DataGrid {...props} table={table} recordCount={PEOPLE.length}>
      {props.children}
    </DataGrid>
  );
};

describe('getStickyFooterHeight', () => {
  const table = (position: string, rows = 1) => {
    const element = document.body.appendChild(document.createElement('table'));
    const foot = element.createTFoot();
    if (rows) foot.insertRow().insertCell().style.position = position;
    return element;
  };

  it('measures only a footer held at the bottom', () => {
    expect(getStickyFooterHeight(null)).toBe(0);
    expect(getStickyFooterHeight(document.createElement('div'))).toBe(0);
    expect(getStickyFooterHeight(document.createElement('table'))).toBe(0);
    expect(getStickyFooterHeight(table('static'))).toBe(0);
    expect(getStickyFooterHeight(table('', 0))).toBe(0);
    expect(getStickyFooterHeight(table('sticky'))).toBe(30);
  });
});
