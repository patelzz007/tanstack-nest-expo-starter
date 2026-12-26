import { createServer } from 'node:net';

import type { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { healthResponseSchema } from '@repo/contracts';
import { z } from 'zod';

/** Asks the system for a port that is free now; `PORT` must be positive, so 0 cannot be passed on. */
const freePort = async (): Promise<number> => {
  const server = createServer();
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const { port } = z.object({ port: z.number() }).parse(server.address());
  await new Promise((resolve) => server.close(resolve));
  return port;
};

describe('bootstrap', () => {
  const apps: INestApplication[] = [];
  let origin: string;

  beforeAll(async () => {
    const port = await freePort();
    origin = `http://localhost:${port}`;
    vi.stubEnv('PORT', String(port));
    vi.stubEnv('CORS_ORIGINS', 'http://web.test');

    // `main.ts` keeps its application to itself; holding on to it lets the test close it.
    const create = NestFactory.create.bind(NestFactory);
    vi.spyOn(NestFactory, 'create').mockImplementation(async (module) => {
      const app = await create(module, { logger: false });
      apps.push(app);
      return app;
    });

    await import('../src/main.js');
  });

  afterAll(async () => {
    await Promise.all(apps.map((app) => app.close()));
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it('listens on the configured port', async () => {
    const response = await fetch(`${origin}/health`);

    expect(healthResponseSchema.safeParse(await response.json()).success).toBe(true);
  });

  it('allows the configured origins only', async () => {
    const allowed = await fetch(`${origin}/health`, { headers: { origin: 'http://web.test' } });
    const other = await fetch(`${origin}/health`, { headers: { origin: 'http://other.test' } });

    expect(allowed.headers.get('access-control-allow-origin')).toBe('http://web.test');
    expect(other.headers.get('access-control-allow-origin')).toBeNull();
  });

  it('serves the API description', async () => {
    const response = await fetch(`${origin}/docs-json`);
    const document = z
      .object({ info: z.object({ title: z.string() }), paths: z.record(z.string(), z.object({})) })
      .parse(await response.json());

    expect(document.info.title).toBe('API');
    expect(Object.keys(document.paths)).toContain('/health');
  });
});
