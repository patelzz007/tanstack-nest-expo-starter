import { Button } from '@repo/ui/components/button';
import { GithubDark } from '@repo/ui/components/svgs/githubDark';
import { GithubLight } from '@repo/ui/components/svgs/githubLight';

export function Pattern() {
  return (
    <Button variant="secondary">
      <GithubLight className="dark:hidden" aria-hidden="true" />
      <GithubDark className="hidden dark:block" aria-hidden="true" />
      Github
    </Button>
  );
}
