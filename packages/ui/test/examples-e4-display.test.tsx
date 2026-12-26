import { screen } from '@testing-library/react';

import { renderExample, slots } from './examples-e4.fixtures';

const texts = (slot: string): (string | null)[] => slots(slot).map((node) => node.textContent);

describe('avatar examples', () => {
  // Images never load in jsdom, so each avatar shows its fallback initials.
  it.each([
    [1, ['MR']],
    [2, ['AJ', '']],
    [3, ['AJ', 'AJ', 'AJ']],
    [4, ['EW', 'EW', 'EW', 'EW']],
    [5, ['MR', 'MR', 'MR', 'MR']],
    [6, ['AJ', 'AJ', 'SC', 'MR']],
    [7, ['NJ', 'AJ', 'SC', 'MR']],
    [8, ['AJ', 'SC', 'MR', 'EW']],
    [9, ['AJ', 'SC', 'MR', 'EW']],
    [10, ['CN', 'ML', 'ER']],
    [11, ['SC', 'MR', 'EW']],
    [12, ['NJ', 'AJ', 'SC']],
    [13, ['AJ', 'SC', 'MR', 'EW']],
    [14, ['AB', 'DV', 'SB', 'DB']],
    [15, ['AB', 'AB', 'AB', 'CB']],
    [16, ['AJ']],
    [17, ['CN']],
    [18, ['SC', 'MR', 'EW']],
    [19, ['CH']],
    [20, ['LT', 'NJ', 'MG', 'CH']],
    [21, ['CH', 'CH', 'CH', 'CH']],
    [22, ['DK', 'ML', 'ER', 'JW']],
    [23, ['DK', 'ML', 'ER', 'JW']],
    [24, ['DK', 'ML', 'ER', 'JW']],
    [25, ['AJ', 'SC', 'MR', 'EW']],
    [26, ['CH']],
    [27, ['CH']],
    [28, ['CN', 'LR', 'ER']],
    [29, ['CN', 'LR', 'EW']],
    [30, ['CN']],
    [31, ['AT', 'AT', 'AT', 'JB']],
    [32, ['CN']],
    [33, ['JD']],
    [34, ['JB']],
    [35, ['LT']],
  ])('c-avatar-%i falls back to the initials %j', (index, initials) => {
    renderExample(`c-avatar-${index}`);
    expect(texts('avatar-fallback')).toEqual(initials);
  });

  it.each([
    [11, '+3'],
    [20, 'Trusted by 100K+ users.'],
    [21, 'Joined by 500+ developers.'],
    [25, '+3'],
    [28, 'No active collaborators'],
    [29, '+5'],
    [34, '3'],
    [35, 'Liam Thompson'],
    [16, 'Founder & CEO'],
  ])('c-avatar-%i shows %s beside the avatars', (index, text) => {
    renderExample(`c-avatar-${index}`);
    expect(document.body).toHaveTextContent(text);
  });

  it('c-avatar-23 and c-avatar-24 stack their avatars through CSS custom properties', () => {
    for (const index of [23, 24]) {
      const { container, unmount } = renderExample(`c-avatar-${index}`);
      const stack = [...container.querySelectorAll('[style*="--index"]')];
      expect(stack.map((node) => node.getAttribute('style'))).toEqual([
        '--index: 0; z-index: 4;',
        '--index: 1; z-index: 3;',
        '--index: 2; z-index: 2;',
        '--index: 3; z-index: 1;',
      ]);
      unmount();
    }
  });
});

describe('badge examples', () => {
  it.each([
    [1, 'default'],
    [2, 'secondary'],
    [3, 'outline'],
    [4, 'destructive'],
    [5, 'info'],
    [6, 'success'],
    [7, 'warning'],
    [8, 'invert'],
    [9, 'primary-outline'],
    [10, 'info-outline'],
    [11, 'success-outline'],
    [12, 'warning-outline'],
    [13, 'destructive-outline'],
    [14, 'primary-light'],
    [15, 'info-light'],
    [16, 'success-light'],
    [17, 'warning-light'],
  ])('c-badge-%i is one badge labelled "Badge" (%s)', (index) => {
    renderExample(`c-badge-${index}`);
    expect(texts('badge')).toEqual(['Badge']);
  });

  it('gives every variant example its own look', () => {
    const looks = Array.from({ length: 17 }, (_, offset) => {
      const { unmount } = renderExample(`c-badge-${offset + 1}`);
      const look = slots('badge').at(0)?.getAttribute('class');
      unmount();
      return look;
    });
    expect(new Set(looks).size).toBe(17);
  });

  it.each([
    [18, ['Small', 'Default', 'Large']],
    [19, ['3', '3', '3', 'New', 'New', 'New', 'New', 'New', 'New']],
    [20, ['Badge']],
    [21, ['Badge']],
    [22, [' Badge']],
    [24, ['ALAlex']],
    [25, ['USA']],
  ])('c-badge-%i shows %j', (index, labels) => {
    renderExample(`c-badge-${index}`);
    expect(texts('badge')).toEqual(labels);
  });

  it('c-badge-21 and c-badge-24 carry a remove button', () => {
    for (const index of [21, 24]) {
      const { unmount } = renderExample(`c-badge-${index}`);
      expect(screen.getByRole('button', { name: 'Remove' })).toBeEnabled();
      unmount();
    }
  });

  it('c-badge-23 renders the badge as a link and c-badge-25 shows the flag', () => {
    const link = renderExample('c-badge-23');
    expect(screen.getByRole('link', { name: 'Badge' })).toHaveAttribute('href', '#');
    link.unmount();

    renderExample('c-badge-25');
    expect(screen.getByRole('img', { name: 'US' })).toHaveAttribute('width', '18');
  });
});

