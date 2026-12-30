import { sitemapXml, textResponse } from "@repo/seo";

import { site } from "../../lib/site";

/** Every address the sitemap lists. */
export const GET = async (): Promise<Response> => textResponse(sitemapXml(site().url, ["/"]), "application/xml");

/** Tells Waku to write the file at build time. */
export const getConfig = async (): Promise<{ render: "static" }> => {
  return {
    render: "static",
  };
};
