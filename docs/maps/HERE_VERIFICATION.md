# MAP-H01 verification — 2026-10-30 / 2026-11-01

Current status: actual HERE connectivity and three raster styles verified on 2026-11-01; independent review/required PR checks and release remain pending. The October sections below are historical evidence; the November continuation supersedes their blank-key/NOT_RUN state. Branch `feat/here-web-map`, base `50f22cb732e0bfb75255a9c7d2670015223df9c2`. No independent approval, merge or native release is asserted.

## Local gates

| Layer | Final result | Scope |
|---|---|---|
| Root lint | exit 0 | Two pre-existing Fast Refresh warnings |
| Root build | exit 0 | Existing chunk-size advisory; no new dependency |
| Root test | exit 0 | Web 153/153, backend 174/174 |
| Full Playwright | 277 passed, retries 0 | Local real backend for five existing integration cases; HERE metadata/tiles intercepted with synthetic fixtures |
| Actual HERE images/service | NOT_RUN | No valid project key or established no-cost service entitlement |
| Flutter/iOS/device | NOT_RUN for MAP-H01 | Separate scope; web results do not certify native installation or map rendering |

Tests retain auth/session and business assertions. Existing map fixtures changed their provider transport from Protomaps to HERE. New checks cover HERE mode selection, attribution, marker/realtime continuity, and metadata failure blocking tiles until explicit retry. Adapter tests cover key encoding, missing-key suppression, metadata validation, supplier selection and HTML escaping.

## Failed runs retained

1. First targeted run: 66 passed / 1 failed. Enabling follow by default kept the marker centered and broke an existing observer assertion. Product behaviour was restored to follow disabled by default, as specified in AC-MAPH-07. No assertion was removed.
2. Initial root unit run: a local API URL override pointed to port 3017 while existing unit tests expected port 3000. Removed the ignored local override and passed custom URLs to the dev/E2E process instead. Final web result is 153 passed; product auth code did not change.
3. First full run: 276 passed / 1 failed. The login-clock case timed out; its trace recorded Vite module/HMR connection refusals. The exact cause of the server interruption is not established. The unchanged case then passed 5/5 without retries, and a frozen-state full run passed 277/277. These results do not prove universal absence of flakiness.

Raw logs/JSON remain in the external `novaway-here-20261030` evidence directory: `gates-final.jsonl`, `lint-final.log`, `build-final.log`, `test-final.log`, `full-final-e2e.log`, `playwright-results.json`; earlier failures have separate preserved logs/JSON. No API key is present in that evidence.

## Built-package smoke check

A separate production frontend build used the local QA backend on port 3017 with a blank HERE key. The static package was served on localhost port 5173. Real UI login, persisted synthetic GPS → WebSocket → built UI (24 km/h), mode/zoom/recenter, and 390 CSS-pixel reflow passed. The document/main widths at that viewport were all 390px. Recorded zero HERE request attempts and zero page errors; a transport guard also aborted any unexpected HERE request before sending it. This verifies the packaged missing-key path, not HERE service availability. External evidence: `bundle-smoke-results.json` and the built-web screenshots. No device GPS was collected; mock biometric and synthetic account/trip data were used only in the isolated QA database.

## Account inspection and owner constraint

The owner reported successful registration and then expressly required free HERE usage only. Windows browser inspection (not an API/runtime probe) found:

- Access Manager → Apps: no apps.
- Subscriptions: summary said one active; table said no subscriptions. No entitlement conclusion can be drawn from this inconsistent view.
- Plans: paid support offers; none selected. These support prices do not establish Raster Tile pricing.
- Create app: only unlinked/default-pricing option, with a usage-charges warning. Cancelled the dialog; no app/key/subscription was created and no billing was changed.

No HERE tile or copyright requests were sent in this account inspection. A blank local key keeps HERE networking disabled in the running app. The integration can be built and tested with fixtures without a HERE account; actual map acceptance remains blocked.

