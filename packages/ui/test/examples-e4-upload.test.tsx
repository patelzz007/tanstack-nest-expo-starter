import { Pattern as Avatar } from '@repo/ui/components/examples/c-file-upload-1';
import { Pattern as Profile } from '@repo/ui/components/examples/c-file-upload-2';
import { Pattern as Compact } from '@repo/ui/components/examples/c-file-upload-3';
import { Pattern as Gallery } from '@repo/ui/components/examples/c-file-upload-4';
import { Pattern as Cover } from '@repo/ui/components/examples/c-file-upload-10';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';

import {
  advance,
  dropFiles,
  fileOf,
  pickFiles,
  picker,
  useFakeUploads,
} from './examples-e4.upload';

useFakeUploads();

const button = (name: string | RegExp): HTMLElement => screen.getByRole('button', { name });
const png = (name = 'me.png', size = 4): File => fileOf(name, 'image/png', size);
const pdf = (): File => fileOf('notes.pdf', 'application/pdf');

/** The element that takes drops: the dashed frame of the example. */
function zone(): Element {
  const node = document.querySelector('.border-dashed, .border-solid');
  if (!node) throw new Error('No drop zone');
  return node;
}

describe('c-file-upload-1', () => {
  it('previews the chosen image and removes it', () => {
    render(<Avatar />);
    const open = vi.spyOn(HTMLInputElement.prototype, 'click');
    fireEvent.click(button('Upload image'));
    expect(open).toHaveBeenCalledOnce();

    pickFiles(png());
    expect(screen.getByRole('img', { name: 'Preview of uploaded image' })).toHaveAttribute('src');
    expect(screen.getByText('me.png')).toBeInTheDocument();
    expect(button('Change image')).toBeInTheDocument();

    fireEvent.click(button('Remove me.png'));
    expect(screen.getByText('No image attached')).toBeInTheDocument();
  });
});

describe('c-file-upload-2', () => {
  it('shows the default avatar, takes a new one and lets it go', () => {
    const onFileChange = vi.fn();
    render(<Profile defaultAvatar="/me.png" onFileChange={onFileChange} />);
    expect(screen.getByRole('img', { name: 'Avatar' })).toHaveAttribute('src', '/me.png');

    dropFiles(zone(), png());
    expect(screen.getByText('Avatar uploaded')).toBeInTheDocument();
    expect(onFileChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ preview: expect.stringMatching(/^blob:/) }),
    );

    fireEvent.click(button('Remove avatar'));
    expect(screen.getByText('Upload avatar')).toBeInTheDocument();
    expect(onFileChange).toHaveBeenLastCalledWith(null);
  });

  it('highlights a drag and reports a file that is too large', () => {
    render(<Profile maxSize={1} />);
    const frame = zone();
    fireEvent.dragEnter(frame);
    expect(frame).toHaveClass('border-primary');
    fireEvent.dragLeave(frame);
    expect(frame).not.toHaveClass('border-primary');

    pickFiles(png());
    expect(screen.getByRole('alert')).toHaveTextContent('exceeds the maximum size');
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });
});

describe('c-file-upload-3', () => {
  it('lists thumbnails for images and an icon for the rest', () => {
    render(<Compact accept="*" />);
    const frame = zone();
    expect(screen.getByText(/max 3 files/)).toBeInTheDocument();
    fireEvent.dragEnter(frame);
    expect(button('Add files')).toHaveClass('animate-bounce');

    dropFiles(frame, png(), pdf());
    expect(screen.getByRole('img', { name: 'me.png' })).toHaveAttribute('title', 'me.png (4Bytes)');
    expect(screen.getByTitle('notes.pdf (4Bytes)').tagName).toBe('DIV');
    expect(screen.getByText('2/3')).toBeInTheDocument();

    for (const remove of screen.getAllByRole('button', { name: 'Remove file' })) {
      fireEvent.click(remove);
    }
    expect(screen.getByText(/Drop files here/)).toBeInTheDocument();
  });

  it('refuses more files than it holds', () => {
    render(<Compact maxFiles={1} />);

    pickFiles(png(), png('other.png', 5));

    expect(screen.getByRole('alert')).toHaveTextContent('maximum of 1 files');
  });
});

