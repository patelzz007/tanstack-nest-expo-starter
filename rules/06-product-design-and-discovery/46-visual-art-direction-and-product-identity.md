# 46 — Visual Art Direction & Product Identity

> Status: mandatory for every substantial UI project, new product, major redesign, or new application surface. For small changes to an established product, preserve its approved identity and use the relevant sections as a consistency check.

## 0. Purpose: stop designing interchangeable products

This document governs the decisions that happen before component styling: product character, visual point of view, composition, information hierarchy, and the reason an interface looks the way it does.

A UI can be accessible, responsive, consistent, technically excellent, and still be visually anonymous. A design system can standardise every button and spacing token while producing the same dashboard as every other SaaS starter kit. That is not sufficient.

The objective is not novelty for its own sake. The objective is a recognisable, appropriate visual identity that emerges from the product's purpose, audience, workflows, content, and constraints.

**Non-negotiable principle: do not start with a template. Start with the product and the work the user needs to accomplish.**

This document complements, rather than replaces:
- `../02-platforms-and-technical-stack/07-ui-system.md` — component and design-system implementation conventions.
- `38-design-rules.md` — strict visual defaults and pre-flight constraints.
- `47-visual-design-system-and-art-direction.md` — translating direction into a coherent visual language.
- `48-interaction-motion-and-microinteractions.md` — behaviour, feedback, and motion.
- `35-anti-slop-design-audit.md` — evidence-based quality audit.

## 1. The distinction between UX, visual design, design systems, and art direction

These disciplines overlap but are not interchangeable.

| Discipline | Primary question | Typical output |
|---|---|---|
| Product understanding | What problem and user context are we serving? | Product brief, user roles, jobs, constraints |
| Information architecture | How should information and capabilities be organised? | Navigation model, page map, content hierarchy |
| Interaction design | How does the user accomplish tasks and understand system state? | Flows, states, interaction contracts |
| Visual design | How are hierarchy, legibility, grouping and emphasis communicated? | Layouts, typography, colour, surfaces |
| Design system | How are visual and interaction decisions made reusable? | Tokens, components, patterns, guidelines |
| Art direction | What is the distinctive visual point of view, and why does it fit? | Visual thesis, references, composition rules, identity principles |

Do not use the term "design system" to avoid making art-direction decisions. Do not use "art direction" as an excuse to ignore usability, accessibility, platform conventions, or maintainability.

## 2. Mandatory pre-design investigation

Before designing a substantial interface, inspect the repository and gather the following evidence.

### 2.1 Product and domain

Record:
- Product purpose and business model, where known.
- Primary and secondary user groups.
- User roles and permission differences that affect what is visible.
- Core user jobs and high-frequency workflows.
- High-consequence actions and decisions.
- Domain entities, relationships, and lifecycle states.
- Existing brand assets, product language, and approved identity decisions.
- Existing UI patterns that must be preserved or deliberately replaced.

Do not infer a business model, user persona, or brand promise from a repository name. Mark unknowns as unknown and ask only when the missing fact materially changes the design.

### 2.2 Existing product audit

For an existing product, inspect representative screens rather than designing in isolation:
- One overview or landing screen.
- One dense data screen.
- One create/edit workflow.
- One detail page.
- One empty, loading, and error state where available.
- Navigation at desktop and mobile widths.

Identify which decisions are intentional, which are inherited from a component library, and which are inconsistent. Preserve working conventions unless there is evidence that they harm users or conflict with the approved direction.

### 2.3 User task map

For each important page, identify:
- The user's primary task.
- The most important decision they make there.
- The information required before acting.
- The action they are most likely to take next.
- The consequence of misunderstanding the page.
- The likely frequency and duration of use.
- Whether the user needs overview, comparison, monitoring, creation, or investigation.

A monitoring console, a one-off setup wizard, and a high-frequency transaction table should not automatically share the same page composition.

## 3. Product identity brief — required deliverable

Before implementation, write a concise but concrete art-direction brief. It must be specific enough that another designer or engineer can make consistent decisions from it.

### 3.1 Product personality

Choose a small set of compatible attributes and explain their practical meaning. Examples include:
- Precise, calm, and trustworthy.
- Technical, capable, and approachable.
- Editorial, considered, and information-rich.
- Operational, direct, and high-clarity.
- Warm, human, and service-oriented.
- Premium, restrained, and confident.

Avoid empty adjective piles such as "modern, clean, beautiful, intuitive, sleek". Those words do not define a direction unless translated into observable design choices.

For each chosen attribute, define at least one visible consequence. Example: "operational" may mean compact status presentation, strong table scanning, persistent filters, and clear exception queues—not orange accents and industrial-looking decoration.

### 3.2 Visual thesis

Write one or two sentences describing the visual idea that should unify the product. It must answer:
- What should the interface communicate at first glance?
- What should feel distinctive?
- What should the product never feel like?

A visual thesis is not a tagline. It is a decision-making constraint.

### 3.3 Identity pillars

Define three to five pillars. Each pillar needs:
1. Name.
2. User or product reason.
3. Visible design behaviours.
4. Where it applies.
5. What would violate it.

