import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { renderToString } from 'react-dom/server';

const modules = import.meta.glob<Record<'Pattern', () => ReactElement>>(
  '../src/components/examples/c-questionnaire-*.tsx',
  { eager: true },
);

function example(index: number): () => ReactElement {
  const module = modules[`../src/components/examples/c-questionnaire-${index}.tsx`];
  if (!module) throw new Error(`No questionnaire example ${index}`);
  return module.Pattern;
}

function show(index: number): void {
  const Pattern = example(index);
  render(<Pattern />);
}

const button = (name: string | RegExp): HTMLElement => screen.getByRole('button', { name });
const choose = async (name: RegExp, role: 'radio' | 'checkbox' = 'radio'): Promise<void> =>
  userEvent.click(screen.getByRole(role, { name }));
const next = async (): Promise<void> => userEvent.click(button('Next'));
const heading = (text: string | RegExp): Promise<HTMLElement> => screen.findByText(text);

/** Picks one answer per question, moving on after each but the last. */
async function answer(...names: RegExp[]): Promise<void> {
  for (const [index, name] of names.entries()) {
    if (index > 0) await next();
    await choose(name);
  }
}

describe('questionnaire examples', () => {
  it('c-questionnaire-1 summarizes the three answers and starts over', async () => {
    show(1);
    await next();
    expect(screen.getByRole('radio', { name: /Shipping product work/ })).toBeVisible();

    await answer(/Running client projects/, /2 to 10/, /A weekly report/);
    await userEvent.click(button('Finish setup'));

    expect(await heading('Your workspace is ready')).toBeInTheDocument();
    expect(screen.getAllByRole('definition').map((node) => node.textContent)).toEqual([
      'Running client projects',
      '2 to 10',
      'A weekly report',
    ]);

    await userEvent.click(button('Start over'));
    expect(screen.getByRole('radio', { name: /Running client projects/ })).not.toBeChecked();
  });

  it('c-questionnaire-2 counts the workflows and lists those switched on', async () => {
    show(2);
    await choose(/Daily digest/, 'checkbox');
    await choose(/Incident alerts/, 'checkbox');
    await choose(/Release notes/, 'checkbox');
    await choose(/Release notes/, 'checkbox');
    expect(screen.getByText('2 of 6 selected')).toBeInTheDocument();

    await next();
    await answer(/A named team lead/, /Once a week/);
    await userEvent.click(button('Turn these on'));

    expect(await heading('Notifications switched on')).toBeInTheDocument();
    expect(document.body).toHaveTextContent('2 of 6 workflows');
    expect(document.body).toHaveTextContent('Daily digestIncident alerts');
    expect(document.body).toHaveTextContent(
      'Reviewed by a named team lead, delivered once a week.',
    );

    await userEvent.click(button('Change answers'));
    expect(screen.getByText('0 of 6 selected')).toBeInTheDocument();
  });

  it('c-questionnaire-3 reports a picked answer and a written one', async () => {
    show(3);
    await userEvent.type(screen.getByRole('textbox', { name: /./ }), 'A podcast');
    await next();
    await answer(/A tool we have outgrown/, /This quarter/);
    await userEvent.click(screen.getByRole('button', { name: /Send|Submit|Finish|Share/ }));

    expect(await heading('Thanks, that helps')).toBeInTheDocument();
    expect(document.body).toHaveTextContent('A podcast');
    expect(document.body).toHaveTextContent('A tool we have outgrown');
    expect(document.body).toHaveTextContent('This quarter');

    await userEvent.click(button('Answer again'));
    expect(screen.getByRole('radio', { name: /Search/ })).not.toBeChecked();
  });

  it('c-questionnaire-4 tracks the step and queues a pipeline from the source', async () => {
    show(4);
    const progress = screen.getByRole('progressbar');
    expect(progress).toHaveAttribute('aria-valuetext', 'Step 1 of 4 - Source');

    await answer(/An event stream/);
    await next();
    expect(progress).toHaveAttribute('aria-valuetext', 'Step 2 of 4 - Volume');
    await choose(/Under 1M rows/);
    await next();
    await answer(/The on-call rota/, /A teammate/);
    await userEvent.click(
      screen.getByRole('button', { name: /Create|Queue|Set up|Submit|Finish/ }),
    );

    expect(await heading('Pipeline queued')).toBeInTheDocument();
    expect(document.body).toHaveTextContent('from an event stream');

    await userEvent.click(button('Set up another'));
    expect(screen.getByRole('progressbar')).toHaveAttribute(
      'aria-valuetext',
      'Step 1 of 4 - Source',
    );
  });

  it('c-questionnaire-5 reports the optional question as skipped', async () => {
    show(5);
    expect(screen.getByText('Optional - not answered')).toBeInTheDocument();
    await answer(/Another vendor/);
    await next();
    await userEvent.click(button('Skip for now'));
    expect(screen.getByText('Optional - skipped')).toBeInTheDocument();
    await choose(/A weekend/);
    await userEvent.click(button('Book the migration'));

    expect(await heading('Migration booked')).toBeInTheDocument();
    expect(document.body).toHaveTextContent('Skipped');

    await userEvent.click(button('Start over'));
    expect(screen.getByText('Optional - not answered')).toBeInTheDocument();
  });

  it('c-questionnaire-5 reports a written note for the optional question', async () => {
    show(5);
    await answer(/An in-house tool/);
    await next();
    await userEvent.type(
      screen.getByRole('textbox', { name: 'Something else to watch out for' }),
      'Audit trail',
    );
    expect(screen.getByText('Optional - answered')).toBeInTheDocument();
    await next();
    await choose(/A weekday evening/);
    await userEvent.click(button('Book the migration'));

    expect(await heading('Migration booked')).toBeInTheDocument();
    expect(document.body).toHaveTextContent('Audit trail');
  });

  it('c-questionnaire-6 sends the visitor back to fix a plan the region cannot take', async () => {
    show(6);
    await answer(/A region you manage/, /Starter/, /Our legal team/);
    await userEvent.click(button('Request the agreement'));

    expect(await heading(/Pick another plan/)).toBeInTheDocument();

    await choose(/Enterprise/);
    await waitFor(() => expect(screen.queryByText(/Pick another plan/)).not.toBeInTheDocument());
    await next();
    await userEvent.click(button('Request the agreement'));

    expect(await heading('Agreement on its way')).toBeInTheDocument();
    expect(screen.getAllByRole('definition').map((node) => node.textContent)).toEqual([
      'A region you manage',
      'Enterprise',
      'Our legal team',
    ]);

    await userEvent.click(button('Start over'));
    expect(screen.getByRole('radio', { name: /United States/ })).toBeVisible();
  });

  it('c-questionnaire-7 asks a shared workspace who owns it', async () => {
    show(7);
    await choose(/A team inside one company/);
    expect(screen.getAllByRole('progressbar').at(0)).toHaveTextContent(/1 of 4/);
    await next();
    await choose(/Ines Roca/);
    await next();
    await answer(/People and their roles/, /Later this week/);
    await userEvent.click(button('Create the workspace'));

    expect(await heading('Workspace created')).toBeInTheDocument();
    expect(screen.getAllByRole('definition').map((node) => node.textContent)).toEqual([
      'A team inside one company',
      'Ines Roca',
      'People and their roles',
      'Later this week',
    ]);
    await userEvent.click(button('Create another'));
    expect(screen.getByRole('radio', { name: /Just me/ })).toBeVisible();
  });

  it('c-questionnaire-7 has no owner for a solo workspace, and resets the branch', async () => {
    show(7);
    await choose(/Client work/);
    await userEvent.click(button('Start over'));
    expect(screen.getAllByRole('progressbar').at(0)).toHaveTextContent(/1 of 3/);

    await answer(/Just me/, /Projects and their tasks/, /Right away/);
    await userEvent.click(button('Create the workspace'));

    expect(await heading('Workspace created')).toBeInTheDocument();
    expect(screen.getByText('Not applicable')).toBeInTheDocument();
  });

  it.each([
    [3, 'How did you first hear about us?'],
    [5, 'Optional - not answered'],
  ])('c-questionnaire-%i renders its first question on the server', (index, text) => {
    const Pattern = example(index);

    expect(renderToString(<Pattern />)).toContain(text);
  });
});
