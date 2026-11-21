# CRM performance implementation report

Implemented locally on 31 October 2026. UI markup, styles, assignment policies, roles, and Firestore security rules were not changed. No production lead records were modified during validation. This is a measured set of performance and correctness fixes, not a claim that every requested scalability requirement is complete.

## Measured results

Local environment: Node v24.14.1, macOS ARM64. Microbenchmarks use deterministic synthetic inputs exclusively in test scripts. They measure CPU work, not production network latency, React commit time, or Web Vitals.

| Workload | Before | After |
| --- | ---: | ---: |
| Merge 500 updates into 20,000 leads, median of 15 runs | 77.834 ms | 0.895 ms |
| Replay 50 unchanged leads into 20,000 records | 8.210 ms | 0.494 ms |
| Repeat unchanged server name sort on 20,000 records | 0.856 ms | <0.001 ms |
| Format 2,000 distinct full IST timestamps, median of 5 runs | 175.336 ms | 11.097 ms |
| Format 2,000 distinct IST calendar dates | 56.680 ms | 3.112 ms |
| Format 2,000 display dates | 61.786 ms | 4.235 ms |
| Core vendor JS, uncompressed | 755.85 KB | 552.89 KB |
| Core vendor JS, gzip | 228.12 KB | 179.96 KB |
| Production server startup | Crashed with `ERR_INVALID_URL` | Passed isolated production smoke test |

The screenshot library now loads in a separate 202.36 KB chunk (48.04 KB gzip) when capture is requested. This removes its eager cost; it does not reduce the total bytes required when screenshots are used. Sorted results remain cached only while the authoritative dataset identity is unchanged.

Raw results: `performance/benchmark.json`, `performance/formatting-before.json`, `performance/formatting-after.json`, and build/test logs in `performance/`.

## Bottlenecks discovered and fixes implemented

### Real-time synchronization and state updates

- Firestore previously processed every document in its 50-document snapshot on each change. It now processes `docChanges()`, ignores records leaving the bounded window, and selects the newest updates using the existing `updatedAt` field.
- The old trailing debounce replaced an entire pending batch with the latest callback, potentially losing different leads' updates. A fixed 100 ms batching window accumulates records by ID and merges fields without starving under continuous traffic.
- New linear-time reconciliation replaces repeated `previous.some(...)` scans. Unchanged leads retain object identity; a replayed batch returns the original array, avoiding downstream recomputation.
- SSE uses the same reconciliation helper. Reconnection requests a fresh authoritative snapshot to recover missed events.
- Full hydration coalesces overlapping refreshes, reconciles SSE events received while a snapshot downloads, tracks deletions, and performs another refresh if a refresh event arrives during an in-flight request. Requests abort on unmount, and temporary reconciliation maps are released after completion.
- IndexedDB restoration cannot replace a snapshot or real-time update already received from the network, and cannot apply after unmount.

Files: `src/App.tsx`, `src/firebaseSync.ts`, `src/utils/leadUpdates.ts`.

### Lead search, rendering, and server queries

- The lead view already paginated DOM rendering and deferred text filtering. It nevertheless recreated every indexed/searchable lead object after each dataset change. A weak-reference index cache now reuses unchanged objects and searchable text, with the computed permanent sequence as part of cache validity.
- The server previously sorted the full unchanged dataset for each paginated request. A bounded cache reuses up to 12 sorted views, clearing on authoritative dataset replacement. Filtered requests preserve their existing search and filter semantics.
- Lead API responses now carry private, revalidated ETags. An unchanged conditional request returns `304` before sorting, recursive sanitization, and serialization. Every lead-store write advances the revision. Query-specific tags and `Vary` headers keep request variants separate.
- No database indexes were added. Actual lead endpoints use an in-memory dataset backed by synchronous JSON-file storage; Firestore supplies synchronization. The Prisma schema contains bug reports, not relational lead tables. Adding speculative SQL lead indexes would not optimize these endpoints.

Files: `src/components/LeadsView.tsx`, `server.ts`, `src/utils/leadQueryCache.ts`.

### Dashboard and date calculations

- Timestamp and display helpers constructed `Intl.DateTimeFormat` repeatedly inside lead loops. A bounded 32-entry formatter cache reuses formatter instances by locale and options. It does not cache date outputs or metric results, so clock-dependent calculations and timezone selection remain live.
- Tests verify equivalence around the IST midnight boundary and with different timezones.

Files: `src/utils/dateFormatters.ts`, `src/utils/metaTimestampUtils.ts`, `src/utils/formatUtils.ts`.

### Startup, persistence, and background requests

