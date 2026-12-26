import { screen, waitFor, within } from '@testing-library/react';
import type { UserEvent } from '@testing-library/user-event';

import { dismiss, option } from './examples-e1-filters.fixtures';
import { setup } from './examples-e1.fixtures';

const expression = (): HTMLElement => {
  const found = document.querySelector('code');
  if (!(found instanceof HTMLElement)) throw new Error('no expression');
  return found;
};

const node = (id: string): HTMLElement => {
  const found = document.querySelector(`[data-node-id="${id}"]`);
  if (!(found instanceof HTMLElement)) throw new Error(`no row ${id}`);
  return found;
};

const cell = (id: string, name: 'operator' | 'value' | 'menu'): HTMLElement => {
  const found = node(id).querySelector(`[data-filter-cell="${name}"]`);
  if (!(found instanceof HTMLElement)) throw new Error(`no ${name} cell`);
  return found;
};

const gone = (name: 'listbox' | 'menu'): Promise<void> =>
  waitFor(() => expect(screen.queryByRole(name)).not.toBeInTheDocument());

const operator = async (user: UserEvent, id: string, name: string): Promise<void> => {
  await user.click(cell(id, 'operator'));
  await user.click(await option(name));
  await gone('listbox');
};

const menu = async (user: UserEvent, id: string, name: string): Promise<void> => {
  await user.click(cell(id, 'menu'));
  await user.click(await screen.findByRole('menuitem', { name }));
  await gone('menu');
};

const pick = async (user: UserEvent, id: string, ...names: string[]): Promise<void> => {
  await user.click(cell(id, 'value'));
  for (const name of names) await user.click(await option(name));
  await dismiss(user);
};

const SEEDED =
  "state is any of ('in-progress', 'blocked') AND (story_points between 3 and 8 OR subject contains 'migration') AND repository_stars >= 100";

describe('c-filters-11, the expression readout', () => {
  it('prints the saved query, nests two levels and resets', async () => {
    const { user } = setup('c-filters-11');
    expect(expression()).toHaveTextContent(SEEDED);
    expect(screen.getByText('4 rules')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Nest two levels' }));
    expect(expression()).toHaveTextContent(
      "label_slugs has any of ('bug', 'regression') AND (state is 'blocked' OR (story_points >= 8 AND repository_branch starts with 'release/'))",
    );

    await user.click(screen.getByRole('button', { name: 'Reset' }));
    expect(expression()).toHaveTextContent(SEEDED);
  });

  it('brackets a negated rule and draws the status stack', async () => {
    const { user } = setup('c-filters-11');
    await menu(user, 'seed-4', 'Negate');
    expect(expression()).toHaveTextContent('repository_stars < 100');

    await menu(user, 'seed-3', 'Negate');
    expect(expression()).toHaveTextContent("subject does not contain 'migration'");

    await pick(user, 'seed-1', 'Blocked');
    expect(cell('seed-1', 'value')).toHaveTextContent('In progress');
    expect(expression()).toHaveTextContent("state is any of 'in-progress'");
    await pick(user, 'seed-1', 'In progress');
    expect(cell('seed-1', 'value')).toHaveTextContent('any status');

    await operator(user, 'seed-2', 'is empty');
    expect(expression()).toHaveTextContent('story_points is empty');
  });

  it('shows the missing bound of a half-made range as a gap', async () => {
    const { user } = setup('c-filters-11');
    await operator(user, 'seed-4', 'is between');
    expect(expression()).toHaveTextContent('repository_stars between 100 and ...');
  });

  it('keeps NOT around a condition with no opposite', async () => {
    const { user } = setup('c-filters-11');
    await operator(user, 'seed-3', 'starts with');
    await menu(user, 'seed-3', 'Negate');
    expect(expression()).toHaveTextContent("NOT (subject starts with 'migration')");
  });

  it('says everything once cleared, and marks a row still waiting for a condition', async () => {
    const { user } = setup('c-filters-11');
    await user.click(screen.getByRole('button', { name: 'Clear all' }));
    expect(expression()).toHaveTextContent('everything');

    await user.click(screen.getByRole('button', { name: 'Add group' }));
    expect(expression()).toHaveTextContent('everything');

    await user.click(screen.getByRole('button', { name: 'Add filter to this group' }));
    expect(expression()).toHaveTextContent('subject ...');
  });

  it.each([
    ['Priority', 'is any of', 'any priority', 'Low', 'High'],
    ['Assignee', 'has any of', 'anyone', 'Ada Lovelace', 'Grace Hopper'],
  ])('draws none, one and two of %s', async (field, condition, empty, first, second) => {
    const { user } = setup('c-filters-11');
    await user.click(screen.getByRole('button', { name: 'Clear all' }));
    await user.click(screen.getByRole('button', { name: 'Add filter' }));
    await user.click(await option(field));
    await user.click(await option(condition));
    await user.click(await option(new RegExp(first)));
    await dismiss(user);
    const value = (): HTMLElement => {
      const found = document.querySelector('[data-filter-cell="value"]');
      if (!(found instanceof HTMLElement)) throw new Error('no value');
      return found;
    };
    expect(value()).toHaveTextContent(first);
    await user.click(value());
    await user.click(await option(new RegExp(second)));
    await dismiss(user);
    expect(value()).toHaveTextContent('2');
    await user.click(value());
    await user.click(await option(new RegExp(first)));
    await user.click(await option(new RegExp(second)));
    await dismiss(user);
    expect(value()).toHaveTextContent(empty);
    expect(within(expression()).queryByText('everything')).not.toBeInTheDocument();
  });
});
