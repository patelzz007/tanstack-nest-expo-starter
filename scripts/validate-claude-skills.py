#!/usr/bin/env python3
"""Validate repository-owned Claude Code skill structure and frontmatter."""
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
SKILLS = ROOT / ".claude" / "skills"
errors = []
count = 0

for skill_dir in sorted(p for p in SKILLS.iterdir() if p.is_dir() and not p.name.startswith("_")):
    path = skill_dir / "SKILL.md"
    if not path.is_file():
        errors.append(f"{skill_dir.name}: missing SKILL.md")
        continue
    count += 1
    content = path.read_text(encoding="utf-8")
    if not content.startswith("---\n"):
        errors.append(f"{skill_dir.name}: missing YAML frontmatter")
        continue
    parts = content.split("---\n", 2)
    if len(parts) < 3:
        errors.append(f"{skill_dir.name}: malformed frontmatter")
        continue
    frontmatter, body = parts[1], parts[2]
    name = re.search(r"(?m)^name:\s*(\S+)\s*$", frontmatter)
    description = re.search(r"(?m)^description:\s*(.+)$", frontmatter)
    if not name or name.group(1) != skill_dir.name:
        errors.append(f"{skill_dir.name}: frontmatter name must match directory")
    if not description or len(description.group(1).strip()) < 20:
        errors.append(f"{skill_dir.name}: description missing or too short")
    invocations = [
        bool(re.search(r"(?m)^disable-model-invocation:\s*true\s*$", frontmatter)),
        bool(re.search(r"(?m)^user-invocable:\s*false\s*$", frontmatter)),
    ]
    if sum(invocations) != 1:
        errors.append(f"{skill_dir.name}: must declare exactly one invocation policy")
    if "## Red Flags & Anti-Patterns" not in body:
        errors.append(f"{skill_dir.name}: missing exact Red Flags & Anti-Patterns section")
    if len(body.strip()) < 500:
        errors.append(f"{skill_dir.name}: skill body suspiciously short")
    if "TODO" in body or "TBD" in body:
        errors.append(f"{skill_dir.name}: unresolved TODO/TBD")

if not (SKILLS / "README.md").is_file():
    errors.append("missing .claude/skills/README.md")
if not (ROOT / "SKILL-RESEARCH-AND-PROVENANCE.md").is_file():
    errors.append("missing SKILL-RESEARCH-AND-PROVENANCE.md")

if errors:
    print("Claude skill validation FAILED")
    for error in errors:
        print(f"- {error}")
    sys.exit(1)

print(f"Claude skill validation PASSED: {count} skills checked.")
