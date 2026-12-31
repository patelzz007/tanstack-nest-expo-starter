import { CodeBlock, CodeBlockHeader, CodeBlockLanguage, CodeBlockWrapToggle } from "@repo/ui/components/code-block/code-block";
import { Separator } from "@repo/ui/components/separator";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@repo/ui/components/table";
import { Link } from "@tanstack/react-router";
import { Lightbulb, Link2 } from "lucide-react";
import { Children, type ReactElement, type ReactNode } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { z } from "zod";

import { CopyCodeButton } from "../../auth/copy-code-button";
import { familyNames } from "../plain-examples";
import { showcaseItemBySlug } from "../showcase-catalog";
import { remarkHeadingIds } from "../utils/doc-outline";

const LANGUAGE_CLASS = /language-(?<language>[\w+-]+)/u;
const COMPONENT_LINK = /^\/components\/(?<slug>[\w-]+)$/u;
const TextSchema = z.string();

const LINK_CLASS =
  "font-medium text-foreground underline decoration-muted-foreground/50 underline-offset-4 hover:decoration-foreground motion-safe:transition-colors";

/** The plain text of a code element's children (react-markdown passes its text as strings, sometimes in an array). */
function textOf(children: ReactNode): string {
  return Children.toArray(children)
    .filter((child): boolean => TextSchema.safeParse(child).success)
    .join("");
}

interface SectionHeadingProps {
  readonly id: string | undefined;
  readonly level: 2 | 3;
  readonly children: ReactNode;
}

/** A section heading with a link to itself that appears on hover or focus. */
function SectionHeading({ id, level, children }: SectionHeadingProps): ReactElement {
  const Tag = level === 2 ? "h2" : "h3";
  return (
    <div className={level === 2 ? "group mt-12 mb-1 flex items-center gap-2" : "group mt-8 mb-1 flex items-center gap-2"}>
      <Tag
        id={id}
        className={
          level === 2 ? "scroll-mt-6 text-2xl font-semibold tracking-tight" : "scroll-mt-6 text-lg font-semibold tracking-tight"
        }
      >
        {children}
      </Tag>
      {id === undefined ? null : (
        <a
          href={`#${id}`}
          aria-label="Link to this section"
          aria-describedby={id}
          className="rounded-sm p-1 text-muted-foreground opacity-0 outline-none group-hover:opacity-100 hover:bg-muted hover:text-foreground focus-visible:opacity-100 focus-visible:ring-3 focus-visible:ring-ring/50 motion-safe:transition-opacity"
        >
          <Link2 aria-hidden="true" className="size-4" />
        </a>
      )}
    </div>
  );
}

/** Renders the body of a fenced block in a language a page owns (`showcase-api`), in place of a code block. */
export type MarkdownFenceRenderer = (body: string) => ReactNode;

/** Fenced-block renderers by language. */
export type MarkdownFences = ReadonlyMap<string, MarkdownFenceRenderer>;

const NO_FENCES: MarkdownFences = new Map();

/** The `code` element: inline code, a page-owned fence, or a highlighted code block. */
function codeRenderer(fences: MarkdownFences): NonNullable<Components["code"]> {
  return function MarkdownCode({ className, children }): ReactNode {
    const language = LANGUAGE_CLASS.exec(className ?? "")?.groups?.["language"];
    const source = textOf(children).replace(/\n$/u, "");
    if (language === undefined && !source.includes("\n")) {
      return <code className="rounded-sm bg-muted px-1 py-0.5 font-mono text-[0.85em] text-foreground">{children}</code>;
    }
    const fence = fences.get(language ?? "");
    if (fence !== undefined) return fence(source);
    return (
      <CodeBlock code={source} language={language ?? "text"} showLineNumbers className="my-5">
        <CodeBlockHeader>
          <CodeBlockLanguage />
          <CodeBlockWrapToggle className="ms-auto" />
          <CopyCodeButton />
        </CodeBlockHeader>
      </CodeBlock>
    );
  };
}

