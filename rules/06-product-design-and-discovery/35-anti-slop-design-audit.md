# 35 — Anti-Slop Design Audit

## 0. Purpose and standard

This document defines how to audit user interfaces produced or modified with AI assistance. It is intentionally strict.

A UI is not good because it uses Tailwind, shadcn, a component library, rounded corners, gradients, icons, animations, or a popular font. Those are materials, not design judgment.

The standard is whether the interface communicates the product's purpose, helps the user complete real tasks, presents information in a clear hierarchy, behaves predictably, remains accessible, and feels like one coherent product.

**The rendered interface is the evidence.** Source code review is necessary, but it cannot prove visual quality. A UI audit that never inspects the running screen is incomplete.

The goal is not to make every product minimalist, monochrome, or visually unusual. The goal is to avoid generic, arbitrary, decorative, inconsistent, and unconsidered design.

## 1. What "AI design slop" looks like

Common symptoms:

- Every page is a hero section followed by three cards.
- Every metric is presented in a separate rounded rectangle.
- The same dashboard layout is repeated regardless of the user's task.
- Purple/blue gradients are used as a substitute for brand identity.
- Huge headings consume space without helping users understand the page.
- Every button is a pill, every surface is a card, and every card has a shadow.
- Random icon tiles decorate otherwise ordinary labels.
- The UI uses arbitrary spacing, font sizes, colors, and radii.
- Charts are added because dashboards are expected to have charts.
- Tables are replaced with cards even when users need comparison and scanning.
- Empty states contain cheerful filler copy instead of useful next steps.
- Forms use placeholder text instead of persistent labels.
- Mobile layouts simply stack desktop cards vertically.
- Loading skeletons do not resemble the final content.
- Motion is used to make a static screen feel "premium" without improving feedback.
- Components look polished individually but do not form a consistent product.
- The interface looks impressive in a screenshot but is awkward to use.

A visually attractive but confusing interface is not good design. A functional but unfinished interface is not good design either.

## 2. Audit modes

### Mode A — Screen audit
Inspect one screen and all important states.

### Mode B — Flow audit
Inspect a complete user journey across screens, dialogs, navigation, and feedback.

### Mode C — Design-system audit
Inspect tokens, primitives, component variants, typography, spacing, themes, and usage consistency.

### Mode D — Responsive audit
Inspect the same experience across representative viewport widths and input methods.

### Mode E — Repository visual audit
Sample key product surfaces and identify system-wide inconsistencies. State the sampled coverage; do not claim every screen was reviewed.

## 3. Evidence required before judgment

Before raising findings:

- Identify the product, user role, primary task, and screen purpose.
- Read the existing design-system and UI rules.
- Inspect existing pages and components before proposing a new visual direction.
- Identify the actual design tokens, fonts, component library, and icon set.
- Run the application or use an equivalent faithful preview.
- Inspect the screen at representative desktop, tablet, and mobile widths where applicable.
- Inspect real content, not only idealized placeholder data.
- Inspect loading, empty, populated, error, disabled, pending, success, and validation states as relevant.
- Exercise keyboard navigation and at least the primary interaction path.
- Check the interface in all supported themes.
- Compare related screens for consistency.
- Use screenshots or direct rendered inspection as evidence.

If the UI cannot be run, say so. A source-only review may identify structural and accessibility risks, but it cannot certify visual quality.

## 4. Severity model

| Severity | Meaning | Expected response |
|---|---|---|
| Critical | User cannot complete a core task; severe accessibility barrier; destructive or misleading interaction; major data/security exposure | Block completion |
| High | Major hierarchy, responsive, usability, accessibility, or interaction defect that affects common workflows | Fix before completion |
| Medium | Noticeable inconsistency, friction, density, visual hierarchy, or state defect | Fix when in scope |
| Low | Minor polish issue with limited task impact | Fix if cheap and directly relevant |
| Taste note | Subjective preference without a demonstrated usability or product-quality consequence | Do not report as a defect |

