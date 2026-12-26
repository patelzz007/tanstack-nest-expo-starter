import {
  ColorPicker,
  ColorPickerArea,
  ColorPickerChannelInput,
  ColorPickerContent,
  ColorPickerCopy,
  ColorPickerFields,
  ColorPickerInput,
  ColorPickerTrigger,
  type ColorPickerChannel,
  type ColorPickerProps,
} from '@repo/ui/components/color-picker';
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef, type JSX } from 'react';

const Root = ({ children, ...props }: ColorPickerProps): JSX.Element => (
  <ColorPicker aria-label="Fill" {...props}>
    {children}
  </ColorPicker>
);

const type = (element: Element, value: string): boolean =>
  fireEvent.change(element, { target: { value } });

const press = (element: Element, key: string, init: KeyboardEventInit = {}): boolean =>
  fireEvent.keyDown(element, { key, ...init });

/** Types a value and leaves the field, which reads it. */
const enter = (element: Element, value: string): void => {
  type(element, value);
  fireEvent.blur(element);
};

/** What the browser's computed style paints, for text `parseColor` cannot read by itself. */
const stubBrowserColors = (paint: (parentColor: string) => string): void => {
  vi.spyOn(CSS, 'supports').mockReturnValue(true);
  vi.spyOn(window, 'getComputedStyle').mockImplementation((element) => {
    const painted = document.createElement('div');
    painted.style.color = paint(element.parentElement?.style.color ?? '');
    return painted.style;
  });
};

afterEach(() => {
  vi.restoreAllMocks();
  Reflect.deleteProperty(navigator, 'clipboard');
});

