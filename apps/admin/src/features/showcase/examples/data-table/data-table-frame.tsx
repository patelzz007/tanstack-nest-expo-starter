import * as React from "react";

// The heading the old DataTable drew from its `heading` prop. The new DataTable draws only the table and its features'
// parts, so an example that names its table puts it in this frame: a title, an optional line under it, optional
// actions at the end, and the table, named by the title.

/** What the frame shows around a table. */
export interface DataTableFrameProps {
  readonly title: string;
  readonly description?: React.ReactNode;
  /** Controls at the end of the heading, such as buttons that change what the table shows. */
  readonly actions?: React.ReactNode;
  /** The table, and anything that belongs under the heading with it. */
  readonly children: React.ReactNode;
}

/** A titled section around an example's table. The section is named by its title, so a screen reader hears it. */
export function DataTableFrame({ title, description, actions, children }: DataTableFrameProps): React.JSX.Element {
  const titleId = React.useId();
  return (
    <section aria-labelledby={titleId} className="flex min-w-0 flex-col gap-3">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h3 id={titleId} className="text-base leading-tight font-semibold">
            {title}
          </h3>
          {description === undefined ? null : <p className="text-sm text-muted-foreground">{description}</p>}
        </div>
        {actions === undefined ? null : <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </header>
      {children}
    </section>
  );
}
