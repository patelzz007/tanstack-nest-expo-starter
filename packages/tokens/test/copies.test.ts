import { readFileSync } from "node:fs";

import { describe, expect, it } from "vite-plus/test";
import { z } from "zod";

import { GENERATED_COPIES, type GeneratedCopy } from "../src/generator/copies.ts";

const REPOSITORY_ROOT = new URL("../../../", import.meta.url);

/** The parts of the Expo app's manifest that repeat a launch colour. */
const AppManifestSchema = z.object({
  expo: z.object({ android: z.object({ adaptiveIcon: z.object({ backgroundColor: z.string() }) }), plugins: z.array(z.json()) }),
});
const LaunchColorsSchema = z.object({ backgroundColor: z.string() });

function read(path: string): Buffer {
  return readFileSync(new URL(path, REPOSITORY_ROOT));
}

describe("the apps' copies of the generated files", () => {
  it.each(GENERATED_COPIES)("$copy matches generated/$fileName", ({ fileName, copy }: GeneratedCopy) => {
    expect(read(copy).equals(read(`packages/tokens/generated/${fileName}`))).toBe(true);
  });

  it("give the Expo manifest the launch background on the splash screen and the Android icon", () => {
    const { backgroundColor } = LaunchColorsSchema.parse(JSON.parse(read("apps/mobile/assets/launch-colors.json").toString()));
    const { expo } = AppManifestSchema.parse(JSON.parse(read("apps/mobile/app.json").toString()));

    expect(expo.android.adaptiveIcon.backgroundColor).toBe(backgroundColor);
    expect(JSON.stringify(expo.plugins)).toContain(`"backgroundColor":"${backgroundColor}"`);
  });
});
