// @vitest-environment jsdom
import { cleanup, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it } from "vite-plus/test";

import { AdminApiProvider, createAdminClient, useAdminApi, useAdminClient } from "../../src/admin/index.js";
import { ApiProvider, useApi } from "../../src/index.js";
import { clientConfig, FakeApi, failure } from "../fake-api.js";

afterEach(cleanup);

describe("AdminApiProvider", () => {
  const client = createAdminClient(clientConfig(new FakeApi(() => failure("NOT_FOUND"))));

  it("gives components the admin calls and the ordinary ones", () => {
    const wrapper = ({ children }: { children: ReactNode }): ReactNode => (
      <AdminApiProvider client={client}>{children}</AdminApiProvider>
    );

    expect(renderHook(() => useAdminClient(), { wrapper }).result.current).toBe(client);
    expect(renderHook(() => useAdminApi(), { wrapper }).result.current).toBe(client.adminApi);
    expect(renderHook(() => useApi(), { wrapper }).result.current).toBe(client.api);
  });

  it("says what is missing under a provider without admin calls", () => {
    const wrapper = ({ children }: { children: ReactNode }): ReactNode => <ApiProvider client={client}>{children}</ApiProvider>;

    expect(() => renderHook(() => useAdminApi(), { wrapper })).toThrow("need an <AdminApiProvider>");
  });
});
