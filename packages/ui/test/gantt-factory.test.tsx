import { createGantt } from '@repo/ui/components/gantt/create-gantt';
import {
  Gantt,
  useGantt,
  useGanttViewConfig,
  type GanttDragIndicatorProps,
  type GanttProps,
  type GanttViewConfig,
  type GanttViewModel,
} from '@repo/ui/components/gantt/gantt';
import { GanttBar } from '@repo/ui/components/gantt/gantt-bar';
import type {
  GanttEvent,
  GanttOccurrence,
  GanttProposedUpdate,
} from '@repo/ui/components/gantt/gantt-types';
import { GanttView } from '@repo/ui/components/gantt/gantt-view';
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import type { MouseEvent, ReactNode } from 'react';

// Views read the clock (today, the now line, past bars), so what these tests reach would
// otherwise depend on the day they run. A Wednesday inside the fixtures' month.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-03-18T12:00:00Z') });
});
afterEach(() => {
  vi.useRealTimers();
});

interface Task {
  owner: string;
}

const day = (iso: string): Date => new Date(`${iso}T00:00:00Z`);

const task = (
  id: string,
  from: string,
  to: string,
  extra: Partial<GanttEvent<Task>> = {},
): GanttEvent<Task> => ({
  id,
  title: id,
  start: day(from),
  end: day(to),
  resourceId: 'r',
  data: { owner: `owner of ${id}` },
  ...extra,
});

const events = [task('a', '2026-03-09', '2026-03-12'), task('b', '2026-03-10', '2026-03-13')];

const base: GanttProps<Task> = {
  timeZone: 'UTC',
  defaultDate: day('2026-03-10'),
  defaultScale: 'month',
  defaultEvents: events,
  resources: [{ id: 'r', title: 'Row' }],
};

const kit = createGantt<Task>();

const inKit = <TResult,>(use: () => TResult, props: Parameters<typeof kit.Gantt>[0] = base) =>
  renderHook(use, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <kit.Gantt {...props}>{children}</kit.Gantt>
    ),
  });

function must<T>(value: T | null | undefined): T {
  if (value === null || value === undefined) throw new Error('expected a value');
  return value;
}

/** A real React click event, for calling the callbacks the views call. */
function reactClick(): MouseEvent {
  const captured: MouseEvent[] = [];
  render(<button type="button" data-testid="source" onClick={(e) => captured.push(e)} />);
  fireEvent.click(screen.getByTestId('source'));
  return must(captured.at(0));
}

const owner = (occurrence: GanttOccurrence<Task> | undefined): string | undefined =>
  occurrence?.event.data?.owner;

describe('createGantt', () => {
  it('hands every hook the consumer’s own event data', () => {
    const { result } = inKit(() => ({
      gantt: kit.useGantt(),
      settings: kit.useGanttSettings(),
      config: kit.useGanttViewConfig(),
      owners: kit.useGanttSelector((state) =>
        state.events.map((event) => event.data?.owner).join(', '),
      ),
      occurrences: kit.useGanttOccurrences(),
      node: kit.useGanttNodeSchedules('r'),
    }));

    expect(result.current.owners).toBe('owner of a, owner of b');
    expect(result.current.occurrences.map(owner)).toEqual(['owner of a', 'owner of b']);
    expect(result.current.node.schedules.map(owner)).toEqual(['owner of a', 'owner of b']);
    expect(result.current.node.conflicts.map((pair) => pair.map(owner))).toEqual([
      ['owner of a', 'owner of b'],
    ]);
    expect(result.current.settings.timeZone).toBe('UTC');
    expect(result.current.config.scrollbars).toBe('custom');

    act(() => result.current.gantt.api.addEvent(task('c', '2026-03-20', '2026-03-21')));
    expect(result.current.owners).toBe('owner of a, owner of b, owner of c');
  });

  it('accepts a selector equality check and an instance from its own state hook', () => {
    const { result } = renderHook(() => kit.useGanttState(base));
    const { result: inside } = inKit(
      () =>
        kit.useGanttSelector((state) => [state.scale], { isEqual: (a, b) => a.at(0) === b.at(0) }),
      { calendar: result.current },
    );

    expect(inside.current).toEqual(['month']);
  });

  it('refuses to be read outside its own Gantt', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(() => renderHook(() => kit.useGantt())).toThrow("this createGantt's <Gantt>");
    expect(() =>
      renderHook(() => kit.useGantt(), {
        wrapper: ({ children }: { children: ReactNode }) => <Gantt {...base}>{children}</Gantt>,
      }),
    ).toThrow("this createGantt's <Gantt>");
    vi.restoreAllMocks();
  });

  it('types the bar context from the store, and rejects a bar the store does not know', () => {
    const Owner = (): ReactNode => (
      <span>{kit.useGanttBarContext().occurrence.event.data?.owner}</span>
    );
    const occurrence: GanttOccurrence<Task> = {
      key: 'a::x',
      eventId: 'a',
      event: task('a', '2026-03-09', '2026-03-12'),
      start: day('2026-03-09'),
      end: day('2026-03-12'),
      allDay: false,
      isRecurring: false,
    };
    const chart = (of: GanttOccurrence<Task>) => (
      <kit.Gantt {...base}>
        <GanttBar
          segment={{
            occurrence: of,
            day: of.start,
            isStart: true,
            isEnd: true,
            continuesBefore: false,
            continuesAfter: false,
          }}
        >
          <Owner />
        </GanttBar>
      </kit.Gantt>
    );

    const { unmount } = render(chart(occurrence));
    expect(screen.getByText('owner of a')).toBeInTheDocument();
    unmount();

    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => render(chart({ ...occurrence, eventId: 'gone' }))).toThrow(
      'Gantt has no event "gone"',
    );
    vi.restoreAllMocks();
  });
});

