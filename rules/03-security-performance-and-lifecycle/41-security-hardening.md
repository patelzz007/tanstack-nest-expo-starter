# 41 — Security Hardening & Secure-by-Default Engineering

**Status:** Mandatory cross-project standard. Security-sensitive changes require explicit threat analysis and security tests.  
**Applies to:** NestJS, Next.js, Expo / React Native, PostgreSQL, Prisma or other persistence adapters, Redis, BullMQ, RabbitMQ, Kafka, object storage, CI/CD, deployment and developer tooling.

This document is the detailed security companion to `10-security-auth-authorization.md`, `../02-platforms-and-technical-stack/20-object-storage.md`, `../02-platforms-and-technical-stack/28-runtime-validation.md`, `../01-architecture-and-domain-modeling/31-multi-tenancy-and-tenant-isolation.md`, `../02-platforms-and-technical-stack/09-messaging-and-jobs.md`, and `../04-quality-testing-and-verification/13-ci-cd-and-quality-gates.md`. Those documents remain authoritative for their specific designs; this file establishes the cross-cutting secure engineering baseline.

Security is not a final review step. It is a property of architecture, defaults, data flow, deployment, operations and tests. An AI agent must assume that every network boundary, client, dependency, queue, file, environment variable, administrator account and integration can be abused or compromised.

## 1. Non-negotiable security principles

1. **Deny by default.** Access is denied unless a specific, server-enforced policy grants it.
2. **Least privilege.** Every user, service, process, database role, token and CI identity receives only the permissions needed for its task.
3. **Server authority.** Browser and mobile clients are untrusted. Hiding a control, validating a form, or storing a role in client state is not authorization.
4. **Validate at trust boundaries.** Parse and constrain all externally controlled input before it enters trusted application logic. Use the repository's Zod boundary conventions.
5. **Authorize every object access.** Prevent IDOR/BOLA by checking the caller's access to the specific object, tenant, organization, branch and operation.
6. **Constrain resource consumption.** Every public or semi-trusted operation must have limits for payload size, time, concurrency, pagination, fan-out and cost.
7. **Fail safely.** Fail closed for authentication, authorization, tenant selection, signature verification and security policy evaluation. Never convert a security failure into success.
8. **Protect confidentiality and integrity.** Minimize collected data, restrict access, encrypt sensitive data in transit and at rest where supported, and prevent unauthorized modification.
9. **Make sensitive actions accountable.** Record security-relevant events without logging secrets or unnecessary personal data.
10. **Assume breach.** Design blast-radius limits, revocation, rotation, auditability, isolation and recovery.
11. **Security changes require tests.** A security control without negative tests is unverified.
12. **No silent weakening.** Never disable a security control to make tests, local development, migration or deployment pass.

## 2. Threat modelling before implementation

For every new externally reachable feature, authentication/authorization change, file flow, payment flow, webhook, queue consumer, tenant-aware operation, admin capability or infrastructure change, perform a proportionate threat model before coding.

Document:

- Assets: credentials, tokens, PII, tenant data, money, business records, signing keys, infrastructure and availability.
- Actors: anonymous visitor, authenticated user, tenant member, tenant administrator, platform operator, service identity, compromised account, malicious tenant, compromised dependency and insider.
- Entry points: HTTP routes, GraphQL if present, WebSockets, deep links, file uploads, webhooks, queue topics, scheduled jobs, admin screens, CLI scripts and CI workflows.
- Trust boundaries: browser/mobile to API, API to database, tenant to tenant, service to service, broker to consumer, application to object storage, CI to deployment.
- Abuse cases: spoofing, tampering, repudiation, information disclosure, denial of service, privilege escalation and elevation across tenants.
- Controls: validation, authentication, authorization, isolation, limits, encryption, logging, alerting and recovery.
- Residual risks: what remains, why it is acceptable, and who must approve it.

Use a lightweight STRIDE-style analysis when appropriate. Do not mechanically produce a threat-model document for every trivial text change; do not skip it for material risk. Record meaningful decisions in an ADR or feature security notes.

