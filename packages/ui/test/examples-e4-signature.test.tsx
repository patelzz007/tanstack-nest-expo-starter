import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';

import { areas, draw, inked } from './examples-e4.pointer';

const modules = import.meta.glob<Record<'Pattern', () => ReactElement>>(
  '../src/components/examples/c-signature-pad-*.tsx',
  { eager: true },
);

function show(index: number): ReturnType<typeof render> {
  const module = modules[`../src/components/examples/c-signature-pad-${index}.tsx`];
  if (!module) throw new Error(`No signature example ${index}`);
  return render(<module.Pattern />);
}

const button = (name: string | RegExp): HTMLElement => screen.getByRole('button', { name });
const area = (index = 0): HTMLElement => areas().at(index) ?? document.body;

const context = {
  scale: vi.fn(),
  translate: vi.fn(),
  beginPath: vi.fn(),
  arc: vi.fn(),
  rect: vi.fn(),
  fillRect: vi.fn(),
  fill: vi.fn(),
  fillStyle: '',
};
const originalContext = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, 'getContext');

// jsdom has no canvas: exports get a stand-in that records their type and size.
beforeEach(() => {
  Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
    configurable: true,
    value: () => context,
  });
  vi.stubGlobal('Path2D', vi.fn());
  vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockImplementation(
    (type) => `data:${type};base64,AAAA`,
  );
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((done, type) => {
    done(new Blob(['ink'], { type: type ?? '' }));
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  if (originalContext) {
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', originalContext);
  }
});

const focused = (element: Element): Promise<void> => waitFor(() => expect(element).toHaveFocus());

