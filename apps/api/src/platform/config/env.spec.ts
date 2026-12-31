import { GRID_FIXTURES_IN_PRODUCTION, gridFixturesEnabled, validateEnv } from "./env.js";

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

describe("GRID_FIXTURES_ENABLED", () => {
  it("is off unless it is set to true", () => {
    expect(validateEnv({}).GRID_FIXTURES_ENABLED).toBe(false);
    expect(validateEnv({ NODE_ENV: "test", GRID_FIXTURES_ENABLED: "false" }).GRID_FIXTURES_ENABLED).toBe(false);
    expect(validateEnv({ NODE_ENV: "test", GRID_FIXTURES_ENABLED: "true" }).GRID_FIXTURES_ENABLED).toBe(true);
    expect(validateEnv({ NODE_ENV: "development", GRID_FIXTURES_ENABLED: "true" }).GRID_FIXTURES_ENABLED).toBe(true);
  });

  it("can never be on in production, which is also where the API runs unless told otherwise", () => {
    expect(() => validateEnv({ NODE_ENV: "production", GRID_FIXTURES_ENABLED: "true" })).toThrow(GRID_FIXTURES_IN_PRODUCTION);
    expect(() => validateEnv({ GRID_FIXTURES_ENABLED: "true" })).toThrow(GRID_FIXTURES_IN_PRODUCTION);
  });

  it("refuses a value that is not a yes or a no", () => {
    expect(() => validateEnv({ NODE_ENV: "test", GRID_FIXTURES_ENABLED: "maybe" })).toThrow();
  });
});

describe("gridFixturesEnabled", () => {
  it("is true only for a valid environment that turns them on", () => {
    expect(gridFixturesEnabled({ NODE_ENV: "test", GRID_FIXTURES_ENABLED: "true" })).toBe(true);
    expect(gridFixturesEnabled({ NODE_ENV: "test" })).toBe(false);
    expect(gridFixturesEnabled({ NODE_ENV: "production", GRID_FIXTURES_ENABLED: "true" })).toBe(false);
  });
});
