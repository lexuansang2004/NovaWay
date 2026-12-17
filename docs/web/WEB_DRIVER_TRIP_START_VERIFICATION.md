# TRIP-W02 — author verification, 2026-11-02

Implementation began atc004bbe; corrective dependency ae85d53 is documented separately in MOTION_ENTRANCE_FIX_SPEC. No independent approval, remote checks, merge, live-driver identity or physical phone/GPS/terrain PASS.

| Layer | Evidence |
|---|---|
| Client request service |14/14: exact UUID/vehicle/body/token, consent fields, known rejection, lost/malformed response, exact active/ended reconciliation,404 uncertainty, wrong id/vehicle, token replacement, abort and actual35s deadline with abort-ignoring transport |
| Initial new fixture |18/18: synthetic canvas/GPS/REST/audio, camera/consent/profile/accuracy/expiry gates,3RAM captures/one POST, mismatch, uncertain/malformed reply, late camera, cancel/hide/unmount/denial and320/390/1280 reflow. A19th observer/uncertainty regression was then added |
| Existing journey/GPS target |29/29 before the corrective dependency; preserves no early writes and adds the legitimate metadata GET to the old fixture's exact read allowlist |
| Actual built UI/API/DB/local worker |1/1 through localhost5173/API3017: official public same-image reference, synthetic RAM canvas camera and GPS, real JWT/quality/inference/similarity/atomic start, fixed media ended, real end API plus summary, final QA reference removal. Screenshots/video/trace OFF throughout this face-input experiment. This is not a real person's live camera, independent positive/negative recognition, liveness, ground-truth speed or loudspeaker-audibility test |
| Final root gates |lint/build/test exit0, web242/242, backend219/219, existing warnings only |
| Final full UI |363/363, retries0, two workers, installed Chrome156 after the corrective dependency; includes all19 new journey-start fixture cases |

The first full run362/363 exposed a baseline Dashboard OS-reduce defect. Repeated unchanged test3/5, then stashing all unfinished TRIP-W02 and repeating on parentc004bbe1/5 established baseline reproduction. Dedicated fix branch ae85d53 introduced targeted CSS and layout-effect finalization; original tests/thresholds unchanged,20/20 repeats and50/50 settings suite. TRIP-W02 was restored, its REVIEW_NOTES draft renumbered80 after committed79, preserving all earlier history. Final combined regression is tracked separately; failure is not erased or called a pass.

Observer polling may discover an active trip before the initiating POST returns. Parent now retains the locked capture/uncertain operation until exact resolution, preventing poll-driven unmount from losing its request id. Cancel/hide stops media and waiting but never promises a committed trip was rolled back. Parent owns post-ACK greeting so child cleanup cannot silence it; confirmed end cancels greeting. No new POST/id while uncertain.

No raw face persistence, paid inference, HERE cap reset, new DB or main-checkout mutation in this branch. Synthetic HTTP-test trip ended and reference absent after real-pipeline check. Borrower eligibility/cooldown, actual vehicle hardware binding, GPS publishing and terrain remain separate dependencies.

Owner subsequently asked for a private account plus password management and real face enrollment. Those are follow-up account/environment steps: never enroll a real face into the shared QA database/account or reuse its public test JWT secret as a private environment. Password entry/confirmation is the owner's interaction; no password/2FA/private face should be sent to chat. That request does not turn the public-image test above into live-driver evidence.

External evidence: web-start-{lint,build,test,final-lint,final-build,final-test,full,full-r3}-20261102.log; web-start-{existing-target,new-target,motion-diagnostic}-20261102.log; web-start-real-20261102.log/evidence JSON. No frame/body/token/vector artifacts.
