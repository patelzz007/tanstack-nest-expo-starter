# 42 — Resource Efficiency, Small Memory Footprint & Capacity Discipline

**Status:** Mandatory engineering standard. Resource use must be bounded, measured and observable.  
**Applies to:** Node.js/NestJS, Next.js server and client runtimes, Expo/React Native, PostgreSQL, Redis, BullMQ, RabbitMQ, Kafka, CI jobs and supporting services.

A small memory footprint is not achieved by golfing code, prematurely optimizing every function or choosing the smallest dependency regardless of maintainability. It is achieved by understanding ownership, avoiding unnecessary work, bounding retained data and concurrency, selecting appropriate data structures, and measuring real workloads.

This document complements `19-performance-and-scalability.md`, `../05-delivery-documentation-and-operations/12-observability-and-operations.md`, `../02-platforms-and-technical-stack/09-messaging-and-jobs.md`, `../02-platforms-and-technical-stack/04-mobile-expo.md` and `../02-platforms-and-technical-stack/03-web-nextjs.md`.

## 1. Core resource principles

1. **Measure before optimizing.** Establish a reproducible baseline before claiming an improvement.
2. **Bound every resource.** Memory, CPU, sockets, connections, workers, queues, caches, buffers, retries, timers and in-flight requests need limits.
3. **Prefer streaming for large data.** Do not load an unbounded file, export, query result or message backlog into memory.
4. **Keep ownership explicit.** Every long-lived resource needs a clear owner and lifecycle.
5. **Avoid unnecessary retention.** Do not retain large objects, closures, request contexts, component trees or payloads longer than required.
6. **Use backpressure.** Producers must slow down or reject work when consumers cannot keep up.
7. **Do not optimize by weakening correctness or security.** Never remove validation, authorization, audit or transactional guarantees to save a small amount of CPU.
8. **Account for concurrency.** A per-request memory cost becomes a system memory problem when multiplied by concurrent requests/jobs.
9. **Design for graceful degradation.** Under pressure, reject, shed, queue or degrade work predictably rather than crashing unpredictably.
10. **Optimize total cost.** Consider memory, CPU, latency, network, database load, battery, bundle size and developer complexity together.

## 2. Establish resource budgets

For each deployable service/application, document where practical:

- Runtime and deployment memory limit.
- Expected steady-state heap/RSS range under representative load.
- Startup and peak memory during build, boot, migration and warm-up.
- Maximum request/body/upload size.
- Maximum response size and pagination size.
- Maximum concurrent requests and jobs.
- Database connection pool maximum and timeout.
- Redis/broker connection count.
- Queue backlog and retention policy.
- Cache maximum size/TTL/eviction policy.
- Maximum stream/buffer size.
- CPU/time budgets for expensive operations.
- Mobile bundle size and image/media memory considerations.

Budgets must come from measurement, deployment limits, product SLOs and capacity assumptions. Do not invent a universal heap limit for every project. A worker, API server, Next.js renderer and Expo device have different constraints.

When a budget is exceeded, define the expected behavior: reject with a safe response, apply backpressure, shed optional work, pause consumers, evict cache entries, scale, or alert. Do not let the process simply grow until the platform kills it.

## 3. Node.js and NestJS memory discipline

### Heap and object retention

- Avoid retaining request/response objects, ORM entities, large DTOs, uploaded buffers or full message payloads in singleton services after request completion.
- Do not store per-request mutable data in NestJS singleton providers. Use request-scoped providers only when necessary and understand their allocation/performance cost; prefer explicit method parameters or a carefully designed async context mechanism.
- Avoid unbounded module-level Maps, Sets, arrays and registries. Every long-lived collection needs a size bound, expiry/eviction policy and ownership.
- Do not use a cache without a maximum size and eviction strategy. TTL alone does not necessarily bound memory if the cache implementation retains expired entries until accessed or swept.
- Avoid caching large ORM result graphs. Cache minimal serialized projections with explicit size/TTL limits.
- Avoid retaining closures that capture large request-scoped objects.
- Avoid accumulating promises, results or error objects in arrays during large batch processing.
- Do not keep full stack traces or payloads in long-lived retry/dead-letter structures unless retention is deliberate and bounded.
- Avoid unnecessary object cloning, deep cloning and repeated serialization/deserialization on hot paths.
- Use efficient data shapes only when profiling demonstrates a benefit; do not trade clarity for speculative micro-optimization.

### Request and response handling

