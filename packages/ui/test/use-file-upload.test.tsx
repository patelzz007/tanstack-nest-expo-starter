import { formatBytes, useFileUpload, type FileUploadOptions } from '@repo/ui/hooks/use-file-upload';
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const createUrl = vi.fn<(blob: Blob) => string>(() => 'blob:preview');
const revokeUrl = vi.fn<(url: string) => void>();

beforeAll(() => {
  URL.createObjectURL = createUrl;
  URL.revokeObjectURL = revokeUrl;
});

beforeEach(() => {
  createUrl.mockClear();
  revokeUrl.mockClear();
});

const file = (name: string, type = 'text/plain', size = 4) =>
  new File(['x'.repeat(size)], name, { type });

const setup = (options: FileUploadOptions = {}) => renderHook(() => useFileUpload(options));

type Hook = ReturnType<typeof setup>['result'];

const names = (result: Hook) => result.current[0].files.map((entry) => entry.file.name);
const add = (result: Hook, ...files: File[]) => act(() => result.current[1].addFiles(files));

const stored = { id: 'a', name: 'old.png', size: 10, type: 'image/png', url: '/old.png' };

const Dropzone = ({ disabled, multiple }: { disabled?: boolean; multiple?: boolean }) => {
  const [state, actions] = useFileUpload({ multiple });
  return (
    <div
      role="group"
      aria-label="Drop files"
      onDragEnter={actions.handleDragEnter}
      onDragLeave={actions.handleDragLeave}
      onDragOver={actions.handleDragOver}
      onDrop={actions.handleDrop}
    >
      <input {...actions.getInputProps()} aria-label="Upload" disabled={disabled} />
      <button type="button" onClick={actions.openFileDialog}>
        Browse
      </button>
      <output>{state.isDragging ? 'dragging' : 'idle'}</output>
      <ul>
        {state.files.map((entry) => (
          <li key={entry.id}>{entry.file.name}</li>
        ))}
      </ul>
    </div>
  );
};

const zone = () => screen.getByRole('group', { name: 'Drop files' });
const listed = () => screen.queryAllByRole('listitem').map((item) => item.textContent);

