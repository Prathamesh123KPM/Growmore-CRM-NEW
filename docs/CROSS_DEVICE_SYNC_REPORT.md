# Cross-device synchronization fix — 31 October 2026

## Confirmed root cause

The CRM used competing sources of lead data. On the Hostinger domain, App loaded shipped JSON, merged browser localStorage/IndexedDB and a bundled seed dataset, then listened to only 50 records from `lead_updates`. The localhost-only Express/SSE path did not operate on the production domain. Bulk sync published only a 20-record sample into the delta feed, and deletion removed the delta document without notifying other clients. Device-local initialization also migrated statuses and recalculated assignments. Metrics read browser-specific follow-up and booking overlays, so identical lead input could produce different counts.

The Firebase project configuration was the same: `growmore-6e6b7`. Screen width was not selecting a different project. The divergence was in hydration, local mutations/overlays, and incomplete synchronization.

A **read-only production comparison** found:

| Source | Lead IDs |
| --- | ---: |
| Firestore `leads` collection | 3,104 |
| Shipped `public/data/leads.json` | 3,040 |
| Cloud-only IDs missing from shipped JSON | 64 |
| Static-only IDs | 0 |
| Shared IDs differing in status, owner, follow-up or booking fields | 214 |

`CLOUD_CONSISTENCY_AUDIT.json` lists the exact affected IDs and differing field names, without contact details. Screenshots do not contain complete device-local lead exports, so these are cloud-versus-shipped discrepancies, not a fabricated claim to have extracted the phone's exact missing IDs.

## Implemented

- Active lead data now comes from **one shared Firestore collection listener** on every device, independent of hostname or viewport. It receives the complete initial snapshot without a 50/500/1,000-record cap, followed by document changes. The SDK handles reconnection and catches up from the authoritative collection. Removed documents disappear across sessions.
- One reference-counted store serves App and subscribed views. Unchanged records retain identity during targeted updates; metadata-only events retain the dataset reference. Server-confirmed empty data stays empty.
- Static JSON, bundled seeds, and device caches no longer initialize active leads. Leads, dashboards, reports, project inquiry counts, bookings derived from leads, call logging, site visits, and follow-ups read the shared state. Browser-only overrides cannot replace cloud statuses or alter shared metrics.
- Browser-local read-time status migrations and assignment rewrites were removed. Routing rules are unchanged. Automatic routing commits conditional field patches in a Firestore transaction, checking that ownership/status/activity have not changed since calculation; concurrent workers cannot overwrite newer manual work with an old computed record.
- Lead saves, bulk saves, deletes, call logs, new bookings, bulk visit imports, backfill imports, and timestamp recalibration persist through the shared cloud write path. Duplicate JSON-file API writes were removed from the active UI paths. Commit failures are surfaced rather than reported as local success.
- Explicitly cleared follow-up values use Firestore delete-field sentinels, rather than leaving old dates in merged records.
- Lead merges atomically save each master and archive its secondary documents. Secondary histories remain in the database; active views converge without hard deletion.
- Employee records and pipeline configuration receive cloud updates. Pipeline configuration uses the existing `crm_settings` collection. Opening another device does not rewrite all lead statuses to that device's pipeline defaults. Empty cloud routing rules do not cause a stale device to republish its local rules.
- A visible connection banner distinguishes connecting, cached/offline, pending writes, and errors. Firestore persistence is the performance cache; it is not silently labeled as fresh server data.
- Legacy device records are backed up once in IndexedDB (`boss_crm_db`, `leads_store`, key `recovery_before_cloud_authority_v1`) before the main cloud replacement. No old device cache is automatically uploaded over the database. Existing local-only records may need a reviewed recovery/import; they are not silently discarded or treated as current cloud records.
- Removed synthetic September-gap backfill generation, static lead fallback on Meta API failure, and invented phone/email values in the automatic importer. Historical cloud records were not deleted or cleaned up.
- The unused embedded lead seed is now tree-shaken out of the **client JS build**. The former approximately 8.18 MB minified lead-data JS chunk is absent. Legacy source/static snapshot files remain on disk and are ignored by the updated client.

