# 44 — SEO, Content Quality, Search Intent and Discoverability Standards

## 0. Purpose and authority

This document defines the engineering and editorial standard for search-engine discoverability and high-quality public content. It applies to public, indexable web experiences, marketing pages, product pages, documentation, editorial content, public resource pages, and any other content whose intended audience may discover it through search.

SEO is not a trick for manipulating rankings. It is the disciplined practice of making useful, accurate, original content technically accessible and understandable to people and search systems. The primary audience is the human reader. Search visibility is an outcome of serving a real need clearly and reliably, not a reason to publish low-value pages.

This document is mandatory when creating or materially changing public web content, routing, metadata, structured data, sitemap/robots behavior, canonicalization, internationalization, rendering strategy, or internal-link architecture. Read it alongside:

- `../02-platforms-and-technical-stack/03-web-nextjs.md` for Next.js rendering, metadata APIs, route behavior, images and fonts.
- `../02-platforms-and-technical-stack/07-ui-system.md` and `38-design-rules.md` for visual hierarchy, typography, responsive behavior and accessible interfaces.
- `../05-delivery-documentation-and-operations/14-documentation.md` for documentation structure and writing quality.
- `../03-security-performance-and-lifecycle/19-performance-and-scalability.md` for performance budgets and measurement.
- `35-anti-slop-design-audit.md` for rendered-page review.
- `../03-security-performance-and-lifecycle/41-security-hardening.md` for security and privacy boundaries.
- `../04-quality-testing-and-verification/18-definition-of-done.md` for completion gates.

SEO applicability is determined by page purpose, not by framework. Private dashboards, authenticated account pages, admin screens, internal APIs and native-only Expo screens are not automatically SEO targets. Do not make private content public or indexable merely to satisfy a checklist.

## 1. Non-negotiable principles

1. **People first:** content must satisfy a clearly identified reader need before keyword considerations.
2. **Originality:** do not publish copied, lightly paraphrased, templated or mass-produced pages that add no meaningful value.
3. **Relevance:** every indexable page must have a clear purpose, audience and search intent.
4. **Accuracy:** factual, legal, financial, medical, safety, product and comparative claims require appropriate evidence and review.
5. **Clarity:** use plain, precise language, informative headings, concise paragraphs and concrete examples.
6. **Discoverability:** public pages must have crawlable links, intentional metadata, correct status codes and a deliberate indexation policy.
7. **Semantic structure:** use HTML elements according to their meaning, not their visual appearance.
8. **Accessibility:** do not hide meaningful information from assistive technology or rely on visual styling alone to convey structure.
9. **Performance:** avoid SEO implementations that create excessive JavaScript, render-blocking assets, layout shifts or slow server responses.
10. **Honesty:** metadata, structured data, titles, snippets and page content must accurately represent what users can see.
11. **No ranking guarantees:** never claim that a change guarantees rankings, traffic, rich results or indexing.
12. **Measurement:** establish a baseline and use actual crawl, indexing, performance and search data where available. Do not fabricate SEO scores or results.
13. **No dark patterns:** never deceive crawlers, users, reviewers or platform policies.
14. **No content padding:** do not add paragraphs, FAQs, headings or keywords solely to increase word count.
15. **No silent indexation:** every route must have an intentional indexability decision.

## 2. Applicability and page classification

Before implementing SEO, classify each route.

| Page class | Typical examples | Default search policy |
|---|---|---|
| Public marketing | Home, features, pricing, about | Usually indexable when complete and useful |
| Public editorial | Articles, guides, tutorials | Usually indexable when original and valuable |
| Public product/catalogue | Product or category pages | Depends on uniqueness, availability and business intent |
| Public transactional | Checkout, payment return, invitation acceptance | Usually noindex or otherwise excluded from search |
| Authentication | Login, registration, password reset | Usually noindex |
| Private application | Dashboard, account, admin, internal reports | Must not be publicly indexable; enforce access control independently |
| Search/filter results | Internal search, faceted filters, sort permutations | Deliberate canonical/noindex/crawl policy required |
| Utility/error | 404, 500, callback, health | Not indexable as ordinary content |
| Native Expo screen | React Native screen | Not a web SEO page; consider ASO/deep-link requirements separately |

Do not use `robots.txt` as an access-control mechanism. A disallowed URL can still be discovered from links, and robots rules do not protect confidential content. Authentication and authorization must protect private resources regardless of indexing directives.

Maintain a route inventory for substantial sites. Each public route should have an owner, page purpose, target audience, indexability decision, canonical policy, metadata source and content status.

## 3. Search intent and audience research

Before writing or optimizing a page, identify:

- The intended audience and their level of knowledge.
- The task, question or decision the visitor is trying to complete.
- The dominant intent: informational, navigational, commercial investigation, transactional, or a justified combination.
- The expected next action after reading.
- The information the reader needs to make progress.
- The page's unique contribution compared with existing site content and credible alternatives.
- The evidence, expertise or first-hand experience available to support the page.

