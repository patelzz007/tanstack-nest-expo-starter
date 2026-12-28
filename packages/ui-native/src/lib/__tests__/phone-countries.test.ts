import { PHONE_COUNTRY_NAMES } from "../phone-countries";

describe("PHONE_COUNTRY_NAMES", () => {
  it("names each country in English by its two-letter code", () => {
    expect(PHONE_COUNTRY_NAMES).toMatchObject({ CH: "Switzerland", MY: "Malaysia" });
    expect(Object.keys(PHONE_COUNTRY_NAMES).every((code) => /^[A-Z]{2}$/u.test(code))).toBe(true);
  });
});
