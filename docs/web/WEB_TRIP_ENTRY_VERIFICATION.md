# TRIP-W01 — local verification, 2026-11-02

Implementation-author evidence only. Parent snapshot `8ea9352`; branch `feat/web-trip-entry`. Independent review, remote checks and merge are pending. The complete identity → start → tracking → end feature is not accepted by this report.

## Result and scope

| Check | Actual | Evidence class |
|---|---|---|
| Root lint | Exit 0; two existing Fast Refresh warnings | Local tools |
| Root build | Exit 0; existing bundle-size warning | Local tools |
| Root test | Web 189/189, backend 174/174 | Unit/service tests |
| Final full Playwright | 302/302, two workers, retries 0, no flaky/skip summary | Real installed Chrome; fixture transports plus five existing backend integration cases |
| Real app browser | QA login → dashboard → preparation; registered vehicle shown; HERE rendered; automatic lookup attempted | Computer use on the managed localhost build |
| Real location | IAB timed out after 12 seconds; final preparation shows unavailable rather than continuing to claim it is locating | Actual failure path; no invented fix or precision PASS |
| Real greeting | Initial Web Speech path lacked bilingual system voices; bundled fixed WAV subsequently reached media ended and the completed UI state | Actual browser media playback; physical speaker audibility/pronunciation not independently assessed |
| HERE cap | Existing total 500, used 217, remaining 283 when checked after managed build update | Local gateway counter, not an account-wide provider usage certificate |
| Registered-driver identity / real ignition / full trip start | BLOCKED / NOT_IMPLEMENTED | No enrollment/matching capability or vehicle signal is invented |

The full suite uses secondary API 3018 / fixture web 5174 against the existing isolated synthetic QA database. The visible app stays on 5173 / API 3017. No new database, paid provider activation, schema, backend, mobile, Unity, dependency, lockfile or CI change. Existing mock-provider API regression tests do not prove real driver identity. The old synthetic presentation trip stays ended.

## Acceptance trace

| AC | Evidence |
|---|---|
| ENTRY-01 | Dashboard keyboard/touch/reflow tests, Help router tests and journey dashboard-entry test; menu/hero are Chuyến đi, CTA enters preparation |
| ENTRY-02 | Journey tests: no vehicles, failed fetch/retry, preferred active vehicle and explicit inactive choice; no activation/write request |
| ENTRY-03 | Journey automatic lookup once across polling, denied/timeout recovery; live-map accuracy/stale/approximate/vehicle-isolation tests; IAB timeout separately recorded |
| ENTRY-04 | Consent starts unchecked; even with consent the unavailable identity capability blocks start; read-only network assertions, no camera or mock verification call |
| ENTRY-05 | Unit tests at 05:59:59/06:00/17:29:59/17:30/midnight/UTC boundary; real map fixture crosses both boundaries, preserves canvas/marker, retains raster on failed replacement and retries; existing realtime/reflow regressions |
| ENTRY-06 | Optional Web Speech language/sequence/error/abort/timeout tests; bundled WAV checksum, exact segment metadata/order and silence checks; actual HTML media playback with missing system voice, media failure and no trip write |
| ENTRY-07 | Page hide/unload creates no trip-end request; real engine automation remains a proposal |

## Failures retained and corrections

1. Initial target suite: 40 pass / 1 fail. Speech fixture supplied plain voice objects to a native utterance requiring native voice instances; the fixture boundary was corrected. This was not reported as product speech success.
2. Initial full run: 287 pass / 14 fail. Three backend cases used the wrong runner API URL (3000); several locators/oracles still described the old menu/hero/manual-only location; Help had contradictory old bans; whole-canvas pixel comparison ignored the changed canvas height when an error banner appeared. The final visual oracle compares a fixed opaque raster patch relative to the canvas. Assertions still check retained imagery, no writes, no identity bypass and realtime behaviour.
3. A 301-case run passed before the bundled-audio enhancement. It does not replace the final 302-case evidence.
4. Real IAB timeout exposed a preparation-copy defect: the map reported failure while preparation still said it was locating. The final state distinguishes locating, ready and unavailable.
5. Real IAB missing voices led to an offline-generated fixed greeting. First media target run: 14 pass / 2 fail because the test expected HTTP 200 while the browser correctly requested a media range (206). The oracle accepts successful 200/206 responses and still requires completed playback; failed media remains a negative case.
6. A local type-check initially rejected Node-only asset integrity test imports. The test now explicitly references the already-installed Node type definitions; no dependency/config change. Final type-check/build passed.

## Evidence provenance and limits

External logs are retained as `trip-entry-audio-lint-final-20261102.log`, `trip-entry-audio-build-final-20261102.log`, `trip-entry-audio-test-final-20261102.log`, `trip-entry-audio-full-final-20261102.log`. Earlier target/full logs are preserved rather than overwritten. The managed build uses API 3017 and server-side HERE credentials through the existing capped gateway; real credentials are not bundled or committed.

The fixed audio is 242,766 bytes, PCM mono 22,050 Hz, Vietnamese then 0.5-second silence then English. `apps/web/public/audio/journey-welcome.json` pins model revision, text and segment checksums; `ATTRIBUTION.md` records source model cards. Offline generation used public stock models and fixed text only; no user voice, face, account data or paid synthesis API. Engine/models remain outside the product repository/runtime.

No current personal coordinates or home-location screenshot is stored as evidence. Native phone, physical ignition, face matching/anti-spoof, background GPS, terrain mesh and privacy/retention acceptance remain separate gates. The next proposed engineering dependency is TRIP-ID00 in `WEB_TRIP_ENTRY_SPEC.md`.
