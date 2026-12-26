import {
  Gantt,
  type GanttInstance,
  useGanttState,
  type GanttProps,
} from '@repo/ui/components/gantt/gantt';
import type { GanttEvent, GanttResource, GanttScale } from '@repo/ui/components/gantt/gantt-types';
import { GanttView } from '@repo/ui/components/gantt/gantt-view';
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

// Views read the clock (today, the now line, past bars), so what these tests reach would
// otherwise depend on the day they run. A Wednesday inside the fixtures' month.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-03-18T12:00:00Z') });
});
afterEach(() => {
  vi.useRealTimers();
});

const at = (iso: string): Date => new Date(iso.includes('T') ? `${iso}Z` : `${iso}T00:00:00Z`);

const resources: GanttResource[] = [
  {
    id: 'plan',
    title: 'Planning',
    children: [
      { id: 'brief', title: 'Project brief' },
      { id: 'scope', title: 'Scope review' },
    ],
  },
  { id: 'ship', title: 'Shipping' },
];

const event = (
  id: string,
  resourceId: string,
  from: string,
  to: string,
  more: Partial<GanttEvent> = {},
): GanttEvent => ({
  id,
  title: `Task ${id}`,
  resourceId,
  start: at(from),
  end: at(to),
  ...more,
});

const bars: GanttEvent[] = [
  event('1', 'brief', '2026-03-10', '2026-03-14', { progress: 40 }),
  event('2', 'scope', '2026-03-16', '2026-03-18'),
];

const Chart = ({ children, ...props }: GanttProps): React.JSX.Element => (
  <Gantt
    timeZone="UTC"
    defaultDate={at('2026-03-18')}
    defaultScale="month"
    resources={resources}
    defaultEvents={bars}
    {...props}
  >
    <GanttView />
    {children}
  </Gantt>
);

const all = (slot: string): Element[] => [...document.querySelectorAll(`[data-slot="${slot}"]`)];
const one = (slot: string): Element | null => document.querySelector(`[data-slot="${slot}"]`);
const row = (id: string): Element | null =>
  document.querySelector(`[data-gantt-row][data-gantt-resource="${id}"]`);
const texts = (slot: string): string[] => all(slot).map((element) => element.textContent);
/** The positioned wrapper of the bar titled `name`. */
const wrapper = (name: string): HTMLElement | null =>
  screen.getByRole('button', { name: new RegExp(`^${name},`) }).closest<HTMLElement>('[data-lane]');

afterEach(() => {
  vi.useRealTimers();
});

describe('GanttView on the server', () => {
  it('renders an empty box, keeping the timeline prop off it, while the date is pending', () => {
    const html = renderToStaticMarkup(
      <Gantt>
        <GanttView interval={30} className="from-server" />
      </Gantt>,
    );

    expect(html).toContain('data-slot="gantt-view"');
    expect(html).toContain('from-server');
    expect(html).not.toContain('interval');
    expect(html).not.toContain('gantt-timeline-pane');
  });

  it('reads no clock for an instance that already has its date', () => {
    const found: GanttInstance[] = [];
    const today = new Date();
    const Host = (): ReactNode => {
      const calendar = useGanttState({ defaultDate: today });
      found.push(calendar);
      return <Gantt calendar={calendar}>ready</Gantt>;
    };
    render(<Host />);

    const html = renderToStaticMarkup(
      <Gantt calendar={found.at(0)}>
        <GanttView />
      </Gantt>,
    );

    expect(html).toContain('gantt-timeline-pane');
    expect(html).not.toContain('gantt-now-indicator');
    expect(html).not.toContain('data-today="true"');
  });
});