### Red flags & anti-patterns

| Never do this | Why it is wrong | Correct alternative |
|---|---|---|
| Add a public endpoint and assume it is harmless | Attackers can automate abuse and exploit future behavior | Define exposure, auth, rate limits, validation and resource budgets first |
| Treat obscurity as access control | URLs, IDs and frontend routes are discoverable | Enforce authorization server-side on every request |
| Threat-model only after implementation | Architecture may already make isolation or least privilege difficult | Identify trust boundaries and abuse cases before choosing the design |
| Claim a feature is secure because it uses HTTPS | Transport encryption does not fix authorization, injection, data leaks or unsafe business logic | Review the complete data and control flow |

## 3. Authentication, sessions and credentials

Follow `10-security-auth-authorization.md` for the repository's selected authentication architecture. Do not invent a second session/token system.

### Required controls

- Use a maintained authentication implementation and supported cryptographic primitives. Do not implement password hashing, token signing, OAuth, OIDC, WebAuthn or cryptography from scratch.
- Passwords must be hashed with a current, appropriately configured password-hashing algorithm (for example Argon2id where supported). Never encrypt passwords reversibly or store plaintext passwords.
- Use unique salts via the approved password-hashing library. Evaluate work factors against production hardware and upgrade them deliberately.
- Enforce credential policy based on current product and threat requirements; avoid arbitrary composition rules that encourage predictable passwords. Support breached-password screening where appropriate.
- Apply rate limits and abuse detection to sign-in, registration, password reset, MFA, verification, token refresh and recovery flows.
- Prevent account enumeration. Keep externally visible responses sufficiently consistent while retaining safe internal diagnostics.
- Use short-lived access tokens where token-based auth is selected. Define refresh rotation, reuse detection, revocation, expiry, audience, issuer, algorithm allow-list and key rotation.
- Validate token signature, issuer, audience, expiry, not-before, token type and required claims. Never accept an algorithm chosen by an untrusted token header.
- Do not put secrets, passwords, refresh tokens, sensitive PII or mutable authorization truth in JWT claims.
- Treat role/permission claims as potentially stale. Re-check high-risk authorization against authoritative server-side state.
- Store browser session cookies with `HttpOnly`, `Secure` in production, appropriate `SameSite`, narrow `Path` and appropriate domain scope. Prefer host-only cookies unless cross-subdomain sharing is required and justified.
- Rotate session identifiers after authentication and privilege changes. Invalidate sessions on logout, credential reset, account compromise and relevant security events.
- Protect cookie-authenticated state-changing requests against CSRF using an appropriate strategy; `SameSite` alone is not a universal CSRF defense.
- Never put session identifiers or refresh tokens in URLs, query strings, analytics events, crash reports or ordinary logs.
- Do not store highly sensitive credentials in browser local storage when an HttpOnly cookie-based design is viable. Document the chosen browser token-storage threat model.
- Mobile secure storage must use platform-backed Keychain/Keystore facilities through maintained libraries. AsyncStorage and ordinary preferences are not secret vaults.
- Biometric checks are a local convenience/unlock factor, not a substitute for server authentication or authorization.
- Provide secure account recovery, session/device management and revocation behavior.

### Password reset and verification

- Use cryptographically secure, high-entropy, single-use tokens.
- Store only a verifier/hash of reset tokens when feasible.
- Expire tokens quickly and invalidate them after use or a newer request.
- Avoid revealing whether an account exists.
- Do not automatically authenticate a user after a password reset unless the security design explicitly justifies it.
- Revoke or rotate existing sessions according to the documented policy.
- Never log reset URLs or tokens.

### MFA and elevated operations

- Support MFA for privileged accounts when product risk warrants it.
- Require recent re-authentication or step-up authentication for high-impact actions such as changing payout details, exporting sensitive data, changing MFA, issuing API credentials or deleting an organization.
- Recovery codes must be high entropy, single-use, stored safely and revocable.
- Make MFA enrollment, removal and recovery auditable.

