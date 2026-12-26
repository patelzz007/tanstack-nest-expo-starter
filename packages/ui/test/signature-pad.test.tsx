import {
  getSignaturePadBounds,
  serializeSignaturePad,
  SignaturePad,
  SignaturePadArea,
  SignaturePadClear,
  SignaturePadControls,
  SignaturePadPlaceholder,
  SignaturePadPreview,
  SignaturePadRedo,
  SignaturePadSave,
  signaturePadToSVG,
  SignaturePadUndo,
  type SignaturePadProps,
  type SignaturePadStroke,
} from '@repo/ui/components/signature-pad';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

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
    expect(onSave.mock.calls[0]?.[1]).toHaveLength(2);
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