Aesthetic preference is not a severity. Explain the user impact.

## 5. Design audit dimensions

### 5.1 Product intent and task fit

Ask:
- What is the primary task on this screen?
- Who is using it and what do they know?
- What decision or action should be easiest?
- What information is essential vs supporting?
- Does the UI reflect the user's workflow or a generic template?
- Are the labels and terminology aligned with the product domain?
- Is the primary action obvious without being visually noisy?

Red flags:
- A page title that says "Dashboard" but does not orient the user.
- A generic welcome banner taking priority over the user's work.
- A dashboard with metrics that do not support a decision.
- A workflow split into many steps without a reason.
- A decorative marketing hero inside an operational application.
- A "Get started" callout shown to experienced users who have already completed setup.

Correct alternative: design around the actual task, role, and information hierarchy. Remove elements that do not help the user understand or act.

### 5.2 Information architecture

Audit:
- grouping and ordering;
- navigation labels;
- page hierarchy;
- content relationships;
- progressive disclosure;
- consistency of terminology;
- orientation and wayfinding;
- sensible defaults.

Red flags:
- Navigation grouped by internal code modules instead of user mental models.
- Multiple navigation items that mean nearly the same thing.
- Important actions hidden in overflow menus without a reason.
- Repeated page headings and breadcrumbs that consume space without adding orientation.
- Settings mixed into primary task navigation.
- A complex screen with no meaningful grouping.

Correct alternative: group by user goals and domain concepts. Make the next step predictable. Keep primary navigation stable and concise.

### 5.3 Visual hierarchy

A screen should make clear:
1. where the user is;
2. what matters most;
3. what information supports the task;
4. what action is available;
5. what changed after an action.

Audit:
- heading levels;
- size and weight contrast;
- spacing and grouping;
- alignment;
- contrast;
- action prominence;
- density;
- scan paths.

Red flags:
- Every element is bold or high contrast.
- Every section is visually isolated in a card.
- The primary action competes with several secondary buttons.
- Labels, values, metadata, and helper text all have similar visual weight.
- Oversized titles push useful content below the fold.
- Decorative badges draw more attention than the actual status or value.

Correct alternative: use a small number of deliberate hierarchy levels. Emphasize only information that deserves attention.

### 5.4 Layout and composition

Audit:
- alignment to a consistent grid;
- content width;
- column proportions;
- vertical rhythm;
- whitespace;
- relationship between controls and content;
- density appropriate to the task;
- consistency across related screens.

Red flags:
- Random max-widths and margins across pages.
- Content stretched across ultrawide screens with unreadable line lengths.
- Huge blank regions with no intentional purpose.
- Dense forms placed in narrow cards.
- Tables squeezed into card layouts.
- A grid of identical cards where a list, table, timeline, or plain text grouping would be clearer.
- Nested cards (card inside card inside card).
- Every section separated by a border and shadow.

Correct alternative: choose a layout based on the content's structure. Use whitespace to group and separate; do not turn every group into a container.

### 5.5 Card discipline

Cards are not a default layout primitive for everything.

Use a card when content is a genuinely distinct unit that benefits from containment, independent action, or comparison.

Avoid a card when:
- it contains only a heading and one line;
- it wraps a single input;
- it is a table row disguised as a tile;
- it repeats the page background with a border and shadow;
- the entire page becomes a grid of indistinguishable boxes;
- a divider or spacing would communicate grouping more cleanly.

Red flags:
- Card overload.
- Multiple nested card layers.
- Different radii and shadows for visually identical card roles.
- Cards used to make a sparse screen appear substantial.
- Each statistic placed in a separate card without a decision-making reason.

Correct alternative: use plain layout, section headings, dividers, lists, tables, or a single coherent surface. Reserve cards for distinct content groups.

### 5.6 Typography

Audit:
- font family and fallback behavior;
- scale and hierarchy;
- line height;
- weight;
- letter spacing;
- line length;
- readability at zoom;
- tabular number alignment where useful;
- consistent treatment of labels, metadata, headings, and body copy.

