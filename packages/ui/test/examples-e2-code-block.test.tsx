import { Pattern as CodeBlock3 } from '@repo/ui/components/examples/c-code-block-3';
import { Pattern as CodeBlock4 } from '@repo/ui/components/examples/c-code-block-4';
import { Pattern as CodeBlock8 } from '@repo/ui/components/examples/c-code-block-8';
import { Pattern as CodeBlock11 } from '@repo/ui/components/examples/c-code-block-11';
import { Pattern as CodeBlock12 } from '@repo/ui/components/examples/c-code-block-12';
import { Pattern as CodeBlock13 } from '@repo/ui/components/examples/c-code-block-13';
import { Pattern as CodeBlock17 } from '@repo/ui/components/examples/c-code-block-17';
import { Pattern as CodeBlock22 } from '@repo/ui/components/examples/c-code-block-22';
import { Pattern as CodeBlock23 } from '@repo/ui/components/examples/c-code-block-23';
import { Pattern as CodeBlock24 } from '@repo/ui/components/examples/c-code-block-24';
import { Pattern as CodeBlock25 } from '@repo/ui/components/examples/c-code-block-25';
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { JSX } from 'react';

function click(name: string): void {
  fireEvent.click(screen.getByRole('button', { name }));
}

/** Waits for the lazy highlighter, which also supplies each line's diagnostic. */
async function action(name: RegExp): Promise<HTMLElement> {
  return screen.findByRole('button', { name }, { timeout: 5000 });
}

/** The rendered row with the given line number. */
function line(container: HTMLElement, number: number): Element {
  const row = container.querySelector(`[data-code-line="${number}"]`);
  if (row === null) throw new Error(`no line ${number}`);
  return row;
}

afterEach(() => {
  vi.useRealTimers();
});

const streams: [string, () => JSX.Element, string][] = [
  ['route handler', CodeBlock3, 'return result.toUIMessageStreamResponse()'],
  ['chat reply', CodeBlock4, 'That keeps the transcript in sync.'],
];