describe('ColorPickerChannelInput', () => {
  const field = (channel: ColorPickerChannel | 'hex', onValueChange = vi.fn()): HTMLElement => {
    render(
      <Root alpha defaultValue="#33669980" onValueChange={onValueChange}>
        <ColorPickerChannelInput channel={channel} />
      </Root>,
    );
    return screen.getByRole(channel === 'hex' ? 'textbox' : 'spinbutton');
  };

  it.each<[ColorPickerChannel, string, string]>([
    ['red', '100', '#64669980'],
    ['red', '50%', '#80669980'],
    ['red', '999', '#ff669980'],
    ['green', '-5', '#33009980'],
    ['hue', '-30', '#99336680'],
    ['hue', '0.5turn', '#33999980'],
    ['hue', '200grad', '#33999980'],
    ['hue', '3.14159265rad', '#33999980'],
    ['hue', '180 deg', '#33999980'],
    ['hue', '180°', '#33999980'],
    ['lightness', '50,0', '#4080bf80'],
    ['alpha', '100', '#336699'],
    ['alpha', '25%', '#33669940'],
  ])('reads %s typed as %s', (channel, text, expected) => {
    const onValueChange = vi.fn();
    const input = field(channel, onValueChange);

    enter(input, text);

    expect(onValueChange).toHaveBeenCalledExactlyOnceWith(expected);
  });

  it.each<[ColorPickerChannel | 'hex', string]>([
    ['red', 'abc'],
    ['red', '5deg'],
    ['hue', '50%'],
    ['red', '9'.repeat(400)],
    ['hex', 'zz'],
    ['hex', '12'],
  ])('rejects %s typed as %s and restores the field', (channel, text) => {
    const onValueChange = vi.fn();
    const input = field(channel, onValueChange);
    const before = input.getAttribute('value') ?? '';

    enter(input, text);

    expect(onValueChange).not.toHaveBeenCalled();
    expect(input).toHaveValue(before);
  });

  it.each<[string, string]>([
    ['ff0000', '#ff000080'],
    ['#f00', '#ff000080'],
    ['f00f', '#ff0000'],
    ['ff000040', '#ff000040'],
  ])('reads hex %s, keeping the opacity unless it carries its own', (text, expected) => {
    const onValueChange = vi.fn();
    const input = field('hex', onValueChange);

    enter(input, text);

    expect(onValueChange).toHaveBeenCalledExactlyOnceWith(expected);
  });

  it('commits nothing when left as it was', () => {
    const onValueChange = vi.fn();
    const input = field('red', onValueChange);

    fireEvent.blur(input);
    type(input, '5');
    enter(input, '51');

    expect(onValueChange).not.toHaveBeenCalled();
  });

  it.each<[ColorPickerChannel, string, boolean, string]>([
    ['red', 'ArrowUp', false, '#34669980'],
    ['red', 'ArrowDown', true, '#29669980'],
    ['red', 'PageUp', false, '#3d669980'],
    ['red', 'PageDown', false, '#29669980'],
    ['alpha', 'ArrowDown', true, '#33669966'],
    ['hue', 'ArrowUp', true, '#33559980'],
  ])('steps %s with %s (shift %s)', (channel, key, shiftKey, expected) => {
    const onValueChange = vi.fn();
    const input = field(channel, onValueChange);

    press(input, key, { shiftKey });

    expect(onValueChange).toHaveBeenCalledExactlyOnceWith(expected);
  });

  it('steps chroma by a thousandth', () => {
    render(
      <Root format="oklch" defaultValue="oklch(50% 0.1 250)">
        <ColorPickerChannelInput channel="chroma" />
      </Root>,
    );
    const input = screen.getByRole('spinbutton');

    press(input, 'ArrowUp');

    expect(input).toHaveValue('0.101');
  });

  it('does not step from text it cannot read, on other keys, hex or read-only', () => {
    const onValueChange = vi.fn();
    const { rerender } = render(
      <Root defaultValue="#336699" onValueChange={onValueChange}>
        <ColorPickerChannelInput channel="red" />
        <ColorPickerChannelInput channel="hex" />
      </Root>,
    );
    press(screen.getByRole('textbox'), 'ArrowUp');
    press(screen.getByRole('spinbutton'), 'a');
    type(screen.getByRole('spinbutton'), 'abc');
    press(screen.getByRole('spinbutton'), 'ArrowUp');
    rerender(
      <Root readOnly defaultValue="#336699" onValueChange={onValueChange}>
        <ColorPickerChannelInput channel="red" />
      </Root>,
    );
    press(screen.getByRole('spinbutton'), 'ArrowUp');

    expect(onValueChange).not.toHaveBeenCalled();
  });

  it('reads on Enter and reverts on Escape', () => {
    const onValueChange = vi.fn();
    const outer = vi.fn();
    document.addEventListener('keydown', outer);
    const input = field('red', onValueChange);

    type(input, '9');
    press(input, 'Escape');
    expect(input).toHaveValue('51');
    expect(outer).not.toHaveBeenCalled();
    type(input, '9');
    press(input, 'a');
    press(document.body, 'Escape');
    expect(input).toHaveValue('9');
    press(input, 'Enter');

    expect(onValueChange).toHaveBeenCalledExactlyOnceWith('#09669980');
    document.removeEventListener('keydown', outer);
  });

  it("calls the caller's handlers and ref, and honours a cancelled key", () => {
    const onChange = vi.fn();
    const onBlur = vi.fn();
    const ref = createRef<HTMLInputElement>();
    const onValueChange = vi.fn();
    render(
      <Root defaultValue="#336699" onValueChange={onValueChange}>
        <ColorPickerChannelInput
          channel="red"
          ref={ref}
          onChange={onChange}
          onBlur={onBlur}
          onKeyDown={(event) => event.preventDefault()}
        />
      </Root>,
    );
    const input = screen.getByRole('spinbutton');

    press(input, 'ArrowUp');
    expect(onValueChange).not.toHaveBeenCalled();
    enter(input, '10');

    expect(ref.current).toBe(input);
    expect(onChange).toHaveBeenCalledOnce();
    expect(onBlur).toHaveBeenCalledOnce();
  });

  it('keeps a text selection for the browser and copies otherwise', () => {
    const writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    render(
      <Root defaultValue="#336699">
        <ColorPickerChannelInput channel="hex" />
      </Root>,
    );
    const input = screen.getByRole<HTMLInputElement>('textbox');

    input.setSelectionRange(0, 3);
    press(input, 'c', { ctrlKey: true });
    expect(writeText).not.toHaveBeenCalled();
    input.setSelectionRange(0, 0);
    press(input, 'c', { ctrlKey: true });

    expect(writeText).toHaveBeenCalledExactlyOnceWith('#336699');
  });
});

