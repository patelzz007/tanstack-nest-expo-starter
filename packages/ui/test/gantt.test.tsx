import { Gantt, type GanttApi, type GanttProps } from '@repo/ui/components/gantt/gantt';
import { GanttNav } from '@repo/ui/components/gantt/gantt-nav';
import type { GanttEvent, GanttResource } from '@repo/ui/components/gantt/gantt-types';
import { GanttView } from '@repo/ui/components/gantt/gantt-view';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef, type RefObject } from 'react';

// Views read the clock (today, the now line, past bars), so what these tests reach would
// otherwise depend on the day they run. A Wednesday inside the fixtures' month.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-03-18T12:00:00Z') });
});
afterEach(() => {
  vi.useRealTimers();
});

const at = (iso: string) => new Date(`${iso}T00:00:00Z`);
const resources: GanttResource[] = [
  {
    id: 'planning',
    title: 'Planning',
    children: [
      { id: 'brief', title: 'Project brief' },
      { id: 'scope', title: 'Scope review' },
    ],
  },
];
const bars: GanttEvent[] = [
  {
    id: '1',
    title: 'Write brief',
    resourceId: 'brief',
    start: at('2026-03-10'),
    end: at('2026-03-14'),
  },
  {
    id: '2',
    title: 'Review scope',
    resourceId: 'scope',
    start: at('2026-03-16'),
    end: at('2026-03-18'),
  },
];

const Chart = (props: GanttProps) => (
  <Gantt
    timeZone="UTC"
    defaultDate={at('2026-03-18')}
    defaultScale="month"
    resources={resources}
    defaultEvents={bars}
    {...props}
  >
    <GanttNav />
    <GanttView />
  </Gantt>
);

const bar = (name: RegExp) => screen.queryByRole('button', { name });
const getBar = (name: RegExp) => screen.getByRole('button', { name });
const press = (name: string) => userEvent.click(screen.getByRole('button', { name }));
/** The api the chart published into the ref; fails the test when it has not mounted. */
const apiOf = (ref: RefObject<GanttApi | null>): GanttApi => {
  if (!ref.current) throw new Error('the chart did not publish its api');
  return ref.current;
};

describe('Gantt', () => {
  it('renders the tree and one labelled bar per schedule', () => {
    render(<Chart />);

    expect(screen.getByText('Planning')).toBeInTheDocument();
    expect(screen.getByText('Project brief')).toBeInTheDocument();
    expect(bar(/^Write brief, Mar 10.*Project brief/)).toBeInTheDocument();
    expect(bar(/^Review scope/)).toBeInTheDocument();
    expect(screen.getByText(/March 2026/)).toBeInTheDocument();
  });

  it('steps through periods and reports each date change', async () => {
    const onDateChange = vi.fn<(date: Date) => void>();
    const onRangeChange = vi.fn();
    render(<Chart onDateChange={onDateChange} onRangeChange={onRangeChange} />);

    await press('Next');
    expect(screen.getByText(/April 2026/)).toBeInTheDocument();
    expect(bar(/^Write brief/)).not.toBeInTheDocument();
    await press('Previous');

    expect(onDateChange.mock.calls.map(([date]) => date.getUTCMonth())).toEqual([3, 2]);
    expect(onRangeChange).toHaveBeenCalled();
  });

  it('does not move a controlled date until the parent does', async () => {
    const onDateChange = vi.fn();
    render(<Chart date={at('2026-03-18')} onDateChange={onDateChange} />);

    await press('Next');

    expect(onDateChange).toHaveBeenCalledTimes(1);
    expect(screen.getByText(/March 2026/)).toBeInTheDocument();
  });

  it('switches scale from the nav', async () => {
    const onScaleChange = vi.fn();
    render(<Chart onScaleChange={onScaleChange} />);

    await press('Select view');
    await userEvent.click(await screen.findByRole('menuitem', { name: /year/i }));

    expect(onScaleChange).toHaveBeenCalledWith('year');
  });

  it('collapses a group and hides its rows', async () => {
    const onCollapsedGroupsChange = vi.fn();
    render(<Chart onCollapsedGroupsChange={onCollapsedGroupsChange} />);

    await press('Planning');

    expect(onCollapsedGroupsChange).toHaveBeenCalledWith(['planning']);
    expect(screen.queryByText('Project brief')).not.toBeInTheDocument();
  });

  it('reports row checkbox selection', async () => {
    const onSelectedRowsChange = vi.fn();
    render(<Chart rowCheckboxes onSelectedRowsChange={onSelectedRowsChange} />);

    await userEvent.click(screen.getByRole('checkbox', { name: 'Project brief' }));

    expect(onSelectedRowsChange).toHaveBeenCalledWith(['brief']);
  });

  it('reports a clicked bar and selects it', async () => {
    const onEventClick = vi.fn();
    const onSelectionChange = vi.fn();
    render(<Chart onEventClick={onEventClick} onSelectionChange={onSelectionChange} />);

    await userEvent.click(getBar(/^Write brief/));

    expect(onEventClick).toHaveBeenCalledWith(
      expect.objectContaining({ eventId: '1' }),
      expect.anything(),
    );
    expect(onSelectionChange).toHaveBeenCalled();
  });

  it('adds, updates and removes schedules through the api', () => {
    const apiRef = createRef<GanttApi>();
    const onEventsChange = vi.fn<(events: GanttEvent[]) => void>();
    render(<Chart apiRef={apiRef} onEventsChange={onEventsChange} />);

    act(() =>
      apiOf(apiRef).addEvent({
        id: '3',
        title: 'Sign off',
        resourceId: 'brief',
        start: at('2026-03-20'),
        end: at('2026-03-22'),
      }),
    );
    expect(bar(/^Sign off/)).toBeInTheDocument();
    act(() => apiOf(apiRef).updateEvent('3', { title: 'Approval' }));
    expect(bar(/^Approval/)).toBeInTheDocument();
    act(() => apiOf(apiRef).removeEvent('1'));

    expect(bar(/^Write brief/)).not.toBeInTheDocument();
    expect(onEventsChange.mock.lastCall?.at(0)).toMatchObject([{ id: '2' }, { id: '3' }]);
  });

  it('lets onEventUpdate veto a timing change', () => {
    const apiRef = createRef<GanttApi>();
    const onEventUpdate = vi.fn(() => false);
    render(<Chart apiRef={apiRef} onEventUpdate={onEventUpdate} />);

    act(() => apiOf(apiRef).updateEvent('1', { start: at('2026-03-11'), end: at('2026-03-15') }));

    expect(onEventUpdate).toHaveBeenCalledWith(expect.objectContaining({ source: 'api' }));
    expect(apiOf(apiRef).getEvent('1')?.start.getTime()).toBe(at('2026-03-10').getTime());
  });

  it('renders an empty chart without resources', () => {
    render(<Chart resources={[]} defaultEvents={[]} />);

    expect(screen.queryByRole('button', { name: /brief/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Today' })).toBeInTheDocument();
  });
});
