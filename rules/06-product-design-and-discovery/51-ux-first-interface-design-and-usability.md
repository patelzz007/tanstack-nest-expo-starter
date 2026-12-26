# 51 — UX-First Interface Design & Usability Engineering

> **Core rule:** Do not merely make the interface look better. Make the user's task easier to understand, complete, recover from, and trust.

## 0. Purpose and authority

This rule makes usability a first-class engineering requirement. It complements, rather than replaces:

- `38-design-rules.md` — concise visual and interaction defaults.
- `46-visual-art-direction-and-product-identity.md` — product identity, domain understanding, and visual direction.
- `47-visual-design-system-and-art-direction.md` — visual foundations, tokens, composition, and responsive systems.
- `48-interaction-motion-and-microinteractions.md` — interaction contracts, feedback, motion, and lifecycle.
- `35-anti-slop-design-audit.md` — evidence-based design review and acceptance.
- `../02-platforms-and-technical-stack/07-ui-system.md` — reusable UI primitives and implementation standards.

When these documents appear to conflict, preserve accessibility, user comprehension, task completion, and explicit product requirements. Do not treat a screenshot or visual reference as authority to copy a pattern that is unsuitable for the actual workflow.

## 1. The UX-first mindset

Claude MUST evaluate every meaningful interface decision through these questions, in order:

1. **User and context:** Who is using this, in what situation, with what knowledge, device, constraints, and urgency?
2. **Job to be done:** What is the user trying to accomplish—not merely what screen are we building?
3. **Information:** What must be understood before the user can act? What can be deferred?
4. **Decision effort:** How many choices must the user make, remember, compare, or interpret?
5. **Action clarity:** Is the next useful action obvious, understandable, and appropriately reversible?
6. **Feedback:** Can the user tell what happened, what is selected, what is pending, and what remains?
7. **Recovery:** Can the user correct mistakes, undo reversible choices, and recover from errors without starting over?
8. **Verification:** What evidence will demonstrate that the experience is easier and still correct?

A visually polished screen that increases task time, hides state, introduces ambiguity, or makes recovery harder is a UX regression.

## 2. Start with the task, not the component

Before designing or changing a screen, identify:

- the primary user and any materially different secondary users;
- the primary task and its successful end state;
- the user's likely starting point and expected next step;
- required inputs, optional inputs, constraints, and dependencies;
- high-frequency versus infrequent actions;
- consequences of mistakes and whether actions are reversible;
- relevant empty, loading, partial, error, permission, and success states;
- device, viewport, input method, accessibility, and environmental constraints.

For a substantial feature, write a compact task-flow outline before choosing components. Include alternate paths and failure/recovery paths, not only the happy path.

Do not assume that a form, table, card grid, wizard, modal, sidebar, or dashboard is the right pattern because it is familiar or available in the component library.

## 3. Reduce cognitive load deliberately

Design to reduce unnecessary memory, interpretation, and decision work.

### 3.1 Make hierarchy do real work

- Put the most important task, information, and next action where users can find them quickly.
- Use typography, spacing, alignment, grouping, and restrained contrast to show relationships.
- Distinguish section headings, field labels, supporting descriptions, metadata, and actions consistently.
- Keep labels close to the controls or content they describe.
- Use section dividers when they clarify boundaries; do not add separators mechanically.
- Do not make every element visually prominent. If everything competes, nothing has hierarchy.

### 3.2 Group by user meaning

- Group controls that contribute to the same decision or task.
- Give each group a clear, plain-language heading.
- Keep related choices spatially close and unrelated groups visually distinct.
- Use consistent alignment and predictable ordering within groups.
- Order choices by user logic, frequency, chronology, or consequence—not by implementation convenience.
- Do not split one conceptual group across unrelated panels or cards without a strong reason.

### 3.3 Prefer recognition over recall

- Keep essential instructions and constraints visible at the point of decision.
- Use clear labels rather than requiring users to remember icon meanings or hidden conventions.
- Preserve entered values and selections when users move between steps or recover from errors, unless there is a security or correctness reason not to.
- Provide examples or helper text when a value's expected format or consequence is not obvious.
- Avoid asking users to repeat information already available and trustworthy in context.

### 3.4 Use progressive disclosure with restraint

- Show the information and controls needed for the current decision.
- Reveal advanced or conditional controls when they become relevant.
- Tell users when a section can expand or collapse; provide a clear state indicator and accessible semantics.
- Do not hide essential constraints, costs, consequences, or frequently needed controls behind disclosure.
- Do not use progressive disclosure merely to make a screen look sparse while increasing taps and memory burden.

## 4. Make controls self-explanatory

Every interactive element must communicate its role, current state, and expected result.

