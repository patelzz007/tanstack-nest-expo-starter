import { Pattern as Agent } from '@repo/ui/components/examples/c-trace-2';
import { Pattern as Subagents } from '@repo/ui/components/examples/c-trace-4';
import { Pattern as Terraform } from '@repo/ui/components/examples/c-trace-5';
import { Pattern as Research } from '@repo/ui/components/examples/c-trace-6';
import { Pattern as Copilot } from '@repo/ui/components/examples/c-trace-7';
import { Pattern as Pipeline } from '@repo/ui/components/examples/c-trace-9';
import { Pattern as Spans } from '@repo/ui/components/examples/c-trace-10';
import { Pattern as Webhook } from '@repo/ui/components/examples/c-trace-14';
import { act, fireEvent, render, screen } from '@testing-library/react';

const wait = (ms: number): Promise<void> =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

const press = (name: string | RegExp): void => {
  fireEvent.click(screen.getByRole('button', { name }));
};

/** The example's own status line; code blocks in the trace carry one too. */
function status(): HTMLElement | undefined {
  return screen.getAllByRole('status').at(-1);
}

/** Lets every queued step of a simulated run land; each one schedules the next. */
async function until(text: string | RegExp): Promise<void> {
  for (let step = 0; step < 600 && screen.queryByText(text) === null; step += 1) await wait(30);
  expect(screen.getByText(text)).toBeInTheDocument();
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('trace examples', () => {
  it('runs the agent to the end, opening each finished step, then runs again', async () => {
    render(<Agent />);
    expect(status()).toHaveTextContent('Working');
    // The reader can fold the live reasoning row and open it again.
    press(/Thinking/);
    expect(screen.getByRole('button', { name: /Thinking/ })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    press(/Thinking/);
    expect(screen.getByRole('button', { name: /Thinking/ })).toHaveAttribute(
      'aria-expanded',
      'true',
    );

    await until('Finished in 4 steps');
    expect(screen.getByText(/A 502 means/)).toBeInTheDocument();
    for (const name of [/Searched logs/, /Edited app/, /Ran pnpm test/]) {
      press(name);
      expect(screen.getByRole('button', { name })).toHaveAttribute('aria-expanded', 'true');
    }

    press('Run again');
    expect(status()).toHaveTextContent('Working');
    expect(screen.queryByText('Searched logs for POST /api/checkout')).not.toBeInTheDocument();
  });

  it('stops the agent while thinking and while a tool is running', async () => {
    render(<Agent />);
    press('Stop');
    expect(screen.getByText('Stopped while thinking')).toBeInTheDocument();
    expect(status()).toHaveTextContent('Stopped by you');

    press('Run again');
    await until('Searching logs for POST /api/checkout');
    press('Stop');
    expect(screen.getByText('Stopped searching logs')).toBeInTheDocument();
  });

  it('retries the failed subagent once its dependency is done', async () => {
    render(<Subagents />);
    const retry = screen.getByRole('button', { name: 'Retry test writer' });
    expect(retry).toBeDisabled();
    for (const name of [/Explorer mapped/, /Implementer is editing/, /suite did not compile/])
      press(name);
    expect(screen.getByText(/Found 3 fixed seat prices/)).toBeInTheDocument();
    expect(status()).toHaveTextContent('Retry opens once Implementer finishes');

    await wait(3200);
    expect(status()).toHaveTextContent('lib/billing/meter.ts exists now');
    fireEvent.click(retry);
    expect(status()).toHaveTextContent('Retrying test writer');
    expect(status()).toHaveFocus();

    await wait(3200);
    expect(status()).toHaveTextContent('All subagents finished');
    expect(screen.getByText('Ran 3 subagents')).toBeInTheDocument();
  });

  it('applies the plan one change at a time and can plan again', async () => {
    render(<Terraform />);
    expect(screen.getByText('1 to add, 1 to change, 1 to destroy')).toBeInTheDocument();
    expect(screen.getByText('+1 ~1 -1')).toBeInTheDocument();

    press('Apply');
    await wait(20);
    expect(status()).toHaveTextContent('Applied 0 of 3');
    expect(status()).toHaveFocus();
    await until(/Apply complete: 1 added, 1 changed, 1 destroyed\./);

    press('Plan again');
    await wait(20);
    expect(screen.getByRole('button', { name: 'Apply' })).toHaveFocus();
  });

  it('records a denied plan', () => {
    render(<Terraform />);

    press('Deny');

    expect(status()).toHaveTextContent('Apply denied. Nothing was changed.');
  });

  it('moves focus to the cited source and forgets it on blur', async () => {
    render(<Research />);
    press(/Searched the web/);
    expect(screen.getByText('httponly cookie spa refresh token')).toBeInTheDocument();

    press('Source 3: Set-Cookie header');
    await wait(20);
    const link = screen.getByRole('link', { name: /Set-Cookie header/ });
    expect(link).toHaveFocus();
    expect(screen.getByText('3. Set-Cookie header')).toHaveClass('text-foreground');

    fireEvent.blur(link);
    expect(screen.getByText('3. Set-Cookie header')).not.toHaveClass('text-foreground');
    press(/Read 4 sources/);
    await wait(500);
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('inserts the draft and regenerates it through the lookups', async () => {
    render(<Copilot />);
    press('Insert reply');
    expect(status()).toHaveTextContent('Added to the composer');
    expect(screen.getByText(/your order is held/)).toBeInTheDocument();

    press('Regenerate');
    expect(status()).toHaveTextContent('Drafting a new reply');
    expect(screen.getByText('0 of 3')).toBeInTheDocument();
    expect(
      screen.getByText('Checking carrier tracking for 1Z84F0'.replace('Checking', 'Check')),
    ).toBeInTheDocument();
    await wait(700);
    expect(screen.getByText('1 of 3')).toBeInTheDocument();
    expect(screen.getByText('Checking carrier tracking for 1Z84F0')).toBeInTheDocument();

    await until('3 lookups');
    expect(screen.getByText(/a carrier delay holds your order/)).toBeInTheDocument();
    press(/Checked the order and policy/);
    expect(screen.getAllByRole('link')).toHaveLength(2);
  });

  it('re-runs the failed jobs in order', async () => {
    render(<Pipeline />);
    const rerun = screen.getByRole('button', { name: 'Re-run failed jobs' });
    press(/Installed dependencies/);
    expect(screen.getByText('Restored the pnpm store from cache')).toBeInTheDocument();

    fireEvent.click(rerun);
    expect(screen.getByText('Running 418 tests')).toBeInTheDocument();
    expect(status()).toHaveTextContent('Re-running 3 jobs');
    await wait(1800);
    expect(screen.getByText('Ran 418 tests')).toBeInTheDocument();
    expect(screen.getByText('Building the app')).toBeInTheDocument();
    await wait(1800);
    await wait(1800);

    expect(status()).toHaveTextContent('All jobs passed');
    expect(screen.getByText('Deployed a preview')).toBeInTheDocument();
    expect(rerun).toBeDisabled();
  });

  it('opens the slow path and each span on demand', () => {
    render(<Spans />);
    expect(screen.getByRole('button', { name: /payments\.createIntent/ })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    expect(screen.getByText('api.payments.example')).not.toBeVisible();

    press(/POST \/v1\/payment_intents/);

    expect(screen.getByText('api.payments.example')).toBeVisible();
  });

  it('resends the webhook and stamps the attempt with the time', async () => {
    vi.setSystemTime(new Date(2026, 9, 1, 15, 30, 0));
    render(<Webhook />);
    expect(status()).toHaveTextContent('3 attempts');

    press('Resend event');
    expect(status()).toHaveTextContent('Sending');
    expect(screen.getByText('Sending attempt 4')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Resend event' })).toBeDisabled();
    await wait(1400);

    expect(status()).toHaveTextContent('4 attempts');
    expect(screen.getByRole('button', { name: /Attempt 4 delivered/ })).toHaveTextContent(
      '15:30:01',
    );
    press(/Attempt 1 timed out/);
    expect(screen.getByRole('button', { name: /Attempt 1 timed out/ })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
  });
});
