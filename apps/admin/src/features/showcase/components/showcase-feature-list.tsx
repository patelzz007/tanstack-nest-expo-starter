import { Frame, FramePanel } from "@repo/ui/components/frame";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@repo/ui/components/tabs";
import { Code2, Eye } from "lucide-react";
import { useEffect, type ReactElement } from "react";

import type { ShowcaseComponentModule, ShowcaseFeature } from "../showcase-feature";
import { FeatureCode } from "./feature-code";
import { FeaturePreview } from "./feature-preview";
import { ShowcaseGuidelines } from "./showcase-guidelines";

/** One feature: its name and what it is for, then its example under two tabs, Preview (live) and Code. */
function FeatureSection({ feature }: { readonly feature: ShowcaseFeature }): ReactElement {
  const titleId = `${feature.anchor}-title`;
  return (
    <section id={feature.anchor} aria-labelledby={titleId} className="flex scroll-mt-24 flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h3 id={titleId} className="text-base font-semibold tracking-tight text-foreground">
          <a
            href={`#${feature.anchor}`}
            className="rounded-sm outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            {feature.label}
          </a>
        </h3>
        <p className="max-w-3xl text-sm text-muted-foreground">{feature.description}</p>
      </div>
      <Tabs defaultValue="preview">
        <div className="flex items-center justify-between gap-3">
          <TabsList variant="line" aria-label={`${feature.label} views`}>
            <TabsTrigger value="preview">
              <Eye aria-hidden="true" />
              Preview
            </TabsTrigger>
            <TabsTrigger value="code">
              <Code2 aria-hidden="true" />
              Code
            </TabsTrigger>
          </TabsList>
          <span className="truncate font-mono text-xs text-muted-foreground">{feature.id}</span>
        </div>
        <TabsContent value="preview">
          <Frame>
            <FramePanel aria-label={`${feature.label} preview`} role="region">
              <FeaturePreview name={feature.id} render={feature.render} />
            </FramePanel>
          </Frame>
        </TabsContent>
        <TabsContent value="code">
          <FeatureCode source={feature.source} title={`${feature.file}.tsx`} />
        </TabsContent>
      </Tabs>
    </section>
  );
}

export interface ShowcaseFeatureListProps extends ShowcaseComponentModule {
  /** On a split page, the part to show; absent, every feature. */
  readonly part?: string | undefined;
}

/**
 * Every feature of one component (or of one part of its page), in order, then its Do / Don't pairs. The pairs are the
 * component's own, not a part's, so a split page shows them on its first part only.
 */
export function ShowcaseFeatureList({ features, guidelines, part }: ShowcaseFeatureListProps): ReactElement {
  const shown = part === undefined ? features : features.filter((feature: ShowcaseFeature): boolean => feature.part === part);
  const showsGuidelines = guidelines.length > 0 && (part === undefined || features.at(0)?.part === part);
  // A link to one feature (`…/button#loading`) is scrolled to once the list, which loads on its own, exists.
  useEffect((): void => {
    document.getElementById(decodeURIComponent(window.location.hash.slice(1)))?.scrollIntoView({ block: "start" });
  }, []);

  return (
    <div className="flex flex-col gap-12">
      {shown.map((feature: ShowcaseFeature): ReactElement => (
        <FeatureSection key={feature.id} feature={feature} />
      ))}
      {showsGuidelines ? <ShowcaseGuidelines guidelines={guidelines} /> : null}
    </div>
  );
}