Do not select a keyword first and invent a page around it. Start with a real user need; then use query language to understand how people express that need.

### 3.1 Search research discipline

When search data or research tools are available:

- Review representative queries, not only one high-volume phrase.
- Distinguish query intent from superficial keyword similarity.
- Review the actual search results to understand the expected content format and competing interpretations.
- Identify unanswered subquestions and genuine information gaps.
- Use customer support questions, product usage, interviews, analytics and internal search data where appropriate.
- Record the date and source of research for decisions likely to change.
- Treat search-volume and difficulty estimates as estimates, not facts.
- Do not assume that a high-volume query is commercially or editorially relevant.

Do not scrape, copy or lightly rewrite competitor content. Competitor pages may help identify reader expectations and gaps; they are not source material to imitate.

### 3.2 One primary purpose per page

Each indexable page must have one clear primary purpose. It may answer related subquestions, but it must not combine unrelated topics merely to target more keywords.

Avoid creating multiple pages that target the same intent with nearly identical content. Consolidate overlapping pages or differentiate them with genuinely distinct audiences, tasks, scope or evidence.

## 4. Content originality and information gain

Every substantive public page must contribute something useful beyond a rephrasing of what is already widely available.

Possible sources of genuine value include:

- First-hand product or operational experience.
- Original research, measurements or analysis.
- Verified examples and reproducible demonstrations.
- Clear explanations of complex concepts.
- Practical workflows and decision criteria.
- Accurate comparisons with transparent methodology.
- Original diagrams, photographs, illustrations or datasets.
- Lessons learned, limitations and failure cases.
- Expert review or attributable subject-matter knowledge.
- Better organization of information that materially helps the reader.

Do not invent first-hand experience, customer stories, benchmarks, testimonials, certifications, quotations, authors, credentials, case studies or research. If no original evidence exists, write a useful synthesis with clearly attributed sources and transparent limitations; do not pretend it is original research.

### 4.1 AI-assisted content rules

AI may assist with outlining, editing, summarizing source material, identifying gaps and improving readability. It must not be treated as a source of truth.

Before publication, the responsible author/editor must:

1. Verify factual claims against reliable primary sources where possible.
2. Check names, dates, versions, prices, statistics, laws, technical behavior and quotations.
3. Remove fabricated citations and unsupported claims.
4. Replace generic filler with useful explanations, examples or evidence.
5. Confirm that the page answers the actual reader need.
6. Check for accidental duplication with existing site content.
7. Confirm that the content reflects the product's actual capabilities and limitations.
8. Disclose AI use when required by law, contract, platform policy or the publication's editorial policy.

Do not publish a large number of near-identical AI-generated location, category, comparison or glossary pages. Programmatic SEO is acceptable only when each generated page has a legitimate purpose, reliable unique data, meaningful differentiation, quality controls and a useful user experience.

### 4.2 Originality audit

Ask:

- What can a reader learn here that they would not get from a generic summary?
- Which claims are based on direct evidence?
- Which examples are specific to this product, domain or audience?
- Does this page contain unique insight or merely rearrange common statements?
- Could ten other websites publish this exact page by changing only the brand name?
- Is every section necessary to fulfil the page purpose?

If the page has no defensible value, do not publish it merely because a keyword opportunity exists.

## 5. Content structure and information architecture

Structure content so readers can scan it, understand the hierarchy and find the answer without decoding marketing language.

### 5.1 Page structure

A typical substantive page should have:

1. A clear page title describing the subject or task.
2. An opening that quickly establishes relevance and what the reader will get.
3. A logical sequence from essential concepts to detail.
4. Descriptive section headings.
5. Supporting examples, evidence, steps or visuals where they improve understanding.
6. Relevant limitations, caveats or alternatives.
7. A useful next step where appropriate.

Do not force every page into the same editorial template. The content format must fit the reader's task.

### 5.2 Heading hierarchy

- Use one clear primary `<h1>` for the main page subject in ordinary document structure.
- Use `<h2>` for major sections and `<h3>` for subsections nested under the relevant `<h2>`.
- Do not skip heading levels merely to obtain a desired font size.
- Do not use headings solely as visual decoration.
- Do not choose headings based on keyword repetition.
- Make headings descriptive enough to communicate the section's subject when scanned out of context.
- Keep the visible page heading consistent in meaning with the document title and metadata title.
- A visually hidden heading is not a substitute for a meaningful visible page title unless there is a genuine accessibility or design reason and the page remains understandable.

The one-H1 convention is a useful content and accessibility default, not a magical ranking factor. Correct semantic hierarchy and a clear page purpose matter more than chasing a heading-count superstition.

### 5.3 Paragraphs and readability