describe('ColorPickerFields', () => {
  const inputs = (): string[] =>
    [...document.querySelectorAll<HTMLInputElement>('[data-channel]')].map((input) => input.value);

  it.each<['hex' | 'rgb' | 'hsl' | 'hsb' | 'oklch', string[]]>([
    ['hex', ['336699', '50%']],
    ['rgb', ['51', '102', '153', '50%']],
    ['hsl', ['210', '50', '40', '50%']],
    ['hsb', ['210', '67', '60', '50%']],
    ['oklch', ['49.9', '0.099', '250.4', '50%']],
  ])('shows the channels of %s', (format, expected) => {
    render(
      <Root alpha defaultValue="#33669980">
        <ColorPickerFields defaultFormat={format} />
      </Root>,
    );

    expect(inputs()).toEqual(expected);
  });

  it('switches format from its menu and tells the caller', async () => {
    const onFormatChange = vi.fn();
    const onValueChange = vi.fn();
    render(
      <Root defaultValue="#336699" onValueChange={onValueChange}>
        <ColorPickerFields onFormatChange={onFormatChange} />
        <ColorPickerCopy />
      </Root>,
    );
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: 'Color format, HEX' }));
    const item = await screen.findByRole('menuitemradio', { name: /RGB/ });
    expect(item).toHaveTextContent('51 102 153');
    await user.click(item);

    expect(onFormatChange).toHaveBeenCalledExactlyOnceWith('rgb');
    expect(inputs()).toEqual(['51', '102', '153']);
    expect(onValueChange).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Copy color' }));
    await expect(navigator.clipboard.readText()).resolves.toBe('rgb(51 102 153)');
  });

  it('leaves a controlled format to the caller', async () => {
    const onFormatChange = vi.fn();
    render(
      <Root defaultValue="#336699">
        <ColorPickerFields format="hex" onFormatChange={onFormatChange} />
      </Root>,
    );
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: 'Color format, HEX' }));
    await user.click(await screen.findByRole('menuitemradio', { name: /HSL/ }));

    expect(onFormatChange).toHaveBeenCalledExactlyOnceWith('hsl');
    expect(inputs()).toEqual(['336699']);
  });

  it('hides the menu when there is one format', () => {
    render(
      <Root defaultValue="#336699">
        <ColorPickerFields formats={['hex']} />
      </Root>,
    );

    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('is marked disabled with its picker', () => {
    render(
      <Root disabled>
        <ColorPickerFields />
      </Root>,
    );

    expect(document.querySelector('[data-slot="color-picker-fields"]')).toHaveAttribute(
      'data-disabled',
    );
  });
});

