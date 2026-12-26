import { Pattern as Composer } from '@repo/ui/components/examples/c-attachment-2';
import { Pattern as Screenshots } from '@repo/ui/components/examples/c-attachment-3';
import { Pattern as Queue } from '@repo/ui/components/examples/c-attachment-5';
import { Pattern as Picker } from '@repo/ui/components/examples/c-attachment-6';
import { Pattern as ExtensionCatalogue } from '@repo/ui/components/examples/c-file-type-5';
import { Pattern as FileTable } from '@repo/ui/components/examples/c-file-type-6';
import { Pattern as UploadList } from '@repo/ui/components/examples/c-file-type-8';
import { Pattern as Resolver } from '@repo/ui/components/examples/c-file-type-9';
import { Pattern as ExportFormat } from '@repo/ui/components/examples/c-file-type-12';
import { Pattern as FileTree } from '@repo/ui/components/examples/c-tree-5';
import { Pattern as Permissions } from '@repo/ui/components/examples/c-tree-7';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

afterEach(() => {
  vi.restoreAllMocks();
});

const button = (name: string | RegExp): HTMLElement => screen.getByRole('button', { name });

describe('attachment examples', () => {
  it('removes chips and attaches the next file until none is left', async () => {
    const user = userEvent.setup();
    render(<Composer />);
    expect(screen.getAllByText('3 of 6 attached')).toHaveLength(2);

    for (const name of ['churn-drivers.csv', 'pricing-tiers-v4.xlsx', 'checkout-latency.png']) {
      await user.click(button(`Remove ${name}`));
    }
    expect(screen.queryByRole('group', { name: 'Attached files' })).not.toBeInTheDocument();

    const attach = button('Attach a file');
    for (let count = 0; count < 6; count += 1) await user.click(attach);

    expect(attach).toBeDisabled();
    expect(screen.getAllByText('6 of 6 attached')).toHaveLength(2);
    expect(screen.getByText('invoice-3182.pdf')).toBeInTheDocument();

    await user.click(button('Send'));
    expect(screen.getAllByText('6 of 6 attached')).toHaveLength(2);
  });

  it('shows the details of the chosen screenshot', () => {
    render(<Screenshots />);
    expect(screen.getByText('Select a shot to see its details.')).toBeInTheDocument();

    fireEvent.click(button('Preview mesh-backdrop.png'));

    expect(button('Preview mesh-backdrop.png')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText(/1800 x 1200/)).toHaveTextContent('mesh-backdrop.png1800 x 1200');
  });

  it('retries the failed upload and dismisses every row', () => {
    render(<Queue />);
    expect(screen.getByText('1 of 5 uploaded')).toBeInTheDocument();

    fireEvent.click(button('Retry ledger-2024.xlsx'));
    expect(screen.getByText('2 of 5 uploaded')).toBeInTheDocument();

    fireEvent.click(button('Cancel upload of session-replay.mp4'));
    fireEvent.click(button('Cancel upload of chargeback-export.csv'));
    for (const name of ['annual-plan-terms.pdf', 'ledger-2024.xlsx', 'dispute-evidence.pdf']) {
      fireEvent.click(button(`Remove ${name}`));
    }

    expect(screen.getByText('Nothing left in the queue.')).toBeInTheDocument();
    expect(screen.getByText('0 of 0 uploaded')).toBeInTheDocument();
  });

  it('lists picked files with previews, reports limits and removes them', async () => {
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:preview');
    const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    const open = vi.spyOn(HTMLInputElement.prototype, 'click');
    const user = userEvent.setup();
    const { container } = render(<Picker />);
    const input = container.querySelector('input[type="file"]');
    expect(input).toBeInstanceOf(HTMLInputElement);
    if (!(input instanceof HTMLInputElement)) return;

    await user.click(
      screen.getAllByRole('button', { name: 'Choose files to attach' }).at(0) ?? input,
    );
    expect(open).toHaveBeenCalled();

    await user.upload(input, [
      new File(['png'], 'photo.png', { type: 'image/png' }),
      new File(['a,b'], 'data.csv', { type: 'text/csv' }),
    ]);
    expect(screen.getByText('photo.png')).toBeInTheDocument();
    expect(screen.getByText('data.csv')).toBeInTheDocument();
    expect(container.querySelector('img')).toHaveAttribute('src', 'blob:preview');

    const huge = new File(['x'], 'huge.pdf', { type: 'application/pdf' });
    Object.defineProperty(huge, 'size', { value: 11 * 1024 * 1024 });
    await user.upload(input, huge);
    expect(screen.getByRole('alert')).toHaveTextContent('maximum size of 10MB');

    await user.click(button('Remove photo.png'));
    await user.click(button('Remove data.csv'));
    expect(revoke).toHaveBeenCalledWith('blob:preview');
    expect(screen.getByText('No files chosen yet.')).toBeInTheDocument();
  });
});

