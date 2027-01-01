# 07 — UI System Standards

## UX-first implementation requirement

Reusable primitives are implementation tools, not a substitute for product and interaction design. Before selecting or composing components, understand the user task, information hierarchy, control semantics, selection/feedback states, responsive behavior, and recovery path. Follow `../06-product-design-and-discovery/51-ux-first-interface-design-and-usability.md` for the mandatory UX decision process and acceptance criteria. A component library default is not automatically a good UX decision.

## Component philosophy

Reusable UI primitives must be: stateless, accessible, composable, themeable, controlled, ref-forwarding where applicable, data-agnostic, responsive, and generic enough to handle use cases you haven't seen yet without needing to be modified.

## Ref forwarding

```tsx
// ❌ DON'T — no ref forwarding means this component can never be focused
// programmatically, can't participate in form libraries that need a ref
// to the underlying input, and can't be the target of a "scroll to first
// error" behavior on a failed form submit
export function Input(props: InputProps) {
  return <input {...props} />;
}

// ✅ DO
export const Input = forwardRef<HTMLInputElement, InputProps>(
  function Input(props: InputProps, ref: ForwardedRef<HTMLInputElement>): ReactElement {
    return <input ref={ref} {...props} />;
  },
);
```

Mandatory for any component wrapping a focusable DOM primitive.

## Event contracts

```tsx
// ❌ DON'T — invented, non-standard event names that every consumer has
// to look up individually instead of already knowing from every other
// input-like component in the codebase
<CustomInput onValueSet={(v) => ...} onFieldTouch={() => ...} />

// ✅ DO — the standard contract every developer already expects
<CustomInput onChange={(e) => ...} onBlur={() => ...} onFocus={() => ...} />
```

Expose standard events where applicable: `onChange`, `onBlur`, `onFocus`, `onKeyDown`. Don't invent custom names unless the interaction genuinely needs a different semantic event that the standard ones can't express.

## Variants

Use CVA (or the repo-approved equivalent). Standard variant axes: `variant`, `size`. Standard state axis covers: `disabled`, `loading`, `error`, `selected`, `invalid`.

```ts
// ❌ DON'T — a boolean prop for every possible visual permutation, which
// doesn't scale and allows nonsensical combinations (isLoading AND isError
// both true at once, with no defined visual precedence)
interface ButtonProps {
  isPrimary?: boolean;
  isSecondary?: boolean;
  isSmall?: boolean;
  isLarge?: boolean;
  isLoading?: boolean;
  isDisabled?: boolean;
  isError?: boolean;
}

// ✅ DO — a small, closed set of variant axes, each with a defined set of values
const buttonVariants = cva('inline-flex items-center justify-center rounded-md font-medium', {
  variants: {
    variant: { primary: 'bg-primary text-primary-foreground', secondary: 'bg-secondary text-secondary-foreground' },
    size: { sm: 'h-8 px-3 text-sm', md: 'h-10 px-4', lg: 'h-12 px-6 text-lg' },
    state: { default: '', loading: 'opacity-70 cursor-wait', disabled: 'opacity-50 cursor-not-allowed', error: 'ring-2 ring-destructive' },
  },
  defaultVariants: { variant: 'primary', size: 'md', state: 'default' },
});
```