- Use a button for an action, a link for navigation, a checkbox for independent multiple selection, a radio group for one choice among options, and a switch for an immediate on/off setting.
- Use segmented controls only for a small set of mutually exclusive, clearly comparable options.
- Use a select or menu when the option set or space justifies it; do not hide a tiny, high-value choice set behind an unnecessary menu.
- Make the entire intended touch target operable, not just a tiny icon or label fragment.
- Keep labels visible for form controls; placeholders are not labels.
- Use descriptive action text. Prefer “Save changes” over “OK” when the context requires specificity.
- Icons may reinforce a label or aid recognition, but must not replace necessary language. Use familiar metaphors consistently and provide accessible names for icon-only controls.
- Do not invent affordances through hover-only behavior; touch and keyboard users must have equivalent access.

## 5. Selection, filtering, and configuration experiences

Filter and preference interfaces often contain many small decisions. Treat them as decision tools, not as a pile of inputs.

- Separate the primary mode or timeframe from secondary filter groups when they represent different kinds of decisions.
- Use clear group headings and meaningful ordering.
- Use row-level hit targets with enough spacing for touch. The checkbox/radio and its descriptive label should operate as one coherent target.
- Show selected and unselected states with more than a subtle colour shift. Combine shape, icon, border, fill, or checkmark with accessible state semantics.
- Keep option labels and result counts readable; explain what counts represent when ambiguity exists.
- If groups are collapsible, show a useful summary such as selected count or current choice when collapsed.
- Provide an obvious way to clear a group or all filters when clearing is a likely user task. Use precise language such as “Clear all”; avoid ambiguous “Reset” when it is unclear what resets.
- If changes apply immediately, communicate that behavior and update results predictably. If changes are staged, provide a clear Apply/Show results action and define whether closing preserves or discards edits.
- Keep the primary action visible when the workflow benefits from persistent access, especially on small screens; ensure it does not cover content or focus targets.
- If showing a result count, keep it current and avoid promising results before the underlying query has completed.
- Preserve the user's selections when the result set refreshes unless the available data makes a selection invalid; explain any invalidated choice.

The supplied “Before / After” filter example is a useful reference for stronger hierarchy, grouped option rows, clearer selection feedback, contextual section cues, and a distinct primary action. It is not a universal template: do not add icons, collapsible headers, row containers, or a black CTA automatically. Use each pattern only when it improves comprehension, accessibility, or task completion in the actual product.

## 6. Actions and action hierarchy

- Every screen or meaningful section should have a clear primary action when a next action exists.
- Secondary actions must remain discoverable without visually competing with the primary action.
- Destructive actions must be visually and behaviorally distinct, explain their consequence, and use confirmation or undo appropriate to the risk.
- Do not place unrelated actions beside a primary CTA simply because there is room.
- Use sticky/fixed action areas only when they materially help task completion; account for safe areas, keyboard overlap, content obstruction, and scrolling.
- Disable an action only when the reason is understandable and discoverable. Prefer inline explanation over leaving users guessing.
- Prevent duplicate submissions and communicate pending, success, and failure states.

## 7. Forms and data entry

- Ask only for information needed for the task or a clearly explained future purpose.
- Organize fields in the order users naturally know or produce the information.
- Use appropriate input types, autocomplete, input masks, and platform keyboards without making valid input unnecessarily difficult.
- Distinguish required and optional fields clearly; do not mark every field required by default.
- Validate at the right time: avoid noisy premature errors, but do not defer all feedback until after a long form submission.
- Put errors next to the relevant field, describe how to fix them, and preserve valid user input.
- Summarize form-level failures when needed and move focus appropriately for accessibility.
- Break long forms into steps only when the steps represent meaningful stages or reduce complexity; show progress and allow review/backtracking where appropriate.

## 8. Navigation and orientation

- Users should understand where they are, what scope they are working in, and how to return or move forward.
- Keep navigation labels based on user vocabulary and domain concepts, not internal code names.
- Preserve context when moving into detail views and returning to lists.
- Use breadcrumbs, tabs, back actions, or contextual navigation only when they solve a real orientation problem.
- Avoid duplicate navigation mechanisms that compete or lead to different destinations unexpectedly.
- Make active, current, visited, and disabled states distinguishable and accessible.

## 9. Responsive and mobile ergonomics

Responsive design is a change in task composition, not merely a desktop layout squeezed into a narrow viewport.

- Identify the most important mobile task and prioritize it in the narrow layout.
- Reflow or restructure dense groups, tables, navigation, and actions according to the device's interaction model.
- Keep touch targets comfortably operable and sufficiently separated; follow platform accessibility guidance and the project's measured target-size standard.
- Respect safe areas, keyboard appearance, orientation changes, and scroll behavior.
- Do not let sticky controls obscure the last item, validation message, focused input, or system navigation area.
- Keep critical actions reachable without awkward thumb travel where practical.
- Verify narrow screens with realistic content, long labels, large text, and translated strings—not only ideal placeholder data.

## 10. Accessibility is part of usability