Red flags:
- Too many font sizes and weights.
- Tiny low-contrast helper text.
- Uppercase tracking used for ordinary content.
- Long paragraphs in narrow columns.
- Huge display typography in operational screens.
- Different fonts introduced without a product reason.
- Placeholder text lighter than accessible contrast.
- Numeric values that jump because tabular figures are not considered in dense metrics or tables.

Correct alternative: define a compact type scale with semantic roles. Choose type based on reading conditions and information importance, not novelty.

### 5.7 Spacing and geometry

Audit:
- consistent spacing scale;
- control heights;
- alignment of labels and fields;
- button padding;
- table row density;
- radius consistency;
- border thickness;
- icon size and optical alignment.

Red flags:
- One-off values everywhere.
- Controls that are nearly but not exactly aligned.
- Buttons with inconsistent heights in one action group.
- Arbitrary rounded corners on every surface.
- A mixture of sharp, pill, and rounded controls without semantic reason.
- Large gaps in some sections and cramped gaps in others.
- Icon boxes that are larger than the information they communicate.

Correct alternative: use a deliberate spacing and geometry scale. Allow exceptions only when the content or interaction requires them.

### 5.8 Color and semantic meaning

Audit:
- brand identity;
- semantic color roles;
- contrast in every theme;
- status meaning;
- destructive vs safe actions;
- neutral surfaces;
- color-blind-safe communication;
- consistency of interactive states.

Red flags:
- Random gradients.
- Multiple unrelated accent colors.
- Color used only for decoration.
- Red/green as the only status signal.
- Every metric assigned a different color.
- Bright colors used on low-priority content.
- Dark mode created by inverting colors mechanically.
- Buttons that change color arbitrarily across screens.
- Status badges whose colors have no consistent meaning.

Correct alternative: define semantic tokens (foreground, surface, border, muted, primary, destructive, success, warning, info, focus) and use them consistently. Color must not be the only carrier of meaning.

### 5.9 Design tokens and system consistency

Audit:
- semantic token use;
- primitive vs semantic token separation;
- theme behavior;
- component variants;
- token naming;
- spacing and typography consistency;
- platform-specific adaptations;
- token ownership and documentation.

Red flags:
- Arbitrary Tailwind values scattered through every screen.
- A "design system" that is just a pile of CSS variables.
- Components exposing dozens of visual props.
- Multiple competing button implementations.
- One-off colors hard-coded into page components.
- Tokens that are unused or duplicate each other.
- A shared component that embeds product-specific business policy.
- A component library that prevents a screen from expressing a legitimate task-specific layout.

Correct alternative: keep primitives data-agnostic, use semantic tokens, centralize repeated visual decisions, and allow page-level composition to own task-specific layout.

### 5.10 Component and interaction quality

Audit:
- clear component responsibilities;
- consistent interaction contracts;
- keyboard behavior;
- focus management;
- disabled and pending behavior;
- click/tap target size;
- hover/focus/pressed states;
- dialogs, menus, popovers, and tooltips;
- error feedback;
- destructive action confirmation.

Red flags:
- A whole card is clickable but has nested buttons with ambiguous behavior.
- Click handlers attached to non-interactive elements.
- Hover-only affordances.
- Disabled controls with no explanation when the reason is not obvious.
- Buttons that can be double-submitted.
- Dialogs that lose focus or cannot be dismissed by keyboard.
- Tooltips used for essential instructions.
- Destructive actions with no clear label or consequence.
- Loading indicators that do not prevent duplicate submissions.

Correct alternative: use semantic controls, explicit state transitions, accessible focus behavior, and clear feedback. Make the action and its consequence understandable.

### 5.11 Forms and data entry

Audit:
- labels;
- required/optional indication;
- field grouping;
- input type and constraints;
- validation timing;
- inline error placement;
- error recovery;
- keyboard and autofill behavior;
- submission state;
- success confirmation.

