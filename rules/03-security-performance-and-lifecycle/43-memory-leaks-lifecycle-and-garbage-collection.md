# 43 — Memory Leaks, Resource Lifecycles & Garbage Collection

**Status:** Mandatory. Long-lived resources must have explicit ownership, cleanup and verification.  
**Applies to:** Node.js/NestJS, Next.js server/browser, React, Expo/React Native, native modules, database clients, Redis, brokers, queues, streams, timers, sockets, subscriptions and test infrastructure.

This document complements `42-resource-efficiency-and-memory-footprint.md`. That document covers footprint and capacity. This document focuses on objects and resources that remain reachable or active longer than intended.

## 1. Understand the terms correctly

### Memory leak

A memory leak occurs when memory or another resource remains retained or allocated after the application no longer needs it, causing resource use to grow or preventing reuse/release. In garbage-collected runtimes, a common cause is an unintended reachable reference to an object that should have become unreachable.

### Garbage collection

JavaScript engines use tracing garbage collection. An object can be collected only when it is no longer reachable from GC roots (such as active stacks, global variables, module-level references, active closures, timers, listeners, and other reachable objects). Garbage collection is automatic but not magical: it cannot collect objects that the program still references.

### Resource leak

Not every leak is a JavaScript heap leak. Open sockets, file descriptors, database connections, timers, event listeners, native allocations, camera sessions, subscriptions and broker consumers can remain active even when JavaScript heap usage looks stable.

### High memory is not automatically a leak

A high but stable heap, cache, allocator reservation or RSS can be expected. Diagnose trends under a controlled workload and inspect retaining paths. Do not “fix” a stable high-water mark by adding forced GC or arbitrary restarts without understanding it.

## 2. Universal lifecycle rule

Every resource that outlives the current synchronous call must have:

1. **An owner** — the component, provider, service, request, job or application lifecycle responsible for it.
2. **An acquisition point** — where the resource is created or subscribed.
3. **A release point** — where it is closed, unsubscribed, aborted, disposed or invalidated.
4. **An error path** — cleanup still occurs if initialization or work fails.
5. **An idempotent cleanup strategy** — repeated shutdown/unmount does not corrupt state.
6. **A test or observable verification** — prove cleanup happens when the lifecycle ends.

Use structured lifecycle patterns (`try/finally`, `using`/disposal APIs where supported, framework lifecycle hooks, AbortController, explicit `close()` methods) instead of relying on developers to remember cleanup informally.

Do not create a resource without deciding who closes it.

## 3. Node.js / NestJS lifecycle and GC

### Event listeners and EventEmitter

- Remove listeners when their owner is destroyed or the subscription is no longer needed.
- Prefer named handler references when removal is required; anonymous inline callbacks are difficult to remove later.
- Avoid registering listeners inside request handlers or repeated job execution unless they are removed in the same lifecycle.
- Avoid attaching listeners repeatedly during module initialization, reconnect loops or hot reload.
- Treat `MaxListenersExceededWarning` as a diagnostic signal. Do not globally raise the listener limit to hide repeated registration.
- Use `once` for truly one-time events, but do not confuse one-shot listeners with complete lifecycle management.
- Ensure error listeners do not swallow failures or keep unnecessary closures alive.

### Timers and intervals

- Clear `setInterval`, `setTimeout` and scheduled tasks when the owning service/request/job is finished.
- Store timer handles in the object that owns the timer.
- Do not create recurring timers in a method that can be called repeatedly without deduplication and cleanup.
- Avoid timers that capture large request or service objects unnecessarily.
- Prefer a scheduler/queue with lifecycle ownership for durable scheduled work rather than a process-local interval.
- Ensure retry/backoff timers stop after cancellation, shutdown or terminal failure.

### Streams and file handles

- Close file handles and streams on success, error, cancellation and early consumer termination.
- Use `pipeline`/structured stream APIs that propagate errors and perform cleanup where appropriate.
- Handle backpressure; do not continue writing when the destination signals it cannot accept more data.
- Remove stream listeners when no longer required.
- Do not accumulate every chunk in memory unless a strict size limit makes it safe.
- Ensure aborted HTTP downloads and uploads release upstream/downstream streams.

### Sockets, HTTP clients and database connections

- Reuse intentionally managed clients; close them during application shutdown.
- Close manually acquired sockets/connections in `finally` blocks.
- Configure idle timeouts, keep-alive and maximum connection counts.
- Remove reconnect listeners/timers when a client is permanently shut down.
- Do not create a new client per request or job unless the library explicitly requires short-lived clients and the cost is understood.
- Avoid retaining request objects in callbacks registered on long-lived clients.

