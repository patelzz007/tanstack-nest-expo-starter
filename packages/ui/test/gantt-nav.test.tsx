import { Gantt, useGanttState, type GanttProps } from '@repo/ui/components/gantt/gantt';
import {
  GANTT_SCALES,
  GanttDatePicker,
  GanttNav,
  GanttNavNext,
  GanttNavPrev,
  GanttNavToday,
  GanttScaleSwitcher,
  GanttTitle,
  GanttToolbar,
} from '@repo/ui/components/gantt/gantt-nav';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { renderToString } from 'react-dom/server';

// Views read the clock (today, the now line, past bars), so what these tests reach would
// otherwise depend on the day they run. A Wednesday inside the fixtures' month.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-03-18T12:00:00Z') });
});
afterEach(() => {
  vi.useRealTimers();
});

const day = (iso: string): Date => new Date(`${iso}T00:00:00Z`);
const show = (children: ReactNode, props: GanttProps = {}) =>
  render(
    <Gantt timeZone="UTC" defaultScale="month" defaultDate={day('2026-03-18')} {...props}>
      {children}
    </Gantt>,
  );
const button = (name: string | RegExp): HTMLElement => screen.getByRole('button', { name });
const tooltip = (text: string): Promise<HTMLElement> =>
  screen.findByText(text, {}, { timeout: 3000 });

afterEach(() => vi.useRealTimers());

describe('GanttNav', () => {
  it('composes the default toolbar, sized and pinned by the view config', () => {
    const { container } = show(<GanttNav />, {
      stickyNav: true,
      navButtonSize: 'default',
      classNames: { nav: 'custom-nav' },
    });

    expect(container.querySelector('[data-slot="gantt-nav"]')).toHaveClass('sticky', 'custom-nav');
    expect(screen.getByText('March 2026')).toHaveAttribute('aria-live', 'polite');
    expect(button('Next')).toBeInTheDocument();
    expect(GANTT_SCALES).toEqual(['day', 'week', 'month', 'quarter', 'year']);
  });

  it('is a plain shell when given children', () => {
    show(<GanttNav>custom</GanttNav>);

    expect(screen.getByText('custom')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('names no date in server markup', () => {
    const markup = renderToString(
      <Gantt timeZone="UTC">
        <GanttNavToday />
        <GanttTitle />
      </Gantt>,
    );

    expect(markup).toContain('Today');
    expect(markup).not.toMatch(/\d{4}/);
  });

  it('accepts custom content, titles and toolbar slots', async () => {
    show(
      <>
        <GanttNavPrev tooltip={null}>back</GanttNavPrev>
        <GanttNavNext tooltip="forward a month">on</GanttNavNext>
        <GanttNavToday tooltip={null}>now</GanttNavToday>
        <GanttTitle format={({ title }) => `Period: ${title}`} />
        <GanttToolbar className="extra">tools</GanttToolbar>
      </>,
    );

    await userEvent.click(button('Next'));
    expect(screen.getByText('Period: April 2026')).toBeInTheDocument();
    await userEvent.click(button('Previous'));
    expect(screen.getByText('Period: March 2026')).toBeInTheDocument();
    expect(screen.getByText('tools')).toHaveClass('extra');
    expect(screen.getByText('now')).toBeInTheDocument();
  });

  it.each([
    ['Previous', <GanttNavPrev key="p" />],
    ['Next', <GanttNavNext key="n" />],
  ])('hints %s on hover', async (name, control) => {
    show(control);

    await userEvent.hover(button(name));

    expect(await tooltip(name)).toBeInTheDocument();
  });

  it('shows custom tooltips', async () => {
    show(
      <>
        <GanttNavPrev tooltip="older" />
        <GanttNavNext tooltip="newer" />
      </>,
    );

    await userEvent.hover(button('Previous'));
    expect(await tooltip('older')).toBeInTheDocument();
    await userEvent.hover(button('Next'));
    expect(await tooltip('newer')).toBeInTheDocument();
  });

  it('jumps to today and hints the date in the gantt zone', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: day('2026-08-05') });
    show(
      <>
        <GanttNavToday />
        <GanttTitle />
      </>,
    );

    await userEvent.hover(button('Today'));
    expect(await tooltip('Wednesday, August 5, 2026')).toBeInTheDocument();
    await userEvent.click(button('Today'));

    expect(screen.getByText('August 2026')).toBeInTheDocument();
    expect(button('Today')).toHaveAttribute('data-active', 'true');
  });
});

describe('GanttScaleSwitcher', () => {
  it('offers the given scales and switches to the picked one', async () => {
    show(<GanttScaleSwitcher scales={['week', 'year']} />);

    await userEvent.click(button('Select view'));
    expect(await screen.findAllByRole('menuitem')).toHaveLength(2);
    await userEvent.click(screen.getByRole('menuitem', { name: 'Year' }));

    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
    expect(button('Select view')).toHaveTextContent('Year');
  });

  it.each([
    [undefined, 'Select view'],
    ['Zoom level', 'Zoom level'],
  ])('hints on hover with %s', async (content, expected) => {
    show(<GanttScaleSwitcher tooltip={content}>view</GanttScaleSwitcher>);

    await userEvent.hover(button('Select view'));
    expect(await tooltip(expected)).toBeInTheDocument();
    await userEvent.unhover(button('Select view'));

    await waitFor(() => expect(screen.queryByText(expected)).not.toBeInTheDocument());
  });

  it('stays quiet on keyboard focus and when disabled', async () => {
    show(<GanttScaleSwitcher tooltip={null} />);

    await userEvent.tab();
    await userEvent.hover(button('Select view'));

    expect(button('Select view')).toHaveFocus();
    expect(screen.queryByText('Select view')).not.toBeInTheDocument();
  });
});

describe('GanttDatePicker', () => {
  it('goes to the picked day and closes, ignoring a deselection', async () => {
    const onDateChange = vi.fn<(date: Date) => void>();
    const Hoisted = () => {
      const calendar = useGanttState({
        timeZone: 'UTC',
        defaultScale: 'month',
        defaultDate: day('2026-03-18'),
        onDateChange,
      });
      return (
        <Gantt calendar={calendar}>
          <GanttDatePicker />
        </Gantt>
      );
    };
    render(<Hoisted />);

    await userEvent.click(button('Go to date'));
    // clicking the selected day deselects it: nothing to go to
    await userEvent.click(await screen.findByRole('button', { name: /March 18th, 2026/ }));
    expect(onDateChange).not.toHaveBeenCalled();
    await userEvent.click(button(/March 25th, 2026/));

    expect(onDateChange.mock.lastCall?.at(0)?.getTime()).toBe(day('2026-03-25').getTime());
    await waitFor(() => expect(screen.queryByRole('grid')).not.toBeInTheDocument());
  });
});
