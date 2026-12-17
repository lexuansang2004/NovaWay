# ID-CAM01 verification — 2026-11-05

Author local QA, parent4d1c34b. Independent review/remote checks pending; no external push or merge.

| Evidence | Result / limits |
|---|---|
| Root lint/build/test | exit0, web274/274 and backend262/262. Two existing Fast Refresh warnings and existing chunk-size warning. Backend Jest reported a worker force-exit warning; diagnostic recorded separately, not hidden as clean teardown. |
| Profile + journey-start Playwright |40/40, Chrome, two workers, retries0. Includes5 new tests: default/alternate preview orientation on both pages and320px/32px keyboard/reflow. Synthetic four-color quadrants only; decoded request JPEGs retain all four original corners in both modes. |
| Existing lifecycle regression | Same target suite covers consent/password gates, late/denied camera, cancel/hidden/unmount cleanup, one POST, expiry and uncertain-start reconciliation. No assertions removed or weakened. |
| Owner reference | Previous owner-submitted save succeeded. Today marker-guarded read-only private metadata verified1 encrypted profile, expected512/12/16 envelope byte lengths and fixed30-day expiry. No template decryption or raw/identifier output. Restart used the same protected keys and DB. |
| Actual local services | Private API health200; web restored after archiving stale lock only after verifying its PID absent. HERE ledger retained221/500 before UI check, never reinitialized. |
| Actual IAB GPS | Auto lookup and explicit foreground watch both timed out after12s. HERE attribution loaded. No private trip started or GPS published; physical movement NOT_VERIFIED. No invented coordinates, IP fallback or loosened accuracy requirement. |

Preview default is horizontal mirror; the accessible flip only changes CSS. Capture canvas/model/API/encryption and saved reference are unchanged, so reenrollment is unnecessary. Current mode is page-local RAM state. Native comfort/orientation feedback remains owner verification; no live face screenshot/trace/video was taken. Retaining the encrypted derived reference does not authorize raw face persistence. Liveness, calibration, device GPS, terrain and privacy release gates remain separate.

Follow-up: backend262/262 passed under --runInBand --detectOpenHandles with no reported open-handle diagnostic. The initial parallel force-exit warning remains recorded, cause NOT_VERIFIED. Actual IAB after deployment confirms the existing profile is still registered with the same expiry, camera off and no raw frame recording. Deployed app source5fe0684; no reenrollment.