### NestJS providers and application shutdown

- Singleton providers must not retain request-specific mutable state.
- Use Nest lifecycle hooks for resources owned by modules/providers, such as `onModuleInit`, `onModuleDestroy`, `beforeApplicationShutdown` and `onApplicationShutdown`, as appropriate to the installed NestJS version.
- Enable and verify shutdown hooks for supported termination signals in the bootstrap path.
- Ensure workers, queues, broker consumers, schedulers, telemetry exporters, database clients and Redis clients are closed in a deliberate order.
- Make shutdown idempotent and bounded by a timeout; do not let graceful shutdown hang forever.
- Stop accepting new work before draining in-flight work and closing dependencies.
- Do not close a shared singleton client from an individual request handler.

### Async context and closures

- Avoid storing large request context in long-lived `AsyncLocalStorage` stores or global registries.
- Ensure context does not escape into background callbacks beyond its intended lifetime.
- Do not capture large objects in callbacks, promises or event listeners when only a small identifier/value is needed.
- Avoid unresolved promises that retain closures indefinitely.
- Ensure cancellation paths settle or detach pending work where supported.

## 4. React and Next.js lifecycle

- Every effect that subscribes, registers, observes, starts a timer, creates an object URL, opens a connection or starts cancellable async work must clean it up.
- Return a cleanup function from `useEffect` when the effect owns a resource.
- Remove event listeners using the same target, event name and handler identity used to register them.
- Disconnect `MutationObserver`, `ResizeObserver`, `IntersectionObserver` and other observers when no longer needed.
- Abort fetches or ignore stale results when the component unmounts or dependencies change; use AbortController where supported.
- Cancel debounce/throttle timers on cleanup.
- Unsubscribe from RxJS, event buses, WebSocket subscriptions and external stores.
- Revoke object URLs created for previews/downloads when they are no longer needed.
- Close WebSocket/EventSource connections when their owner unmounts or the session ends.
- Avoid global event listeners per component instance when one shared subscription/service is more appropriate.
- Avoid storing DOM nodes in global state or long-lived caches.
- Avoid stale closures that retain old large state trees. Keep effect dependencies correct; do not suppress exhaustive-deps lint to avoid fixing lifecycle bugs.
- Do not use `useMemo` or `useCallback` as a substitute for lifecycle cleanup. Memoization is not disposal.
- Do not assume unmount always occurs at the moment navigation starts; handle route transitions and app lifecycle explicitly.
- For Next.js server rendering, never store per-request data in module-level mutable variables or singleton caches without a deliberate isolation and eviction design.
- Ensure server caches do not retain personalized data across users or tenants.

### React Strict Mode

Development Strict Mode may intentionally mount, clean up and re-run effects to expose unsafe side effects. Do not disable Strict Mode to hide duplicate subscriptions or non-idempotent effects. Make setup/cleanup symmetrical and safe to repeat.

## 5. Expo / React Native lifecycle

- Clean up native event subscriptions returned by APIs such as AppState, Dimensions, keyboard, NetInfo, Linking, sensors and device services.
- Stop camera sessions, location watches, accelerometer/gyroscope listeners, audio/video players, recording sessions and background tasks when no longer needed.
- Pause or release media resources when screens blur, app backgrounds or ownership changes, according to the user experience requirement.
- Close native modules and bridge subscriptions using their documented disposal API.
- Remove listeners on unmount and avoid duplicate registration after navigation focus changes.
- Use navigation focus lifecycle hooks for resources that should exist only while a screen is focused; unmount is not always equivalent to blur.
- Avoid holding large image objects, base64 strings, decoded media or file contents in React state.
- Release temporary files and cache entries according to a bounded retention policy.
- Test app background/foreground transitions, navigation away/back, permission denial and interrupted media sessions.
- Understand that native memory may not be reclaimed by JavaScript GC. Native modules must release native allocations and handles explicitly.
- For custom C++/Kotlin/Swift/Java modules, define ownership and disposal contracts for every native resource. Do not rely on JS object collection to close a camera, file descriptor, thread, socket or native buffer.

## 6. Queues, brokers, workers and scheduled tasks

