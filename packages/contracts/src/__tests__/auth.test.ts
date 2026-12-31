import { describe, expect, it } from "vite-plus/test";

import {
  AcceptInviteSchema,
  AuthProviderSchema,
  AuthTokenSchema,
  BackupCodeSchema,
  BackupCodesSchema,
  ChangePasswordSchema,
  checkPassword,
  DeleteAccountSchema,
  EmailSchema,
  ForgotPasswordSchema,
  InviteSchema,
  MagicLinkSchema,
  NameSchema,
  PASSWORD_RULES,
  PasskeySchema,
  PasswordSchema,
  ProfileSchema,
  RegisterSchema,
  ResetPasswordSchema,
  ReturnToSchema,
  RoleSchema,
  SessionSchema,
  SignInSchema,
  TwoFactorCodeSchema,
  TwoFactorSetupSchema,
} from "../index.js";

/** A password that passes every rule, 23 characters long. */
const STRONG = "Fake-gateway-passphrase-9";

/** The messages a schema gives for a value, in order, so a test can say which rules failed. */
function messagesOf(result: { error?: { issues: ReadonlyArray<{ message: string }> } | undefined }): string[] {
  return result.error?.issues.map(({ message }) => message) ?? [];
}

describe("EmailSchema", () => {
  it("trims spaces and lowers capitals, so one address is not two", () => {
    expect(EmailSchema.parse("  Alex@Example.COM ")).toBe("alex@example.com");
  });

  it("asks for an address when there is none, and for a valid one otherwise", () => {
    expect(messagesOf(EmailSchema.safeParse("   "))).toEqual(["Enter your email address"]);
    expect(messagesOf(EmailSchema.safeParse("alex@"))).toEqual(["Enter an email address such as name@example.com"]);
  });

  it("accepts 254 characters but not 255", () => {
    const local = "a".repeat(64);
    const domain = (length: number): string => `${"b".repeat(length - local.length - 1 - 4)}.com`;
    expect(EmailSchema.safeParse(`${local}@${domain(254)}`).success).toBe(true);
    expect(EmailSchema.safeParse(`${local}@${domain(255)}`).success).toBe(false);
  });
});

describe("PASSWORD_RULES", () => {
  it("are, in order, length, case, number and symbol, with the checklist's wording", () => {
    expect(PASSWORD_RULES.map(({ id, label }) => [id, label])).toEqual([
      ["length", "At least 15 characters"],
      ["case", "Upper and lower case letters"],
      ["number", "A number"],
      ["symbol", "A symbol"],
    ]);
  });

  it.each([
    ["14 characters", "Aa1!aaaaaaaaaa", ["length"]],
    ["15 characters", "Aa1!aaaaaaaaaaa", []],
    ["only small letters", "aaaaaaaaaaaaaaa", ["case", "number", "symbol"]],
    ["only capitals", "AAAAAAAAAAAAAAA", ["case", "number", "symbol"]],
    ["letters of both cases alone", "AAAAAAAaaaaaaaa", ["number", "symbol"]],
    ["a number alone", "111111111111111", ["case", "symbol"]],
    ["a symbol alone", "!!!!!!!!!!!!!!!", ["case", "number"]],
    ["spaces, which are not symbols", "Aa1            ", ["symbol"]],
    ["Greek letters and an Arabic-Indic digit", "Ωω٣!ωωωωωωωωωωω", []],
    ["an emoji as the symbol", "Aa1😀aaaaaaaaaaa", []],
  ])("check %s", (_case, password, failing) => {
    const failed = checkPassword(password)
      .filter(({ isMet }) => !isMet)
      .map(({ id }) => id);
    expect(failed).toEqual(failing);
  });

  it("count an emoji as one character, as a person does", () => {
    const fourteenAndAnEmoji = `Aa1!${"a".repeat(10)}😀`;
    expect(checkPassword(fourteenAndAnEmoji).find(({ id }) => id === "length")?.isMet).toBe(true);
  });
});

describe("PasswordSchema", () => {
  it("accepts a password that passes every rule", () => {
    expect(PasswordSchema.parse(STRONG)).toBe(STRONG);
  });

  it("lists every rule a password breaks", () => {
    expect(messagesOf(PasswordSchema.safeParse("short"))).toEqual([
      "Use at least 15 characters",
      "Use both upper and lower case letters",
      "Add a number",
      "Add a symbol, such as ! or #",
    ]);
  });

  it("accepts 128 characters but not 129", () => {
    const of = (length: number): string => `Aa1!${"a".repeat(length - 4)}`;
    expect(PasswordSchema.safeParse(of(128)).success).toBe(true);
    expect(messagesOf(PasswordSchema.safeParse(of(129)))).toEqual(["Use at most 128 characters"]);
  });
});