## 4. Authorization, object access and multi-tenancy

`10-security-auth-authorization.md` and `../01-architecture-and-domain-modeling/31-multi-tenancy-and-tenant-isolation.md` contain the project's detailed authorization and tenant model. This section reinforces the minimum security bar.

- Authenticate the principal before protected operations.
- Authorize the exact action on the exact resource, not merely the route or resource type.
- Enforce tenant/org/location scope in the query or data-access boundary, not only after fetching a record.
- Derive tenant context from the approved authenticated route/credential context. Never trust a client-supplied `tenantId`, `organizationId`, `role`, `ownerId`, `isAdmin` or permission array as authority.
- For object identifiers, prevent BOLA/IDOR: possession of a UUID or opaque ID is never proof of access.
- Use consistent not-found behavior where revealing resource existence would leak cross-tenant information.
- Ensure list, search, export, count, aggregate, autocomplete, download, attachment and background-job paths apply the same tenant scope as detail endpoints.
- Check authorization again inside asynchronous jobs. A job payload is not a permanent grant of authority.
- Define what happens when a user's membership or permission is revoked while a job is queued or executing.
- Keep platform administration separate from tenant administration. Support access must be explicit, scoped, time-limited, attributable and audited.
- If PostgreSQL RLS is enabled, use a non-superuser, non-`BYPASSRLS` runtime role; force RLS where required; set tenant context safely per transaction/connection; reset pooled connection state; test missing context and cross-tenant access.
- Never rely on RLS alone when application-level authorization is also required. Never rely on application filtering alone where RLS is an adopted defense-in-depth control.
- Test tenant isolation with at least two tenants and users with different roles. Include joins, nested relations, raw SQL, reports, background jobs and exports.

### Required negative tests

- User A cannot read, update, delete, export or infer User B's protected object.
- Tenant A cannot access Tenant B data through detail, list, search, count, relation, file, queue or reporting paths.
- A member cannot gain privileges by modifying request body, headers, URL, local storage or JWT payload.
- A revoked user cannot continue a privileged action through a stale session or queued job contrary to the documented revocation policy.
- A system/admin path cannot accidentally bypass tenant scope.

## 5. Input validation and injection prevention

Validate all untrusted inputs with bounded schemas at the boundary. Validation must include semantic constraints, not only primitive types.

- Validate route params, query params, headers used by the application, body, cookies, webhook payloads, broker messages, environment variables, uploaded metadata and third-party responses.
- Set maximum string lengths, array lengths, object sizes, numeric ranges, pagination limits and nesting depth where applicable.
- Reject unexpected properties for security-sensitive commands where strict schemas are appropriate. Do not silently accept fields such as `role`, `tenantId`, `price`, `ownerId` or `status` when the caller is not authorized to set them.
- Normalize identifiers and canonicalize values consistently before authorization and uniqueness checks.
- Use parameterized SQL and ORM query APIs. Never concatenate untrusted input into SQL, shell commands, file paths or dynamic code.
- Avoid raw SQL unless necessary; when used, parameterize values and review identifier interpolation separately because SQL identifiers generally cannot be bound as values.
- Never use `eval`, `new Function`, dynamic code execution or unsafe template compilation on untrusted input.
- Prevent mass assignment: map allowed command fields explicitly; do not spread arbitrary request objects into persistence models.
- Validate enum-like values against authoritative schemas. Do not accept arbitrary role names, sort fields, filter operators or include paths.
- Allow-list sort columns and filter operations. Never pass client-controlled ORM field names directly into dynamic query builders.
- Avoid unsafe regular expressions on untrusted input. Bound input size and avoid catastrophic-backtracking patterns (ReDoS).
- Use context-appropriate output encoding. Do not assume input validation alone prevents XSS.

## 6. Web security — Next.js and browser applications