- Use semantic HTML/native controls and correct roles, names, values, and state announcements.
- Ensure keyboard access, logical focus order, visible focus, and sensible focus restoration.
- Do not use colour, icon shape, position, or animation as the sole communication channel.
- Support zoom/text scaling and avoid clipping essential content.
- Respect reduced-motion settings and avoid time-limited interactions unless necessary and controllable.
- Ensure contrast, target size, labels, error association, and screen-reader announcements meet the project's accessibility target.
- Test with keyboard and assistive technology for critical workflows; automated checks alone are insufficient.

## 11. Feedback, trust, and recovery

For each interactive workflow, deliberately design:

- initial and default state;
- hover, focus, pressed, selected, expanded, and disabled states as applicable;
- loading and pending state;
- success confirmation;
- validation and server error states;
- empty and no-results states;
- permission-denied and offline states where relevant;
- cancellation, undo, and recovery behavior.

Feedback must be timely, specific, and proportional. Do not use generic “Something went wrong” messages when the system can safely explain the problem and next step. Never imply that an action succeeded before the server or local operation confirms success.

## 12. UX implementation workflow

For a meaningful UI task, Claude MUST follow this sequence:

1. **Inspect:** Read the relevant rules, project profile, existing components, routes, and current screen/flow. Inspect real UI states where available.
2. **Understand:** State the user, job, context, constraints, and success condition. Ask the user about unresolved product decisions that materially affect the experience.
3. **Map:** Outline the primary flow, alternate paths, error/recovery paths, and important states.
4. **Diagnose:** Identify current usability friction. Separate root causes from visual symptoms.
5. **Design:** Propose the information hierarchy, grouping, control choices, action hierarchy, and responsive behavior. For substantial work, comply with rule 46's direction exploration and identity brief.
6. **Challenge:** Explain why each notable pattern improves a user task. Reject decoration that does not earn its place.
7. **Implement:** Reuse accessible, consistent primitives; keep domain logic out of low-level presentation components.
8. **Inspect:** Review the actual rendered result at realistic viewport sizes and with realistic data. Inspect interaction states, not only the default screenshot.
9. **Test:** Verify keyboard, touch, validation, loading, empty, error, success, and recovery paths relevant to the change.
10. **Audit:** Run rule 35's design audit and resolve high-severity usability findings before declaring completion.

For small UI fixes, scale the process down, but never skip understanding the user impact or checking the changed state.

## 13. UX acceptance criteria

A UI change is not complete until applicable criteria are demonstrated:

- The primary user task and success condition are clear.
- Information is grouped by meaning and ordered by user logic.
- The primary action is obvious when one exists.
- Controls communicate their purpose and state without guesswork.
- The number of visible decisions is appropriate; hidden complexity has not been created unnecessarily.
- Users receive timely feedback and can recover from foreseeable errors.
- Responsive layouts preserve task priority and do not obstruct content or controls.
- Keyboard and assistive-technology behavior is usable for the relevant flow.
- No meaningful regression exists in loading, empty, error, success, and edge states.
- Visual inspection was performed on the actual implementation; do not claim screenshot or accessibility verification that was not performed.

## Red Flags & Anti-Patterns

| Red flag | Why it harms UX | Better approach |
|---|---|---|
| “Make it modern” treated as the requirement | Appearance is not a user outcome | Define the task, friction, and success condition first |
| Adding icons to every section because a reference does | Adds noise and may create false meaning | Use icons only when they improve recognition or scanning |
| Every option rendered as a decorative card | Increases visual weight and fragments related choices | Use aligned rows, spacing, and dividers where appropriate |
| Hiding common controls behind accordions | Adds memory and interaction cost | Keep frequent/important controls visible; disclose only secondary complexity |
| Tiny checkbox or icon hit areas | Makes touch interaction frustrating and error-prone | Make the label and row a coherent accessible target |
| Selected state indicated only by colour | Excludes users and weakens state recognition | Combine semantic state with shape, icon, border, or text |
| Sticky CTA covers content or keyboard focus | Blocks the task it is meant to support | Respect safe areas, scroll padding, and keyboard insets |
| “Clear”, “Reset”, and “Cancel” used interchangeably | Users cannot predict consequences | Name the exact action and scope |
| A visually attractive empty/error state with no recovery | Leaves users stuck | Explain what happened and provide a useful next step |
| Desktop UI simply stacked on mobile | Preserves desktop priorities and interaction assumptions | Recompose around the mobile task and input method |
| A screenshot reference copied pixel-for-pixel | Ignores domain, platform, accessibility, and user context | Extract principles, then design for this product |
| UI accepted from a static screenshot alone | Important interaction and failure states remain untested | Inspect the live implementation and meaningful states |

## 15. Required design review output

For substantial UX work, include a concise review in the implementation report:

- User and primary task.
- Main friction identified.
- Key UX decisions and rationale.
- Important states and recovery behavior covered.
- Responsive/accessibility checks performed.
- Actual visual/interaction verification performed.
- Known limitations and follow-up work.

Do not generate a ceremonial report for trivial copy or spacing changes. Report proportionally and truthfully.
