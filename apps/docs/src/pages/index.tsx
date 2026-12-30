import type { ReactElement } from "react";

import { PageHead } from "../components/page-head";
import { homePage, site } from "../lib/site";

/** The documentation landing page. */
export default async function HomePage(): Promise<ReactElement> {
  const current = site();

  return (
    <div className="flex flex-col gap-2">
      <PageHead site={current} page={homePage(current)} />
      <h1 className="text-3xl font-semibold tracking-tight">Documentation</h1>
      <p className="text-muted-foreground">Project documentation goes here.</p>
    </div>
  );
}

/** Tells Waku to prerender this route at build time. */
export const getConfig = async (): Promise<{ render: "static" }> => {
  return {
    render: "static",
  };
};