- Put the main point early in a section.
- Prefer concrete nouns and active verbs.
- Explain acronyms on first use unless the audience universally knows them.
- Define domain-specific terms when ambiguity is likely.
- Use short paragraphs when they improve scanning, but do not fragment every sentence into a separate paragraph.
- Use lists for genuine sequences, grouped items or scannable criteria.
- Use tables for comparisons or structured relationships, not for layout.
- Explain what a code sample demonstrates and state relevant prerequisites.
- Avoid unexplained jargon, vague superlatives and empty marketing claims.
- Keep terminology consistent across pages and product UI.
- Use examples that match the actual product, supported versions and repository conventions.

Do not enforce arbitrary word counts, sentence counts or readability scores as universal quality targets. Use readability tools as diagnostic signals; human comprehension and task completion are the real criteria.

### 5.4 Content completeness

A page is not complete merely because it is long. It is complete when it addresses the important questions needed for its stated purpose, including relevant constraints and failure cases.

Do not add FAQ sections that repeat the body, manufacture questions, or exist only to target snippets. Add FAQs only when they answer distinct, common reader questions that are not better handled in the main content.

## 6. Tone, originality and editorial voice

Write in a specific, consistent voice appropriate to the product and audience.

Prefer:

- Direct explanations over inflated introductions.
- Specific claims over generic superlatives.
- Concrete benefits over vague promises.
- Honest limitations over exaggerated certainty.
- Natural language over keyword-shaped sentences.
- Distinctive examples over stock filler.
- Consistent product terminology over rotating synonyms for SEO.

Avoid:

- “In today's fast-paced digital world” and similar empty openings.
- “Revolutionary”, “game-changing”, “seamless”, “cutting-edge”, “best-in-class” without verifiable meaning.
- Repeating the same conclusion in several sections.
- Generic summaries that say nothing beyond the heading.
- Artificially conversational filler.
- Excessive rhetorical questions.
- Keyword stuffing and awkward exact-match phrasing.
- Fake urgency, fake scarcity or unsupported guarantees.
- Fake authorial experience or false claims of testing.

Do not erase a genuine brand voice in pursuit of generic SEO prose. Brand voice must not obscure meaning, accessibility or factual accuracy.

## 7. On-page SEO

### 7.1 Page title (`<title>`)

Every indexable page must have a unique, descriptive title that accurately represents its primary subject and distinguishes it from other pages.

- Put the most useful identifying phrase early when natural.
- Include the brand where it helps recognition, normally with a consistent separator and pattern.
- Avoid boilerplate titles shared across unrelated pages.
- Avoid keyword lists, repeated synonyms and clickbait.
- Avoid truncation-prone verbosity; write for clarity rather than chasing a universal character limit.
- Ensure the title matches the visible page content and user expectation.
- Generate titles from validated content data for dynamic routes.
- Provide sensible fallback metadata only for genuine fallback states, not as a substitute for route-specific metadata.

Search engines may rewrite displayed title links. Do not promise that the supplied title will always be displayed verbatim.

### 7.2 Meta description

Every indexable page should have a unique, accurate description that summarizes its actual value and encourages a qualified click.

- Describe what the page contains or helps the reader accomplish.
- Use natural language and relevant terminology.
- Avoid duplicating the title word for word.
- Avoid unsupported claims, false urgency and keyword lists.
- Do not use one generic description for every route.
- Do not assume a search engine will always display the supplied description.
- Do not add a description to private pages as a substitute for correct indexation controls.

### 7.3 Canonical URL

Every indexable route must have a deliberate canonical policy.

- Use absolute canonical URLs based on a validated production site origin.
- Prefer stable, clean URLs.
- Normalize trailing slashes, case, host and protocol consistently.
- Avoid canonical URLs that point to unrelated or materially different content.
- Ensure canonical targets return a successful response and are indexable.
- Avoid canonical chains and loops.
- Keep canonical, sitemap, internal links and redirects consistent.
- Treat tracking parameters separately from content-defining parameters.
- Do not canonicalize every page to the homepage.
- Do not assume canonical tags are a guaranteed directive; they are signals and must be supported by consistent site architecture.

### 7.4 URL design

- Use stable, human-readable route names.
- Use meaningful words separated consistently (normally hyphens for public slugs).
- Keep URLs concise without removing necessary context.
- Avoid session IDs, user identifiers, secrets, temporary tokens and unnecessary query parameters in URLs.
- Do not change established URLs without a migration and redirect plan.
- Avoid dates in evergreen URLs unless date identity is part of the content.
- Avoid changing slugs merely to insert a keyword.
- Validate dynamic route segments and prevent unbounded route generation.

### 7.5 Image SEO and accessibility

