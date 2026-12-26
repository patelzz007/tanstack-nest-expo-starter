import {
  ColorPicker,
  ColorPickerArea,
  ColorPickerClear,
  ColorPickerCopy,
  ColorPickerEyeDropper,
  ColorPickerSlider,
  ColorPickerWheel,
  useColorPicker,
  type ColorPickerChannel,
  type ColorPickerColorSpace,
  type ColorPickerProps,
} from '@repo/ui/components/color-picker';
import { act, fireEvent, render, screen } from '@testing-library/react';
import type { JSX } from 'react';
import { renderToString } from 'react-dom/server';

const Root = ({ children, ...props }: ColorPickerProps): JSX.Element => (
  <ColorPicker aria-label="Fill" {...props}>
    {children}
  </ColorPicker>
);

/** Gives an element a layout box, which jsdom does not compute. */
const box = (element: Element, x: number, y: number, width: number, height: number): void => {
  vi.spyOn(element, 'getBoundingClientRect').mockReturnValue(new DOMRect(x, y, width, height));
};

const child = (element: Element, slot: string): Element => {
  const found = element.querySelector(`[data-slot="${slot}"]`);
  if (!found) throw new Error(`no ${slot}`);
  return found;
};

const press = (element: Element, key: string, init: KeyboardEventInit = {}): boolean =>
  fireEvent.keyDown(element, { key, ...init });

const at = (clientX: number, clientY: number, pointerId = 1): PointerEventInit => ({
  clientX,
  clientY,
  pointerId,
  button: 0,
});

/** A clipboard that records writes; `refuse` stands for a denied permission. */
const stubClipboard = (refuse = false): ReturnType<typeof vi.fn> => {
  const writeText = vi.fn(() => (refuse ? Promise.reject(new Error('denied')) : Promise.resolve()));
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  return writeText;
};

afterEach(() => {
  vi.restoreAllMocks();
  Reflect.deleteProperty(navigator, 'clipboard');
  delete window.EyeDropper;
});