- Enforce body size limits before application-level parsing where possible.
- Bound JSON payload size, nesting depth and array lengths.
- Stream large uploads, downloads and exports; avoid `Buffer.concat` on unbounded input.
- Do not build giant in-memory CSV/PDF/JSON exports. Use streaming or chunked generation and upload directly to object storage when appropriate.
- Avoid returning unbounded relation graphs from ORM queries. Select only required columns and paginate nested collections.
- Use cursor pagination for large datasets where appropriate.
- Avoid loading all rows merely to calculate a count, export or batch update.
- Use database-side aggregation when it is more efficient and semantically correct.

### CPU and event loop

- Do not perform CPU-heavy work synchronously on the Node.js event loop when it can block unrelated requests.
- Move expensive image processing, compression, large report generation, cryptographic workloads or CPU-intensive transformations to bounded workers or worker threads where justified.
- Avoid unbounded `Promise.all()` over user-controlled collections. Use a concurrency limiter or chunked processing.
- Avoid recursive algorithms on unbounded input where stack growth can be excessive.
- Use streaming parsers for large input where appropriate.
- Monitor event-loop delay/utilization for latency-sensitive services.
- Do not use worker threads as a default for ordinary I/O-bound work; they have overhead and should solve a measured CPU-bound problem.

## 4. Database and connection resource discipline

- Configure explicit pool maximums, minimums, acquisition timeouts, idle timeouts and connection lifetime according to the driver and deployment topology.
- Calculate aggregate connection demand across replicas, workers, migrations, admin tools and serverless concurrency. A pool size that looks small per process can exceed PostgreSQL limits when multiplied by replicas.
- Never open a new database connection per request when a managed pool/client is the intended architecture.
- Always release manually acquired clients/connections in `finally` or the library's structured lifecycle API.
- Keep transactions short. Do not hold a transaction open while waiting for network calls, user input, queue processing or slow external services.
- Avoid N+1 queries and unbounded eager-loading.
- Select only required fields; avoid materializing large unused columns or binary blobs.
- Use indexes based on query plans and workload, not by adding indexes to every field.
- Use streaming/cursor APIs for large result sets when supported and safe.
- Set statement and lock timeouts for operations that can otherwise wait indefinitely, consistent with application requirements.
- Avoid unbounded retry loops after pool exhaustion; use bounded retries and backoff.
- Monitor pool saturation, wait time, active/idle connections, query duration and transaction duration.

## 5. Redis and cache discipline

- Every cache must define key ownership, key format, TTL, maximum size or eviction behavior, invalidation strategy and failure behavior.
- Avoid unbounded key cardinality caused by user-controlled key fragments, arbitrary filters or per-request unique keys.
- Avoid caching entire user/session/request objects when a small projection is sufficient.
- Use TTL with jitter where synchronized expiry could create a thundering herd.
- Avoid cache stampedes with request coalescing, locks or stale-while-revalidate where justified; locks must have expiry and safe ownership semantics.
- Do not use a cache as an accidental permanent datastore.
- Set Redis memory policy and maxmemory based on its role. Understand whether eviction is safe for the data being stored.
- Separate ephemeral cache data from durable queue/session/idempotency data where eviction would violate correctness.
- Monitor memory, evictions, key cardinality, hit ratio, latency and fragmentation.
- Avoid huge Redis values and expensive key scans in request paths.
- Do not call `KEYS` in production request paths; use bounded iteration/maintenance patterns such as `SCAN` with care.

## 6. BullMQ, RabbitMQ and Kafka resource discipline

- Set worker concurrency deliberately based on CPU, database pool capacity, downstream limits and per-job memory.
- Bound the number of in-flight jobs and prefetched messages.
- Use broker prefetch/consumer limits to avoid loading huge backlogs into process memory.
- Configure maximum message sizes and validate payload complexity.
- Process large payloads by reference (for example, an object-storage key) rather than embedding multi-megabyte content in messages.
- Keep message payloads small, versioned and explicit.
- Use bounded retry counts, exponential backoff and jitter. Avoid infinite retry loops.
- Define dead-letter retention and cleanup policies.
- Pause consumers or apply backpressure when downstream services or databases are saturated.
- Avoid spawning an unbounded number of child promises or per-message resources.
- Close workers, consumers, producers and broker connections during graceful shutdown.
- Avoid creating a producer/consumer connection for every message.
- Monitor queue depth, oldest message age, active jobs, failed jobs, retry rates, processing duration and consumer lag.
- Set per-job timeouts and cancellation behavior where the underlying library supports them.
- Make jobs idempotent so retries do not require keeping excessive state in memory.