Example:

| Pillar | Design consequence | Violation |
|---|---|---|
| Operational clarity | Strong status hierarchy, scannable records, explicit next actions | Decorative charts that hide unresolved work |
| Seller-centric | Seller identity and branch context remain visible in relevant workflows | Treating sellers as anonymous rows everywhere |
| Calm confidence | Restrained surfaces, clear typography, measured emphasis | Loud gradients and unnecessary urgency colours |

These are examples, not a preset identity. Derive actual pillars from the actual product.

### 3.4 Visual constraints

Record:
- Existing brand colours and whether they are mandatory.
- Font licensing and availability constraints.
- Supported themes and contrast requirements.
- Platform conventions.
- Density requirements and target screen sizes.
- Existing component-library constraints.
- Data visualisation needs.
- Localisation and long-content constraints.
- Accessibility requirements.

Never invent a brand palette or logo treatment and present it as approved.

## 4. Anti-template policy

### 4.1 The generic dashboard formula

The following composition is a common default and must not be copied without reasoning:
- Left sidebar with logo and stacked navigation.
- Top bar with search, notifications, avatar.
- Four equal KPI cards.
- One large chart card.
- Recent activity card or table.
- White/grey surfaces, thin borders, rounded corners, and a blue/purple accent.

None of these elements is inherently wrong. The failure is treating their combination as the universal answer to "build an admin dashboard".

### 4.2 Template decision test

Before adopting a familiar layout, answer:
1. Which user task does this structure optimise?
2. Why is this navigation model appropriate for the product's capability structure?
3. Why do these metrics deserve this amount of visual prominence?
4. What decision does each chart help the user make?
5. Why are these elements grouped together?
6. What would become harder if the layout were changed?
7. Which aspects are product-specific rather than inherited from a starter template?

If the agent cannot answer, it has not completed design reasoning.

### 4.3 Layout patterns to consider

Choose based on workflow and information relationships:
- Navigation rail or compact sidebar for frequent capability switching.
- Top navigation for shallow product structures or strong workspace switching.
- Contextual sub-navigation for deep domain areas.
- Table-first workspaces for record-heavy operations.
- Master-detail layouts for selection and inspection workflows.
- Split-pane workspaces for comparing or editing related content.
- Command-oriented interfaces for expert/high-frequency workflows.
- Timeline layouts for lifecycle and event histories.
- Map or spatial layouts when location is intrinsic to the task.
- Editorial overview layouts when narrative context and interpretation matter.
- Queue-first layouts when exceptions and pending work dominate.
- Full-width canvases when the content itself is the workspace.

Do not select a pattern because it looks unusual. Select it because it clarifies the user's work.

## 5. Domain-driven interface design

The interface must reflect the actual domain model and workflow rather than generic SaaS assumptions.

For every important domain object, determine:
- Its identity and human-readable representation.
- Its lifecycle and meaningful statuses.
- Its owner and scope (user, organisation, branch, seller, tenant, etc.).
- Its relationships to other objects.
- The operations users can perform.
- The information required to safely perform those operations.
- Which role can see or change it.

For example, a marketplace admin may need to distinguish sellers, branches, campaigns, products, orders, and settlements. A generic "users / products / analytics" menu may erase the product's actual operating model.

Do not expose every domain entity as a top-level navigation item. Organise by user tasks, stable mental models, and permission boundaries.

## 6. Three-direction exploration for substantial work

For a new product, major redesign, or a high-impact dashboard, develop three genuinely different directions before committing. Do not perform this exercise for every minor component or bug fix.

Each direction must include:
- A name and one-sentence visual thesis.
- Product personality.
- Navigation and page-composition approach.
- Typography character.
- Colour and surface philosophy.
- Information density.
- A representative screen composition.
- Strengths and weaknesses.
- Accessibility and responsive risks.
- What makes it product-specific.

The directions must differ in structural design decisions, not merely swap accent colours, fonts, or border radii.

Compare the directions against:
- Task efficiency.
- Information clarity.
- Domain fit.
- Accessibility.
- Responsive behaviour.
- Implementation complexity.
- Consistency with existing product identity.
- Distinctiveness without novelty theatre.

Recommend one direction and explain the trade-offs. Do not implement all three. If the user has already approved a direction, do not reopen the decision without new evidence.

## 7. Reference research without imitation

Use shipped products as research material, not as templates to clone.

Potential reference categories:
- Financial products for data hierarchy and trust cues.
- Developer tools for dense, keyboard-oriented workspaces.
- Editorial products for typography and content rhythm.
- Commerce platforms for catalogue, inventory, and transaction workflows.
- Creative tools for multi-panel and canvas organisation.
- Operational software for queues, exceptions, and status clarity.

For every reference, document:
- What exact design decision is being studied?
- What user problem does it solve?
- Under what conditions does it work?
- What should not be copied?
- How should the principle be adapted to this product?

Do not claim to have inspected a live product if only a marketing screenshot or third-party article was reviewed. Distinguish production UI, marketing pages, concept shots, and component demos.

## 8. Composition and visual rhythm

