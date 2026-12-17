# ID-B01Q — author verification, 2026-11-03

Branch `fix/driver-capture-guidance`, parentee8458e. Actual owner account/vehicle setup succeeded through the running private UI. First owner enrollment returned DRIVER_CAPTURE_INVALID, no profile success claimed. Its exact internal reason was unavailable in the old generic protocol; do not infer it afterward. No screenshot/video/raw face was stored for that operation. Owner personally entered password/consent and submitted final enrollment.

| Check | Actual |
|---|---|
| Synthetic Python gate/reason tests |10 tests (plus equality subcases) PASS: original brightness40/220 and80px boundary accepted; no/multiple face, small/clipped, dark/bright, blur/inconsistent rejected. Fake models/RAM pixels, not recognition evidence. |
| Fixed backend reason mapping |14 cases PASS, unknown/prototype/object/arbitrary values use generic fallback; no arbitrary worker data forwarded. |
| Actual pinned CPU worker sanity |2 PASS: RAM-generated blank frame returns only capture/NO_FACE; three same-public-image frames still yield a valid512-byte reference. Public OpenCV source pinned; no actual owner image or retained raw file. |
| Root lint/build/test |exit0, web274/274, backend262/262. Existing two Fast Refresh/chunk warnings only. |
| Profile/start browser regression |35/35, retries0, Chrome156, QA5194 synthetic REST/camera. Owner5173 form not touched by fixtures. |
| Private API restart |Exact owned start-api helper/PID verified, restarted with same DPAPI secrets/DB, health200 on127.0.0.1:3019. No migrations/key rotation/reset/account or template overwrite. |

Initial Python tests failed four cleanup assertions because the float32 recognizer result was copied unnecessarily before finally cleanup. `astype(copy=False)` fixes the explicit output-buffer cleanup; values/thresholds unchanged, tests pass. It remains best-effort memory release. Original rejected enrollment is not turned into a pass by this change.

The previous393/393 full-browser result belongs to GPS-W02 parent; not rerun as evidence for this narrow message/cleanup change. Current affected35-case browser suite and root/worker tests are above. Independent review, remote checks, actual private retry and calibrated anti-spoof/physical/terrain/privacy gates remain separate. External logs `capture-guide-*20261103`; no private password/vector/coordinates in committed evidence. RND-PH01 draft safely stashed pending resumption. No paid/cloud, OS security, signing-revocation or main-checkout mutation.
