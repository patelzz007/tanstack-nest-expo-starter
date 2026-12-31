import { Platform } from "react-native";
import { z } from "zod";

/** The computer that runs the emulator, as the emulator sees it, on the API's default port. */
const EMULATOR_API_URL = Platform.select({ android: "http://10.0.2.2:4000", default: "http://localhost:4000" });

const ApiUrlSchema = z.url({ protocol: /^https?$/, error: "EXPO_PUBLIC_API_URL must be an http or https address" });

/**
 * Where the API is. Only a development build may leave it out: a released app that looked for the API on an emulator's
 * host would fail on every phone, so it stops at once instead.
 */
export function readApiUrl(configured: string | undefined, isDevelopment: boolean): string {
  return ApiUrlSchema.parse(configured ?? (isDevelopment ? EMULATOR_API_URL : undefined));
}