describe('useFileUpload', () => {
  it('starts from initial files, using their urls as previews', () => {
    const { result } = setup({ initialFiles: [stored] });

    expect(result.current[0].files).toEqual([{ file: stored, id: 'a', preview: '/old.png' }]);
  });

  it('replaces the file in single mode', () => {
    const { result } = setup();

    add(result, file('one.txt'));
    add(result, file('two.txt'));

    expect(names(result)).toEqual(['two.txt']);
  });

  it('appends in multiple mode, skipping duplicates, and reports changes', () => {
    const onFilesChange = vi.fn();
    const onFilesAdded = vi.fn();
    const { result } = setup({ multiple: true, onFilesChange, onFilesAdded });

    add(result, file('one.txt'));
    add(result, file('one.txt'), file('two.txt'));

    expect(names(result)).toEqual(['one.txt', 'two.txt']);
    expect(onFilesAdded).toHaveBeenLastCalledWith([
      expect.objectContaining({ preview: 'blob:preview' }),
    ]);
    expect(onFilesChange).toHaveBeenLastCalledWith(result.current[0].files);
  });

  it('rejects a whole batch that exceeds maxFiles', () => {
    const onError = vi.fn();
    const { result } = setup({ multiple: true, maxFiles: 1, onError });

    add(result, file('one.txt'), file('two.txt'));

    expect(names(result)).toEqual([]);
    expect(result.current[0].errors).toEqual(['You can only upload a maximum of 1 files.']);
    expect(onError).toHaveBeenCalledWith(result.current[0].errors);
  });

  it('rejects oversized files and lets the errors be cleared', () => {
    const onError = vi.fn();
    const { result } = setup({ maxSize: 5, onError });

    add(result, file('big.txt', 'text/plain', 6));

    expect(names(result)).toEqual([]);
    expect(result.current[0].errors).toEqual(['File exceeds the maximum size of 5Bytes.']);
    expect(onError).toHaveBeenCalledTimes(1);

    act(() => result.current[1].clearErrors());
    expect(result.current[0].errors).toEqual([]);
  });

  it.each([
    ['.PDF', 'doc.pdf', 'application/pdf', true],
    ['image/*', 'a.png', 'image/png', true],
    ['text/plain, image/png', 'a.png', 'image/png', true],
    ['image/*', 'doc.pdf', 'application/pdf', false],
    ['.png', 'a.jpg', 'image/jpeg', false],
  ])('with accept "%s" handles %s', (accept, name, type, accepted) => {
    const { result } = setup({ accept });

    add(result, file(name, type));

    expect(names(result)).toEqual(accepted ? [name] : []);
    expect(result.current[0].errors).toEqual(
      accepted ? [] : [`File "${name}" is not an accepted file type.`],
    );
  });

  it('keeps the valid files of a mixed batch', () => {
    const { result } = setup({ multiple: true, accept: 'image/*' });

    add(result, file('a.png', 'image/png'), file('b.txt'));

    expect(names(result)).toEqual(['a.png']);
    expect(result.current[0].errors).toHaveLength(1);
  });

  it('releases image previews on remove and clear', () => {
    const { result } = setup({ multiple: true });
    add(result, file('a.png', 'image/png'), file('b.png', 'image/png', 5));

    act(() => result.current[1].removeFile(result.current[0].files[0]?.id ?? ''));
    expect(names(result)).toEqual(['b.png']);
    expect(revokeUrl).toHaveBeenCalledTimes(1);

    act(() => result.current[1].clearFiles());
    expect(names(result)).toEqual([]);
    expect(revokeUrl).toHaveBeenCalledTimes(2);
  });

  it('builds input props from the options, allowing overrides', () => {
    const { result } = setup({ accept: 'image/*', multiple: true });

    expect(result.current[1].getInputProps()).toMatchObject({
      type: 'file',
      accept: 'image/*',
      multiple: true,
    });
    expect(result.current[1].getInputProps({ accept: '.pdf', multiple: false })).toMatchObject({
      accept: '.pdf',
      multiple: false,
    });
  });

  it('adds files chosen through the input and opens its dialog on request', async () => {
    render(<Dropzone />);
    const input = screen.getByLabelText('Upload');
    const click = vi.fn();
    input.addEventListener('click', click);

    await userEvent.click(screen.getByRole('button', { name: 'Browse' }));
    expect(click).toHaveBeenCalledTimes(1);

    // The hook's default accept="*" is ignored by browsers, but user-event would filter every file out.
    await userEvent.setup({ applyAccept: false }).upload(input, file('cv.txt'));
    expect(listed()).toEqual(['cv.txt']);
  });

  it('tracks dragging and takes only the first dropped file in single mode', () => {
    render(<Dropzone />);

    fireEvent.dragEnter(zone());
    expect(screen.getByRole('status')).toHaveTextContent('dragging');

    fireEvent.drop(zone(), { dataTransfer: { files: [file('a.txt'), file('b.txt')] } });

    expect(screen.getByRole('status')).toHaveTextContent('idle');
    expect(listed()).toEqual(['a.txt']);
  });

  it('takes every dropped file in multiple mode', () => {
    render(<Dropzone multiple />);

    fireEvent.drop(zone(), { dataTransfer: { files: [file('a.txt'), file('b.txt')] } });

    expect(listed()).toEqual(['a.txt', 'b.txt']);
  });

  it('stays dragging over its own children and stops on leaving', () => {
    render(<Dropzone />);
    fireEvent.dragEnter(zone());

    // jsdom has no DragEvent, so a MouseEvent carries relatedTarget.
    const leave = (relatedTarget: Element) =>
      fireEvent(
        zone(),
        new MouseEvent('dragleave', { bubbles: true, cancelable: true, relatedTarget }),
      );

    leave(screen.getByRole('button'));
    expect(screen.getByRole('status')).toHaveTextContent('dragging');

    leave(document.body);
    expect(screen.getByRole('status')).toHaveTextContent('idle');
  });

  it('ignores drops while the input is disabled', () => {
    render(<Dropzone disabled />);

    fireEvent.drop(zone(), { dataTransfer: { files: [file('a.txt')] } });

    expect(listed()).toEqual([]);
  });
});

describe('formatBytes', () => {
  it.each([
    [0, '0 Bytes'],
    [512, '512Bytes'],
    [1024, '1KB'],
    [1536, '1.5KB'],
    [5 * 1024 ** 2, '5MB'],
  ])('formats %i', (bytes, text) => {
    expect(formatBytes(bytes)).toBe(text);
  });

  it('honours the decimals argument', () => {
    expect(formatBytes(1500, 0)).toBe('1KB');
  });
});