describe('ColorPickerInput', () => {
  const box = (): HTMLInputElement => screen.getByRole<HTMLInputElement>('textbox');

  it('opens the popover with Alt+ArrowDown after reading the text', async () => {
    const onValueChange = vi.fn();
    const onOpenChange = vi.fn();
    render(
      <Root defaultValue="#000000" onValueChange={onValueChange} onOpenChange={onOpenChange}>
        <ColorPickerInput />
        <ColorPickerContent />
      </Root>,
    );

    type(box(), 'red');
    press(box(), 'ArrowDown');
    expect(onOpenChange).not.toHaveBeenCalled();
    await act(async () => {
      press(box(), 'ArrowDown', { altKey: true });
    });

    expect(onValueChange).toHaveBeenCalledExactlyOnceWith('#ff0000');
    expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(true);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('reverts on Escape, copies on Ctrl+C and ignores a cancelled key', () => {
    const writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    const onValueChange = vi.fn();
    const ref = createRef<HTMLInputElement>();
    const onChange = vi.fn();
    const onBlur = vi.fn();
    const { rerender } = render(
      <Root defaultValue="#336699" onValueChange={onValueChange}>
        <ColorPickerInput ref={ref} onChange={onChange} onBlur={onBlur} placeholder="Any" />
      </Root>,
    );

    type(box(), 'red');
    press(box(), 'Escape');
    expect(box()).toHaveValue('#336699');
    press(box(), 'c', { ctrlKey: true });
    enter(box(), '#336699');
    rerender(
      <Root defaultValue="#336699" onValueChange={onValueChange}>
        <ColorPickerInput ref={ref} onKeyDown={(event) => event.preventDefault()} />
      </Root>,
    );
    type(box(), 'red');
    press(box(), 'Enter');

    expect(ref.current).toBe(box());
    expect(onChange).toHaveBeenCalledOnce();
    expect(onBlur).toHaveBeenCalledOnce();
    expect(writeText).toHaveBeenCalledExactlyOnceWith('#336699');
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it('commits nothing when the text is edited back to the value', () => {
    const onValueChange = vi.fn();
    render(
      <Root defaultValue="#336699" onValueChange={onValueChange}>
        <ColorPickerInput />
      </Root>,
    );

    type(box(), '#336');
    enter(box(), '#336699');

    expect(onValueChange).not.toHaveBeenCalled();
    expect(box()).toHaveValue('#336699');
  });

  it('carries the disabled and invalid state', () => {
    render(
      <Root disabled invalid>
        <ColorPickerInput />
      </Root>,
    );

    expect(box()).toBeDisabled();
    expect(box()).toHaveAttribute('aria-invalid', 'true');
    expect(box()).toHaveAttribute('placeholder', 'Select color');
  });

  it('asks the browser to read a color it cannot', () => {
    stubBrowserColors(() => 'rgb(10, 20, 30)');
    const onValueChange = vi.fn();
    render(
      <Root onValueChange={onValueChange}>
        <ColorPickerInput />
      </Root>,
    );

    enter(box(), 'color-mix(in srgb, red, blue)');

    expect(onValueChange).toHaveBeenCalledExactlyOnceWith('#0a141e');
    expect(document.querySelector('body > div[style*="none"]')).not.toBeInTheDocument();
  });

  it('rejects a color that only repeats what it inherits', () => {
    stubBrowserColors((inherited) => inherited);
    const onValueChange = vi.fn();
    render(
      <Root onValueChange={onValueChange}>
        <ColorPickerInput />
      </Root>,
    );

    enter(box(), 'var(--missing)');

    expect(onValueChange).not.toHaveBeenCalled();
  });

  it('never asks the browser about a CSS-wide keyword', () => {
    stubBrowserColors(() => 'rgb(1, 1, 1)');
    const onValueChange = vi.fn();
    render(
      <Root onValueChange={onValueChange}>
        <ColorPickerInput />
      </Root>,
    );

    enter(box(), 'currentColor');

    expect(onValueChange).not.toHaveBeenCalled();
    expect(CSS.supports).not.toHaveBeenCalled();
  });
});

describe('ColorPickerContent and ColorPickerTrigger', () => {
  const open = (): Promise<HTMLElement> => screen.findByRole('dialog');

  it('keeps Tab inside the popover', async () => {
    render(
      <Root defaultOpen defaultValue="#336699">
        <ColorPickerTrigger />
        <ColorPickerContent>
          <button type="button">first</button>
          <ColorPickerArea />
          <button type="button">last</button>
        </ColorPickerContent>
      </Root>,
    );
    await open();
    const first = screen.getByRole('button', { name: 'first' });
    const last = screen.getByRole('button', { name: 'last' });

    act(() => last.focus());
    press(last, 'Tab', { altKey: true });
    press(last, 'Tab', { ctrlKey: true });
    press(last, 'Tab', { metaKey: true });
    press(last, 'x');
    expect(last).toHaveFocus();
    press(last, 'Tab');
    expect(first).toHaveFocus();
    press(first, 'Tab', { shiftKey: true });
    expect(last).toHaveFocus();
    act(() => screen.getByRole('slider').focus());
    press(screen.getByRole('slider'), 'Tab');
    press(screen.getByRole('slider'), 'Tab', { shiftKey: true });

    expect(screen.getByRole('slider')).toHaveFocus();
  });

  it('copes with a popover that has nothing to focus, and a cancelled key', async () => {
    const onKeyDown = vi.fn();
    const { rerender } = render(
      <Root defaultOpen>
        <ColorPickerContent onKeyDown={onKeyDown}>text</ColorPickerContent>
      </Root>,
    );
    press(await open(), 'Tab');
    press(await open(), 'Tab', { shiftKey: true });
    rerender(
      <Root defaultOpen>
        <ColorPickerContent onKeyDown={(event) => event.preventDefault()}>text</ColorPickerContent>
      </Root>,
    );
    press(await open(), 'Tab');

    expect(onKeyDown).toHaveBeenCalledTimes(2);
  });

  it('is named by the label of its picker, or a default', async () => {
    const { rerender } = render(
      <ColorPicker defaultOpen>
        <ColorPickerContent />
      </ColorPicker>,
    );
    expect(await open()).toHaveAccessibleName('Choose color');
    rerender(
      <>
        <span id="name">Paint</span>
        <ColorPicker defaultOpen aria-labelledby="name">
          <ColorPickerContent />
        </ColorPicker>
      </>,
    );

    expect(await open()).toHaveAccessibleName('Paint');
  });

  it('widens the popover for the opacity field', async () => {
    render(
      <Root alpha defaultOpen>
        <ColorPickerContent />
      </Root>,
    );

    expect(await open()).toHaveClass('[--color-picker-content-width:--spacing(96)]');
  });

  it('keeps custom trigger content, its ref and its key handler', () => {
    const writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    const ref = createRef<HTMLButtonElement>();
    const onKeyDown = vi.fn();
    render(
      <>
        <span id="name">Paint</span>
        <ColorPicker defaultValue="#336699" aria-describedby="name" invalid id="paint">
          <ColorPickerTrigger ref={ref} aria-labelledby="name" onKeyDown={onKeyDown}>
            custom
          </ColorPickerTrigger>
        </ColorPicker>
      </>,
    );
    const trigger = screen.getByRole('button');

    press(trigger, 'c', { ctrlKey: true });

    expect(trigger).toHaveAccessibleName('Paint custom');
    expect(trigger).toHaveAttribute('aria-invalid', 'true');
    expect(trigger).toHaveAttribute('id', 'paint');
    expect(ref.current).toBe(trigger);
    expect(onKeyDown).toHaveBeenCalledOnce();
    expect(writeText).toHaveBeenCalledOnce();
  });

  it('lets a caller cancel the copy shortcut on the trigger', () => {
    const writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    render(
      <Root defaultValue="#336699">
        <ColorPickerTrigger onKeyDown={(event) => event.preventDefault()} />
      </Root>,
    );

    press(screen.getByRole('button'), 'c', { ctrlKey: true });

    expect(writeText).not.toHaveBeenCalled();
  });
});