Red flags:
- Placeholder-only labels.
- Validation errors shown only after submission when earlier feedback would prevent predictable mistakes.
- All fields marked required without checking the contract.
- Generic "Something went wrong" messages for correctable input errors.
- Errors detached from their fields.
- Form values cleared after a recoverable server error.
- Save buttons that remain enabled during duplicate submissions.
- A single giant form with no meaningful sections.
- Unclear date, currency, timezone, or unit formats.

Correct alternative: label every field persistently, validate at useful moments, preserve user input, describe how to fix errors, and make submission state explicit.

### 5.12 Tables, lists, and data-dense screens

Operational products need efficient scanning and comparison.

Audit:
- column priority and order;
- alignment of numbers and dates;
- row density;
- sorting/filtering affordances;
- pagination;
- sticky headers where useful;
- bulk actions;
- empty states;
- responsive overflow;
- keyboard navigation;
- selection clarity.

Red flags:
- Replacing a useful desktop table with a stack of oversized cards.
- Every cell padded like a marketing tile.
- Important values hidden behind menus.
- Sort icons without clear active state.
- Filters that reset unexpectedly.
- No indication of applied filters or result count.
- Actions repeated in every row when a contextual menu or selection toolbar is better.
- Numeric columns left-aligned inconsistently.
- Horizontal scrolling with no visual indication or usable alternative.
- Pagination that loses current filters.

Correct alternative: choose table, list, grid, or cards based on the task. Preserve comparison, scanning, and efficient keyboard/mouse interaction.

### 5.13 Dashboards and analytics

A dashboard is not a random collection of KPI cards and charts.

For each metric or visualization ask:
- What decision does this support?
- What is the time range?
- What is the unit?
- What is the comparison baseline?
- What does a positive or negative change mean?
- What action can the user take?
- Is the data fresh?
- What does missing or partial data mean?

Red flags:
- Decorative charts with no interpretation.
- Unlabeled axes or units.
- Percentages without a denominator or time window.
- A metric card with a large number and no context.
- Red/green trend indicators without meaningful semantics.
- Multiple charts showing the same information.
- Arbitrary chart types chosen for visual variety.
- No loading, empty, stale, or error state.
- Fake data presented as real.
- A dashboard that prioritizes what looks impressive over what the user needs.

Correct alternative: show fewer, more useful metrics. Label time range, unit, baseline, and freshness. Use the simplest chart that reveals the pattern.

### 5.14 Navigation and application shell

Audit:
- information architecture;
- active location;
- collapsed/expanded state;
- responsive navigation;
- keyboard access;
- breadcrumbs where useful;
- page title consistency;
- persistence of shell state;
- tenant/workspace/location context where applicable.

Red flags:
- A sidebar with dozens of equally prominent links.
- Active item state too subtle to notice.
- Icons without labels for unfamiliar destinations.
- Different sidebar widths and header heights across pages.
- Mobile navigation that merely shrinks the desktop sidebar.
- Workspace/tenant context hidden when it affects the data being viewed.
- Breadcrumbs that repeat the navigation tree without helping orientation.

Correct alternative: prioritize destinations by user task, make current context visible, and adapt navigation to the device rather than simply compressing it.

### 5.15 Responsive design

Responsive design is not "add `flex-col` below a breakpoint".

Inspect:
- narrow phones;
- larger phones;
- tablet widths;
- common laptop widths;
- wide desktop;
- browser zoom;
- long translated content where relevant.

Audit:
- content reflow;
- navigation transformation;
- table behavior;
- button and control wrapping;
- text truncation;
- modal sizing;
- sticky elements;
- touch targets;
- safe areas on mobile;
- keyboard visibility on mobile;
- landscape orientation where relevant.

