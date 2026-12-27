import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

// Without Vitest globals Testing Library cannot unmount between tests by itself.
afterEach((): void => {
  cleanup();
});
