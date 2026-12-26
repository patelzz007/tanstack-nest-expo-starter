import { Pattern as Import } from '@repo/ui/components/examples/c-trace-15';
import { Pattern as Audit } from '@repo/ui/components/examples/c-trace-16';
import { Pattern as Review } from '@repo/ui/components/examples/c-trace-17';
import { Pattern as Evals } from '@repo/ui/components/examples/c-trace-18';
import { Pattern as Verification } from '@repo/ui/components/examples/c-trace-20';
import { Pattern as Domain } from '@repo/ui/components/examples/c-trace-21';
import { Pattern as Video } from '@repo/ui/components/examples/c-trace-22';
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
  it('counts the import up and announces the total once done', async () => {
    render(<Import />);
    expect(screen.getByText('Importing 2,404 contacts')).toBeInTheDocument();
    expect(status()).toHaveTextContent('');

    await until('in 2.1s');

    expect(screen.getByText('Imported 2,404 contacts')).toBeInTheDocument();
    expect(status()).toHaveTextContent('Imported 2404 contacts');
  });

  it('fixes each advisory and hands focus back to its row', () => {
    render(<Audit />);
    expect(screen.getByText('3 open, 2 high')).toBeInTheDocument();
    const fixes = [
      {
        row: /path-to-regexp 0.1.7/,
        action: 'Upgrade express to 4.20.0',
        done: 'Upgraded express to 4.20.0',
      },
      { row: /braces 3.0.2/, action: 'Update the lockfile', done: 'Updated braces to 3.0.3' },
      { row: /nanoid 3.3.7/, action: 'Update the lockfile', done: 'Updated nanoid to 3.3.8' },
    ];

    for (const { row, action, done } of fixes) {
      const trigger = screen.getByRole('button', { name: row });
      fireEvent.click(trigger);
      press(action);
      expect(trigger).toHaveTextContent(done);
      expect(trigger).toHaveFocus();
      expect(status()).toHaveTextContent(done);
      fireEvent.click(trigger);
    }

    expect(screen.getByText('all fixed')).toBeInTheDocument();
  });

  it('applies one review comment and dismisses the other', async () => {
    render(<Review />);
    expect(screen.getByText('2 open')).toBeInTheDocument();

    press(/Null user in getInvoice/);
    await wait(500);
    press('Apply suggestion');
    await wait(500);
    expect(screen.getByRole('button', { name: /Guarded the null user/ })).toBeInTheDocument();
    expect(screen.getByText('1 open')).toBeInTheDocument();

    press(/Password in the error log/);
    await wait(500);
    press('Dismiss');
    await wait(500);
    expect(screen.getByRole('button', { name: /Dismissed: Password/ })).toBeInTheDocument();
    expect(screen.getByText('0 open')).toBeInTheDocument();

    press(/Guarded the null user/);
    await wait(500);
    press('Close');
    await wait(500);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('filters the eval cases down to failures', () => {
    render(<Evals />);
    expect(screen.getByText('44 more cases passed')).toBeInTheDocument();
    press(/Chargeback already opened/);
    expect(screen.getByText('Hand off to billing')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('switch', { name: 'Failures only' }));

    expect(screen.queryByText('Refund request in German')).not.toBeInTheDocument();
    expect(screen.queryByText('44 more cases passed')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Damaged item refund/ })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
  });

  it('asks for a new proof of address while screening still runs', async () => {
    render(<Verification />);
    expect(screen.getByText('Screening sanctions and PEP lists')).toBeInTheDocument();

    press('Request a new document');

    expect(status()).toHaveTextContent('New proof of address requested');
    expect(screen.getByRole('button', { name: /Waiting for a new proof/ })).toHaveFocus();
    expect(screen.getByText(/Jordan was emailed/)).toBeInTheDocument();
    await wait(2400);
    expect(screen.getByText('no matches')).toBeInTheDocument();
  });

  it('announces when screening finishes', async () => {
    render(<Verification />);
    expect(status()).toHaveTextContent('');

    await wait(2400);

    expect(status()).toHaveTextContent('Screening finished, no matches');
  });

  it('checks the records twice before the domain is verified', async () => {
    const writeText = vi.fn<(value: string) => Promise<void>>().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    render(<Domain />);
    const again = screen.getByRole('button', { name: 'Check DNS again' });
    expect(screen.getByText('Look up SPF')).toBeInTheDocument();

    await wait(1600);
    expect(screen.getByText('Found 2 of 3 records, DMARC is missing')).toBeInTheDocument();
    expect(screen.getByText('DMARC not found on _dmarc.mail')).toBeInTheDocument();
    expect(screen.getByText('DNS changes can take up to an hour')).toBeInTheDocument();

    press('Copy the DKIM value');
    await wait(0);
    expect(writeText).toHaveBeenCalledWith('k1.dkim.mailer.dev');
    expect(screen.getByText('Copied the DKIM value')).toBeInTheDocument();
    await wait(1500);
    expect(screen.queryByText('Copied the DKIM value')).not.toBeInTheDocument();

    fireEvent.click(again);
    expect(screen.getByText('Checking')).toHaveFocus();
    await wait(1600);
    expect(screen.getByText('Verified all 3 records')).toBeInTheDocument();
    expect(screen.getByText('Ready to send from mail.northwind.dev')).toBeInTheDocument();
    expect(screen.getByText('Domain verified')).toBeInTheDocument();
    Reflect.deleteProperty(navigator, 'clipboard');
  });

  it('says nothing was copied when the clipboard is refused', async () => {
    const writeText = vi
      .fn<(value: string) => Promise<void>>()
      .mockRejectedValue(new Error('denied'));
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    render(<Domain />);

    press('Copy the SPF value');
    await wait(0);

    expect(writeText).toHaveBeenCalled();
    expect(screen.queryByText(/Copied the/)).not.toBeInTheDocument();
    Reflect.deleteProperty(navigator, 'clipboard');
  });

  it('encodes, makes thumbnails and publishes', async () => {
    render(<Video />);
    expect(screen.getByText('Encoding 3 renditions')).toBeInTheDocument();
    press(/Encoding 3 renditions/);
    expect(screen.getByRole('button', { name: /Encoding 3 renditions/ })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    press(/Encoding 3 renditions/);

    await until('Generating 24 thumbnails');
    expect(screen.getByText('Encoded 3 renditions')).toBeInTheDocument();
    await until('Publishing to the CDN');
    await until('Published to the CDN');

    expect(status()).toHaveTextContent('Video ready, 3 renditions published');
  });
});
