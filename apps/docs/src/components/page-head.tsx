import { absoluteUrl, type JsonLdObject, jsonLdText, type MetaTag, metaTags, type PageSeo, type Site } from "@repo/seo";
import type { ReactElement } from "react";

/** One page's title, meta tags, canonical link and structured data; React moves all but the last into `<head>`. */
export function PageHead({ site, page }: { readonly site: Site; readonly page: PageSeo }): ReactElement {
  return (
    <>
      <title>{page.title}</title>
      {metaTags(site, page).map((tag: MetaTag): ReactElement => (
        <meta key={Object.values(tag).join()} {...tag} />
      ))}
      <link rel="canonical" href={absoluteUrl(site.url, page.path)} />
      {(page.jsonLd ?? []).map((data: JsonLdObject): ReactElement => {
        const text = jsonLdText(data);
        return <script key={text} type="application/ld+json" dangerouslySetInnerHTML={{ __html: text }} />;
      })}
    </>
  );
}
