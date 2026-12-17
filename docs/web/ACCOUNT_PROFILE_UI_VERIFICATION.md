# ACCOUNT-PUI01 — Verification (2026-11-12)

Author implementation/QA only; independent review, required remote checks and device gate remain pending. Scope: ACCOUNT_PERSONAL_PROFILE_SPEC §7, including the owner's follow-up screenshot of the remaining “Về hồ sơ cá nhân” link.

## Result and scope

Four profile dates now use a Vietnamese calendar dialog: month/year navigation, selected/today distinction, clear, keyboard movement, Escape/outside dismissal and trigger focus return. Review displays dd/mm/yyyy; API dates remain YYYY-MM-DD. Driver/password actions are cards; account navigation uses AccountNavigationLink with border, icon and visible focus. Hrefs and authentication/camera handlers remain unchanged. No backend, API/schema, dependency, storage policy or key changes.

| Evidence | Actual | Limits |
|---|---|---|
| Date helpers | 5/5 unit, included in web283 | Leap years, month clamp, DST/calendar-only handling,1900/9999 and future bounds |
| Profile/account target before auxiliary navigation follow-up |45/45 | Synthetic fixture REST; not owner data or real document verification |
| Full fixture/hook after calendar/card correction |429/429, four workers, retries0 | Before the later presentation-only AccountNavigationLink additions |
| Calendar final assertions |7/7, retries0 | Adds vertical bounds and outside dismissal; no production source change after the429 run |
| Latest affected login/credentials/driver/profile suites |98/98, four workers, retries0 | After AccountNavigationLink; all five affected specs, no new broad suite claimed |
| Latest root lint/build/test |exit0; web283/backend297 | Two existing Fast Refresh warnings and existing chunk-size warning |
| Deployed production bundle, synthetic headless Chrome |PASS: profile/cards/calendar and password-page back link; no page errors or failed requests | Back link: no underline,1px border,46px height, icon and correct /account/profile navigation; no password submission |
| Owner storage, read-only structural check |One encrypted payload; IV/tag envelope lengths valid; no plaintext profile columns | No decryption or personal-field output. Existing encryption/isolation unit tests run; not a new security audit |
| Runtime configuration and budget |Managed relative /here, public marker only; ledger unchanged,321/500 | No live HERE tile, cloud action, billing/settings change or API restart needed |

Images and request fixtures contain only synthetic data. No actual name, contact details, identity values, face image, token, password or key is included in repository evidence. Profile drafts remain RAM-only; snapshots are not placed in browser storage. The UI does not prove document authenticity or production privacy compliance.

## Preserved failures and corrections

- First calendar attempt used an anchored popover that could extend above the viewport. A height limit kept it on-screen but clipped too much of the month. Final implementation uses a centered Dialog; normal desktop/mobile screenshots show the full calendar. Enlarged text may scroll inside the dialog without horizontal overflow.
- The first complete target after the popover adjustment was40 pass/5 fail: two ambiguous day-label regexes in the new tests and three enlarged-text overflow defects. Regexes now identify exact day labels; layout wraps controls and avoids oversized minimum widths. No assertions were removed.
- An older privacy fixture excluded only the password-link title; its new explanatory copy caused a false match. It now excludes the exact approved password navigation card's text, retaining all checks against sensitive /me extras, tokens, images and writes.
- First full run427 pass/2 fail: the account action cards were given a navigation landmark, conflicting with the mobile shell contract. They became a labeled action group. The original navigation tests were not changed; the subsequent full429 run passed.
- First local deployment used an unsupported absolute HERE base and produced a blank startup. The old bundle was restored and the invalid build preserved. Rebuild uses the existing allowed relative /here; a synthetic built-app check verified actual production startup before claiming success. The later navigation-link deployment also passed this built-app check.
- The standalone visual probe initially imported an unavailable package alias. It was corrected to the already installed @playwright/test API; no dependency was installed.

## Native owner Chrome and deployment

Computer Use confirmed the owner had saved the profile before any reload. Only boolean UI states were emitted; no owner field values or screenshots were exported. The final native retry was stopped by the Computer Use URL-confidence guard, and inputs stopped immediately. Built-app headless Chrome evidence is separate and does not replace that missing final native confirmation.

After the follow-up link fix, the corrected static bundle was copied to the existing loopback gateway with an intact previous-bundle backup. The owner tab was not reloaded by automation; existing unsaved password/form input was not touched. No database mutation, face collection, credential change, payment, push or merge. Artifacts/logs and synthetic screenshots are outside Git. Historical REVIEW_NOTES §1–§94 remain unchanged.

## Recheck requested by owner — 2026-11-13

The owner accepted the profile UI and requested a complete recheck before vehicle/rental design. Product source remains `2c48829`; no production source change in this design branch. Fresh root lint/build/test exit0, web283/backend297; all429 fixture/hook cases passed, retries0/four workers, including the auxiliary navigation-link changes. Separate current PostgreSQL/Nest HTTP plus Chrome integration passed16 checks on a new manifest-owned QA database: isolation, consent, ciphertext, revision/ABA/concurrency, failure/restart and actual UI save/reload/delete. The browser flow selected all four calendars and asserted exact ISO dates via the real API after reload. The QA database was removed only after marker verification; the owner's database was never used for writes or decryption. Private credentials/fields/images were not exported.

This closes the earlier gap between the429 full run and the later98 affected run at author-QA level. It does not create an independent review, remote CI result, official identity check or physical-device result. Vehicle/rental prototype checks are documented separately and are not product test evidence.
