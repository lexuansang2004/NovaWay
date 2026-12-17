# ID-B01 local verification —2026-11-02

Owner chose encrypted persistent derived references, fixed30 days and early deletion. Implementation spec preceded source. Results below are implementation-author evidence, not independent approval, production privacy/liveness certification or trusted initial driver vetting.

| Layer | Actual |
|---|---|
| Root lint/build/test | exit0; web202/backend193. Existing2 Fast Refresh and chunk-size warnings only |
| Backend identity unit tests |19/19: AAD owner/model/key/date binding, ciphertext/tag/wrong-key rejection, descriptor validity, reauth/consent/vehicle gate before extraction, exact expiry, preserve prior row on failure, cleanup replacement isolation and production configuration rejection |
| Browser new fixture |14/14 after correcting3 ambiguous status selectors. Synthetic canvas only; real hook/component lifecycle,3captures/one POST, cancel/late camera/unmount/hidden/denied, delete and320/390/1280 reflow. No actual face captured |
| Full Playwright |329/329, retries0, two workers, installed Chrome. Includes5 existing backend cases using QA mock setup, not identity evidence |
| Existing isolated QA DB |9 checks passed, synthetic normalized512-byte descriptor. Migration, authenticated encryption/expiry, reconstructed service, failed replacement, fresh IV/id, expiry cleanup, concurrent enrollment/delete advisory lock, repeat delete. Final rows0 at end of this layer |
| Stateless real OpenCV worker |5checks passed: same-public-image photometric variants accepted; blank, multiple faces, malformed encoding and wrong count rejected. Input public image existed only in RAM. No independent positive pair, recognition accuracy or anti-spoof proof |
| Actual HTTP pipeline |7checks passed: JWT rejection, consent/reauth, forbidden client owner field, real worker malformed JPEG rejection, real public-image extraction -> encrypted QA row. API metadata only, no-store. Public same-image QA reference remains until explicit QA deletion; no owner's reference was enrolled |

Pinned OpenCV Zoo revision/model digests in worker source; venv isolated outside repo. Server encryption key generated randomly and protected with Windows CurrentUser DPAPI outside Git. Child worker environment excludes JWT/HERE/AWS/encryption keys. No frame/image request-body logs or image-file writes added. Buffer release is best effort, not physical swap/WAL/backup erasure certification.

Native Chrome login was exercised; final profile/delete UI inspection was interrupted when Computer Use could not confidently establish the browser URL. Do not count it as an actual Chrome deletion PASS. Local API restarted with the same protected key; DB/reconstructed-service checks are distinct from a completed physical-camera enrollment. Real owner enrollment, live matching, calibration/anti-spoof, trusted initial identity and device gates remain NOT_RUN. No shared QA account may enroll the owner's face.

Preserved evidence outside Git: driver-profile-{lint,build,test,full}-20261102.log; target initial andr2 logs; driver-profile-db-evidence-20261102.json; driver-profile-http-evidence-20261102.json; driver-local-20261102/worker-qa-result.json and model manifest. No raw images, descriptors, tokens, key or local private paths copied into this document.

New owner-approved membership/eligibility requirements were recorded after this step: borrower-only enrollment must accept approved vehicle access; document eligibility/request/approval/cooldown need their own specification/schema. This step's owned-vehicle prerequisite is current behaviour, not the final borrower requirement. Next step must change that prerequisite before exposing borrower enrollment and bind matching proof to live profile/account/vehicle. Hardware purchases/relay experiments remain separate.

## ID-B01F correction, 2026-11-02

Found a real UI/fixture contract defect: a bare-array vehicle response had masked the actual wrapped payload. Both initial load/refresh now use `getDriverVehicles` with runtime shape checking and the existing request abort/timeout/token guard. Corrected fixture and added malformed/refresh cases. Author gates: root lint/build/test exit0, web228/backend193;11 contract cases and16 profile fixture cases passed. No new full-suite result claimed for this small correction; preceding GPS full run is documented separately.

Actual computer use on localhost5173 with API3017 confirmed the owned-vehicle enrollment section appears, reload confirms status, and explicit deletion of the public-image synthetic QA reference completes. This supersedes only the previous statement that this reference remains. The native Chrome interruption stays historical; the new observation was IAB, with no real camera capture. QA profile is now absent. Screenshot contains no face or private GPS. No personal enrollment, matching/anti-spoof/device PASS, new DB or paid service.