- Register each worker/consumer once per intended process lifecycle.
- Close workers, consumers, producers, channels and broker connections during shutdown.
- Remove event listeners and retry timers during worker teardown.
- Do not create a new worker/consumer per request.
- Ensure job handlers do not retain completed job objects, full payloads or large results in global collections.
- Bound in-flight jobs and message prefetch.
- Cancel or stop polling when shutdown begins.
- Ensure failed initialization cleans up resources already acquired.
- Avoid orphaned repeatable/scheduled jobs when deployments or feature flags change.
- Test shutdown with active jobs and verify graceful completion or deliberate cancellation.

## 7. Cache, subscription and registry lifecycle

- Every Map/Set/cache/registry must have an explicit owner, maximum size, expiry or removal path.
- Remove entries when their underlying user/session/tenant/resource is deleted or invalidated where required.
- Avoid storing component instances, request objects, ORM entities or closures in long-lived registries.
- Avoid global arrays of subscribers without unsubscribe support.
- Provide a subscription API that returns an unsubscribe/dispose function.
- Ensure cache invalidation removes references, not merely marks entries stale while retaining all historical values forever.
- Avoid unbounded per-tenant/per-user cache keys.
- Monitor cache cardinality and memory growth.

## 8. Garbage collection and diagnosis

### Node.js metrics to understand

Distinguish:

- `heapUsed`: JavaScript heap currently used.
- `heapTotal`: heap capacity allocated by V8.
- `external`: memory associated with native/C++ objects referenced by JS.
- `arrayBuffers`: memory used by ArrayBuffers and related buffers.
- RSS: total resident process memory, including JS heap, native allocations, code and allocator/runtime memory.

A stable or high RSS after heap collection does not automatically indicate a leak. Investigate live heap after GC, external memory, array buffers, native allocations and retaining paths.

### Investigation procedure

1. Reproduce the suspected leak with a stable workload and known start/end conditions.
2. Record baseline heap, RSS, external memory, array buffers, open handles, listener counts, active timers, connection counts and request/job volume.
3. Repeat the same workload several times and observe whether post-GC live heap or resource counts trend upward.
4. Capture heap snapshots at comparable points when safe and supported.
5. Compare snapshots for growing constructors/retained sizes and inspect retaining paths to GC roots.
6. Inspect detached DOM nodes in browser environments and native allocation profiles for React Native/native modules.
7. Identify the owner that should release the object/resource.
8. Fix the lifecycle/retention root cause.
9. Repeat the workload and verify the trend stabilizes.
10. Add a regression test or diagnostic check where feasible.

### Heap snapshot safety

- Heap snapshots can pause the process and may contain secrets, tokens, PII and user data.
- Do not capture or upload production heap snapshots casually.
- Obtain appropriate authorization, use a controlled environment, restrict access and securely delete artifacts after analysis.
- Do not expose heap snapshots in public CI artifacts.

### Garbage collection rules

- Do not call `global.gc()` in normal production request/job paths.
- Do not set tiny heap limits to force frequent collection as a substitute for fixing retention.
- Do not increase `--max-old-space-size` as the only response to a leak.
- Do not restart processes on a schedule as the primary leak fix. Restarts may be an operational mitigation while a root-cause fix is developed, but must be explicit and monitored.
- Do not assume weak references or `FinalizationRegistry` provide deterministic cleanup. Finalizers may run late or not at a predictable time; they are not resource-management APIs.
- Use explicit disposal for sockets, files, timers, native resources and subscriptions.
- Use `WeakMap`/`WeakSet` only when weak-key semantics are genuinely appropriate; they are not generic memory-leak fixes and cannot be relied upon for deterministic iteration/cleanup.

## 9. Testing lifecycle and leak behavior

Where relevant, tests must verify:

- Listener count returns to baseline after teardown.
- Timers are cleared and do not fire after disposal.
- Observers are disconnected.
- Subscriptions unsubscribe exactly once and repeated cleanup is safe.
- Abort signals are triggered when owners end.
- Streams close on success, error and cancellation.
- Connections are returned to pools or closed.
- Workers/consumers stop during application shutdown.
- React effects clean up after unmount and dependency changes.
- Expo native resources stop on blur/background/unmount as specified.
- Repeated mount/unmount or start/stop cycles do not cause steadily increasing resource counts.

Avoid brittle tests that assert exact GC timing. Garbage collection is nondeterministic. Prefer testing explicit disposal and using controlled stress tests/profiling to verify memory trends.

## 10. Operational safeguards