- Keep server-only modules, database clients, private environment variables and secrets out of client component dependency graphs.
- Mark server-only modules using the framework's supported server-only mechanism where available.
- Treat every Server Action, Route Handler, API route, server function and mutation endpoint as a public API boundary: validate input, authenticate, authorize, rate-limit and enforce CSRF/origin protections as applicable.
- Never assume a Server Action is private because it is called by a component.
- Do not serialize secrets or unnecessary PII into React Server Component payloads, HTML, hydration data, page props or client caches.
- Use a restrictive Content Security Policy appropriate to the app. Avoid broad `unsafe-eval` and `unsafe-inline`; if framework constraints require exceptions, document the exact directive, scope and compensating control.
- Set appropriate security headers: CSP, HSTS in production, `X-Content-Type-Options: nosniff`, frame-ancestors / clickjacking protection, a deliberate Referrer-Policy and an appropriate Permissions-Policy.
- Configure CORS with explicit trusted origins, methods and headers. Never use wildcard origins with credentials.
- Do not treat CORS as authentication or authorization.
- Prevent open redirects by validating redirect destinations against an allow-list or using safe relative paths.
- Avoid rendering untrusted HTML. If rich HTML is a product requirement, sanitize with a maintained allow-list sanitizer and test dangerous payloads.
- Avoid unsafe URL schemes (`javascript:`, unexpected `data:`) in links, redirects and media sources.
- Protect against clickjacking and framing where relevant.
- Do not expose stack traces, environment details, internal hostnames, SQL errors or framework diagnostics to end users.
- Ensure caching is authorization-aware. Never publicly cache personalized or tenant-specific responses. Explicitly opt sensitive responses out of shared caches.
- Review Next.js caching, fetch caching, route caching and CDN behavior for cross-user/cross-tenant data leakage.
- Ensure logout, permission changes and data mutations invalidate relevant cached data.
- Avoid putting sensitive values in URLs because URLs are copied into browser history, referrers, logs and analytics.

## 7. API and network boundary security

- Set explicit request body and upload size limits.
- Set request timeouts and upstream timeouts. Do not permit unbounded waiting on external services.
- Apply rate limits by identity, IP/network and operation risk as appropriate; consider distributed rate limiting for horizontally scaled deployments.
- Apply stricter limits to login, password recovery, OTP, search, exports, expensive reports, file processing and AI/compute-heavy endpoints.
- Use pagination with a hard maximum page size. Prefer cursor pagination for large or frequently changing datasets.
- Bound query complexity, filter count, sort count, include depth and response size.
- Use allow-listed HTTP methods and content types.
- Validate `Content-Type` and reject malformed or unexpected payloads.
- Configure trusted proxy behavior explicitly. Do not trust arbitrary `X-Forwarded-For` or forwarded headers from untrusted clients.
- Apply timeouts, retries with jitter and circuit breaking to outbound dependencies where appropriate. Retries must be bounded and safe for the operation's idempotency semantics.
- Prevent SSRF: validate destination schemes and hosts, block loopback/private/link-local/metadata ranges where not explicitly required, re-check resolved IPs, defend against DNS rebinding, restrict redirects and enforce egress controls. A hostname allow-list alone may be insufficient if DNS resolution is not controlled.
- Do not allow users to provide arbitrary callback URLs, webhook destinations or image-fetch URLs without SSRF controls.
- Use TLS with certificate validation. Never disable certificate validation to fix development or production connectivity.

## 8. PostgreSQL and persistence security

