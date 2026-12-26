import { Pattern as ToggleMore } from '@repo/ui/components/examples/c-button-35';
import { Pattern as CopyButton } from '@repo/ui/components/examples/c-button-41';
import { Pattern as CopyTooltipButton } from '@repo/ui/components/examples/c-button-42';
import { Pattern as MenuButton } from '@repo/ui/components/examples/c-button-43';
import { Pattern as SaveButton } from '@repo/ui/components/examples/c-button-44';
import { Pattern as ThemeButton } from '@repo/ui/components/examples/c-button-61';
import { BaseProgressStatus } from '@repo/ui/components/examples/c-progress-4';
import { Pattern as SliderProgress } from '@repo/ui/components/examples/c-progress-6';
import { Pattern as LateProgress } from '@repo/ui/components/examples/c-progress-8';
import { Pattern as ProductRating } from '@repo/ui/components/examples/c-rating-4';
import { Pattern as EmojiRating } from '@repo/ui/components/examples/c-rating-8';
import { Pattern as ReviewRating } from '@repo/ui/components/examples/c-rating-9';
import { TooltipProvider } from '@repo/ui/components/tooltip';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { toast } from 'sonner';

const writeText = vi.fn<(value: string) => Promise<void>>();

const wait = (ms: number): Promise<void> =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  Reflect.deleteProperty(navigator, 'clipboard');
});

function stubClipboard(): void {
  writeText.mockReset().mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
}

/** The stars of a `Rating`, in order. */
function stars(container: HTMLElement): HTMLElement[] {
  return [...container.querySelectorAll('[data-slot="rating-star-empty"]')].flatMap((star) =>
    star.parentElement ? [star.parentElement] : [],
  );
}

async function clickStar(container: HTMLElement, position: number): Promise<void> {
  const star = stars(container).at(position - 1);
  expect(star).toBeDefined();
  if (star) await userEvent.click(star);
}

describe('button examples', () => {
  it('expands and collapses', () => {
    render(<ToggleMore />);

    fireEvent.click(screen.getByRole('button', { name: 'Show more' }));
    fireEvent.click(screen.getByRole('button', { name: 'Show less' }));

    expect(screen.getByRole('button', { name: 'Show more' })).toBeInTheDocument();
  });

  it('confirms a copy and then resets', async () => {
    vi.useFakeTimers();
    stubClipboard();
    render(<CopyButton />);

    fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
    await wait(0);

    expect(writeText).toHaveBeenCalledWith('https://reui.io');
    expect(screen.getByRole('button', { name: 'Copied' })).toHaveTextContent('Copied');

    await wait(1500);
    expect(screen.getByRole('button', { name: 'Copy' })).toBeInTheDocument();
  });

  it('confirms a copy from the icon button and its tooltip', async () => {
    stubClipboard();
    render(
      <TooltipProvider delay={0}>
        <CopyTooltipButton />
      </TooltipProvider>,
    );

    fireEvent.focus(screen.getByRole('button', { name: 'Copy' }));
    expect(await screen.findByText('Copy link')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Copy' }));

    expect(await screen.findByRole('button', { name: 'Copied' })).toBeInTheDocument();
    expect(writeText).toHaveBeenCalledWith('https://reui.io');
  });

  it('opens and closes the menu', () => {
    render(<MenuButton />);

    fireEvent.click(screen.getByRole('button', { name: 'Open menu' }));
    const close = screen.getByRole('button', { name: 'Close menu' });
    expect(close).toHaveAttribute('aria-expanded', 'true');

    fireEvent.click(close);
    expect(screen.getByRole('button', { name: 'Open menu' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
  });

  it('saves once, reports success and returns to idle', async () => {
    vi.useFakeTimers();
    render(<SaveButton />);
    const button = screen.getByRole('button');

    fireEvent.click(button);
    expect(button).toHaveTextContent('Saving…');
    expect(button).toBeDisabled();

    await wait(900);
    expect(button).toHaveTextContent('Saved');

    // A click while the confirmation shows starts nothing new.
    fireEvent.click(button);
    expect(button).toHaveTextContent('Saved');

    await wait(2000);
    expect(button).toHaveTextContent('Save changes');
  });

  it('switches the theme both ways', () => {
    render(<ThemeButton />);

    fireEvent.click(screen.getByRole('button', { name: 'Switch to dark mode' }));
    fireEvent.click(screen.getByRole('button', { name: 'Switch to light mode' }));

    expect(screen.getByRole('button', { name: 'Switch to dark mode' })).toBeInTheDocument();
  });
});

describe('progress examples', () => {
  it('walks through every setup stage and starts over', async () => {
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockReturnValue(0);
    render(<BaseProgressStatus />);
    const seen = new Set<string>();
    const messages = [
      'Initializing download...',
      'Setting up environment...',
      'Connecting to server...',
      'Verifying permissions...',
      'Downloading core files...',
      'Downloading assets...',
      'Downloading dependencies...',
      'Extracting files...',
      'Validating integrity...',
      'Finalizing installation...',
      'Download complete!',
    ];

    for (let tick = 0; tick < 101; tick += 1) {
      for (const message of messages) {
        if (screen.queryByText(message)) seen.add(message);
      }
      await wait(150);
    }

    expect([...seen]).toEqual(messages);
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0');
  });

  it('keeps the bar in step with the slider', () => {
    render(<SliderProgress />);
    const slider = screen.getByRole('slider', { hidden: true });

    fireEvent.keyDown(slider, { key: 'ArrowRight' });
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '51');
    fireEvent.change(slider, { target: { value: '70' } });

    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '70');
    expect(screen.getAllByRole('slider', { hidden: true })).toHaveLength(1);
  });

  it('moves every bar on after half a second', async () => {
    vi.useFakeTimers();
    render(<LateProgress />);
    const values = (): (string | null)[] =>
      screen.getAllByRole('progressbar').map((bar) => bar.getAttribute('aria-valuenow'));
    expect(values()).toEqual(['45', '45', '45', '45', '45']);

    await wait(500);

    expect(values()).toEqual(['75', '75', '75', '75', '75']);
  });
});

describe('rating examples', () => {
  it('records the rating and announces it', async () => {
    const success = vi.spyOn(toast, 'success');
    const { container } = render(<ProductRating />);

    await clickStar(container, 4);

    expect(screen.getByText('4.0')).toBeInTheDocument();
    expect(success).toHaveBeenCalledWith('Rated {rating} out of 5', {
      description: 'Rated 4 out of 5',
    });
  });

  it('labels the chosen face', () => {
    render(<EmojiRating />);
    expect(screen.queryByText('Good')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '😊' }));

    expect(screen.getByText('Good')).toBeInTheDocument();
  });

  it('answers each review score and keeps the text', async () => {
    const { container } = render(<ReviewRating />);
    const submit = screen.getByRole('button', { name: 'Submit Review' });
    expect(submit).toBeDisabled();

    await clickStar(container, 2);
    expect(screen.getByText("We're sorry to hear that")).toBeInTheDocument();
    await clickStar(container, 3);
    expect(screen.getByText('Thanks for your feedback')).toBeInTheDocument();
    await clickStar(container, 5);
    expect(screen.getByText('Glad you enjoyed it!')).toBeInTheDocument();
    expect(submit).toBeEnabled();

    const review = within(container).getByRole('textbox', { name: 'Your review' });
    await userEvent.type(review, 'Great');
    expect(review).toHaveValue('Great');
  });
});
