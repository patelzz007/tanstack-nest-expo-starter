# 38 — Design Rules (Strict Default Profile)

## Project design rules — strict default profile

The following rules are the default visual language for projects using this rulebook. They are intentionally opinionated because consistency is preferable to AI-generated decoration. A project may change a rule only through an explicit design decision in its project profile or design-system documentation. Do not silently ignore these constraints.

### Never

- No gradients.
- No glow, neon, or artificial bloom effects.
- No decorative icons inside rounded square/rounded containers.
- No all-caps interface labels.
- No eyebrow labels used as decorative section pre-headings.
- No nested cards.
- No decorative pills or badges. A pill is allowed only when it communicates a real status, category, filter, or action.
- No bold/heavy typography by default. Use regular and medium weights only (typically 400 and 500). A project must explicitly approve a heavier weight for a specific semantic purpose before using it.
- No shadow on ordinary content surfaces.
- No bounce, spring, or elastic motion.
- No arbitrary one-off colors, font sizes, spacing, radii, or shadows.
- No icons used as decoration where a clear text label is better.
- No repeated KPI-card layouts or generic dashboard templates without a demonstrated task need.

### Always

- Use sentence case for headings, labels, navigation, buttons, helper text, and messages.
- Use semantic design tokens; consume tokens through the project's styling system rather than scattering raw hex values through components.
- Use shadows only for elements that genuinely float above the page, such as menus, popovers, dialogs, and elevated overlays. Prefer borders, spacing, and surface contrast for ordinary grouping.
- Keep transitions below 300ms by default. Motion must communicate a state change or spatial relationship; respect reduced-motion preferences.
- Check a 390px-wide viewport (or the narrowest supported device width), desktop, dark mode, and keyboard navigation for relevant UI changes.
- Use clear persistent labels for form fields.
- Make focus, hover, active, disabled, loading, error, and success states deliberate.
- Preserve readable contrast and do not use color as the only status signal.
- Prefer whitespace, alignment, typography, and grouping over decorative containers.
- Use a consistent icon family and size system; icons must have a semantic purpose and accessible names when interactive.
- Make the content hierarchy obvious without relying on oversized headings or visual noise.

### Interpretation and exceptions

These are strict project defaults, not universal laws of interface design. Do not invent exceptions because a component library ships a gradient or because a generated template includes a shadow. If an exception materially improves usability, accessibility, brand expression, or platform convention, document:
1. the exact component/screen and rule being overridden;
2. the user or product need the exception serves;
3. why the existing token/component cannot meet that need;
4. how consistency is preserved;
5. who approved the exception.

An exception is local and explicit. It does not authorize the agent to generalize the exception to other screens.

### Red Flags & Anti-Patterns

| Red flag | Why it is wrong | Correct alternative |
|---|---|---|
| Gradient or glow added to make a screen feel premium | Decoration substitutes for hierarchy and brand judgment | Use the semantic palette, typography, spacing, and real product identity |
| Icon placed inside a rounded colored tile beside every label | Creates repetitive visual noise and wastes space | Use a standalone semantic icon only when it improves recognition |
| All-caps eyebrow above every heading | Adds a generic template pattern and harms natural scanning | Use a direct sentence-case heading |
| Nested cards | Containers multiply without clarifying relationships | Use one surface and establish hierarchy with spacing and dividers |
| Decorative pill for ordinary metadata | Gives low-value text excessive visual weight | Use plain text; reserve pills for meaningful states and filters |
| Bold used for every label and value | Erases typographic hierarchy | Use regular and medium weights with deliberate size and contrast |
| Shadow on every card | Makes the whole page appear to float and weakens elevation meaning | Reserve shadows for genuinely floating layers |
| Bounce animation on routine controls | Delays feedback and feels unserious in operational workflows | Use immediate state feedback and restrained transitions |
| Raw hex values scattered through JSX | Makes themes and global changes inconsistent | Use semantic tokens and the established theme layer |
| Desktop layout merely stacked on mobile | Preserves the wrong information priority and interaction model | Recompose the mobile workflow around its primary task |
| UI approved without keyboard inspection | Focus order and keyboard traps remain invisible | Navigate the primary flow using keyboard only |
| Dark mode created by inverting colors | Semantic contrast and surface hierarchy often break | Define and inspect a deliberate dark semantic token mapping |

## UX is the reason behind the visual rules

Do not confuse visual polish with usability. For task-first design decisions, cognitive-load reduction, grouping, affordances, progressive disclosure, selection feedback, action hierarchy, responsive ergonomics, and UX acceptance criteria, follow `51-ux-first-interface-design-and-usability.md`. This rule is mandatory for meaningful user-facing changes.

## Read the full design system and audit

This file is the concise mandatory pre-flight checklist. Detailed component, token, responsive, accessibility, and interaction guidance lives in `../02-platforms-and-technical-stack/07-ui-system.md`. The evidence-based audit workflow and scoring rubric live in `35-anti-slop-design-audit.md`.


## Product identity is mandatory, not an optional polish pass

For substantial UI work, follow `46-visual-art-direction-and-product-identity.md` before implementation. Do not default to a Vercel-like/SaaS dashboard composition without demonstrating why it suits the product's workflows. Use `47-visual-design-system-and-art-direction.md` for shared visual foundations and `48-interaction-motion-and-microinteractions.md` for interaction and motion decisions. The goal is a coherent product identity, not an imitation of Apple, Vercel, Linear, Stripe, or any other reference.
