import '../styles.css';
import type { ReactNode } from 'react';

import { Header } from '../components/header';

type RootLayoutProps = { children: ReactNode };

export default async function RootLayout({ children }: RootLayoutProps) {
  return (
    <div className="min-h-svh bg-background font-sans text-foreground">
      <meta name="description" content="Project documentation" />
      <link rel="icon" type="image/png" href="/images/favicon.png" />
      <Header />
      <main className="mx-auto max-w-3xl p-6">{children}</main>
    </div>
  );
}

export const getConfig = async () => {
  return {
    render: 'static',
  } as const;
};