## 7. Next.js and browser resource discipline

- Keep server-only dependencies out of client bundles.
- Avoid importing large libraries into client components when server-side execution or a smaller focused import is possible.
- Use dynamic imports for genuinely optional/heavy client features when they improve measured initial load; do not split everything into tiny chunks without reason.
- Avoid storing large datasets in React state when server pagination or virtualization is appropriate.
- Virtualize large lists/tables when rendering all rows causes measurable memory or rendering pressure.
- Avoid duplicating server data in TanStack Query, Zustand, component state and derived arrays.
- Set query cache `staleTime`, `gcTime`/cache retention and invalidation deliberately according to the installed TanStack Query version and data sensitivity.
- Avoid infinite query pagination without a page-retention strategy when users can scroll indefinitely.
- Avoid retaining large closures or stale data in long-lived event handlers.
- Revoke object URLs created with `URL.createObjectURL` when no longer needed.
- Cancel fetches and async work when the owning component/request is no longer relevant, using `AbortController` where supported.
- Clean up observers, event listeners, intervals and subscriptions in effects.
- Avoid expensive work during render and avoid unnecessary repeated transformations.
- Optimize images and media sizes; do not decode huge images when a thumbnail is sufficient.
- Review browser heap and detached DOM nodes for long-lived screens and navigation-heavy flows.

## 8. Expo / React Native resource discipline

- Avoid loading full-resolution images when thumbnails or resized assets suffice.
- Release media players, camera sessions, location watchers, sensors, sockets and native subscriptions when screens/app states no longer require them.
- Pause or stop expensive background activity when the app backgrounds, according to product requirements.
- Avoid storing large binary/base64 data in JS state or persistent key-value stores. Use files/object storage and references.
- Avoid unnecessary JSON serialization of large objects across the JS/native bridge.
- Keep lists virtualized and tune initial render/window sizes based on real device behavior.
- Avoid rendering thousands of rows at once.
- Use stable keys and avoid remounting large subtrees unnecessarily.
- Avoid large in-memory image caches without explicit limits and eviction.
- Test on lower-memory devices and realistic Android/iOS configurations, not only a high-end simulator.
- Monitor JS heap, native memory, image memory and app background/foreground behavior separately; a JS heap graph alone does not describe total app memory.
- Do not assume JavaScript garbage collection releases native resources automatically.

## 9. Build, bundle and dependency footprint

- Inspect production bundle output before adding large dependencies.
- Prefer focused imports and tree-shakeable packages where supported.
- Remove unused dependencies and duplicate libraries.
- Avoid shipping server SDKs, database drivers, admin clients or build tooling to browsers/mobile apps.
- Keep source maps and debug artifacts out of public production hosting unless intentionally protected and required.
- Use platform-specific entry points where they materially reduce bundle footprint without duplicating business logic.
- Avoid bundling multiple date, validation, icon, chart or utility libraries for overlapping use cases.
- Do not replace a maintained dependency with a home-grown implementation solely to save a few kilobytes if correctness/security/maintenance becomes worse.
- Establish bundle budgets from measured baselines and fail CI only for meaningful, explained thresholds.

## 10. Backpressure, queues and overload behavior

Backpressure is mandatory whenever producers can create work faster than consumers can safely process it.

- Define queue capacity, retention and overflow behavior.
- Bound in-memory pending work.
- Prefer durable broker queues over process-local arrays for work that must survive restarts.
- Do not accept unlimited work and hope the worker catches up.
- Apply per-tenant quotas where shared resources could be monopolized.
- Use load shedding for optional or low-priority work during overload.
- Return clear retryable/non-retryable errors when rejecting work.
- Avoid retrying immediately when a downstream dependency is failing.
- Use circuit breakers and bulkheads where isolation is useful.
- Keep health checks lightweight; readiness should reflect whether the service can safely accept work.

## 11. Measurement and profiling workflow

Before optimizing a resource problem:

1. Reproduce it with a repeatable workload.
2. Capture baseline RSS, heap used/total, external memory, array buffers, CPU, event-loop delay, connection counts, queue depth and relevant latency.
3. Identify whether growth is expected workload, cache growth, fragmentation, native allocation, retained objects or a leak.
4. Profile allocation/retention and identify retaining paths.
5. Make one targeted change.
6. Repeat the same workload and measurement window.
7. Compare steady-state, peak, throughput and latency—not only one memory number.
8. Verify no correctness, security or reliability regression.
9. Record the result and workload assumptions.

