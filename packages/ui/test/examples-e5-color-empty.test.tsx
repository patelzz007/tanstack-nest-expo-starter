import type { ColorPickerProps } from '@repo/ui/components/color-picker';
import type * as ColorPickerModule from '@repo/ui/components/color-picker';
/*
 * A picker's value and color are typed `| null`, and these examples have no control that
 * clears them. The picker is wrapped here so a test can report "no color" through its public
 * callbacks and see what each example shows.
 */
import { Pattern as Overlay } from '@repo/ui/components/examples/c-color-picker-4';
import { Pattern as LabelColor } from '@repo/ui/components/examples/c-color-picker-5';
import { Pattern as PrimaryToken } from '@repo/ui/components/examples/c-color-picker-6';
import { Pattern as Converter } from '@repo/ui/components/examples/c-color-picker-7';
import { Pattern as Brush } from '@repo/ui/components/examples/c-color-picker-9';
import { Pattern as Inspector } from '@repo/ui/components/examples/c-color-picker-12';
import { Pattern as ContrastChecker } from '@repo/ui/components/examples/c-color-picker-13';
import { Pattern as BrandScale } from '@repo/ui/components/examples/c-color-picker-14';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { JSX } from 'react';

const picker = vi.hoisted(() => {
  const rendered: ColorPickerProps[] = [];
  return { rendered, noColor: false, unparsable: false };
});

vi.mock('@repo/ui/components/color-picker', async (importOriginal) => {
  const actual = await importOriginal<typeof ColorPickerModule>();
  return {
    ...actual,
    ColorPicker: (props: ColorPickerProps): JSX.Element => {
      picker.rendered.push(props);
      return <actual.ColorPicker {...props} />;
    },
    useColorPicker: (): ReturnType<typeof actual.useColorPicker> => {
      const api = actual.useColorPicker();
      return picker.noColor ? { ...api, color: null } : api;
    },
    parseColor: (value: string | null): ReturnType<typeof actual.parseColor> =>
      picker.unparsable && value?.startsWith('oklch') ? null : actual.parseColor(value),
  };
});

beforeEach(() => {
  picker.rendered.length = 0;
  picker.noColor = false;
  picker.unparsable = false;
});

/** The props the picker with this id (or the only one) was last rendered with. */
const latest = (id?: string): ColorPickerProps | undefined =>
  picker.rendered.findLast((props) => props.id === id || id === undefined);

const report = (value: string | null, id?: string): void => {
  act(() => latest(id)?.onValueChange?.(value));
};

describe('color picker examples without a color', () => {
  it('leaves the banner untinted', () => {
    const { container } = render(<Overlay />);

    report(null);

    const tint = container.querySelector('[aria-hidden="true"].absolute');
    expect(tint?.getAttribute('style') ?? '').not.toContain('rgb');
  });

  it('leaves the label preview unstyled', () => {
    render(<LabelColor />);

    report(null);

    expect(screen.getByText('Needs design')).not.toHaveAttribute(
      'style',
      expect.stringContaining('background-color'),
    );
  });

  it('keeps the theme untouched and says the variable is none', () => {
    render(<PrimaryToken />);

    report(null);

    expect(screen.getByRole('textbox', { name: 'CSS variable' })).toHaveValue('--primary: none;');
    const preview = screen.getByRole('button', { name: 'Save changes' }).parentElement;
    expect(preview?.getAttribute('style') ?? '').not.toContain('--primary');
  });

  it('lists no value in any format', () => {
    picker.noColor = true;
    render(<Converter />);

    expect(screen.getAllByText('None', { selector: 'code' })).toHaveLength(5);
  });

  it('leaves the inspector triggers blank', () => {
    picker.noColor = true;
    render(<Inspector />);

    expect(screen.queryByText('6366F1')).not.toBeInTheDocument();
  });

  it('adds nothing to the recent colors', async () => {
    const user = userEvent.setup();
    render(<Brush />);
    await user.click(screen.getByRole('button', { name: /Brush color/ }));

    act(() => latest('brush-color')?.onValueCommit?.(null));

    expect(screen.getAllByRole('option')).toHaveLength(4);
  });

  it('rates no contrast until both colors are set', () => {
    render(<ContrastChecker />);

    report(null, 'contrast-text');
    expect(screen.getByText('None')).toBeInTheDocument();
    expect(screen.getAllByText('Fail')).toHaveLength(3);

    report('#000000', 'contrast-text');
    report(null, 'contrast-background');
    expect(screen.getByText('None')).toBeInTheDocument();
  });

  it('builds no scale from a color it cannot convert', () => {
    picker.unparsable = true;
    render(<BrandScale />);

    expect(screen.getByRole('button', { name: 'Copy CSS' })).toBeDisabled();
    expect(screen.queryByRole('listitem')).not.toBeInTheDocument();
  });
});