describe('streaming code blocks', () => {
  it.each(streams)('types out the %s until it is complete', (_, Example, ending) => {
    vi.useFakeTimers();
    const { container } = render(<Example />);
    expect(container).not.toHaveTextContent(ending);

    for (let tick = 0; tick < 400; tick += 1) {
      act(() => {
        vi.advanceTimersByTime(30);
      });
    }

    expect(container).toHaveTextContent(ending);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('replays the stream from the start', () => {
    vi.useFakeTimers();
    render(<CodeBlock3 />);
    for (let tick = 0; tick < 400; tick += 1) {
      act(() => {
        vi.advanceTimersByTime(30);
      });
    }
    expect(screen.getByText('Complete')).toBeInTheDocument();

    click('Replay stream');

    expect(screen.getByText('Generating')).toBeInTheDocument();
  });
});

describe('guided code blocks', () => {
  it('moves the walkthrough to the chosen step', () => {
    render(<CodeBlock8 />);
    expect(screen.getByText('1/3')).toBeInTheDocument();

    click('Audit');

    expect(screen.getByText('3/3')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Audit' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('offers a fix only on a line with a diagnostic', async () => {
    const { container } = render(<CodeBlock11 />);

    fireEvent.pointerOver(line(container, 3));
    expect(await action(/^Fix line 3$/)).toBeInTheDocument();
    fireEvent.pointerOver(line(container, 1));

    expect(screen.queryByRole('button', { name: /fix line/i })).not.toBeInTheDocument();
  });

  it('counts the selected lines and clears them', () => {
    const { container } = render(<CodeBlock12 />);
    expect(screen.getByRole('button', { name: 'Select lines to ask about them' })).toBeDisabled();

    fireEvent.click(line(container, 2));
    expect(screen.getByRole('button', { name: 'Ask about line 2' })).toBeEnabled();
    fireEvent.click(line(container, 4), { shiftKey: true });
    expect(screen.getByRole('button', { name: 'Ask about 3 lines' })).toBeEnabled();
    expect(screen.getByText('3 selected')).toBeInTheDocument();

    click('Clear');
    expect(screen.getByRole('button', { name: 'Select lines to ask about them' })).toBeDisabled();
  });

  it('counts the matches of the search and clears it', () => {
    render(<CodeBlock13 />);
    const search = screen.getByRole('searchbox', { name: 'Search in file' });
    expect(screen.getByText(/^\d+ matches$/)).toBeInTheDocument();

    fireEvent.change(search, { target: { value: 'SeatLimitError' } });
    expect(screen.getByText('1 match')).toBeInTheDocument();
    fireEvent.change(search, { target: { value: 'nowhere' } });
    expect(screen.getByText('0 matches')).toBeInTheDocument();

    click('Clear search');
    expect(search).toHaveValue('');
    expect(screen.queryByText(/match/)).not.toBeInTheDocument();
  });

  it('switches between wrapping and scrolling', () => {
    render(<CodeBlock17 />);
    expect(screen.getByText('Wrapped')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /wrap/i }));

    expect(screen.getByText('Scrolling')).toBeInTheDocument();
  });

  it('accepts, rejects and undoes a proposed change', () => {
    render(<CodeBlock22 />);

    click('Accept');
    expect(screen.getByText('Change applied to the branch')).toBeInTheDocument();
    click('Undo');
    expect(screen.getByText('Agent proposed this change')).toBeInTheDocument();
    click('Reject');
    expect(screen.getByText('Change discarded')).toBeInTheDocument();
  });

  it('folds every region, then unfolds them', () => {
    const { container } = render(<CodeBlock23 />);
    const rows = (): number => container.querySelectorAll('[data-code-line]').length;
    const initial = rows();

    click('Fold all');
    expect(rows()).toBeLessThan(initial);
    click('Unfold all');

    expect(rows()).toBeGreaterThan(initial);
    expect(screen.getByRole('button', { name: 'Unfold all' })).toBeDisabled();
  });

  it('applies the suggested patch and undoes it', async () => {
    const { container } = render(<CodeBlock24 />);

    fireEvent.pointerOver(line(container, 1));
    expect(screen.queryByRole('button', { name: /fix with ai/i })).not.toBeInTheDocument();
    fireEvent.pointerOver(line(container, 3));
    fireEvent.click(await action(/fix with ai/i));
    expect(screen.getByText('Patch applied')).toBeInTheDocument();
    expect(container).toHaveTextContent('sum + amount, 0');

    click('Undo');
    expect(screen.getByText('Empty array crashes reduce')).toBeInTheDocument();
  });
});

describe('line references', () => {
  it('references, highlights and removes lines', async () => {
    const user = userEvent.setup();
    const { container } = render(<CodeBlock25 />);
    expect(screen.getByText('No context yet')).toBeInTheDocument();

    fireEvent.pointerOver(line(container, 3));
    click('Reference line 3 in the chat');
    expect(screen.getByText('1 line in context')).toBeInTheDocument();

    fireEvent.click(line(container, 5));
    fireEvent.click(line(container, 6), { shiftKey: true });
    fireEvent.pointerOver(line(container, 6));
    click('Reference 2 selected lines in the chat');
    expect(screen.getByText('3 lines in context')).toBeInTheDocument();

    const highlight = screen.getByRole('button', { name: 'Highlight line 5 in the code' });
    await user.click(highlight);
    expect(highlight).toHaveAttribute('aria-pressed', 'true');
    await user.click(highlight);
    expect(highlight).toHaveAttribute('aria-pressed', 'false');

    await user.click(highlight);
    click('Remove the reference to line 3');
    expect(highlight).toHaveAttribute('aria-pressed', 'true');
    click('Remove the reference to line 5');
    expect(screen.getByText('1 line in context')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Highlight line 6 in the code' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });
});