A product's identity is expressed through composition as much as colour.

Evaluate:
- Page width and content alignment.
- Asymmetry versus symmetry.
- Density and breathing room.
- Alignment and grouping.
- Repetition and variation.
- Dominant focal point.
- Relationship between navigation and work area.
- Treatment of page titles and contextual metadata.
- Use of whitespace to communicate structure, not luxury by default.

Avoid mechanically centring every page, making every content region the same width, or giving every section the same visual weight.

A layout may be asymmetrical when the information relationships justify it. It must still have a clear grid, alignment logic, and responsive collapse strategy.

## 9. Distinctiveness without decoration

Distinctiveness can come from:
- A recognisable typographic hierarchy.
- A useful information architecture.
- Domain-specific terminology and content presentation.
- A deliberate density model.
- A distinctive but restrained navigation system.
- Meaningful use of whitespace and alignment.
- A consistent visual treatment for important domain objects.
- A data visualisation grammar suited to the product.
- A carefully chosen surface and contrast philosophy.

Distinctiveness should not depend on:
- Random gradients.
- Oversized decorative typography that harms scanning.
- Arbitrary asymmetry.
- Novel navigation that users cannot predict.
- Excessive motion.
- Decorative illustrations in operational screens.
- Novelty components with no reusable rationale.

## 10. Decision record and handoff

Before implementation, provide a short design decision record containing:
1. Product and user context.
2. Primary jobs and page purpose.
3. Visual thesis and identity pillars.
4. Chosen layout and navigation model.
5. Typography, colour, surface, and density direction.
6. Reference principles studied and how they were adapted.
7. Alternatives considered and rejected.
8. Accessibility and responsive constraints.
9. Open questions and assumptions.
10. Acceptance criteria for visual verification.

The record should be concise enough to maintain. Do not create a huge design document for a trivial UI adjustment.

## 11. Red Flags & Anti-Patterns

| Red flag | Why it fails | Required alternative |
|---|---|---|
| Vercel-like dashboard by default | Reproduces a familiar visual template without product reasoning | Derive layout from product jobs and domain relationships |
| Same sidebar/card/chart layout on every product | Treats different workflows as identical | Choose navigation and composition per product |
| Three directions that only change colours | Pretends to explore while preserving the same template | Explore structurally different information architectures |
| Copying a reference product | Produces imitation without understanding constraints | Extract a principle and adapt it to the actual workflow |
| Generic adjectives as art direction | Cannot guide implementation decisions | Translate personality into visible behaviours |
| Decorative novelty | Adds complexity without user value | Make distinctiveness serve clarity and recognition |
| Designing around component-library limitations | Lets implementation convenience dictate product UX | Establish the desired experience, then choose composition primitives |
| Inventing brand rules | Creates false authority and rework | Label assumptions and obtain approval for brand decisions |
| Designing a dashboard before understanding its data | Produces irrelevant metrics and charts | Map decisions, entities, statuses, and actions first |
| Treating every domain entity as navigation | Creates clutter and poor mental models | Group capabilities around user tasks |

## 12. Exit criteria

Art direction is ready for implementation only when:
- The product and user context are understood sufficiently.
- Primary page jobs and decision needs are identified.
- The visual thesis and identity pillars are documented.
- The layout is justified by task and information structure.
- Major alternatives and trade-offs are understood.
- The chosen direction is distinct from an unexamined starter template.
- Accessibility, responsive, platform, and technical constraints are considered.
- The design acceptance criteria are testable through actual screens and states.

If these conditions are not met, do not disguise missing design reasoning with more CSS, animation, gradients, or component variants.

## Red Flags & Anti-Patterns

The following failures are especially relevant to this document's subject: **visual art direction and product identity**. Apply these checks alongside the detailed rules above.

| What not to do | Why it is wrong | Correct alternative |
|---|---|---|
| Bypass the documented contract or boundary | The rule exists to protect a concrete correctness, security, maintainability, or operational property; bypassing it reintroduces that failure mode. | Follow the documented contract. If it does not fit, identify the conflict, document evidence, and propose a narrowly scoped change to the rule. |
| Copy an example without checking the current project context | Examples can be version-specific or depend on assumptions that do not hold in this repository. | Inspect the project profile, current implementation, dependency versions, and relevant tests before adapting an example. |
| Silence a warning or failure without fixing its cause | Suppression hides evidence and makes future regressions harder to diagnose. | Fix the root cause; if suppression is unavoidable, keep it narrow, explain it, and obtain the required review. |
| Add abstraction, configuration, or tooling without a demonstrated need | Unnecessary machinery increases cognitive load and creates additional failure modes. | Prefer the smallest design that satisfies current requirements; introduce reusable machinery only when a real repeated need is demonstrated. |
| Verify only the happy path | Boundary, failure, permission, lifecycle, and recovery defects remain undetected. | Test the relevant success, invalid, denied, empty, partial, failure, retry, and recovery cases for the change. |
| Claim compliance without evidence | A written rule or agent assertion does not prove the implementation follows it. | Provide concrete code inspection, test output, runtime evidence, or review findings appropriate to the claim. |
