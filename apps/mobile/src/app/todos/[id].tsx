import { TodoParamsSchema } from "@repo/contracts";
import type { ReactElement } from "react";
import { z } from "zod";

import { TodoScreen } from "../../features/todos";
import { useRouteParams } from "../../lib/route-params";

/** The one todo the address names. */
const TodoRouteParamsSchema = z.object(TodoParamsSchema.shape);

/** One todo. A link can carry anything, so the ID is read here, and one that is none opens a todo that is not there. */
export default function TodoRoute(): ReactElement {
  const params = useRouteParams(TodoRouteParamsSchema);

  return <TodoScreen id={params === null ? null : params.id} />;
}