describe('ColorPickerArea', () => {
  it.each<[string, boolean, string]>([
    ['ArrowRight', false, 'hsb(0 51% 50%)'],
    ['ArrowLeft', true, 'hsb(0 40% 50%)'],
    ['ArrowUp', false, 'hsb(0 50% 51%)'],
    ['ArrowDown', true, 'hsb(0 50% 40%)'],
    ['PageUp', false, 'hsb(0 50% 60%)'],
    ['PageDown', false, 'hsb(0 50% 40%)'],
    ['Home', false, 'hsb(0 0% 50%)'],
    ['End', false, 'hsb(0 100% 50%)'],
  ])('moves on %s (shift %s)', (key, shiftKey, expected) => {
    const onValueCommit = vi.fn();
    render(
      <Root format="hsb" defaultValue="hsb(0 50% 50%)" onValueCommit={onValueCommit}>
        <ColorPickerArea />
      </Root>,
    );

    press(screen.getByRole('slider'), key, { shiftKey });

    expect(onValueCommit).toHaveBeenCalledExactlyOnceWith(expected);
  });

  it('ignores other keys, read-only state and a cancelled key', () => {
    const onValueChange = vi.fn();
    const { rerender } = render(
      <Root defaultValue="#808080" onValueChange={onValueChange}>
        <ColorPickerArea />
      </Root>,
    );
    press(screen.getByRole('slider'), 'a');
    rerender(
      <Root readOnly defaultValue="#808080" onValueChange={onValueChange}>
        <ColorPickerArea />
      </Root>,
    );
    press(screen.getByRole('slider'), 'End');
    fireEvent.pointerDown(screen.getByRole('slider'), at(0, 0));
    rerender(
      <Root defaultValue="#808080" onValueChange={onValueChange}>
        <ColorPickerArea onKeyDown={(event) => event.preventDefault()} />
      </Root>,
    );
    press(screen.getByRole('slider'), 'End');

    expect(onValueChange).not.toHaveBeenCalled();
  });

  it('leaves the tab order while disabled', () => {
    render(
      <Root disabled>
        <ColorPickerArea />
      </Root>,
    );

    expect(screen.getByRole('slider')).toHaveAttribute('tabindex', '-1');
    expect(screen.getByRole('slider')).toHaveAttribute('aria-disabled', 'true');
  });

  it('follows one pointer through a drag and commits on release', () => {
    const onValueChange = vi.fn();
    const onValueCommit = vi.fn();
    render(
      <Root
        format="hsb"
        defaultValue="hsb(0 0% 0%)"
        onValueChange={onValueChange}
        onValueCommit={onValueCommit}
      >
        <ColorPickerArea />
      </Root>,
    );
    const area = screen.getByRole('slider');
    box(area, 0, 0, 200, 100);

    fireEvent.pointerDown(area, { ...at(100, 50), button: 2 });
    expect(onValueChange).not.toHaveBeenCalled();
    fireEvent.pointerDown(area, at(100, 50));
    expect(area).toHaveAttribute('data-dragging');
    fireEvent.pointerMove(area, at(0, 0, 9));
    fireEvent.pointerUp(area, at(0, 0, 9));
    fireEvent.pointerMove(area, at(300, -20));
    expect(onValueCommit).not.toHaveBeenCalled();
    fireEvent.pointerUp(area, at(300, -20));

    expect(area).not.toHaveAttribute('data-dragging');
    expect(onValueCommit).toHaveBeenCalledExactlyOnceWith('hsb(0 100% 100%)');
  });

  it('commits once when a key press interrupts a drag', () => {
    const onValueCommit = vi.fn();
    render(
      <Root defaultValue="#808080" onValueCommit={onValueCommit}>
        <ColorPickerArea />
      </Root>,
    );
    const area = screen.getByRole('slider');
    box(area, 0, 0, 100, 100);

    fireEvent.pointerDown(area, at(50, 50));
    press(area, 'End');
    fireEvent.pointerCancel(area, at(50, 50));

    expect(onValueCommit).toHaveBeenCalledOnce();
  });

  it('treats a box with no size as its origin', () => {
    const onValueChange = vi.fn();
    render(
      <Root format="hsb" defaultValue="hsb(0 50% 50%)" onValueChange={onValueChange}>
        <ColorPickerArea />
      </Root>,
    );

    fireEvent.pointerDown(screen.getByRole('slider'), at(10, 10));

    expect(onValueChange).toHaveBeenCalledExactlyOnceWith('hsb(0 0% 100%)');
  });
});

