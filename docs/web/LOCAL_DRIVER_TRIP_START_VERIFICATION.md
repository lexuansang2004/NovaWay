# ID-B02 — author verification, 2026-11-02

Parent9bbc6f5, local branch `feat/local-driver-trip-start`. No independent review, remote required checks, merge, production anti-spoof approval or live owner identity proof.

| Gate | Actual evidence |
|---|---|
| Root lint/build/test | Exit0; web228/228, backend219/219, existing warnings only |
| Target backend suites |53/53 across matching/lifecycle/start/existing trip tests;26 added cases in total: normalized match/mismatch, buffer release, expiry during inference, tampered/incompatible reference, production disable, consent/ownership/active gates, consumed proof, request collisions/duplicate and uniqueness conflict |
| Existing isolated Postgres QA DB |12/12: guarded migration, actual cross-user unique-vehicle violation in a rolled-back transaction, no-profile/mismatch no-write, concurrent exact idempotence, legacy-proof reuse blocked, active conflict, ended duplicate, rollback after proof write, delete waiting behind matching commit, no later start after deletion, competing different commands |
| Actual HTTP/local worker pipeline |10/10: JWT, RAM-only official public-image enrollment, consent/extra owner/malformed JPEG rejection, real inference/decryption/similarity/atomic active ACK, duplicate, exact GET, end+summary and reference deletion. Same public image is used for reference/probe: sanity only, **not** independent positive/negative recognition, liveness or anti-spoof evidence |
| Full Playwright |344/344, retries0, two workers, installed Chrome156, secondary QA API3018. Also covers the final GPS timer guard/profile wrapper correction. Existing real-backend mock cases remain mock evidence |

Two historical `QA-CONFIRM-SHARED` mock trips from October30 were both active, so the migration's precheck correctly failed. No migration/data rewrite was forced. A separate exact-id authenticated end operation reconciled those two disposable QA trips and preserved history; independent DB check confirmed ended. The migration then ran on the existing named QA DB. Failure evidence is retained separately from successful runs. No new DB/container/volume, dev-data change or main-checkout change.

Database tests use normalized synthetic vectors through the adapter to establish transaction behaviour, not image recognition. All newly created synthetic DB-test trips were ended after checks; no pre-existing user's trip was ended by that harness. HTTP test used an official OpenCV public sample pinned at revision d195a5ad7eb52aafc3585e494a9af2dc06a3b111, RAM only, then removed its QA reference and ended its exact new trip. No raw image, descriptor, private coordinate, token, key or request-body evidence persisted.

External evidence names: local-start-{lint,build,test,target,full}-20261102.log; local-start-db-evidence-20261102.json (12 checks), earlier failed/precheck runs retained; old-qa-shared-trip-reconciliation-20261102.json; local-start-http-evidence-20261102.json (10 checks).

UI capture/start integration, foreground GPS upload, actual owner face/phone motion and terrain remain separate follow-up steps. Threshold0.55 remains uncalibrated presentation policy. No new frontend path bypasses this distinction; production configuration rejects enablement, and legacy start cannot reuse this provider's proof. Borrower prerequisites/cooldown/real vehicle binding remain dependencies; no claim of their implementation.
