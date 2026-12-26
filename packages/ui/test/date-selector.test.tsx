import {
  DateSelector,
  formatDateValue,
  type DateSelectorProps,
  type DateSelectorValue,
} from '@repo/ui/components/date-selector';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';

const Controlled = ({
  initial,
  onChange,
  ...props
}: DateSelectorProps & { initial?: DateSelectorValue }) => {
  const [value, setValue] = useState(initial);
  return (
    <DateSelector
      showTwoMonths={false}
      {...props}
      value={value}
      onChange={(next) => {
        setValue(next);
        onChange?.(next);
      }}
    />
  );
};

const MARCH: DateSelectorValue = { period: 'day', operator: 'is', startDate: new Date(2025, 2, 5) };

const day = (date: string) => screen.getByRole('button', { name: new RegExp(`${date}, 2025`) });
const field = () => screen.getByRole('textbox');

describe('formatDateValue', () => {
  it.each<[DateSelectorValue, string]>([
    [
      {
        period: 'day',
        operator: 'between',
        startDate: new Date(2025, 0, 2),
        endDate: new Date(2025, 0, 9),
      },
      '01/02/2025 - 01/09/2025',
    ],
    [{ period: 'month', operator: 'is', year: 2025, month: 0 }, 'Jan 2025'],
    [{ period: 'quarter', operator: 'is', year: 2025, quarter: 3 }, 'Q4 2025'],
    [
      {
        period: 'year',
        operator: 'between',
        rangeStart: { year: 2020, value: 0 },
        rangeEnd: { year: 2022, value: 0 },
      },
      '2020 - 2022',
    ],
    [{ period: 'half-year', operator: 'is' }, ''],
  ])('formats %o', (value, expected) => {
    expect(formatDateValue(value)).toBe(expected);
  });
});

describe('DateSelector', () => {
  it('selects a day and clears it', async () => {
    const onChange = vi.fn();
    render(<Controlled initial={MARCH} onChange={onChange} />);
    expect(field()).toHaveValue('03/05/2025');

    await userEvent.click(day('March 12th'));
    expect(field()).toHaveValue('03/12/2025');
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ startDate: new Date(2025, 2, 12) }),
    );

    await userEvent.click(field().nextElementSibling ?? document.body);
    expect(field()).toHaveValue('');
  });

  it.each(['10th', '25th'])(
    'orders the two ends of a range when March %s is clicked second',
    (second) => {
      render(
        <Controlled
          initial={{ ...MARCH, operator: 'between', startDate: new Date(2025, 2, 20) }}
        />,
      );

      // Hovering redraws the calendar, so the button is looked up again before the click.
      fireEvent.mouseOver(day(`March ${second}`));
      fireEvent.click(day(`March ${second}`));

      expect(field()).toHaveValue(
        second === '10th' ? '03/10/2025 - 03/20/2025' : '03/20/2025 - 03/25/2025',
      );
    },
  );

  it('completes a range backwards from the keyboard, with no hover', async () => {
    render(
      <Controlled initial={{ ...MARCH, operator: 'between', startDate: new Date(2025, 2, 20) }} />,
    );

    day('March 10th').focus();
    await userEvent.keyboard('{Enter}');

    expect(field()).toHaveValue('03/10/2025 - 03/20/2025');
  });

  it('moves between months', async () => {
    render(<Controlled initial={MARCH} />);

    await userEvent.click(screen.getByRole('button', { name: 'Next month' }));

    expect(screen.getByText('April 2025')).toBeInTheDocument();
  });

  it('clears the selection when the operator changes', async () => {
    const onChange = vi.fn();
    render(<Controlled initial={MARCH} onChange={onChange} />);

    await userEvent.click(screen.getByRole('tab', { name: 'before' }));

    expect(field()).toHaveValue('');
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ operator: 'before', startDate: undefined }),
    );
  });

  it('picks a quarter from the period grid', async () => {
    render(<Controlled minYear={2025} maxYear={2025} />);

    await userEvent.click(screen.getByRole('tab', { name: /quarter/i }));
    await userEvent.click(screen.getByRole('button', { name: 'Q3' }));

    expect(field()).toHaveValue('Q3 2025');
  });

  it('parses typed text when an input hint is given, and drops junk on blur', async () => {
    const onChange = vi.fn();
    render(<Controlled inputHint="Try Q4" onChange={onChange} />);

    await userEvent.type(field(), 'Q2 2024');
    expect(onChange).toHaveBeenLastCalledWith({
      period: 'quarter',
      operator: 'is',
      year: 2024,
      quarter: 1,
    });
    await userEvent.tab();
    expect(field()).toHaveValue('Q2 2024');

    await userEvent.clear(field());
    await userEvent.type(field(), 'junk');
    await userEvent.tab();
    expect(field()).toHaveValue('Q2 2024');
  });

  it('honours periodTypes, presetMode and allowRange', () => {
    render(<DateSelector periodTypes={['month', 'year']} presetMode="after" allowRange={false} />);

    expect(screen.queryByRole('tab', { name: 'between' })).not.toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'after' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: /month/i })).toHaveAttribute('aria-selected', 'true');
    expect(screen.queryByRole('tab', { name: /quarter/i })).not.toBeInTheDocument();
  });

  it('offers the current year by default', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2027, 0, 15));
    render(<DateSelector defaultPeriodType="year" />);
    vi.useRealTimers();

    expect(screen.getByRole('button', { name: '2027' })).toBeInTheDocument();
  });
});