Red flags:
- Horizontal page overflow.
- Fixed widths that clip content.
- Buttons pushed off-screen.
- Tables made unreadable by shrinking columns.
- Dialogs taller than the viewport with no scroll.
- Sticky headers covering focused controls.
- Text clipped instead of wrapping or providing a deliberate overflow strategy.
- Mobile screens with desktop-level density and tiny targets.
- A responsive breakpoint that creates an awkward intermediate layout.

Correct alternative: preserve task completion and content priority at each width. Recompose the layout when necessary; do not only scale it down.

### 5.16 Accessibility

Accessibility is product quality, not optional polish.

Audit:
- semantic HTML/native controls;
- accessible names;
- heading order;
- keyboard-only completion;
- focus visibility and order;
- dialog focus trap and restoration;
- screen-reader announcements;
- color contrast;
- non-color status cues;
- reduced motion;
- text scaling/zoom;
- touch target size;
- form labels and errors;
- accessible tables and charts.

Red flags:
- Clickable `div` or `span` instead of a semantic control.
- Icon-only buttons with no accessible name.
- Focus outline removed.
- Focus order different from visual order.
- Color-only status.
- Auto-playing or essential motion with no reduced-motion behavior.
- Modal that allows focus behind it.
- Error messages not associated with fields.
- Tiny controls that are difficult to activate.
- A chart with no text summary or data alternative.

Correct alternative: use native semantics first, test keyboard operation, provide names and descriptions, preserve visible focus, and expose equivalent information without relying on color or motion.

### 5.17 Motion and micro-interactions

Motion should explain state change, spatial relationships, or interaction feedback.

Red flags:
- Animations added to every element.
- Large entrance animations on operational pages.
- Delayed content that blocks task completion.
- Bouncy easing on serious business workflows.
- Motion that runs on every render.
- Loading animations that imply progress when no progress is known.
- No reduced-motion handling.

Correct alternative: use short, restrained, purposeful motion. Prefer immediate feedback. Respect reduced-motion settings.

### 5.18 Content and microcopy

Audit:
- labels and action verbs;
- concise instructions;
- error clarity;
- status wording;
- empty-state guidance;
- confirmation language;
- terminology consistency;
- localization and date/number formats.

Red flags:
- Generic AI copy ("Unlock your potential", "Seamless experience", "Take your workflow to the next level").
- Repeated "Welcome back" banners.
- Button labels such as "Submit" when the action can be named.
- Empty states with jokes instead of next steps.
- Vague errors with no recovery instruction.
- Inconsistent names for the same domain object.
- Fake urgency or misleading success copy.

Correct alternative: use the user's vocabulary, describe the action and outcome, and tell users how to recover from errors.

### 5.19 Visual identity and originality

A design should feel intentional and appropriate to its product, not like a generic template.

Audit:
- product identity;
- visual language;
- reference quality;
- distinctive but restrained choices;
- consistency across surfaces;
- suitability for the audience and task.

Red flags:
- Purple-to-blue gradients by default.
- Generic glassmorphism without product rationale.
- The same three-column card grid on every page.
- Random decorative blobs, sparkles, and oversized icon tiles.
- A font chosen because it is trendy rather than readable and appropriate.
- Fake brand marks or fabricated partner logos.
- Copying a reference site's exact identity without permission.
- Inconsistent visual style between marketing, app, and mobile surfaces.

Correct alternative: derive the visual language from product positioning, user needs, existing brand assets, and the information being presented. Distinctiveness comes from coherent choices, not decoration.

### 5.20 Native mobile and Expo-specific experience

For Expo / React Native, additionally audit:
- platform conventions on iOS and Android;
- safe areas and system bars;
- keyboard avoidance;
- back navigation;
- gestures;
- native pickers and permissions;
- touch target sizes;
- dynamic type and font scaling;
- offline/network states;
- app lifecycle;
- loading and refresh behavior;
- platform-specific component behavior.

Red flags:
- A web layout copied directly into React Native.
- Tiny web-style hover controls.
- Custom controls replacing native platform patterns without user benefit.
- Keyboard covering the active field or submit action.
- Android back behavior inconsistent with navigation state.
- Safe-area content under system UI.
- Permission prompts shown without context.
- Network failures that leave the screen in a permanent spinner.

