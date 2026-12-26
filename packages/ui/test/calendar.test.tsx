import { Calendar } from '@repo/ui/components/calendar';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { es } from 'react-day-picker/locale';

// "Today" must not depend on the day the suite runs. Only Date is faked, so timers stay real.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-01-15T12:00:00Z'));
});
afterEach(() => vi.useRealTimers());

const march = new Date(2026, 2, 1);
const day = (name: RegExp) => screen.getByRole('button', { name });

describe('Calendar', () => {
  it('reports the clicked day', async () => {
    const onSelect = vi.fn();
    render(<Calendar mode="single" defaultMonth={march} onSelect={onSelect} />);

    await userEvent.click(day(/March 12th, 2026/));

    expect(onSelect.mock.lastCall?.at(0)).toEqual(new Date(2026, 2, 12));
  });

  it('marks the selected day', () => {
    render(<Calendar mode="single" defaultMonth={march} selected={new Date(2026, 2, 5)} />);

    expect(day(/March 5th, 2026/)).toHaveAttribute('data-selected-single', 'true');
    expect(day(/March 6th, 2026/)).not.toHaveAttribute('data-selected-single', 'true');
  });

  it('navigates between months', async () => {
    render(<Calendar defaultMonth={march} />);

    await userEvent.click(screen.getByRole('button', { name: /next month/i }));
    expect(screen.getByRole('grid', { name: 'April 2026' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /previous month/i }));
    expect(screen.getByRole('grid', { name: 'March 2026' })).toBeInTheDocument();
  });

  it('moves focus between days with the arrow keys', async () => {
    render(<Calendar mode="single" defaultMonth={march} />);
    await userEvent.click(day(/March 12th, 2026/));

    await userEvent.keyboard('{ArrowRight}');
    expect(day(/March 13th, 2026/)).toHaveFocus();

    await userEvent.keyboard('{ArrowDown}');
    expect(day(/March 20th, 2026/)).toHaveFocus();
  });

  it('blocks disabled days', async () => {
    const onSelect = vi.fn();
    render(
      <Calendar
        mode="single"
        defaultMonth={march}
        disabled={new Date(2026, 2, 12)}
        onSelect={onSelect}
      />,
    );

    await userEvent.click(day(/March 12th, 2026/));

    expect(day(/March 12th, 2026/)).toBeDisabled();
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('marks the ends and middle of a range', () => {
    render(
      <Calendar
        mode="range"
        defaultMonth={march}
        selected={{ from: new Date(2026, 2, 9), to: new Date(2026, 2, 11) }}
      />,
    );

    expect(day(/March 9th, 2026/)).toHaveAttribute('data-range-start', 'true');
    expect(day(/March 10th, 2026/)).toHaveAttribute('data-range-middle', 'true');
    expect(day(/March 11th, 2026/)).toHaveAttribute('data-range-end', 'true');
  });

  it('numbers the weeks on request', () => {
    render(<Calendar defaultMonth={march} showWeekNumber />);

    expect(screen.getByRole('rowheader', { name: 'Week 11' })).toHaveTextContent('11');
  });

  it.each([
    [undefined, 'Mar'],
    [es, 'mar'],
  ])('names the dropdown months for locale %#', (locale, label) => {
    render(<Calendar defaultMonth={march} captionLayout="dropdown" locale={locale} />);

    expect(screen.getByRole('option', { name: label, selected: true })).toBeInTheDocument();
  });
});
