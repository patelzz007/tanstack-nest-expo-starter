import { type Site, siteUrlFrom } from "@repo/seo";
import { PROJECT_DISPLAY_NAME } from "@repo/tokens/project-identity";
import { z } from "zod";

const configured = z
  .string()
  .optional()
  .parse(import.meta.env["VITE_SITE_URL"]);

/** What every page of the admin app shares; canonical and sharing links are built from its address. */
export const SITE: Site = {
  url: siteUrlFrom(configured, "http://localhost:3001"),
  name: PROJECT_DISPLAY_NAME,
  image: { path: "/og.png", alt: `${PROJECT_DISPLAY_NAME} admin app`, width: 1200, height: 630 },
};
