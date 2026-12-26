import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@repo/ui/components/accordion';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const Faq = ({
  onValueChange,
  multiple = false,
}: {
  onValueChange?: (value: string[]) => void;
  multiple?: boolean;
}) => (
  <Accordion multiple={multiple} onValueChange={onValueChange}>
    <AccordionItem value="ship">
      <AccordionTrigger>Shipping</AccordionTrigger>
      <AccordionContent>Ships in two days.</AccordionContent>
    </AccordionItem>
    <AccordionItem value="returns">
      <AccordionTrigger>Returns</AccordionTrigger>
      <AccordionContent>Thirty day returns.</AccordionContent>
    </AccordionItem>
    <AccordionItem value="legal" disabled>
      <AccordionTrigger>Legal</AccordionTrigger>
      <AccordionContent>Fine print.</AccordionContent>
    </AccordionItem>
  </Accordion>
);

describe('Accordion', () => {
  it('expands and collapses a section on click', async () => {
    render(<Faq />);
    const trigger = screen.getByRole('button', { name: 'Shipping' });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('Ships in two days.')).not.toBeInTheDocument();

    await userEvent.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('region', { name: 'Shipping' })).toHaveTextContent(
      'Ships in two days.',
    );

    await userEvent.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
  });

  it('keeps only one section open by default', async () => {
    const onValueChange = vi.fn();
    render(<Faq onValueChange={onValueChange} />);

    await userEvent.click(screen.getByRole('button', { name: 'Shipping' }));
    await userEvent.click(screen.getByRole('button', { name: 'Returns' }));

    expect(screen.getByRole('button', { name: 'Shipping' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    expect(onValueChange.mock.lastCall?.at(0)).toEqual(['returns']);
  });

  it('allows several open sections when multiple', async () => {
    render(<Faq multiple />);

    await userEvent.click(screen.getByRole('button', { name: 'Shipping' }));
    await userEvent.click(screen.getByRole('button', { name: 'Returns' }));

    expect(screen.getAllByRole('region')).toHaveLength(2);
  });

  it('toggles from the keyboard', async () => {
    render(<Faq />);
    await userEvent.tab();
    await userEvent.keyboard('{Enter}');

    expect(screen.getByRole('button', { name: 'Shipping' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
  });

  it('ignores a disabled section', async () => {
    const onValueChange = vi.fn();
    render(<Faq onValueChange={onValueChange} />);

    await userEvent.click(screen.getByRole('button', { name: 'Legal' }));

    expect(onValueChange).not.toHaveBeenCalled();
    expect(screen.queryByText('Fine print.')).not.toBeInTheDocument();
  });
});
