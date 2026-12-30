import { Platform } from "react-native";

import { uptimeLabel } from "../../src/features/home/health-card";
import { todoFailureTitle } from "../../src/features/todos/application/todo-failures";
import { countLabel } from "../../src/lib/count-label";
import { readApiUrl } from "../../src/lib/env";

describe("the API's address", () => {
  it("is the configured one", () => {
    expect(readApiUrl("https://api.example.com", false)).toBe("https://api.example.com");
  });

  it("is the computer behind the simulator while developing", () => {
    expect(Platform.OS).toBe("ios");
    expect(readApiUrl(undefined, true)).toBe("http://localhost:4000");
  });

  it("must be there in a released app, and must be a web address", () => {
    expect(() => readApiUrl(undefined, false)).toThrow("EXPO_PUBLIC_API_URL must be an http or https address");
    expect(() => readApiUrl("ftp://api.example.com", true)).toThrow("EXPO_PUBLIC_API_URL must be an http or https address");
  });
});

describe("the words", () => {
  it("counts one and many", () => {
    expect([0, 1, 2].map((count): string => countLabel(count, "change"))).toEqual(["0 changes", "1 change", "2 changes"]);
  });

  it("gives the uptime in the largest unit that fits", () => {
    expect([59, 60, 3599, 3600, 7200].map(uptimeLabel)).toEqual([
      "less than a minute",
      "1 minute",
      "59 minutes",
      "1 hour",
      "2 hours",
    ]);
  });

  it("names the change that failed, also one it does not know", () => {
    expect(todoFailureTitle(["todos", "remove"])).toBe("The todo was not deleted");
    expect(todoFailureTitle(["notes", "create"])).toBe("A change was not saved");
    expect(todoFailureTitle(undefined)).toBe("A change was not saved");
  });
});