[HERE's current public knowledge-base entry](https://knowledge.here.com/csm_kb?id=public_kb_csm_details&number=KB0028268) says Limited Plan has been retired and Base Plan combines free thresholds with metered usage. That does not establish a hard no-charge cap for this account. Do not follow older tutorials that promise a universally free Limited Plan. No costs, quotas or rights for NovaWay are inferred from historic plan information.

## Remaining gates

Independent source review and required PR checks; account-specific no-cost entitlement and permitted use; actual Vietnam day/night/satellite imagery and supplier notices; native-device acceptance where applicable. HERE basemap integration is not HERE routing/traffic, mobile migration, or measured terrain reconstruction.

## Continuation — actual HERE and explicit device location, 2026-11-01

Owner authorization: create project/app/key with appropriate NovaWay naming, configure locally and run real software within the free allowance. Project NovaWay and app NovaWay Web were created; one API key Enabled. No paid subscription, add-on, billing/payment change or advanced service was selected. The credential is server-only in ignored local configuration. A scan of the managed frontend bundle found zero occurrences of the real key.

The public HERE pricing page's widget was initially absent from parsed page text. Its embedded official asset and public widget data were inspected directly. Raster Tile shows 0–30,000 monthly transactions at zero price and one transaction per request. Sources: [pricing page](https://www.here.com/get-started/pricing), [official widget data](https://pricing-calculator.here.com/api/contentfulData?widget=Pricing%20Widget). These are public schedule evidence, not a real-time account billing/remaining-quota guarantee. The subscription summary/table remained inconsistent, and no account-wide hard spending cap was established.

The local gateway first capped outbound attempts at 100. It reached exactly 100 and the next request returned local HTTP 429. The existing used count was preserved when the agent manually selected a conservative fixed total of 500 for continued local use; no automatic top-up/reset. Gateway tests use fake transport and cover concurrent attempt 501, restart persistence, failed-attempt accounting, strict path/style allowlist, corrupted/missing ledger, exclusive process lock and provider-respecting transient caching. No disk tile cache. This cap only covers traffic through this gateway.

| Evidence layer | Result | Limit |
|---|---|---|
| Actual copyright | HTTP 200, real schema parsed | New project-owned key, through capped local gateway |
| Actual street/night/satellite tiles | Each HTTP 200, PNG/PNG/JPEG signatures valid | Standard explore styles, synthetic QA region |
| Real UI | All three styles observed; vehicle marker/speed retained; satellite attribution includes Maxar after fix | Web UI; does not prove native/mobile/navigation |
| Native device lookup | Chrome returned a fix, reported accuracy about 68 m; separate device marker | Ground truth NOT_VERIFIED; no personal coordinates recorded |
| In-app browser lookup | TIMEOUT at 12 seconds | Not represented as successful positioning |
| Targeted map fixture | Initial 24/24; two retry/lifecycle regressions repeated 3 times = 6/6, no retry | Real UI/MapLibre, synthetic transports/location |
| Full Playwright | Final retry build 286/286, no retry; earlier position build 284/284 | Chrome 156.0.8078.76, two workers, five existing real-backend cases; final run used secondary QA API 3018 / fixture web 5174 |
| Final root lint/build/test | All exit 0; web 166/166, backend 174/174 | Only the two existing Fast Refresh warnings and existing chunk-size advisory |
| Gateway | 7/7, fake transport | No live key/provider traffic in these tests |

### Defects found and corrected

- The map had shown synthetic QA points, which were not personal location. “Về vị trí phương tiện” now explicitly names trip recentering. “Vị trí của tôi” performs one-shot browser lookup only after a click, validates freshness/coordinates, displays accuracy and an uncertainty area, and does not overwrite/upload trip GPS or persist coordinates. A no-trip user can explicitly open a Vietnam overview without an invented vehicle or speed. The synthetic QA trip has been ended; history is retained.
- The MapLibre attribution control retained its initial fallback when copyright metadata arrived after control creation, and did not react to satellite supplier changes. A controlled delayed-metadata regression failed on the old implementation, receiving only HERE instead of the fixture supplier. The control now remounts when attribution changes; both the regression and the real Maxar UI check passed.
- A remote camera movement while finding device position consumed many intermediate tiles and reached the small initial budget. Explicit device/recenter jumps now use zero animation duration. The gateway honors provider cache directives for bounded transient reuse, and preserves a persistent cap.

### Preserved non-product failures

- The first new regression attempt could not launch the expected Playwright-managed Chromium executable. This was setup failure, not evidence of the product defect. It was rerun with installed Chrome; the attribution assertion then reproduced the defect.
- A new location assertion initially selected exact text on a status container containing both message and helper text. The rendered message was already correct. The message now has its own span and the assertion remains exact. No location/business assertion was removed.

Evidence outside Git: `live-connection-20261101.json`, `live-tiles-20261101.json`, `live-cap-location-20261101.json`, `pricing-extract-20261101.json`, `attribution-before-browser-20261101.log`, `map-fixture-final-20261101.log`, `full-position-final-20261101.log`, `gateway-final-20261101.log`, plus screenshots of the synthetic QA region. The initial cap record is retained. No personal coordinate or real API key belongs in these records.

Independent review/required PR checks remain pending. Device ground truth, iPhone/Android, Flutter HERE migration, HERE routing/traffic and terrain mesh are not certified by this work. No Railway/Apple/OS-privacy mutation, database deletion or main-checkout code edit occurred.

### Retry/lifecycle follow-up (owner report, 01/11/2026)

The user reported losing the map after pressing retry. The observed screen was the initial empty state: ending the synthetic QA trip made the old page unmount the map. Once a map has been shown, the page now retains browsing when an active-trip poll becomes empty, removing only vehicle/speed. The initial empty route still offers explicit “Xem bản đồ”.

The old retry also replaced the raster source and temporarily removed it while refreshing metadata. A trial using the public `refreshTiles` API exposed unhandled undefined-texture rendering errors for previously failed raster tiles in MapLibre 5.24.0. The first 2/2 functional assertions did not account for those errors; adding a page-error oracle reproduced the failure. That trial was rejected, not counted as final acceptance.

The final implementation retains the prior raster under a candidate, promotes only after an error-free load, and keeps at most two sources. Valid metadata/overlays/camera remain; expired copyright is still blocked. The visual regression compares canvas pixels across a continuing failed retry, checks zero page errors, and then recovers the transport. Removing the retained source as a temporary mutant made that pixel assertion fail; source was restored byte-for-byte. Two cases ×3 passed, followed by the final full suite 286/286. Final root gates all exit 0 (web 166, backend 174). Evidence: `retry-refresh-api-error-20261101.log`, `retry-staging-final-20261101.log`, `retry-preservation-mutation-20261101.log`, `full-retry-final-20261101.log`, and `lint/build/test-retry-final-20261101.log`.

Final native recheck on the rebuilt retry version: Chrome returned a fresh fix with reported accuracy about 69 m, with no map-unavailable message. The first native fix had reported about 68 m. Neither was independently compared to ground truth, and no personal coordinates or home-area screenshot were saved. Final running status/counter is in the external `RUNNING_STATUS_20261101.json`.
