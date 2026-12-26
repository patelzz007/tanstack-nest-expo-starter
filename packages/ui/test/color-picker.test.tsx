import {
  ColorPicker,
  ColorPickerInput,
  ColorPickerPanel,
  formatColor,
  getContrastRatio,
  getForegroundColor,
  isColorInSrgb,
  parseColor,
  type ColorPickerFormat,
  type ColorPickerProps,
} from '@repo/ui/components/color-picker';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const convert = (input: string, format: ColorPickerFormat): string => {
  const color = parseColor(input);
  if (!color) throw new Error(`unreadable ${input}`);
  return formatColor(color, format);
};

const Inline = (props: ColorPickerProps) => (
  <ColorPicker aria-label="Fill" {...props}>
    <ColorPickerPanel />
  </ColorPicker>
);

const Field = (props: ColorPickerProps) => (
  <ColorPicker aria-label="Fill" {...props}>
    <ColorPickerInput />
  </ColorPicker>
);

describe('color helpers', () => {
  it.each<[string, ColorPickerFormat, string]>([
    ['#f00', 'rgb', 'rgb(255 0 0)'],
    ['rgb(0, 128, 255)', 'hex', '#0080ff'],
    ['#ff0000', 'hsl', 'hsl(0 100% 50%)'],
    ['#ff0000', 'hsb', 'hsb(0 100% 100%)'],
    ['#ff000080', 'rgb', 'rgb(255 0 0 / 0.5)'],
    ['transparent', 'hex', '#00000000'],
  ])('writes %s as %s', (input, format, expected) => {
    expect(convert(input, format)).toBe(expected);
  });

  it('round-trips hex through oklch exactly', () => {
    expect(convert(convert('#3b82f6', 'oklch'), 'hex')).toBe('#3b82f6');
  });

  it('rejects unreadable input', () => {
    expect(parseColor('nope')).toBeNull();
    expect(parseColor('   ')).toBeNull();
    expect(parseColor(null)).toBeNull();
  });

  it('measures contrast and chooses a readable text color', () => {
    expect(getContrastRatio('#000', '#fff')).toBeCloseTo(21, 5);
    expect(getContrastRatio('nope', '#fff')).toBeNull();
    expect(getForegroundColor('#111111')).toBe('#ffffff');
    expect(getForegroundColor('#fafafa')).toBe('#0a0a0a');
    expect(getForegroundColor('nope')).toBeNull();
  });

  it('knows which colors fit sRGB', () => {
    const wide = parseColor('oklch(70% 0.4 150)');
    const narrow = parseColor('#336699');
    if (!wide || !narrow) throw new Error('unreadable');

    expect(isColorInSrgb(wide)).toBe(false);
    expect(isColorInSrgb(narrow)).toBe(true);
  });
});

describe('ColorPicker', () => {
  it('commits a typed color on Enter in the chosen format', async () => {
    const onValueChange = vi.fn();
    const onValueCommit = vi.fn();
    render(
      <Field
        defaultValue="#000000"
        format="rgb"
        onValueChange={onValueChange}
        onValueCommit={onValueCommit}
      />,
    );
    const input = screen.getByRole('textbox', { name: 'Fill' });

    await userEvent.clear(input);
    await userEvent.type(input, '#ff8800{Enter}');

    expect(onValueChange).toHaveBeenCalledExactlyOnceWith('rgb(255 136 0)');
    expect(onValueCommit).toHaveBeenCalledExactlyOnceWith('rgb(255 136 0)');
  });

  it('ignores text it cannot read and empties on a blank field', async () => {
    const onValueChange = vi.fn();
    render(<Field defaultValue="#112233" onValueChange={onValueChange} />);
    const input = screen.getByRole('textbox', { name: 'Fill' });

    await userEvent.clear(input);
    await userEvent.type(input, 'zzz{Enter}');
    expect(onValueChange).not.toHaveBeenCalled();
    expect(input).toHaveValue('#112233');

    await userEvent.clear(input);
    await userEvent.tab();
    expect(onValueChange).toHaveBeenCalledExactlyOnceWith(null);
  });

  it('changes brightness and saturation from the area with arrow keys', () => {
    const onValueChange = vi.fn();
    render(<Inline defaultValue="#ff0000" onValueChange={onValueChange} />);
    const area = screen.getByRole('slider', { name: /saturation|color/i });
    expect(area).toHaveAttribute('aria-valuenow', '100');

    fireEvent.keyDown(area, { key: 'ArrowLeft' });

    expect(area).toHaveAttribute('aria-valuenow', '99');
    expect(onValueChange).toHaveBeenLastCalledWith('#ff0303');
  });

  it('picks a preset swatch and marks it selected', async () => {
    const onValueChange = vi.fn();
    render(
      <Inline
        defaultValue="#000000"
        swatches={['#ef4444', '#22c55e']}
        onValueChange={onValueChange}
      />,
    );
    const first = screen.getByRole('option', { name: /red$/ });
    const second = screen.getByRole('option', { name: /green$/ });

    await userEvent.click(second);

    expect(onValueChange).toHaveBeenCalledExactlyOnceWith('#22c55e');
    expect(second).toHaveAttribute('aria-selected', 'true');
    expect(first).toHaveAttribute('aria-selected', 'false');
  });

  it('does not change when read-only', async () => {
    const onValueChange = vi.fn();
    render(
      <Inline
        readOnly
        defaultValue="#000000"
        swatches={['#ef4444']}
        onValueChange={onValueChange}
      />,
    );

    await userEvent.click(screen.getByRole('option'));

    expect(onValueChange).not.toHaveBeenCalled();
  });

  it('submits its value in a form and restores it on reset', async () => {
    const { container } = render(
      <form>
        <Inline name="fill" defaultValue="#000000" swatches={['#ef4444']} />
        <button type="reset">Reset</button>
      </form>,
    );
    const field = container.querySelector('input[name="fill"]');

    await userEvent.click(screen.getByRole('option'));
    expect(field).toHaveValue('#ef4444');

    await userEvent.click(screen.getByRole('button', { name: 'Reset' }));
    await vi.waitFor(() => expect(field).toHaveValue('#000000'));
  });

  it('opens a dialog from its default trigger', async () => {
    const onOpenChange = vi.fn();
    render(<ColorPicker aria-label="Fill" defaultValue="#336699" onOpenChange={onOpenChange} />);
    const trigger = screen.getByRole('button', { name: /fill/i });
    expect(trigger).toHaveTextContent('#336699');

    await userEvent.click(trigger);

    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(onOpenChange).toHaveBeenCalledWith(true);
  });
});
