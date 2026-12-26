import { healthResponseSchema, type HealthResponse } from '@repo/contracts';
import { createServerFn } from '@tanstack/react-start';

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
