# ID-B01Q — actionable capture quality feedback

2026-11-03, parentee8458e, branch `fix/driver-capture-guidance`, commit `fix: explain driver capture quality failures`. Actual private owner registered and saved an active vehicle. Three RAM captures were rejected with existing DRIVER_CAPTURE_INVALID; no reference was stored. The generic message did not identify which capture-quality condition failed. Input failure does not establish a model defect or an identity result.

Before code: keep every detector/box/brightness/blur/consistency threshold unchanged. The stateless worker may return an allowlisted reason token only (NO_FACE, MULTIPLE_FACES, FACE_TOO_SMALL, FACE_CLIPPED, TOO_DARK, TOO_BRIGHT, BLURRED, INCONSISTENT, INVALID_CAPTURE). No face box, landmark, descriptor, raw image, exact measurement or trace in error output/evidence. The backend maps known reasons to fixed actionable Vietnamese messages under existing400 DRIVER_CAPTURE_INVALID; unknown/absent reason preserves generic compatibility. No API field/status/schema or authentication bypass.

| ID | Acceptance |
|---|---|
| AC-CAPGUIDE-01 | Every existing quality gate retains its logic/threshold; distinguish no/multiple face, small/clipped, dark/bright, blurred and inconsistent using allowlisted labels. Malformed input stays INVALID_CAPTURE, unavailable model stays unavailable. |
| AC-CAPGUIDE-02 | Backend only renders fixed messages for known labels, never passes arbitrary worker output through. Existing profile and start callers can show this existing message. Error output never contains frames, measurements or descriptor; no new raw persistence/logging. |
| AC-CAPGUIDE-03 | Capture page gives practical positioning/lighting guidance. Existing consent, reauthentication, RAM cleanup and user-confirmed enrollment remain. Actual owner retries only when ready; browser-control credential handoff applies to final save. No threshold reduction, fake recognition or success without server status. |
| AC-CAPGUIDE-04 | Python gate/reason tests using synthetic RAM input + fake detector, backend allowlist tests, root gates and profile/start browser regression. Actual private enrollment result reported separately; no raw/private screenshot. |

RND-PH01 work is preserved separately while this observed enrollment issue is addressed. No private owner password/template copied into QA or committed evidence. This fix improves rejection guidance; it does not establish liveness or calibrated recognition quality.

Synthetic cleanup tests also exposed an unnecessary copy of the already-float32 SFace output. Use dtype conversion with copy=False so the original float32 feature view is cleared by the existing finally cleanup. Numerical thresholds/results are unchanged; this is best-effort RAM cleanup, not a physical-memory erasure guarantee.
