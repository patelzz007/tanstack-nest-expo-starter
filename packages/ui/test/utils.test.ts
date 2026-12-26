import { cn } from '@repo/ui/lib/utils';

describe('cn', () => {
  it('joins class names and drops falsy values', () => {
    expect(cn('a', false, null, undefined, '', 'b')).toBe('a b');
  });

  it('understands conditional objects and nested arrays', () => {
    expect(cn({ a: true, b: false }, ['c', ['d']])).toBe('a c d');
  });

  it('lets a later Tailwind class override a conflicting earlier one', () => {
    expect(cn('px-2 py-1', 'px-4')).toBe('py-1 px-4');
    expect(cn('text-sm text-muted-foreground', 'text-destructive')).toBe(
      'text-sm text-destructive',
    );
  });

  it('keeps classes that differ only by variant', () => {
    expect(cn('bg-muted', 'hover:bg-accent')).toBe('bg-muted hover:bg-accent');
  });
});
