import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from '@repo/ui/components/resizable';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const Split = ({
  orientation,
  withHandle,
}: {
  orientation: 'horizontal' | 'vertical';
  withHandle?: boolean;
}) => (
  <ResizablePanelGroup orientation={orientation}>
    <ResizablePanel defaultSize="50%">Left</ResizablePanel>
    <ResizableHandle withHandle={withHandle} aria-label="Resize" />
    <ResizablePanel defaultSize="50%">Right</ResizablePanel>
  </ResizablePanelGroup>
);

describe('Resizable', () => {
  it('puts a vertical separator between side-by-side panels', () => {
    render(<Split orientation="horizontal" />);

    expect(screen.getByRole('separator', { name: 'Resize' })).toHaveAttribute(
      'aria-orientation',
      'vertical',
    );
    expect(screen.getByText('Left')).toBeInTheDocument();
    expect(screen.getByText('Right')).toBeInTheDocument();
  });

  it('puts a horizontal separator between stacked panels', () => {
    render(<Split orientation="vertical" />);

    expect(screen.getByRole('separator')).toHaveAttribute('aria-orientation', 'horizontal');
  });

  it('lets keyboard users reach the handle', async () => {
    render(<Split orientation="horizontal" />);

    await userEvent.tab();

    expect(screen.getByRole('separator')).toHaveFocus();
  });

  it('draws a grip only when asked', () => {
    const { rerender } = render(<Split orientation="horizontal" />);
    expect(screen.getByRole('separator')).toBeEmptyDOMElement();

    rerender(<Split orientation="horizontal" withHandle />);

    expect(screen.getByRole('separator')).not.toBeEmptyDOMElement();
  });
});
