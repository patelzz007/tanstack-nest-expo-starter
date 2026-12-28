import "../styles.css";
import type { ReactElement, ReactNode } from "react";

import { Header } from "../components/header";

type RootLayoutProps = { children: ReactNode };

/** Wraps every page in the header and the shared document metadata. */
export default async function RootLayout({ children }: RootLayoutProps): Promise<ReactElement> {
  return (
    <div className="min-h-svh bg-background font-sans text-foreground">
      <meta name="description" content="Project documentation" />
      <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
      <link rel="icon" sizes="32x32" href="/favicon.ico" />
      <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
      <Header />
      <main className="mx-auto max-w-3xl p-6">{children}</main>
    </div>
  );
}

/** Tells Waku to prerender this route at build time. */
export const getConfig = async (): Promise<{ render: "static" }> => {
  return {
    render: "static",
  };
};