describe('what the shared views get', () => {
  it('passes render props the typed event', () => {
    render(
      <Gantt<Task>
        {...base}
        renderEvent={({ occurrence, segment }) => (
          <span>{`${owner(occurrence)} / ${owner(segment.occurrence)}`}</span>
        )}
        renderEventMenu={() => null}
      >
        <GanttView />
      </Gantt>,
    );

    expect(screen.getByText('owner of a / owner of a')).toBeInTheDocument();
  });

  it('binds every callback to the stored event, and drops what the store lacks', () => {
    const seen: string[] = [];
    const note = (kind: string, value: string | undefined) => seen.push(`${kind} ${value}`);
    const found: { model: GanttViewModel | null } = { model: null };
    const config: { value: GanttViewConfig<object> | null } = { value: null };
    const Probe = (): null => {
      found.model = useGantt();
      config.value = useGanttViewConfig();
      return null;
    };
    render(
      <Gantt<Task>
        {...base}
        onEventClick={(occurrence) => note('click', owner(occurrence))}
        onEventDoubleClick={(occurrence) => note('double', owner(occurrence))}
        canDropEvent={(update) => {
          note('drop', update.event.data?.owner);
          return true;
        }}
        onEventUpdate={(update) => {
          note('update', update.event.data?.owner);
        }}
        renderEvent={({ occurrence }) => owner(occurrence)}
        renderEventMenu={({ occurrence }) => owner(occurrence)}
        renderDragPreview={({ occurrence }) => owner(occurrence)}
        renderResizeIndicator={({ occurrence }) => owner(occurrence)}
        renderBaseline={({ event }) => event.data?.owner}
        getSummaryProgress={({ events: list }) => list.length}
      >
        <Probe />
      </Gantt>,
    );
    const model = must(found.model);
    const view = must(config.value);
    const known = must(model.api.getOccurrences().at(0));
    const stray: GanttOccurrence<object> = {
      ...known,
      eventId: 'gone',
      event: { ...known.event, id: 'gone' },
    };
    const synthetic = reactClick();

    for (const occurrence of [known, stray]) {
      const update: GanttProposedUpdate<object> = {
        event: occurrence.event,
        occurrence,
        start: occurrence.start,
        end: occurrence.end,
        allDay: false,
        source: 'drag',
      };
      model.settings.onEventClick?.(occurrence, synthetic);
      model.settings.onEventDoubleClick?.(occurrence, synthetic);
      expect(model.settings.canDropEvent?.(update)).toBe(occurrence === known);
      act(() => {
        const committed = model.internals.applyProposedUpdate({ ...update, occurrence: null });
        expect(committed === null).toBe(occurrence === stray);
      });
      act(() =>
        model.internals.setDrag({
          kind: 'move',
          occurrence,
          proposedStart: occurrence.start,
          proposedEnd: occurrence.end,
          proposedAllDay: false,
          valid: true,
        }),
      );
      const props = {
        occurrence,
        segment: {
          occurrence,
          day: occurrence.start,
          isStart: true,
          isEnd: true,
          continuesBefore: false,
          continuesAfter: false,
        },
        isDragging: false,
        isSelected: false,
      };
      const drag: GanttDragIndicatorProps<object> = {
        occurrence,
        kind: 'move',
        start: occurrence.start,
        end: occurrence.end,
        valid: true,
        baseline: null,
      };
      const baseline = view.renderBaseline?.({
        event: occurrence.event,
        start: occurrence.start,
        end: occurrence.end,
        milestone: false,
        variance: 'on-time',
      });
      const expected = occurrence === known ? 'owner of a' : null;
      expect(view.renderEvent?.(props)).toBe(expected);
      expect(view.renderEventMenu?.(props)).toBe(expected);
      expect(view.renderDragPreview?.(drag)).toBe(expected);
      expect(view.renderResizeIndicator?.(drag)).toBe(expected);
      expect(baseline).toBe(expected);
    }

    const resource = must(base.resources?.at(0));
    expect(view.getSummaryProgress?.({ resource, events: [known.event, stray.event] })).toBe(1);
    // the stray drag left the known one in place; clearing is always passed on
    expect(model.getState().drag?.occurrence.eventId).toBe('a');
    act(() => model.internals.setDrag(null));
    expect(model.getState().drag).toBeNull();
    expect(seen).toEqual([
      'click owner of a',
      'double owner of a',
      'drop owner of a',
      'update owner of a',
    ]);
  });

  it('keeps one view model while only the view config changes', () => {
    const models = new Set<GanttViewModel>();
    const Probe = (): ReactNode => {
      models.add(useGantt());
      return <p>{useGanttViewConfig().barLabel}</p>;
    };
    const chart = (barLabel: 'inside' | 'outside') => (
      <Gantt<Task> {...base} barLabel={barLabel}>
        <Probe />
      </Gantt>
    );
    const { rerender } = render(chart('inside'));

    rerender(chart('outside'));

    expect(screen.getByText('outside')).toBeInTheDocument();
    expect(models.size).toBe(1);
  });
});
