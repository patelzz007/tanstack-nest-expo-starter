import { cleanup, configure } from "@testing-library/react";
import { afterEach } from "vite-plus/test";

// Pages and examples load on demand, and the first load compiles them: on a slow machine that takes longer than the
// default second `findBy` and `waitFor` allow. They still return as soon as what they wait for appears.
configure({ asyncUtilTimeout: 10_000 });

// Without Vitest globals Testing Library cannot unmount between tests by itself.
afterEach((): void => {
  cleanup();
});