## Validation performed

1. Read-only cloud-versus-shipped ID and field audit, with the discrepancy file above.
2. Two independent Firestore SDK clients each received all 3,104 records. Sorted ID/status/assignment/follow-up hashes matched, and same-account metrics matched at the same instant. See `CLOUD_READONLY_VERIFICATION.json`.
3. Actual DashboardPage + cloud store rendered in separate read-only browser tabs at desktop and mobile widths. Both showed 3,104 cloud records, Prospect 15, and Ringing 2. The complete application login screen also rendered successfully. See `sync-validation/browser-readonly.json`.
4. Added regression tests for a full 3,104-record initial snapshot, updates and deletions, catch-up after more than 50 missed changes, transfers between employee scopes, matching metrics, empty data with poisoned legacy caches, unchanged object identity, browser-overlay independence, and logical merge archival.
5. Timestamp fixture tests explicitly disable cloud persistence. Production verification performed reads only; no sample records were written to the production database.
6. Production build, TypeScript check, and full automated suite were run. Logs are in `sync-validation/`. The same seven pre-existing suite failures remain (untouched-count assertion, five Meta API contract/version assertions, and QA legacy-cache cleanup assertion); they were not hidden or weakened.

## What is not yet proven or completed

- The physical phone in the screenshot was not controllable here. Browser-width testing is not a physical iPhone/Android test. Full authenticated create/update/transfer/offline/login flows on two real devices remain required after deployment. No production records were created, modified, or deleted just to test those actions.
- The current dashboard/filter architecture still retains the full authorized cloud result in browser memory for shared calculations. The table's rendering remains paginated. This fixes incomplete hydration and the bounded delta-feed gap, but is not an implementation of server-paginated lead reads plus centrally materialized aggregates. A 3,104-record initial collection read also consumes corresponding Firestore reads; quota failures now show an error rather than a false healthy fallback.
- Existing legacy Express JSON-file lead APIs remain for compatibility/testing; the updated CRM client does not use them as its lead authority. External integrations calling those legacy APIs directly are not automatically migrated to Firestore by this client change.
- Some ancillary CRM modules still have their own historic local storage (for example standalone tasks/customer registries). This change centralizes lead records and lead-derived activity/booking calculations; it does not claim every unrelated module has been migrated.
- The existing login uses client-side credentials/session state and does not establish Firebase Auth identities. The read-only audit could read the lead collection without a Firebase Auth sign-in. No security rule or role was relaxed. Trusted per-user database enforcement requires a separately verified Firebase Auth/claims and rules deployment; client role filters alone do not establish that guarantee. No service-account/private credential was introduced into the client.
- Device-local-only historical edits have not been blindly imported over cloud records. A backup is preserved for review; conflict resolution is a separate data-recovery action.
- New imports are persisted centrally, but complete failure-aware Meta pagination/checkpoint/rate-limit infrastructure is not newly implemented. Existing API contract failures remain listed in test logs.

## Deployment

`dist/` and `dist.zip` contain the rebuilt application. Nothing was uploaded to Hostinger automatically. The ZIP contains a `dist/` folder: place that folder's **contents**, including the hidden `.htaccess`, in the existing CRM web root. Do not create a new `/dist` application URL. Replace `index.html` together with the matching new `assets/` files; retain old hashed assets during rollout if active clients still need them.

Already-open tabs must load the new build once after deployment. Subsequent lead synchronization is automatic; normal record changes do not require page reloads. Older running builds still execute their old cache/routing logic, so both devices must be on this release before assessing convergence.

Node deployments continue to use `npm start` and `dist/server.mjs`. Static Hostinger deployments use the browser assets and the existing Firebase project; they do not need a new backend. Firestore permissions, connectivity, and quota must allow the existing authorized collection reads/writes. This change does not deploy database rules or bypass permission errors.
