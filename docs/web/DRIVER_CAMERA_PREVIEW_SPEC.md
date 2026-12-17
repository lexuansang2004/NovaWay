# ID-CAM01 — front camera preview orientation

2026-11-05; parent4d1c34b; branch `fix/driver-camera-preview`; commit `fix: mirror driver camera preview`.

Owner reports reversed camera preview and requests correction. The two front-camera views currently render untransformed video (`DriverProfilePage.tsx:156`, `JourneyIdentityStart.tsx:105`). Treat this as horizontal selfie-preview orientation: default to a mirror, with an explicit accessible horizontal-flip control so either camera/driver orientation can be used. Do not infer a vertical sensor rotation defect without evidence.

| ID | Acceptance |
|---|---|
| AC-CAM-01 | Both enrollment and pre-trip matching share the same preview component. Default horizontal mirror, no vertical rotation, aspect ratio preserved. While active, a keyboard-operable button with `aria-pressed` toggles only preview orientation and labels its current mode. No preference persistence or extra camera request. |
| AC-CAM-02 | Preview transform is CSS only. Existing canvas drawImage uses original video pixels in both modes; synthetic asymmetric-color browser checks inspect decoded request frames to prove they remain upright/unmirrored. No change to face model, thresholds, descriptor, API, schema or existing encrypted profile. |
| AC-CAM-03 | Existing consent/password prerequisites, RAM-only frames, track release, cancellation/unmount and user-submitted save remain. No raw image/video persistence; permission to retain the existing encrypted derived reference keeps the previously selected fixed30-day lifecycle and early deletion. |
| AC-CAM-04 | Target profile/start browser regression plus root lint/build/test. No real face screenshots, traces or recordings. Actual owner enrollment metadata verified separately with counts/envelope-length/expiry only, no descriptor decryption. Actual camera comfort remains owner confirmation, not recognition/liveness certification. |

Current owner reference was successfully saved after owner-submitted final enrollment in the prior session. A read-only metadata check today confirms one encrypted reference with the expected envelope lengths and fixed30-day expiry. Existing sample is retained; this UI correction does not require reenrollment or extend expiry. Actual GPS movement and photogrammetry remain separate work.