Don't create a distinct variant prop for every possible CSS property — that's not what the variant system is for; it's for a curated, intentional set of looks, not arbitrary styling escape hatches.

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
- No native browser or platform date and time pickers. See [Date and time pickers](#date-and-time-pickers).
- No native browser `<select>` menus (or a styled wrapper around one) for choosing among options. Use the design system's accessible select, or a combobox when the list is long or searchable, so choices look, behave and animate like the rest of the interface.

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

### Date and time pickers

Never render a native date or time picker: no `type="date"`, `"time"`, `"datetime-local"`, `"month"` or `"week"` on an input, whether written directly or passed through `Input`, `InputGroupInput` or a config object, and no platform picker on mobile. Each browser draws its own dropdown, which ignores the design tokens and behaves differently everywhere.

| Need | Web (`@repo/ui`) | Mobile (`@repo/ui-native`) |
|---|---|---|
| A day | `DatePicker` | `date-field` |
| Several days or a range | `multi-date-picker`, `date-selector` | `multi-date-field`, `date-range-picker` |
| A time | `TimePicker` with `TimePickerInput` | `time-picker` |
| A day and a time | Two fields, one of each | Two fields, one of each |

Times are 24-hour without seconds unless the task needs otherwise; ask for seconds with `granularity="second"`.

### Interpretation and exceptions

These are strict project defaults, not universal laws of interface design. Do not invent exceptions because a component library ships a gradient or because a generated template includes a shadow. If an exception materially improves usability, accessibility, brand expression, or platform convention, document:
1. the exact component/screen and rule being overridden;
2. the user or product need the exception serves;
3. why the existing token/component cannot meet that need;
4. how consistency is preserved;
5. who approved the exception.

An exception is local and explicit. It does not authorize the agent to generalize the exception to other screens.

## Do's — component and UI ownership

- **DO** keep feature-specific UI in the owning feature.
- **DO** keep low-level UI primitives data-agnostic and driven by props/callbacks.
- **DO** extract to `@repo/ui` (web) or `@repo/ui-native` only when reuse, ownership and runtime compatibility are real.
- **DO** share design tokens where platform-neutral semantics are stable, while preserving native/web component differences.
- **DO** use accessible semantic primitives, visible focus, keyboard support and clear interaction states.
- **DO** follow `60-frontend-architecture-and-folder-structure.md` for feature, app-shared and package ownership.

## Don'ts — component and UI ownership

- **DON'T** put feature-specific forms, tables or business workflows in a generic UI package.
- **DON'T** make a primitive know about API endpoints, Prisma types, permissions or product-specific entities.
- **DON'T** force DOM and React Native components into one implementation when platform behaviour differs.
- **DON'T** promote a component to a shared package based only on hypothetical future reuse.
- **DON'T** create multiple component abstractions that only rename or wrap an existing primitive without adding value.
- **DON'T** create global component dumping grounds that mix unrelated feature components.

## Red Flags & Anti-Patterns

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

## Design tokens

```css
/* ✅ DO — semantic tokens, mapped through the theme, consumed via Tailwind utilities */
:root { --background: 0 0% 100%; --primary: 240 5.9% 10%; --destructive: 0 84.2% 60.2%; }
.dark { --background: 240 10% 3.9%; --primary: 0 0% 98%; }
```

```tsx
// ❌ DON'T — hardcoded values scattered across components; a rebrand or
// theme tweak means grep-and-replace across the entire codebase, and it's
// easy to miss one, leaving an inconsistent UI
<div className="bg-[#1a1a1a] text-[14px] border-[#333]">

// ✅ DO — everything routes through tokens; changing the token changes
// every consumer at once
<div className="bg-background text-sm border-border">
```

## shadcn

The web kit's interactive primitives are **Base UI** (`@base-ui/react`) — only Base UI. Never add Radix UI (`@radix-ui/*`, `radix-ui`) or a package that bundles it. When pulling a shadcn or ReUI component, take its Base UI variant (shadcn's `base-*` styles); if a component exists only for Radix, port it to the matching Base UI part instead of installing Radix. Check with `pnpm why -r @radix-ui/react-primitive`.

shadcn components are starting points, not permission to skip architecture. Generated code gets reviewed and adapted to this doc's conventions (tokens, CVA, ref forwarding, event contract) before it's treated as done. Don't blindly regenerate a component and overwrite deliberate repository-specific changes — check git diff before running a regeneration command, or you'll silently lose fixes someone made.

## Low-level data rule

```tsx
// ❌ DON'T — "Approve Product" baked into a generic action/table component
function GenericRowAction({ onClick }: { onClick: () => void }) {
  return <button onClick={onClick}>Approve Product</button>; // hardcoded label, useless for anything but products
}

// ✅ DO — label comes from the caller; the same component works for
// "Approve Product," "Cancel Order," "Archive Invoice," or anything else
<ActionButton label={action.label} onClick={action.onClick} />
```

Never hardcode business labels inside generic components.

## Production polish

