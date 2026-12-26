import { Pattern as Overlay } from '@repo/ui/components/examples/c-color-picker-4';
import { Pattern as LabelColor } from '@repo/ui/components/examples/c-color-picker-5';
import { Pattern as PrimaryToken } from '@repo/ui/components/examples/c-color-picker-6';
import { Pattern as Converter } from '@repo/ui/components/examples/c-color-picker-7';
import { Pattern as Brush } from '@repo/ui/components/examples/c-color-picker-9';
import { Pattern as Editor } from '@repo/ui/components/examples/c-color-picker-10';
import { Pattern as ChannelMixer } from '@repo/ui/components/examples/c-color-picker-11';
import { Pattern as Inspector } from '@repo/ui/components/examples/c-color-picker-12';
import { Pattern as ContrastChecker } from '@repo/ui/components/examples/c-color-picker-13';
import { Pattern as BrandScale } from '@repo/ui/components/examples/c-color-picker-14';
import { Pattern as BrandForm } from '@repo/ui/components/examples/c-color-picker-15';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';

afterEach(() => {
  vi.restoreAllMocks();
});

const button = (name: string | RegExp): HTMLElement => screen.getByRole('button', { name });
const field = (name: string | RegExp): HTMLElement => screen.getByRole('textbox', { name });

/** Replaces a field's text and commits it with Enter; an empty text clears the value. */
async function commit(user: UserEvent, element: HTMLElement, text: string): Promise<void> {
  await user.clear(element);
  if (text) await user.type(element, text);
  await user.keyboard('{Enter}');
}

