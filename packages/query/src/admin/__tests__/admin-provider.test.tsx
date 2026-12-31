// @vitest-environment jsdom
import { adminContract } from "@repo/contracts/admin";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it } from "vite-plus/test";

import { clientConfig, FakeApi, failure } from "../../../test/fake-api.js";
import { uuid } from "../../../test/fixtures.js";
import { ApiProvider, useApiClient } from "../../index.js";
import { adminApi, AdminApiProvider, createAdminClient, useAdminClient } from "../index.js";

afterEach(cleanup);

describe("AdminApiProvider", () => {
  const server = new FakeApi(() => failure("NOT_FOUND"));
  const client = createAdminClient(clientConfig(server));
  const wrapper = ({ children }: { children: ReactNode }): ReactNode => (
    <AdminApiProvider client={client}>{children}</AdminApiProvider>
  );

  it("gives components the client, also as an ordinary one", () => {
    expect(renderHook(() => useAdminClient(), { wrapper }).result.current).toBe(client);
    expect(renderHook(() => useApiClient(), { wrapper }).result.current).toBe(client);
  });

  it("says what is missing under a provider without admin calls", () => {
    const plain = ({ children }: { children: ReactNode }): ReactNode => <ApiProvider client={client}>{children}</ApiProvider>;

    expect(() => renderHook(() => adminApi.overview.useQuery(), { wrapper: plain })).toThrow("needs an <AdminApiProvider>");
  });

  it("has a hook for every admin endpoint, which calls that one", async () => {
    const params = { id: uuid(1) };
    const { result } = renderHook(
      () => ({
        reads: [
          adminApi.overview.useQuery({}, { batch: false }),
          adminApi.activity.useInfiniteQuery({}, { batch: false }),
          adminApi.trash.useInfiniteQuery({}, { batch: false }),
        ],
        changes: [
          adminApi.restore.useMutation(),
          adminApi.purge.useMutation(),
          adminApi.lock.useMutation(),
          adminApi.unlock.useMutation(),
        ],
        reset: adminApi.reset.useMutation(),
      }),
      { wrapper },
    );
    await waitFor(() => expect(result.current.reads.every(({ isError }) => isError)).toBe(true));
    expect(server.log.map((line) => line.replace(/\?.*$/, ""))).toEqual([
      "GET /admin/overview",
      "GET /admin/activity",
      "GET /admin/trash",
    ]);

    server.calls.length = 0;
    for (const { mutateAsync } of result.current.changes) {
      await act(() => expect(mutateAsync({ params })).rejects.toThrow("Refused"));
    }
    await act(() => expect(result.current.reset.mutateAsync({})).rejects.toThrow("Refused"));

    const { restore, purge, lock, unlock, reset } = adminContract.admin;
    expect(server.log.filter((line) => !/^(?:GET|QUERY) /.test(line))).toEqual(
      [restore, purge, lock, unlock, reset].map(({ method, path }) => `${method} ${path.replace(":id", params.id)}`),
    );
  });
});
