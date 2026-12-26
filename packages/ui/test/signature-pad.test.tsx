import {
  getSignaturePadBounds,
  getSignaturePadStrokePath,
  serializeSignaturePad,
  SignaturePad,
  SignaturePadArea,
  SignaturePadClear,
  SignaturePadControls,
  SignaturePadGuide,
  SignaturePadPlaceholder,
  SignaturePadPreview,
  SignaturePadRedo,
  SignaturePadSave,
  signaturePadToBlob,
  signaturePadToDataURL,
  signaturePadToSVG,
  SignaturePadUndo,
  useSignaturePad,
  type SignaturePadApi,
  type SignaturePadPoint,
  type SignaturePadProps,
  type SignaturePadStroke,
} from '@repo/ui/components/signature-pad';
import { act, createEvent, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef, useState, type ReactElement } from 'react';
import { renderToString } from 'react-dom/server';

const Pad = ({
  onSave,
  ...props
}: SignaturePadProps & { onSave?: (value: string, strokes: SignaturePadStroke[]) => void }) => (
  <SignaturePad {...props}>
    <SignaturePadArea>
      <SignaturePadPlaceholder />
      <SignaturePadControls>
        <SignaturePadUndo />
        <SignaturePadRedo />
        <SignaturePadClear />
        <SignaturePadSave format="json" onSave={onSave} />
      </SignaturePadControls>
    </SignaturePadArea>
  </SignaturePad>
);

const area = () => screen.getByRole('application', { name: 'Signature pad' });
const button = (name: string) => screen.getByRole('button', { name });
const committed = () => document.querySelectorAll('[data-slot="signature-pad-stroke"]');

const draw = (pointerType = 'mouse') => {
  const pointer = { pointerId: 1, isPrimary: true, pointerType, button: 0 };
  fireEvent.pointerDown(area(), { ...pointer, clientX: 10, clientY: 10 });
  fireEvent.pointerMove(area(), { ...pointer, clientX: 60, clientY: 40 });
  fireEvent.pointerUp(area(), { ...pointer, clientX: 60, clientY: 40 });
};

const STROKE: SignaturePadStroke = {
  points: [
    [10, 10, 2],
    [50, 30, 2],
  ],
};

describe('signature helpers', () => {
  it('bounds the ink and serializes strokes', () => {
    const bounds = getSignaturePadBounds([STROKE]);

    expect(bounds?.x).toBeLessThanOrEqual(10);
    expect(bounds?.width).toBeGreaterThanOrEqual(40);
    expect(getSignaturePadBounds([])).toBeNull();
    expect(serializeSignaturePad([])).toBe('');
    expect(serializeSignaturePad([STROKE], 'json')).toBe(JSON.stringify([STROKE]));
    expect(serializeSignaturePad([STROKE], 'svg')).toMatch(/^data:image\/svg\+xml/);
  });

  it('escapes colors written into SVG markup', () => {
    const svg = signaturePadToSVG([{ ...STROKE, color: '"><script>' }]);

    expect(svg).not.toContain('<script>');
    expect(svg).toContain('<path');
  });
});

