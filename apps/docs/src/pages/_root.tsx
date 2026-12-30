import type { ReactElement, ReactNode } from "react";

/** The HTML document around every page, which states its language. */
export default async function Root({ children }: { children: ReactNode }): Promise<ReactElement> {
  return (
    <html lang="en">
      <head></head>
      <body>{children}</body>
    </html>
  );
}

/** Tells Waku to prerender the document at build time. */
export const getConfig = async (): Promise<{ render: "static" }> => {
  return {
    render: "static",
  };
};
