// The app's real routes, opened at an address.

import { renderRouter } from "expo-router/testing-library";

export interface RenderedApp {
  readonly pathname: () => string;
}

export async function renderApp(url: string): Promise<RenderedApp> {
  const router = await renderRouter("./src/app", { initialUrl: url });
  return { pathname: (): string => router.getPathname() };
}
