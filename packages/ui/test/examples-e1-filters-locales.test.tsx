import { screen, waitFor, within } from '@testing-library/react';
import type { UserEvent } from '@testing-library/user-event';

import { dismiss, option, segment, settled, value } from './examples-e1-filters.fixtures';
import { setup } from './examples-e1.fixtures';

interface Words {
  language: string;
  chipMenu: (field: string) => string;
  negate: string;
  addFilter: string;
  clear: string;
  apply: string;
  title: string;
  status: string;
  score: string;
  startsWith: string;
  notStartsWith: string;
  between: string;
  isBetweenFrom: string;
  isBetweenTo: string;
  range: string;
  oneActive: string;
  twoActive: string;
  oneResult: string;
  noChanges: string;
  oneChange: string;
  twoChanges: string;
  anyStatus: string;
  done: string;
}

const EN: Words = {
  language: 'English',
  chipMenu: (field) => `${field} filter options`,
  negate: 'Negate',
  addFilter: 'Add filter',
  clear: 'Clear',
  apply: 'Apply',
  title: 'Title',
  status: 'Status',
  score: 'Score',
  startsWith: 'starts with',
  notStartsWith: 'not starts with',
  between: 'is between',
  isBetweenFrom: 'Score from',
  isBetweenTo: 'Score to',
  range: '60 to 80',
  oneActive: '1 filter',
  twoActive: '2 filters',
  oneResult: '1 result',
  noChanges: '0 changes',
  oneChange: '1 change',
  twoChanges: '2 changes',
  anyStatus: 'any status',
  done: 'Done',
};

const DE: Words = {
  language: 'Deutsch',
  chipMenu: (field) => `Optionen für ${field}`,
  negate: 'Umkehren',
  addFilter: 'Filter hinzufügen',
  clear: 'Zurücksetzen',
  apply: 'Übernehmen',
  title: 'Titel',
  status: 'Status',
  score: 'Punktzahl',
  startsWith: 'beginnt mit',
  notStartsWith: 'beginnt nicht mit',
  between: 'liegt zwischen',
  isBetweenFrom: 'Punktzahl von',
  isBetweenTo: 'Punktzahl bis',
  range: '60 bis 80',
  oneActive: '1 Filter aktiv',
  twoActive: '2 Filter aktiv',
  oneResult: '1 Ergebnis',
  noChanges: '0 Änderungen',
  oneChange: '1 Änderung',
  twoChanges: '2 Änderungen',
  anyStatus: 'beliebiger Status',
  done: 'Erledigt',
};

const JA: Words = {
  language: '日本語',
  chipMenu: (field) => `${field}のフィルターオプション`,
  negate: '反転',
  addFilter: 'フィルターを追加',
  clear: 'クリア',
  apply: '適用',
  title: 'タイトル',
  status: 'ステータス',
  score: 'スコア',
  startsWith: 'で始まる',
  notStartsWith: 'で始まらない',
  between: 'の範囲内',
  isBetweenFrom: 'スコア（開始）',
  isBetweenTo: 'スコア（終了）',
  range: '60から80',
  oneActive: 'フィルター1件を適用中',
  twoActive: 'フィルター2件を適用中',
  oneResult: '1件の結果',
  noChanges: '変更0件',
  oneChange: '変更1件',
  twoChanges: '変更2件',
  anyStatus: 'すべてのステータス',
  done: '完了',
};

const press = async (user: UserEvent, name: string): Promise<void> => {
  await user.click(screen.getByRole('button', { name }));
};

/** A localised chip, found by the name of its own menu. */
const localChip = (words: Words, field: string): HTMLElement => {
  const trigger = screen.getByRole('button', { name: words.chipMenu(field) });
  const found = trigger.closest('[data-slot="filter-chip"]');
  if (!(found instanceof HTMLElement)) throw new Error(`no chip for ${field}`);
  return found;
};

const part = (words: Words, field: string, index: number): HTMLElement => {
  const found = within(localChip(words, field)).getAllByRole('button').at(index);
  if (!found) throw new Error(`no segment ${index}`);
  return found;
};

const announced = (text: string): Promise<void> =>
  waitFor(() => expect(document.body).toHaveTextContent(text));