describe("SignInSchema", () => {
  it("does not hold an existing password to today's rules", () => {
    expect(SignInSchema.parse({ email: "Alex@example.com", password: "old" })).toEqual({
      email: "alex@example.com",
      password: "old",
    });
  });

  it("asks for a password, and refuses one longer than any that can be set", () => {
    expect(messagesOf(SignInSchema.safeParse({ email: "alex@example.com", password: "" }))).toEqual(["Enter your password"]);
    expect(SignInSchema.safeParse({ email: "alex@example.com", password: "a".repeat(129) }).success).toBe(false);
  });

  it("refuses a field it does not know", () => {
    expect(SignInSchema.safeParse({ email: "alex@example.com", password: "x", remember: true }).success).toBe(false);
  });
});

describe("RegisterSchema", () => {
  const valid = { name: " Alex Morgan ", email: "alex@example.com", password: STRONG, acceptTerms: true };

  it("trims the name", () => {
    expect(RegisterSchema.parse(valid).name).toBe("Alex Morgan");
  });

  it("needs the terms accepted", () => {
    expect(messagesOf(RegisterSchema.safeParse({ ...valid, acceptTerms: false }))).toEqual([
      "Accept the terms and privacy policy to continue",
    ]);
  });

  it("holds the password to the rules", () => {
    expect(RegisterSchema.safeParse({ ...valid, password: "Aa1!aaaaaaaaaa" }).success).toBe(false);
  });
});

describe("NameSchema", () => {
  it("asks for a name, and accepts 100 characters but not 101", () => {
    expect(messagesOf(NameSchema.safeParse("  "))).toEqual(["Enter your name"]);
    expect(NameSchema.safeParse("a".repeat(100)).success).toBe(true);
    expect(NameSchema.safeParse("a".repeat(101)).success).toBe(false);
  });
});

describe("the forms that type a password twice", () => {
  it.each([
    ["reset", ResetPasswordSchema, {}],
    ["accept an invitation", AcceptInviteSchema, { name: "Alex" }],
    ["change password", ChangePasswordSchema, { currentPassword: "an-old-one" }],
  ])("%s puts a mismatch on the second field", (_form, schema, rest) => {
    expect(schema.safeParse({ ...rest, password: STRONG, confirmPassword: STRONG }).success).toBe(true);

    const issues = schema.safeParse({ ...rest, password: STRONG, confirmPassword: `${STRONG}!` }).error?.issues;
    expect(issues?.map(({ path, message }) => [path, message])).toEqual([[["confirmPassword"], "The passwords do not match"]]);
  });

  it("change password refuses the current password as the new one", () => {
    const issues = ChangePasswordSchema.safeParse({ currentPassword: STRONG, password: STRONG, confirmPassword: STRONG }).error
      ?.issues;
    expect(issues?.map(({ path, message }) => [path, message])).toEqual([
      [["password"], "Choose a password other than your current one"],
    ]);
  });
});

describe("TwoFactorCodeSchema", () => {
  it("reads a code pasted with spaces as typed", () => {
    expect(TwoFactorCodeSchema.parse({ code: " 123 456 " })).toEqual({ code: "123456" });
  });

  it.each(["12345", "1234567", "12345a", ""])("refuses %j", (code) => {
    expect(messagesOf(TwoFactorCodeSchema.safeParse({ code }))).toEqual(["Enter the 6-digit code"]);
  });
});

describe("BackupCodeSchema", () => {
  it("reads small letters as capitals", () => {
    expect(BackupCodeSchema.parse({ code: " abcd-1234 " })).toEqual({ code: "ABCD-1234" });
  });

  it("refuses a code without its dash", () => {
    expect(messagesOf(BackupCodeSchema.safeParse({ code: "ABCD1234" }))).toEqual(["Enter a backup code such as ABCD-1234"]);
  });
});