For Node.js, distinguish `heapUsed`, `heapTotal`, `external`, `arrayBuffers` and process RSS. RSS can remain high after objects are collected because the allocator/runtime may retain pages for reuse; that alone does not prove a leak. A continuously rising post-GC live heap under a stable workload is stronger evidence of retention.

Do not force garbage collection in production as a routine memory-management strategy. `--expose-gc` and manual `global.gc()` are diagnostic/test tools only when explicitly justified; they are not a substitute for fixing retention.

## 12. Red Flags & Anti-Patterns

| Red flag | Why it is wrong | Correct alternative |
|---|---|---|
| `Promise.all()` over an unbounded user collection | Allocates unbounded promises/results and overloads dependencies | Chunk work or use a bounded concurrency limiter |
| Loading all database rows into an array | Memory grows with dataset size and can exhaust the process | Pagination, cursor iteration, streaming or database-side aggregation |
| Caching without max size/eviction | Cache becomes an unbounded memory leak in practice | Define TTL plus size/cardinality/eviction policy |
| Keeping request data in singleton providers | Retains user data and causes cross-request contamination | Pass request data explicitly or use carefully scoped context |
| Large in-memory exports | Peak memory scales with export size | Stream output to storage or client |
| Unlimited queue prefetch/concurrency | Backlog is pulled into memory and downstreams are overwhelmed | Bound prefetch, worker concurrency and queue capacity |
| One DB pool per request | Connection explosion and resource churn | Reuse a process-level managed pool |
| Huge ORM include graphs | High allocation, transfer and serialization cost | Select minimal fields and fetch purpose-specific projections |
| Optimizing before measuring | Adds complexity and may worsen performance | Profile a representative workload first |
| Treating RSS as exact live heap | Runtime allocators and native memory affect RSS | Inspect heap, external memory, native allocations and trends |
| Calling `global.gc()` to “fix” a leak | Masks retention and adds pauses | Find and release retaining references/resources |
| Replacing readable code with clever micro-optimizations | Increases maintenance risk without proven benefit | Optimize only measured hot paths |
| Removing validation to reduce CPU | Converts performance work into a security vulnerability | Profile schema cost; optimize safely without removing trust-boundary validation |

## 13. Agent completion checklist

For resource-sensitive work, report:

- Which resource can grow, and who owns it?
- What is its explicit bound?
- What happens at the bound?
- How is work cancelled or released?
- What concurrency and backpressure limits apply?
- What is the expected memory/CPU/connection impact?
- What measurement or profile supports the optimization?
- What test verifies cleanup, bounded growth or overload behavior?
- What trade-off was made?

Do not claim “memory efficient” without measurements or a clear bounded-resource argument.

## Red Flags & Anti-Patterns

The following failures are especially relevant to this document's subject: **resource efficiency and memory footprint**. Apply these checks alongside the detailed rules above.

| What not to do | Why it is wrong | Correct alternative |
|---|---|---|
| Bypass the documented contract or boundary | The rule exists to protect a concrete correctness, security, maintainability, or operational property; bypassing it reintroduces that failure mode. | Follow the documented contract. If it does not fit, identify the conflict, document evidence, and propose a narrowly scoped change to the rule. |
| Copy an example without checking the current project context | Examples can be version-specific or depend on assumptions that do not hold in this repository. | Inspect the project profile, current implementation, dependency versions, and relevant tests before adapting an example. |
| Silence a warning or failure without fixing its cause | Suppression hides evidence and makes future regressions harder to diagnose. | Fix the root cause; if suppression is unavoidable, keep it narrow, explain it, and obtain the required review. |
| Add abstraction, configuration, or tooling without a demonstrated need | Unnecessary machinery increases cognitive load and creates additional failure modes. | Prefer the smallest design that satisfies current requirements; introduce reusable machinery only when a real repeated need is demonstrated. |
| Verify only the happy path | Boundary, failure, permission, lifecycle, and recovery defects remain undetected. | Test the relevant success, invalid, denied, empty, partial, failure, retry, and recovery cases for the change. |
| Claim compliance without evidence | A written rule or agent assertion does not prove the implementation follows it. | Provide concrete code inspection, test output, runtime evidence, or review findings appropriate to the claim. |
