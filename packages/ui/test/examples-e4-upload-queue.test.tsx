import { Pattern as Progress } from '@repo/ui/components/examples/c-file-upload-5';
import { Pattern as Rows } from '@repo/ui/components/examples/c-file-upload-6';
import { Pattern as Images } from '@repo/ui/components/examples/c-file-upload-7';
import { Pattern as SortableImages } from '@repo/ui/components/examples/c-file-upload-8';
import { Pattern as Cards } from '@repo/ui/components/examples/c-file-upload-9';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { Toaster } from 'sonner';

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
const buttons = (name: string): HTMLElement[] => screen.queryAllByRole('button', { name });
const png = (name = 'shot.png', size = 4): File => fileOf(name, 'image/png', size);
const clickFirst = (name: string): void => {
  const [node] = buttons(name);
  if (!node) throw new Error(`No button ${name}`);
  fireEvent.click(node);
};
const clickLast = (name: string): void => {
  const node = buttons(name).at(-1);
  if (!node) throw new Error(`No button ${name}`);
  fireEvent.click(node);
};
const framed = (): Element => picker().parentElement ?? document.body;

/** One file of every kind the file lists tell apart. */
const KINDS: [string, string, string][] = [
  ['photo.png', 'image/png', 'Image'],
  ['clip.mp4', 'video/mp4', 'Video'],
  ['song.wav', 'audio/wav', 'Audio'],
  ['paper.pdf', 'application/pdf', 'PDF'],
  ['letter.doc', 'application/msword', 'Word'],
  ['ledger.xls', 'application/vnd.ms-excel', 'Excel'],
  ['bundle.rar', 'application/vnd.rar', 'Archive'],
  ['data.json', 'application/json', 'JSON'],
  ['readme.txt', 'text/plain', 'Text'],
  ['blob.bin', 'application/octet-stream', 'File'],
];
const everyKind = (): File[] => KINDS.map(([name, type]) => fileOf(name, type));

