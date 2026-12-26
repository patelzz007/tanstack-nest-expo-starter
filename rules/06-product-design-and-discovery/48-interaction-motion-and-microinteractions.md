# 48 — Interaction, Motion & Microinteraction Engineering

> This document defines how interfaces communicate state, respond to input, and use motion. Motion is optional; clear feedback and predictable behaviour are not.

## 0. Purpose

A polished interface is not an animated interface. The primary job of interaction design is to make the system understandable, controllable, responsive, and safe.

Every interaction must answer:
- What can I do?
- What happened when I acted?
- What state is the system in now?
- Can I change or cancel what I did?
- What happens if the operation fails?
- What happens if I repeat the action?

Motion may reinforce continuity, hierarchy, and cause/effect. It must never compensate for unclear information architecture or weak feedback.

## 1. Interaction contract before animation

For each meaningful control or workflow, define:
- Trigger and input method.
- Preconditions.
- Immediate response.
- Resulting state.
- Loading behaviour.
- Success feedback.
- Failure feedback and recovery.
- Cancellation or interruption behaviour.
- Keyboard and assistive technology behaviour.
- Reduced-motion behaviour.

Do not animate an interaction before its state model is understood.

## 2. Immediate feedback

The interface should acknowledge input promptly, even when the underlying operation takes longer.

Examples:
- Button press state appears immediately.
- Selected navigation item updates as appropriate.
- Drag operations show the item being manipulated.
- Form validation identifies the relevant field and explains correction.
- Long-running actions show progress or a meaningful pending state.

Do not imply server success before the server confirms success. Optimistic updates must have a rollback/reconciliation strategy and be appropriate for the operation's risk.

## 3. Direct manipulation and spatial consistency

When users manipulate an object directly, the interface should preserve a clear relationship between the input and the object.

Examples include dragging, resizing, reordering, selecting, panning, and adjusting a value.

Requirements:
- Show what is being manipulated.
- Preserve spatial continuity when an object moves between contexts.
- Provide clear drop targets and invalid-target feedback.
- Support cancellation where feasible.
- Avoid sudden jumps that break the user's mental model.
- Provide keyboard or alternative controls for pointer-dependent interactions.

Do not implement drag-and-drop as the only way to reorder or move important content.

## 4. Interruptibility and reversibility

Users may change their minds, navigate away, or receive new information while an operation is in progress.

Design for:
- Cancel and close behaviour.
- Escape key where conventional.
- Undo for reversible high-impact actions where appropriate.
- Draft preservation for long forms.
- Safe interruption of uploads and long-running tasks.
- Clear distinction between dismissing UI and cancelling a server operation.

Do not present a close button that only hides a modal while leaving an unexpected destructive operation running.

## 5. State feedback

Use consistent feedback for:
- Idle.
- Hover/focus.
- Pressed.
- Selected.
- Pending/loading.
- Success.
- Validation error.
- System error.
- Disabled.
- Offline or stale data.
- Partial completion.

Feedback must be specific. "Something went wrong" is insufficient when the system knows what failed and how the user can recover.

Use inline feedback for local field errors, contextual messages for workflow errors, and global notifications only when the user needs awareness beyond the current control.

## 6. Motion principles

Use motion only when it improves one or more of:
- Cause and effect.
- Spatial continuity.
- Orientation.
- Hierarchy.
- Progress comprehension.
- Perceived responsiveness.

Do not animate solely to make a screen feel expensive or modern.

### 6.1 Motion hierarchy

Define motion by purpose:
- Micro feedback: press, toggle, selection, focus transition.
- Local transition: disclosure, tooltip, menu, inline expansion.
- Spatial transition: panel, drawer, navigation, object movement.
- Progress feedback: loading, processing, upload.
- Celebration: rare, user-earned completion only.

The more frequently an interaction occurs, the less intrusive its motion should be.

### 6.2 Duration and easing

Use short, consistent durations for routine UI feedback. The existing strict design profile prefers motion under 300ms and no bounce by default. Deviate only when the interaction's physical or spatial model benefits from a longer transition.

