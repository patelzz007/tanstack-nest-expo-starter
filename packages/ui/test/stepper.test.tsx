import {
  Stepper,
  StepperContent,
  StepperDescription,
  StepperIndicator,
  StepperItem,
  StepperNav,
  StepperPanel,
  StepperSeparator,
  StepperTitle,
  StepperTrigger,
} from '@repo/ui/components/stepper';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

type Props = React.ComponentProps<typeof Stepper> & {
  steps?: number[];
  disabledStep?: number;
  loading?: boolean;
  forceMount?: boolean;
};

const Wizard = ({ steps = [1, 2, 3], disabledStep, loading, forceMount, ...props }: Props) => (
  <Stepper {...props}>
    <StepperNav>
      {steps.map((step) => (
        <StepperItem key={step} step={step} disabled={step === disabledStep} loading={loading}>
          <StepperTrigger>
            <StepperIndicator>{step}</StepperIndicator>
            <StepperTitle>Step {step}</StepperTitle>
            <StepperDescription>About {step}</StepperDescription>
          </StepperTrigger>
          <StepperSeparator />
        </StepperItem>
      ))}
    </StepperNav>
    <StepperPanel>
      {steps.map((step) => (
        <StepperContent key={step} value={step} forceMount={forceMount}>
          Panel {step}
        </StepperContent>
      ))}
    </StepperPanel>
  </Stepper>
);

const trigger = (step: number) => screen.getByRole('button', { name: new RegExp(`Step ${step}`) });

describe('Stepper', () => {
  it('marks earlier, current and later steps', () => {
    render(<Wizard defaultValue={2} />);

    expect(trigger(1)).toHaveAttribute('data-state', 'completed');
    expect(trigger(2)).toHaveAttribute('data-state', 'active');
    expect(trigger(2)).toHaveAttribute('aria-current', 'step');
    expect(trigger(3)).toHaveAttribute('data-state', 'inactive');
    expect(trigger(1)).toHaveAttribute('tabindex', '-1');
    expect(trigger(2)).toHaveAttribute('tabindex', '0');
  });

  it('changes step and panel on click', async () => {
    const onValueChange = vi.fn();
    render(<Wizard onValueChange={onValueChange} />);

    await userEvent.click(trigger(3));

    expect(onValueChange).toHaveBeenCalledExactlyOnceWith(3);
    expect(screen.getByText('Panel 3')).toBeInTheDocument();
    expect(screen.queryByText('Panel 1')).not.toBeInTheDocument();
  });

  it('stays on a controlled value until the owner changes it', async () => {
    const onValueChange = vi.fn();
    render(<Wizard value={1} onValueChange={onValueChange} />);

    await userEvent.click(trigger(2));

    expect(onValueChange).toHaveBeenCalledWith(2);
    expect(screen.getByText('Panel 1')).toBeInTheDocument();
  });

  it('moves focus with arrows, Home and End, wrapping, and selects with Enter', async () => {
    render(<Wizard />);
    await userEvent.tab();
    expect(trigger(1)).toHaveFocus();

    await userEvent.keyboard('{ArrowRight}');
    expect(trigger(2)).toHaveFocus();
    await userEvent.keyboard('{End}');
    expect(trigger(3)).toHaveFocus();
    await userEvent.keyboard('{ArrowDown}');
    expect(trigger(1)).toHaveFocus();
    await userEvent.keyboard('{ArrowLeft}');
    expect(trigger(3)).toHaveFocus();
    await userEvent.keyboard('{Home}{ArrowRight}{Enter}');

    expect(screen.getByText('Panel 2')).toBeInTheDocument();
  });

  it('drops an unmounted step from the keyboard order', async () => {
    const { rerender } = render(<Wizard />);
    rerender(<Wizard steps={[1, 3]} />);

    trigger(1).focus();
    await userEvent.keyboard('{ArrowRight}');

    expect(trigger(3)).toHaveFocus();
  });

  it('does not activate a disabled step', async () => {
    const onValueChange = vi.fn();
    render(<Wizard disabledStep={2} onValueChange={onValueChange} />);

    await userEvent.click(trigger(2));

    expect(trigger(2)).toBeDisabled();
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it('swaps in state indicators, preferring loading for the current step', () => {
    render(<Wizard defaultValue={2} loading indicators={{ completed: 'done', loading: 'busy' }} />);

    expect(trigger(1)).toHaveTextContent('done');
    expect(trigger(2)).toHaveTextContent('busy');
    expect(trigger(2)).toHaveAttribute('data-loading', 'true');
    expect(trigger(3)).toHaveTextContent(/^3Step 3/);
  });

  it('keeps inactive content mounted but hidden with forceMount', () => {
    render(<Wizard forceMount />);

    expect(screen.getByText('Panel 1')).toBeVisible();
    expect(screen.getByText('Panel 2')).toHaveAttribute('hidden');
  });
});