- Use separate database roles for migrations, runtime application access, reporting and operational administration where appropriate.
- Runtime roles must not own tables unnecessarily, be superusers or have `BYPASSRLS` when RLS is part of the security model.
- Grant only required schema/table/sequence/function privileges.
- Keep migration credentials separate from runtime credentials.
- Never expose database ports publicly unless there is an explicit, secured operational requirement.
- Require TLS for database connections across untrusted networks.
- Use parameterized queries. Review raw SQL, stored procedures, dynamic identifiers and JSON-path operations.
- Enforce important invariants with database constraints: foreign keys, unique constraints, check constraints, not-null constraints and appropriate indexes.
- Do not rely exclusively on application validation for race-sensitive uniqueness, ownership or state invariants.
- Avoid leaking raw database errors to clients.
- Ensure backup encryption, access control, retention and restore testing.
- Treat database dumps and snapshots as sensitive production data.
- Mask or synthesize data for local development and test environments; do not copy production PII into developer laptops without explicit approval and safeguards.
- Review query plans and lock behavior for expensive or attacker-amplifiable queries.
- Use transaction-scoped tenant context with connection pools; never leave session-level tenant state on a connection that can be reused by another request.

## 9. Redis, BullMQ, RabbitMQ and Kafka security

- Keep brokers and Redis on private networks. Do not expose unauthenticated management ports to the public internet.
- Enable authentication and TLS where supported and required by the deployment boundary.
- Use separate identities/credentials and least-privilege ACLs per service, topic, queue or keyspace where supported.
- Do not reuse one all-powerful broker credential across every application and environment.
- Validate every message payload at consumer ingress using the shared Zod contract or the project's approved runtime schema.
- Treat message headers, routing keys, topic names, correlation IDs and payload fields as untrusted input unless authenticated and integrity-protected by the transport design.
- Authorize the operation at execution time where the action depends on current user/tenant permissions.
- Enforce tenant context in message envelopes and verify it against trusted producer identity or signed context; do not trust arbitrary tenant IDs in messages.
- Use idempotency keys and durable deduplication for operations that may be delivered more than once.
- Bound message size, processing time, concurrency, retry count and retry delay.
- Configure dead-letter handling and alerting; do not silently discard poison messages.
- Avoid logging full message payloads where they contain PII, credentials or business secrets.
- Rotate broker credentials and document revocation procedures.
- Restrict Kafka topic ACLs and consumer groups; avoid wildcard permissions in production.
- Restrict RabbitMQ vhosts, exchanges, queues and management UI access.
- Restrict Redis commands and key patterns using ACLs where supported; never assume Redis is safe because it is “only a cache.”
- Do not use Redis as the sole durable source of truth for critical business records unless the architecture explicitly chooses and operates it as such.

## 10. File upload, object storage and downloads

Follow `../02-platforms-and-technical-stack/20-object-storage.md` and enforce:

- Allow-list required file types and validate content using signatures/magic bytes where feasible; never trust filename extensions or client MIME types alone.
- Enforce maximum size, dimensions, duration, page count and decompressed size as appropriate.
- Generate server-side object keys. Never use an untrusted filename as a filesystem path or storage key without safe normalization.
- Store uploads outside executable/public web roots or in private object storage by default.
- Use short-lived, narrowly scoped presigned URLs; bind method, object key, content type and size where supported.
- Verify ownership and tenant scope before issuing upload/download URLs.
- Prevent path traversal, archive bombs, decompression bombs, polyglot files and malicious document/image processing.
- Scan or quarantine files when the threat model requires malware scanning.
- Re-encode or transcode untrusted media with maintained tools when appropriate; do not serve active content inline by default.
- Set safe `Content-Disposition` and `X-Content-Type-Options` headers for downloads.
- Do not expose bucket credentials or permanent public write permissions to clients.
- Clean up abandoned multipart uploads and orphaned objects through bounded, observable jobs.

## 11. Webhooks and third-party integrations

- Verify webhook signatures against the raw request body exactly as required by the provider.
- Use constant-time comparison for secret/signature comparisons through maintained libraries.
- Enforce timestamp tolerance and replay protection where the provider protocol supports it.
- Make webhook processing idempotent using provider event IDs and durable uniqueness constraints.
- Return acknowledgements only according to a deliberate retry strategy; do not acknowledge before durable acceptance if the event could otherwise be lost.
- Validate payload schemas after signature verification.
- Never trust a provider payload to authorize access to an internal tenant/resource without resolving and checking the relationship server-side.
- Store integration secrets encrypted or in a managed secret store, with scoped access and rotation.
- Apply timeouts, bounded retries and circuit breakers to outbound calls.
- Allow-list outbound destinations and defend webhook delivery against SSRF and DNS rebinding.
- Do not blindly follow redirects when sending credentials or sensitive payloads.

