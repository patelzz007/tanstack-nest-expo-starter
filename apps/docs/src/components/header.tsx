import type { ReactElement } from 'react';
import { Link } from 'waku';

/** The site header, whose title links home. */
export const Header = (): ReactElement => {
  return (
    <header className="border-b p-6">
      <Link to="/" className="text-lg font-semibold">
        Docs
      </Link>
    </header>
  );
};