describe('color picker examples', () => {
  it('tints the banner with the picked color', async () => {
    const user = userEvent.setup();
    const { container } = render(<Overlay />);
    const tint = (): Element | null => container.querySelector('[aria-hidden="true"].absolute');
    expect(tint()).toHaveAttribute('style', expect.stringContaining('rgba(15, 23, 42, 0.55)'));

    await user.click(button(/Banner overlay/));
    await commit(user, await screen.findByRole('spinbutton', { name: 'Red' }), '200');

    expect(tint()).toHaveAttribute('style', expect.stringContaining('rgba(200, 23, 42, 0.55)'));
  });

  it('previews the label with a preset, a custom color and no color', async () => {
    const user = userEvent.setup();
    render(<LabelColor />);
    const preview = (): Element | null => screen.getByText('Preview').nextElementSibling;

    await user.click(screen.getByRole('option', { name: 'Red' }));
    expect(preview()).toHaveStyle({ backgroundColor: 'rgb(239, 68, 68)' });

    await user.clear(screen.getByRole('textbox', { name: 'Name' }));
    expect(preview()).toHaveTextContent('Untitled');

    await user.click(button('Custom color'));
    await commit(user, await screen.findByRole('textbox', { name: /hex/i }), '#123456');
    expect(preview()).toHaveStyle({ backgroundColor: 'rgb(18, 52, 86)' });
  });

  it('shows the chosen primary color on the themed controls', async () => {
    const user = userEvent.setup();
    render(<PrimaryToken />);
    const variable = screen.getByRole('textbox', { name: 'CSS variable' });
    const preview = (): HTMLElement | null => button('Save changes').parentElement;
    expect(screen.getByText('Outside sRGB')).toBeInTheDocument();

    await commit(user, screen.getByRole('spinbutton', { name: 'Chroma' }), '0.05');

    expect(screen.queryByText('Outside sRGB')).not.toBeInTheDocument();
    expect(variable).toHaveDisplayValue(/--primary: oklch\(62\.3% 0\.05 /);
    expect(preview()?.getAttribute('style')).toContain('--primary: oklch(62.3% 0.05');
  });

  it('mixes a color channel by channel', async () => {
    const user = userEvent.setup();
    render(<ChannelMixer />);

    await commit(user, screen.getByRole('spinbutton', { name: 'Red' }), '10');

    expect(screen.getByRole('spinbutton', { name: 'Red' })).toHaveValue('10');
    expect(screen.getByText(/rgb\(10 63 94/)).toBeInTheDocument();
  });

  it('lists the same color in every format', () => {
    render(<Converter />);

    expect(screen.getByText('rgb(20 184 166)')).toBeInTheDocument();
    expect(screen.getByText('#14b8a6', { selector: 'code' })).toBeInTheDocument();
    expect(button('Copy OKLCH')).toBeEnabled();
  });

  it('prints each property as hex and opacity', async () => {
    const user = userEvent.setup();
    render(<Inspector />);
    expect(screen.getByText('6366F1')).toBeInTheDocument();
    expect(screen.getByText('25%')).toBeInTheDocument();

    await user.click(button(/Fill/));
    await commit(user, await screen.findByRole('textbox', { name: /hex/i }), '#000000');

    expect(screen.getByText('000000')).toBeInTheDocument();
  });

  it('keeps picked brush colors under Recent', async () => {
    const user = userEvent.setup();
    render(<Brush />);

    await user.click(button(/Brush color/));
    await commit(user, await screen.findByRole('textbox', { name: /hex/i }), '#abcdef');

    const recent = (): (string | null)[] =>
      screen.getAllByRole('option').map((swatch) => swatch.getAttribute('aria-label'));
    await waitFor(() => expect(recent()).toHaveLength(5));
    expect(recent().at(0)).toBe('light grayish sky blue');

    // Picking an older color moves it to the front without repeating it.
    await user.click(screen.getByRole('option', { name: 'dark grayish blue' }));
    expect(recent()).toHaveLength(5);
    expect(recent().at(0)).toBe('dark grayish blue');
  });

  it('formats the text from the editor toolbar', async () => {
    const user = userEvent.setup();
    const { container } = render(<Editor />);
    const paragraph = (): HTMLElement | null => container.querySelector('p.text-sm');
    const mark = (): HTMLElement | null => container.querySelector('mark');
    expect(mark()).toHaveStyle({ color: 'rgb(0, 0, 0)' });

    await user.click(button('Bold'));
    expect(paragraph()).toHaveAttribute('data-bold', 'true');

    await user.click(button(/Text color/));
    await user.click(await screen.findByRole('option', { name: 'Red' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(paragraph()).toHaveStyle({ color: 'rgb(220, 38, 38)' });

    await user.click(button(/Highlight color/));
    await user.click(await screen.findByRole('button', { name: 'No highlight' }));
    expect(mark()?.style.backgroundColor).toBe('transparent');

    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await user.click(button(/Text color/));
    await user.click(await screen.findByRole('button', { name: 'Default color' }));
    expect(paragraph()?.style.color).toBe('');

    // Dismissing a palette leaves the text as it was.
    for (const trigger of [/Text color/, /Highlight color/]) {
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      await user.click(button(trigger));
      await screen.findByRole('dialog');
      await user.keyboard('{Escape}');
    }
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(paragraph()?.style.color).toBe('');
  });

  it('rates the contrast and keeps the ratio when the pair is swapped', async () => {
    const user = userEvent.setup();
    render(<ContrastChecker />);
    const ratio = (): HTMLElement => screen.getByText(/:1$/);
    const before = ratio().textContent;
    expect(screen.getAllByText('Pass')).toHaveLength(3);

    await user.click(button('Swap text and background'));
    expect(ratio().textContent).toBe(before);

    await user.click(button(/^Text/));
    await commit(user, await screen.findByRole('textbox', { name: /hex/i }), '#1e3a8a');
    expect(ratio()).toHaveTextContent('1.00:1');
    expect(screen.getAllByText('Fail')).toHaveLength(3);
  });

  it('builds the scale from the base color and copies it', async () => {
    const user = userEvent.setup();
    const write = vi.spyOn(navigator.clipboard, 'writeText');
    render(<BrandScale />);

    await user.click(button('Copy CSS'));
    expect(button('Copied')).toBeInTheDocument();
    expect(write).toHaveBeenCalledWith(expect.stringContaining('--brand-500: #'));
    expect(screen.getByText('CSS variables copied')).toBeInTheDocument();

    await commit(user, field('Base color'), '#ff0000');
    write.mockRejectedValueOnce(new Error('denied'));
    await user.click(button('Copy CSS'));
    expect(button('Copy CSS')).toBeInTheDocument();

    await commit(user, field('Base color'), '');
    expect(button('Copy CSS')).toBeDisabled();
    expect(screen.queryByRole('listitem')).not.toBeInTheDocument();
  });

  it('requires a brand color before saving, and resets', async () => {
    const user = userEvent.setup();
    render(<BrandForm />);
    const input = screen.getByPlaceholderText('Type or pick a color');

    await user.click(button('Save'));
    expect(screen.getByText('Choose a brand color to continue.')).toBeInTheDocument();

    await commit(user, input, '#ff8800');
    expect(screen.queryByText('Choose a brand color to continue.')).not.toBeInTheDocument();
    await commit(user, input, '');
    await commit(user, input, '#ff8800');
    await user.click(button('Save'));
    expect(screen.getByText('Saved #FF8800')).toBeInTheDocument();

    await user.click(button('Reset'));
    await waitFor(() => expect(screen.queryByText('Saved #FF8800')).not.toBeInTheDocument());
    await waitFor(() => expect(input).toHaveValue(''));
  });
});