- Use descriptive file names when assets are authored and named by the project; do not rename stable assets solely for keywords.
- Provide meaningful `alt` text for informative images.
- Use empty alt text (`alt=""`) for purely decorative images so assistive technology can ignore them.
- Do not stuff keywords into alt text.
- Describe the image's relevant information or function, not every visible detail.
- Use captions when context or attribution is useful.
- Ensure images are appropriately sized, responsive and compressed.
- Reserve dimensions or aspect ratio to reduce layout shift.
- Use modern formats where supported and appropriate.
- Lazy-load below-the-fold images; do not lazy-load the primary above-the-fold/LCP image without evidence that it is beneficial.
- Provide image sitemap support only where useful and justified.
- Ensure important information is not available only inside an image without an accessible text equivalent.

### 7.6 Internal links

Internal links help readers navigate and help crawlers discover relationships between pages.

- Link to genuinely relevant supporting content.
- Use descriptive anchor text that explains the destination.
- Prefer contextual links over generic “click here”.
- Keep important pages reachable through ordinary crawlable links.
- Build logical category, hub and detail relationships where they reflect the actual information architecture.
- Link to canonical URLs, not redirecting variants.
- Audit broken links and orphan pages.
- Avoid excessive sitewide links that add no user value.
- Do not force exact-match anchor text into every link.
- Do not create artificial link exchanges or manipulative internal-link blocks.

### 7.7 External links and citations

- Link to primary and authoritative sources for claims that need evidence.
- Make the destination clear to the reader.
- Use appropriate link attributes for sponsored, user-generated or untrusted links.
- Use `rel="sponsored"` for paid placements and `rel="ugc"` where appropriate for user-generated links; use `nofollow` when a link should not imply endorsement under the applicable policy.
- Do not add `nofollow` indiscriminately to normal editorial links.
- Do not cite a source that does not support the associated claim.
- Do not fabricate source names, publication dates or URLs.
- Review external links for relevance and safety.

## 8. Technical SEO and crawlability

### 8.1 Rendering and indexable content

- Ensure important public content is available in the rendered HTML or through a rendering strategy that search engines and users can reliably access.
- Prefer server rendering or static generation for public content when compatible with the product's data freshness and security requirements.
- Do not require a user interaction, client-only state transition or inaccessible API call before the main content appears.
- Do not hide essential text behind tabs or interactions that prevent ordinary discovery when the content is intended to be indexed.
- Verify the rendered page, not only the source component.
- Avoid serving materially different content to crawlers and users.
- Do not use user-agent detection to cloak content.
- Ensure hydration does not remove or materially alter the main content.

### 8.2 HTTP status and redirects

Use correct HTTP semantics:

- `200` for successful pages.
- `301` or `308` for permanent redirects, selected consistently with method semantics and platform behavior.
- `302` or `307` for temporary redirects where appropriate.
- `404` when the resource does not exist.
- `410` when a resource is intentionally and permanently gone and that distinction is meaningful.
- `401`/`403` for protected resources according to the application's auth contract; do not expose private content to obtain an SEO-friendly status.
- `5xx` for genuine server failures, not fabricated empty success pages.

Avoid redirect chains, loops, irrelevant redirects and redirecting every removed URL to the homepage. Map old URLs to the closest genuinely equivalent destination; otherwise return an appropriate gone/not-found response.

### 8.3 Robots directives

- Set indexability intentionally per route or route class.
- Use `noindex` for pages that should not appear in search results, where the crawler can access the directive.
- Do not block a page in `robots.txt` if a crawler must fetch it to see its `noindex` directive.
- Keep robots directives consistent with canonical and sitemap policies.
- Do not accidentally apply `noindex` globally in production.
- Do not rely on `robots.txt`, `noindex` or canonical tags to secure confidential content.
- Review preview, staging and development deployments so they cannot accidentally be indexed; use access protection as well as appropriate robots directives.

### 8.4 `robots.txt`

- Serve a valid `robots.txt` at the site root.
- Include sitemap references where appropriate.
- Disallow only paths that should not be crawled, not paths that must be crawled to discover noindex or canonical directives.
- Do not assume disallowing a URL removes it from the index.
- Do not expose sensitive path names or treat robots rules as a security boundary.
- Test production output after deployment.

### 8.5 XML sitemap

- Include only canonical, indexable, successful public URLs.
- Exclude private, noindex, redirected, duplicate, error and non-canonical URLs.
- Use accurate `lastmod` values only when meaningful content changes; do not update every URL's date on every build without a real modification.
- Split large sitemaps and use a sitemap index when required by protocol limits.
- Keep sitemap host and canonical origin consistent.
- Generate sitemap entries from trusted route/content sources, not arbitrary user-controlled input.
- Validate sitemap XML and URL responses in CI or scheduled checks.
- Do not assume sitemap inclusion guarantees indexing.

### 8.6 Pagination and faceted navigation

- Ensure paginated content is navigable through crawlable links when pages are intended to be discovered.
- Give each materially distinct page a stable URL and appropriate metadata.
- Do not canonicalize all pagination pages to page one if later pages contain distinct content and are intended to be indexable.
- Avoid infinite URL spaces caused by arbitrary filter, sort, tracking and parameter combinations.
- Decide which filter combinations have standalone search value; allowlist those deliberately.
- Keep low-value permutations out of sitemaps and control crawl paths.
- Do not create indexable pages for every possible filter combination.
- Ensure pagination and filters preserve useful context and work without client-only navigation where indexing is required.