describe('GanttView axis', () => {
  it('labels days grouped into weeks on the month scale and marks weekends', () => {
    render(<Chart />);

    expect(texts('gantt-axis-group').at(1)).toMatch(/Mar/);
    expect(screen.getByText('Sun 1')).toBeInTheDocument();
    expect(document.querySelectorAll('[data-off="true"]')).toHaveLength(9);
  });

  it('uses the off-day class it is given on header and body, and no marks when disabled', () => {
    const { rerender } = render(<Chart offDays={{ weekendDays: [1], className: 'mondays' }} />);
    expect(document.querySelectorAll('.mondays').length).toBeGreaterThan(0);

    rerender(<Chart offDays={false} />);
    expect(document.querySelectorAll('[data-off]')).toHaveLength(0);

    rerender(<Chart offDays />);
    expect(document.querySelectorAll('[data-off="true"]')).toHaveLength(9);
  });

  it.each<[GanttScale, RegExp, string]>([
    ['week', /Mar/, 'Mon 16'],
    ['quarter', /^January$/, 'Jan 4'],
    ['year', /^Q1 2026$/, 'Jan'],
    ['day', /March 18/, '12 AM'],
  ])('labels the %s scale', (scale, group, unit) => {
    render(<Chart defaultScale={scale} weekStartsOn={0} />);

    expect(texts('gantt-axis-group').some((text) => group.test(text))).toBe(true);
    expect(screen.getAllByText(unit).length).toBeGreaterThan(0);
    expect(one('gantt-view')).toHaveAttribute('data-scale', scale);
  });

  it('draws unequal units from their weights on a day the clocks change', () => {
    render(
      <Chart
        defaultScale="day"
        timeZone="Europe/London"
        defaultDate={at('2026-03-29T12:00')}
        interval={120}
      />,
    );

    const units = document.querySelector('[data-gantt-axis] > .flex')?.children;
    expect(units).toHaveLength(12);
    expect(units?.item(11)).toHaveStyle({ flex: '0.5 0 0px' });
    expect(one('gantt-grid-line')).toBeInTheDocument();
  });

  it('labels minute intervals with their minutes', () => {
    render(<Chart defaultScale="day" interval={30} />);

    expect(screen.getAllByText('12:30')).toHaveLength(2);
  });

  it.each<['none' | 'both', number]>([
    ['none', 0],
    ['both', 60],
  ])('draws vertical lines for timelineLines=%s', (lines, expected) => {
    render(<Chart timelineLines={lines} />);

    const backdrop = one('gantt-timeline-backdrop');
    expect(backdrop?.querySelectorAll('[data-slot="gantt-grid-line"]').length).toBe(
      expected === 0 ? 0 : 30,
    );
  });

  it('draws dashed lines on both axes', () => {
    render(
      <Chart defaultScale="week" timelineLines={{ vertical: 'dashed', horizontal: 'dashed' }} />,
    );

    expect(one('gantt-grid-line')?.className).toContain('repeating-linear-gradient');
    expect(row('brief')).toHaveClass('border-dashed');
  });

  it.each<GanttScale>(['month', 'quarter', 'year'])(
    'highlights the unit holding today on the %s scale',
    (scale) => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(at('2026-03-18T12:00'));
      render(<Chart defaultScale={scale} />);

      expect(document.querySelectorAll('[data-today="true"]')).toHaveLength(1);
    },
  );

  it('draws the now line only while now is inside the range', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(at('2026-03-18T12:00'));
    const { rerender } = render(<Chart />);
    expect(one('gantt-now-indicator')).toBeInTheDocument();
    expect(one('gantt-now-dot')).toBeInTheDocument();

    rerender(<Chart date={at('2027-03-18')} />);
    expect(one('gantt-now-indicator')).not.toBeInTheDocument();
    expect(one('gantt-now-dot')).not.toBeInTheDocument();

    rerender(<Chart date={at('2025-03-18')} />);
    expect(one('gantt-now-indicator')).not.toBeInTheDocument();

    rerender(<Chart nowIndicator={false} />);
    expect(one('gantt-now-indicator')).not.toBeInTheDocument();
  });

  it('refreshes the now line on the clock and stops listening on unmount', () => {
    vi.useFakeTimers();
    vi.setSystemTime(at('2026-03-18T00:00'));
    const { unmount } = render(<Chart />);
    const left = (): string => one('gantt-now-indicator')?.getAttribute('style') ?? '';
    const before = left();

    act(() => vi.advanceTimersByTime(3 * 60 * 60_000));
    expect(left()).not.toBe(before);

    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('GanttView bars', () => {
  const lane = (name: string): string | null | undefined =>
    wrapper(name)?.getAttribute('data-lane');

  it('stacks overlapping schedules into lanes and grows the row', () => {
    render(
      <Chart
        defaultEvents={[
          event('1', 'brief', '2026-03-10', '2026-03-14'),
          event('2', 'brief', '2026-03-11', '2026-03-12'),
          event('3', 'elsewhere', '2026-03-11', '2026-03-12'),
          { id: '4', title: 'Task 4', start: at('2026-03-11'), end: at('2026-03-12') },
        ]}
      />,
    );

    expect(lane('Task 1')).toBe('0');
    expect(lane('Task 2')).toBe('1');
    expect(screen.queryByRole('button', { name: /^Task [34],/ })).not.toBeInTheDocument();
    expect(row('brief')).toHaveAttribute('data-gantt-bar-label', '2 events');
    expect(row('brief')?.getAttribute('style')).toContain('height: 3.8125rem');
    expect(row('scope')?.getAttribute('style')).toContain('height: 2.5rem');
  });

  it('keeps one track in single mode, painting later bars on top', () => {
    render(
      <Chart
        scheduleMode="single"
        defaultEvents={[
          event('1', 'brief', '2026-03-10', '2026-03-14'),
          event('2', 'brief', '2026-03-11', '2026-03-12'),
          event('3', 'brief', '2026-03-12', '2026-03-13', { zIndex: 90 }),
        ]}
      />,
    );

    expect(lane('Task 2')).toBe('0');
    expect(wrapper('Task 2')).toHaveStyle({ zIndex: '11' });
    expect(wrapper('Task 3')).toHaveStyle({ zIndex: '90' });
  });

  it('draws a zero-length event as a milestone with its title outside', () => {
    render(<Chart defaultEvents={[event('1', 'brief', '2026-03-10', '2026-03-10')]} />);

    expect(wrapper('Task 1')).toHaveAttribute('data-milestone', 'true');
    expect(wrapper('Task 1')?.style.width).toBe('1.25rem');
    expect(one('gantt-bar-label')).toHaveAttribute('data-placement', 'after');
  });

  it.each([
    ['after the bar', '2026-03-03', '2026-03-05', 'after'],
    ['before a bar near the end', '2026-03-28', '2026-03-31', 'before'],
  ])('puts an outside title %s', (_, from, to, placement) => {
    render(<Chart barLabel="outside" defaultEvents={[event('1', 'brief', from, to)]} />);

    expect(one('gantt-bar-label')).toHaveAttribute('data-placement', placement);
  });

  it('keeps the title inside a bar that spans the whole view', () => {
    render(
      <Chart
        barLabel="outside"
        defaultEvents={[event('1', 'brief', '2026-01-01', '2026-06-01')]}
      />,
    );

    expect(one('gantt-bar-label')).not.toBeInTheDocument();
  });

  it('moves only short titles outside in auto mode', () => {
    render(
      <Chart
        barLabel="auto"
        metrics={{ autoLabelMin: 9 }}
        defaultEvents={[
          event('1', 'brief', '2026-03-02', '2026-03-03'),
          event('2', 'scope', '2026-03-05', '2026-03-20'),
        ]}
      />,
    );

    expect(texts('gantt-bar-label')).toEqual(['Task 1']);
  });

  it('keeps the default auto threshold of 7rem', () => {
    render(
      <Chart barLabel="auto" defaultEvents={[event('1', 'brief', '2026-03-02', '2026-03-03')]} />,
    );

    expect(texts('gantt-bar-label')).toEqual(['Task 1']);
  });

  it('draws nothing for a schedule that ends before it starts', () => {
    render(<Chart defaultEvents={[event('1', 'brief', '2026-03-12', '2026-03-10')]} />);

    expect(screen.queryByRole('button', { name: /^Task 1,/ })).not.toBeInTheDocument();
  });

  it('honours layout metrics', () => {
    render(<Chart metrics={{ laneHeight: 2, rowPadding: 1, laneGap: 0.5, minRowHeight: 3 }} />);

    expect(row('brief')?.getAttribute('style')).toContain('height: 4rem');
    expect(wrapper('Task 1')?.style.height).toBe('2rem');
    expect(wrapper('Task 1')?.style.top).toBe('1rem');
  });
});

describe('GanttView rollups', () => {
  const progress = (): string => one('gantt-summary')?.textContent ?? '';

  it('weights group progress by duration', () => {
    render(
      <Chart
        defaultEvents={[
          event('1', 'brief', '2026-03-02', '2026-03-04', { progress: 100 }),
          event('2', 'scope', '2026-03-05', '2026-03-11', { progress: 0 }),
          event('3', 'ship', '2026-03-05', '2026-03-11', { progress: 90 }),
        ]}
      />,
    );

    expect(progress()).toBe('25%');
    expect(one('gantt-summary-progress')).toHaveStyle({ width: '25%' });
    expect(row('plan')).toHaveAttribute('data-gantt-bar-label', 'Planning');
  });

  it('shows the envelope without a percentage when nothing reports progress', () => {
    render(<Chart defaultEvents={[event('1', 'brief', '2026-03-02', '2026-03-04')]} />);

    expect(one('gantt-summary')).toBeInTheDocument();
    expect(one('gantt-summary-progress')).not.toBeInTheDocument();
    expect(progress()).toBe('');
  });

  it('draws nothing for a group without bars, or with rollups off', () => {
    const { rerender } = render(<Chart defaultEvents={[]} />);
    expect(one('gantt-summary')).not.toBeInTheDocument();

    rerender(<Chart summaryBars={false} />);
    expect(one('gantt-summary')).not.toBeInTheDocument();
  });

  it('leaves the progress to the consumer, handing over every descendant event', () => {
    const getSummaryProgress = vi.fn(() => null);
    const nested: GanttResource[] = [
      { id: 'all', title: 'All', children: [...resources, { id: 'idle', title: 'Idle' }] },
    ];
    render(
      <Chart
        resources={nested}
        getSummaryProgress={getSummaryProgress}
        defaultEvents={[
          event('1', 'brief', '2026-03-02', '2026-03-04', { progress: 10 }),
          event('2', 'brief', '2026-03-05', '2026-03-06'),
          { id: '3', title: 'Loose', start: at('2026-03-05'), end: at('2026-03-06') },
        ]}
      />,
    );

    expect(getSummaryProgress).toHaveBeenCalledWith(
      expect.objectContaining({
        events: [expect.objectContaining({ id: '1' }), expect.objectContaining({ id: '2' })],
      }),
    );
    expect(one('gantt-summary-progress')).not.toBeInTheDocument();
  });

  it('lets the consumer draw the rollup', () => {
    render(
      <Chart
        renderSummary={({ resource, progress: value }) => <b>{`${resource.id}:${value}`}</b>}
      />,
    );

    expect(screen.getByText('plan:27')).toBeInTheDocument();
  });
});

describe('GanttView baselines', () => {
  const planned = (
    from: string,
    to: string,
  ): Pick<GanttEvent, 'baselineStart' | 'baselineEnd'> => ({
    baselineStart: at(from),
    baselineEnd: at(to),
  });
  const variances = (): (string | null)[] =>
    all('gantt-baseline').map((el) => el.getAttribute('data-variance'));

  it('ghosts planned windows under their bars with the variance', () => {
    render(
      <Chart
        defaultEvents={[
          event('1', 'brief', '2026-03-02', '2026-03-06', planned('2026-03-02', '2026-03-04')),
          event('2', 'scope', '2026-03-02', '2026-03-06', planned('2026-03-02', '2026-03-09')),
          event('3', 'ship', '2026-03-02', '2026-03-06', planned('2026-03-06', '2026-03-06')),
        ]}
      />,
    );

    expect(variances()).toEqual(['late', 'early', 'on-time']);
    expect(all('gantt-baseline').at(2)).toHaveAttribute('data-milestone', 'true');
    expect(all('gantt-baseline').at(2)?.getAttribute('style')).toContain('width: 1.25rem');
  });

  it('keeps a plan whose bar slipped out of range on a free lane, or drops it', () => {
    render(
      <Chart
        defaultEvents={[
          event('1', 'brief', '2026-03-02', '2026-03-20'),
          // overlaps bar 1 and there is no other lane
          event('2', 'brief', '2026-06-01', '2026-06-02', planned('2026-03-05', '2026-03-09')),
          // clear of bar 1
          event('3', 'brief', '2026-06-01', '2026-06-02', planned('2026-03-22', '2026-03-25')),
          // on a row with no bars in view
          event('4', 'ship', '2026-06-01', '2026-06-02', planned('2026-03-05', '2026-03-09')),
          // never in view
          event('5', 'scope', '2026-03-05', '2026-03-06', planned('2026-07-01', '2026-07-02')),
          event('6', 'scope', '2026-03-05', '2026-03-06', planned('2026-07-01', '2026-07-01')),
          event('7', 'scope', '2026-03-05', '2026-03-06', planned('2026-01-01', '2026-01-02')),
          event('8', 'scope', '2026-03-05', '2026-03-06', planned('2026-01-01', '2026-01-01')),
          { id: '9', title: 'Loose', start: at('2026-03-05'), end: at('2026-03-06') },
        ]}
      />,
    );

    expect(all('gantt-baseline')).toHaveLength(2);
  });

  it('pins an orphan plan to the single track', () => {
    render(
      <Chart
        scheduleMode="single"
        defaultEvents={[
          event('1', 'brief', '2026-03-02', '2026-03-20'),
          event('2', 'brief', '2026-06-01', '2026-06-02', planned('2026-03-05', '2026-03-09')),
        ]}
      />,
    );

    expect(all('gantt-baseline')).toHaveLength(1);
  });

  it('lets the consumer draw a bar plan and hides them when turned off', () => {
    const events = [
      event('1', 'brief', '2026-03-02', '2026-03-06', planned('2026-03-02', '2026-03-04')),
    ];
    const { rerender } = render(
      <Chart
        defaultEvents={events}
        renderBaseline={({ variance }) => <b>{`plan ${variance}`}</b>}
      />,
    );
    expect(screen.getByText('plan late')).toBeInTheDocument();

    rerender(<Chart defaultEvents={events} baselineBars={false} />);
    expect(one('gantt-baseline')).not.toBeInTheDocument();
  });

  it('bands a node with its own plan, comparing against the latest actual end below it', () => {
    const withPlans: GanttResource[] = [
      {
        id: 'group',
        title: 'Group',
        color: 'red',
        ...planned('2026-03-02', '2026-03-10'),
        children: [
          { id: 'late', title: 'Late', ...planned('2026-03-02', '2026-03-04') },
          { id: 'early', title: 'Early', ...planned('2026-03-02', '2026-03-09') },
          { id: 'exact', title: 'Exact', ...planned('2026-03-06', '2026-03-06') },
          { id: 'none', title: 'No events', ...planned('2026-03-02', '2026-03-04') },
          { id: 'gone', title: 'Out of view', ...planned('2026-07-02', '2026-07-04') },
          { id: 'gone-point', title: 'Point out of view', ...planned('2026-07-02', '2026-07-02') },
          { id: 'past-point', title: 'Point before view', ...planned('2026-01-02', '2026-01-02') },
          { id: 'past', title: 'Before view', ...planned('2026-01-02', '2026-01-04') },
        ],
      },
    ];
    render(
      <Chart
        resources={withPlans}
        defaultEvents={[
          event('1', 'late', '2026-03-02', '2026-03-06'),
          event('2', 'late', '2026-03-02', '2026-03-03'),
          event('3', 'early', '2026-03-02', '2026-03-06'),
          event('4', 'exact', '2026-03-05', '2026-03-06'),
        ]}
      />,
    );

    const band = (id: string): Element | null | undefined =>
      row(id)?.querySelector('[data-slot="gantt-row-baseline"]');
    expect(band('group')).toHaveAttribute('data-variance', 'early');
    expect(band('late')).toHaveAttribute('data-variance', 'late');
    expect(band('early')).toHaveAttribute('data-variance', 'early');
    expect(band('exact')).toHaveAttribute('data-variance', 'on-time');
    expect(band('exact')).toHaveAttribute('data-milestone', 'true');
    expect(band('none')).not.toHaveAttribute('data-variance');
    for (const id of ['gone', 'gone-point', 'past-point', 'past'])
      expect(band(id)).not.toBeInTheDocument();
  });

  it('lets the consumer draw a node plan', () => {
    render(
      <Chart
        resources={[{ id: 'ship', title: 'Shipping', ...planned('2026-03-02', '2026-03-04') }]}
        renderRowBaseline={({ resource }) => <b>{`band ${resource.id}`}</b>}
      />,
    );

    expect(screen.getByText('band ship')).toBeInTheDocument();
  });
});

describe('GanttView dependencies', () => {
  const linked: GanttEvent[] = [
    event('a', 'brief', '2026-03-02', '2026-03-05'),
    event('b', 'scope', '2026-03-03', '2026-03-04'),
    event('c', 'ship', '2026-03-10', '2026-03-12', { dependencies: ['a', 'b', 'c', 'missing'] }),
    event('d', 'ship', '2026-03-20', '2026-03-21', { dependencies: ['c'] }),
    event('late', 'brief', '2026-03-06', '2026-03-07', { dependencies: ['d'] }),
  ];

  it('bundles links into one arrow per task and flags the broken ones', () => {
    render(
      <Chart defaultEvents={linked} barLabel="outside" classNames={{ dependencies: 'links' }} />,
    );

    const layers = all('gantt-dependencies');
    expect(layers).toHaveLength(2);
    expect(layers.at(0)?.querySelectorAll('[data-slot="gantt-dependency"]')).toHaveLength(2);
    expect(layers.at(1)?.querySelectorAll('[data-violated="true"]')).toHaveLength(1);
    expect(layers.at(0)).toHaveClass('links');
    const labelClass = (name: string): string =>
      wrapper(name)?.querySelector('[data-slot="gantt-bar-label"]')?.className ?? '';
    expect(labelClass('Task a')).toContain('ms-4');
    expect(labelClass('Task late')).toContain('ms-2');
  });

  it('draws nothing without links, for repeating events, or when off', () => {
    const { rerender } = render(<Chart />);
    expect(one('gantt-dependencies')).not.toBeInTheDocument();

    rerender(<Chart defaultEvents={linked} dependencyLines={false} />);
    expect(one('gantt-dependencies')).not.toBeInTheDocument();
  });

  it('gives a repeating series no arrows', () => {
    render(
      <Chart
        defaultEvents={[
          event('a', 'brief', '2026-03-02', '2026-03-03'),
          event('r', 'scope', '2026-03-10', '2026-03-11', {
            dependencies: ['a'],
            recurrence: { freq: 'weekly', count: 2 },
          }),
        ]}
      />,
    );

    expect(one('gantt-dependencies')).not.toBeInTheDocument();
  });
});

describe('GanttView tree', () => {
  it('renders extra columns, their header slot and custom labels', () => {
    render(
      <Chart
        columnsMenu={<button type="button">Columns</button>}
        columns={[
          {
            id: 'owner',
            title: 'Owner',
            width: 120,
            align: 'center',
            render: ({ resource }) => `o-${resource.id}`,
          },
          { id: 'cost', align: 'end' },
        ]}
        renderResourceLabel={({ resource }) => (resource.id === 'ship' ? <em>Custom</em> : null)}
      />,
    );

    expect(texts('gantt-column-header')).toEqual(['Owner', 'cost']);
    expect(screen.getByText('o-brief')).toHaveClass('justify-center');
    expect(screen.getByRole('button', { name: 'Columns' })).toBeInTheDocument();
    expect(screen.getByText('Custom')).toBeInTheDocument();
    expect(screen.getByText('Project brief')).toBeInTheDocument();
    expect(all('gantt-tree-column-cell').at(0)).toHaveStyle({ width: '120px' });
    expect(all('gantt-tree-column-cell').at(1)).toHaveStyle({ width: '96px' });
  });

  it('centres cells when rows are centre aligned', () => {
    render(<Chart rowAlign="center" columns={[{ id: 'cost' }]} />);

    expect(all('gantt-tree-cell').at(0)).toHaveClass('items-center');
    expect(all('gantt-tree-column-cell').at(0)).toHaveClass('items-center');
  });

  it('checks and unchecks leaf rows', async () => {
    const onSelectedRowsChange = vi.fn();
    render(<Chart onSelectedRowsChange={onSelectedRowsChange} />);
    const box = screen.getByRole('checkbox', { name: 'Project brief' });

    await userEvent.click(box);
    expect(box).toBeChecked();
    expect(row('brief')).toHaveAttribute('data-selected', 'true');
    await userEvent.click(box);

    expect(onSelectedRowsChange.mock.calls).toEqual([[['brief']], [[]]]);
    expect(row('brief')).not.toHaveAttribute('data-selected');
  });

  it('keeps other rows checked as one is added', async () => {
    const onSelectedRowsChange = vi.fn();
    render(<Chart onSelectedRowsChange={onSelectedRowsChange} />);

    await userEvent.click(screen.getByRole('checkbox', { name: 'Project brief' }));
    await userEvent.click(screen.getByRole('checkbox', { name: 'Scope review' }));

    expect(onSelectedRowsChange).toHaveBeenLastCalledWith(['brief', 'scope']);
  });

  it('leaves a controlled selection to the parent', async () => {
    render(<Chart selectedRows={[]} />);

    await userEvent.click(screen.getByRole('checkbox', { name: 'Project brief' }));

    expect(screen.getByRole('checkbox', { name: 'Project brief' })).not.toBeChecked();
  });

  it('has no checkboxes when turned off', () => {
    render(<Chart rowCheckboxes={false} />);

    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
  });

  it('collapses and reopens groups', async () => {
    render(<Chart defaultCollapsedGroups={['plan']} />);
    expect(screen.queryByText('Project brief')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Planning' }));
    expect(screen.getByText('Project brief')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Planning' }));
    expect(screen.queryByText('Project brief')).not.toBeInTheDocument();
  });

  it('leaves controlled groups to the parent', async () => {
    const onCollapsedGroupsChange = vi.fn();
    render(<Chart collapsedGroups={[]} onCollapsedGroupsChange={onCollapsedGroupsChange} />);

    await userEvent.click(screen.getByRole('button', { name: 'Planning' }));

    expect(onCollapsedGroupsChange).toHaveBeenCalledWith(['plan']);
    expect(screen.getByText('Project brief')).toBeInTheDocument();
  });

  it('reports row clicks, not clicks on the row controls', async () => {
    const onResourceClick = vi.fn();
    const onResourceDoubleClick = vi.fn();
    render(
      <Chart onResourceClick={onResourceClick} onResourceDoubleClick={onResourceDoubleClick} />,
    );

    await userEvent.dblClick(screen.getByRole('checkbox', { name: 'Project brief' }));
    await userEvent.dblClick(screen.getByRole('button', { name: 'Planning' }));
    expect(onResourceClick).not.toHaveBeenCalled();
    expect(onResourceDoubleClick).not.toHaveBeenCalled();
    await userEvent.dblClick(screen.getByText('Shipping'));

    expect(onResourceDoubleClick).toHaveBeenCalledWith(
      expect.objectContaining({ isGroup: false, depth: 0 }),
      expect.anything(),
    );
    expect(onResourceClick).toHaveBeenCalledTimes(2);
  });

  it('opens the consumer menu on a row', async () => {
    render(
      <Chart
        renderResourceMenu={({ resource }) =>
          resource.id === 'ship' ? <span>Archive</span> : null
        }
      />,
    );

    fireEvent.contextMenu(screen.getByText('Shipping'));

    expect(await screen.findByText('Archive')).toBeInTheDocument();
  });

  it('offers to add a task at the foot of the tree', async () => {
    const onCreateTask = vi.fn();
    render(<Chart displayCreateTaskHint onCreateTask={onCreateTask} />);

    await userEvent.click(screen.getByRole('button', { name: /add task/i }));

    expect(onCreateTask).toHaveBeenCalledWith({ parentId: null, index: 2 });
    expect(one('gantt-create-task-spacer')).toBeInTheDocument();
  });

  it('withholds the add-task button when creation is vetoed', () => {
    render(<Chart displayCreateTaskHint onCreateTask={vi.fn()} canCreateTask={() => false} />);

    expect(one('gantt-create-task')).not.toBeInTheDocument();
  });

  it('shows the consumer empty state', () => {
    render(<Chart resources={[]} renderNoResources={() => 'Nothing yet'} />);

    expect(screen.getByText('Nothing yet')).toBeInTheDocument();
  });

  it('marks itself busy while loading', () => {
    render(<Chart loading />);

    expect(one('gantt-view')).toHaveAttribute('aria-busy', 'true');
    expect(one('gantt-loading')).toHaveTextContent('Loading');
  });

  it('can scroll natively without the custom rails', () => {
    render(<Chart scrollbars="native" />);

    expect(document.querySelectorAll('[data-gantt-native-scroll]')).toHaveLength(2);
    expect(one('gantt-tree-scrollbar-rail')).not.toBeInTheDocument();
    expect(one('gantt-timeline-scrollbar-rail')).not.toBeInTheDocument();
  });

  it('can fix the tree width', () => {
    render(
      <Chart treePanel={{ resizable: false }} zoomControl={false} offscreenIndicators={false} />,
    );

    expect(screen.queryByRole('separator')).not.toBeInTheDocument();
    expect(one('gantt-zoom')).not.toBeInTheDocument();
  });
});