## 12. Secrets, environment and cryptography

- Never commit secrets, private keys, tokens, certificates, production connection strings or real credentials.
- Treat `NEXT_PUBLIC_*`, `EXPO_PUBLIC_*`, browser bundles, mobile bundles, source maps and client-visible configuration as public.
- Keep server-only secrets out of client imports and serialized props.
- Use a managed secret store or protected deployment secret mechanism for production secrets.
- Separate secrets by environment and service. Do not reuse production secrets in local/test/preview environments.
- Validate required environment variables at startup and fail fast with a safe error that names the missing variable, not its value.
- Never print environment objects or secret values in logs.
- Rotate secrets after suspected exposure and provide a documented procedure.
- Use maintained cryptographic libraries. Do not design custom encryption, hashing, signatures, random generators or key derivation.
- Use cryptographically secure randomness for tokens, reset codes, identifiers requiring unpredictability and nonces.
- Use authenticated encryption modes through a maintained library when application-level encryption is needed.
- Store keys separately from ciphertext; define key versioning, rotation and recovery.
- Do not hardcode encryption keys or derive them from public app configuration.
- Avoid home-grown “encryption” such as Base64, XOR or reversible string transformations.

## 13. Dependency and software supply-chain security

- Pin and review dependency changes through the repository's lockfile and package-manager policy.
- Prefer maintained packages with a clear owner, release history, security process and minimal transitive footprint.
- Before adding a dependency, justify why native/platform/existing tooling is insufficient.
- Review install scripts and postinstall behavior for new dependencies.
- Run dependency vulnerability scanning in CI on a defined schedule and on relevant changes.
- Review license and provenance constraints where applicable.
- Use trusted registries and protect package-manager configuration from credential leakage.
- Avoid dependency confusion by using explicit scopes/registries and correct package naming.
- Protect release workflows and publishing credentials.
- Use provenance/signing/attestation capabilities where the deployment ecosystem supports them and the threat model warrants them.
- Update vulnerable dependencies deliberately; do not blindly apply major upgrades without compatibility testing.
- Do not suppress vulnerability findings without an owner, rationale, severity assessment and expiry/review date.
- Treat transitive dependencies as part of the attack surface.

## 14. CI/CD and repository security

- Protect default branches with required reviews and status checks.
- Use least-privilege CI tokens and narrowly scoped permissions per workflow/job.
- Pin third-party CI actions to immutable commit SHAs where supported by the platform's security guidance; review updates intentionally.
- Do not expose deployment secrets to untrusted pull-request code or fork workflows.
- Separate build/test workflows from privileged deployment workflows.
- Require approval for production deployments and sensitive environment access.
- Avoid running untrusted PR scripts with privileged credentials.
- Prevent artifact and cache poisoning across trust boundaries; do not share writable caches between untrusted and privileged workflows without isolation.
- Protect release tags, package publishing and signing keys.
- Scan source, dependencies, containers and IaC as appropriate to the project.
- Generate SBOMs where useful for release and incident response.
- Keep build images minimal, patched and non-root where practical.
- Never bake secrets into Docker layers, image arguments, build logs or artifacts.
- Use immutable deployment artifacts and verify what is deployed matches what was reviewed.

## 15. Logging, audit and privacy