describe('c-file-upload-4', () => {
  it('previews a gallery image in a dialog', async () => {
    vi.useRealTimers();
    render(<Gallery />);
    expect(screen.getByText('Gallery (3/10)')).toBeInTheDocument();
    const thumbnail = screen.getByRole('img', { name: 'avatar-1.png' });
    expect(thumbnail).toHaveClass('opacity-0');
    fireEvent.load(thumbnail);
    expect(thumbnail).toHaveClass('opacity-100');

    const [preview] = screen.getAllByRole('button', { name: 'Preview image' });
    if (preview) fireEvent.click(preview);
    const full = await screen.findByRole('img', { name: 'Preview' });
    expect(full).toHaveClass('opacity-0');
    fireEvent.load(full);
    expect(full).toHaveClass('opacity-100');

    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('adds, removes and clears files', () => {
    const onFilesChange = vi.fn();
    render(<Gallery accept="*" onFilesChange={onFilesChange} />);
    const frame = zone();
    fireEvent.dragEnter(frame);
    expect(frame).toHaveClass('border-primary');

    dropFiles(frame, png(), pdf());
    expect(screen.getByText('Gallery (5/10)')).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: 'notes.pdf' })).not.toBeInTheDocument();
    expect(onFilesChange).toHaveBeenCalled();

    const [remove] = screen.getAllByRole('button', { name: 'Remove file' });
    if (remove) fireEvent.click(remove);
    expect(screen.getByText('Gallery (4/10)')).toBeInTheDocument();

    fireEvent.click(button('Clear all'));
    expect(screen.queryByText(/Gallery \(/)).not.toBeInTheDocument();
  });

  it('reports a file that is not an image', () => {
    render(<Gallery />);
    const open = vi.spyOn(HTMLInputElement.prototype, 'click');
    fireEvent.click(button('Select images'));
    expect(open).toHaveBeenCalledOnce();

    pickFiles(pdf());

    expect(screen.getByRole('alert')).toHaveTextContent('not an accepted file type');
  });
});

describe('c-file-upload-10', () => {
  const cover = (): HTMLElement => screen.getByRole('img', { name: 'Cover' });

  it('fades the cover in once it has loaded, or failed to', () => {
    const view = render(<Cover />);
    expect(screen.getByText('Loading image...')).toBeInTheDocument();
    fireEvent.load(cover());
    expect(cover()).toHaveClass('opacity-100');
    view.unmount();

    render(<Cover />);
    fireEvent.error(cover());
    expect(screen.queryByText('Loading image...')).not.toBeInTheDocument();
  });

  it('uploads a new cover to the end', async () => {
    const onImageChange = vi.fn();
    render(<Cover onImageChange={onImageChange} />);
    const file = png();

    dropFiles(picker().parentElement ?? document.body, file);
    expect(onImageChange).toHaveBeenLastCalledWith(file);
    expect(screen.getByText('0%')).toBeInTheDocument();
    await advance(400);
    expect(screen.getByText('20%')).toBeInTheDocument();
    await advance(2000);

    expect(screen.queryByText(/%$/)).not.toBeInTheDocument();
    expect(screen.queryByText('Upload failed')).not.toBeInTheDocument();
  });

  it('offers a retry when the upload fails', async () => {
    render(<Cover />);
    vi.mocked(Math.random).mockReturnValue(0.05);
    pickFiles(png());

    await advance(5000);
    expect(screen.getByText('Upload failed. Please try again.')).toBeInTheDocument();

    vi.mocked(Math.random).mockReturnValue(0.5);
    fireEvent.click(button('Retry Upload'));
    expect(screen.queryByText('Upload failed')).not.toBeInTheDocument();
    await advance(5000);
    expect(screen.queryByText('Upload failed')).not.toBeInTheDocument();
  });

  it('stops the upload of a cover that is removed', async () => {
    const onImageChange = vi.fn();
    render(<Cover onImageChange={onImageChange} />);
    vi.mocked(Math.random).mockReturnValue(0.05);
    const open = vi.spyOn(HTMLInputElement.prototype, 'click');
    fireEvent.click(button('Change Cover'));
    expect(open).toHaveBeenCalledOnce();
    pickFiles(png());

    fireEvent.click(button('Remove'));
    await advance(5000);

    expect(onImageChange).toHaveBeenLastCalledWith(null);
    expect(screen.queryByText('Upload failed')).not.toBeInTheDocument();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('asks for a file from the empty state and reports a wrong one', () => {
    render(<Cover />);
    pickFiles(pdf());
    expect(screen.getByRole('alert')).toHaveTextContent('not an accepted file type');

    fireEvent.click(button('Remove'));
    const open = vi.spyOn(picker(), 'click');
    fireEvent.click(screen.getByText('Upload Cover Image'));
    expect(open).toHaveBeenCalledOnce();
    expect(within(document.body).getByText('Browse Files')).toBeInTheDocument();
  });
});