Use easing that communicates the movement naturally:
- Entering elements may decelerate into place.
- Leaving elements may accelerate out.
- Direct manipulation should track the user's input rather than play a disconnected scripted animation.

Avoid spring/bounce effects as universal decoration. A spring is appropriate only when the object model and interaction benefit from physical continuity.

### 6.3 Motion must not block work

- Do not delay access to controls for decorative transitions.
- Do not make users wait for a full animation before continuing.
- Avoid large movement in dense operational interfaces.
- Avoid flashing, rapid scaling, and attention-grabbing loops.
- Avoid parallax or scroll hijacking unless it is essential and accessible.

## 7. Reduced motion

Respect `prefers-reduced-motion` on web and platform accessibility settings on native applications.

Reduced motion should remove or simplify non-essential movement while preserving state feedback and comprehension. Do not simply disable every transition if that makes state changes confusing.

Test reduced motion explicitly. Do not claim support because a media query exists if animated libraries or native components ignore it.

## 8. Loading and progress

Choose loading feedback based on expected duration and what is known:
- Immediate operations: local pressed/pending state may be sufficient.
- Content retrieval: skeletons only when layout is predictable and the wait justifies it.
- Unknown duration: indeterminate progress with honest status.
- Known progress: show measured progress only when the underlying system can provide it.
- Background operation: persistent status and a way to inspect progress when relevant.

Do not show fake progress percentages. Do not use skeletons as decorative placeholders for content that has no stable structure.

## 9. Forms and validation interactions

- Validate at a time that helps the user, not on every keystroke by default.
- Preserve entered values after recoverable failures.
- Explain the problem and the correction.
- Associate errors with the relevant field.
- Distinguish client validation from server rejection.
- Prevent duplicate submissions when operations are not idempotent.
- Show pending state without making the form unusable longer than necessary.
- Focus the first invalid field or error summary when appropriate.

Do not clear a form after a failed submission. Do not use toast-only validation for field-level errors.

## 10. Destructive and high-consequence actions

For destructive or irreversible actions:
- Make the consequence explicit.
- Identify the target object.
- Avoid ambiguous button labels such as "OK" or "Continue".
- Require confirmation when risk justifies it, not for every minor action.
- Provide undo or recovery when technically and operationally possible.
- Reflect permission denial clearly without leaking sensitive details.

Do not use confirmation dialogs as a substitute for clear action design. Do not make destructive actions visually indistinguishable from safe primary actions.

## 11. Navigation and transitions

Navigation should preserve user orientation:
- Current location must be clear.
- Back behaviour must be predictable.
- Deep links should open the intended context.
- Filter, sort, pagination, and relevant workspace state should persist when expected.
- Navigation transitions must not obscure whether the user changed pages or changed local content.

Do not animate every route transition. For complex workspaces, preserving state and location is often more valuable than a transition effect.

## 12. Web-specific interaction requirements

- Use semantic HTML controls before custom interactive elements.
- Preserve browser navigation, history, focus, and link semantics.
- Do not hijack standard browser gestures without a compelling product reason.
- Ensure hover is never the only way to reveal essential information.
- Support keyboard operation and visible focus.
- Avoid layout shifts caused by late-loading fonts, images, and data.
- Use CSS or the project's established motion library; do not add a new dependency for trivial transitions.

## 13. Expo / React Native-specific requirements

- Respect platform navigation, gestures, safe areas, and system UI conventions.
- Test on actual target devices or emulators where practical; web preview is not proof of native behaviour.
- Avoid gesture conflicts between nested scrollable surfaces.
- Ensure hit targets and touch feedback are appropriate.
- Handle app backgrounding, interruption, and navigation lifecycle correctly.
- Use native capabilities where they provide a real user benefit, not merely to imitate a web animation.

## 14. Performance and lifecycle

Animation must not create avoidable main-thread work, dropped frames, memory growth, or leaked listeners.