describe("the forms of one field", () => {
  it.each([
    ["forgot password", ForgotPasswordSchema, { email: "alex@example.com" }],
    ["magic link", MagicLinkSchema, { email: "alex@example.com" }],
    ["delete account", DeleteAccountSchema, { password: "anything" }],
    ["profile", ProfileSchema, { name: "Alex", email: "alex@example.com" }],
  ])("%s accepts its fields and nothing else", (_form, schema, value) => {
    expect(schema.safeParse(value).success).toBe(true);
    expect(schema.safeParse({ ...value, extra: 1 }).success).toBe(false);
  });
});

describe("RoleSchema and AuthProviderSchema", () => {
  it("name the two roles and the six providers in button order", () => {
    expect(RoleSchema.options).toEqual(["user", "admin"]);
    expect(AuthProviderSchema.options).toEqual(["google", "apple", "microsoft", "github", "facebook", "x"]);
  });
});

describe("the answers", () => {
  const user = {
    id: "user-1",
    name: "Alex Morgan",
    email: "alex@example.com",
    role: "user",
    emailVerified: true,
    twoFactorEnabled: false,
  };

  it("SessionSchema keeps a session and drops what it does not name", () => {
    const session = { user, expiresAt: 1_767_323_045_000 };
    expect(SessionSchema.parse({ ...session, token: "secret" })).toEqual(session);
  });

  it.each([
    ["an unknown role", { user: { ...user, role: "owner" }, expiresAt: 1 }],
    ["an expiry that is not epoch milliseconds", { user, expiresAt: "2027-01-01" }],
    ["no user", { expiresAt: 1 }],
  ])("SessionSchema refuses %s", (_reason, value) => {
    expect(SessionSchema.safeParse(value).success).toBe(false);
  });

  it("PasskeySchema leaves the last use out until there is one", () => {
    expect(PasskeySchema.parse({ id: "pk-1", name: "MacBook", createdAt: 1 })).toEqual({
      id: "pk-1",
      name: "MacBook",
      createdAt: 1,
    });
  });

  it("InviteSchema names who sent it and when it expires", () => {
    const invite = { email: "new@example.com", role: "admin", invitedBy: "Alex Morgan", expiresAt: 1 };
    expect(InviteSchema.parse(invite)).toEqual(invite);
  });

  it("InviteSchema needs no sender when the link does not say who sent it", () => {
    const invite = { email: "new@example.com", role: "admin", expiresAt: 1 };
    expect(InviteSchema.parse(invite)).toEqual(invite);
  });

  it("TwoFactorSetupSchema and BackupCodesSchema hold what the setup screen shows", () => {
    expect(TwoFactorSetupSchema.parse({ secret: "JBSWY3DP", otpauthUri: "otpauth://totp/x" }).secret).toBe("JBSWY3DP");
    expect(BackupCodesSchema.parse(["abcd-1234"])).toEqual(["ABCD-1234"]);
    expect(BackupCodesSchema.safeParse([]).success).toBe(false);
  });

  it("AuthTokenSchema refuses an empty token and one longer than a link carries", () => {
    expect(AuthTokenSchema.parse(" mock.abc ")).toBe("mock.abc");
    expect(AuthTokenSchema.safeParse("").success).toBe(false);
    expect(AuthTokenSchema.safeParse("a".repeat(2049)).success).toBe(false);
  });
});

describe("ReturnToSchema", () => {
  it.each(["/", "/todos", "/todos?page=2#top", "/account/security", "/authors", "/a%2Fb"])("accepts %j", (path) => {
    expect(ReturnToSchema.parse(path)).toBe(path);
  });

  it.each([
    ["another site", "//evil.example"],
    ["a backslash a browser reads as a slash", "/\\evil.example"],
    ["a scheme", "https://evil.example"],
    ["a script", "javascript:alert(1)"],
    ["a relative path", "todos"],
    ["a tab a URL parser drops", "/\t/evil.example"],
    ["an encoded second slash", "/%2F/evil.example"],
    ["a sign-in page", "/auth/login"],
    ["the sign-in section", "/auth"],
    ["a sign-in page in capitals", "/AUTH/2fa"],
    ["a sign-in page in disguise", "/%61uth/login"],
    ["a malformed escape", "/todos%"],
    ["an empty value", ""],
  ])("refuses %s", (_reason, path) => {
    expect(ReturnToSchema.safeParse(path).success).toBe(false);
  });

  it("accepts 2048 characters but not 2049", () => {
    expect(ReturnToSchema.safeParse(`/${"a".repeat(2047)}`).success).toBe(true);
    expect(ReturnToSchema.safeParse(`/${"a".repeat(2048)}`).success).toBe(false);
  });
});
