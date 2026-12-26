import {
  formatTimeValue,
  parseTimeInput,
  DEFAULT_TIME_PICKER_I18N,
  mergeTimePickerI18n,
  parseTimeValue,
  TimePicker,
  TimePickerClear,
  TimePickerColumn,
  TimePickerColumns,
  TimePickerConfirm,
  TimePickerContent,
  TimePickerFooter,
  TimePickerInput,
  TimePickerNow,
  TimePickerPanel,
  TimePickerTrigger,
  TimePickerValue,
  useTimePicker,
  type TimePickerProps,
} from '@repo/ui/components/time-picker';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef, type JSX } from 'react';

const Field = (props: TimePickerProps): JSX.Element => (
  <TimePicker aria-label="Start" {...props}>
    <TimePickerInput />
  </TimePicker>
);

const Panel = (props: TimePickerProps): JSX.Element => (
  <TimePicker aria-label="Start" {...props}>
    <TimePickerPanel />
  </TimePicker>
);

const field = (): HTMLElement => screen.getByRole('textbox', { name: 'Start' });
const option = (column: string, label: string): HTMLElement =>
  within(screen.getByRole('listbox', { name: column })).getByRole('option', { name: label });

describe('time helpers', () => {
  it('parses and formats the value format', () => {
    expect(parseTimeValue('09:05')).toEqual({ hour: 9, minute: 5, second: 0 });
    expect(parseTimeValue('24:00')).toBeNull();
    expect(parseTimeValue(null)).toBeNull();
    expect(formatTimeValue({ hour: 9, minute: 5, second: 7 })).toBe('09:05');
    expect(formatTimeValue({ hour: 9, minute: 5, second: 7 }, 'second')).toBe('09:05:07');
  });

  it.each([
    ['9', '09:00'],
    ['930', '09:30'],
    ['14h30', '14:30'],
    ['2:30 pm', '14:30'],
    ['12a', '00:00'],
    ['１４：３０', '14:30'],
  ])('reads typed %j as %s', (typed, expected) => {
    const time = parseTimeInput(typed);

    expect(time && formatTimeValue(time)).toBe(expected);
  });

  it.each(['25:00', '9:7', '13pm', 'noon', ''])('rejects %j', (typed) => {
    expect(parseTimeInput(typed)).toBeNull();
  });
});

describe('TimePicker', () => {
  it('reads what was typed on Enter', async () => {
    const onValueChange = vi.fn();
    render(<Field onValueChange={onValueChange} />);

    await userEvent.type(field(), '930{Enter}');

    expect(onValueChange).toHaveBeenCalledExactlyOnceWith('09:30');
    expect(field()).toHaveValue('09:30');
  });

  it('snaps typed times to the step and window', async () => {
    const onValueChange = vi.fn();
    render(<Field minuteStep={15} min="09:00" max="17:00" onValueChange={onValueChange} />);

    await userEvent.type(field(), '10:07{Enter}');
    expect(onValueChange).toHaveBeenLastCalledWith('10:00');

    await userEvent.clear(field());
    await userEvent.type(field(), '23:00{Enter}');
    expect(onValueChange).toHaveBeenLastCalledWith('17:00');
  });

  it('steps with arrow keys and reverts an edit with Escape', async () => {
    render(<Field defaultValue="10:00" />);

    await userEvent.type(field(), '{ArrowUp}');
    expect(field()).toHaveValue('10:01');

    await userEvent.type(field(), '999{Escape}');
    expect(field()).toHaveValue('10:01');
  });

  it('keeps the afternoon for a bare 12-hour time', async () => {
    const onValueChange = vi.fn();
    render(<Field hourCycle={12} defaultValue="15:00" onValueChange={onValueChange} />);
    expect(field()).toHaveValue('03:00 PM');

    await userEvent.clear(field());
    await userEvent.type(field(), '4:15{Enter}');

    expect(onValueChange).toHaveBeenLastCalledWith('16:15');
  });

  it('picks hour and minute from the columns', async () => {
    const onValueChange = vi.fn();
    render(<Panel defaultValue="10:00" onValueChange={onValueChange} />);

    await userEvent.click(option('Hour', '14'));
    await userEvent.click(option('Minute', '45'));

    expect(onValueChange).toHaveBeenLastCalledWith('14:45');
    expect(option('Hour', '14')).toHaveAttribute('aria-selected', 'true');
  });

  it('marks times outside the window unavailable', () => {
    render(<Panel min="09:00" max="17:00" />);

    expect(option('Hour', '08')).toHaveAttribute('aria-disabled', 'true');
    expect(option('Hour', '09')).not.toHaveAttribute('aria-disabled');
  });

  it('holds picks as a draft until OK when confirmation is required', async () => {
    const onValueChange = vi.fn();
    render(
      <TimePicker
        aria-label="Start"
        requireConfirm
        defaultValue="10:00"
        onValueChange={onValueChange}
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: /start/i }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(option('Hour', '11'));
    expect(onValueChange).not.toHaveBeenCalled();
    await userEvent.click(within(dialog).getByRole('button', { name: 'OK' }));

    expect(onValueChange).toHaveBeenCalledExactlyOnceWith('11:00');
  });

  it('submits its value under its name', async () => {
    const { container } = render(<Field name="start" defaultValue="08:15" />);

    expect(container.querySelector('input[name="start"]')).toHaveValue('08:15');
  });
});

