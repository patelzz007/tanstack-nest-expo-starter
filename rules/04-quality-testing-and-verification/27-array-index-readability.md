# 27 — Array index readability

## Purpose

Numeric literals in bracket access (`items[0]`, `match[1]`, `pair[1]`) hide meaning. Readers must guess what "0" and "1" represent in **that** list. Name the position instead.

## Rule

Never read or write a list position with a numeric literal in brackets: `[0]`, `[1]`, `?.[2]`, `row[0] = …`. Enforce this with a lint rule in every TypeScript file.

Pick the replacement that names the position best, in this order:

| Situation | Use | Example |
|---|---|---|
| A tuple or a fixed-shape list you read once | **Destructuring** | `const [year, month, day] = segments;` · `.sort(([left], [right]) => left - right)` · `const [, payload] = token.split(".")` |
| A RegExp match | **Named capture groups** | `/(?<value>\d+)(?<unit>[smhd])/` → `match.groups?.value` |
| A position with domain meaning, read in several places | **A domain index map** | `const ARGV_INDEX: { readonly script: 1 } = { script: 1 }` → `process.argv[ARGV_INDEX.script]` |
| A generic "first / second item" (tests, `getAll…` results, `mock.calls`) | **`LIST_SLOT_INDEX`** from `@repo/contracts` | `rows[LIST_SLOT_INDEX.first]` · `mock.calls[LIST_SLOT_INDEX.first]?.[LIST_SLOT_INDEX.second]` |

### `LIST_SLOT_INDEX` keeps tuple types

`LIST_SLOT_INDEX` is typed with **literal** indices (`first: 0`, `second: 1`, …), so indexing a tuple keeps the exact element type of that position:

```ts
import { LIST_SLOT_INDEX } from "@repo/contracts";

const entry: [number, Buffer] = [1, key];
const version: number = entry[LIST_SLOT_INDEX.first]; // number, not number | Buffer
const secret: Buffer = entry[LIST_SLOT_INDEX.second];
```

A domain index map must be typed the same way (literal values in an explicit interface), or tuple reads widen to the union of every element. `Record<"publish", number>` is **not** enough:

```ts
// ✅ Literal-typed — DEPLOY_STEP_INDEX.publish has type 1
interface DeployStepIndex {
	readonly validate: 0;
	readonly publish: 1;
}
const DEPLOY_STEP_INDEX: DeployStepIndex = { validate: 0, publish: 1 };

// ❌ number-typed — reads from a tuple lose their position type
const DEPLOY_STEP_INDEX: Record<"validate" | "publish", number> = { validate: 0, publish: 1 };
```

### RegExp: name the groups, not the indices

```ts
// ❌ Which group is "1"? And "second" for group 1 is actively misleading.
const unit = match[2];
const unit = match[LIST_SLOT_INDEX.third];

// ✅ The pattern documents itself
const EXPIRY_PATTERN = /^(?<value>\d+)(?<unit>[smhd])$/;
const unit = EXPIRY_PATTERN.exec(expiry)?.groups?.unit;
```

Read named groups with `exec()` only — **never through `String.prototype.matchAll`** in code the
mobile app bundles (`packages/contracts`, `apps/mobile`). On React Native
(Hermes, with the bundle's regex transform) the matches `matchAll` yields have no `groups`, while
`exec()` keeps them; Jest runs on Node and does not catch it. This can leave every `:param` of a
shared client's paths unsubstituted on phones. To walk a structured string (a path), prefer plain
string operations (`split`, `startsWith`) over a global regex.

## What stays allowed

| Pattern | Why |
|--------|-----|
| `for (const x of items)` / `.map` / `.find` / `.at(i)` | No magic literal |
| `const [head, ...rest] = items` | Names carry meaning |
| `items[i]` when `i` is a variable | Not a fixed literal |
| `record["0"]` (a string key) | Not a list position |

## Related

- `../00-governance-and-agent-control/00-non-negotiables.md` — no magic numbers without named constants
- `11-testing-vitest.md` — the same bar applies in tests
- `../02-platforms-and-technical-stack/28-runtime-validation.md` — the same "no hand-rolled shortcut" spirit for runtime type checks

## Red Flags & Anti-Patterns

The following failures are especially relevant to this document's subject: **array index readability**. Apply these checks alongside the detailed rules above.

| What not to do | Why it is wrong | Correct alternative |
|---|---|---|
| Bypass the documented contract or boundary | The rule exists to protect a concrete correctness, security, maintainability, or operational property; bypassing it reintroduces that failure mode. | Follow the documented contract. If it does not fit, identify the conflict, document evidence, and propose a narrowly scoped change to the rule. |
| Copy an example without checking the current project context | Examples can be version-specific or depend on assumptions that do not hold in this repository. | Inspect the project profile, current implementation, dependency versions, and relevant tests before adapting an example. |
| Silence a warning or failure without fixing its cause | Suppression hides evidence and makes future regressions harder to diagnose. | Fix the root cause; if suppression is unavoidable, keep it narrow, explain it, and obtain the required review. |
| Add abstraction, configuration, or tooling without a demonstrated need | Unnecessary machinery increases cognitive load and creates additional failure modes. | Prefer the smallest design that satisfies current requirements; introduce reusable machinery only when a real repeated need is demonstrated. |
| Verify only the happy path | Boundary, failure, permission, lifecycle, and recovery defects remain undetected. | Test the relevant success, invalid, denied, empty, partial, failure, retry, and recovery cases for the change. |
| Claim compliance without evidence | A written rule or agent assertion does not prove the implementation follows it. | Provide concrete code inspection, test output, runtime evidence, or review findings appropriate to the claim. |