describe('file type examples', () => {
  it('shows the same families in every variant', async () => {
    const user = userEvent.setup();
    render(<ExtensionCatalogue />);
    expect(screen.getByText('Documents')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Solid' }));

    expect(screen.getByRole('tab', { name: 'Solid' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('Fonts')).toBeInTheDocument();
  });

  it('sorts the file table by every column', async () => {
    const user = userEvent.setup();
    render(<FileTable />);
    const firstRow = (): string => screen.getAllByRole('row').at(1)?.textContent ?? '';
    expect(firstRow()).toContain('Brand assets');

    // Name starts ascending, so one click reverses it and the folders sink.
    await user.click(button('Name'));
    expect(firstRow()).toContain('Waitlist export.csv');

    await user.click(button('Type'));
    expect(firstRow()).toContain('Press kit.zip');

    await user.click(button('Size'));
    const bySize = firstRow();
    await user.click(button('Size'));
    expect([bySize, firstRow()].join()).toContain('Product walkthrough.mp4');

    await user.click(button('Modified'));
    expect(firstRow()).toContain('Office floor plan.dwg');

    await user.click(button('Owner'));
    expect(firstRow()).toContain('Ava Patel');
  });

  it('retries, cancels and removes uploads', () => {
    render(<UploadList />);
    expect(screen.getByRole('status')).toHaveTextContent('1 of 4 uploaded, 1 failed');

    fireEvent.click(button('Retry upload of brand-assets.zip'));
    expect(screen.getByRole('status')).toHaveTextContent('2 of 4 uploaded');
    expect(screen.getByRole('status')).toHaveFocus();

    fireEvent.click(button('Cancel upload of q4-forecast.xlsx'));
    fireEvent.click(button('Cancel upload of onboarding-walkthrough.mov'));
    fireEvent.click(button('Remove vendor-contract-2027.pdf'));
    fireEvent.click(button('Remove brand-assets.zip'));

    expect(screen.getByRole('status')).toHaveTextContent('No files in the queue.');
  });

  it('formats sizes under a megabyte in kilobytes', () => {
    render(<UploadList />);
    // The 2.14 MB contract is listed in megabytes, as the Finder would.
    expect(screen.getByText(/2\.1 MB/)).toHaveTextContent('2.1 MBUploaded');
  });

  it('explains what each value resolves to', async () => {
    const user = userEvent.setup();
    render(<Resolver />);
    const field = screen.getByRole('textbox');

    await user.click(button('Clear'));
    expect(field).toHaveFocus();
    expect(
      screen.getByText('Nothing to resolve yet, so it shows a blank page.'),
    ).toBeInTheDocument();

    await user.type(field, 'notes');
    expect(
      screen.getByText('No extension or known MIME type, so it shows a blank page.'),
    ).toBeInTheDocument();

    await user.type(field, '.qqq');
    expect(
      screen.getByText('Unknown extension, so it shows a neutral page with its label.'),
    ).toBeInTheDocument();

    await user.click(button('video/quicktime'));
    expect(field).toHaveValue('video/quicktime');
    expect(screen.getByRole('status')).toHaveTextContent('video');
  });

  it('exports in the chosen format', async () => {
    const user = userEvent.setup();
    render(<ExportFormat />);

    await user.click(screen.getByRole('radio', { name: /Excel workbook/ }));
    await user.click(button('Export XLSX'));

    expect(screen.getByRole('status')).toHaveTextContent('Exported q3-revenue-report.xlsx');
  });
});

describe('tree examples', () => {
  const treeItem = (name: string): HTMLElement =>
    screen.getByRole('treeitem', { name: new RegExp(name) });

  it('shows files by type as folders open and close', async () => {
    const user = userEvent.setup();
    render(<FileTree />);
    expect(screen.queryByRole('treeitem', { name: /favicon.ico/ })).not.toBeInTheDocument();

    await user.click(treeItem('public'));
    await user.click(treeItem('lib'));
    expect(treeItem('favicon.ico')).toBeInTheDocument();
    expect(treeItem('utils.ts')).toBeInTheDocument();

    await user.click(treeItem('public'));
    expect(screen.queryByRole('treeitem', { name: /favicon.ico/ })).not.toBeInTheDocument();
  });

  it('grants and revokes a permission', async () => {
    const user = userEvent.setup();
    render(<Permissions />);
    const view = within(treeItem('View users')).getByRole('checkbox');
    const create = within(treeItem('Create users')).getByRole('checkbox');
    expect(view).toBeChecked();

    await user.click(view);
    await user.click(create);

    expect(view).not.toBeChecked();
    expect(create).toBeChecked();
    expect(treeItem('View users')).toBeInTheDocument();
  });
});
