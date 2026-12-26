import {
  Questionnaire,
  QuestionnaireActions,
  QuestionnaireChoice,
  QuestionnaireChoiceDescription,
  QuestionnaireChoices,
  QuestionnaireError,
  QuestionnaireInput,
  QuestionnaireItem,
  QuestionnaireNext,
  QuestionnairePrevious,
  QuestionnaireProgress,
  QuestionnaireSkip,
  QuestionnaireSubmit,
  QuestionnaireTitle,
} from '@repo/ui/components/questionnaire';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

type SurveyProps = {
  onSubmit?: (answers: [string, string][]) => void;
  onItemChange?: (item: string) => void;
};

const Survey = ({ onSubmit, onItemChange }: SurveyProps) => (
  <Questionnaire
    onItemChange={onItemChange}
    onSubmit={(event) => {
      event.preventDefault();
      const entries = Array.from(
        new FormData(event.currentTarget),
        ([key, value]): [string, string] => [key, String(value)],
      );
      onSubmit?.(entries);
    }}
  >
    <QuestionnaireProgress />
    <QuestionnaireItem name="role" required>
      <QuestionnaireTitle>Your role?</QuestionnaireTitle>
      <QuestionnaireChoices>
        <QuestionnaireChoice value="dev">
          Developer
          <QuestionnaireChoiceDescription>Writes code</QuestionnaireChoiceDescription>
        </QuestionnaireChoice>
        <QuestionnaireChoice value="design">Designer</QuestionnaireChoice>
        <QuestionnaireChoice value="other" disabled>
          Other
        </QuestionnaireChoice>
      </QuestionnaireChoices>
      <QuestionnaireError>Choose a role.</QuestionnaireError>
    </QuestionnaireItem>
    <QuestionnaireItem name="team">
      <QuestionnaireTitle>Team name?</QuestionnaireTitle>
      <QuestionnaireInput aria-label="Team" />
    </QuestionnaireItem>
    <QuestionnaireActions>
      <QuestionnairePrevious />
      <QuestionnaireSkip />
      <QuestionnaireNext />
      <QuestionnaireSubmit />
    </QuestionnaireActions>
  </Questionnaire>
);

const button = (name: string) => screen.getByRole('button', { name });

describe('Questionnaire', () => {
  it('shows one question at a time with its choices', () => {
    render(<Survey />);

    expect(screen.getByRole('group', { name: 'Your role?' })).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Team name?' })).not.toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /developer/i })).not.toBeChecked();
    expect(screen.getByRole('radio', { name: /other/i })).toBeDisabled();
  });

  it('blocks Next on an unanswered required question and shows the error', async () => {
    const onItemChange = vi.fn();
    render(<Survey onItemChange={onItemChange} />);
    expect(screen.getByText('Choose a role.')).not.toBeVisible();

    await userEvent.click(button('Next'));

    expect(screen.getByText('Choose a role.')).toBeVisible();
    expect(onItemChange).not.toHaveBeenCalled();
  });

  it('moves forward and back, keeping the answer', async () => {
    const onItemChange = vi.fn();
    render(<Survey onItemChange={onItemChange} />);

    await userEvent.click(screen.getByRole('radio', { name: 'Designer' }));
    await userEvent.click(button('Next'));
    expect(onItemChange).toHaveBeenLastCalledWith('team');
    expect(screen.getByRole('textbox', { name: 'Team' })).toBeVisible();

    await userEvent.click(button('Previous'));
    expect(onItemChange).toHaveBeenLastCalledWith('role');
    expect(screen.getByRole('radio', { name: 'Designer' })).toBeChecked();
  });

  it('submits every answer from the last question', async () => {
    const onSubmit = vi.fn();
    render(<Survey onSubmit={onSubmit} />);

    await userEvent.click(screen.getByRole('radio', { name: /developer/i }));
    await userEvent.click(button('Next'));
    await userEvent.type(screen.getByRole('textbox', { name: 'Team' }), 'Core');
    await userEvent.click(button('Submit'));

    expect(onSubmit).toHaveBeenCalledWith([
      ['role', 'dev'],
      ['team', 'Core'],
    ]);
  });
});
