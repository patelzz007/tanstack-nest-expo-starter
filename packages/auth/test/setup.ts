import * as matchers from "@testing-library/jest-dom/matchers";
import { cleanup } from "@testing-library/react";
import { afterEach, expect } from "vite-plus/test";

// The DOM matchers, such as `toBeInTheDocument`, for the web form kit's tests. Unmounting after each test keeps one
// test's tree out of the next; in a Node test there is nothing to unmount.
expect.extend(matchers);

afterEach(() => {
  cleanup();
});
