import { Link } from "@tanstack/react-router";
import type { ReactElement } from "react";

/** Shown with status 404. The root route's robots tag keeps the address out of search results, as for every admin page. */
export function NotFound(): ReactElement {
  return (
    <main className="container mx-auto p-4 pt-16">
      <title>Page not found</title>
      <h1>404</h1>
      <p>The requested page could not be found.</p>
      <Link to="/" className="underline">
        Go to the home page
      </Link>
    </main>
  );
}
