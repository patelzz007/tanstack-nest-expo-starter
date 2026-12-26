# v13 — First-party Claude Code skills

## Approved scope

The user explicitly approved implementation of the first-party skill batch. This release adds actual executable Claude Code skills rather than design briefs alone.

## What changed

- Added 28 common first-party skills with explicit user-invoked vs model-invoked frontmatter.
- Added six platform-specific architecture skills: NestJS, Next.js, Expo, TanStack Start, Waku and SolidJS.
- Added a skill catalogue and invocation/hand-off guidance.
- Added provenance notes documenting conceptual research into Matt Pocock's public skills and Lauren Tan (@poteto)'s pstack concepts.
- Added a standard-library Python validator for frontmatter, invocation policy, required anti-pattern sections and basic completeness.
- Updated `CLAUDE.md`, rule 53, the master rule index, design brief status and package manifest.
- Added the same common skills plus the relevant platform specialist to each standalone project kit.

## Ownership guarantees

No third-party skill files, prompts, scripts, agents, plugin manifests, runtime modifications or synchronization mechanisms are included. All shipped `SKILL.md` content is independently authored for this toolkit.

## Validation

- Monorepo skill validator: 34 skills passed.
- Each standalone kit: 29 skills passed.
- Archive integrity checked after packaging.
