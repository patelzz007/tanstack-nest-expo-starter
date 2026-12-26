// A consumer owns the ScrollArea component, so the view must survive one that marks no viewport,
// or one that has not rendered anything inside it.
import { Gantt, type GanttProps } from '@repo/ui/components/gantt/gantt';
import { GanttView } from '@repo/ui/components/gantt/gantt-view';
import { act, fireEvent, render, screen } from '@testing-library/react';

// Views read the clock (today, the now line, past bars), so what these tests reach would
// otherwise depend on the day they run. A Wednesday inside the fixtures' month.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-03-18T12:00:00Z') });
});
afterEach(() => {
  vi.useRealTimers();
});

const replacement = vi.hoisted(() => ({ mode: 'unmarked' }));

vi.mock('@repo/ui/components/scroll-area', () => ({
  ScrollArea: ({ children }: React.PropsWithChildren): React.JSX.Element =>
    replacement.mode === 'unmarked' ? (
      <div>{children}</div>
    ) : (
      <div data-slot="scroll-area-viewport" />
    ),
  ScrollBar: (): null => null,
}));

// The view reaches past the wrapper for this part, which needs the real viewport around it.
vi.mock('@base-ui/react/scroll-area', () => ({
  ScrollArea: {
    Content: ({ children }: React.PropsWithChildren): React.JSX.Element => <div>{children}</div>,
  },
}));

const at = (iso: string): Date => new Date(`${iso}T00:00:00Z`);

const Chart = (props: GanttProps): React.JSX.Element => (
  <Gantt
    timeZone="UTC"
    defaultDate={at('2026-03-18')}
    defaultScale="month"
    resources={[{ id: 'brief', title: 'Project brief' }]}
    {...props}
  >
    <GanttView />
  </Gantt>
);

const nextFrame = (): Promise<void> =>
  act(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => {
          resolve();
        });
      }),
  );

describe.each(['unmarked', 'empty'])('GanttView with an %s scroll area', (mode) => {
  beforeEach(() => {
    replacement.mode = mode;
  });

  it('still zooms, pans and changes period', async () => {
    const onZoomChange = vi.fn();
    const onDateChange = vi.fn();
    const { rerender, unmount } = render(
      <Chart onZoomChange={onZoomChange} onDateChange={onDateChange} />,
    );
    const pane = document.querySelector('[data-slot="gantt-timeline-pane"]');
    const viewport = pane?.querySelector('[data-slot="scroll-area-viewport"]');

    await nextFrame();
    fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }));
    if (viewport) fireEvent.wheel(viewport, { deltaY: -100, ctrlKey: true });
    const header = document.querySelector('[data-slot="gantt-timeline-header"]');
    if (header) fireEvent.pointerDown(header, { pointerId: 1, button: 0 });
    rerender(
      <Chart date={at('2026-05-01')} onZoomChange={onZoomChange} onDateChange={onDateChange} />,
    );
    await nextFrame();

    expect(onZoomChange).toHaveBeenNthCalledWith(1, 1.25);
    expect(screen.getByRole('button', { name: 'Zoom out' })).not.toHaveAttribute('aria-disabled');
    expect(onDateChange).not.toHaveBeenCalled();
    expect(unmount).not.toThrow();
  });

  it('does not extend a range it cannot read off the axis', () => {
    vi.spyOn(Element.prototype, 'scrollWidth', 'get').mockReturnValue(1000);
    vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(400);
    const onRangeChange = vi.fn();
    render(<Chart onRangeChange={onRangeChange} />);
    const viewport = document.querySelector(
      '[data-slot="gantt-timeline-pane"] [data-slot="scroll-area-viewport"]',
    );
    const reported = onRangeChange.mock.calls.length;

    if (viewport) {
      fireEvent.keyDown(viewport, { key: 'ArrowLeft' });
      fireEvent.scroll(viewport);
    }

    expect(onRangeChange).toHaveBeenCalledTimes(reported);
    vi.restoreAllMocks();
  });
});