- Expose process memory metrics and alert on sustained growth relative to a known baseline and workload.
- Monitor open handles, active connections, queue consumers, event-loop delay and worker activity where practical.
- Configure container/process memory limits and graceful termination behavior.
- Ensure the service handles SIGTERM and deployment shutdown without abandoning critical work or hanging indefinitely.
- Use readiness/liveness probes appropriately; do not restart a healthy process merely because RSS temporarily rose after a workload spike.
- Document safe heap-snapshot and profiling procedures.
- Treat OOM kills, repeated restarts and rising memory trends as incidents to investigate, not routine noise.

## 11. Red Flags & Anti-Patterns

| Red flag / prohibited behavior | Why it is wrong | Correct alternative |
|---|---|---|
| Registering listeners repeatedly without removal | Retains closures and duplicates work | Own listener lifecycle and unsubscribe during teardown |
| Raising max listeners to hide warnings | Hides the symptom, not the repeated registration | Find and fix the owner/cleanup defect |
| Starting intervals in request handlers | Timers outlive requests and multiply | Use a lifecycle-managed scheduler or bounded job system |
| Creating a new DB/Redis/broker client per request | Connection and socket leaks/resource churn | Reuse a managed client and close it on app shutdown |
| Leaving streams open after errors | Leaks file descriptors, sockets and buffers | Use pipeline/finally and handle abort/error/close paths |
| Storing request objects in singleton providers | Retains PII and causes cross-request state leakage | Pass minimal values explicitly and discard after use |
| Global Maps with no eviction | Unbounded retention | Add explicit size/TTL/eviction and ownership |
| Assuming GC closes native resources | GC does not deterministically dispose external resources | Explicitly stop/close/dispose native handles |
| Using FinalizationRegistry for critical cleanup | Finalization timing is nondeterministic | Explicit lifecycle cleanup |
| Calling `global.gc()` to fix growth | Masks retaining references and adds latency | Inspect heap snapshots and fix retention path |
| Increasing heap limit indefinitely | Delays OOM without fixing leak | Find retention, bound workload and set realistic limits |
| Disabling React Strict Mode | Hides effect lifecycle defects | Make effects idempotent with symmetric cleanup |
| Suppressing effect dependency lint | Can preserve stale closures and resources | Correct dependencies and cleanup semantics |
| Assuming unmount equals screen blur in navigation | Focused resources may remain active | Use navigation focus/blur lifecycle where required |
| Assuming JS heap is total mobile memory | Native allocations and image buffers are omitted | Profile JS and native memory separately |
| Taking production heap snapshots without controls | Snapshots can contain credentials and PII | Use authorized, restricted, sanitized diagnostic procedures |

## 12. Required lifecycle review questions

Before completing work that creates or changes a long-lived resource, the agent must answer:

1. Who owns this resource?
2. When is it acquired?
3. What exact event ends its lifetime?
4. How is it released on success?
5. How is it released on error?
6. How is it released on cancellation, timeout and shutdown?
7. Is cleanup idempotent?
8. Can repeated mount/start/reconnect create duplicates?
9. Does a closure or registry retain more data than needed?
10. What test or profile demonstrates that it is released?

If any answer is unknown, do not claim the lifecycle is complete. Investigate or document the limitation.

## Red Flags & Anti-Patterns

The following failures are especially relevant to this document's subject: **memory leaks lifecycle and garbage collection**. Apply these checks alongside the detailed rules above.

| What not to do | Why it is wrong | Correct alternative |
|---|---|---|
| Bypass the documented contract or boundary | The rule exists to protect a concrete correctness, security, maintainability, or operational property; bypassing it reintroduces that failure mode. | Follow the documented contract. If it does not fit, identify the conflict, document evidence, and propose a narrowly scoped change to the rule. |
| Copy an example without checking the current project context | Examples can be version-specific or depend on assumptions that do not hold in this repository. | Inspect the project profile, current implementation, dependency versions, and relevant tests before adapting an example. |
| Silence a warning or failure without fixing its cause | Suppression hides evidence and makes future regressions harder to diagnose. | Fix the root cause; if suppression is unavoidable, keep it narrow, explain it, and obtain the required review. |
| Add abstraction, configuration, or tooling without a demonstrated need | Unnecessary machinery increases cognitive load and creates additional failure modes. | Prefer the smallest design that satisfies current requirements; introduce reusable machinery only when a real repeated need is demonstrated. |
| Verify only the happy path | Boundary, failure, permission, lifecycle, and recovery defects remain undetected. | Test the relevant success, invalid, denied, empty, partial, failure, retry, and recovery cases for the change. |
| Claim compliance without evidence | A written rule or agent assertion does not prove the implementation follows it. | Provide concrete code inspection, test output, runtime evidence, or review findings appropriate to the claim. |