### 8.7 Internationalization

When multiple languages or regions are supported:

- Use distinct, stable URLs for localized variants.
- Provide correct `hreflang` relationships for genuine equivalent pages.
- Include self-referencing and reciprocal alternate relationships where required by the chosen implementation.
- Use valid language/region codes.
- Provide a sensible `x-default` only when an appropriate language-selection/default page exists.
- Ensure each localized page is actually translated and relevant to that audience.
- Do not automatically translate pages and publish them without quality review.
- Do not use geolocation or browser language redirects that prevent users and crawlers from accessing alternate versions.
- Avoid mixing languages unintentionally within a page.
- Keep canonical and hreflang relationships coherent; do not canonicalize all translations to one language unless they are genuinely duplicate versions by design.

## 9. Structured data and rich-result eligibility

Structured data must describe visible, accurate page content using a supported schema vocabulary and the search engine's current feature policies.

- Add structured data only when the page genuinely qualifies for the selected type.
- Ensure structured data matches the visible page and current user-visible facts.
- Use the most specific accurate type supported by the content.
- Validate syntax and required/recommended properties with current tools.
- Keep data synchronized with the page source of truth.
- Use stable identifiers and canonical URLs where appropriate.
- Do not invent ratings, reviews, prices, availability, authors, dates, credentials, organization details or product attributes.
- Do not add hidden content solely to populate structured data.
- Do not mark up content that is not visible or relevant to users.
- Do not assume valid structured data guarantees a rich result.
- Remove stale structured data when the page no longer qualifies.

Potential types include `Organization`, `WebSite`, `WebPage`, `BreadcrumbList`, `Article`, `Product`, `SoftwareApplication`, `Event`, `Recipe` and other types where accurate and eligible. Select by actual page semantics, not by a desire to obtain a rich result.

Do not add FAQ or HowTo structured data simply because a page contains questions or steps. Search feature eligibility and display policies change; verify current official documentation before implementing a feature-specific markup type.

## 10. Next.js implementation requirements

Use the metadata APIs supported by the installed Next.js version. Verify current framework behavior rather than copying examples from a different major version.

### 10.1 Metadata ownership

- Define a consistent root metadata base for the actual production origin and brand.
- Give each indexable route its own title and description.
- Use route-level `metadata` for static metadata and `generateMetadata` for content-dependent metadata where appropriate.
- Derive dynamic metadata from the same validated content source used to render the page.
- Avoid duplicate database/API calls between metadata generation and page rendering; use framework-supported request/render caching where safe.
- Ensure metadata generation does not leak private data or expose draft content.
- Use `metadataBase` with a validated, environment-specific production origin; do not construct canonical URLs from untrusted request headers.
- Configure Open Graph and social metadata for public shareable pages when relevant.
- Use route-aware canonical URLs.
- Use `robots` metadata intentionally for private, preview, transactional and duplicate routes.
- Keep title templates from producing duplicated brand names or empty separators.

### 10.2 Dynamic routes and content states

- Validate route parameters and resolve content through the correct data boundary.
- Return `notFound()` for genuinely missing public content rather than rendering a success-shaped empty page.
- Do not generate metadata for invalid or unauthorized private records.
- Ensure draft and preview routes are protected and not indexable.
- Avoid exposing unpublished content through metadata, Open Graph images, sitemap generation or static params.
- Use `generateStaticParams` only where the route/data characteristics justify pre-generation.
- Avoid unbounded static parameter generation from user-controlled or unbounded datasets.
- Revalidation must update rendered content, metadata and sitemap data consistently.

### 10.3 Server/client boundaries

- Keep SEO-critical content server-rendered where practical.
- Do not move a whole public page to a client component merely to implement a small interactive element.
- Keep interactive islands narrowly scoped.
- Do not render placeholder or empty HTML and expect client JavaScript to supply all primary content later.
- Ensure client-side navigation updates the document title and metadata according to framework behavior.
- Verify initial HTML and hydrated output.

### 10.4 Next.js metadata files and route handlers

Use the framework's supported metadata file conventions for icons, Open Graph images, robots and sitemaps when suitable. Confirm exact file conventions against the installed Next.js version.

- Generate Open Graph images from truthful page data; do not use misleading imagery or fake endorsements.
- Keep generated image endpoints bounded and safe from untrusted input abuse.
- Ensure `sitemap.ts` includes only eligible canonical URLs.
- Ensure `robots.ts` does not accidentally block the production site or expose sensitive route structure.
- Cache metadata/image generation appropriately and avoid expensive work per crawler request.
- Test metadata files and route handlers in production build output.

## 11. Content lifecycle and governance

Every substantial content area should have an ownership and maintenance model.

