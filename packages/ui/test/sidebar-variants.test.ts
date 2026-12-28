import { sidebarMenuButtonVariants, sidebarMenuSubButtonVariants } from "@repo/ui/lib/sidebar/variants";

describe("sidebar menu typography", () => {
  it("applies the refined sidebar font styling with subtle tracking and balanced active emphasis", () => {
    expect(sidebarMenuButtonVariants()).toContain("font-[family-name:var(--font-sidebar)]");
    expect(sidebarMenuButtonVariants()).toContain("font-normal");
    expect(sidebarMenuButtonVariants()).toContain("tracking-[0.01em]");
    expect(sidebarMenuSubButtonVariants()).toContain("font-[family-name:var(--font-sidebar)]");
    expect(sidebarMenuSubButtonVariants()).toContain("font-normal");
    expect(sidebarMenuSubButtonVariants()).toContain("tracking-[0.01em]");
  });
});
