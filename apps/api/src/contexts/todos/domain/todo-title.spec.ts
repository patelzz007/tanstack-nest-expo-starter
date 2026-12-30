import { TodoRuleError, TodoTitleLengthError } from "./todo-errors.js";
import { MAX_TITLE_LENGTH, TodoTitle } from "./todo-title.js";

describe("TodoTitle", () => {
  it("keeps the text as it is, from one character up to the limit", () => {
    expect(TodoTitle.of("x").text).toBe("x");
    expect(TodoTitle.of(" spaced ").text).toBe(" spaced ");
    expect(TodoTitle.of("x".repeat(MAX_TITLE_LENGTH)).text).toHaveLength(MAX_TITLE_LENGTH);
  });

  it.each(["", "x".repeat(MAX_TITLE_LENGTH + 1)])("refuses a text of %#: empty or too long", (text) => {
    expect(() => TodoTitle.of(text)).toThrow(TodoTitleLengthError);
    expect(() => TodoTitle.of(text)).toThrow(`A title has 1 to ${MAX_TITLE_LENGTH} characters`);
  });

  it("breaks the title-length rule", () => {
    const error = new TodoTitleLengthError(MAX_TITLE_LENGTH);

    expect(error).toBeInstanceOf(TodoRuleError);
    expect(error.rule).toBe("title-length");
  });

  it("is equal to a title with the same text only", () => {
    expect(TodoTitle.of("a").equals(TodoTitle.of("a"))).toBe(true);
    expect(TodoTitle.of("a").equals(TodoTitle.of("A"))).toBe(false);
  });
});