Record where appropriate:

- Content owner or responsible team.
- Intended audience and page purpose.
- Primary query/topic cluster, where research supports it.
- Source references and fact-check date for changing claims.
- Last substantive review date.
- Review trigger (product change, API change, legal change, data expiry, version change).
- Publication and retirement status.
- Canonical or replacement URL when retired.

Do not update `dateModified` or `lastmod` merely to make old content appear fresh. A date changes only when a meaningful editorial or content change occurs.

Review content that includes volatile information such as pricing, compatibility, supported versions, regulations, security advice, benchmarks and product availability. Remove or correct stale information promptly.

For content that is no longer useful:

- Update it if the original intent remains valid.
- Consolidate it if it duplicates a stronger page.
- Redirect it if a genuinely equivalent successor exists.
- Return `410` or `404` when it has no useful replacement, according to the actual lifecycle decision.
- Do not preserve thin or inaccurate pages just to retain a URL.

## 12. Trust, attribution and sensitive topics

For content where errors can materially harm readers or affect important decisions:

- Use qualified human review appropriate to the subject.
- Cite primary sources and current authoritative guidance.
- Distinguish facts, estimates, opinion and recommendations.
- State material assumptions, limitations and uncertainty.
- Avoid pretending that a disclaimer makes unsafe or unsupported advice acceptable.
- Do not invent credentials, author biographies, editorial review or lived experience.
- Provide clear contact, organization and editorial information where appropriate.
- Do not publish private, confidential or personal information without a lawful and approved basis.

Do not create false E-E-A-T signals. Trust is earned through transparent ownership, accurate content, real expertise, reliable sourcing and accountable corrections—not decorative author cards or fabricated credentials.

## 13. Performance, accessibility and user experience as SEO foundations

SEO must not undermine the product experience.

- Meet the project's performance budgets and measure real user experience where available.
- Pay attention to Core Web Vitals: Largest Contentful Paint (LCP), Interaction to Next Paint (INP) and Cumulative Layout Shift (CLS).
- Treat thresholds as measurement criteria, not as a guarantee of ranking.
- Avoid excessive client JavaScript and hydration for content-first pages.
- Optimize fonts, images and third-party scripts.
- Avoid layout shifts caused by images, ads, embeds, fonts and injected UI.
- Ensure links and controls are keyboard accessible.
- Use semantic landmarks, headings, lists, tables and form labels.
- Maintain sufficient contrast and visible focus.
- Provide meaningful link names and image alternatives.
- Avoid intrusive interstitials and deceptive overlays.
- Ensure mobile layouts preserve content, functionality and navigation.
- Do not hide content on mobile solely to manipulate page length or desktop presentation.

Accessibility and SEO overlap in semantic structure and discoverability, but they are not interchangeable. Passing an SEO audit does not prove accessibility, and passing an accessibility scan does not prove content quality.

## 14. Measurement and monitoring

Where the project has access to analytics and search performance tools, establish a privacy-conscious measurement plan.

Potential signals include:

- Search impressions and clicks.
- Query and landing-page performance.
- Index coverage and crawl errors.
- Canonical selection discrepancies.
- Sitemap processing.
- Organic landing-page engagement and task completion.
- Conversion quality, not just raw traffic.
- Core Web Vitals and real-user performance.
- Broken links, redirects and 404 rates.
- Content freshness and review backlog.

Interpret data carefully:

- A traffic increase does not prove that content quality improved.
- A ranking change does not prove that one code change caused it.
- Low traffic does not automatically mean a page is useless.
- High impressions with low clicks may indicate intent/title mismatch, but investigate before rewriting.
- High traffic with poor task completion may indicate misleading targeting or weak content.
- Do not optimize for clicks at the expense of accurate expectations.

Do not collect personal data or add tracking scripts without following the project's privacy, consent and security rules. Do not expose analytics identifiers or secrets in client bundles beyond approved public configuration.

## 15. SEO testing and automated enforcement

Automate deterministic requirements. Keep editorial judgment human-reviewed.

### 15.1 Static and build-time checks

Where applicable, implement checks for:

- Missing or duplicate titles on indexable routes.
- Missing or duplicate meta descriptions where required by policy.
- Missing canonical metadata.
- Invalid or non-production canonical origins.
- Accidental `noindex` on public production pages.
- Accidental indexability of private route classes.
- Broken internal links.
- Broken images and missing alt attributes where meaningful.
- Invalid sitemap entries.
- Redirect chains and loops.
- Invalid structured-data JSON-LD.
- Duplicate route metadata patterns.
- Missing language alternates for localized routes.
- Heading structure anomalies as warnings requiring review, not simplistic automatic rejection.

Do not create brittle regex-only parsers for JSX/HTML when an AST, framework manifest or rendered DOM is available. Do not claim a static check proves the quality of editorial content.

### 15.2 Browser and rendered-page checks

Use the project's browser test infrastructure where available to inspect:

