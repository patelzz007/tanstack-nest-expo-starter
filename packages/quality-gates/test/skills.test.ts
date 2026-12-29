import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";

import { run } from "../src/run.ts";
import { checkSkills } from "../src/skills.ts";

let root: string;

const write = (file: string, text: string): void => {
  mkdirSync(dirname(join(root, file)), { recursive: true });
  writeFileSync(join(root, file), text);
};
const skill = (name: string, text: string): void => write(`.claude/skills/${name}/SKILL.md`, text);
const body = `## Red Flags & Anti-Patterns\n${"Guidance. ".repeat(60)}`;
const frontmatter = (name: string): string =>
  `name: ${name}\ndescription: A description that is long enough.\nuser-invocable: false`;
const document = (head: string, text: string): string => `---\n${head}\n---\n${text}`;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "skills-"));
  write(".claude/skills/README.md", "# Skills");
  write("SKILL-RESEARCH-AND-PROVENANCE.md", "# Provenance");
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

describe("checkSkills", () => {
  it("accepts a complete skill and ignores private folders", () => {
    skill("verify", document(frontmatter("verify"), body));
    write(".claude/skills/_shared/notes.md", "not a skill");

    expect(checkSkills(root)).toEqual({ count: 1, errors: [] });
  });

  it.each([
    ["no frontmatter", body, "missing YAML frontmatter"],
    ["an unclosed block", `---\n${body}`, "malformed frontmatter"],
    ["another skill's name", document(frontmatter("other"), body), "frontmatter name must match directory"],
    ["no description", document("name: verify\nuser-invocable: false", body), "description missing or too short"],
    [
      "two invocation policies",
      document(`${frontmatter("verify")}\ndisable-model-invocation: true`, body),
      "must declare exactly one invocation policy",
    ],
    ["no red flags", document(frontmatter("verify"), "Guidance. ".repeat(60)), "missing exact Red Flags & Anti-Patterns section"],
    ["a short body", document(frontmatter("verify"), "## Red Flags & Anti-Patterns"), "skill body suspiciously short"],
    ["a placeholder", document(frontmatter("verify"), `${body} TODO`), "unresolved TODO/TBD"],
  ])("rejects %s", (_label, text, error) => {
    skill("verify", text);

    expect(checkSkills(root).errors).toContain(`verify: ${error}`);
  });

  it("reports a folder without a skill and the missing records", () => {
    mkdirSync(join(root, ".claude/skills/empty"));
    rmSync(join(root, "SKILL-RESEARCH-AND-PROVENANCE.md"));

    expect(checkSkills(root)).toEqual({
      count: 0,
      errors: ["empty: missing SKILL.md", "missing SKILL-RESEARCH-AND-PROVENANCE.md"],
    });
  });
});

describe("run skills", () => {
  it("passes a valid set and fails an invalid one, saying why", () => {
    const output: string[] = [];
    const gate = (): number => run(["skills"], root, (line) => output.push(line));
    skill("verify", document(frontmatter("verify"), body));

    expect(gate()).toBe(0);
    skill("verify", body);
    expect(gate()).toBe(1);
    expect(output).toEqual([
      "Claude skill validation PASSED: 1 skills checked.",
      "Claude skill validation FAILED",
      "- verify: missing YAML frontmatter",
    ]);
  });
});
