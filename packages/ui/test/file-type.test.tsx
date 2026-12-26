import {
  FILE_TYPE_CATEGORIES,
  FILE_TYPE_EXTENSION_NAMES,
  FileType,
  getFileType,
  getFileTypeCategory,
} from '@repo/ui/components/file-type';
import { render, screen } from '@testing-library/react';

describe('getFileType', () => {
  it.each([
    ['report.PDF', 'pdf'],
    ['/a/b/photo.final.png', 'png'],
    ['src/', 'folder'],
    ['https://example.com', 'empty'],
    ['https://example.com/a.zip?v=1.2', 'zip'],
    ['invoice #12.pdf', 'pdf'],
    ['application/pdf', 'pdf'],
    ['application/msword', 'doc'],
    ['audio/unknown-thing', 'audio'],
    ['.env.local', 'env'],
    ['Dockerfile.dev', 'dockerfile'],
    ['.dockerignore', 'ignore'],
    ['.gitignore', 'git'],
    ['notes', 'empty'],
    ['data.qqq', 'qqq'],
    ['', 'empty'],
    ['key.cer', 'crt'],
    ['text/pdf; charset=utf-8', 'pdf'],
    ['video/mp4', 'mp4'],
    ['image/a.png', 'png'],
    ['font/constructor', 'font'],
    ['model/constructor', 'empty'],
    ['constructor', 'empty'],
    ['C:\\docs\\readme', 'txt'],
    ['Dockerfile.md', 'md'],
    ['notes.', 'empty'],
    ['https://example.com/', 'empty'],
    ['?', 'empty'],
    ['pdf', 'pdf'],
    ['.hidden', 'empty'],
  ])('reads %j as %s', (input, expected) => {
    expect(getFileType(input)).toBe(expected);
  });

  it('groups types into families', () => {
    expect(getFileTypeCategory('.DOCX')).toBe('document');
    expect(getFileTypeCategory('xlsx')).toBe('spreadsheet');
    expect(getFileTypeCategory('qqq')).toBe('file');
    expect(getFileTypeCategory(undefined)).toBe('empty');
    FILE_TYPE_CATEGORIES.forEach((category) =>
      expect(getFileTypeCategory(category)).toBe(category),
    );
  });
});

describe('FileType', () => {
  it('names itself and shows the extension label', () => {
    render(<FileType type="pdf" />);
    const icon = screen.getByRole('img', { name: 'PDF file' });

    expect(icon).toHaveTextContent('PDF');
    expect(icon).toHaveAttribute('data-category', 'document');
    expect(icon).toHaveClass('text-orange-600');
  });

  it('includes a custom label in its accessible name', () => {
    render(<FileType type="docx" label="v3" />);

    expect(screen.getByRole('img', { name: 'v3, DOCX file' })).toHaveTextContent('v3');
  });

  it('draws the family glyph instead of the label on request', () => {
    const { container } = render(<FileType type="png" glyph />);

    expect(container.querySelector('[data-slot="file-type-glyph"]')).toBeInTheDocument();
    expect(container.querySelector('[data-slot="file-type-label"]')).toBeNull();
  });

  it('lets a custom icon replace glyph and label', () => {
    const { container } = render(<FileType type="pdf" icon={<span>lock</span>} />);

    expect(screen.getByText('lock').parentElement).toHaveAttribute(
      'data-slot',
      'file-type-custom-icon',
    );
    expect(container.querySelector('[data-slot="file-type-label"]')).toBeNull();
    expect(container.querySelector('[data-slot="file-type-glyph"]')).toBeNull();
  });

  it('hides an empty label and renders mono without the type color', () => {
    const { container } = render(<FileType type="pdf" label="" variant="mono" />);

    expect(container.querySelector('[data-slot="file-type-label"]')).toBeNull();
    expect(screen.getByRole('img')).toHaveClass('text-muted-foreground');
    expect(screen.getByRole('img')).not.toHaveClass('text-orange-600');
  });
});

describe('FileType details', () => {
  it('lists every extension in the table', () => {
    expect(FILE_TYPE_EXTENSION_NAMES).toContain('pdf');
    expect(FILE_TYPE_EXTENSION_NAMES.map((name) => getFileTypeCategory(name))).not.toContain(
      'file',
    );
  });

  it('sizes the label to its text, or four characters for a node', () => {
    const { container, rerender } = render(<FileType type="woff2" />);
    const label = (): Element | null => container.querySelector('[data-slot="file-type-label"]');
    expect(label()).toHaveStyle({ '--file-type-chars': '5' });

    rerender(<FileType type="pdf" label={<b>v2</b>} />);
    expect(label()).toHaveStyle({ '--file-type-chars': '4' });
  });

  it('spells out a shortened label and does not repeat a matching custom one', () => {
    render(<FileType type="dockerfile" label="Dockerfile" />);

    expect(screen.getByRole('img', { name: 'DOCKERFILE file' })).toHaveTextContent('Dockerfile');
  });

  it('draws a family glyph on a solid page for a type with no label', () => {
    const { container } = render(<FileType type="folder" variant="solid" />);

    expect(screen.getByRole('img', { name: 'Folder' })).toBeInTheDocument();
    expect(container.querySelector('[data-slot="file-type-glyph"]')).not.toBeNull();
  });
});