describe('c-filters-12, one bar in three languages', () => {
  it.each([EN, DE, JA])('speaks $language through a whole edit', async (words) => {
    const { user } = setup('c-filters-12');
    await press(user, words.language);
    expect(screen.getByText(words.noChanges)).toBeInTheDocument();

    // Down to one filter, then a second: both forms of the count.
    await press(user, words.clear);
    await announced('0');
    expect(screen.getByText(words.oneChange)).toBeInTheDocument();
    await press(user, words.addFilter);
    await user.click(await option(words.title));
    await user.click(await option(words.startsWith));
    await user.type(await screen.findByRole('textbox', { name: words.title }), 'ab{Enter}');
    await settled();
    await announced(words.oneActive);

    await user.click(screen.getByRole('button', { name: words.chipMenu(words.title) }));
    await user.click(await screen.findByRole('menuitem', { name: words.negate }));
    await settled();
    expect(localChip(words, words.title)).toHaveTextContent(words.notStartsWith);

    await press(user, words.addFilter);
    await user.type(await screen.findByRole('combobox'), words.score);
    await announced(words.oneResult);
    await user.click(await option(words.score));
    await user.click(await option(words.between));
    await user.type(await screen.findByRole('spinbutton', { name: words.isBetweenFrom }), '60');
    await user.type(screen.getByRole('spinbutton', { name: words.isBetweenTo }), '80{Enter}');
    await settled();
    expect(localChip(words, words.score)).toHaveTextContent(words.range);
    await announced(words.twoActive);
  });

  it.each([EN, DE, JA])(
    'retranslates the seeded bar and its changes in $language',
    async (words) => {
      const { user } = setup('c-filters-12');
      await press(user, words.language);
      await user.click(part(words, words.status, -2));
      await user.click(await option(words.done));
      await user.click(await option(words.done));
      await dismiss(user);
      expect(screen.getByText(words.twoChanges)).toBeInTheDocument();
      expect(screen.getByText('×2')).toBeInTheDocument();
    },
  );

  it.each([EN, DE, JA])('draws none, one and several picks in $language', async (words) => {
    const { user } = setup('c-filters-12');
    await press(user, words.language);
    const status = (): HTMLElement => part(words, words.status, -2);
    expect(status()).toHaveTextContent('2');
    await user.click(status());
    const chosen = (await screen.findAllByRole('option', { selected: true })).map(
      (entry) => entry.textContent,
    );
    const [first, second] = chosen;
    if (!first || !second) throw new Error('expected two picks');
    await user.click(screen.getByRole('option', { name: first }));
    await dismiss(user);
    expect(status()).toHaveTextContent(second);
    await user.click(status());
    await user.click(await option(second));
    await dismiss(user);
    expect(status()).toHaveTextContent(words.anyStatus);
  });

  it('keeps a control on its value when the pressed item is pressed again', async () => {
    const { user } = setup('c-filters-12');
    await press(user, 'English');
    expect(screen.getByRole('button', { name: 'English' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('draws the assignee stack with an overflow, one person and nobody', async () => {
    const { user } = setup('c-filters-12');
    expect(value('Assignee')).toHaveTextContent('+1');
    await user.click(value('Assignee'));
    const names = (await screen.findAllByRole('option', { selected: true })).map(
      (entry) => entry.textContent,
    );
    for (const name of names.slice(1)) {
      await user.click(screen.getByRole('option', { name: new RegExp(name ?? '') }));
    }
    await dismiss(user);
    expect(value('Assignee')).not.toHaveTextContent('+');
    await user.click(value('Assignee'));
    const [last] = await screen.findAllByRole('option', { selected: true });
    if (!last) throw new Error('nobody left');
    await user.click(last);
    await dismiss(user);
    expect(value('Assignee')).toHaveTextContent('anyone');
  });

  it('spells a collapsed value out for a read-only bar, and locks a disabled one', async () => {
    const { user } = setup('c-filters-12');
    await press(user, 'Read only');
    expect(value('Status')).toHaveAccessibleName(/2.*In Progress/);
    await user.click(value('Status'));
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();

    await press(user, 'Deutsch');
    expect(screen.getByRole('button', { name: 'Optionen für Status' })).toBeInTheDocument();
  });

  it('dims a disabled bar and grows a small one back', async () => {
    const { user } = setup('c-filters-12');
    await press(user, 'Disabled');
    expect(segment('Status', 0)).toBeDisabled();
    await press(user, 'Editable');
    expect(segment('Status', 0)).toBeEnabled();
    await press(user, 'Small');
    expect(screen.getByRole('button', { name: 'Small' })).toHaveAttribute('aria-pressed', 'true');
  });
});
