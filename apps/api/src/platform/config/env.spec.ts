import { validateEnv } from "./env.js";

const KEY = "k".repeat(32);

describe("validateEnv", () => {
  it("is in production, without an admin key, unless told otherwise", () => {
    expect(validateEnv({})).toMatchObject({ NODE_ENV: "production", ADMIN_API_KEY: "" });
    expect(validateEnv({ NODE_ENV: "development", ADMIN_API_KEY: KEY })).toMatchObject({
      NODE_ENV: "development",
      ADMIN_API_KEY: KEY,
    });
    expect(validateEnv({ ADMIN_API_KEY: "" }).ADMIN_API_KEY).toBe("");
  });

  it.each(["short", " ".repeat(32), `${KEY} `, `${KEY}\n`, `${KEY}é`])("refuses the admin key %j", (key) => {
    expect(() => validateEnv({ ADMIN_API_KEY: key })).toThrow("at least 32 characters");
  });
});
