import { IconStack } from '@repo/ui/components/icon-stack';
import { render, screen } from '@testing-library/react';
import type { CSSProperties } from 'react';

describe('IconStack', () => {
  it('draws three hidden-from-assistive-tech layers and places the content over them', () => {
    const { container } = render(
      <IconStack>
        <span>glyph</span>
      </IconStack>,
    );

    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    expect(container.querySelectorAll('svg g')).toHaveLength(3);
    expect(screen.getByText('glyph').parentElement).toHaveAttribute(
      'data-slot',
      'icon-stack-content',
    );
  });

  it('omits the content wrapper when there are no children', () => {
    const { container } = render(<IconStack />);

    expect(container.querySelector('[data-slot="icon-stack-content"]')).toBeNull();
  });

  it('lets a style override move the content while keeping the default for the other axis', () => {
    const style: CSSProperties & { '--icon-stack-content-x': string } = {
      '--icon-stack-content-x': '50%',
    };
    render(<IconStack data-testid="stack" style={style} />);
    const stack = screen.getByTestId('stack');

    expect(stack.style.getPropertyValue('--icon-stack-content-x')).toBe('50%');
    expect(stack.style.getPropertyValue('--icon-stack-content-y')).toBe('58%');
  });
});
