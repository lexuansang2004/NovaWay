# GPS-W02 — implementation-author verification, 2026-11-03

Local branch `feat/web-trip-gps-publishing`, parent00527aa. Not independent review, a physical GNSS test, background tracking or Privacy Content Gate clearance. Owner's private workspace was not used for synthetic tests.

| Acceptance | Evidence |
|---|---|
| GPSPUB-01 | Exact active/same vehicle/start time GET validation (service tests); existing trip/reload stays off; wrong/ended/late detail cannot open watch. Existing journey-start fixture additionally asserts0 watches while start is unresolved and1 only after active ACK. |
| GPSPUB-02 |22 service cases cover unknown/invalid/native zero,50m/15s equality, older/pre-start/out-of-order/future/invalid coordinates, jumps and rate. Existing DeviceMotion tests cover conservative speed estimation separately. UI shows unknown/poor-quality without uploading a fake zero. |
| GPSPUB-03 | Service checks exact volatile payload/measurement time/UUID, authenticated-ready gating,2-second attempt spacing and reconnect without replay. Actual UI->Socket.IO->Postgres run confirms exact synthetic values, two distinct events and broadcast markers. Emission count is not a persistence ACK. |
| GPSPUB-04 | Unit late callback/session invalidation/rejection/synchronous permission cleanup; fixture pause/hidden/SPA navigation and failed end. End uses an imperative stop before its POST, then a pause epoch; no automatic resume after failure. Existing confirmed end/uncertain reconciliation regression remains. |
| GPSPUB-05 |14 new browser fixtures include320/390/1280 keyboard/reflow. Separate blue device/server markers, storage remains token-only. Initial map shows base before broadcast and frames its first vehicle fix once without overriding drag/device framing. |
| GPSPUB-06 | Root lint/build/test exit0: web274/274, backend248/248. Final full browser regression is recorded below when complete. Actual QA uses existing public synthetic account, mock setup and synthetic GPS; trip ended/summary preserved, no owner face/account/coordinate read or mutation. |

Final full regression:393/393, retries0, two workers, Chrome156.0.8078.76,5.1minutes. Includes five pre-existing actual-backend cases plus new14GPS UI cases. Same-origin QA proxy5194 forwards only to existing QA3017; owner's private5173/3019 are untouched. No fail/flaky/skip reported. Log `gps-publish-full-20261103.log` outside Git. Root gates were run on the same final production source. Independent review/remote checks/merge remain pending.

Preserved failures and corrections:

- First diagnostic target44/59: duplicate sibling React keys made multiple end controls; changed GPS panel key to a distinct namespace. One ready-related fixture failure also occurred during that diagnostic. This run overlapped a lifecycle refinement and is not final stability evidence.
- Stable target84/85 then exposed the map initializing at world scale before its first broadcast; tiny marker changes rounded to the same screen point. Corrected initial first-fix framing, without weakening the marker-movement assertion. Map+GPS target then40/40, retries0.
- The pre-existing waiting-for-position fixture now expects a base map for an active trip. Absent/failed lookup still expect no map. This is the explicit GPS-W02 behavior change, not removal of no-trip safeguards.
- Initial actual QA harness used an incorrect session response field; corrected to the existing `session_id`. Next actual run exposed QA-origin mismatch because the new test port was5194 and the API allowed5173. A test-only same-origin Vite proxy fixed the environment; backend CORS/security unchanged. Failed runs/logs/evidence retained separately.
- New dependency-array lint warnings were corrected with a stable primitive trip binding; final lint has only the two pre-existing Fast Refresh warnings. No dependency/lockfile/CI change.

Actual QA run:1/1 with six independently asserted checkpoints: mock-only setup; exact real trip detail/authenticated socket; first real persistence/broadcast; two exact DB values and unique events; separate markers; actual end/summary, cleared watch and inert late callback. Trace/video/screenshots OFF. Only test GPS transport was synthetic; no location/broadcast/DB mocking in this run. No live-driver or actual speed claim. External evidence `gps-real-ui-evidence-20261103.json` contains scope/check labels, no coordinates/tokens/raw frames.

Raw-retention cleanup and route/log/backup policy remain OPEN. Private owner password/vehicle/face enrollment and iPhone motion are NOT_RUN. Windows currently lists no connected iPhone; no signing certificate revoked, public tunnel or LAN exposure. HERE hard cap500 unchanged; browser fixtures/actual QA use synthetic map tiles, no billable map requests.
