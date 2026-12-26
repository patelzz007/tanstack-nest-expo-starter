import { Button } from "@repo/ui/components/button";
import { GithubDark } from "@repo/ui/components/svgs/githubDark";
import { GithubLight } from "@repo/ui/components/svgs/githubLight";
import type { ReactElement } from "react";

export function Pattern(): ReactElement {
  return (
    <Button variant="secondary">
      <GithubLight className="dark:hidden" aria-hidden="true" />
      <GithubDark className="hidden dark:block" aria-hidden="true" />
      Github
    </Button>
  );
}