describe('signature pad examples', () => {
  it('c-signature-pad-1 previews the ink once it is saved', async () => {
    show(1);
    const status = screen.getByRole('status');
    expect(status).toHaveTextContent('');

    draw(area());
    await userEvent.click(button('Save signature'));
    expect(status).toHaveTextContent('Saved');

    await userEvent.click(button('Clear signature'));
    expect(inked()).toBe(0);
  });

  it('c-signature-pad-2 undoes and redoes a stroke', async () => {
    show(2);
    expect(screen.getByText('Draw your signature')).toBeInTheDocument();
    draw(area());
    expect(inked()).toBe(1);

    await userEvent.click(button('Undo'));
    expect(inked()).toBe(0);
    await userEvent.click(button('Redo'));
    expect(inked()).toBe(1);
  });

  it('c-signature-pad-3 asks for a signature, then reports who signed', async () => {
    show(3);
    await userEvent.click(button('Submit'));
    expect(screen.getByText('Sign above to continue.')).toBeInTheDocument();

    draw(area());
    expect(screen.queryByText('Sign above to continue.')).not.toBeInTheDocument();
    await userEvent.click(button('Submit'));
    expect(screen.getByRole('status')).toHaveTextContent(/Signed by Unnamed signer, .* KB SVG/);

    await userEvent.type(screen.getByLabelText('Full name'), 'Maya Chen');
    await userEvent.click(button('Submit'));
    expect(screen.getByRole('status')).toHaveTextContent('Signed by Maya Chen');

    await userEvent.click(button('Reset'));
    expect(screen.getByRole('status')).toHaveTextContent('');
  });

  it('c-signature-pad-5 exports each format and offers it for download', async () => {
    show(5);
    draw(area());

    for (const [label, type] of [
      ['PNG', 'image/png'],
      ['JPEG', 'image/jpeg'],
      ['SVG', 'image/svg+xml'],
    ]) {
      await userEvent.click(button(label ?? ''));
      const image = screen.getByRole('img', { name: `Signature exported as ${label}` });
      expect(image.getAttribute('src')).toContain(`data:${type}`);
      expect(Number(image.getAttribute('width'))).toBeGreaterThan(32);
      expect(screen.getByRole('status')).toHaveTextContent(`${label} ready`);
    }

    await userEvent.click(button('JSON'));
    const link = screen.getByRole('link', { name: 'Download' });
    expect(link).toHaveAttribute('download', 'signature.json');
    expect(link.getAttribute('href')).toContain('data:application/json');
    expect(screen.queryByRole('img', { name: /Signature exported/ })).not.toBeInTheDocument();

    draw(area(), 'mouse', 40);
    expect(screen.queryByRole('link', { name: 'Download' })).not.toBeInTheDocument();
  });

  it('c-signature-pad-6 adopts a drawn or a typed signature', async () => {
    show(6);
    const adopt = button('Adopt and sign');
    expect(adopt).toBeDisabled();

    draw(area());
    await userEvent.click(adopt);
    expect(screen.getByRole('status')).toHaveTextContent('Drawn signature adopted');
    draw(area(), 'mouse', 40);
    expect(screen.getByRole('status')).toHaveTextContent('');

    await userEvent.click(screen.getByRole('tab', { name: 'Type' }));
    expect(screen.getByText('Your typed signature appears here')).toBeInTheDocument();
    expect(adopt).toBeDisabled();
    await userEvent.type(screen.getByLabelText('Full name'), 'Maya');
    await userEvent.click(adopt);
    expect(screen.getByRole('status')).toHaveTextContent('Typed signature adopted');

    await userEvent.type(screen.getByLabelText('Full name'), ' Chen');
    expect(screen.getByRole('status')).toHaveTextContent('');
    await userEvent.click(screen.getByRole('tab', { name: 'Draw' }));
    expect(adopt).toBeEnabled();
  });

  it('c-signature-pad-7 signs once agreed and inked, and can start over', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 0, 15, 12, 0, 0));
    show(7);
    const sign = button('Sign agreement');
    draw(area());
    expect(sign).toBeDisabled();

    await userEvent.click(screen.getByRole('checkbox'));
    await userEvent.click(sign);

    expect(screen.getByRole('status')).toHaveTextContent('Agreement signed');
    expect(screen.getByText('Jan 15, 2026')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Clear signature' })).not.toBeInTheDocument();
    await focused(screen.getByRole('status'));

    await userEvent.click(button('Start over'));
    expect(screen.getByText('Awaiting signature')).toBeInTheDocument();
    expect(inked()).toBe(0);
    expect(screen.getByRole('checkbox')).not.toBeChecked();
    await focused(area());
  });

  it('c-signature-pad-8 saves a signature from a dialog and removes it', async () => {
    show(8);
    const closed = (): Promise<void> =>
      waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    await userEvent.click(button('Add signature'));
    expect(button('Save signature')).toBeDisabled();
    draw(area());
    await userEvent.click(button('Cancel'));
    await closed();
    expect(button('Add signature')).toBeInTheDocument();

    await userEvent.click(button('Add signature'));
    draw(area());
    await userEvent.click(button('Save signature'));
    await closed();
    expect(button('Edit')).toBeInTheDocument();

    await userEvent.click(button('Remove'));
    expect(button('Add signature')).toHaveFocus();
  });

  it('c-signature-pad-9 names the last input and can insist on a stylus', async () => {
    show(9);
    expect(screen.getByText('None yet')).toBeInTheDocument();

    draw(area(), 'touch');
    expect(screen.getByText('Finger, width from speed')).toBeInTheDocument();
    draw(area(), 'mouse', 30);
    expect(screen.getByText('Mouse, width from speed')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('switch'));
    const before = inked();
    draw(area(), 'mouse', 50);
    expect(inked()).toBe(before);
    draw(area(), 'pen', 70);
    expect(screen.getByText('Stylus, width from pressure')).toBeInTheDocument();
    expect(inked()).toBe(before + 1);
  });

  it('c-signature-pad-10 submits once every clause is initialed', async () => {
    show(10);
    const submit = button('Submit initials');
    expect(screen.getByText('0 of 4 initialed')).toBeInTheDocument();

    draw(area(0));
    expect(screen.getByText('1 of 4 initialed')).toBeInTheDocument();
    await userEvent.click(button('Clear signature'));
    expect(screen.getByText('0 of 4 initialed')).toBeInTheDocument();
    expect(submit).toBeDisabled();

    for (const index of [0, 1, 2, 3]) draw(area(index));
    expect(screen.getByText('4 of 4 initialed')).toBeInTheDocument();
    await userEvent.click(submit);

    expect(screen.getByRole('status')).toHaveTextContent('Initials submitted');
    expect(screen.queryByRole('button', { name: 'Clear signature' })).not.toBeInTheDocument();
    await focused(screen.getByRole('status'));
  });

  it('c-signature-pad-11 confirms a delivery with a name and a signature', async () => {
    show(11);
    const confirm = button('Confirm delivery');
    draw(area());
    expect(confirm).toBeDisabled();

    await userEvent.type(screen.getByLabelText('Received by'), ' Sam Lee ');
    await userEvent.click(confirm);

    expect(screen.getByRole('status')).toHaveTextContent('Delivered to Sam Lee');
    expect(screen.getByText('Delivered')).toBeInTheDocument();
    expect(screen.getByLabelText('Received by')).toBeDisabled();
    await focused(screen.getByRole('status'));
  });

  it('c-signature-pad-12 attaches the ink as a PNG and clears it', async () => {
    show(12);
    expect(button('Attach as PNG')).toBeDisabled();
    draw(area());

    await userEvent.click(button('Attach as PNG'));
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent('signature.png, 0.0 KB'),
    );

    await userEvent.click(button('Clear'));
    expect(screen.getByRole('status')).toHaveTextContent('');
    expect(area()).toHaveFocus();
  });

  it('c-signature-pad-12 attaches nothing when the browser cannot rasterize', async () => {
    vi.mocked(HTMLCanvasElement.prototype.toBlob).mockImplementation((done) => done(null));
    show(12);
    draw(area());

    await userEvent.click(button('Attach as PNG'));
    await act(() => Promise.resolve());

    expect(screen.getByRole('status')).toHaveTextContent('');
  });
});