- Final rendered title and description.
- Canonical link.
- Robots directives.
- H1 and heading outline.
- Main content presence in initial rendered HTML.
- Internal navigation links.
- Open Graph/Twitter metadata where applicable.
- Structured data.
- Mobile viewport behavior.
- Accessibility and layout stability.
- Authenticated pages not leaking private metadata/content.

Test production-like builds, not only the development server. Verify route behavior for successful, missing, draft, unauthorized and error states.

### 15.3 Editorial checks

Automated tools cannot reliably determine whether content is original, relevant, accurate, useful or genuinely differentiated. Require a documented editorial review for substantive public content. The review should assess:

- Search intent fit.
- Reader usefulness.
- Originality/information gain.
- Evidence and factual accuracy.
- Content completeness.
- Clarity and readability.
- Claims and limitations.
- Internal link relevance.
- Metadata accuracy.
- Duplicate/cannibalizing content risk.

## 16. Required SEO audit workflow

For every new or materially changed indexable page:

1. Classify the route and decide whether it should be indexed.
2. Define the audience, page purpose and search intent.
3. Identify the information the reader needs and the page's unique contribution.
4. Research and verify factual claims and source material.
5. Create a clear content outline and semantic heading hierarchy.
6. Write original, useful content in the product's editorial voice.
7. Review titles, descriptions, URL, canonical and social metadata.
8. Review internal and external links.
9. Review images, alt text, dimensions and loading behavior.
10. Review structured data only if the page qualifies.
11. Verify rendering, status code, robots and sitemap behavior.
12. Check responsive behavior, accessibility and performance.
13. Run automated SEO checks and inspect the rendered page.
14. Complete the editorial review and record unresolved limitations.
15. Re-run relevant checks after the final edit.

For a change to global routing, metadata templates, canonical origin, robots, sitemap, redirects or internationalization, audit all affected route classes—not only the page used to test the change.

## 17. Red Flags & Anti-Patterns

| Red flag | Why it is wrong | Correct alternative |
|---|---|---|
| Keyword stuffing | Makes content unnatural and does not satisfy reader intent | Use relevant terminology naturally while answering the real question |
| Mass-producing near-identical AI pages | Creates thin, repetitive pages with no meaningful value | Publish only pages with distinct purpose, evidence and usefulness |
| Copying competitor pages and paraphrasing them | Adds no original value and risks plagiarism | Research the topic, verify primary sources and contribute original insight |
| Generic AI introductions and conclusions | Consume attention without helping the reader | Lead with the actual problem, answer and useful context |
| Writing to an arbitrary word count | Encourages padding and repetition | Cover the subject completely without unnecessary material |
| One title/description reused across every route | Misrepresents pages and weakens page differentiation | Generate accurate route-specific metadata |
| Every page canonicalized to the homepage | Sends contradictory canonical signals | Set a canonical to the closest equivalent canonical page |
| Indexing login, admin, account or checkout pages | Exposes low-value or private routes to search | Apply intentional noindex and enforce access control independently |
| Using robots.txt as authentication | Robots rules do not protect content | Enforce server-side authentication and authorization |
| Blocking a noindex page from crawling | The crawler may not see the noindex directive | Allow crawling when the directive must be processed, or remove/protect the content appropriately |
| Adding fake reviews, ratings or author credentials | Misleads users and search systems | Use only genuine, verifiable information |
| Structured data for invisible or fabricated content | Misrepresents the page and can violate policies | Mark up only accurate, visible and eligible content |
| Rendering the main content only after client interaction | Makes access and discovery less reliable | Render primary content in the initial response where practical |
| Redirecting every removed URL to the homepage | Creates irrelevant destinations and poor user experience | Redirect only to a genuinely equivalent page; otherwise return 404/410 |
| Publishing translations without review | Produces inaccurate or unnatural localized content | Use reviewed localization and correct hreflang relationships |
| Changing URLs for keyword insertion | Creates migration risk without guaranteed benefit | Preserve stable URLs; change only for a meaningful information-architecture reason |
| Adding keyword-heavy alt text | Harms accessibility and image descriptions | Describe the informative purpose of the image naturally |
| Adding FAQ schema to every page | Markup does not create eligibility or value | Use structured data only when content and current policies qualify |
| Treating a Lighthouse or SEO score as proof | Scores are partial diagnostics, not complete quality judgments | Combine technical checks, rendered inspection and editorial review |
| Claiming ranking guarantees | Search results depend on many external factors | Report implementation facts and measured outcomes without guarantees |
| Publishing unsupported medical, legal, financial or security claims | Can materially harm readers | Verify primary sources and require appropriate expert review |
| Adding tracking scripts without privacy review | Creates privacy and security risk | Follow consent, data minimization and security policies |
| Hiding content on mobile or from users | Creates inconsistent, deceptive experiences | Keep important content available and usable across viewports |
| Updating dates without substantive changes | Falsely signals freshness | Update dates only after meaningful review or content changes |
| Creating orphan pages | Readers and crawlers may not discover important content | Add relevant contextual internal links and navigation paths |
| Using a client-only search/filter URL explosion | Creates unbounded crawl space and duplicate pages | Allowlist valuable indexable combinations and control parameter space |
| Publishing pages before checking source accuracy | Polished prose can conceal false claims | Fact-check claims and citations before publication |

