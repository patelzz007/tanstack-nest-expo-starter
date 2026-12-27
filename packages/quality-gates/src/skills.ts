import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

/** The frontmatter block and the text after it. */
const DOCUMENT = /^---\n(?<frontmatter>[\s\S]*?)---\n(?<body>[\s\S]*)$/;
const NAME = /^name:\s*(\S+)\s*$/m;
const DESCRIPTION = /^description:\s*(.+)$/m;
const INVOCATION_POLICIES = [/^disable-model-invocation:\s*true\s*$/m, /^user-invocable:\s*false\s*$/m];
const RED_FLAGS = "## Red Flags & Anti-Patterns";
const REQUIRED_FILES = [".claude/skills/README.md", "SKILL-RESEARCH-AND-PROVENANCE.md"];

export interface SkillReport {
  readonly count: number;
  readonly errors: string[];
}

/** What is wrong with one `SKILL.md`, whose skill lives in the directory `name`. */
function problems(name: string, content: string): string[] {
  if (!content.startsWith("---\n")) return ["missing YAML frontmatter"];
  const parts = DOCUMENT.exec(content);
  if (!parts) return ["malformed frontmatter"];
  const { frontmatter, body } = { frontmatter: "", body: "", ...parts.groups };
  const description = DESCRIPTION.exec(frontmatter)?.at(1)?.trim() ?? "";

  const checks: [boolean, string][] = [
    [NAME.exec(frontmatter)?.at(1) !== name, "frontmatter name must match directory"],
    [description.length < 20, "description missing or too short"],
    [INVOCATION_POLICIES.filter((policy) => policy.test(frontmatter)).length !== 1, "must declare exactly one invocation policy"],
    [!body.includes(RED_FLAGS), "missing exact Red Flags & Anti-Patterns section"],
    [body.trim().length < 500, "skill body suspiciously short"],
    [body.includes("TODO") || body.includes("TBD"), "unresolved TODO/TBD"],
  ];

  return checks.filter(([failed]) => failed).map(([, message]) => message);
}

/** Checks the structure and frontmatter of the repository's Claude Code skills. */
export function checkSkills(root: string): SkillReport {
  const skills = join(root, ".claude/skills");
  const names = readdirSync(skills, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith("_"))
    .map((entry) => entry.name)
    .toSorted();
  const errors: string[] = [];
  let count = 0;

  for (const name of names) {
    const file = join(skills, name, "SKILL.md");
    if (!existsSync(file)) {
      errors.push(`${name}: missing SKILL.md`);
      continue;
    }
    count += 1;
    errors.push(...problems(name, readFileSync(file, "utf8")).map((problem) => `${name}: ${problem}`));
  }

  errors.push(...REQUIRED_FILES.filter((file) => !existsSync(join(root, file))).map((file) => `missing ${file}`));

  return { count, errors };
}
