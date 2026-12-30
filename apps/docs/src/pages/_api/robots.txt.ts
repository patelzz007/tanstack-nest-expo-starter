import { robotsTxt, textResponse } from "@repo/seo";

import { site } from "../../lib/site";

/** Lets crawlers in, apart from Waku's component payloads, which are not pages. */
export const GET = async (): Promise<Response> => textResponse(robotsTxt(site().url, ["/RSC/"]), "text/plain");

/** Tells Waku to write the file at build time. */
export const getConfig = async (): Promise<{ render: "static" }> => {
  return {
    render: "static",
  };
};
