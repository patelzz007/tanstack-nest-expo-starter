import { cleanup, render, screen } from '@testing-library/react';
import { Hono } from 'hono';
import type { ReactElement, ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import noTrailingSlash from '../src/middleware/no-trailing-slash';
import RootLayout, { getConfig as layoutConfig } from '../src/pages/_layout';
import HomePage, { getConfig as homeConfig } from '../src/pages/index';

// Waku's `Link` needs its client router, which only its own dev server or build provides.
vi.mock('waku', () => ({
  Link: ({ to, children }: { to: string; children: ReactNode }): ReactElement => (
    <a href={to}>{children}</a>
  ),
}));

afterEach(() => {
  cleanup();
});

describe('docs pages', () => {
  it('wraps a page in the header, which links home', async () => {
    render(await RootLayout({ children: <p>page body</p> }));

    expect(screen.getByRole('link', { name: 'Docs' }).getAttribute('href')).toBe('/');
    expect(screen.getByRole('main').textContent).toBe('page body');
    expect(document.querySelector('meta[name="description"]')).not.toBeNull();
  });

  it('introduces the documentation on the home page', async () => {
    render(await HomePage());

    expect(screen.getByRole('heading', { name: 'Documentation' })).toBeDefined();
    expect(document.title).toBe('Docs');
  });

  it('prerenders both at build time', async () => {
    await expect(layoutConfig()).resolves.toEqual({ render: 'static' });
    await expect(homeConfig()).resolves.toEqual({ render: 'static' });
  });
});

describe('trailing slash middleware', () => {
  const app = new Hono().use(noTrailingSlash()).get('/guide', (context) => context.text('guide'));

  it('redirects a trailing slash away', async () => {
    const response = await app.request('/guide/');

    expect(response.status).toBe(301);
    expect(response.headers.get('location')).toBe('http://localhost/guide');
  });

  it('leaves a clean address alone', async () => {
    const response = await app.request('/guide');

    await expect(response.text()).resolves.toBe('guide');
  });
});
