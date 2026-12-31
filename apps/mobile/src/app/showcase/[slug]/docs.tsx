import type { ReactElement } from "react";

import { ShowcaseDocsScreen, showcaseItemBySlug, ShowcaseNotFoundScreen, ShowcaseParamsSchema } from "../../../features/showcase";
import { useRouteParams } from "../../../lib/route-params";

/** One component's docs and API reference, `/showcase/<slug>/docs`. */
export default function ShowcaseDocsRoute(): ReactElement {
  const params = useRouteParams(ShowcaseParamsSchema);
  const item = params === null ? undefined : showcaseItemBySlug(params.slug);
  if (item === undefined) return <ShowcaseNotFoundScreen />;

  return <ShowcaseDocsScreen key={item.entry.slug} item={item} />;
}
