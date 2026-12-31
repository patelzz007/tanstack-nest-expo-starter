import { type ContractTree, defineUpload, item } from "@repo/contracts";
import type { JSX } from "react";
import { z } from "zod";

import type { ApiHooksOf } from "../src/api-hooks.js";

// There is no upload in the contract yet, so this shows what one looks like. The API's side is in
// `apps/api/test/upload.e2e-spec.ts`.
export const people = {
  people: {
    avatar: defineUpload({
      path: "/people/:id/avatar",
      input: { params: z.strictObject({ id: z.uuid() }) },
      file: { mimeTypes: ["image/png", "image/jpeg"], maxBytes: 2_000_000 },
      output: item(z.object({ url: z.string() })),
    }),
  },
} satisfies ContractTree;

/** Stands for the `api` of `@repo/query`, which has the endpoint once it is in the contract. */
declare const api: ApiHooksOf<typeof people>;

/** Sends a picture as soon as it is chosen. One of the wrong type or size is refused before it is sent. */
export function AvatarField({ id }: { readonly id: string }): JSX.Element {
  const { mutate, isPending, error } = api.people.avatar.useMutation({ toast: false });

  return (
    <label>
      Picture
      <input
        type="file"
        accept="image/png,image/jpeg"
        disabled={isPending}
        onChange={({ target }): void => {
          const file = target.files?.item(0);
          if (file) mutate({ params: { id }, file });
        }}
      />
      {error === null ? null : <span role="alert">{Object.values(error.fieldErrors).flat().at(0) ?? error.message}</span>}
    </label>
  );
}
