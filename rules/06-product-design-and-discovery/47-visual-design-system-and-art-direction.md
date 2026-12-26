# 47 — Visual Design System & Art Direction Implementation

> This document translates the product identity defined in `46-visual-art-direction-and-product-identity.md` into a coherent, implementable visual language. It does not prescribe one universal aesthetic.

## 0. Purpose

A design system is not a component catalogue and not a collection of arbitrary tokens. It is a documented set of visual and interaction decisions that makes the product coherent while allowing each screen to solve its own problem.

The system must support three goals:
1. **Recognition:** screens feel like the same product.
2. **Comprehension:** hierarchy and meaning are visually clear.
3. **Adaptability:** different workflows can use different compositions without visual chaos.

## 1. Establish design foundations in the correct order

Do not begin by generating dozens of CSS variables. Establish the foundations in this order:
1. Product identity and art direction (`46`).
2. Information hierarchy and density model.
3. Typography roles.
4. Colour semantics and contrast.
5. Layout grid and spacing scale.
6. Surface, border, and elevation rules.
7. Shape language and iconography.
8. Data visualisation grammar.
9. Component patterns.
10. Responsive and theme behaviour.

Tokens should encode deliberate decisions. Do not create tokens for every one-off value or add a new token when an existing semantic token is correct.

## 2. Typography system

### 2.1 Typography has jobs

Define roles rather than styling each heading independently:
- Display: rare, high-level editorial emphasis.
- Page title: identifies the current workspace or task.
- Section heading: establishes content grouping.
- Body: supports sustained reading.
- Supporting text: secondary context, metadata, descriptions.
- Label: identifies controls and data fields.
- Numeric/data: supports comparison and scanning.
- Code/monospace: technical identifiers and code-like content only.

### 2.2 Selection criteria

Choose typefaces based on:
- Legibility at actual UI sizes.
- Numeral clarity and alignment.
- Character coverage and localisation.
- Weight availability.
- Rendering quality on supported platforms.
- Licensing and distribution constraints.
- Compatibility with the product personality.

Do not select a font merely because it is fashionable or appears in a reference screenshot.

### 2.3 Hierarchy rules

- Use a controlled type scale with clear role differences.
- Avoid using font size as the only hierarchy mechanism.
- Use weight deliberately; regular and medium are often sufficient.
- Preserve readable line lengths for long-form content.
- Use tabular numerals where aligned numerical comparison benefits.
- Do not make secondary text so faint that it becomes inaccessible.
- Do not use all-caps labels as a universal visual style.
- Avoid arbitrary letter spacing to manufacture a premium appearance.

### 2.4 Content-aware typography

Test realistic content, not placeholder words:
- Long organisation and seller names.
- Large and negative numbers where valid.
- Localised dates and currencies.
- Multi-line descriptions.
- Long translated labels.
- Empty and missing values.
- Dense tables and narrow mobile layouts.

Text truncation must preserve access to the full value where it matters. Do not truncate identifiers, amounts, status meaning, or critical warnings without an accessible way to inspect the complete value.

## 3. Colour system

### 3.1 Semantic before decorative

Define colour by role:
- Canvas and elevated surfaces.
- Primary and secondary text.
- Muted/supporting text.
- Borders and separators.
- Primary action.
- Focus indication.
- Selection.
- Success, warning, danger, and informational states.
- Data visualisation series.

A colour's meaning must remain stable across the product. Red must not mean destructive on one screen and ordinary category on another without an explicit, accessible distinction.

### 3.2 Accent discipline

- Use one primary action colour unless the product identity justifies a more complex system.
- Do not add accent colours to make empty layouts look interesting.
- Avoid gradients and glow as default decoration.
- Do not use colour as the sole carrier of state or meaning.
- Preserve contrast in light and dark themes.
- Validate hover, pressed, selected, disabled, focus, and high-contrast states.

### 3.3 Theme strategy

Light and dark themes are not simple colour inversion. Define semantic tokens for each theme and inspect:
- Text contrast.
- Border visibility.
- Elevation and surface separation.
- Charts and status colours.
- Focus and selection.
- Images and logos.
- Native platform controls where relevant.

If a theme is unsupported, do not expose a broken or partially themed toggle. Document the supported theme contract in the project profile.

## 4. Layout, grid, and spacing

### 4.1 Grid decisions

Define:
- Content maximum width where appropriate.
- Page gutters by viewport class.
- Column and gap rules.
- Sidebar/workspace relationships.
- Alignment anchors.
- Responsive collapse behaviour.

Do not assume every page should use the same maximum width. A data table, editor, article, and dashboard may require different content measures.

### 4.2 Spacing scale

