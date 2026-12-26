import { Link } from 'waku';

export const Header = () => {
  return (
    <header className="border-b p-6">
      <Link to="/" className="text-lg font-semibold">
        Docs
      </Link>
    </header>
  );
};