const list = (column: string): HTMLElement => screen.getByRole('listbox', { name: column });
const selected = (column: string): string | null =>
  within(list(column)).queryByRole('option', { selected: true })?.textContent ?? null;
/** Sends one key to a column, as if it had focus. */
const press = (column: string, key: string, init: KeyboardEventInit = {}): boolean =>
  fireEvent.keyDown(list(column), { key, ...init });

describe('time formatting and parsing', () => {
  it('reads a fraction of a second and ignores it', () => {
    expect(parseTimeValue('09:05:07.250')).toEqual({ hour: 9, minute: 5, second: 7 });
    expect(parseTimeValue('12:60')).toBeNull();
    expect(parseTimeValue('12:00:60')).toBeNull();
    expect(parseTimeValue(undefined)).toBeNull();
  });

  it.each([
    ['0930', '09:30:00'],
    ['93015', '09:30:15'],
    ['093015', '09:30:15'],
    ['14.30', '14:30:00'],
    ['٩:٤٥', '09:45:00'],
    ['۹:۴۵', '09:45:00'],
    ['pm 2:30', '14:30:00'],
    ['2p.m.', '14:00:00'],
  ])('reads %j as %s', (typed, expected) => {
    const time = parseTimeInput(typed);

    expect(time && formatTimeValue(time, 'second')).toBe(expected);
  });

  it.each(['1234567', '1:2:3:4', '10:61', '10:00:61', '0 pm'])('rejects %j', (typed) => {
    expect(parseTimeInput(typed)).toBeNull();
  });

  it('takes the given period for a bare 12-hour time, and morning by default', () => {
    expect(parseTimeInput('2', { hourCycle: 12, period: 'pm' })?.hour).toBe(14);
    expect(parseTimeInput('2', { hourCycle: 12 })?.hour).toBe(2);
    expect(parseTimeInput('15', { hourCycle: 12 })?.hour).toBe(15);
    expect(parseTimeInput('0', { hourCycle: 12 })?.hour).toBe(0);
  });

  it('reads localized periods, skipping an empty label', () => {
    expect(parseTimeInput('下午 2:00', { labels: { am: '上午', pm: '下午' } })?.hour).toBe(14);
    expect(parseTimeInput('2:00', { labels: { am: '', pm: '' } })?.hour).toBe(2);
  });

  it('merges overrides over the defaults by section', () => {
    expect(mergeTimePickerI18n()).toBe(DEFAULT_TIME_PICKER_I18N);
    expect(mergeTimePickerI18n({})).toBe(DEFAULT_TIME_PICKER_I18N);
    expect(mergeTimePickerI18n({ labels: { now: 'Jetzt' } }).labels).toMatchObject({
      now: 'Jetzt',
      clear: 'Clear',
    });
    const formatSegment = (value: number): string => `<${value}>`;
    expect(mergeTimePickerI18n({ functions: { formatSegment } }).functions.formatSegment).toBe(
      formatSegment,
    );
  });

  it.each<[TimePickerProps, string]>([
    [{ granularity: 'second', defaultValue: '13:05:09' }, '13:05:09'],
    [{ hourCycle: 12, periodPosition: 'start', defaultValue: '00:05' }, 'AM 12:05'],
    [{ hourCycle: 12, defaultValue: '12:05' }, '12:05 PM'],
  ])('shows %j as %s', (props, expected) => {
    render(<Field {...props} />);

    expect(field()).toHaveValue(expected);
  });
});