## 18. SEO audit finding format

Every actionable finding must include:

```text
ID:
Severity: Critical | High | Medium | Low | Informational
Route / content item:
Affected audience and intent:
Observed behavior / evidence:
Why this harms users, discoverability or trust:
Expected behavior:
Smallest correct alternative:
Automated check or human review required:
Verification performed:
Scope: introduced | pre-existing and relevant | unrelated legacy
```

Do not raise findings based solely on a third-party tool's arbitrary score. Explain the user impact, technical failure or editorial defect.

## 19. Definition of done for SEO work

A public page or SEO change is complete only when applicable items are verified:

- [ ] Route purpose, audience and indexability are documented.
- [ ] Search intent is understood and matches the actual page.
- [ ] Content is original, useful, accurate and relevant.
- [ ] Claims and citations are verified; no experience or evidence is fabricated.
- [ ] Content has a logical semantic structure and clear headings.
- [ ] Visible page heading and metadata accurately describe the content.
- [ ] Title and description are unique and route-specific where required.
- [ ] Canonical URL is correct, absolute and consistent with internal links and sitemap.
- [ ] Robots directives and robots.txt behavior are intentional.
- [ ] Sitemap contains only eligible canonical URLs.
- [ ] Status codes and redirects are correct.
- [ ] Internal links are useful, crawlable and not broken.
- [ ] External citations support the associated claims.
- [ ] Images have appropriate alt text, dimensions and loading behavior.
- [ ] Structured data, if present, is accurate and eligible.
- [ ] Localization and hreflang are correct where applicable.
- [ ] Primary content is rendered and usable without depending on a fragile client-only sequence.
- [ ] Mobile, accessibility and performance checks are complete.
- [ ] Private and preview content is protected and not accidentally indexable.
- [ ] Automated checks and rendered-page inspection pass.
- [ ] Editorial review is complete for substantive content.
- [ ] Relevant docs, route inventories and tests are updated.
- [ ] All final verification results are reported honestly.

## 20. Expo and non-web application boundary

Do not apply web SEO metadata requirements to native-only screens. For Expo applications:

- Treat App Store Optimization (ASO) as a separate discipline covering store listing title, subtitle/short description, long description, screenshots, preview media, category, localization, ratings/reviews policy and release metadata.
- Use accurate store descriptions and never stuff keywords or fabricate reviews.
- Ensure deep links and universal/app links resolve to the correct in-app destination with safe fallback behavior.
- Public web landing pages associated with the mobile app still follow this SEO document.
- Do not expose private application data through public web previews or deep-link metadata.
- Coordinate app links, website canonical URLs and social sharing metadata where the product supports cross-platform content.

## 21. Final rule

The goal is not to make every page contain more keywords, more headings, more schema or more text. The goal is to make every public page worth finding, easy to understand, technically accessible, accurate, trustworthy and genuinely useful.

If a page cannot meet that standard, improve it, consolidate it, keep it private/noindex where appropriate, or do not publish it.

## Red Flags & Anti-Patterns

The following failures are especially relevant to this document's subject: **seo content and search optimization**. Apply these checks alongside the detailed rules above.

| What not to do | Why it is wrong | Correct alternative |
|---|---|---|
| Bypass the documented contract or boundary | The rule exists to protect a concrete correctness, security, maintainability, or operational property; bypassing it reintroduces that failure mode. | Follow the documented contract. If it does not fit, identify the conflict, document evidence, and propose a narrowly scoped change to the rule. |
| Copy an example without checking the current project context | Examples can be version-specific or depend on assumptions that do not hold in this repository. | Inspect the project profile, current implementation, dependency versions, and relevant tests before adapting an example. |
| Silence a warning or failure without fixing its cause | Suppression hides evidence and makes future regressions harder to diagnose. | Fix the root cause; if suppression is unavoidable, keep it narrow, explain it, and obtain the required review. |
| Add abstraction, configuration, or tooling without a demonstrated need | Unnecessary machinery increases cognitive load and creates additional failure modes. | Prefer the smallest design that satisfies current requirements; introduce reusable machinery only when a real repeated need is demonstrated. |
| Verify only the happy path | Boundary, failure, permission, lifecycle, and recovery defects remain undetected. | Test the relevant success, invalid, denied, empty, partial, failure, retry, and recovery cases for the change. |
| Claim compliance without evidence | A written rule or agent assertion does not prove the implementation follows it. | Provide concrete code inspection, test output, runtime evidence, or review findings appropriate to the claim. |
