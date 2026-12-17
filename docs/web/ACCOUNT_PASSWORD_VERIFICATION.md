# AUTH-W01 — author verification, 2026-11-03

Local parentad7bbb5. Owner requests a private account, password change and subsequent real face enrollment. No actual owner account/credential/face is created by this QA evidence. The separate private environment and owner-entered password remain next steps. No independent review, remote CI, merge or production/distributed-session certification.

| Layer | Evidence |
|---|---|
| Final root lint/build/test |Exit0, web252/252, backend245/245, existing warnings only |
| Auth/backend target before final null-version refinement |49/49 across6 suites;26 new backend cases in the final root suite include password/hash/version/current-password/Unicode bounds, registration uniqueness race, notifier ordering, HTTP authority/outage and realtime authorization/revocation races |
| New account client unit |10/10: exact unauthenticated registration/authenticated change contracts, UTF8 limits, duplicate, malformed/uncertain reply, actual abort-ignoring15s deadline,204 requirement and old-account response isolation |
| Account/profile/login fixture target |53/53 after corrections, retries0, two workers.16 new credential UI cases plus existing profile/login cases. Synthetic strings only, no actual owner password or camera |
| Actual isolated QA HTTP/socket/DB |9/9: new synthetic account/ver0; two real sockets reach connection-ready; wrong current password preserves sessions; actual204 change disconnects both sockets; old HTTP/WS token rejected; new login works; DB bcrypt/version; simultaneous expected-hash/version replacements yield exactly one winner |
| Full UI suite |379/379, retries0, installed Chrome156/two workers |
| Actual account UI with real API |1/1: register a new synthetic QA account → login → separate password page →204/logout/success notice → old token and old password rejected → new password login. Actual dev UI/API/Postgres, no private owner secret; screenshot/video/trace OFF |

Initial fixture target47/53 preserved. Four failures exposed the real success-banner loss: AppLayout's logout redirect superseded the child route's query flag. Replaced it with a nonsensitive one-use in-memory login notice, not a password/email in URL/storage. Lifetime cleanup now runs before paint. One late-response test released its result immediately after click before navigation actually committed; it now first observes the Dashboard, preserving the late-response assertion. The remaining old profile test legitimately rejected the new “Đổi mật khẩu” link under its original no-password-word rule: now it verifies exactly that approved navigation link, then excludes only that fixed copy while retaining all hash/secret/extra-field/form/write prohibitions. No private fields became allowed.

Session claims are validated against the actual account version for HTTP and initial realtime authentication. Legacy missing-version tokens work only for version0; explicit null/malformed versions reject. Database failure is503 rather than false401. A local shared notifier disconnects established sockets, initial authorization is awaited by early join/location messages, and a second version read closes the pending-auth revocation race. Rejection removes authorization and disconnects even if its notice fails. This is one-process behaviour; already accepted transactions and cross-process deployments retain the documented limits.

The named existing synthetic QA database received only the `users.auth_version` migration; no new DB/container or dev change in AUTH-W01. New disposable QA accounts have no face/trip. Password/hash/JWT values are not included in evidence. A direct DB concurrency test intentionally advances its synthetic account again; that is atomic-update evidence, not a separate notifier/API claim.

Artifacts outside Git: account-{lint,build,test,final-lint,final-build,final-test,backend-target,web-target,web-target-r2,full}-20261103.log; account-http-ws-evidence-20261103.json. Known test credentials are synthetic; actual owner password must be entered privately in the later prepared environment.
