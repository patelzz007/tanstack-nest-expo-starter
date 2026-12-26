import { Marker, MarkerContent, MarkerIcon } from '@repo/ui/components/marker';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

describe('Marker', () => {
  it('uses the default variant and hides its icon from assistive technology', () => {
    render(
      <Marker title="status">
        <MarkerIcon>★</MarkerIcon>
        <MarkerContent>Thinking</MarkerContent>
      </Marker>,
    );

    expect(screen.getByTitle('status')).toHaveAttribute('data-variant', 'default');
    expect(screen.getByText('★')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByText('Thinking')).not.toHaveAttribute('aria-hidden');
  });

  it.each<'separator' | 'border'>(['separator', 'border'])('marks the %s variant', (variant) => {
    render(
      <Marker title="m" variant={variant}>
        x
      </Marker>,
    );

    expect(screen.getByTitle('m')).toHaveAttribute('data-variant', variant);
  });

  it('can render as a clickable button', async () => {
    const onClick = vi.fn();
    render(<Marker render={<button type="button" onClick={onClick} />}>Show steps</Marker>);

    await userEvent.click(screen.getByRole('button', { name: 'Show steps' }));

    expect(onClick).toHaveBeenCalledTimes(1);
  });
});