Correct alternative: share product language and design tokens where useful, but respect each platform's interaction conventions and runtime constraints.

## 6. The screenshot and viewport review protocol

For a meaningful UI change:

1. Start the actual app or preview using the repository's documented command.
2. Use representative, realistic data.
3. Capture the default viewport.
4. Capture at least one narrow mobile viewport for responsive web, or the relevant simulator/device for Expo.
5. Capture additional states that materially change layout.
6. Inspect alignment, hierarchy, clipping, density, and control behavior.
7. Exercise keyboard navigation for the primary flow.
8. Check dark/light themes if both are supported.
9. Fix defects and capture again.
10. Report the viewports and states actually inspected.

Do not claim visual QA based on a generated mockup, a source diff, or a screenshot of a different branch.

## 7. Design quality scoring rubric

Score each dimension from 0 to 4. Use "N/A" only with a reason.

| Score | Meaning |
|---|---|
| 0 | Broken, absent, or actively misleading |
| 1 | Weak; obvious friction or inconsistency |
| 2 | Adequate; usable but has material polish or hierarchy problems |
| 3 | Strong; deliberate, consistent, and task-appropriate |
| 4 | Excellent; coherent, refined, accessible, and highly effective |

Dimensions:
- Product/task fit
- Information architecture
- Visual hierarchy
- Layout and spacing
- Typography
- Color and semantics
- Component consistency
- Interaction feedback
- Forms and validation
- Data density and tables
- Responsive behavior
- Accessibility
- Content and microcopy
- Theme consistency
- Platform fit

A score is not a substitute for findings. A screen with one critical task blocker cannot pass because its average is high.

Suggested disposition:
- **Block:** Any critical finding, or a core task cannot be completed.
- **Needs rework:** Any high finding, or repeated medium issues create a poor overall experience.
- **Acceptable:** No critical/high findings; medium findings are documented and proportionate.
- **Polished:** No material usability/accessibility defects; the visual system is coherent across states and viewports.

## 8. Remediation rules

When asked to fix design slop:

1. Identify the product task and user role.
2. Inspect the existing design system and related screens.
3. List the highest-impact issues first.
4. Propose a coherent direction before changing many components.
5. Preserve existing brand identity and working behavior.
6. Fix hierarchy and layout before decorative details.
7. Fix responsive and accessibility defects, not just desktop aesthetics.
8. Use existing tokens and components unless they are the cause of the problem.
9. Avoid unrelated redesign.
10. Re-run the screenshot review after the final change.

Do not:
- change colors randomly to make a screen look different;
- add gradients, shadows, glass effects, or animation to manufacture polish;
- replace a useful table with cards because cards look modern;
- add charts or metrics without a user decision they support;
- redesign the whole application to fix one screen;
- use arbitrary Tailwind values instead of the established token system;
- treat a screenshot generated by an image model as a working implementation;
- claim visual success without inspecting the actual rendered result.

## 9. Audit report template

```markdown
# Anti-Slop Design Audit

## Scope
- Product / role:
- Screen or flow:
- Audit mode:
- Build / branch inspected:
- Viewports:
- Themes:
- States inspected:
- Keyboard / assistive checks:
- Not inspected:

## Executive assessment
- Overall: polished | acceptable | needs rework | blocked
- Core task completion:
- Critical findings:
- High findings:
- Medium findings:
- Low findings:

## Findings
### [DESIGN-001] [SEVERITY] Short title
- Screenshot / location:
- Observed behavior:
- User impact:
- Why the current design fails:
- Recommended correction:
- Verification needed:

## Scorecard
| Dimension | Score (0–4) | Evidence / note |
|---|---:|---|

## Positive decisions to preserve
- Specific, evidence-based observations.

## Remediation order
1. Core task / accessibility blockers
2. Hierarchy and information architecture
3. Responsive and interaction defects
4. System consistency
5. Cosmetic polish

## Verification
- Viewports inspected:
- States inspected:
- Themes inspected:
- Keyboard / accessibility checks:
- Screenshots captured:
- Not verified:
```