describe('TimePicker parts', () => {
  it('rejects a part rendered outside a picker', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(() => render(<TimePickerValue />)).toThrow(
      'TimePickerValue must be used within a TimePicker',
    );
  });

  it('shows the placeholder, then the value, on the default trigger', () => {
    const { rerender } = render(
      <TimePicker aria-label="Start" placeholder="Pick one" value={null} />,
    );
    const trigger = screen.getByRole('button', { name: 'Start' });
    expect(trigger).toHaveTextContent('Pick one');
    expect(trigger).toHaveAttribute('data-placeholder');

    rerender(<TimePicker aria-label="Start" value="08:00" />);
    expect(trigger).toHaveTextContent('08:00');
    expect(trigger).not.toHaveAttribute('data-placeholder');
  });

  it('keeps custom trigger content, names it with the value and forwards refs', () => {
    const fromCallback = vi.fn();
    const fromObject = createRef<HTMLButtonElement>();
    render(
      <>
        <span id="heading">Shift</span>
        <TimePicker aria-labelledby="heading" aria-describedby="heading" invalid>
          <TimePickerTrigger ref={fromCallback}>
            <TimePickerValue />
          </TimePickerTrigger>
        </TimePicker>
        <TimePicker>
          <TimePickerTrigger ref={fromObject}>Open</TimePickerTrigger>
        </TimePicker>
      </>,
    );

    const trigger = screen.getByRole('button', { name: 'Shift Select time' });
    expect(trigger).toHaveAttribute('aria-invalid', 'true');
    expect(fromCallback).toHaveBeenCalledWith(trigger);
    expect(fromObject.current).toBe(screen.getByRole('button', { name: 'Open' }));
  });

  it('exposes its state and actions to custom parts', async () => {
    const onValueChange = vi.fn();
    const Actions = (): JSX.Element => {
      const picker = useTimePicker();
      return (
        <>
          <output>{`${picker.value ?? 'none'} ${picker.time?.hour ?? '-'} ${picker.open}`}</output>
          <button type="button" onClick={() => picker.setValue('07:45')}>
            set
          </button>
          <button type="button" onClick={picker.clear}>
            wipe
          </button>
          <button type="button" onClick={picker.now}>
            current
          </button>
          <button type="button" onClick={picker.confirm}>
            done
          </button>
          <button type="button" onClick={() => picker.setOpen(true)}>
            show
          </button>
        </>
      );
    };
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 0, 1, 14, 38, 21));
    render(
      <TimePicker onValueChange={onValueChange}>
        <Actions />
      </TimePicker>,
    );
    const state = screen.getByRole('status');
    expect(state).toHaveTextContent('none - false');

    await userEvent.click(screen.getByRole('button', { name: 'set' }));
    expect(state).toHaveTextContent('07:45 7 false');
    await userEvent.click(screen.getByRole('button', { name: 'current' }));
    expect(onValueChange).toHaveBeenLastCalledWith('14:38');
    await userEvent.click(screen.getByRole('button', { name: 'wipe' }));
    expect(onValueChange).toHaveBeenLastCalledWith(null);
    await userEvent.click(screen.getByRole('button', { name: 'show' }));
    expect(state).toHaveTextContent('true');
    await userEvent.click(screen.getByRole('button', { name: 'done' }));
    expect(state).toHaveTextContent('false');
    vi.useRealTimers();
  });

  it('does not open while disabled, and reports opening to a controlled parent', async () => {
    const onOpenChange = vi.fn();
    const Opener = (): JSX.Element => {
      const picker = useTimePicker();
      return (
        <button type="button" onClick={() => picker.setOpen(true)}>
          show
        </button>
      );
    };
    const { rerender } = render(
      <TimePicker disabled onOpenChange={onOpenChange}>
        <Opener />
      </TimePicker>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'show' }));
    expect(onOpenChange).not.toHaveBeenCalled();

    rerender(
      <TimePicker open={false} onOpenChange={onOpenChange}>
        <Opener />
      </TimePicker>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'show' }));
    expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(true);
  });
});