```text
❌ DON'T ship a component that only renders correctly for the happy path
   — a table with data, on a fast connection, that never errors. That
   covers maybe 60% of what a real user will actually experience.

✅ DO ship, at minimum: a loading state (skeleton/spinner, not a blank
   screen), an empty state, an error state with retry where applicable,
   correct spacing from the token/spacing scale, and correct typography
   scale.
```

## Accessibility checklist

Semantic HTML; keyboard support; visible focus; accessible names; correct labels; ARIA only where actually necessary (don't add `role="button"` to an actual `<button>` — it already has that role); error association (`aria-describedby`); dialog focus handling/trapping; table header semantics; sufficient contrast; reduced-motion awareness.

## Responsive design

Verify every new/changed layout at mobile, tablet, desktop, and wide-desktop widths, using responsive utility classes rather than JS-based breakpoint detection (`useEffect` + `window.innerWidth` reads are slower, cause layout flicker on load, and don't work during SSR).

**One page width.** Every page in an app and the docs site centres its content in the same max width, defined once as a shared token. It does not change when a sidebar opens or closes. Narrower columns are content measures inside the page (a reading column, a single-task card, an error message), never a second page width.

## Compound components and slot patterns

For a component with several related, co-dependent parts (a `Card` with a header/body/footer, a `Tabs` with a list and panels), prefer a compound-component pattern over one giant component with a dozen boolean/config props trying to control every internal section.

```tsx
// ❌ DON'T — a single component with an ever-growing prop surface trying
// to configure every possible internal section
<Card
  title="Order #123"
  showFooter
  footerText="View details"
  footerAlign="right"
  headerIcon={<TruckIcon />}
  bodyPadding="lg"
/>

// ✅ DO — composable parts, each independently simple, combined by the
// caller in whatever arrangement THEY actually need
<Card>
  <Card.Header icon={<TruckIcon />}>Order #123</Card.Header>
  <Card.Body padding="lg">{children}</Card.Body>
  <Card.Footer align="right">View details</Card.Footer>
</Card>
```

This keeps each part's props small and focused, and lets a consumer omit or reorder parts freely — something a single monolithic component with a flag for everything can never really offer.

## Portals — used deliberately, not by default

Modals, tooltips, and dropdowns commonly need to render outside their parent's DOM hierarchy (via a portal) to escape `overflow: hidden`/`z-index` stacking-context issues from an ancestor. Use a portal specifically for that reason — don't reach for one as a default for every floating element without a concrete stacking problem it's solving, since portals add real complexity around focus management and event bubbling that a normally-positioned element doesn't have.

## Animation

```tsx
// ❌ DON'T — an animation with no respect for the user's reduced-motion
// preference, which for some users isn't a mere preference but a real
// accessibility need (vestibular disorders, motion sensitivity)
<div className="animate-bounce">

// ✅ DO — respect prefers-reduced-motion, either via a Tailwind
// variant or a CSS media query, for every non-essential animation
<div className="motion-safe:animate-bounce">
```

Keep animation duration and easing driven by design tokens (`07-ui-system.md`-equivalent — token discipline applies here too), not one-off hardcoded millisecond values scattered per component.

## Loading skeletons

```tsx
// ❌ DON'T — a generic spinner for every loading state regardless of
// what's loading, which gives the user no sense of the shape of what's
// about to appear and causes a jarring layout shift once real content pops in
{isLoading ? <Spinner /> : <OrdersTable rows={data} />}

// ✅ DO — a skeleton shaped like the actual content that's coming,
// which both looks more polished and prevents layout shift
{isLoading ? <OrdersTableSkeleton rows={10} /> : <OrdersTable rows={data} />}
```

A bare spinner is acceptable for a genuinely small, unpredictably-shaped piece of UI (a button's own loading state); for a whole section/page, a skeleton matching the eventual layout is the standard.

Build skeletons from the kit, never from ad-hoc `animate-pulse` divs:

- `Skeleton` — one bone. Share a single sweep animation across bones, so a page of placeholders shimmers as one wave; reduced motion leaves still bones. Its timing comes from a token.
- `SkeletonRegion` — exactly **one** per loading surface: it is the `role="status"` / `aria-busy` live region with the screen-reader announcement (a label hoisted to a module constant), hides the bones from assistive tech, and holds back briefly before fading in so a fast load never flashes.
- Layout-shaped skeleton patterns that mirror real surfaces (page header, stat cards, table, card grid, list, form, detail, chart).

Every route gets a skeleton shaped like it, and every query-pending state inside a view renders a shaped skeleton, not "Loading…" text.

## Toast/notification patterns

```tsx
// ❌ DON'T — trigger a toast directly from deep inside a dumb/presentational
// component, which means that component now has a side effect and an
// opinion about global UI state, breaking the smart/dumb boundary
// (05-...) just as much as fetching its own data would
function SaveButton({ onSave }: Props) {
  const handleClick = async () => {
    await onSave();
    toast.success('Saved!'); // a presentational button now owns global notification state
  };
}

// ✅ DO — the smart component (or the mutation's onSuccess callback)
// triggers the toast; the button just reports that it was clicked
function SaveButton({ onClick }: Props) {
  return <Button onClick={onClick}>Save</Button>;
}
// in the smart component:
const mutation = useMutation({ mutationFn: saveOrder, onSuccess: () => toast.success('Saved!') });
```

## Icon usage

Use one icon library consistently (as already noted) and treat icons as decorative-by-default — an icon-only interactive element (a button with just an icon, no visible text) MUST have an accessible name via `aria-label`, since a screen reader has nothing else to announce.

```tsx
// ❌ DON'T
<button onClick={onDelete}><TrashIcon /></button> // announced to a screen reader as just "button" — no indication what it does

// ✅ DO
<button onClick={onDelete} aria-label="Delete order"><TrashIcon aria-hidden="true" /></button>
```

## Palette — primitives, semantic tokens, one accent

All design tokens — colours, radii, type sizes, z-index layers, easing and the Tailwind `@theme`
mapping — are defined ONCE, in one shared package (`packages/tokens`); nothing else holds a
token value.

1. **Primitives** — raw colour scales only.
2. **Semantic tokens** — `--background`, `--primary`, `--border`, `--sidebar-*`, `--chart-*`, …, one
   set per theme. A theme that misses a role is a defect.

Any generated CSS is never edited by hand: change the source and regenerate.

Components read **semantic tokens only**, never primitives — the mapping is what lets light and dark
(and a future rebrand) change in one place. An app may re-map brand tokens to its own hue, never
silently page/card surfaces, borders or text. Every text pair meets WCAG AA and every ring / chart
series meets 3:1, checked by tests.

- **Brand colour is reserved for meaning** — primary actions, links, focus rings, the active nav
  row and the lead chart series. Hover rows stay neutral. Status (success / warning / destructive /
  info) and categorical palettes are separate tokens — never use the accent to signal state.

## Elevation and radius

- **Shadows** — define the shadow scale in the token source. In dark mode depth comes from lightness;
  reserve deep shadows for floating layers (popovers, menus, dialogs).
- **Radius follows hierarchy** — small for tags, then controls, cards and popovers, dialogs and
  sheets, and full for pills and avatars. Pick by what the element is, not by taste.

## Typography

One type system for every app. A documentation site may have its own reading identity. Do not add
another font family per screen — if a screen needs emphasis, use weight, size and the existing display
face, not another typeface.

## Status badges and icon tiles — meaning, not colour

- **Status pills** use one shared status badge component with a closed set of tones —
  `success` (live, usable, approved), `warning` (waiting on someone: a review, an action), `danger`
  (failed, rejected, blocked), `info` (in progress), `neutral` (settled), `muted` (inactive, finished).
  A feature declares one `Record<TheStatus, StatusTone>` (and its labels — never render a raw enum
  value); it never picks badge variants or Tailwind colours itself.
- **Tones on icons beside a stat or a navigation item** follow what the item is about, consistently
  across apps.
- Never mark a card with a coloured edge stripe (`border-l-4 …`): emphasis comes from the content — a
  toned status badge, the primary action.

## Themes

Every theme a surface ships is defined from the same token roles and proven for WCAG AA. Code that
needs to know dark from light (a native colour scheme, a navigation base theme) asks one shared helper
rather than comparing theme names. Link text uses a link token. Where a theme hue is not legible as
text on its own surfaces, adjust the text token until it reaches AA.

## Dark mode toggle implementation

```tsx
// ❌ DON'T — implement a theme toggle with manual class manipulation
// scattered across components, disconnected from the token system
// (07-ui-system.md guidance above)
document.body.classList.toggle('dark'); // called from wherever, inconsistently

// ✅ DO — a single, centralized theme mechanism (e.g. next-themes on
// web), read and toggled from one place, driving the same CSS-variable
// tokens every component already consumes
import { useTheme } from 'next-themes';
function ThemeToggle(): JSX.Element {
  const { theme, setTheme } = useTheme();
  return <Switch checked={theme === 'dark'} onCheckedChange={(checked) => setTheme(checked ? 'dark' : 'light')} />;
}
```

Respect the user's OS-level preference (`prefers-color-scheme`) as the default before any explicit choice, and persist an explicit choice once made (this is exactly the kind of state Zustand's `persist` middleware, covered above, is actually meant for).

## Focus trapping in dialogs/modals

```tsx
// ❌ DON'T — a custom modal with no focus management at all; a keyboard
// user can Tab straight out of the modal into content behind it, which
// is both confusing and a real accessibility failure
function Modal({ children }: Props) {
  return <div role="dialog">{children}</div>; // focus is never moved into it, never trapped
}

// ✅ DO — use the design system's underlying primitive (Base UI's
// Dialog already handles this correctly) rather than a hand-rolled
// modal; if a custom one is genuinely necessary, focus is moved into it
// on open, trapped within it while open, and restored to the triggering
// element on close
```

## Form layout patterns

```tsx
// ❌ DON'T — every form in the app laid out slightly differently,
// with inconsistent label placement, spacing, and error-message
// positioning decided ad hoc per form
<div style={{ marginBottom: 12 }}><label>Email</label><input /></div>
<div style={{ marginTop: 20 }}><label>Name</label><input /></div>

// ✅ DO — a shared FormField wrapper/layout primitive, so every form in
// the app has consistent label placement, spacing (from the token
// scale), and error-message positioning, with individual forms only
// supplying the field-specific content
<FormField label="Email" error={emailError}><Input /></FormField>
<FormField label="Name" error={nameError}><Input /></FormField>
```

## Spacing scale — concrete values, not arbitrary ones

```text
❌ DON'T — margins/paddings picked freehand per component: 13px here,
   17px there, 22px somewhere else, with no underlying system.

✅ DO — a defined spacing scale (e.g. a 4px base unit: 4, 8, 12, 16, 24,
   32, 48, 64), expressed as Tailwind spacing tokens, used EVERYWHERE —
   so any two components in the app that are "supposed" to look
   consistent actually do, by construction, rather than by someone
   eyeballing it correctly every time.
```

## Controlled vs uncontrolled components — pick one, deliberately

```tsx
// ❌ DON'T — a component that's ambiguously BOTH controlled and
// uncontrolled at once (accepts a `value` prop AND maintains its own
// internal state that can drift from it), which produces confusing bugs
// where the displayed value and the prop silently disagree
function Toggle({ value }: { value?: boolean }) {
  const [internal, setInternal] = useState(value ?? false);
  return <Switch checked={internal} onChange={() => setInternal(!internal)} />; // never reacts to a LATER change to the `value` prop
}

// ✅ DO — fully controlled (per this document's core philosophy above:
// stateless, controlled by the parent), with no internal state duplicating the prop
function Toggle({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  return <Switch checked={value} onChange={() => onChange(!value)} />;
}
```

If an uncontrolled variant is genuinely useful for a specific low-stakes case (a component nobody needs to control externally), that's a deliberate, separate, clearly-named variant/mode — not an accidental hybrid.

## Error message content — specific and actionable, not generic

```tsx
// ❌ DON'T
<span>Error occurred</span>
<span>Invalid input</span>

// ✅ DO — specific enough that the user knows what to actually do next
<span>Email address is required</span>
<span>Password must be at least 8 characters</span>
```

This connects directly to `05-contracts-zod-api.md`'s custom-error-message guidance — the zod schema is where these specific messages should be authored once, flowing through to both the form UI and any server-returned validation error, rather than the frontend inventing its own separate, possibly-inconsistent wording.

## Placeholder text is not a label

```tsx
// ❌ DON'T — placeholder text as the ONLY indication of what a field is
// for; it disappears the moment the user starts typing, and is not
// reliably announced by every screen reader the same way a real label is
<input placeholder="Email address" />

// ✅ DO — a real, persistent, associated label; placeholder text (if
// used at all) is supplementary, showing an example FORMAT, not the
// field's only identification
<label htmlFor="email">Email address</label>
<input id="email" placeholder="you@example.com" />
```

## Token taxonomy

```text
Primitive tokens  — raw scales, never used directly by components
                    (--gray-900, --blue-500, --space-4, --radius-2)
Semantic tokens   — meaning, what components consume
                    (--background, --foreground, --primary, --destructive, --muted, --border, --ring)
Component tokens  — optional, only when a component needs its own knob
                    (--button-radius, --table-row-height)
```

```text
❌ DON'T — a component referencing a primitive (bg-blue-500): it can't theme,
   and dark mode needs a second hardcoded value.
✅ DO — components reference SEMANTIC tokens only (bg-primary); dark mode remaps
   the semantic token's underlying primitive in one place.
```

## Typography scale

Define a closed scale (e.g. `text-xs, sm, base, lg, xl, 2xl, 3xl`) with paired line-heights and weights, and use only those. A component that needs "a bit bigger than sm but smaller than base" means the scale is wrong or the design is — raise it, don't invent `text-[15px]`.

## Z-index scale

```text
❌ z-[9999], z-[100000], "just make it higher" — an arms race nobody can reason about.
✅ A named scale in tokens: base 0 · dropdown 10 · sticky 20 · overlay 30 · modal 40 · popover 50 · toast 60.
   Every floating element uses a named layer; nobody types a raw number.
```

## Component API checklist (run for every new primitive)

- [ ] Props typed; generic where data varies (`<TData>`), no `any`/`unknown`
- [ ] `variant` / `size` / `state` via CVA; defaults declared
- [ ] Ref forwarded (if wraps a DOM primitive); `displayName` set
- [ ] `onChange` / `onBlur` / `onFocus` contract (where interactive)
- [ ] Fully controlled; no internal state duplicating a prop
- [ ] No hardcoded copy, options, or business logic; everything via props/config
- [ ] Tokens only — no raw colors/spacing/px
- [ ] Light + dark verified; responsive verified; reduced motion respected
- [ ] Keyboard + screen reader verified; visible focus; accessible name
- [ ] Loading / empty / error / disabled states designed
- [ ] `memo`'d where props are stable; no inline object/array/function props at call sites
- [ ] Unit tests (props → output, events → callbacks) + a usage example in its doc/story
- [ ] Documented in the package README (what it's for, what it's not for)

## Do / Don't: composition over configuration

```tsx
// ❌ DON'T — a "smart-ish" primitive that decides what to render from a domain enum
<Badge type="order-status" value="shipped" />       // knows about orders!

// ✅ DO — the primitive renders; the feature maps domain → presentation
<Badge variant={ORDER_STATUS_CONFIG[status].variant}>{ORDER_STATUS_CONFIG[status].label}</Badge>
```


## Anti-slop design review — mandatory companion standard

This document defines the shared component and design-system rules. `../06-product-design-and-discovery/35-anti-slop-design-audit.md` defines how to judge the actual interface and how to identify generic, incoherent, inaccessible, or unfinished AI-generated design.

Do not confuse token compliance with design quality. A screen can use the correct Tailwind classes and still have poor hierarchy, weak information architecture, arbitrary visual emphasis, excessive cards, repetitive layouts, or no coherent product identity.

For every materially changed screen, inspect the rendered result at the required viewport sizes. Review the complete state set: loading, empty, populated, error, disabled, pending, success, validation failure, and permission-denied where applicable. A JSX diff alone is not visual verification.