/** A link to another component's page stays in the app; one with no page yet reads as plain text. */
function MarkdownLink({ target, children }: { readonly target: string; readonly children: ReactNode }): ReactNode {
  const slug = COMPONENT_LINK.exec(target)?.groups?.["slug"];
  if (slug !== undefined) {
    if (showcaseItemBySlug(slug) === undefined && !familyNames.includes(slug)) return children;
    return (
      <Link to="/components/$family" params={{ family: slug }} className={LINK_CLASS}>
        {children}
      </Link>
    );
  }
  const external = !target.startsWith("#") && !target.startsWith("/");
  return (
    <a href={target} className={LINK_CLASS} {...(external ? { rel: "noreferrer noopener", target: "_blank" } : {})}>
      {children}
    </a>
  );
}

/** Markdown elements mapped onto the kit: code blocks (One Dark Pro), callouts, tables and links. */
const COMPONENTS: Components = {
  pre: ({ children }): ReactElement => <>{children}</>,
  table: ({ children }): ReactElement => (
    <div className="my-5 overflow-x-auto rounded-lg border border-border">
      <Table>{children}</Table>
    </div>
  ),
  thead: ({ children }): ReactElement => <TableHeader className="bg-muted/50">{children}</TableHeader>,
  tbody: ({ children }): ReactElement => <TableBody>{children}</TableBody>,
  tr: ({ children }): ReactElement => <TableRow>{children}</TableRow>,
  th: ({ children }): ReactElement => <TableHead className="text-muted-foreground">{children}</TableHead>,
  td: ({ children }): ReactElement => <TableCell className="align-top whitespace-normal">{children}</TableCell>,
  a: ({ href = "#", children }): ReactNode => <MarkdownLink target={href}>{children}</MarkdownLink>,
  // The page renders the title; a stray `#` heading in the body reads as a section.
  h1: ({ id, children }): ReactElement => (
    <SectionHeading id={id} level={2}>
      {children}
    </SectionHeading>
  ),
  h2: ({ id, children }): ReactElement => (
    <SectionHeading id={id} level={2}>
      {children}
    </SectionHeading>
  ),
  h3: ({ id, children }): ReactElement => (
    <SectionHeading id={id} level={3}>
      {children}
    </SectionHeading>
  ),
  p: ({ children }): ReactElement => <p className="my-2 leading-7 text-foreground/90">{children}</p>,
  ul: ({ children }): ReactElement => (
    <ul className="my-2 list-disc space-y-1 ps-6 leading-7 marker:text-muted-foreground">{children}</ul>
  ),
  ol: ({ children }): ReactElement => (
    <ol className="my-2 list-decimal space-y-1 ps-6 leading-7 marker:text-muted-foreground">{children}</ol>
  ),
  strong: ({ children }): ReactElement => <strong className="font-semibold text-foreground">{children}</strong>,
  hr: (): ReactElement => <Separator className="my-8" />,
  blockquote: ({ children }): ReactElement => (
    <aside className="my-5 flex gap-3 rounded-lg bg-muted/60 px-4 py-3">
      <Lightbulb aria-hidden="true" className="mt-1.5 size-4 shrink-0 text-muted-foreground" />
      <div className="min-w-0 [&>p]:my-1">{children}</div>
    </aside>
  ),
};

const REMARK_PLUGINS = [remarkGfm, remarkHeadingIds];

export interface MarkdownProps {
  readonly source: string;
  /** Renderers for fenced blocks in languages the page owns; any other fence is a code block. */
  readonly fences?: MarkdownFences;
}

/** Renders trusted markdown (the showcase's own docs) with the kit's components. Raw HTML is not rendered. */
export function Markdown({ source, fences = NO_FENCES }: MarkdownProps): ReactElement {
  return (
    <ReactMarkdown remarkPlugins={REMARK_PLUGINS} components={{ ...COMPONENTS, code: codeRenderer(fences) }}>
      {source}
    </ReactMarkdown>
  );
}
