import { screen, within } from '@testing-library/react';
import type { UserEvent } from '@testing-library/user-event';

import {
  addFilter,
  chip,
  chipAction,
  condition,
  dismiss,
  option,
  settled,
  toggle,
  value,
} from './examples-e1-filters.fixtures';
import { setup } from './examples-e1.fixtures';

describe('c-filters-2, a deep schema', () => {
  it('reads the seeded chain and drills into a generated level', async () => {
    const { user } = setup('c-filters-2');
    expect(value('Lifecycle stage')).toHaveTextContent('Customer');

    await addFilter(user, /Custom fields/);
    expect(await option(/Person/)).toHaveTextContent('250');
    await user.click(await option(/Company/));
    // The level is windowed, so jsdom draws no rows: the announcement carries the count.
    expect(await screen.findByText('Company, level 3, 250 items')).toBeInTheDocument();
    await dismiss(user);

    await user.click(screen.getByRole('button', { name: 'Clear' }));
    expect(
      screen.queryByRole('button', { name: 'Lifecycle stage filter options' }),
    ).not.toBeInTheDocument();
  });
});

describe('c-filters-3, badges that collapse', () => {
  it('shows badges up to two picks, a stack past that and a word for none', async () => {
    const { user } = setup('c-filters-3');
    expect(value('Status')).toHaveTextContent('5');
    expect(value('Priority')).toHaveTextContent('UrgentCritical');

    await toggle(user, 'Priority', 'Low');
    expect(value('Priority')).toHaveTextContent('3');
    await toggle(user, 'Priority', 'Low', 'Urgent', 'Critical');
    expect(value('Priority')).toHaveTextContent('any priority');

    await toggle(user, 'Status', 'In progress', 'In review', 'Done', 'Shipped');
    expect(value('Status')).toHaveTextContent('Backlog');
    await toggle(user, 'Status', 'Backlog');
    expect(value('Status')).toHaveTextContent('any status');
  });
});

const total = (): number => {
  if (screen.queryByText('No staff match these filters')) return 0;
  const found = /\bof (\d+)/.exec(document.body.textContent ?? '');
  return Number(found?.at(1));
};

const firstRow = (): string => screen.getAllByRole('row').at(1)?.textContent ?? '';

const reset = async (user: UserEvent): Promise<void> => {
  await user.click(screen.getByRole('button', { name: 'Clear' }));
};

const addText = async (
  user: UserEvent,
  field: string,
  operator: string | RegExp,
  text: string,
): Promise<void> => {
  await addFilter(user, field, operator);
  await user.type(await screen.findByRole('textbox', { name: field }), `${text}{Enter}`);
  await settled();
};

describe('c-filters-7, filtering a staff table', () => {
  it.each<[string | RegExp, string, number]>([
    [/^contains/, 'JOHN', 2],
    ['does not contain', 'john', 10],
    ['starts with', 'alex', 1],
    ['ends with', '.au', 0],
    [/^is$/, 'nobody', 0],
    ['is not', 'nobody', 12],
  ])('narrows by name with "%s %s"', async (operator, text, expected) => {
    const { user } = setup('c-filters-7');
    expect(total()).toBe(10);
    await reset(user);
    expect(total()).toBe(12);
    await addText(user, 'Staff', operator, text);
    expect(total()).toBe(expected);
  });

  it.each<[string, number]>([
    ['is empty', 0],
    ['is not empty', 12],
  ])('narrows with "%s", which takes no value', async (operator, expected) => {
    const { user } = setup('c-filters-7');
    await reset(user);
    await addFilter(user, 'Staff', operator);
    await settled();
    expect(total()).toBe(expected);
  });

  it('negates a condition that has no opposite', async () => {
    const { user } = setup('c-filters-7');
    await reset(user);
    await addText(user, 'Staff', 'starts with', 'alex');
    await chipAction(user, 'Staff', 'Negate');
    expect(total()).toBe(11);
  });

  it('includes, excludes and negates statuses, ignoring an emptied one', async () => {
    const { user } = setup('c-filters-7');
    await condition(user, 'Status', 'is none of');
    await dismiss(user);
    expect(total()).toBe(2);
    await condition(user, 'Status', 'is any of');
    await dismiss(user);

    await chipAction(user, 'Status', 'Negate');
    expect(total()).toBe(2);
    await chipAction(user, 'Status', 'Negate');

    await toggle(user, 'Status', 'Invited');
    expect(total()).toBe(7);
    expect(value('Status')).toHaveTextContent('Active');
    await toggle(user, 'Status', 'Active');
    expect(value('Status')).toHaveTextContent('any status');
    expect(total()).toBe(12);
  });

  it('collapses several priorities, statuses and availabilities to a count', async () => {
    const { user } = setup('c-filters-7');
    await toggle(user, 'Status', 'Suspended');
    expect(value('Status')).toHaveTextContent('3');

    await addFilter(user, 'Priority', 'is any of');
    await user.click(await option('Urgent'));
    await dismiss(user);
    expect(value('Priority')).toHaveTextContent('Urgent');
    expect(total()).toBe(2);
    await toggle(user, 'Priority', 'High');
    expect(value('Priority')).toHaveTextContent('2');
    await toggle(user, 'Priority', 'High', 'Urgent');
    expect(value('Priority')).toHaveTextContent('any priority');

    await addFilter(user, 'Availability', 'is any of');
    await user.click(await option('Online'));
    await dismiss(user);
    expect(value('Availability')).toHaveTextContent('Online');
    await toggle(user, 'Availability', 'Away');
    expect(value('Availability')).toHaveTextContent('2');
    await toggle(user, 'Availability', 'Away', 'Online');
    expect(value('Availability')).toHaveTextContent('any availability');
    expect(chip('Availability')).toBeInTheDocument();
  });

  it('pages the rows and goes back to the first page when the query changes', async () => {
    const { user } = setup('c-filters-7');
    expect(firstRow()).toContain('Alex Johnson');
    await user.click(screen.getByRole('button', { name: 'Go to next page' }));
    expect(firstRow()).not.toContain('Alex Johnson');
    await toggle(user, 'Status', 'Invited');
    expect(firstRow()).toContain('Alex Johnson');
  });

  it.each(['Staff', 'Occupation', 'Priority', 'Status', 'Availability', 'Location'])(
    'sorts by %s',
    async (title) => {
      const { user } = setup('c-filters-7');
      const header = within(screen.getByRole('table')).getByRole('button', { name: title });
      await user.click(header);
      const items = screen.queryAllByRole('menuitem');
      const descending = items.find((item) => item.textContent === 'Desc');
      if (descending) await user.click(descending);
      expect(
        screen.getAllByRole('columnheader').map((cell) => cell.getAttribute('aria-sort')),
      ).toContain(descending || title === 'Staff' ? 'descending' : 'ascending');
    },
  );
});
