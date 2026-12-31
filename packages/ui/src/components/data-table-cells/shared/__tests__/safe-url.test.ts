import { safeImageSource, safeLinkHref } from "@repo/ui/components/data-table-cells/shared/safe-url";

describe("safeLinkHref", () => {
  it.each([
    ["https://example.com/a?b=1#c", { kind: "external", href: "https://example.com/a?b=1#c" }],
    ["HTTP://EXAMPLE.COM", { kind: "external", href: "http://example.com/" }],
    ["mailto:siti@example.com", { kind: "external", href: "mailto:siti@example.com" }],
    ["/orders/42?tab=lines#top", { kind: "internal", href: "/orders/42?tab=lines#top" }],
    ["orders/42", { kind: "internal", href: "/orders/42" }],
  ])("follows %j", (href, expected) => {
    expect(safeLinkHref(href)).toEqual(expected);
  });

  it.each([
    "javascript:alert(1)",
    " javascript:alert(1)",
    "java\tscript:alert(1)",
    "JAVASCRIPT:alert(1)",
    "data:text/html,<script>alert(1)</script>",
    "vbscript:msgbox(1)",
    "//evil.example/path",
    "/\\evil.example",
    "ftp://example.com",
    "http://[invalid",
    `https://example.com/${"a".repeat(2050)}`,
  ])("refuses %j", (href) => {
    expect(safeLinkHref(href)).toBeNull();
  });
});

describe("safeImageSource", () => {
  it("loads http, https and same-site images only", () => {
    expect(safeImageSource("https://cdn.example.com/a.png")).toEqual({ kind: "external", href: "https://cdn.example.com/a.png" });
    expect(safeImageSource("/avatars/a.png")).toEqual({ kind: "internal", href: "/avatars/a.png" });
    expect(safeImageSource("mailto:a@example.com")).toBeNull();
    expect(safeImageSource("data:image/svg+xml,<svg/>")).toBeNull();
  });
});
