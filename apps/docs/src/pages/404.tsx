import type { ReactElement } from "react";
import { Link } from "waku";

/** Served with status 404; asks search engines to leave the address out of their index. */
export default async function NotFoundPage(): Promise<ReactElement> {
  return (
    <div className="flex flex-col gap-2">
      <title>Page not found</title>
      <meta name="robots" content="noindex" />
      <h1 className="text-3xl font-semibold tracking-tight">404</h1>
      <p className="text-muted-foreground">The requested page could not be found.</p>
      <Link to="/" className="underline">
        Go to the home page
      </Link>
    </div>
  );
}

/** Tells Waku to prerender this route at build time. */
export const getConfig = async (): Promise<{ render: "static" }> => {
  return {
    render: "static",
  };
};
