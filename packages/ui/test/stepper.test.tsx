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
  useStepper,
} from '@repo/ui/components/stepper';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';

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

/** A trigger replacement that drops the ref, so the stepper never learns of its button. */
const Unregistered = ({
  onKeyDown,
  children,
}: Pick<React.ComponentProps<'button'>, 'onKeyDown' | 'children'>) => (
  <button type="button" onKeyDown={onKeyDown}>
    {children}
  </button>
);

/** A consumer of the public context that registers one node by hand. */
const Registrar = () => {
  const { registerTrigger, stepsCount } = useStepper();
  const [node] = useState(() => document.createElement('button'));
  return (
    <>
      <output>{stepsCount}</output>
      <button type="button" onClick={() => registerTrigger(node)}>
        add
      </button>
      <button type="button" onClick={() => registerTrigger(null)()}>
        add nothing
      </button>
    </>
  );
};

describe('Stepper edges', () => {
  it('counts a registered node once and ignores a missing one', async () => {
    render(
      <Stepper>
        <Registrar />
      </Stepper>,
    );

    await userEvent.click(screen.getByRole('button', { name: 'add nothing' }));
    expect(screen.getByRole('status')).toHaveTextContent('0');
    await userEvent.click(screen.getByRole('button', { name: 'add' }));
    await userEvent.click(screen.getByRole('button', { name: 'add' }));
    expect(screen.getByRole('status')).toHaveTextContent('1');
  });

  it('ignores navigation keys on a trigger it cannot focus', async () => {
    render(
      <Stepper>
        <StepperNav>
          <StepperItem step={1}>
            <StepperTrigger render={<Unregistered />}>Lone</StepperTrigger>
          </StepperItem>
        </StepperNav>
      </Stepper>,
    );
    const lone = screen.getByRole('button', { name: 'Lone' });
    lone.focus();

    await userEvent.keyboard('{ArrowRight}{ArrowLeft}{Home}{End}a');

    expect(lone).toHaveFocus();
  });

  it('honours an explicit tabIndex', () => {
    render(
      <Stepper>
        <StepperItem step={1}>
          <StepperTrigger tabIndex={5}>Only</StepperTrigger>
        </StepperItem>
      </Stepper>,
    );

    expect(screen.getByRole('button', { name: 'Only' })).toHaveAttribute('tabindex', '5');
  });

  it('uses the active and inactive indicators', () => {
    render(<Wizard indicators={{ active: 'now', inactive: 'later' }} />);

    expect(trigger(1)).toHaveTextContent('now');
    expect(trigger(2)).toHaveTextContent('later');
  });

  it('requires its parts to sit inside their providers', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(() => render(<StepperNav />)).toThrow('useStepper must be used within a Stepper');
    expect(() => render(<StepperTitle />)).toThrow('useStepItem must be used within a StepperItem');
    vi.restoreAllMocks();
  });
});
