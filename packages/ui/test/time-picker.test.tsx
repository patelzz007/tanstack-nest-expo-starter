import {
  formatTimeValue,
  parseTimeInput,
  parseTimeValue,
  TimePicker,
  TimePickerInput,
  TimePickerPanel,
  type TimePickerProps,
} from '@repo/ui/components/time-picker';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const Field = (props: TimePickerProps) => (
  <TimePicker aria-label="Start" {...props}>
    <TimePickerInput />
  </TimePicker>
);

const Panel = (props: TimePickerProps) => (
  <TimePicker aria-label="Start" {...props}>
    <TimePickerPanel />
  </TimePicker>
);

const field = () => screen.getByRole('textbox', { name: 'Start' });
const option = (column: string, label: string) =>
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