- Screenshot code is dynamically imported only when capture is requested, with its own build chunk.
- Removed an immediate manual Meta sweep that duplicated the auto-fetch service's scheduled startup sweep. Existing ingestion, polling, manual refresh, routing, and campaign behavior remain intact. No reduction in historical import completeness is claimed.
- Authoritative hydration uses the existing debounced persistence path instead of synchronously stringifying the full dataset into localStorage at that point.
- IndexedDB connections close at transaction completion or failure. Saves report success only after the transaction commits, rather than after an individual request succeeds.
- Production server output changed from CommonJS to ES modules because imported staff-image URLs use `import.meta.url`; the previous CommonJS build crashed at startup. `npm start` now runs the production build in production mode.

Files: `src/components/bug-report/BugReportWidget.tsx`, `vite.config.ts`, `src/App.tsx`, `src/utils/crmStorage.ts`, `package.json`.

### Existing build errors repaired

The baseline type check had 26 errors. Repaired missing imports for lead data, project definitions, unqualified reasons, and site-visit types/helpers, plus missing display/clean lead IDs in follow-up derivation. These missing symbols could also cause runtime failures when the affected views were opened.

Files: `src/components/SettingsView.tsx`, `src/pages/automation/MetaLeadBackfillAdminPage.tsx`, `src/pages/bookings/BookingsPages.tsx`, `src/pages/conversations/ConversationsPages.tsx`, `src/pages/projects/ProjectsPages.tsx`.

## Validation

| Check | Result |
| --- | --- |
| Production build | Passed; oversized embedded lead-data chunk warning remains |
| TypeScript | Passed; baseline had 26 errors |
| Existing tests before changes | 145 passed, 7 failed, 152 total |
| Tests after changes | 150 passed, same 7 failed, 157 total |
| Five added regression tests | Passed: delta identity, alias matching, burst batching/disposal, sort invalidation, timezone equivalence |
| Isolated production smoke test | Passed: startup/static shell, protected endpoint denial, pagination, combined search/status filtering, private conditional caching, cache invalidation after update, persisted update, delivery to two SSE clients, metrics endpoint |

The smoke test creates a temporary directory and test-only lead fixtures, starts the built server against those fixtures, and removes them afterward. It never points server writes at the workspace's lead files.

The seven unchanged failures are:

1. `No Feature Activity untouched leads count matches between dashboard and smart list` (expected 1, actual 2).
2. Meta backfill URL test expects API v26.0.
3. Meta Graph version test expects v26.0.
4. Meta token debug contract test.
5. Meta accounts request contract test.
6. Meta webhook subscription contract test.
7. QA cleanup test expects legacy records to be counted/preserved after selective cleanup, while existing code removes legacy storage keys.

No passing test was removed or weakened. The Meta API contracts and cleanup rules were not changed to make existing failures disappear.

Reproduce locally:

```sh
npm run lint
npm test
npm run build
npm run benchmark:performance
node --import tsx scripts/smoke-performance.ts
```

## Remaining implementation and validation work

These are substantive outstanding requirements, not completed optimizations awaiting a switch:

- The browser still hydrates all leads and performs complex role/campaign/status filtering and dashboard aggregation locally. The paginated server API is tested and optimized, but the lead UI is not converted to end-to-end server pagination/search. That conversion requires a shared, server-enforced scope/filter contract covering all existing counts, exports, duplicate views, selection, and bulk actions. Simply switching the current view to the existing narrower API would change functionality and accuracy.
- A roughly 10 MB source lead dataset remains embedded in the build (about 8.18 MB minified / 555 KB gzip). Removing it safely requires replacing synchronous seed/fallback consumers across the app; login still imports the shared data graph.
- Server lead writes still serialize the full JSON file synchronously, with a single-process in-memory authority. Multi-process/multi-host consistency and heavy concurrent write throughput have not been established.
- Meta polling still fetches historical form pages with its existing page cap. Durable incremental checkpoints, failure-aware pagination, rate-limit/backoff behavior, and server-owned background ingestion have not been implemented in this change.
- Firestore's delta window still contains only 50 recent documents. It cannot guarantee catch-up after more than 50 missed changes on static-host-only deployments. The SSE reconnect refresh covers Express deployments, not every static deployment scenario. Ordering depends on writer timestamps and existing Firestore query permissions.
- React route state is not comprehensively retained across unmounts; mutation-wide optimistic updates/rollback, chart scheduling, and global subscription consolidation were not completed.
- No authenticated full-browser CRM walkthrough, mobile/tablet measurement, Facebook live import, multi-device Firestore test, production query trace, simultaneous-user load test, or extended memory soak was performed. The two-client smoke test validates SSE transport, not two physical devices or rendered UI.
- LCP, INP, CLS, actual route latency, network search latency, React commit time, browser memory, and production dashboard latency remain unmeasured. The microbenchmarks above must not be presented as those metrics.

## Deployment

Changes are local and have not been deployed. Rebuild and deploy the updated client assets. Node deployments must run the new `dist/server.mjs` entry through `npm start`; deployments hardcoded to `dist/server.cjs` need their startup configuration updated. Static hosting receives client changes but does not gain the Express API or its caching/SSE behavior. No schema migration, new infrastructure, or new dependency is required.