## UX-first usability audit companion

Apply `51-ux-first-interface-design-and-usability.md` as a mandatory companion when auditing meaningful user-facing flows. In addition to visual quality, explicitly assess:

- user task clarity and success condition;
- cognitive load, recognition versus recall, and decision count;
- semantic grouping, hierarchy, and progressive disclosure;
- control affordances, hit targets, and selected/expanded/disabled states;
- primary/secondary/destructive action hierarchy;
- feedback, error prevention, reversibility, and recovery;
- mobile task composition, keyboard behavior, and assistive technology;
- realistic empty, loading, error, success, and no-results states.

A screen can pass a visual polish review and still fail usability. Record usability defects separately from visual defects when their root causes differ. Do not score an interface highly merely because it resembles a polished reference image.

## 10. Red Flags & Anti-Patterns

| Red flag | Why it is wrong | Correct alternative |
|---|---|---|
| Card for every piece of content | Creates visual noise and weakens grouping | Use hierarchy, spacing, lists, tables, and selective surfaces |
| Gradient as default brand identity | Decoration substitutes for product identity | Use a deliberate semantic palette and restrained accent |
| Every element is rounded and shadowed | Removes hierarchy between surfaces | Use a consistent, limited elevation and radius system |
| Huge title with little information | Consumes the most valuable screen space | Use a title sized to the task and give content priority |
| Three KPI cards on every dashboard | Template-driven rather than decision-driven | Show metrics that support actual user decisions |
| Random chart types | Visual variety does not equal insight | Choose the simplest visualization for the question |
| Placeholder-only form labels | Labels disappear during input and harm accessibility | Use persistent labels and optional helper text |
| Hover-only controls | Touch and keyboard users cannot discover them | Provide visible and focusable affordances |
| Icon-only buttons without accessible names | Screen-reader users cannot identify actions | Add accessible labels and tooltips where useful |
| Mobile is desktop stacked vertically | Ignores task priority, touch, and narrow space | Recompose the screen for mobile workflows |
| Table converted to cards without a task reason | Makes comparison and scanning slower | Preserve a table or design a deliberate mobile alternative |
| Nested cards and excessive borders | Adds containers without adding meaning | Use one surface, spacing, and section structure |
| Color-only status indicators | Excludes users and creates ambiguous meaning | Combine semantic color with text/icon/shape |
| Motion on every component | Distracts and delays task completion | Animate only meaningful state transitions |
| Generic AI microcopy | Sounds polished but communicates little | Use specific domain language and actionable wording |
| Fake data or decorative metrics | Misleads users and reviewers | Label sample data or use realistic fixtures with clear context |
| Design system ignored for a one-off screen | Creates drift and inconsistent interaction | Extend tokens/components deliberately or document the exception |
| Design system followed mechanically | Can force poor composition when the system lacks a needed pattern | Improve the system through a reviewed, reusable change |
| Screenshot-only approval | Misses keyboard, state, responsive, and runtime defects | Inspect real interactions and representative states |
| Source-only visual approval | JSX cannot prove actual visual output | Inspect the running UI at real viewport sizes |

## 11. Exit criteria

A design audit is complete only when:
- the primary task and user role are understood;
- actual rendered UI was inspected, or the limitation is clearly stated;
- viewports and states are listed;
- findings connect visual or interaction evidence to user impact;
- objective defects are separated from taste notes;
- critical/high issues are identified;
- the recommended corrections are concrete;
- the audit does not claim broader coverage than performed.


## 12. Strict project design-rule compliance gate

Before approving a UI change, read the strict default design rules in `../02-platforms-and-technical-stack/07-ui-system.md`. These are project defaults, not optional aesthetic suggestions.