describe('SignaturePad', () => {
  it('starts empty with its controls disabled', () => {
    render(<Pad />);

    expect(screen.getByText('Sign here')).toBeInTheDocument();
    expect(area()).toHaveAccessibleDescription('Empty');
    ['Undo', 'Redo', 'Clear signature', 'Save signature'].forEach((name) =>
      expect(button(name)).toBeDisabled(),
    );
  });

  it('commits one stroke per pointer gesture', () => {
    const onValueChange = vi.fn();
    const onStrokeStart = vi.fn();
    render(<Pad onValueChange={onValueChange} onStrokeStart={onStrokeStart} />);

    draw();

    expect(onStrokeStart).toHaveBeenCalledExactlyOnceWith({ pointerType: 'mouse' });
    expect(onValueChange).toHaveBeenCalledTimes(1);
    expect(committed()).toHaveLength(1);
    expect(area()).toHaveAccessibleDescription('Signed');
    expect(screen.queryByText('Sign here')).not.toBeInTheDocument();
  });

  it('undoes, redoes, clears and saves', async () => {
    const onSave = vi.fn();
    render(<Pad onSave={onSave} />);
    draw();
    draw();

    await userEvent.click(button('Undo'));
    expect(committed()).toHaveLength(1);
    await userEvent.click(button('Redo'));
    expect(committed()).toHaveLength(2);
    await userEvent.click(button('Save signature'));
    expect(onSave.mock.calls.at(0)?.at(1)).toHaveLength(2);
    await userEvent.click(button('Clear signature'));

    expect(committed()).toHaveLength(0);
    expect(area()).toHaveFocus();
  });

  it('supports undo and redo shortcuts', () => {
    render(<Pad />);
    draw();

    fireEvent.keyDown(area(), { key: 'z', ctrlKey: true });
    expect(committed()).toHaveLength(0);
    fireEvent.keyDown(area(), { key: 'z', ctrlKey: true, shiftKey: true });
    expect(committed()).toHaveLength(1);
  });

  it('discards a cancelled gesture', () => {
    const onValueChange = vi.fn();
    render(<Pad onValueChange={onValueChange} />);

    fireEvent.pointerDown(area(), {
      pointerId: 1,
      isPrimary: true,
      pointerType: 'touch',
      button: 0,
    });
    fireEvent.pointerCancel(area(), { pointerId: 1 });

    expect(onValueChange).not.toHaveBeenCalled();
  });

  it.each<[string, SignaturePadProps]>([
    ['disabled', { disabled: true }],
    ['read only', { readOnly: true }],
    ['restricted to pens', { pointerTypes: ['pen'] }],
  ])('ignores mouse drawing when %s', (_, props) => {
    render(<Pad {...props} />);

    draw();

    expect(committed()).toHaveLength(0);
  });

  it('carries the signature in a named form field and empties on reset', async () => {
    const { container } = render(
      <form>
        <Pad name="signature" format="json" />
        <button type="reset">Reset</button>
      </form>,
    );
    const field = container.querySelector<HTMLInputElement>('input[name="signature"]');
    expect(field).toHaveValue('');

    draw();
    expect(JSON.parse(field?.value ?? '')).toHaveLength(1);

    await userEvent.click(button('Reset'));
    await vi.waitFor(() => expect(committed()).toHaveLength(0));
  });

  it('previews saved strokes and renders nothing without any', () => {
    const { rerender, container } = render(<SignaturePadPreview strokes={[STROKE]} />);
    expect(screen.getByRole('img', { name: 'Signature' })).toBeInTheDocument();

    rerender(<SignaturePadPreview strokes={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});

const MOUSE = { pointerId: 1, isPrimary: true, pointerType: 'mouse', button: 0 };
const PEN = { pointerId: 2, isPrimary: true, pointerType: 'pen', button: 0 };
const TOUCH = { pointerId: 3, isPrimary: true, pointerType: 'touch', button: 0 };

const line = (...points: [number, number][]): SignaturePadStroke => ({
  points: points.map(([x, y]) => [x, y, 4]),
});

const subpaths = (d: string): number => d.split('M').length - 1;

const handleOf = (ref: { current: SignaturePadApi | null }): SignaturePadApi => {
  if (!ref.current) throw new Error('The pad exposed no API');
  return ref.current;
};

/** Draws with a mouse and returns the committed points. */
const gesture = (
  onStrokeEnd: ReturnType<typeof vi.fn<(stroke: SignaturePadStroke) => void>>,
  samples: { x: number; y: number; time: number; pressure?: number }[],
  pointer = MOUSE,
): SignaturePadPoint[] => {
  samples.forEach(({ x, y, time, pressure = 0.5 }, index) => {
    const init = { ...pointer, clientX: x, clientY: y, pressure };
    const event =
      index === 0 ? createEvent.pointerDown(area(), init) : createEvent.pointerMove(area(), init);
    Object.defineProperty(event, 'timeStamp', { value: time });
    fireEvent(area(), event);
  });
  fireEvent.pointerUp(area(), pointer);
  return onStrokeEnd.mock.lastCall?.at(0)?.points ?? [];
};

describe('stroke geometry', () => {
  it('draws nothing without points and a dot for a single point', () => {
    expect(getSignaturePadStrokePath({ points: [] })).toBe('');
    expect(getSignaturePadStrokePath({ points: [[10, 10, 4]] })).toBe(
      'M8 10a2 2 0 1 0 4 0a2 2 0 1 0 -4 0Z',
    );
    expect(getSignaturePadStrokePath({ points: [[10, 10, 0]] })).toContain('a0.25 0.25');
  });

  it('outlines a line with offsets on both sides and round caps', () => {
    expect(getSignaturePadStrokePath(line([0, 0], [10, 0]))).toBe(
      'M0 2L10 2A2 2 0 0 0 10 -2L0 -2A2 2 0 0 0 0 2Z',
    );
    expect(getSignaturePadStrokePath(line([0, 0], [10, 0], [20, 0]))).toBe(
      'M0 2Q10 2 15 2L20 2A2 2 0 0 0 20 -2Q10 -2 5 -2L0 -2A2 2 0 0 0 0 2Z',
    );
  });

  it('keeps the previous normal across repeated points', () => {
    expect(getSignaturePadStrokePath(line([5, 5], [5, 5]))).toBe(
      'M5 7L5 7A2 2 0 0 0 5 3L5 3A2 2 0 0 0 5 7Z',
    );
  });

  it('splits a stroke only at sharp corners', () => {
    expect(subpaths(getSignaturePadStrokePath(line([0, 0], [10, 0], [10, 10])))).toBe(1);
    expect(subpaths(getSignaturePadStrokePath(line([0, 0], [10, 0], [0, 1])))).toBe(2);
    expect(subpaths(getSignaturePadStrokePath(line([0, 0], [0, 0], [10, 0])))).toBe(1);
  });
});

describe('exports', () => {
  it('frames the ink, a fixed size, or the origin', () => {
    const viewBox = (svg: string): string | undefined => svg.match(/viewBox="([^"]*)"/)?.at(1);

    expect(viewBox(signaturePadToSVG([STROKE]))).toBe('1 1 58 38');
    expect(viewBox(signaturePadToSVG([STROKE], { width: 100, height: 50 }))).toBe('0 0 100 50');
    expect(viewBox(signaturePadToSVG([STROKE], { crop: false }))).toBe('0 0 59 39');
    expect(viewBox(signaturePadToSVG([STROKE], { crop: false, width: 90 }))).toBe('0 0 90 39');
    expect(viewBox(signaturePadToSVG([STROKE], { crop: false, height: 90 }))).toBe('0 0 59 90');
    expect(viewBox(signaturePadToSVG([]))).toBe('0 0 1 1');
    expect(viewBox(signaturePadToSVG([], { width: 7 }))).toBe('0 0 7 1');
    expect(viewBox(signaturePadToSVG([], { height: 7 }))).toBe('0 0 1 7');
  });

  it('paints a background and skips strokes without points', () => {
    const svg = signaturePadToSVG([STROKE, { points: [] }], {
      background: 'red',
      color: 'blue',
    });

    expect(svg).toContain('<rect x="1" y="1" width="58" height="38" fill="red"/>');
    expect(svg.match(/<path/g)).toHaveLength(1);
    expect(svg).toContain('fill="blue"');
  });
});

describe('raster exports', () => {
  const fills: string[] = [];
  const context = {
    fillStyle: '',
    scale: vi.fn(),
    translate: vi.fn(),
    fillRect: vi.fn(() => fills.push(context.fillStyle)),
    fill: vi.fn(() => fills.push(context.fillStyle)),
  };
  const original = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, 'getContext');
  const useContext2d = (value: typeof context | null): void => {
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
      configurable: true,
      value: () => value,
    });
  };

  beforeEach(() => {
    fills.length = 0;
    vi.clearAllMocks();
    useContext2d(context);
    vi.stubGlobal('Path2D', vi.fn());
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockImplementation(function toDataURL(
      this: HTMLCanvasElement,
      type,
    ) {
      return `data:${type};${this.width}x${this.height}`;
    });
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((done, type) => {
      done(new Blob([], { type: type ?? '' }));
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    if (original) Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', original);
  });

  it('rasterizes at twice the frame by default', () => {
    expect(signaturePadToDataURL([STROKE, { points: [] }])).toBe('data:image/png;116x76');
    expect(context.scale).toHaveBeenCalledWith(2, 2);
    expect(context.fillRect).not.toHaveBeenCalled();
    expect(fills).toEqual(['#000000']);
  });

  it('honors colors, background and scale, and whitens a JPEG', () => {
    signaturePadToDataURL([STROKE, { ...STROKE, color: 'green' }], {
      color: 'blue',
      background: 'red',
      scale: 1,
    });
    expect(fills).toEqual(['red', 'blue', 'green']);

    fills.length = 0;
    expect(serializeSignaturePad([STROKE], 'jpeg')).toBe('data:image/jpeg;116x76');
    expect(fills).toEqual(['#ffffff', '#000000']);
    expect(serializeSignaturePad([STROKE], 'png')).toBe('data:image/png;116x76');
  });

  it('returns a blank canvas when the browser gives no 2d context', () => {
    useContext2d(null);

    expect(signaturePadToDataURL([STROKE])).toBe('data:image/png;116x76');
    expect(fills).toEqual([]);
  });

  it('resolves a blob of the requested type', async () => {
    await expect(signaturePadToBlob([STROKE])).resolves.toMatchObject({ type: 'image/png' });
    await expect(signaturePadToBlob([STROKE], { type: 'image/webp' })).resolves.toMatchObject({
      type: 'image/webp',
    });
  });

  it('exports the current strokes through the API', async () => {
    const api = createRef<SignaturePadApi>();
    render(<Pad apiRef={api} defaultValue={[STROKE]} />);
    const handle = handleOf(api);

    expect(handle.toDataURL()).toBe('data:image/png;116x76');
    await expect(handle.toBlob()).resolves.toMatchObject({ type: 'image/png' });
    expect(handle.serialize('json')).toBe(JSON.stringify([STROKE]));
    expect(handle.serialize()).toMatch(/^data:image\/svg/);
  });
});

describe('SignaturePad pointers', () => {
  it('streamlines the line and ends it where the pointer lifted', () => {
    const onStrokeEnd = vi.fn<(stroke: SignaturePadStroke) => void>();
    render(<Pad onStrokeEnd={onStrokeEnd} smoothing={1} color="navy" />);

    const points = gesture(onStrokeEnd, [
      { x: 0, y: 0, time: 0 },
      { x: 100, y: 0, time: 10 },
    ]);

    expect(points.map(([x]) => x)).toEqual([0, 15, 100]);
    expect(onStrokeEnd.mock.lastCall?.at(0)?.color).toBe('navy');
  });

  it('ignores jitter below the sampling distance', () => {
    const onStrokeEnd = vi.fn<(stroke: SignaturePadStroke) => void>();
    render(<Pad onStrokeEnd={onStrokeEnd} />);

    const points = gesture(onStrokeEnd, [
      { x: 0, y: 0, time: 0 },
      { x: 0.2, y: 0, time: 10 },
    ]);

    expect(points).toEqual([[0, 0, 2.72]]);
  });

  it.each<[string, SignaturePadProps, typeof MOUSE, boolean]>([
    ['auto reads pen pressure', {}, PEN, true],
    ['auto uses speed for a mouse', {}, MOUSE, false],
    ['pressure applies to a mouse', { sizing: 'pressure' }, MOUSE, true],
    ['velocity ignores pen pressure', { sizing: 'velocity' }, PEN, false],
  ])('sizes the ink: %s', (_, props, pointer, pressed) => {
    const onStrokeEnd = vi.fn<(stroke: SignaturePadStroke) => void>();
    render(<Pad {...props} onStrokeEnd={onStrokeEnd} />);

    const points = gesture(
      onStrokeEnd,
      [
        { x: 0, y: 0, time: 0, pressure: 2 },
        { x: 40, y: 0, time: 10, pressure: 2 },
      ],
      pointer,
    );

    expect(points.at(0)?.at(2)).toBe(pressed ? 3.2 : 2.72);
  });

  it('samples every coalesced event of a fast pointer', () => {
    const onStrokeEnd = vi.fn<(stroke: SignaturePadStroke) => void>();
    render(<Pad onStrokeEnd={onStrokeEnd} smoothing={0} />);
    fireEvent.pointerDown(area(), { ...MOUSE, clientX: 0, clientY: 0 });
    const move = createEvent.pointerMove(area(), MOUSE);
    const sample = (x: number): PointerEvent =>
      new PointerEvent('pointermove', { ...MOUSE, clientX: x });
    Object.defineProperty(move, 'getCoalescedEvents', { value: () => [sample(10), sample(20)] });

    fireEvent(area(), move);
    fireEvent.pointerUp(area(), MOUSE);

    expect(onStrokeEnd.mock.lastCall?.at(0)?.points.map(([x]) => x)).toEqual([0, 10, 20]);
  });

  it('uses the move itself where coalesced events are unsupported', () => {
    const onStrokeEnd = vi.fn<(stroke: SignaturePadStroke) => void>();
    render(<Pad onStrokeEnd={onStrokeEnd} smoothing={0} />);
    fireEvent.pointerDown(area(), { ...MOUSE, clientX: 0, clientY: 0 });
    const move = createEvent.pointerMove(area(), { ...MOUSE, clientX: 10 });
    Object.defineProperty(move, 'getCoalescedEvents', { value: undefined });

    fireEvent(area(), move);
    fireEvent.pointerUp(area(), MOUSE);

    expect(onStrokeEnd.mock.lastCall?.at(0)?.points.map(([x]) => x)).toEqual([0, 10]);
  });

  it('maps pointer positions through the border and any scaling', () => {
    const onStrokeEnd = vi.fn<(stroke: SignaturePadStroke) => void>();
    render(<Pad onStrokeEnd={onStrokeEnd} />);
    Object.defineProperties(area(), {
      offsetWidth: { value: 100 },
      offsetHeight: { value: 50 },
      clientLeft: { value: 1 },
      clientTop: { value: 1 },
    });
    vi.spyOn(area(), 'getBoundingClientRect').mockReturnValue(new DOMRect(10, 20, 200, 100));

    const points = gesture(onStrokeEnd, [{ x: 32, y: 42, time: 0 }]);

    expect(points.at(0)?.slice(0, 2)).toEqual([10, 10]);
  });

  it('shows the live stroke while drawing, then commits it', async () => {
    render(<Pad />);
    const live = (): Element | null =>
      area().querySelector('[data-slot="signature-pad-canvas"] > path:not([data-slot])');

    fireEvent.pointerDown(area(), { ...MOUSE, clientX: 5, clientY: 5 });
    fireEvent.pointerMove(area(), { ...MOUSE, clientX: 50, clientY: 5 });
    await vi.waitFor(() => expect(live()?.getAttribute('d')).toMatch(/^M/));
    expect(area()).toHaveAttribute('data-drawing', 'true');
    expect(screen.queryByText('Sign here')).not.toBeInTheDocument();

    fireEvent(area(), new PointerEvent('lostpointercapture', { ...MOUSE, bubbles: true }));

    expect(live()?.getAttribute('d')).toBe('');
    expect(committed()).toHaveLength(1);
    expect(area()).not.toHaveAttribute('data-drawing');
  });

  it('replaces a resting palm with the pen, and nothing else', async () => {
    const onStrokeEnd = vi.fn<(stroke: SignaturePadStroke) => void>();
    const onStrokeStart = vi.fn();
    render(<Pad onStrokeEnd={onStrokeEnd} onStrokeStart={onStrokeStart} />);
    const live = (): Element | null =>
      area().querySelector('[data-slot="signature-pad-canvas"] > path:not([data-slot])');

    fireEvent.pointerDown(area(), { ...TOUCH, clientX: 1, clientY: 1 });
    fireEvent.pointerDown(area(), { ...MOUSE, clientX: 9, clientY: 9 });
    fireEvent.pointerDown(area(), { ...PEN, clientX: 30, clientY: 30 });
    fireEvent.pointerDown(area(), { ...PEN, pointerId: 4 });
    fireEvent.pointerMove(area(), { ...TOUCH, clientX: 80, clientY: 80 });
    fireEvent.pointerUp(area(), TOUCH);
    await vi.waitFor(() => expect(live()?.getAttribute('d')).toContain('30'));
    expect(onStrokeEnd).not.toHaveBeenCalled();

    fireEvent.pointerUp(area(), PEN);

    expect(onStrokeStart).toHaveBeenCalledTimes(2);
    expect(onStrokeEnd.mock.lastCall?.at(0)?.points).toEqual([[30, 30, 0.8]]);
  });

  it('does not let a second pointer take over a mouse stroke', () => {
    const onStrokeStart = vi.fn();
    render(<Pad onStrokeStart={onStrokeStart} />);

    fireEvent.pointerDown(area(), MOUSE);
    fireEvent.pointerDown(area(), PEN);

    expect(onStrokeStart).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['a secondary pointer', { ...MOUSE, isPrimary: false }],
    ['the right mouse button', { ...MOUSE, button: 2 }],
  ])('ignores %s', (_, pointer) => {
    render(<Pad />);

    fireEvent.pointerDown(area(), pointer);

    expect(area()).not.toHaveAttribute('data-drawing');
  });

  it('accepts a listed pointer type and starts only on the area itself', () => {
    render(<Pad pointerTypes={['pen']} />);

    fireEvent.pointerDown(button('Undo'), PEN);
    expect(area()).not.toHaveAttribute('data-drawing');
    fireEvent.pointerDown(area(), PEN);

    expect(area()).toHaveAttribute('data-drawing', 'true');
  });

  it('draws even when the pointer refuses capture, and cleans up if unmounted', () => {
    const { unmount } = render(<Pad />);
    area().setPointerCapture = () => {
      throw new DOMException('NotFoundError');
    };

    fireEvent.pointerDown(area(), MOUSE);

    expect(area()).toHaveAttribute('data-drawing', 'true');
    expect(unmount).not.toThrow();
  });

  it('forwards area events and lets a handler cancel the stroke or shortcut', () => {
    const handlers = {
      onPointerDown: vi.fn((event: { preventDefault: () => void }) => event.preventDefault()),
      onPointerMove: vi.fn(),
      onPointerUp: vi.fn(),
      onPointerCancel: vi.fn(),
      onLostPointerCapture: vi.fn(),
      onKeyDown: vi.fn((event: { preventDefault: () => void }) => event.preventDefault()),
      onContextMenu: vi.fn(),
    };
    render(
      <SignaturePad defaultValue={[STROKE]}>
        <SignaturePadArea {...handlers} />
      </SignaturePad>,
    );

    fireEvent.pointerDown(area(), MOUSE);
    fireEvent.pointerMove(area(), MOUSE);
    fireEvent.pointerUp(area(), MOUSE);
    fireEvent.pointerCancel(area(), MOUSE);
    fireEvent(area(), new PointerEvent('lostpointercapture', { bubbles: true }));
    fireEvent.keyDown(area(), { key: 'z', ctrlKey: true });
    const menuAllowed = fireEvent.contextMenu(area());

    Object.values(handlers).forEach((handler) => expect(handler).toHaveBeenCalled());
    expect(committed()).toHaveLength(1);
    expect(menuAllowed).toBe(true);
  });

  it('blocks the context menu only mid-stroke', () => {
    render(<Pad />);

    fireEvent.pointerDown(area(), TOUCH);

    expect(fireEvent.contextMenu(area())).toBe(false);
  });
});

describe('SignaturePad keyboard', () => {
  it('redoes with Ctrl+Y or Meta, and falls back to the physical key', () => {
    render(<Pad />);
    draw();

    fireEvent.keyDown(area(), { key: 'я', code: 'KeyZ', metaKey: true });
    expect(committed()).toHaveLength(0);
    fireEvent.keyDown(area(), { key: 'y', ctrlKey: true });
    expect(committed()).toHaveLength(1);
  });

  it('ignores keys without the modifier, with Alt, or with no history', () => {
    render(<Pad />);
    draw();

    fireEvent.keyDown(area(), { key: 'z' });
    fireEvent.keyDown(area(), { key: 'z', ctrlKey: true, altKey: true });
    expect(committed()).toHaveLength(1);
    expect(fireEvent.keyDown(area(), { key: 'y', ctrlKey: true })).toBe(true);
    expect(fireEvent.keyDown(area(), { key: 'a', ctrlKey: true })).toBe(true);
  });

  it('does nothing when the pad is read only', () => {
    render(<Pad readOnly defaultValue={[STROKE]} />);

    expect(fireEvent.keyDown(area(), { key: 'z', ctrlKey: true })).toBe(true);
    expect(area()).toHaveAccessibleDescription('Signed, read only');
  });

  it('moves focus from a pinned control to the area', () => {
    render(<Pad />);
    draw();
    draw();

    button('Undo').focus();
    fireEvent.keyDown(button('Undo'), { key: 'z', ctrlKey: true });
    expect(area()).toHaveFocus();
    button('Redo').focus();
    fireEvent.keyDown(button('Redo'), { key: 'y', ctrlKey: true });
    expect(area()).toHaveFocus();
  });
});

describe('SignaturePad controls', () => {
  it('hands focus to the area when undo or redo runs out', async () => {
    render(<Pad />);
    draw();
    draw();

    await userEvent.click(button('Undo'));
    expect(button('Undo')).toHaveFocus();
    await userEvent.click(button('Undo'));
    expect(area()).toHaveFocus();
    await userEvent.click(button('Redo'));
    expect(button('Redo')).toHaveFocus();
    await userEvent.click(button('Redo'));
    expect(area()).toHaveFocus();
  });

  it('uses children as the name and lets onClick cancel the action', async () => {
    const onSave = vi.fn();
    const onClick = vi.fn((event: { preventDefault: () => void }) => event.preventDefault());
    render(
      <SignaturePad defaultValue={[STROKE]}>
        <SignaturePadArea />
        <SignaturePadUndo onClick={onClick}>Back</SignaturePadUndo>
        <SignaturePadRedo onClick={onClick}>Forward</SignaturePadRedo>
        <SignaturePadClear onClick={onClick}>Wipe</SignaturePadClear>
        <SignaturePadSave onClick={onClick} onSave={onSave}>
          Keep
        </SignaturePadSave>
      </SignaturePad>,
    );
    draw();

    await userEvent.click(button('Wipe'));
    await userEvent.click(button('Keep'));
    await userEvent.click(button('Back'));

    expect(committed()).toHaveLength(2);
    expect(onSave).not.toHaveBeenCalled();
    expect(onClick).toHaveBeenCalledTimes(3);
  });

  it('keeps a cancelled redo undone', async () => {
    render(
      <SignaturePad>
        <SignaturePadArea />
        <SignaturePadUndo />
        <SignaturePadRedo onClick={(event) => event.preventDefault()} />
      </SignaturePad>,
    );
    draw();
    await userEvent.click(button('Undo'));

    await userEvent.click(button('Redo'));

    expect(committed()).toHaveLength(0);
  });

  it('explains use outside a pad', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const Outside = (): null => {
      useSignaturePad();
      return null;
    };

    expect(() => render(<Outside />)).toThrow('useSignaturePad must be used within a SignaturePad');
    vi.restoreAllMocks();
  });
});

describe('SignaturePad value and API', () => {
  const OTHER: SignaturePadStroke = {
    points: [
      [1, 1, 2],
      [9, 9, 2],
    ],
  };

  it.each<[string, SignaturePadStroke[], boolean]>([
    ['a copy', structuredClone([STROKE]), true],
    ['a shorter value', [], false],
    ['other points', [OTHER], false],
    ['another color', [{ ...STROKE, color: 'red' }], false],
  ])('treats %s from outside correctly', (_, next, keepsUndo) => {
    const api = createRef<SignaturePadApi>();
    const { rerender } = render(<Pad apiRef={api} value={[]} />);
    act(() => handleOf(api).clear());
    rerender(<Pad apiRef={api} value={[]} />);
    draw();
    rerender(<Pad apiRef={api} value={[STROKE]} />);
    expect(handleOf(api).canUndo).toBe(false);
    act(() => handleOf(api).clear());
    rerender(<Pad apiRef={api} value={[]} />);
    act(() => handleOf(api).undo());
    rerender(<Pad apiRef={api} value={[STROKE]} />);
    expect(handleOf(api).canRedo).toBe(true);

    rerender(<Pad apiRef={api} value={next} />);

    expect(handleOf(api).canRedo).toBe(keepsUndo);
  });

  it('exposes live state through a stable handle', () => {
    const api = createRef<SignaturePadApi>();
    const { rerender } = render(<Pad apiRef={api} />);
    const first = handleOf(api);
    rerender(<Pad apiRef={api} />);
    expect(handleOf(api)).toBe(first);
    expect([first.isEmpty, first.isDrawing, first.canUndo, first.canRedo]).toEqual([
      true,
      false,
      false,
      false,
    ]);
    expect([first.disabled, first.readOnly, first.strokes]).toEqual([false, false, []]);

    act(() => first.undo());
    act(() => first.redo());
    act(() => first.clear());
    draw();
    act(() => handleOf(api).undo());
    act(() => handleOf(api).redo());
    act(() => handleOf(api).focus());

    expect(handleOf(api).strokes).toHaveLength(1);
    expect(area()).toHaveFocus();
  });

  it('does not loop when the API is stored in state', () => {
    const Toolbar = (): ReactElement => {
      const [api, setApi] = useState<SignaturePadApi | null>(null);
      return (
        <>
          <Pad apiRef={(handle) => setApi(handle)} />
          <output>{api?.isEmpty ? 'blank' : 'inked'}</output>
        </>
      );
    };
    render(<Toolbar />);

    draw();

    expect(screen.getByText('inked')).toBeInTheDocument();
  });

  it('frames the rendered area when exporting uncropped without a size', () => {
    const api = createRef<SignaturePadApi>();
    render(<Pad apiRef={api} />);
    Object.defineProperties(area(), {
      clientWidth: { value: 300 },
      clientHeight: { value: 150 },
    });

    expect(handleOf(api).toSVG({ crop: false })).toContain('viewBox="0 0 300 150"');
    expect(handleOf(api).toSVG({ crop: false, width: 20, height: 10 })).toContain(
      'viewBox="0 0 20 10"',
    );
  });

  it('leaves the frame alone when there is no area', () => {
    const api = createRef<SignaturePadApi>();
    render(<SignaturePad apiRef={api} />);

    expect(handleOf(api).toSVG({ crop: false })).toContain('viewBox="0 0 1 1"');
  });

  it('forwards the area ref in both forms', () => {
    const object = createRef<HTMLDivElement>();
    const callback = vi.fn();
    render(
      <SignaturePad>
        <SignaturePadArea ref={object} aria-label="First" />
        <SignaturePadArea ref={callback} aria-labelledby="second" aria-describedby="hint" />
        <span id="second">Second</span>
        <span id="hint">Use a finger</span>
      </SignaturePad>,
    );

    const first = screen.getByRole('application', { name: 'First' });
    const second = screen.getByRole('application', { name: 'Second' });
    expect(object.current).toBe(first);
    expect(callback).toHaveBeenCalledWith(second);
    expect(second).toHaveAccessibleDescription('Use a finger Empty');
  });
});

describe('SignaturePad in a form', () => {
  const renderForm = (props: SignaturePadProps = {}) =>
    render(
      <>
        <form aria-label="other">
          <button type="reset">Reset other</button>
        </form>
        <form aria-label="own">
          <Pad name="signature" format="json" {...props} />
          <button type="reset">Reset</button>
        </form>
      </>,
    );
  const settle = (): Promise<void> => act(() => new Promise<void>((done) => setTimeout(done, 5)));

  it('restores the default value on reset of its own form only', async () => {
    renderForm({ defaultValue: [STROKE] });
    draw();

    await userEvent.click(button('Reset other'));
    await settle();
    expect(committed()).toHaveLength(2);
    await userEvent.click(button('Reset'));
    await settle();
    expect(committed()).toHaveLength(1);
    await userEvent.click(button('Reset'));
    await settle();
    expect(committed()).toHaveLength(1);
  });

  it('keeps the drawing when the reset is cancelled', async () => {
    renderForm();
    draw();
    screen.getByRole('form', { name: 'own' }).addEventListener('reset', (e) => e.preventDefault());

    await userEvent.click(button('Reset'));
    await settle();

    expect(committed()).toHaveLength(1);
  });

  it('hands focus from the hidden field to the pad', () => {
    const { container } = renderForm();

    container.querySelector<HTMLInputElement>('input[name="signature"]')?.focus();

    expect(area()).toHaveFocus();
  });
});

describe('SignaturePad overlays', () => {
  it('renders default and custom overlay content', () => {
    const { container } = render(
      <SignaturePad disabled>
        <SignaturePadArea variant="ghost">
          <SignaturePadGuide />
          <SignaturePadGuide>Initials</SignaturePadGuide>
          <SignaturePadPlaceholder>Draw</SignaturePadPlaceholder>
          <SignaturePadControls position="bottom-start" />
        </SignaturePadArea>
      </SignaturePad>,
    );

    expect(screen.getByText('Initials')).toBeInTheDocument();
    expect(screen.getByText('Draw')).toBeInTheDocument();
    expect(container.querySelector('[data-position="bottom-start"]')).toBeInTheDocument();
    expect(area()).toHaveAttribute('tabindex', '-1');
    expect(area()).toHaveAttribute('aria-disabled', 'true');
  });

  it('colors the preview per stroke, then by prop', () => {
    render(<SignaturePadPreview strokes={[STROKE, { ...STROKE, color: 'red' }]} color="teal" />);
    const fills = [...screen.getByRole('img').querySelectorAll('path')].map((path) =>
      path.getAttribute('fill'),
    );

    expect(fills).toEqual(['teal', 'red']);
  });

  it('renders on the server without warnings', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});

    const html = renderToString(<Pad defaultValue={[STROKE]} />);

    expect(html).toContain('data-slot="signature-pad-area"');
    expect(error).not.toHaveBeenCalled();
    error.mockRestore();
  });
});