describe.each([
  ['c-file-upload-5', Progress, 'Clear all'],
  ['c-file-upload-6', Rows, 'Remove all'],
  ['c-file-upload-9', Cards, 'Remove all'],
])('%s', (_name, Pattern, clear) => {
  const rendered = (name: string): boolean => screen.queryAllByText(name).length > 0;

  it('accepts every kind of file, uploads it and clears the list', async () => {
    const onFilesChange = vi.fn();
    render(<Pattern maxFiles={20} onFilesChange={onFilesChange} />);
    const frame = framed();
    fireEvent.dragEnter(frame);
    expect(frame).toHaveClass('border-primary');

    dropFiles(frame, ...everyKind());

    expect(frame).not.toHaveClass('border-primary');
    for (const [name] of KINDS) expect(rendered(name)).toBe(true);
    expect(onFilesChange).toHaveBeenCalled();
    await advance(20_000);
    expect(buttons('Retry upload')).toHaveLength(0);

    fireEvent.click(button(clear));
    expect(rendered('photo.png')).toBe(false);
  });

  it('lets a failed upload be tried again', async () => {
    render(<Pattern />);
    vi.mocked(Math.random).mockReturnValue(0.05);
    pickFiles(png());

    await advance(20_000);
    expect(buttons('Retry upload')).toHaveLength(1);

    vi.mocked(Math.random).mockReturnValue(0.5);
    clickFirst('Retry upload');
    expect(buttons('Retry upload')).toHaveLength(0);
    await advance(20_000);
    expect(buttons('Retry upload')).toHaveLength(0);
  });

  it('removes a file and leaves the rest', () => {
    render(<Pattern />);
    pickFiles(png());

    clickLast('Remove file');

    expect(rendered('shot.png')).toBe(false);
  });

  it('holds still when uploads are not simulated', async () => {
    render(<Pattern simulateUpload={false} />);
    pickFiles(png());

    await advance(20_000);

    expect(buttons('Retry upload')).toHaveLength(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('opens the file picker and reports a file over the limit', () => {
    render(<Pattern maxSize={1} />);
    const open = vi.spyOn(HTMLInputElement.prototype, 'click');
    const openers = screen.getAllByRole('button', {
      name: /^(Add files|browse files|Select files)$/i,
    });
    for (const opener of openers) {
      fireEvent.click(opener);
    }
    expect(open).toHaveBeenCalled();

    pickFiles(png());

    expect(screen.getByRole('alert')).toHaveTextContent('exceed the maximum size');
  });
});

describe('c-file-upload-6', () => {
  it('labels each file with its kind', () => {
    render(<Rows maxFiles={20} />);

    pickFiles(...everyKind());

    for (const [name, , label] of KINDS) {
      expect(screen.getByRole('row', { name: new RegExp(name) })).toHaveTextContent(label);
    }
  });
});

describe.each([
  ['c-file-upload-7', Images],
  ['c-file-upload-8', SortableImages],
])('%s', (_name, Pattern) => {
  const area = (): Element => {
    const node = screen
      .getByText('Choose a file or drag & drop here.')
      .closest('[data-slot="card"]');
    if (!node) throw new Error('No drop area');
    return node;
  };

  it('uploads dropped images and reports them once they are all done', async () => {
    const onImagesChange = vi.fn();
    const onUploadComplete = vi.fn();
    render(<Pattern onImagesChange={onImagesChange} onUploadComplete={onUploadComplete} />);
    fireEvent.dragEnter(area());
    expect(area()).toHaveClass('border-primary');
    fireEvent.dragLeave(area());
    expect(area()).not.toHaveClass('border-primary');

    // Each image draws its id from `Math.random`, under a clock that stands still.
    vi.mocked(Math.random).mockReturnValueOnce(0.1).mockReturnValueOnce(0.2);
    dropFiles(area(), png('one.png'), png('empty.png', 0));
    expect(screen.getByText('one.png')).toBeInTheDocument();
    expect(screen.getByText('0 Bytes')).toBeInTheDocument();
    expect(onImagesChange).toHaveBeenCalledOnce();
    await advance(100);
    expect(screen.getAllByText('Uploading... 10%')).toHaveLength(2);
    await advance(2000);

    expect(screen.queryByText(/Uploading/)).not.toBeInTheDocument();
    expect(onUploadComplete).toHaveBeenCalledOnce();
    expect(onUploadComplete.mock.lastCall?.at(0)).toEqual([
      expect.objectContaining({ status: 'completed' }),
      expect.objectContaining({ status: 'completed' }),
    ]);
  });

  it('ignores a drop with nothing in it', () => {
    render(<Pattern />);

    dropFiles(area());

    expect(screen.queryByText(/Uploading/)).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('refuses what is not an image, is too large or is one too many', () => {
    render(<Pattern maxFiles={1} maxSize={8} />);

    dropFiles(
      area(),
      fileOf('a.pdf', 'application/pdf'),
      png('big.png', 9),
      png('a.png'),
      png('b.png'),
    );

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('a.pdf: File must be an image');
    expect(alert).toHaveTextContent('big.png: File size must be less than');
    expect(alert).toHaveTextContent('b.png: Maximum 1 files allowed');
    expect(screen.queryByText('a.png')).toBeInTheDocument();
    expect(screen.queryByText('b.png')).not.toBeInTheDocument();
  });

  it('keeps nothing when every file is refused', () => {
    const onImagesChange = vi.fn();
    render(<Pattern onImagesChange={onImagesChange} />);

    dropFiles(area(), fileOf('a.pdf', 'application/pdf'));

    expect(screen.getByRole('alert')).toHaveTextContent('File must be an image');
    expect(onImagesChange).not.toHaveBeenCalled();
  });

  it('removes an upload from its thumbnail', () => {
    render(<Pattern />);
    dropFiles(area(), png());
    const thumbnail = document.querySelector('img[src^="blob:"]');
    const remove = thumbnail
      ?.closest('[data-slot="card"], [data-slot="sortable-item"]')
      ?.querySelector('[aria-label="Remove image"]');

    if (remove) fireEvent.click(remove);

    expect(document.querySelector('img[src^="blob:"]')).not.toBeInTheDocument();
    expect(screen.queryByText('shot.png')).not.toBeInTheDocument();
  });

  it('takes files from its own picker', () => {
    const inputs: HTMLInputElement[] = [];
    vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(function click(
      this: HTMLInputElement,
    ) {
      inputs.push(this);
    });
    render(<Pattern />);
    fireEvent.click(button('Browse File'));
    const [input] = inputs;
    expect(input).toHaveAttribute('accept', 'image/*');

    Object.defineProperty(input, 'files', { configurable: true, value: null });
    act(() => {
      input?.dispatchEvent(new Event('change'));
    });
    expect(screen.queryByText('shot.png')).not.toBeInTheDocument();

    Object.defineProperty(input, 'files', { configurable: true, value: [png()] });
    act(() => {
      input?.dispatchEvent(new Event('change'));
    });
    expect(screen.getByText('shot.png')).toBeInTheDocument();
  });

  it('removes a sample image', () => {
    render(<Pattern />);
    const before = buttons('Remove image').length;

    clickFirst('Remove image');

    expect(buttons('Remove image')).toHaveLength(before - 1);
    expect(screen.queryByRole('img', { name: 'Product view 1' })).not.toBeInTheDocument();
  });

  it('stops the upload of an image that is removed', async () => {
    const onUploadComplete = vi.fn();
    render(<Pattern onUploadComplete={onUploadComplete} />);
    dropFiles(area(), png());
    const before = buttons('Remove image').length;

    clickLast('Remove image');
    await advance(5000);

    expect(buttons('Remove image')).toHaveLength(before - 2);
    expect(URL.revokeObjectURL).toHaveBeenCalledOnce();
    expect(onUploadComplete).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('stops its uploads when it goes away', () => {
    const view = render(<Pattern />);
    dropFiles(area(), png());

    view.unmount();

    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('c-file-upload-8 reordering', () => {
  const COUNT = '[data-slot="sortable-item"]';
  const order = (): (string | null)[] =>
    [...document.querySelectorAll(`${COUNT} img`)].map((img) => img.getAttribute('alt'));

  it('moves an image with the keyboard and says so', async () => {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function rect(
      this: Element,
    ) {
      const item = this.closest(COUNT);
      const wrapper = this.closest('[style*="position: fixed"]');
      if (wrapper instanceof HTMLElement) {
        const { left, top, width, height } = wrapper.style;
        return new DOMRect(
          parseFloat(left),
          parseFloat(top),
          parseFloat(width),
          parseFloat(height),
        );
      }
      const index = item?.parentElement ? [...item.parentElement.children].indexOf(item) : 0;
      return new DOMRect(index * 100, 0, 90, 90);
    });
    render(
      <>
        <SortableImages />
        <Toaster />
      </>,
    );
    const [first, second, ...rest] = order();
    const [handle] = buttons('Drag to reorder');

    handle?.focus();
    for (const code of ['Space', 'ArrowRight', 'Space']) {
      fireEvent.keyDown(document.activeElement ?? document.body, { code });
      await advance(50);
    }

    expect(order()).toEqual([second, first, ...rest]);
    await advance(100);
    expect(screen.getByText('Images reordered successfully!')).toBeInTheDocument();
  });
});
