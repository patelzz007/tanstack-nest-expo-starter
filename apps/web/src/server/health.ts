import { healthResponseSchema, type HealthResponse } from '@repo/contracts';
import { createServerFn } from '@tanstack/react-start';

/**
 * Asks the API for its health from the server, so that `API_URL` never reaches the browser.
 * Any failure resolves to null: the page then says the API is unreachable instead of crashing.
 */
export const getHealth = createServerFn({ method: 'GET' }).handler(
  async (): Promise<HealthResponse | null> => {
    const apiUrl = process.env['API_URL'] ?? 'http://localhost:4000';

    try {
      const response = await fetch(`${apiUrl}/health`);
      if (!response.ok) return null;
      return healthResponseSchema.parse(await response.json());
    } catch {
      return null;
    }
  },
);