describe('ColorPickerSlider', () => {
  it.each<[ColorPickerChannel, ColorPickerColorSpace | undefined, string, string, string]>([
    ['hue', undefined, '360', '210', '210°, blue'],
    ['hue', 'oklch', '360', '250.433', '250°, blue'],
    ['saturation', 'hsl', '100', '50', '50%'],
    ['brightness', 'rgb', '100', '60', '60%'],
    ['lightness', undefined, '100', '40', '40%'],
    ['lightness', 'oklch', '100', '49.931', '50%'],
    ['chroma', undefined, '0.4', '0.099', '0.099'],
    ['red', undefined, '255', '51', '51'],
    ['green', 'hsl', '255', '102', '102'],
    ['blue', undefined, '255', '153', '153'],
    ['alpha', 'hsl', '100', '100', '100%'],
  ])('reads %s in %s space', (channel, colorSpace, max, now, text) => {
    render(
      <Root alpha defaultValue="#336699">
        <ColorPickerSlider channel={channel} colorSpace={colorSpace} />
      </Root>,
    );
    const slider = screen.getByRole('slider');

    expect(slider).toHaveAttribute('aria-valuemax', max);
    expect(slider).toHaveAttribute('aria-valuenow', now);
    expect(slider).toHaveAttribute('aria-valuetext', text);
    expect(slider.style.background).toContain('linear-gradient(to right');
  });

  it('reads an RGB channel from a value given in another space', () => {
    render(
      <Root defaultValue="hsl(210 50% 40%)">
        <ColorPickerSlider channel="blue" />
      </Root>,
    );

    expect(screen.getByRole('slider')).toHaveAttribute('aria-valuenow', '153');
  });

  it('gives a gray a colorful OKLCH hue track', () => {
    render(
      <Root defaultValue="#808080">
        <ColorPickerSlider channel="hue" colorSpace="oklch" />
      </Root>,
    );
    const colors = screen.getByRole('slider').style.background.match(/rgb\([^)]*\)/g);

    expect(colors).toHaveLength(13);
    expect(new Set(colors).size).toBeGreaterThan(6);
  });

  it('steps with the keys, clamped to its range', () => {
    const onValueChange = vi.fn();
    render(
      <Root format="rgb" defaultValue="#fa0000" onValueChange={onValueChange}>
        <ColorPickerSlider channel="red" />
      </Root>,
    );
    const slider = screen.getByRole('slider');

    press(slider, 'End');
    press(slider, 'ArrowDown', { shiftKey: true });
    press(slider, 'Home');
    press(slider, 'x');

    expect(onValueChange.mock.calls).toEqual([['rgb(255 0 0)'], ['rgb(245 0 0)'], ['rgb(0 0 0)']]);
  });

  it('does nothing when read-only, cancelled or disabled', () => {
    const onValueChange = vi.fn();
    const { rerender } = render(
      <Root readOnly defaultValue="#336699" onValueChange={onValueChange}>
        <ColorPickerSlider channel="red" />
      </Root>,
    );
    press(screen.getByRole('slider'), 'End');
    rerender(
      <Root defaultValue="#336699" onValueChange={onValueChange}>
        <ColorPickerSlider channel="red" onKeyDown={(event) => event.preventDefault()} />
      </Root>,
    );
    press(screen.getByRole('slider'), 'End');
    rerender(
      <Root disabled defaultValue="#336699" onValueChange={onValueChange}>
        <ColorPickerSlider channel="red" />
      </Root>,
    );

    expect(screen.getByRole('slider')).toHaveAttribute('tabindex', '-1');
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it('insets a horizontal drag by half the thumb', () => {
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(20);
    const onValueChange = vi.fn();
    render(
      <Root format="rgb" defaultValue="#000000" onValueChange={onValueChange}>
        <ColorPickerSlider channel="red" />
      </Root>,
    );
    const slider = screen.getByRole('slider');
    box(slider, 0, 0, 275, 10);

    fireEvent.pointerDown(slider, at(61, 0));

    expect(onValueChange).toHaveBeenCalledExactlyOnceWith('rgb(51 0 0)');
  });

  it('runs a vertical track bottom to top', () => {
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(20);
    const onValueChange = vi.fn();
    render(
      <Root alpha format="rgb" defaultValue="#000000" onValueChange={onValueChange}>
        <ColorPickerSlider channel="alpha" orientation="vertical" />
      </Root>,
    );
    const slider = screen.getByRole('slider');
    box(slider, 0, 0, 10, 120);

    fireEvent.pointerDown(slider, at(0, 85));

    expect(slider.style.background).toContain('linear-gradient(to top');
    expect(onValueChange).toHaveBeenCalledExactlyOnceWith('rgb(0 0 0 / 0.25)');
  });

  it('uses the whole track when there is no thumb to inset by', () => {
    const onValueChange = vi.fn();
    render(
      <Root format="rgb" defaultValue="#000000" onValueChange={onValueChange}>
        <ColorPickerSlider channel="red" />
      </Root>,
    );
    const slider = screen.getByRole('slider');
    box(slider, 0, 0, 255, 10);
    child(slider, 'color-picker-slider-thumb').remove();

    fireEvent.pointerDown(slider, at(51, 0));

    expect(onValueChange).toHaveBeenCalledExactlyOnceWith('rgb(51 0 0)');
  });
});

describe('ColorPickerWheel', () => {
  const wheel = (): HTMLElement => screen.getByRole('slider', { name: 'Hue' });

  it.each<[string, string]>([
    ['ArrowRight', 'hsb(101 100% 100%)'],
    ['ArrowLeft', 'hsb(99 100% 100%)'],
    ['Home', 'hsb(0 100% 100%)'],
    ['End', 'hsb(359 100% 100%)'],
  ])('turns on %s', (key, expected) => {
    const onValueChange = vi.fn();
    render(
      <Root format="hsb" defaultValue="hsb(100 100% 100%)" onValueChange={onValueChange}>
        <ColorPickerWheel />
      </Root>,
    );

    press(wheel(), key);

    expect(onValueChange).toHaveBeenCalledExactlyOnceWith(expected);
  });

  it('ignores other keys, cancelled keys and read-only state', () => {
    const onValueChange = vi.fn();
    const { rerender } = render(
      <Root defaultValue="#ff0000" onValueChange={onValueChange}>
        <ColorPickerWheel />
      </Root>,
    );
    press(wheel(), 'x');
    rerender(
      <Root readOnly defaultValue="#ff0000" onValueChange={onValueChange}>
        <ColorPickerWheel />
      </Root>,
    );
    press(wheel(), 'End');
    rerender(
      <Root defaultValue="#ff0000" onValueChange={onValueChange}>
        <ColorPickerWheel onKeyDown={(event) => event.preventDefault()} />
      </Root>,
    );
    press(wheel(), 'End');
    rerender(
      <Root disabled defaultValue="#ff0000" onValueChange={onValueChange}>
        <ColorPickerWheel />
      </Root>,
    );

    expect(wheel()).toHaveAttribute('tabindex', '-1');
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it('starts a drag on the ring and not inside the hole', () => {
    const onValueChange = vi.fn();
    render(
      <Root format="hsb" defaultValue="hsb(0 100% 100%)" onValueChange={onValueChange}>
        <ColorPickerWheel />
      </Root>,
    );
    box(wheel(), 0, 0, 200, 200);
    box(child(wheel(), 'color-picker-wheel-thumb'), 95, 5, 10, 10);

    fireEvent.pointerDown(wheel(), at(100, 100));
    expect(onValueChange).not.toHaveBeenCalled();
    fireEvent.pointerDown(wheel(), at(190, 100));

    expect(onValueChange).toHaveBeenCalledExactlyOnceWith('hsb(90 100% 100%)');
  });

  it('starts anywhere when there is no thumb to measure the ring by', () => {
    const onValueChange = vi.fn();
    render(
      <Root format="hsb" defaultValue="hsb(0 100% 100%)" onValueChange={onValueChange}>
        <ColorPickerWheel />
      </Root>,
    );
    box(wheel(), 0, 0, 200, 200);
    child(wheel(), 'color-picker-wheel-thumb').remove();

    fireEvent.pointerDown(wheel(), at(100, 110));

    expect(onValueChange).toHaveBeenCalledExactlyOnceWith('hsb(180 100% 100%)');
  });

  it('places children in its hole', () => {
    render(
      <Root>
        <ColorPickerWheel>
          <span>inside</span>
        </ColorPickerWheel>
      </Root>,
    );

    expect(screen.getByText('inside')).toBeInTheDocument();
  });
});

describe('ColorPickerEyeDropper', () => {
  const stubEyeDropper = (open: () => Promise<{ sRGBHex: string }>): void => {
    window.EyeDropper = class {
      public open = open;
    };
  };

  const dropper = (): HTMLElement =>
    screen.getByRole('button', { name: 'Pick a color from the screen' });

  it('renders nothing without browser support, or on the server', () => {
    render(
      <Root>
        <ColorPickerEyeDropper />
      </Root>,
    );
    expect(screen.queryByRole('button')).not.toBeInTheDocument();

    stubEyeDropper(() => Promise.resolve({ sRGBHex: '#ffffff' }));

    expect(
      renderToString(
        <Root>
          <ColorPickerEyeDropper />
        </Root>,
      ),
    ).not.toContain('color-picker-eye-dropper');
  });

  it('takes the sampled color and keeps the opacity', async () => {
    stubEyeDropper(() => Promise.resolve({ sRGBHex: '#ff0000' }));
    const onValueCommit = vi.fn();
    render(
      <Root alpha defaultValue="#00000080" onValueCommit={onValueCommit}>
        <ColorPickerEyeDropper />
      </Root>,
    );

    await act(async () => {
      fireEvent.click(dropper());
    });

    expect(onValueCommit).toHaveBeenCalledExactlyOnceWith('#ff000080');
  });

  it.each<[string, () => Promise<{ sRGBHex: string }>]>([
    ['the sampler is cancelled', () => Promise.reject(new DOMException('x', 'AbortError'))],
    ['the sample is unreadable', () => Promise.resolve({ sRGBHex: 'nope' })],
  ])('keeps the value when %s', async (_, open) => {
    stubEyeDropper(open);
    const onValueChange = vi.fn();
    render(
      <Root onValueChange={onValueChange}>
        <ColorPickerEyeDropper />
      </Root>,
    );

    await act(async () => {
      fireEvent.click(dropper());
    });

    expect(onValueChange).not.toHaveBeenCalled();
  });

  it('lets a caller cancel sampling and replace the icon', async () => {
    const open = vi.fn(() => Promise.resolve({ sRGBHex: '#ffffff' }));
    stubEyeDropper(open);
    render(
      <Root>
        <ColorPickerEyeDropper
          variant="outline"
          size="sm"
          onClick={(event) => event.preventDefault()}
        >
          sample
        </ColorPickerEyeDropper>
      </Root>,
    );
    expect(dropper()).toHaveTextContent('sample');

    await act(async () => {
      fireEvent.click(dropper());
    });

    expect(open).not.toHaveBeenCalled();
  });
});

describe('copying', () => {
  const status = (): HTMLElement => screen.getByRole('status');

  it('confirms a copy for a moment', async () => {
    vi.useFakeTimers();
    const writeText = stubClipboard();
    render(
      <Root defaultValue="#336699">
        <ColorPickerCopy />
      </Root>,
    );

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Copy color' }));
    });

    expect(writeText).toHaveBeenCalledExactlyOnceWith('#336699');
    expect(status()).toHaveTextContent('Copied');
    expect(screen.getByRole('button', { name: 'Copied' })).toHaveAttribute('data-copied');
    act(() => {
      vi.advanceTimersByTime(1500);
    });
    expect(status()).toBeEmptyDOMElement();
    vi.useRealTimers();
  });

  it('copies the asked format, and confirms nothing when refused or cancelled', async () => {
    const writeText = stubClipboard(true);
    render(
      <Root defaultValue="#336699">
        <ColorPickerCopy format="rgb" variant="outline" size="sm">
          copy it
        </ColorPickerCopy>
        <ColorPickerCopy aria-label="cancelled" onClick={(event) => event.preventDefault()} />
      </Root>,
    );

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Copy color' }));
      fireEvent.click(screen.getByRole('button', { name: 'cancelled' }));
    });

    expect(writeText).toHaveBeenCalledExactlyOnceWith('rgb(51 102 153)');
    expect(status()).toBeEmptyDOMElement();
  });

  it('does nothing without a value or without a clipboard', () => {
    const writeText = stubClipboard();
    const { unmount } = render(
      <Root>
        <ColorPickerCopy disabled={false} />
      </Root>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Copy color' }));
    expect(writeText).not.toHaveBeenCalled();
    unmount();
    Reflect.deleteProperty(navigator, 'clipboard');
    render(
      <Root defaultValue="#000">
        <ColorPickerCopy />
      </Root>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Copy color' }));

    expect(status()).toBeEmptyDOMElement();
  });

  it.each<[string, KeyboardEventInit]>([
    ['Ctrl+C', { ctrlKey: true }],
    ['Cmd+C', { metaKey: true }],
  ])('copies on %s from a control', (_, modifiers) => {
    const writeText = stubClipboard();
    render(
      <Root defaultValue="#336699">
        <ColorPickerArea />
        <ColorPickerSlider channel="hue" />
        <ColorPickerWheel />
      </Root>,
    );

    screen.getAllByRole('slider').forEach((slider) => press(slider, 'c', modifiers));

    expect(writeText.mock.calls).toEqual([['#336699'], ['#336699'], ['#336699']]);
  });

  it('leaves other shortcuts and a text selection to the browser', () => {
    const writeText = stubClipboard();
    const { rerender } = render(
      <Root defaultValue="#336699">
        <ColorPickerArea />
      </Root>,
    );
    const area = screen.getByRole('slider');
    press(area, 'c');
    press(area, 'c', { ctrlKey: true, altKey: true });
    press(area, 'c', { ctrlKey: true, shiftKey: true });
    press(area, 'v', { ctrlKey: true });
    const selection = document.getSelection();
    if (!selection) throw new Error('no selection');
    vi.spyOn(selection, 'toString').mockReturnValue('words');
    press(area, 'c', { ctrlKey: true });
    rerender(
      <Root value={null}>
        <ColorPickerArea />
      </Root>,
    );
    press(area, 'c', { ctrlKey: true });

    expect(writeText).not.toHaveBeenCalled();
  });
});

describe('ColorPickerClear and useColorPicker', () => {
  it('empties the value unless the click is cancelled', () => {
    const onValueChange = vi.fn();
    render(
      <Root defaultValue="#000000" onValueChange={onValueChange}>
        <ColorPickerClear onClick={(event) => event.preventDefault()}>keep</ColorPickerClear>
        <ColorPickerClear variant="outline" size="xs" />
      </Root>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'keep' }));
    expect(onValueChange).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));

    expect(onValueChange).toHaveBeenCalledExactlyOnceWith(null);
  });

  it('sets, clears and opens through the hook', () => {
    const Probe = (): JSX.Element => {
      const api = useColorPicker();
      return (
        <>
          <output>{`${api.value} ${api.color?.space} ${api.format} ${api.open}`}</output>
          {['#ff0000', 'nope', ''].map((value) => (
            <button key={value} type="button" onClick={() => api.setValue(value)}>
              set {value}
            </button>
          ))}
          <button type="button" onClick={() => api.setValue(null)}>
            null
          </button>
          <button type="button" onClick={api.clear}>
            clear
          </button>
          <button type="button" onClick={() => api.setOpen(true)}>
            open
          </button>
        </>
      );
    };
    const onValueChange = vi.fn();
    render(
      <Root onValueChange={onValueChange}>
        <Probe />
      </Root>,
    );
    const click = (name: string): boolean => fireEvent.click(screen.getByRole('button', { name }));

    click('set #ff0000');
    expect(screen.getByText('#ff0000 rgb hex false')).toBeInTheDocument();
    click('set nope');
    click('clear');
    click('set #ff0000');
    click('set');
    click('set #ff0000');
    click('null');
    click('open');

    expect(onValueChange.mock.calls).toEqual([
      ['#ff0000'],
      [null],
      ['#ff0000'],
      [null],
      ['#ff0000'],
      [null],
    ]);
    expect(screen.getByText('null undefined hex true')).toBeInTheDocument();
  });

  it('cannot change a read-only value', () => {
    const Probe = (): JSX.Element => {
      const { setValue } = useColorPicker();
      return (
        <button type="button" onClick={() => setValue('#fff')}>
          set
        </button>
      );
    };
    const onValueChange = vi.fn();
    render(
      <Root readOnly onValueChange={onValueChange}>
        <Probe />
      </Root>,
    );

    fireEvent.click(screen.getByRole('button'));

    expect(onValueChange).not.toHaveBeenCalled();
  });
});