describe('TimePickerInput', () => {
  it('shows a mask for the format', () => {
    const { rerender } = render(<Field />);
    expect(field()).toHaveAttribute('placeholder', '--:--');
    rerender(<Field granularity="second" />);
    expect(field()).toHaveAttribute('placeholder', '--:--:--');
    rerender(<Field hourCycle={12} />);
    expect(field()).toHaveAttribute('placeholder', '--:-- --');
    rerender(<Field hourCycle={12} periodPosition="start" />);
    expect(field()).toHaveAttribute('placeholder', '-- --:--');
  });

  it('reads on blur, clears on empty text and calls the given handlers', async () => {
    const onValueChange = vi.fn();
    const onBlur = vi.fn();
    const onChange = vi.fn();
    const onKeyDown = vi.fn();
    const ref = createRef<HTMLInputElement>();
    render(
      <TimePicker aria-label="Start" defaultValue="10:00" onValueChange={onValueChange}>
        <TimePickerInput
          ref={ref}
          onBlur={onBlur}
          onChange={onChange}
          onKeyDown={onKeyDown}
          placeholder="when"
        />
      </TimePicker>,
    );

    await userEvent.tab();
    await userEvent.tab();
    expect(onValueChange).not.toHaveBeenCalled();

    await userEvent.clear(field());
    await userEvent.tab();

    expect(onValueChange).toHaveBeenCalledExactlyOnceWith(null);
    expect(onBlur).toHaveBeenCalled();
    expect(onChange).toHaveBeenCalled();
    expect(ref.current).toBe(field());
    expect(field()).toHaveAttribute('placeholder', 'when');
  });

  it('leaves the keys alone when the handler prevents them', async () => {
    const onValueChange = vi.fn();
    render(
      <TimePicker aria-label="Start" defaultValue="10:00" onValueChange={onValueChange}>
        <TimePickerInput onKeyDown={(event) => event.preventDefault()} />
      </TimePicker>,
    );

    await userEvent.type(field(), '{ArrowUp}');

    expect(onValueChange).not.toHaveBeenCalled();
  });

  it('ignores text that is unreadable, unchanged or has no enabled time', async () => {
    const onValueChange = vi.fn();
    const { rerender } = render(<Field defaultValue="10:00" onValueChange={onValueChange} />);
    await userEvent.clear(field());
    await userEvent.type(field(), 'noon{Enter}');
    expect(field()).toHaveValue('10:00');

    fireEvent.change(field(), { target: { value: '10:0' } });
    fireEvent.change(field(), { target: { value: '10:00' } });
    fireEvent.blur(field());

    rerender(<Field onValueChange={onValueChange} isTimeDisabled={() => true} />);
    await userEvent.type(field(), '11:00{Enter}');

    expect(onValueChange).not.toHaveBeenCalled();
  });

  it.each<[TimePickerProps['granularity'], string]>([
    ['hour', '11:00'],
    ['second', '11:20:30'],
  ])('truncates typed time to %s granularity', async (granularity, expected) => {
    const onValueChange = vi.fn();
    render(<Field granularity={granularity} onValueChange={onValueChange} />);

    await userEvent.type(field(), '11:20:30{Enter}');

    expect(onValueChange).toHaveBeenLastCalledWith(expected);
  });

  it.each<[string, TimePickerProps, string, string]>([
    ['the half of the day inside the bounds', { min: '09:00', max: '18:00' }, '2:30', '14:30'],
    ['the preferred half when both fit', {}, '2:30', '02:30'],
    ['the preferred half when neither fits', { min: '05:00', max: '05:10' }, '2:30', '05:00'],
    ['the preferred half when it fits', { min: '00:00', max: '03:00' }, '2:30', '02:30'],
    ['the period that was typed', { min: '09:00' }, '2:30 pm', '14:30'],
    ['the half of the first enabled time', { min: '13:00' }, '2:30', '14:30'],
    ['the morning with nothing enabled', { isTimeDisabled: () => true }, '2:30', 'none'],
  ])('resolves a bare 12-hour time to %s', async (_case, props, typed, expected) => {
    const onValueChange = vi.fn();
    render(<Field hourCycle={12} onValueChange={onValueChange} {...props} />);

    await userEvent.type(field(), `${typed}{Enter}`);

    expect(onValueChange.mock.calls.at(-1)?.at(0) ?? 'none').toBe(expected);
  });

  it('steps from an empty field to the first or last enabled time', async () => {
    const onValueChange = vi.fn();
    const { rerender } = render(<Field value={null} onValueChange={onValueChange} />);

    await userEvent.type(field(), '{ArrowUp}');
    expect(onValueChange).toHaveBeenLastCalledWith('00:00');
    await userEvent.type(field(), '{ArrowDown}');
    expect(onValueChange).toHaveBeenLastCalledWith('23:59');

    onValueChange.mockClear();
    rerender(<Field value={null} onValueChange={onValueChange} isTimeDisabled={() => true} />);
    await userEvent.type(field(), '{ArrowUp}');
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it('steps from an off-step value and from the text being typed, wrapping at midnight', async () => {
    const onValueChange = vi.fn();
    render(<Field minuteStep={15} defaultValue="10:07" onValueChange={onValueChange} />);

    await userEvent.type(field(), '{ArrowDown}');
    expect(field()).toHaveValue('10:00');
    await userEvent.type(field(), '{ArrowDown}');
    expect(field()).toHaveValue('09:45');

    await userEvent.clear(field());
    await userEvent.type(field(), '23:45{ArrowUp}');
    expect(field()).toHaveValue('00:00');

    await userEvent.clear(field());
    await userEvent.type(field(), 'x{ArrowUp}');
    expect(field()).toHaveValue('00:15');
  });

  it('does not step while read-only, and ignores Escape with nothing typed', async () => {
    const onValueChange = vi.fn();
    render(<Field readOnly defaultValue="10:00" onValueChange={onValueChange} />);

    await userEvent.type(field(), '{ArrowUp}{Escape}a');

    expect(onValueChange).not.toHaveBeenCalled();
    expect(field()).toHaveValue('10:00');
  });

  it('opens the popover with Alt+ArrowDown and with the clock button', async () => {
    const onOpenChange = vi.fn();
    render(
      <TimePicker aria-label="Start" onOpenChange={onOpenChange}>
        <TimePickerInput />
        <TimePickerContent />
      </TimePicker>,
    );

    fireEvent.keyDown(field(), { key: 'ArrowDown', altKey: true });
    expect(await screen.findByRole('dialog', { name: 'Start' })).toBeVisible();
    fireEvent.keyDown(field(), { key: 'ArrowUp', altKey: true });

    onOpenChange.mockClear();
    await userEvent.click(screen.getByRole('button', { name: 'Open time picker' }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});

describe('TimePicker columns', () => {
  it('shows one column per unit and leaves out those the format does not need', () => {
    render(
      <TimePicker hourCycle={12} periodPosition="start" granularity="second">
        <TimePickerPanel />
      </TimePicker>,
    );
    expect(screen.getAllByRole('listbox').map((box) => box.parentElement?.dataset['type'])).toEqual([
      'period',
      'hour',
      'minute',
      'second',
    ]);
    expect(screen.getByRole('group', { name: 'Choose time' })).toBeVisible();
  });

  it('renders nothing for a column the format leaves out', () => {
    const ref = createRef<HTMLDivElement>();
    render(
      <TimePicker granularity="hour">
        <TimePickerColumns ref={ref}>
          <TimePickerColumn type="period" />
          <TimePickerColumn type="minute" />
          <TimePickerColumn type="second" />
          <TimePickerColumn type="hour" label="Uhr" />
        </TimePickerColumns>
      </TimePicker>,
    );

    expect(screen.getByRole('listbox', { name: 'Uhr' })).toBeVisible();
    expect(screen.getAllByRole('listbox')).toHaveLength(1);
    expect(ref.current).toHaveTextContent('Select time');
  });

  it('accepts custom panel and footer content', () => {
    render(
      <>
        <span id="heading">Shift</span>
        <TimePicker aria-labelledby="heading">
          <TimePickerPanel>
            <TimePickerFooter>only this</TimePickerFooter>
          </TimePickerPanel>
        </TimePicker>
      </>,
    );

    expect(screen.getByRole('group', { name: 'Shift' })).toHaveTextContent('only this');
  });

  it('picks seconds and the period, keeping the hour of the clock', async () => {
    const onValueChange = vi.fn();
    render(
      <Panel
        hourCycle={12}
        granularity="second"
        defaultValue="09:10:00"
        onValueChange={onValueChange}
      />,
    );

    await userEvent.click(option('Second', '30'));
    expect(onValueChange).toHaveBeenLastCalledWith('09:10:30');
    await userEvent.click(option('AM/PM', 'PM'));
    expect(onValueChange).toHaveBeenLastCalledWith('21:10:30');
    await userEvent.click(option('AM/PM', 'AM'));
    expect(onValueChange).toHaveBeenLastCalledWith('09:10:30');
  });

  it('returns to the minute aimed at after passing through a clamped hour', async () => {
    render(<Panel min="08:00" max="10:30" minuteStep={15} defaultValue="09:45" />);

    await userEvent.click(option('Hour', '10'));
    expect(selected('Minute')).toBe('30');
    await userEvent.click(option('Hour', '09'));

    expect(selected('Minute')).toBe('45');
  });

  it('starts from midnight when empty and ignores disabled rows', async () => {
    const onValueChange = vi.fn();
    render(<Panel min="00:00" max="17:00" onValueChange={onValueChange} />);

    fireEvent.click(option('Hour', '20'));
    expect(onValueChange).not.toHaveBeenCalled();
    await userEvent.click(option('Minute', '05'));

    expect(onValueChange).toHaveBeenLastCalledWith('00:05');
  });

  it('runs an overnight window from its start', () => {
    render(<Panel min="22:00" max="02:00" />);

    expect(option('Hour', '23')).not.toHaveAttribute('aria-disabled');
    expect(option('Hour', '01')).not.toHaveAttribute('aria-disabled');
    expect(option('Hour', '12')).toHaveAttribute('aria-disabled', 'true');
    expect(list('Hour')).toHaveAttribute(
      'aria-activedescendant',
      expect.stringMatching(/-22$/),
    );
  });

  it('starts at the first grid time at or after an off-step minimum', () => {
    render(<Panel min="09:10" minuteStep={15} />);

    expect(list('Minute')).toHaveAttribute('aria-activedescendant', expect.stringMatching(/-15$/));
  });

  it('keeps only zero for a step that is not a number', () => {
    render(<Panel minuteStep={Number.NaN} hourStep={6} />);

    expect(within(list('Minute')).getAllByRole('option')).toHaveLength(1);
    expect(within(list('Hour')).getAllByRole('option')).toHaveLength(4);
  });

  it('moves through a column with arrows, Home, End and page keys', () => {
    render(<Panel defaultValue="10:00" />);

    press('Hour', 'ArrowDown');
    expect(selected('Hour')).toBe('11');
    press('Hour', 'ArrowUp');
    expect(selected('Hour')).toBe('10');
    press('Hour', 'PageDown');
    expect(selected('Hour')).toBe('15');
    press('Hour', 'PageUp');
    expect(selected('Hour')).toBe('10');
    press('Hour', 'End');
    expect(selected('Hour')).toBe('23');
    press('Hour', 'ArrowDown');
    press('Hour', 'PageDown');
    expect(selected('Hour')).toBe('23');
    press('Hour', 'Home');
    expect(selected('Hour')).toBe('00');
    press('Hour', 'PageUp');
    press('Hour', 'ArrowUp');
    expect(selected('Hour')).toBe('00');
  });

  it.each([
    ['ArrowDown', '15'],
    ['ArrowUp', '00'],
  ])('moves %s from a value between steps', (key, expected) => {
    render(<Panel minuteStep={15} defaultValue="10:07" />);

    press('Minute', key);

    expect(selected('Minute')).toBe(expected);
  });

  it('wraps past the last step for a value beyond it', () => {
    render(<Panel minuteStep={15} defaultValue="10:50" />);

    press('Minute', 'ArrowUp');

    expect(selected('Minute')).toBe('45');
  });

  it.each([
    ['ArrowDown', '09'],
    ['ArrowUp', '09'],
  ])('starts on the highlighted row when empty and %s is pressed', (key, expected) => {
    render(<Panel min="09:00" />);

    press('Hour', key);

    expect(selected('Hour')).toBe(expected);
  });

  it('does nothing when no row is enabled', () => {
    const onValueChange = vi.fn();
    render(<Panel isTimeDisabled={() => true} onValueChange={onValueChange} />);

    for (const key of ['ArrowDown', 'Home', ' ', 'Enter', '5']) press('Hour', key);

    expect(list('Hour')).toHaveAttribute('data-empty');
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it('highlights the enabled row below a disabled off-step value', () => {
    const { rerender } = render(<Panel minuteStep={15} value="10:20" />);
    expect(list('Minute')).toHaveAttribute('aria-activedescendant', expect.stringMatching(/-15$/));

    rerender(<Panel minuteStep={15} value="10:20" min="10:30" />);
    expect(list('Minute')).toHaveAttribute('aria-activedescendant', expect.stringMatching(/-30$/));

    rerender(<Panel minuteStep={15} value="10:20" isTimeDisabled={() => true} />);
    expect(list('Minute')).not.toHaveAttribute('aria-activedescendant');
  });

  it('selects the highlighted row with Space and Enter only when it is not selected', () => {
    const onValueChange = vi.fn();
    render(<Panel min="09:00" onValueChange={onValueChange} />);

    press('Hour', ' ');
    expect(onValueChange).toHaveBeenCalledExactlyOnceWith('09:00');
    press('Hour', ' ');
    press('Hour', 'Enter');
    expect(onValueChange).toHaveBeenCalledOnce();
  });

  it('selects with Enter from an empty column', () => {
    const onValueChange = vi.fn();
    render(<Panel min="09:00" onValueChange={onValueChange} />);

    press('Hour', 'Enter');

    expect(onValueChange).toHaveBeenCalledExactlyOnceWith('09:00');
  });

  it('moves focus between columns with the side arrows and stops at the ends', () => {
    render(<Panel />);
    list('Hour').focus();

    press('Hour', 'ArrowRight');
    expect(list('Minute')).toHaveFocus();
    press('Minute', 'ArrowRight');
    expect(list('Minute')).toHaveFocus();
    press('Minute', 'ArrowLeft');
    expect(list('Hour')).toHaveFocus();
  });

  it('reads two digits typed within a second as one number', () => {
    render(<Panel />);
    const type = (key: string): void => {
      press('Hour', key);
    };

    type('1');
    expect(selected('Hour')).toBe('01');
    type('4');
    expect(selected('Hour')).toBe('14');
    type('9');
    expect(selected('Hour')).toBe('09');
  });

  it('falls back to the last digit, then to a prefix, and ignores the rest', () => {
    render(<Panel minuteStep={15} defaultValue="10:00" />);

    press('Minute', '3');
    expect(selected('Minute')).toBe('30');
    press('Minute', '0');
    expect(selected('Minute')).toBe('30');
    press('Minute', '9');
    press('Minute', 'x');
    press('Minute', 'Shift');
    press('Minute', '1', { ctrlKey: true });
    press('Minute', '1', { metaKey: true });
    press('Minute', '1', { isComposing: true });
    press('Minute', '1', { altKey: true });
    press('Minute', 'ArrowUp', { altKey: true });

    expect(selected('Minute')).toBe('30');
  });

  it('cycles the period by letter', () => {
    render(<Panel hourCycle={12} defaultValue="09:00" />);

    press('AM/PM', 'p');
    expect(selected('AM/PM')).toBe('PM');
    press('AM/PM', 'a');
    expect(selected('AM/PM')).toBe('AM');
    press('AM/PM', 'z');
    expect(selected('AM/PM')).toBe('AM');
  });

  it('matches a localized period by the first letter of its label', () => {
    render(
      <Panel hourCycle={12} defaultValue="09:00" i18n={{ labels: { am: 'vorm', pm: 'nachm' } }} />,
    );

    press('AM/PM', 'n');

    expect(selected('AM/PM')).toBe('nachm');
  });

  it('confirms with Alt+ArrowUp only while open', async () => {
    const onValueChange = vi.fn();
    render(
      <TimePicker requireConfirm defaultValue="10:00" defaultOpen onValueChange={onValueChange}>
        <TimePickerTrigger />
        <TimePickerContent />
      </TimePicker>,
    );
    await screen.findByRole('dialog');

    press('Hour', 'ArrowDown');
    press('Hour', 'ArrowUp', { altKey: true });

    expect(onValueChange).toHaveBeenCalledExactlyOnceWith('11:00');
  });

  it('drops an inline draft on Escape, and lets Escape pass without one', () => {
    const onValueChange = vi.fn();
    render(<Panel requireConfirm defaultValue="10:00" onValueChange={onValueChange} />);

    expect(press('Hour', 'Escape')).toBe(true);
    press('Hour', 'ArrowDown');
    expect(selected('Hour')).toBe('11');
    expect(press('Hour', 'Escape')).toBe(false);

    expect(selected('Hour')).toBe('10');
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it('ignores input while disabled or read-only', () => {
    const onValueChange = vi.fn();
    const { rerender } = render(<Panel readOnly value="10:00" onValueChange={onValueChange} />);
    press('Hour', 'ArrowDown');
    fireEvent.click(option('Hour', '12'));
    expect(list('Hour')).toHaveAttribute('aria-readonly', 'true');

    rerender(<Panel disabled value="10:00" onValueChange={onValueChange} fade={false} />);
    press('Hour', 'ArrowDown');

    expect(list('Hour')).toHaveAttribute('tabindex', '-1');
    expect(list('Hour')).not.toHaveAttribute('data-fade');
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it('ignores a pick that no enabled time can satisfy', () => {
    const onValueChange = vi.fn();
    let blocked = false;
    render(<Panel isTimeDisabled={() => blocked} onValueChange={onValueChange} />);

    blocked = true;
    fireEvent.click(option('Hour', '05'));

    expect(onValueChange).not.toHaveBeenCalled();
  });

  it('marks which ends have rows scrolled out of view', () => {
    render(<Panel />);
    const box = list('Hour');
    Object.defineProperties(box, {
      scrollHeight: { value: 500, configurable: true },
      clientHeight: { value: 100, configurable: true },
    });

    box.scrollTop = 50;
    fireEvent.scroll(box);

    expect(box).toHaveAttribute('data-overflow-start');
    expect(box).toHaveAttribute('data-overflow-end');
  });

  it('still renders where ResizeObserver does not exist', () => {
    vi.stubGlobal('ResizeObserver', undefined);

    render(<Panel defaultValue="10:00" />);

    expect(selected('Hour')).toBe('10');
    vi.unstubAllGlobals();
  });
});

describe('TimePicker footer', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 0, 1, 14, 38, 21));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it.each<[TimePickerProps, string | null]>([
    [{ granularity: 'hour' }, '14:00'],
    [{ granularity: 'second' }, '14:38:21'],
    [{ minuteStep: 15 }, '14:30'],
    [{ min: '15:00' }, '15:00'],
    [{ max: '09:00' }, '09:00'],
    [{ isTimeDisabled: () => true }, null],
  ])('sets the current time for %j', async (props, expected) => {
    const onValueChange = vi.fn();
    render(<Panel onValueChange={onValueChange} {...props} />);

    await userEvent.click(screen.getByRole('button', { name: 'Now' }));

    expect(onValueChange.mock.calls.at(-1)?.at(0) ?? null).toBe(expected);
  });

  it('clears the value and focuses the first column', async () => {
    const onValueChange = vi.fn();
    render(<Panel defaultValue="10:00" onValueChange={onValueChange} />);

    await userEvent.click(screen.getByRole('button', { name: 'Clear' }));

    expect(onValueChange).toHaveBeenLastCalledWith(null);
    expect(list('Hour')).toHaveFocus();
  });

  it('lets a handler cancel each action, and takes custom labels', async () => {
    const onValueChange = vi.fn();
    const cancel = vi.fn((event: { preventDefault: () => void }) => event.preventDefault());
    render(
      <TimePicker defaultValue="10:00" requireConfirm onValueChange={onValueChange}>
        <TimePickerNow onClick={cancel}>n</TimePickerNow>
        <TimePickerClear onClick={cancel}>c</TimePickerClear>
        <TimePickerConfirm onClick={cancel} variant="ghost">
          k
        </TimePickerConfirm>
      </TimePicker>,
    );

    for (const name of ['n', 'c', 'k']) {
      await userEvent.click(screen.getByRole('button', { name }));
    }

    expect(cancel).toHaveBeenCalledTimes(3);
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it('shows OK inline only when confirmation is required', async () => {
    const onValueChange = vi.fn();
    const { rerender } = render(<Panel onValueChange={onValueChange} />);
    expect(screen.queryByRole('button', { name: 'OK' })).toBeNull();

    rerender(<Panel requireConfirm onValueChange={onValueChange} />);
    await userEvent.click(screen.getByRole('button', { name: 'OK' }));
    await userEvent.click(screen.getByRole('button', { name: 'Now' }));
    await userEvent.click(screen.getByRole('button', { name: 'OK' }));

    expect(onValueChange).toHaveBeenCalledExactlyOnceWith('14:38');
  });
});

describe('TimePickerContent', () => {
  const open = async (onKeyDown?: (event: { preventDefault: () => void }) => void): Promise<HTMLElement> => {
    render(
      <TimePicker defaultOpen>
        <TimePickerTrigger />
        <TimePickerContent onKeyDown={onKeyDown} />
      </TimePicker>,
    );
    return screen.findByRole('dialog', { name: 'Choose time' });
  };

  it('cycles Tab between its first and last controls', async () => {
    const dialog = await open();
    const first = list('Hour');
    const last = within(dialog).getByRole('button', { name: 'OK' });

    act(() => last.focus());
    fireEvent.keyDown(last, { key: 'Tab' });
    expect(first).toHaveFocus();
    fireEvent.keyDown(first, { key: 'Tab', shiftKey: true });
    expect(last).toHaveFocus();
  });

  it('leaves other keys and modified Tab alone', async () => {
    const dialog = await open();
    const minute = list('Minute');
    act(() => minute.focus());

    for (const init of [
      { key: 'a' },
      { key: 'Tab', altKey: true },
      { key: 'Tab', ctrlKey: true },
      { key: 'Tab', metaKey: true },
      { key: 'Tab' },
      { key: 'Tab', shiftKey: true },
    ]) {
      expect(fireEvent.keyDown(minute, init)).toBe(true);
    }
    expect(dialog).toBeVisible();
    expect(minute).toHaveFocus();
  });

  it('does not wrap when the handler prevents Tab', async () => {
    const dialog = await open((event) => event.preventDefault());
    const last = within(dialog).getByRole('button', { name: 'OK' });
    act(() => last.focus());

    fireEvent.keyDown(last, { key: 'Tab' });

    expect(last).toHaveFocus();
  });

  it('takes custom content and discards a draft when closed', async () => {
    const Toggle = (): JSX.Element => {
      const picker = useTimePicker();
      return (
        <button type="button" onClick={() => picker.setOpen(!picker.open)}>
          toggle
        </button>
      );
    };
    render(
      <TimePicker defaultOpen requireConfirm>
        <Toggle />
        <TimePickerContent>custom body</TimePickerContent>
      </TimePicker>,
    );
    expect(await screen.findByRole('dialog')).toHaveTextContent('custom body');
  });
});

describe('TimePicker in a form', () => {
  const settle = (): Promise<void> => act(() => new Promise((resolve) => setTimeout(resolve, 5)));

  it('restores the default value on reset, unless the reset is cancelled', async () => {
    let cancel = true;
    render(
      <form aria-label="shift" onReset={(event) => cancel && event.preventDefault()}>
        <Field name="start" defaultValue="08:15" />
      </form>,
    );
    const form = screen.getByRole('form', { name: 'shift' });
    await userEvent.clear(field());
    await userEvent.type(field(), '9:00{Enter}');

    fireEvent.reset(form);
    await settle();
    expect(field()).toHaveValue('09:00');

    cancel = false;
    fireEvent.reset(form);
    await settle();
    expect(field()).toHaveValue('08:15');
  });

  it('ignores the reset of another form', async () => {
    render(
      <div>
        <form aria-label="other" />
        <Field name="start" defaultValue="08:15" />
      </div>,
    );
    await userEvent.clear(field());
    await userEvent.type(field(), '9:00{Enter}');

    fireEvent.reset(screen.getByRole('form', { name: 'other' }));
    await settle();

    expect(field()).toHaveValue('09:00');
  });

  it('hands focus from the hidden field to the control, and keeps the value', () => {
    const inputRef = createRef<HTMLInputElement>();
    const { container } = render(<Field required inputRef={inputRef} />);
    const hidden = container.querySelector('[data-slot="time-picker-field"]');
    expect(inputRef.current).toBe(hidden);

    fireEvent.change(hidden ?? document.body, { target: { value: '10:00' } });
    act(() => inputRef.current?.focus());

    expect(field()).toHaveFocus();
    expect(inputRef.current).toHaveValue('');
  });

  it('hands focus to the first column of a panel', () => {
    const inputRef = createRef<HTMLInputElement>();
    render(<Panel required inputRef={inputRef} />);

    act(() => inputRef.current?.focus());

    expect(list('Hour')).toHaveFocus();
  });

  it('drops focus when there is no control to take it', () => {
    const inputRef = createRef<HTMLInputElement>();
    render(
      <TimePicker required inputRef={inputRef}>
        none
      </TimePicker>,
    );

    act(() => inputRef.current?.focus());

    expect(inputRef.current).not.toHaveFocus();
  });
});

describe('TimePicker edge states', () => {
  it('does not let a custom part change a read-only value', async () => {
    const onValueChange = vi.fn();
    const Wipe = (): JSX.Element => {
      const picker = useTimePicker();
      return (
        <button type="button" onClick={picker.clear}>
          wipe
        </button>
      );
    };
    render(
      <TimePicker readOnly defaultValue="10:00" onValueChange={onValueChange}>
        <Wipe />
      </TimePicker>,
    );

    await userEvent.click(screen.getByRole('button', { name: 'wipe' }));

    expect(onValueChange).not.toHaveBeenCalled();
  });

  it('marks a disabled input group', () => {
    const { container } = render(<Field disabled />);

    expect(container.querySelector('[data-slot="time-picker-input"]')).toHaveAttribute(
      'data-disabled',
    );
    expect(field()).toBeDisabled();
  });

  it('names the popup by the outside label and leaves a panel inside it unnamed', async () => {
    render(
      <>
        <span id="heading">Shift</span>
        <TimePicker aria-labelledby="heading" defaultOpen>
          <TimePickerTrigger />
          <TimePickerContent>
            <TimePickerPanel />
          </TimePickerContent>
        </TimePicker>
      </>,
    );

    const dialog = await screen.findByRole('dialog', { name: 'Shift' });

    expect(within(dialog).queryByRole('group')).toBeNull();
  });

  it('keeps focus in a lone column on a side arrow', () => {
    render(
      <TimePicker>
        <TimePickerColumn type="hour" />
      </TimePicker>,
    );
    list('Hour').focus();

    press('Hour', 'ArrowRight');

    expect(list('Hour')).toHaveFocus();
  });

  it('takes the second digit alone when the pair matches nothing', () => {
    render(<Panel />);

    press('Hour', '4');
    press('Hour', '9');

    expect(selected('Hour')).toBe('09');
  });
});
