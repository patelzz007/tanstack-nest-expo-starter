import { toastDataSchema } from "@repo/ui/components/toast";
import { Gift } from "lucide-react";

describe("toastDataSchema", () => {
  it("accepts a rendered icon element and a 0–100 progress", () => {
    expect(toastDataSchema.safeParse({ icon: <Gift />, progress: 40 }).success).toBe(true);
  });

  it("rejects an icon that is not a React element (it is checked, not cast)", () => {
    expect(toastDataSchema.safeParse({ icon: "gift" }).success).toBe(false);
    expect(toastDataSchema.safeParse({ icon: { type: "svg" } }).success).toBe(false);
  });
});