- Log security-relevant events: authentication success/failure, authorization denial, credential changes, privilege changes, sensitive exports, admin actions, tenant support access, webhook verification failures and suspicious rate-limit behavior.
- Include stable event type, timestamp, actor/service identity, target identifier where safe, request/correlation ID, tenant scope where safe, outcome and reason category.
- Do not log passwords, access/refresh tokens, session IDs, API keys, private keys, authorization headers, full payment data or raw secrets.
- Minimize PII in logs. Prefer stable internal IDs or masked values over full personal data.
- Sanitize untrusted log fields to prevent log injection and control-character abuse.
- Protect audit logs from ordinary application mutation; restrict read access and define retention.
- Do not make an audit log a dumping ground for complete request/response bodies.
- Ensure errors returned to clients are safe and stable while internal logs preserve useful diagnostics without sensitive payloads.
- Define retention, deletion and access policies for personal data in accordance with applicable legal and product requirements. Do not invent compliance claims.

## 16. Availability and abuse resistance

Security includes availability. Every externally triggered path must have explicit resource bounds.

- Bound request size, query complexity, pagination, concurrency, fan-out, job duration, retry count and downstream timeouts.
- Apply rate limits and quotas to expensive actions.
- Use queue backpressure and bounded worker concurrency.
- Prevent unbounded in-memory buffering of uploads, streams and broker messages.
- Apply circuit breakers or load shedding where appropriate.
- Avoid retry storms; use exponential backoff with jitter and retry budgets.
- Protect expensive password hashing and cryptographic operations from unauthenticated amplification.
- Limit export/report generation and use asynchronous processing for expensive tasks.
- Ensure one tenant cannot exhaust shared resources and starve others; use tenant-aware quotas where needed.
- Test overload behavior and graceful degradation.

## 17. Security verification and release gate

For each security-sensitive change, add tests for both allowed and denied cases. Depending on risk, verify:

- Authentication missing, expired, malformed, revoked and wrong-audience credentials.
- Authorization for each role/action/resource relationship.
- Cross-tenant access attempts across all relevant paths.
- Input tampering, mass assignment and schema rejection.
- SQL/command injection and unsafe dynamic query inputs.
- CSRF, CORS and origin behavior where relevant.
- XSS and unsafe HTML/URL handling where relevant.
- Rate-limit behavior and resource bounds.
- Webhook signature failure, replay and duplicate delivery.
- Queue message validation, tenant scope, retries and poison messages.
- File upload type/size/path and authorization restrictions.
- Cache isolation and sensitive response caching.
- Secret absence from client bundles, logs, source maps and artifacts.
- RLS behavior with missing context and pooled connections.

Run dependency/security scans and review findings. A clean scanner report does not prove application security; manual threat review and targeted tests remain required.

## 18. Red Flags & Anti-Patterns

| Red flag / prohibited behavior | Why it is wrong | Correct alternative |
|---|---|---|
| Trusting frontend role checks | Client code is modifiable and bypassable | Enforce policy on the server for every operation |
| Accepting `tenantId`, `role`, `ownerId` or price from client as authority | Enables scope/privilege/price tampering | Derive identity and scope from trusted server state; recompute sensitive values |
| Fetching a resource globally then checking ownership inconsistently | Creates IDOR and data-leak paths | Scope the data access query and enforce a policy for the exact object |
| Using UUIDs as authorization | Unpredictability is not permission | Authorize every object access |
| Putting secrets in `NEXT_PUBLIC_*` or `EXPO_PUBLIC_*` | Values are shipped to users | Keep secrets server-side; use public config only for public values |
| Storing tokens in URLs | URLs leak through logs, history and referrers | Use secure cookies or approved secure token storage |
| Using local storage as a secret vault | Same-origin script can read it; mobile AsyncStorage is not secure storage | Use HttpOnly cookies or platform secure storage based on platform threat model |
| Disabling TLS verification | Enables interception and impersonation | Fix trust chain and certificate configuration |
| Wildcard CORS with credentials | Broadens cross-origin credential exposure | Explicit origin allow-list and proper CSRF controls |
| Treating CORS as access control | Non-browser clients bypass CORS | Authenticate and authorize at the API |
| Dynamic SQL/ORM fields from user input | Injection and unintended data access | Allow-list identifiers/operators and parameterize values |
| Spreading request body into ORM create/update | Mass assignment can change protected fields | Explicitly map permitted fields |
| Unlimited upload/body/query size | Enables memory exhaustion and DoS | Enforce limits at proxy, framework and application layers |
| Arbitrary URL fetching | SSRF can reach internal services and metadata endpoints | Strict destination validation, DNS/IP checks, egress restrictions and redirect control |
| Trusting webhook payload without signature verification | Attackers can forge business events | Verify raw-body signature, timestamp and replay/idempotency controls |
| Retrying non-idempotent jobs blindly | Can duplicate charges, emails or state changes | Idempotency keys, durable deduplication and bounded retries |
| Exposing Redis/broker management publicly | Enables data theft, command execution or service disruption | Private networking, auth, TLS and least-privilege ACLs |
| Logging request bodies indiscriminately | Leaks credentials and PII | Structured allow-listed security logs with redaction |
| Using production data in local fixtures | Expands exposure and retention risk | Synthetic or properly masked datasets |
| Ignoring a high/critical dependency finding | Known vulnerable code remains exploitable | Assess, patch/mitigate, document and track to closure |
| Broad security exception with no expiry | Temporary bypass becomes permanent | Narrow exception with owner, rationale, mitigation and expiry |
| Claiming secure because a scanner passes | Scanners miss business-logic flaws | Combine threat modelling, code review, tests and scanning |

