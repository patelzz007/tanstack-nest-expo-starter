import type { ReactElement } from "react";

import {
  FEATURE_PARAM,
  ShowcaseComponentScreen,
  showcaseItemBySlug,
  ShowcaseNotFoundScreen,
  ShowcaseParamsSchema,
} from "../../../features/showcase";
import { useRouteParams } from "../../../lib/route-params";

/** One component's screen, `/showcase/<slug>`; `?feature=<anchor>` scrolls to one of its features. */
export default function ShowcaseComponentRoute(): ReactElement {
  const params = useRouteParams(ShowcaseParamsSchema);
  const item = params === null ? undefined : showcaseItemBySlug(params.slug);
  if (item === undefined || params === null) return <ShowcaseNotFoundScreen />;

  // Keyed by the component: moving to the next one starts its screen afresh (its examples, its scroll).
  return <ShowcaseComponentScreen key={item.entry.slug} item={item} feature={params[FEATURE_PARAM]} />;
}