Use a deliberate spacing scale. Prefer a small set of reusable values over arbitrary per-component numbers. A scale should support tight data-dense layouts and comfortable reading layouts without forcing them into one density.

Spacing must communicate relationships:
- Related label and value: close.
- Related controls: grouped.
- Distinct sections: visibly separated.
- Primary action: associated with the task it affects.
- Destructive action: separated enough to prevent accidental activation.

### 4.3 Density modes

Where the product has materially different usage contexts, define explicit density modes such as comfortable and compact. Do not create a density toggle unless users benefit from it.

A compact mode must not reduce hit targets, focus visibility, or text legibility below acceptable platform and accessibility requirements.

## 5. Surfaces, borders, elevation, and shape

### 5.1 Surface hierarchy

Use surfaces to express meaningful containment, not to wrap every group.

Possible surface roles:
- Base canvas.
- Work surface.
- Raised/floating surface.
- Selected surface.
- Inset/input surface.
- Overlay surface.

Do not nest cards merely because each component was independently designed as a card.

### 5.2 Borders and separators

Use borders when they clarify boundaries, alignment, or interactive affordance. Use separators when they clarify grouping. Do not outline every element by default.

### 5.3 Elevation

Reserve shadows for elements that genuinely float above content, such as menus, dialogs, popovers, or drag layers. Avoid shadows as the default method of making static cards look important.

### 5.4 Shape language

Define a small shape vocabulary for:
- Inputs.
- Buttons.
- Cards/surfaces.
- Dialogs and overlays.
- Badges and status indicators.
- Avatars and media.

Not every element needs the same radius. Avoid the "everything is a pill" and "everything is a rounded rectangle" aesthetic.

## 6. Iconography and imagery

- Use one coherent icon family where practical.
- Icons must communicate a recognised action or concept.
- Pair ambiguous icons with labels or accessible names.
- Do not add decorative icon tiles to every section.
- Do not mix outline, filled, emoji, and custom icon styles without a documented reason.
- Use illustrations and imagery only when they add meaning, context, brand character, or helpful empty-state guidance.
- Do not use random stock imagery to make an admin interface feel less empty.
- Do not invent charts, portraits, avatars, customer logos, or product imagery as if they were real data.

## 7. Data visualisation system

Charts are decision-support tools, not decoration.

For every chart, define:
- Question it answers.
- Intended audience.
- Data source and freshness.
- Aggregation and time zone.
- Units and number formatting.
- Comparison baseline.
- Empty, loading, partial, and error states.
- Accessible text alternative or data table where appropriate.

Choose chart types based on the comparison:
- Trend over time: line/area when appropriate.
- Category comparison: bar/column.
- Composition: stacked or part-to-whole only when totals and relationships are meaningful.
- Distribution: histogram/box plot when data supports it.
- Geographic distribution: map only when location matters to the decision.

Avoid 3D charts, unnecessary dual axes, truncated axes that mislead, excessive series, decorative gradients, and unexplained abbreviations. Do not show fake sample metrics in production UI.

## 8. Component system and composition

### 8.1 Components are not page templates

Reusable components should encode stable interaction and visual behaviour. They should not force every page into the same composition.

Keep primitives composable. Page-level composition owns the page's information hierarchy. Domain-specific components may express domain concepts, but do not turn every page into a bespoke component tree without reusable value.

### 8.2 Card discipline

A card is appropriate when it represents a meaningful unit that can be perceived, acted on, compared, or moved independently. A card is not appropriate merely because content needs a background.

Use open sections, tables, grouped rows, inline metrics, split panes, and full-width regions where those patterns better express relationships.

### 8.3 Component states

Every interactive component must define:
- Default.
- Hover where applicable.
- Focus-visible.
- Pressed/active.
- Selected.
- Disabled.
- Loading where applicable.
- Error/invalid where applicable.
- Empty or no-results where applicable.

Do not rely on colour alone to communicate state.

## 9. Page composition patterns

Document approved composition patterns based on user jobs:
- Overview/monitoring.
- Record list and filtering.
- Record detail.
- Create/edit form.
- Multi-step workflow.
- Approval/review queue.
- Settings and configuration.
- Analytics and reporting.
- Search and exploration.
- Workspace/editor.

For each pattern, define when to use it, information hierarchy, responsive behaviour, and common failure modes. Do not use one pattern for all page types.

## 10. Responsive system

Responsive design is a change in information architecture, not just smaller widths.

Test at representative widths, including approximately 390, 768, 1024, and 1440 CSS pixels, plus actual target devices. These are review points, not mandatory breakpoint values.