## 19. Security exception policy

No AI agent may unilaterally weaken authentication, authorization, tenant isolation, cryptography, secret handling, security headers, RLS, rate limits on sensitive endpoints, or CI security gates.

A proposed exception must include:

- Exact rule and code/config scope.
- Business/technical reason.
- Threat and impact assessment.
- Compensating controls.
- Tests proving the remaining boundary.
- Named human approver/owner.
- Expiry or review date.
- Rollback/remediation plan.

If the user has not approved a material security trade-off, stop and ask. Do not silently ship the weaker option.

## 20. Agent completion checklist

Before completing security-relevant work, state:

- Which assets and trust boundaries were considered?
- Which threats/abuse cases were identified?
- Where is authentication enforced?
- Where is object-level authorization enforced?
- How is tenant scope derived and enforced?
- Which inputs are validated and bounded?
- Which secrets or sensitive fields are handled?
- What resource limits prevent abuse?
- Which audit/security events are recorded?
- Which negative tests were added and run?
- Which scans were run, and what remains unresolved?
- Were any exceptions required? Who approved them?

Do not claim “secure” as an absolute. Report the controls implemented, evidence collected and residual risks honestly.

## Red Flags & Anti-Patterns

The following failures are especially relevant to this document's subject: **security hardening**. Apply these checks alongside the detailed rules above.

| What not to do | Why it is wrong | Correct alternative |
|---|---|---|
| Bypass the documented contract or boundary | The rule exists to protect a concrete correctness, security, maintainability, or operational property; bypassing it reintroduces that failure mode. | Follow the documented contract. If it does not fit, identify the conflict, document evidence, and propose a narrowly scoped change to the rule. |
| Copy an example without checking the current project context | Examples can be version-specific or depend on assumptions that do not hold in this repository. | Inspect the project profile, current implementation, dependency versions, and relevant tests before adapting an example. |
| Silence a warning or failure without fixing its cause | Suppression hides evidence and makes future regressions harder to diagnose. | Fix the root cause; if suppression is unavoidable, keep it narrow, explain it, and obtain the required review. |
| Add abstraction, configuration, or tooling without a demonstrated need | Unnecessary machinery increases cognitive load and creates additional failure modes. | Prefer the smallest design that satisfies current requirements; introduce reusable machinery only when a real repeated need is demonstrated. |
| Verify only the happy path | Boundary, failure, permission, lifecycle, and recovery defects remain undetected. | Test the relevant success, invalid, denied, empty, partial, failure, retry, and recovery cases for the change. |
| Claim compliance without evidence | A written rule or agent assertion does not prove the implementation follows it. | Provide concrete code inspection, test output, runtime evidence, or review findings appropriate to the claim. |
