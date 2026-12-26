import type { ReactElement } from "react";

/** The documentation landing page. */
export default async function HomePage(): Promise<ReactElement> {
  return (
    <div className="flex flex-col gap-2">
      <title>Docs</title>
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