For every changed screen, explicitly check:
- gradients and glow are absent unless a documented exception exists;
- decorative icon tiles are absent;
- labels and headings use sentence case;
- all-caps and decorative eyebrow labels are absent;
- cards are not nested;
- pills are used only for meaningful status/category/filter/action semantics;
- typography uses regular/medium weights unless a documented exception exists;
- ordinary content surfaces do not use shadows;
- motion is below 300ms by default and has no bounce;
- semantic tokens are used instead of scattered raw hex values;
- the 390px viewport, dark mode, and keyboard path have been inspected.

A violation is a finding even if the screen looks fashionable. The audit must still explain the concrete consistency, usability, accessibility, or maintainability consequence. Do not invent exceptions after the implementation; require the documented exception before approving it.


## Semantic content structure and discoverability

For public web pages, read `44-seo-content-and-search-optimization.md`. During the rendered-page audit, verify that the visual hierarchy corresponds to meaningful document structure: a clear page subject, correctly nested headings, semantic landmarks, descriptive links, accessible image alternatives and content that is available without fragile client-only interactions. Do not use heading tags only to obtain a font size, hide important content from mobile users, or make decorative text appear as a heading. SEO is not a reason to compromise accessibility, privacy or the design system.


## Product identity and anti-template gate

For new products, major redesigns, and substantial dashboard work, also apply `46-visual-art-direction-and-product-identity.md`. For shared visual foundations, apply `47-visual-design-system-and-art-direction.md`. For interaction and motion changes, apply `48-interaction-motion-and-microinteractions.md`.

Do not award a passing score merely because the interface is clean, aligned, responsive, or consistent. Assess whether the visual decisions are appropriate to the product and its users. Specifically inspect: visual thesis, identity pillars, domain-specific information architecture, layout rationale, page composition variety, data relevance, and whether the result could be mistaken for an unmodified SaaS starter template.

### Dashboard template challenge

A left sidebar + generic top bar + four KPI cards + large chart + recent activity table is not a neutral default. It is a specific composition and must be justified against the actual user jobs. Ask what the user monitors, what decisions they make, which exceptions need attention, and which domain relationships matter. Consider queue-first, table-first, master-detail, split-pane, timeline, contextual navigation, or editorial overview patterns when they better support the work. Do not choose an unconventional layout merely to appear original.

A design fails this gate when its only differentiators are logo, accent colour, and copy while its information architecture and visual hierarchy remain a generic template without product-specific rationale.

## Red Flags & Anti-Patterns

The following failures are especially relevant to this document's subject: **anti slop design audit**. Apply these checks alongside the detailed rules above.

| What not to do | Why it is wrong | Correct alternative |
|---|---|---|
| Bypass the documented contract or boundary | The rule exists to protect a concrete correctness, security, maintainability, or operational property; bypassing it reintroduces that failure mode. | Follow the documented contract. If it does not fit, identify the conflict, document evidence, and propose a narrowly scoped change to the rule. |
| Copy an example without checking the current project context | Examples can be version-specific or depend on assumptions that do not hold in this repository. | Inspect the project profile, current implementation, dependency versions, and relevant tests before adapting an example. |
| Silence a warning or failure without fixing its cause | Suppression hides evidence and makes future regressions harder to diagnose. | Fix the root cause; if suppression is unavoidable, keep it narrow, explain it, and obtain the required review. |
| Add abstraction, configuration, or tooling without a demonstrated need | Unnecessary machinery increases cognitive load and creates additional failure modes. | Prefer the smallest design that satisfies current requirements; introduce reusable machinery only when a real repeated need is demonstrated. |
| Verify only the happy path | Boundary, failure, permission, lifecycle, and recovery defects remain undetected. | Test the relevant success, invalid, denied, empty, partial, failure, retry, and recovery cases for the change. |
| Claim compliance without evidence | A written rule or agent assertion does not prove the implementation follows it. | Provide concrete code inspection, test output, runtime evidence, or review findings appropriate to the claim. |
