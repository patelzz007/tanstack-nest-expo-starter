import { Calendar } from "@repo/ui/components/calendar";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vite-plus/test";

const DECEMBER_2026 = new Date(2026, 11, 1);

afterEach((): void => cleanup());

const classesOf = (name: RegExp): string[] => screen.getByRole("button", { name }).className.split(" ");

describe("Calendar days of the neighbouring months", (): void => {
  it("mutes them, and leaves the shown month's days as they are", (): void => {
    render(<Calendar mode="single" month={DECEMBER_2026} />);

    expect(classesOf(/November 30th, 2026/)).toContain("text-muted-foreground/40");
    expect(classesOf(/January 1st, 2027/)).toContain("text-muted-foreground/40");
    expect(classesOf(/December 1st, 2026/)).toContain("text-foreground");
    expect(classesOf(/December 1st, 2026/)).not.toContain("text-muted-foreground/40");
  });

  it("keeps the selected styling on a neighbouring month's day", (): void => {
    render(<Calendar mode="single" month={DECEMBER_2026} selected={new Date(2026, 10, 30)} />);

    expect(classesOf(/November 30th, 2026/)).not.toContain("text-muted-foreground/40");
  });
});
