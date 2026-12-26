import { RouterProvider } from '@tanstack/react-router';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { familyNames, getExamples } from '../src/lib/examples';
import { getRouter } from '../src/router';
import { getHealth } from '../src/server/health';

vi.mock('../src/server/health', () => ({ getHealth: vi.fn() }));

vi.stubGlobal('scrollTo', () => {});
vi.stubGlobal('matchMedia', () => ({
  matches: false,
  addEventListener: () => {},
  removeEventListener: () => {},
}));

/** Renders the whole application at `path`; the root route owns the document, so it mounts there. */
const visit = (path: string): void => {
  window.history.replaceState(null, '', path);
  render(<RouterProvider router={getRouter()} />, { container: document });
};

afterEach(() => {
  cleanup();
});

describe('admin routes', () => {
  it('shows the API status and leads to the components', async () => {
    vi.mocked(getHealth).mockResolvedValue({
      status: 'ok',
      uptime: 1,
      timestamp: '2026-01-02T03:04:05.000Z',
    });
    visit('/');

    expect(await screen.findByText('API status: ok')).toBeDefined();
    await waitFor(() => expect(document.title).toBe('Admin'));
    await userEvent.click(screen.getByRole('button', { name: 'Browse components' }));

    expect(await screen.findByRole('heading', { name: 'Components' })).toBeDefined();
  });

  it('says when the API is unreachable', async () => {
    vi.mocked(getHealth).mockResolvedValue(null);

    visit('/');

    expect(await screen.findByText('API status: unreachable')).toBeDefined();
  });

  it('lists every family with its number of examples', async () => {
    visit('/components');

    await screen.findByRole('heading', { name: 'Components' });

    expect(screen.getAllByRole('listitem')).toHaveLength(familyNames.length);
    expect(
      screen.getByRole('link', { name: `button${getExamples('button').length}` }),
    ).toBeDefined();
  });

  it('previews each example of a family', async () => {
    visit('/components/aspect-ratio');

    await screen.findByRole('heading', { level: 1, name: 'aspect-ratio' });

    expect(screen.getAllByRole('heading', { level: 2 }).map((title) => title.textContent)).toEqual(
      getExamples('aspect-ratio').map((example) => example.name),
    );
  });

  it.each(['/components/no-such-family', '/nowhere'])(
    'explains that %s is missing',
    async (path) => {
      visit(path);

      expect(await screen.findByRole('heading', { name: '404' })).toBeDefined();
    },
  );
});