At each width, verify:
- Primary task remains obvious.
- Navigation remains discoverable.
- Tables have a deliberate mobile strategy.
- Critical actions remain reachable.
- Content order is meaningful.
- No horizontal overflow occurs unless the interaction explicitly requires it.
- Text and controls remain legible and operable.

Do not simply shrink a desktop dashboard into a narrow column. Decide what should collapse, move, become a drill-down, or remain persistently visible.

## 11. Accessibility and inclusive presentation

Accessibility is part of the visual system:
- Contrast must meet applicable WCAG requirements.
- Focus indicators must be visible and not clipped.
- Text must resize without loss of content or function.
- Colour must not be the only signal.
- Motion must respect reduced-motion preferences.
- Interactive targets must meet platform guidance.
- Charts and visual status need non-visual alternatives.
- Error and helper text must be programmatically associated with controls.
- Layout must support keyboard and assistive technology navigation.

Test with keyboard, zoom, screen reader where practical, and high-contrast settings. Do not claim accessibility based only on automated lint.

## 12. Design tokens and governance

A token should have:
- A semantic name.
- A stable purpose.
- Theme mapping where relevant.
- Documented usage.
- An owner or source of truth.

Avoid:
- Duplicate aliases with no distinction.
- Tokens named after one screen or temporary feature.
- Hard-coded values scattered across components.
- Token explosion for one-off exceptions.
- Deleting tokens without checking usage.

When changing a token, inspect the blast radius across the product. Prefer migration with clear ownership over silently changing shared semantics.

## 13. Visual regression and review

Visual regression checks should cover stable, representative screens and states. A screenshot test is not proof of design quality; it detects unintended visual change.

For important UI work, capture:
- Primary viewport.
- Narrow viewport.
- Dark mode if supported.
- Loading, empty, error, and populated states as relevant.
- Keyboard focus or selected state where visual treatment matters.

Review screenshots in context. Do not update snapshots merely to silence a failure. Explain intentional visual changes and inspect unintended differences.

## 14. Red Flags & Anti-Patterns

| Red flag | Why it fails | Alternative |
|---|---|---|
| Every section is a card | Destroys hierarchy and creates visual noise | Use grouping and open layouts |
| Tokens named by arbitrary colour values | Encodes appearance rather than meaning | Use semantic tokens |
| One font size for every secondary label | Ignores information hierarchy | Define role-based type styles |
| Shadows on every surface | Flattens elevation meaning | Reserve elevation for floating layers |
| Colour-only status | Excludes users and becomes ambiguous | Combine text, icon, shape, and colour |
| Chart as decoration | Consumes space without supporting decisions | Define a question and data contract |
| Responsive shrink-only strategy | Preserves desktop assumptions on mobile | Recompose information for the task |
| Arbitrary one-off spacing | Makes the system inconsistent | Use the spacing scale and document true exceptions |
| Icon-only ambiguous controls | Reduces discoverability | Add labels or accessible names |
| Component library dictates the art direction | Produces library-shaped products | Treat the library as implementation material |

## 15. Exit criteria

The visual system is implementation-ready when its foundations, semantics, responsive behaviour, accessibility constraints, component states, and governance are documented sufficiently for consistent implementation. It is not complete merely because a token file exists.

## Red Flags & Anti-Patterns

The following failures are especially relevant to this document's subject: **visual design system and art direction**. Apply these checks alongside the detailed rules above.

| What not to do | Why it is wrong | Correct alternative |
|---|---|---|
| Bypass the documented contract or boundary | The rule exists to protect a concrete correctness, security, maintainability, or operational property; bypassing it reintroduces that failure mode. | Follow the documented contract. If it does not fit, identify the conflict, document evidence, and propose a narrowly scoped change to the rule. |
| Copy an example without checking the current project context | Examples can be version-specific or depend on assumptions that do not hold in this repository. | Inspect the project profile, current implementation, dependency versions, and relevant tests before adapting an example. |
| Silence a warning or failure without fixing its cause | Suppression hides evidence and makes future regressions harder to diagnose. | Fix the root cause; if suppression is unavoidable, keep it narrow, explain it, and obtain the required review. |
| Add abstraction, configuration, or tooling without a demonstrated need | Unnecessary machinery increases cognitive load and creates additional failure modes. | Prefer the smallest design that satisfies current requirements; introduce reusable machinery only when a real repeated need is demonstrated. |
| Verify only the happy path | Boundary, failure, permission, lifecycle, and recovery defects remain undetected. | Test the relevant success, invalid, denied, empty, partial, failure, retry, and recovery cases for the change. |
| Claim compliance without evidence | A written rule or agent assertion does not prove the implementation follows it. | Provide concrete code inspection, test output, runtime evidence, or review findings appropriate to the claim. |
