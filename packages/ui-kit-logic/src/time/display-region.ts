/** The locale and IANA time zone a date, time, count or money amount is rendered in. */
export interface DisplayRegion {
  /** BCP 47 locale tag, for example `en-MY`. */
  readonly locale: string;
  /** IANA time zone, for example `Asia/Kuala_Lumpur`. */
  readonly timeZone: string;
}

/**
 * The default region of the starter kit: Malaysian English, Malaysia time. Rendering in one named region,
 * not the runtime's own, keeps server-rendered markup identical to the first client render.
 */
export const PLATFORM_DISPLAY_REGION: DisplayRegion = { locale: "en-MY", timeZone: "Asia/Kuala_Lumpur" };