describe('frame examples', () => {
  it.each([
    [1, ['Section header', 'Section title 2', 'Section footer']],
    [2, ['Separated panel']],
    [3, ['Stacked panel']],
    [4, ['Stacked panel']],
    [5, ['Initialize run to answer a user question']],
    [6, ['No Outer Border']],
    [7, ['Inventory Check', 'Warehouse A']],
    [8, ['Server Logs', 'Upload complete: image.png']],
    [9, ['Project Configuration', 'Environment Variables']],
    [10, ['Database Overview', 'Live Connections']],
    [11, ['User Profile', 'Account Security']],
    [12, ['System Analytics', 'Performance Metrics']],
    [13, ['Network Diagnostics', 'Port Status']],
    [14, ['Media Library', '75% of 100GB used']],
    [15, ['Team Collaboration', 'Active Members']],
    [16, ['Default Layout', 'Standard Settings']],
    [17, ['Creative Portfolio', 'Gallery View']],
    [18, ['Account Snapshot', '24 members signed in this week']],
    [19, ['Account Snapshot', '24 members signed in this week']],
  ])('c-frame-%i lays out %j inside a frame', (index, parts) => {
    renderExample(`c-frame-${index}`);
    const [frame] = slots('frame');
    for (const part of parts) expect(frame).toHaveTextContent(part);
  });
});

describe('separator examples', () => {
  it.each([
    [1, 'horizontal', 1, 'Design System'],
    [2, 'vertical', 2, 'BlogDocsSource'],
    [3, 'vertical', 2, 'Profile & security'],
    [4, 'horizontal', 2, 'Item 3Value 3'],
    [5, 'horizontal', 1, 'or continue with'],
    [6, 'horizontal', 2, 'Total$47.52'],
  ])('c-separator-%i draws %s rules (%i)', (index, orientation, count, text) => {
    renderExample(`c-separator-${index}`);
    const rules = screen.getAllByRole('separator');
    expect(rules).toHaveLength(count);
    for (const rule of rules) expect(rule).toHaveAttribute('aria-orientation', orientation);
    expect(document.body).toHaveTextContent(text);
  });
});

describe('spinner examples', () => {
  it.each([
    [1, 1],
    [2, 3],
    [3, 6],
    [4, 1],
    [5, 1],
    [6, 3],
    [7, 1],
    [8, 1],
    [9, 3],
    [11, 1],
    [12, 5],
  ])('c-spinner-%i announces %i loading indicators', (index, count) => {
    renderExample(`c-spinner-${index}`);
    expect(screen.getAllByRole('status', { name: 'Loading' })).toHaveLength(count);
  });

  it('c-spinner-10 bounces three dots instead of using the spinner', () => {
    const { container } = renderExample('c-spinner-10');
    expect(container.querySelectorAll('.animate-bounce')).toHaveLength(3);
  });

  it('c-spinner-2 disables the buttons that are still working', () => {
    renderExample('c-spinner-2');
    expect(screen.getByRole('button', { name: /Processing/ })).toBeEnabled();
    expect(screen.getByRole('button', { name: /Loading…/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Loading' })).toBeDisabled();
  });

  it.each([
    [3, 'Syncing'],
    [4, 'Searching'],
    [5, 'Please wait while we fetch your project data.'],
    [6, 'Saving...'],
    [7, 'Refreshing data...'],
    [8, 'Setting up your workspace'],
    [9, 'Reconnecting — attempt 3 of 5'],
    [11, 'Dashboard Overview'],
  ])('c-spinner-%i says what it is waiting for: %s', (index, text) => {
    renderExample(`c-spinner-${index}`);
    expect(document.body).toHaveTextContent(text);
  });
});

describe('marker examples', () => {
  it.each([
    [1, ['Read 14 files under src/billing', 'Wrote 3 files, 128 lines changed']],
    [2, ['Checked out fix/rate-limit-window', 'Ran pnpm test rate-limit']],
    [3, ['Agent run', 'Type check failed in src/db/schema.ts']],
    [4, ['auth-rate-limit, 1m 48s', 'Drafted a 3 step plan']],
    [5, ['src/lib/legacy-throttle.ts', 'removed']],
    [6, ['Review pull request #412', 'Revert this change']],
  ])('c-marker-%i logs %j', (index, parts) => {
    renderExample(`c-marker-${index}`);
    for (const part of parts) expect(document.body).toHaveTextContent(part);
  });
});