- Prefer transform and opacity for simple web transitions where appropriate.
- Avoid repeatedly triggering expensive layout and paint work.
- Avoid unbounded animation loops.
- Stop animations and subscriptions when their owner unmounts or becomes inactive.
- Do not create timers or event listeners without explicit cleanup.
- Profile before introducing complex animation infrastructure.
- Respect battery and thermal constraints on mobile.

Read `../03-security-performance-and-lifecycle/42-resource-efficiency-and-memory-footprint.md` and `../03-security-performance-and-lifecycle/43-memory-leaks-lifecycle-and-garbage-collection.md` when motion creates ongoing resources, subscriptions, observers, or native handles.

## 15. Interaction verification matrix

For every important flow, verify:
- Pointer or touch path.
- Keyboard path.
- Focus order and focus restoration.
- Loading and delayed response.
- Success.
- Recoverable failure.
- Duplicate activation.
- Cancellation/interruption.
- Reduced motion.
- Narrow viewport.
- Screen reader announcement where relevant.

Use actual behaviour, not a static screenshot, to verify interaction quality.

## 16. Red Flags & Anti-Patterns

| Red flag | Why it fails | Alternative |
|---|---|---|
| Animation before state design | Hides unclear behaviour | Define interaction contract first |
| Delayed click response | Makes interface feel unresponsive | Acknowledge input immediately |
| Fake optimistic success | Misrepresents server state | Use pending state and reconcile/rollback |
| Bounce on every component | Creates visual noise | Use restrained, purposeful easing |
| Motion-only feedback | Excludes reduced-motion users | Preserve equivalent non-motion feedback |
| Toast-only form errors | Disconnects error from field | Inline, associated validation |
| Fake progress bar | Breaks trust | Show only measured progress |
| Drag-only interaction | Excludes keyboard and touch alternatives | Provide explicit controls |
| Uncancelable long operation | Removes user agency | Define cancellation and lifecycle behaviour |
| Animation loops without cleanup | Leaks resources and drains battery | Bound and dispose all ongoing work |
| Confirmation dialog for everything | Trains users to dismiss warnings | Match confirmation to consequence |
| Custom controls without semantics | Breaks keyboard and assistive tech | Prefer native semantic controls |

## 17. Exit criteria

An interaction is ready when its states, feedback, failure and recovery paths, keyboard/touch behaviour, reduced-motion alternative, and lifecycle are defined and verified. Motion is optional; predictable feedback is mandatory.

## Red Flags & Anti-Patterns

The following failures are especially relevant to this document's subject: **interaction motion and microinteractions**. Apply these checks alongside the detailed rules above.

| What not to do | Why it is wrong | Correct alternative |
|---|---|---|
| Bypass the documented contract or boundary | The rule exists to protect a concrete correctness, security, maintainability, or operational property; bypassing it reintroduces that failure mode. | Follow the documented contract. If it does not fit, identify the conflict, document evidence, and propose a narrowly scoped change to the rule. |
| Copy an example without checking the current project context | Examples can be version-specific or depend on assumptions that do not hold in this repository. | Inspect the project profile, current implementation, dependency versions, and relevant tests before adapting an example. |
| Silence a warning or failure without fixing its cause | Suppression hides evidence and makes future regressions harder to diagnose. | Fix the root cause; if suppression is unavoidable, keep it narrow, explain it, and obtain the required review. |
| Add abstraction, configuration, or tooling without a demonstrated need | Unnecessary machinery increases cognitive load and creates additional failure modes. | Prefer the smallest design that satisfies current requirements; introduce reusable machinery only when a real repeated need is demonstrated. |
| Verify only the happy path | Boundary, failure, permission, lifecycle, and recovery defects remain undetected. | Test the relevant success, invalid, denied, empty, partial, failure, retry, and recovery cases for the change. |
| Claim compliance without evidence | A written rule or agent assertion does not prove the implementation follows it. | Provide concrete code inspection, test output, runtime evidence, or review findings appropriate to the claim. |
