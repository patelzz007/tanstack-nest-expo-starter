import { Pattern as Drafts } from '@repo/ui/components/examples/c-message-4';
import { Pattern as Streaming } from '@repo/ui/components/examples/c-message-7';
import { Pattern as LiveRun } from '@repo/ui/components/examples/c-message-scroller-2';
import { Pattern as ReleaseNotes } from '@repo/ui/components/examples/c-message-scroller-3';
import { Pattern as SavedThread } from '@repo/ui/components/examples/c-message-scroller-4';
import { Pattern as History } from '@repo/ui/components/examples/c-message-scroller-5';
import { Pattern as Navigator } from '@repo/ui/components/examples/c-message-scroller-6';
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const wait = (ms: number): Promise<void> =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

const button = (name: string | RegExp): HTMLElement => screen.getByRole('button', { name });

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  Reflect.deleteProperty(navigator, 'clipboard');
});

/** Lets every queued slice of a timed stream land; each one schedules the next. */
async function until(done: () => boolean): Promise<void> {
  for (let step = 0; step < 300 && !done(); step += 1) await wait(30);
  expect(done()).toBe(true);
}

const scrollTo = Element.prototype.scrollTo;
afterEach(() => {
  Element.prototype.scrollTo = scrollTo;
});

describe('message examples', () => {
  it('copies, votes and regenerates the draft', async () => {
    vi.useFakeTimers();
    const writeText = vi.fn<(value: string) => Promise<void>>().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    render(<Drafts />);

    fireEvent.click(button('Copy reply'));
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining('4.2 moves invoicing'));
    expect(button('Reply copied')).toBeInTheDocument();
    await wait(1600);
    expect(button('Copy reply')).toBeInTheDocument();

    for (const name of ['Good reply', 'Bad reply']) {
      fireEvent.click(button(name));
      expect(button(name)).toHaveAttribute('aria-pressed', 'true');
      fireEvent.click(button(name));
      expect(button(name)).toHaveAttribute('aria-pressed', 'false');
    }

    fireEvent.click(button('Good reply'));
    fireEvent.click(button('Regenerate reply'));
    expect(button('Good reply')).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByText(/The headline in 4.2/)).toBeInTheDocument();
    fireEvent.click(button('Regenerate reply'));
    expect(screen.getByText(/4.2 moves invoicing/)).toBeInTheDocument();
  });

  it('streams the answer and replays it', async () => {
    vi.useFakeTimers();
    render(<Streaming />);
    const status = (): HTMLElement =>
      screen.getByText(/Generating reply|Reply ready/, {
        selector: '[role="status"]',
      });
    expect(status()).toHaveTextContent('Generating reply');

    await until(() => screen.queryByText('Reply ready') !== null);
    fireEvent.click(button('Replay'));

    expect(status()).toHaveTextContent('Generating reply');
  });

  it('shows the whole answer at once when motion is reduced', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    render(<Streaming />);

    await wait(0);

    expect(screen.getByText('Reply ready')).toBeInTheDocument();
    vi.unstubAllGlobals();
  });
});

describe('message scroller examples', () => {
  it('streams a run to the end and replays it', async () => {
    vi.useFakeTimers();
    render(<LiveRun />);
    expect(screen.getByText('Working')).toBeInTheDocument();

    await until(() => screen.queryByText('Answered') !== null);
    expect(screen.getByText('Reply complete')).toBeInTheDocument();
    fireEvent.click(button('Replay stream'));

    expect(screen.getByText('Nimbus is replying')).toBeInTheDocument();
  });

  it('answers only the latest question, taking the replies in turn', async () => {
    vi.useFakeTimers();
    const { container, unmount } = render(<ReleaseNotes />);
    const field = screen.getByRole('textbox', { name: 'Message Nimbus' });
    const send = (question: string): void => {
      fireEvent.change(field, { target: { value: question } });
      fireEvent.click(button('Send'));
    };
    const form = container.querySelector('form');
    expect(form).not.toBeNull();
    if (form) fireEvent.submit(form);

    send('First question');
    send('Second question');
    await wait(900);

    expect(screen.getByText('Second question')).toBeInTheDocument();
    expect(screen.queryByText(/Pulled that into the draft/)).not.toBeInTheDocument();
    expect(screen.getByText(/Done, and I left the previous text/)).toBeInTheDocument();

    send('Third question');
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('reopens the thread at the chosen position', async () => {
    const user = userEvent.setup();
    render(<SavedThread />);

    for (const position of ['start', 'end', 'last-anchor']) {
      await user.click(screen.getByRole('tab', { name: position }));
      expect(screen.getByRole('tab', { name: position })).toHaveAttribute('aria-selected', 'true');
    }
  });

  it('loads earlier messages until the history is complete', async () => {
    vi.useFakeTimers();
    render(<History />);
    expect(screen.getByText('6 of 16 messages')).toBeInTheDocument();

    for (const shown of [11, 16]) {
      fireEvent.click(button('Load earlier'));
      expect(button('Load earlier')).toBeDisabled();
      await wait(700);
      expect(screen.getByText(`${shown} of 16 messages`)).toBeInTheDocument();
    }

    expect(button('All loaded')).toBeDisabled();
  });

  it('says when earlier messages are above the fold', async () => {
    vi.useFakeTimers();
    vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(1000);
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(100);
    render(<History />);
    const viewport = screen.getByLabelText('Support escalation transcript');

    viewport.scrollTop = 500;
    fireEvent.scroll(viewport);
    await wait(100);

    expect(screen.getByText('Earlier messages above')).toBeInTheDocument();
  });

  it('drops a pending load when the card goes away', () => {
    vi.useFakeTimers();
    const { unmount } = render(<History />);
    fireEvent.click(button('Load earlier'));

    unmount();

    expect(vi.getTimerCount()).toBe(0);
  });

  it('steps between the questions, following the transcript', async () => {
    vi.useFakeTimers();
    // Lay the rows out 100px apart, and let a scroll request move the viewport.
    const viewport = (): HTMLElement => screen.getByLabelText('Incident review transcript');
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element,
    ) {
      const rows = [...document.querySelectorAll('[data-message-id]')];
      const index = rows.indexOf(this);
      const top = index < 0 ? 0 : index * 100 - viewport().scrollTop;
      return new DOMRect(0, top, 100, index < 0 ? 100 : 90);
    });
    vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(1500);
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(100);
    Object.defineProperty(Element.prototype, 'scrollTo', {
      configurable: true,
      writable: true,
      value: function (this: Element, options: ScrollToOptions): void {
        this.scrollTop = options.top ?? 0;
        fireEvent.scroll(this);
      },
    });
    render(<Navigator />);
    const turn = (): HTMLElement => screen.getByText(/^Turn \d of 5$/);
    const scrollToTop = async (): Promise<void> => {
      viewport().scrollTop = 0;
      fireEvent.wheel(viewport(), { deltaY: -100 });
      fireEvent.scroll(viewport());
      await wait(500);
    };
    await wait(500);
    await scrollToTop();
    expect(turn()).toHaveTextContent('Turn 1 of 5');
    expect(button('Previous turn')).toBeDisabled();

    fireEvent.click(button('Next turn'));
    await wait(500);
    expect(turn()).toHaveTextContent('Turn 2 of 5');
    expect(viewport().scrollTop).toBeGreaterThan(0);

    fireEvent.click(button('Previous turn'));
    await wait(500);
    expect(turn()).toHaveTextContent('Turn 1 of 5');
  });
});
