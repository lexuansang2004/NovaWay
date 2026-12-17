# GPS-W01 — implementation-author verification, 2026-11-02

Local branch `feat/web-live-device-gps`, parent965d94f. No independent review, PR/CI, merge, ground-truth speed certification or production release is implied.

## Behaviour and trace

`deviceMotion.ts` validates fresh increasing measurements, preserves unknown speed, converts native m/s to km/h and provides a quality-gated displacement estimate. `DeviceMotionPanel.tsx` owns one explicit foreground watch, stop/unmount/hidden-page cleanup and stale/error states. `TripMap.tsx` receives a separate device trail and marker; dragging disables device-follow. No GPS upload, persistence, fabricated trip, face bypass or HERE budget change.

| Acceptance | Evidence |
|---|---|
| AC-GPSW-01/02 | Browser fixture start/stop, hidden/resume, route cleanup, late callbacks, permission error, ordered/stale fixes; watch options and validation unit tests |
| AC-GPSW-03 |15 calculation/transport unit tests: native zero/conversion, absent/invalid speed, accuracy, noise, anchor timing, walking accumulation and discontinuity |
| AC-GPSW-04/05 | Real app/MapLibre with synthetic geolocation transport: separate marker/trail, no writes, blocked trip start, manual drag turns off follow |
| AC-GPSW-06 |320/390/1280 widths, doubled CSS text, keyboard stop; actual IAB lookup reported separately below |

## Preserved failures and corrections

- First fixture setup used an incorrect bare vehicle-array response; the actual API returns `{vehicles:[...]}`. All12 failed at setup; corrected fixture to the real contract before claiming feature evidence.
- One unit expectation at exactly6m exposed floating-point roundoff; displacement now must exceed the accuracy envelope by0.001m.15/15 then passed.
- First full run340/341: SPA-unmount test asserted before passive-effect cleanup committed. Replaced immediate read with a bounded poll for the actual `clearWatch` effect, retaining the leak/late-response assertions. The12-case spec repeated three times:36/36; full rerun341/341, retries0, installed Chrome156, two workers.
- Actual IAB timeout exposed an already-queued waiting timer overwriting the terminal error text. Added a generation guard and a regression that executes a queued tick after the transport error. Final target/root results follow after completion; the341-case full run preceded this last refinement.

## Actual device/browser evidence

Author used computer control to log into the shared synthetic QA account on localhost5173, open journey preparation and explicitly start the native geolocation watch. HERE displayed; geolocation timed out. This is a real error/lifecycle observation, **not** a successful current-position or moving-speed test. No private coordinates or face screenshot was saved.

USB discovery and pairing separately confirmed one iPhone11Pro (`iPhone12,3`), iOS18.3.1. This proves connectivity only, not installed-app/GPS/camera correctness. Existing signing identity must be preserved; no certificate was revoked. Native installation/foreground motion/lock-screen behaviour remain NOT_RUN.

HERE gateway retained its persistent limit500 and existing218 attempts before UI testing. No counter reset, paid plan or subscription change. All automated map tiles and GPS samples are synthetic fixtures; five existing backend cases use the QA mock and are not real-driver recognition evidence.

Final root lint/build/test exit0: web217/217, backend193/193, two existing Fast Refresh warnings and existing chunk-size warning. Final13-case target repeated twice:26/26, retries0. The earlier full341/341 is identified above as preceding the final timer refinement; no final342-case full result is invented. Physical motion, actual phone GPS, native background operation, terrain mesh, independent review and production identity gates remain OPEN/NOT_RUN as applicable.