describe('c-signature-pad-4', () => {
  const choose = async (trigger: RegExp | string, item: string): Promise<void> => {
    await userEvent.click(button(trigger));
    const menu = await screen.findByRole('menu');
    await userEvent.click(within(menu).getByText(item));
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
  };

  it('changes the ink and the line weight', async () => {
    show(4);

    await choose('Ink color, Default', 'Blue');
    draw(area());
    expect(button('Ink color, Blue')).toBeInTheDocument();
    expect(document.querySelector('[data-slot="signature-pad-stroke"]')).toHaveAttribute(
      'fill',
      '#2563eb',
    );

    await choose('Line weight, Medium', 'Bold');
    expect(button('Line weight, Bold')).toBeInTheDocument();
  });

  it('downloads the signature as PNG or SVG', async () => {
    const saved: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function click(
      this: HTMLAnchorElement,
    ) {
      saved.push(`${this.download} ${this.href.slice(0, 14)}`);
    });
    show(4);
    expect(button('Download signature')).toBeDisabled();
    draw(area());

    await choose('Download signature', 'PNG image');
    await choose('Download signature', 'SVG vector');
    vi.mocked(HTMLCanvasElement.prototype.toDataURL).mockReturnValue('');
    await choose('Download signature', 'PNG image');

    expect(saved).toEqual(['signature.png data:image/png', 'signature.svg data:image/svg']);
  });

  it('replays the strokes frame by frame and locks the pad meanwhile', () => {
    show(4);
    draw(area());
    draw(area(), 'mouse', 120);
    const frames: FrameRequestCallback[] = [];
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((frame) => frames.push(frame));

    fireEvent.click(button('Replay signature'));
    const counts: number[] = [];
    for (let frame = frames.shift(); frame; frame = frames.shift()) {
      const run = frame;
      act(() => run(0));
      counts.push(inked());
      if (frames.length > 0) expect(button('Replay signature')).toBeDisabled();
    }

    expect(counts.at(0)).toBe(1);
    expect(counts.at(-1)).toBe(2);
    expect(button('Replay signature')).toBeEnabled();
  });

  it('skips the replay for people who reduce motion', () => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    show(4);
    draw(area());
    vi.spyOn(window, 'matchMedia').mockReturnValue({ ...query, matches: true });

    fireEvent.click(button('Replay signature'));

    expect(button('Replay signature')).toBeEnabled();
    expect(inked()).toBe(1);
  });

  it('dates the signature and reopens it for editing', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 0, 15, 12, 0, 0));
    const view = show(4);
    draw(area());

    await userEvent.click(button('Sign statement'));
    expect(screen.getByRole('status')).toHaveTextContent('Signed Jan 15, 2026, 12:00 PM');
    expect(screen.getByRole('status')).toHaveFocus();
    expect(button(/Ink color/)).toBeDisabled();

    await userEvent.click(button('Edit'));
    expect(screen.getByText('Draft')).toBeInTheDocument();
    await focused(area());
    view.unmount();
  });
});
