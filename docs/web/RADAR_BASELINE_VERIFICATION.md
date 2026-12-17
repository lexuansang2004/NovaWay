# RDR-01 — Browser fixture baseline

## Authorization and scope

RDR-00 is conditionally approved. RDR-01A ran without source changes at
`4d8283301fca387b60b2a6e9fdddab8aeb02e48f`: backend 357/357, web 438/438,
lint and build passed; browser execution was blocked by the missing managed
Chromium executable. Discovery found 545 tests, not 545 executed tests.

The owner authorized RDR-01B on branch `test/rdr-01b-browser-fixture` with only
three repository files allowed: this document, `apps/web/playwright.fixture.config.ts`,
and an appended section in `NovaWay_COMPLETE_MICRO_STEP_PLAN.md`.
Commit message if separately requested: `test: add isolated Chrome fixture baseline`.
No commit, push, merge, installation, database operation or deployment is authorized.

Application code, default Playwright configuration, existing tests/fixtures,
dependencies, Backend, shared types, Flutter and Unity remain protected.
Radar, heading changes, collision risk and a new voice priority are not implemented.
All unapproved Radar model/quality/encounter parameters remain PENDING APPROVAL.

## Environment and baseline

Before changes: C worktree clean, HEAD matches the candidate, no other observed
Node test/build process uses it. D checkout is not changed; its existing modified
Flutter generated registrant is protected. A manifest hashes all 936 tracked files.
Node 24.17.0, pnpm 11.14.0, Playwright 1.61.1 and system Chrome 157.0.8103.79
were rechecked. These versions are observations, not permanent requirements.

## Fixture configuration contract, before implementation

- Use a separate config and the installed `chrome` channel with a temporary browser
  profile. Do not alter `playwright.config.ts` or download a browser.
- Fixed loopback Vite origin `http://127.0.0.1:5197`, strict port, no reuse of an
  existing server. Ignore remote E2E target overrides.
- Compile `VITE_API_BASE_URL=http://127.0.0.1:5319/api`,
  `VITE_HERE_API_KEY=fixture-here-key-not-for-live-use`,
  `VITE_HERE_BASE_URL=` and `VITE_LOCAL_NAVIGATION_ENABLED=true`.
  Preserve the QA guard exactly; do not promote any real source to verified.
- Set the existing test-side `QA_EXPECTED_API_ORIGIN=http://127.0.0.1:5319`
  to the same origin so the Socket.IO port assertion remains meaningful.
- One worker, no retries, no exclusive tests, no service workers. Explicit suite
  allowlist; a CLI filter can narrow it but must not select unrelated tests.
- Existing fixtures fulfill API calls, HERE copyright/raster requests and, where
  used, Socket.IO. GPS and speech probes are synthetic and not physical evidence.
- Add a fail-closed browser proxy to closed loopback port 9, with only the QA
  origin bypassed. Verify the proxy rules using harmless loopback sentinels and
  a reserved invalid hostname before the E2E campaign. No production URL is probed.
- Collect JSON/HTML reports, screenshots, traces and Chrome NetLog outside the
  repository. No owner profile, credentials, database or paid service is used.

## Reviewed suite allowlist

| Suite | Isolation and coverage |
|---|---|
| `road-safety-preview.spec.ts` | Pure synthetic catalog/SVG; no API/provider; 1km, current/upcoming, direction/vehicle/layer/expiry |
| `road-safety-import.spec.ts` | Local snapshot requests fulfilled/held by tests; external requests aborted; replay, digest, errors |
| `traffic-sign-voice.spec.ts` | Local entry, synthetic SpeechSynthesis; exact texts, cooldown, mute/errors, reflow |
| `journey-sign-integration.fixture.spec.ts` | Navigation helper intercepts all API/HERE/Socket.IO; catalog/GPS/speech fixture; guard, safety, mini |
| `destination-navigation.fixture.spec.ts` | Same intercepted helper; search/routes/instructions, voice, GPS gating, full/mini/real browser PiP |
| `journey-guidance-hud.fixture.spec.ts` | Same helper; HUD, off-route, responsive presentation, day/night |
| `device-motion.fixture.spec.ts` | All API and HERE calls fulfilled; fake geolocation and no active trip; speed/invalid/stale/cleanup |
| `trip-gps.fixture.spec.ts` | All REST writes fulfilled in RAM; Socket.IO emulated, HERE fulfilled, fake geolocation; sharing/full/mini/PiP |

No golden-path, session-auth, database-backed or attended/manual test is selected.
Their exclusion is by safety scope, not a claim that they pass.

## Commands and side effects

From `apps/web`, with an absolute artifact directory outside the repository:

```powershell
$env:NOVAWAY_FIXTURE_ARTIFACT_DIR = Join-Path $env:TEMP ('novaway-fixture-' + (Get-Date -Format 'yyyyMMdd-HHmmss'))
pnpm exec playwright test --config=playwright.fixture.config.ts --list
pnpm exec playwright test --config=playwright.fixture.config.ts
```

Check port 9 has no listener and the QA port is free before running. If Chrome is
missing, a port is occupied or isolation checks fail, stop; do not install, reuse
another server or weaken a guard. Preserve old artifacts when choosing paths.
The test runner may create Vite/cache artifacts; reports go to the external folder.

Regression gates run sequentially: existing root lint, all workspace test scripts
with bounded workers, and all workspace build scripts. Build may replace ignored
`dist`/version/cache artifacts; previous web build is backed up first. It is not
deployed. Compare protected file hashes and old plan bytes after the gates.

## Results and evidence

The document was created before configuration code, with results NOT_RUN.
The following are actual execution results from 17–18 November 2026 (Asia/Saigon).
Local evidence root for this run:
`C:/Users/LENOVO/AppData/Local/Temp/novaway-rdr01b-20261117-233407/`.
Temporary evidence can be removed by the operating system; nothing is uploaded.

### Browser execution

Installed Chrome launched successfully without downloading a browser. A smoke
test opened the guarded Journey QA entry and passed the integrated 1km/current/
upcoming/cooldown scenario. This separate smoke is not added to the unique count.

| Suite | Final passed | Failed | Total |
|---|---:|---:|---:|
| destination-navigation.fixture.spec.ts | 19 | 0 | 19 |
| device-motion.fixture.spec.ts | 14 | 0 | 14 |
| journey-guidance-hud.fixture.spec.ts | 9 | 0 | 9 |
| journey-sign-integration.fixture.spec.ts | 15 | 0 | 15 |
| road-safety-import.spec.ts | 6 | 0 | 6 |
| road-safety-preview.spec.ts | 12 | 0 | 12 |
| traffic-sign-voice.spec.ts | 6 | 0 | 6 |
| trip-gps.fixture.spec.ts | 22 | 3 | 25 |
| **Final campaign** | **103** | **3** | **106** |

One worker, retries 0, skipped 0. The final campaign took about 226 seconds.
Screenshots and traces exist for all 106 cases. Browser PiP was exercised by the
existing real Document PiP tests, not by a replacement implementation. All speech
assertions in this campaign use synthetic callbacks; audible/native speech is
NOT VERIFIED. Heading has no corresponding implemented fixture here and remains
NOT VERIFIED; no heading behavior was added.

### Failures, earlier attempts and classification

- First complete campaign: 101 passed / 5 failed. One failure came from the new
  config omitting `QA_EXPECTED_API_ORIGIN`, making an existing port assertion
  compare 5319 with its default 3000. Fixed in the allowed config only, then ran
  the entire unchanged 106-case campaign again. The port case passed.
- Final failures: `trip-gps.fixture.spec.ts` line 229, keyboard cases at 320,
  390 and 1280 px. Expected PiP button focused; screenshot shows the safety voice
  control focused instead. The older test does not traverse the safety toggle
  and mode control introduced by SAF-VOICE02. Test-contract mismatch is the
  source-supported diagnosis; no application or assertion change was made.
- `unmount before detail returns ignores late success` at line 108 failed in
  the first campaign (expected 0 watches, got 1), then passed in the final one.
  This is cross-run instability, not a repaired bug. It navigates to Dashboard,
  which JRN-MINI01 explicitly keeps mounted. Actual unmount/late-result coverage
  needs a separately approved test review; do not declare this scenario stable.
- Initial network probe: the Playwright proxy option placed the subtractive
  loopback rule after the exception and blocked the QA origin. Corrected within
  this config using explicit ordered Chrome flags. A second diagnostic hit a
  failed-navigation race; separate pages removed that diagnostic race. Third
  probe passed. All failed attempt logs/results remain in evidence.
- Standalone TypeScript CLI initially needed TS6 `--ignoreConfig` and explicit
  `--types node`. The corrected invocation passed without source or dependency
  changes. These invocation failures remain in evidence.

Chrome bypass rule ordering is documented in
[Chromium proxy support](https://chromium.googlesource.com/chromium/src/+/HEAD/net/docs/proxy.md#proxy-bypass-rules).

### Network and console evidence

- `network-probe-3/probe.json`: QA origin accessible; unhandled API HTTP and
  WebSocket to a harmless loopback sentinel blocked; sentinel received 0 HTTP
  and 0 upgrade requests; reserved invalid external hostname blocked. No real
  API/provider endpoint was probed.
- `fixture-final/network-audit.json`: streamed all 3 final Chrome NetLogs,
  1,278,608 events. All 11,651 actual HTTP send-header events have host
  `127.0.0.1:5197`. TCP connect attempts target only QA port 5197 or the closed
  proxy port 9. IPv6 UDP connect metadata had 0 recorded sent bytes; it is not
  interpreted as an external HTTP request. The earlier draft audit confused
  local ephemeral ports with remote endpoints; it is retained separately.
- `fixture-final/console-audit.json`: 106 traces inspected, 0 pageError events,
  39 console resource errors. Do not call this an error-free browser run.
- `fixture-final/http-error-audit.json`: expected negative fixtures include
  422/429/503 responses and one failed-end 500. In addition, the GPS-only helper
  lacks a navigation-status mock when navigation is enabled: 26 mocked 500
  responses at `/api/navigation/status`. A local 404 also appears in console.
  These are fixture coverage/noise issues, not production requests or DB writes.

### Regression gates

| Gate | Actual command | Result |
|---|---|---|
| Lint | `npm run lint` | PASS; same 3 Fast Refresh warnings |
| Workspace tests | `pnpm -r --workspace-concurrency=1 --if-present test --maxWorkers=2` | PASS; backend 357/357, web 438/438 |
| Build | `pnpm -r --workspace-concurrency=1 --if-present build` | PASS; existing chunk-size warning; not deployed |
| Config types | `pnpm exec tsc --ignoreConfig --noEmit --skipLibCheck --module NodeNext --moduleResolution NodeNext --target ES2023 --types node playwright.fixture.config.ts` | PASS |
| Fixture browser | `pnpm exec playwright test --config=playwright.fixture.config.ts` | FAIL; 103/106 passed, no retry/skip |

Tests/build are the root scripts expanded with sequential workspace/worker
controls. Scripts, assertions and dependency versions are unchanged.

Evidence: `fixture-final/results.json`, `fixture-final/html/index.html`,
`fixture-final.log`, `browser-summary.json`, `lint.log`, `unit.log`, `build.log`,
the config-typecheck logs, snapshots, and artifact backup. Initial campaigns and
diagnostic failures are kept, not overwritten with a green result.

## Acceptance and limitations

RDR-01B requires Chrome/QA launch, valid guarded fixture environment, allowlisted
suite regression, isolation, unchanged protected files, unit/build regression and
actual evidence. Discovery alone is not execution. Native browser PiP is distinct
from physical mobile testing. Mock speech callbacks are not audible output proof.
Missing heading behavior, live GPS, real road data, mobile/Unity and database E2E
remain unverified/out of scope. Preserve failures and propose RDR-01C if a fix
requires protected source/test changes; never skip or weaken an assertion.

Stop after the RDR-01B report. Do not proceed to RDR-02 or Radar implementation.

### Acceptance disposition

**RDR-01B: FAIL.** Browser recovery works, but AC-10 (all selected regression
fixtures pass) is not met. It is not PASS WITH LIMITATIONS.
AC-01…09 and AC-11…15 have execution/source evidence. Final `snapshot-after.json`
confirms all 935 protected tracked files are unchanged, only the old plan has
appended bytes, and exactly the two approved new files are untracked. All old
plan bytes and the modified D Flutter file are preserved. No test listeners are
left on ports 9/5197/5319. The missing live/device/audio coverage above is not
claimed as passed.

Proposed RDR-01C, requiring approval: review only the protected GPS fixture/test
against JRN-MINI01 and SAF-VOICE02. Preserve meaningful pending-request unmount
coverage; check all added keyboard controls rather than weakening focus checks;
complete the GPS-only navigation-status mock. Do not change the application to
satisfy an outdated test, drop failures, or proceed to Radar before this gate is
resolved. No RDR-01C change is made by this step.

## RDR-01C — targeted stabilization (authorized 2026-11-18)

Baseline: same HEAD `4d8283301fca387b60b2a6e9fdddab8aeb02e48f`, branch
`test/rdr-01c-baseline-stabilization`. RDR-01B's three uncommitted files were
verified against its delivery hashes, copied for evidence and carried unchanged
onto this branch. No reset, stash, merge, commit, install or checkout D change.

### Change plan before edits

| Allowed file | Reason | Guard |
|---|---|---|
| apps/web/e2e/trip-gps.fixture.spec.ts | keyboard order/visibility/activation, actual unmount and pending request synchronization, exact navigation-status mock | 3 viewports; 10 independent lifecycle repeats; all 106 fixtures |
| apps/web/e2e/road-safety-preview.spec.ts | browser-generated /favicon.ico on QA-only HTML with no icon, not a missing production asset | exact fixture resource treatment only; console/network audit; 12 road-safety cases |
| docs/web/RADAR_BASELINE_VERIFICATION.md | append this step's contract and actual evidence | preserve all RDR-01B bytes |
| NovaWay_COMPLETE_MICRO_STEP_PLAN.md | append RDR-01C scope/status | preserve all earlier bytes |

Everything else, including the uncommitted fixture config, remains protected.
Proposed commit if separately requested: `test: stabilize targeted browser baseline`.

### Investigation before changes

- Source/DOM and real Chrome at 320/390/1280 confirm the order: navigation voice,
  optional enabled voice test, safety voice, safety mode, PiP, GPS sharing. Safety
  toggles with Space, mode changes with arrows, PiP opens with Enter. Required
  controls are visible and keyboard-reachable; buttons have a solid 2px focus ring.
  The old fixed Tab sequence omitted the added safety controls (SAF-VOICE02).
- Additional real UI finding: closing PiP returns focus to BODY, even after its
  canvas returns, the opener is brought forward and render frames finish.
  Record this as a focus-restoration bug and keep a regression assertion for it;
  do not fix JourneyWorkspace/application source in this step. The baseline may
  remain blocked even if the stale Tab assumptions are corrected.
- Original alleged unmount case was repeated 10 times with no retries: 5 passed,
  5 failed. It navigates to Dashboard, which does not unmount JourneyWorkspace
  under JRN-MINI01. Its immediate assertion races a released GET response.
- The real GPS panel aborts verification on unmount/session change. Revised test
  must wait for the held request, actually sign out/unmount, observe cancellation,
  then release the fixture response and verify no watch/upload/resurrection.
- Keep Dashboard persistence covered separately by the existing SPA-navigation
  case, including a held verification response. Do not add/remove test cases.
- GET /api/navigation/status is a valid new mount request when the existing flag
  is on. The GPS-only fixture must return its modeled disabled status, not a
  generic 500. Preserve unknown-route failures and intentional failed-end 500.
- The earlier local 404 is /favicon.ico requested by Chrome for QA HTML without
  an icon. Production index.html already has an existing /favicon.svg. Do not
  change production HTML/assets or suppress arbitrary 404/errors.

Evidence root (outside repository, not Windows Temp):
`C:/Users/LENOVO/.codex/visualizations/2026/08/24/01a031d9-b820-73c3-95d4-66206a4bf38a/rdr01c-20261118-003103/`.
It contains copies of essential RDR-01B logs/JSON/failure images/traces with the
original Temp evidence preserved, the original 10-run campaign, and pre-change
keyboard/PiP probes. This is local evidence only; nothing is uploaded.

Results after edits: NOT_RUN. Run full 106 without skip/retry and all Node/static
/build gates. Run actual-unmount and persistence cases 10 times independently.
Do not call a confirmed focus bug PASS or start RDR-02 without approval.
### RDR-01C final results — 2026-11-18

**Final acceptance: BLOCKED. Browser gate: FAIL (103 PASS / 3 FAIL).**
No application source was changed. Do not start RDR-02 from this result.

#### Repository and change boundaries

- Worktree: `C:/Users/LENOVO/.codex/worktrees/here-web-map/NovaWay`.
- Branch: `test/rdr-01c-baseline-stabilization`; HEAD unchanged at
  `4d8283301fca387b60b2a6e9fdddab8aeb02e48f`.
- RDR-01B's modified plan and two untracked files were preserved before branching.
  Its fixture config remains byte-identical. The RDR-01B report and plan content
  remain exact byte prefixes of the updated files. No staging/commit/push/merge.
- Tracked files: **936**, of which **933 unchanged, 3 modified, 0 deleted**.
  Modified: the plan and the two E2E files below. Two untracked files remain from
  RDR-01B (fixture config and this report); neither counts as tracked.
  The previous count of 935 protected files meant 936 total minus the one allowed
  modified plan, not a missing/deleted file.
- SHA-256 comparison of all 936 tracked paths against the entry manifest found
  changes only in the three approved tracked paths. Checkout D's existing modified
  Flutter registrant kept SHA-256
  `79405973DBA356754B29CB7F6C25E49760A0D1D7C4BB2B98AAFEE55B176DA9A6`.
- Build/cache artifacts were allowed; existing generated dist/version outputs were
  copied to the external evidence directory before building. No dependencies,
  lockfiles, API/schema/database, Flutter or Unity changes. Radar remains absent.

#### Exact files changed in RDR-01C

| File | Change and reason | Risk / protection | Rollback |
|---|---|---|---|
| `apps/web/e2e/trip-gps.fixture.spec.ts` | model disabled GET navigation/status; synchronize held requests; verify actual logout/unmount and Dashboard persistence separately; traverse all keyboard controls and retain PiP return-focus assertion | test-only; unknown requests still fail; intentional failed-end 500 remains; 10 repeats each lifecycle case and all 106 fixtures | restore only this step's patch from the entry/HEAD file after review; no broad Git reset |
| `apps/web/e2e/road-safety-preview.spec.ts` | supply a data-URI icon only if this QA page declares no icon, avoiding its implicit favicon request | test-only; no arbitrary console suppression/resource interception; 12/12 suite passed, but another QA entry still has a favicon 404 | remove only the eight added setup lines |
| `docs/web/RADAR_BASELINE_VERIFICATION.md` | append change contract, evidence, actual results and remaining blockers | preserves complete RDR-01B report; no runtime effect | remove only the appended RDR-01C sections |
| `NovaWay_COMPLETE_MICRO_STEP_PLAN.md` | append this micro-step contract and outcome | preserves all existing plan content; no runtime effect | remove only the RDR-01C additions |

No file was deleted. `playwright.fixture.config.ts` is an inherited untracked
RDR-01B file, not a new RDR-01C edit. Default Playwright config is unchanged.

#### Root cause and actual Computer Use

1. **Stale keyboard expectation:** DOM/source and Chrome show navigation voice,
   optional enabled voice test, Safety voice, Safety mode, PiP, GPS sharing.
   Existing tests skipped the two Safety controls. Revised tests check actual
   focus traversal, no cycle, visible outlines, keyboard toggling/mode selection,
   keyboard opening of PiP and return focus. The initial traversal/actions pass
   at 320/390/1280. The final width assertion after the failed focus assertion is
   not reached in these three cases; do not describe the complete cases as PASS.
2. **Pre-existing application accessibility defect (RDR-C-A11Y01):** after closing
   PiP, the canvas returns but focus is BODY instead of the opener. Confirmed
   before test edits, in the final three E2E failures and through native Computer
   Use. `JourneyWorkspace.tsx` restores its host in the pagehide handler without
   restoring focus. Severity MEDIUM; application-source fix requires approval.
3. **Incorrect unmount premise:** Dashboard intentionally keeps JourneyWorkspace
   mounted. The old immediate assertion raced the released response: **5 PASS /
   5 FAIL in ten pre-change runs**. Revised test waits for the held GET, signs out,
   observes `ERR_ABORTED`, releases the response, flushes render turns, then checks
   no watcher/upload/resurrected workspace. Separate Dashboard test verifies the
   same canvas and a single publisher even when verification completes later.
4. **Missing fixture handler:** valid GET navigation/status on mount was answered
   by the GPS fixture's generic 500. Added its explicit disabled-provider response;
   other unknown endpoints and deliberate negative responses remain errors.
5. **QA favicon (RDR-C-QA02):** the road-safety setup now declares its own local
   data icon. Full-run audit still finds one /favicon.ico 404 in the first
   `traffic-sign-voice.spec.ts` case. That QA HTML also has no declared icon. It is
   not a production missing asset: production index.html declares favicon.svg.
   This additional fixture file is outside the announced edit allowlist and was
   preserved. Severity LOW; additional fixture scope needs approval.

Native Computer Use used a separate, visibly labeled Chrome QA window with
synthetic API/GPS/voice. Mouse and keyboard actually toggled Safety, changed the
mode, opened PiP with Enter, closed the returned PiP window, inspected focus,
opened Dashboard/mini map and signed out. The private browser/account was not
used. Runtime recorded `pageErrors=[]`, `fixturePostPaths=[]`. Synthetic blank
raster tiles are deliberate fixture data. Speech callbacks are mocked: no claim
of audible pronunciation or physical GPS/road validation.

#### Commands actually run

Commands use existing dependencies, no retries/skips and no database-backed E2E.
`NOVAWAY_FIXTURE_ARTIFACT_DIR` points to a different external folder per campaign.
All heavy gates ran sequentially.

| Gate | Command | Actual | Status / evidence relative to external root |
|---|---|---|---|
| Pre-change lifecycle | `pnpm exec playwright test --config playwright.fixture.config.ts trip-gps.fixture.spec.ts --grep 'unmount before' --repeat-each 10 --retries 0` | 5 PASS / 5 FAIL | FAIL, `pre-change-unmount.log` |
| Targeted investigation | `pnpm exec playwright test --config playwright.fixture.config.ts trip-gps.fixture.spec.ts --grep 'unmount before\|SPA navigation\|keyboard reachable'` | 1 PASS / 4 FAIL; one introduced hidden-status test query fixed, three real focus failures kept | FAIL, `targeted.log` |
| Final lifecycle stability | `pnpm exec playwright test --config playwright.fixture.config.ts trip-gps.fixture.spec.ts --grep 'unmount before\|SPA navigation' --repeat-each 10 --retries 0` | unmount 10/10, persistence 10/10 | PASS, `lifecycle-repeat.log`, `lifecycle-repeat/results.json` |
| Entire browser allowlist | `pnpm exec playwright test --config playwright.fixture.config.ts --workers 1 --retries 0` | 103 PASS, 3 FAIL, 0 skipped, 0 flaky, 0 retries | FAIL, `full-fixture.log`, `full-fixture/results.json` |
| Lint | `npm run lint` | exit 0, same three Fast Refresh warnings | PASS, `lint.log` |
| Unit/integration | `pnpm -r --workspace-concurrency=1 --if-present test --maxWorkers=2` | Backend 47 suites / 357 tests; Web 27 files / 438 tests | PASS, `unit.log` |
| Build and application TS | `pnpm -r --workspace-concurrency=1 --if-present build` | all workspace builds exit 0; existing large-chunk warning | PASS, `build.log` |
| Fixture TS | `pnpm exec tsc --ignoreConfig --noEmit --skipLibCheck --module ESNext --moduleResolution Bundler --target ES2023 --types node --lib ES2023,DOM playwright.fixture.config.ts e2e/trip-gps.fixture.spec.ts e2e/road-safety-preview.spec.ts src/types/document-pip.d.ts` | exit 0 | PASS, `fixture-typecheck.log`, `fixture-typecheck-exit.txt` |
| Diff integrity | `git diff --check` plus SHA-256 manifest comparison | no whitespace errors; only approved tracked changes | PASS, `integrity-after.json` |

No timeout was inflated and no test/assertion was skipped to make results green.
The initial hidden-status test query was corrected with includeHidden because
compact mode intentionally retains but hides the full GPS panel. Publisher and
same-canvas assertions remain and pass in all ten independent repeats.

#### Full browser results (executed, not merely discovered)

| Suite | PASS | FAIL |
|---|---:|---:|
| destination-navigation.fixture | 19 | 0 |
| device-motion.fixture | 14 | 0 |
| journey-guidance-hud.fixture | 9 | 0 |
| journey-sign-integration.fixture | 15 | 0 |
| road-safety-import | 6 | 0 |
| road-safety-preview | 12 | 0 |
| traffic-sign-voice | 6 | 0 |
| trip-gps.fixture | 22 | 3 |
| **Total** | **103** | **3** |

All three failures are `expect(pip).toBeFocused()` **after closing** PiP, rather
than RDR-01B's stale Tab expectation before PiP. Application source is unchanged,
so this is a newly exposed pre-existing defect, not a source regression. Both
B/C totals happen to be 103/3 but their failing assertions differ.

#### Console and network audit

- **106 traces, 114 PNGs**, plus the separate native-Computer-Use trace and
  pre-change/responsive probes. Zero page errors. Evidence is outside Windows
  Temp in the stable local visualization workspace. Essential B evidence was
  copied there; original Temp evidence was not removed. No artifact upload.
- Console resource errors: **39 -> 13**. Of these 13, **12 are expected negative
  tests**: route 422 x1, 429 x4, 503 x2; intentional trip-end 500 x1; imported
  snapshot/manifest 503 x4. The remaining local favicon 404 x1 is unresolved.
- Navigation/status audit: **70 responses, all 200** across the reviewed suites;
  the 26 missing-handler 500 errors from B are gone. No unexpected application
  page error or unknown API 500 was found in the final trace audit.
- Network isolation: parsed **1,279,402** Chrome NetLog events without malformed
  records. All **11,652 HTTP sends** had Host `127.0.0.1:5197`. Remote TCP attempts
  were only QA port 5197 (744) or closed proxy port 9 (653); no backend-port,
  production or HERE HTTP sends. Proxy-denied background requests are classified
  NETWORK_ISOLATION_EVENT, not allowed external access. UDP connect metadata
  appeared, with **zero UDP_BYTES_SENT events**. No live database or real account
  was used. No service was listening on 5319 or 9 at setup.
- Artifacts: `full-fixture/trace-audit.json`, `console-errors.json`,
  `http-errors.json`, `navigation-status-responses.json`, `network-audit.json`;
  `browser-summary.json`; exact action notes at `computer-use/observations.md`.

#### Protected functional baseline

- Backend/Web unit counts remain **357 + 438 = 795**, matching A/B.
- Fixture navigation, HUD, GPS/motion, same-canvas Full/Mini/PiP persistence,
  logout cleanup, traffic-sign 1 km policy, current/upcoming limits, wrong
  direction/layer/source rejection, safety/nav mute and synthetic voice/cooldown
  regressions pass in the named suites above.
- Keyboard PiP return focus does not pass. Live HERE routing, physical GPS,
  mobile foreground/background behavior, real audio output and field safety
  were not verified by these fixtures. Flutter/Unity gates were not run because
  their source is protected and unchanged. Database-backed E2E were not run.

#### Acceptance and next approval boundary

| Criteria | Outcome |
|---|---|
| AC-01 three complete keyboard cases | FAIL at return focus |
| AC-02 Safety/PiP keyboard reachable | PASS before PiP close |
| AC-03 logical visible initial Tab order | PASS initially; return-focus defect remains |
| AC-04 lifecycle repeated stability | PASS, 20/20 |
| AC-05 navigation-status fixture | PASS |
| AC-06 no unexpected in-scope console/network errors | FAIL, one QA favicon 404 |
| AC-07 all 106 E2E pass | FAIL, 103/3 |
| AC-08/09 Backend/Web | PASS, 357/438 |
| AC-10/11 build/lint | PASS with baseline warnings |
| AC-12 isolation | PASS, trace + NetLog evidence |
| AC-13/14/15/16/18 protected source/policy and no Radar | PASS, hash verification |
| AC-17 evidence | PASS |
| AC-19 tracked-count explanation | PASS, no missing tracked file |

**RDR-02 readiness: NOT READY under the owner's acceptance criteria.**
RDR-01C stops here. Pending proposal RDR-01D, not implemented:

- Approve a minimal `apps/web/src/components/journey/JourneyWorkspace.tsx`
  focus-restoration change after PiP close. Preserve one portal/canvas, leases,
  trip lifecycle, navigation, GPS and voice behavior. Capture the initiating
  control; restore only when the current session/trip and visible control are
  still valid, without stealing focus from another app or focusing on logout.
  Risk MEDIUM. Keep all current keyboard assertions and test Full/Mini/PiP,
  hidden/closed/session-end cases. Roll back only that patch if regression occurs.
- Approve the implicit-favicon setup for `apps/web/e2e/traffic-sign-voice.spec.ts`
  (and explicitly decide whether to apply the same fixture-only setup to
  `apps/web/e2e/road-safety-import.spec.ts`, which opens the same icon-less QA
  page). No default config/production HTML changes, no arbitrary error masking.
  Risk LOW; production behavior unaffected. Rollback only new setup lines.
- Keep the two RDR-01C E2E files and these docs/plan in the next approved regression
  scope. Require fresh keyboard repeats, all 106 fixtures, 795 Node tests,
  lint/TS/build and console/network audits before acceptance. No Radar work.
## RDR-01D — PiP focus restoration (owner approved 2026-11-18)

Base: `4d8283301fca387b60b2a6e9fdddab8aeb02e48f`, branch
`fix/rdr-01d-pip-focus`. Entry hashes exactly match RDR-01C delivery. Preserve
all B/C changes. Only these files may change in this step:

| File | Scope |
|---|---|
| apps/web/src/components/journey/JourneyWorkspace.tsx | focus return only, no lifecycle/map/GPS/navigation/safety changes |
| apps/web/e2e/trip-gps.fixture.spec.ts | focus assertions and directly related focus/lifecycle regression cases |
| docs/web/RADAR_BASELINE_VERIFICATION.md | append RDR-01D contract/results |
| NovaWay_COMPLETE_MICRO_STEP_PLAN.md | append RDR-01D contract/results |

Root cause verified before editing: LiveMapPage renders a persistent full PiP
button inside details plus a conditional compact header button. JourneyWorkspace
owns PiP state. Native close and window.close reach the window's pagehide handler;
app restore calls close then navigates. End/logout invalidates the lease or
unmounts. Existing pagehide returns the same host and sets pip=null, but browser
focus is lost while the host changes documents. Compact CSS hides the full button
until React's next layout pass. The original full button remains mounted; the
compact opener can disappear when returning to Full. Disabled/hidden/disconnected
controls must never be focus targets.

Focus policy: capture the initiating element; queue restoration only for the
current valid PiP lease/trip, then restore after layout commits. Prefer the still
focusable opener, otherwise the current visible PiP control, otherwise the trip
information summary. A meaningful focus already chosen by the user wins. Do not
activate the OS window. If the opener is backgrounded, wait for its focus event;
new pointer/keyboard input cancels pending restoration. End/unmount/new opening
invalidates pending focus. No arbitrary timeout, extra GPS watcher or remount.
Keyboard return must retain a visible focus ring and permit the next Tab.

Risk MEDIUM: lifecycle timing and stale focus. Protect with original 106 fixtures,
responsive keyboard repeats, direct native Computer Use and new focused cases for
mouse/app restore, Mini, fallback, stale close, reopen, user focus, background and
session cleanup. New focus tests may increase the suite count; report original
106 separately. Run Backend357/Web438, lint, TS/build and network/console audit.
Rollback: revert only RDR-01D additions after review, using external before-images;
never reset or overwrite B/C work. No Radar, dependency, backend/schema, mobile,
Unity, default Playwright config or fixture isolation changes.

Favicon investigation is complete: remaining /favicon.ico belongs to the voice QA
entry without a declared icon. Fix would require traffic-sign-voice.spec.ts (or
its HTML), outside this allowlist. Leave LOW issue recorded, as explicitly allowed
by RDR-01D acceptance, rather than delay focus work or extend scope.

Evidence root outside repository:
`C:/Users/LENOVO/.codex/visualizations/2026/08/24/01a031d9-b820-73c3-95d4-66206a4bf38a/rdr01d-20261118-011500/`.
Status at contract creation: NOT_RUN. Do not start RDR-02 automatically.
# RDR-01D PiP FOCUS RESTORATION REPORT — 2026-11-18

**Final acceptance: PASS WITH LIMITATIONS. All mandatory RDR-01D gates pass.**
The remaining QA favicon 404 is LOW, explicitly non-blocking under the owner's
RDR-01D acceptance. No Radar or RDR-02 implementation was started.

## 1. Repository Snapshot

Worktree: `C:/Users/LENOVO/.codex/worktrees/here-web-map/NovaWay`.
Entry branch `test/rdr-01c-baseline-stabilization`; delivery branch
`fix/rdr-01d-pip-focus`. HEAD before/after:
`4d8283301fca387b60b2a6e9fdddab8aeb02e48f`.
All five RDR-01C delivery hashes matched before the safe branch creation.
Existing B/C modifications and untracked config/report were preserved. No staged
files, commits, push, merge, stash, reset or worktree changes.

Git status includes four tracked modifications (plan, road-safety E2E, trip-gps
E2E, JourneyWorkspace) and two inherited untracked files (fixture config/report).
**The RDR-01D delta is only the four allowlisted files in section4.** The
road-safety fixture and fixture config remain byte-identical to entry. Total936
tracked files remain; none deleted. Relative to HEAD,932 are unchanged and4 are
modified; relative to RDR-01D entry, only3 tracked paths changed plus the appended
untracked report. These are different counts, not missing files.

## 2. Root Cause

`LiveMapPage.tsx` renders the Full PiP button inside trip-information details and
a conditional Mini header button. `JourneyWorkspace` owns the PiP window/state.
Native X, Alt+F4 and window.close reach its existing pagehide handler. The app
restore button uses the existing restore callback to close and navigate. End or
logout invalidates the lease/unmounts; no separate focus-return callback existed.

The handler returned the same portal host to the opener document and set pip=null.
The browser lost activeElement during document reparenting. Full/Mini CSS was not
yet committed, so focusing immediately in pagehide could target a hidden control.
The Full opener stays mounted; the Mini opener disappears when expanding to Full.
Pre-change C traces/native actions showed BODY focus, proving an application bug.

## 3. Implementation

Added one pending-focus ref and a focused callback in JourneyWorkspace. Capture
the initiating DOM control, then queue focus only for the current mounted PiP
lease/trip. The existing layout effect applies Full/Mini CSS first and attempts
focus. Prefer the available opener, then the current visible PiP control, then
the trip-information summary. Reject disabled, hidden, inert, inaccessible or
disconnected elements. checkVisibility handles content in closed details that
can still report client rectangles.

Do not call window.focus from the new callback. When backgrounded, defer to the
opener's focus event. A meaningful focus already selected by the user wins; new
pointer/keyboard input cancels pending return. A new opening, invalid lease,
trip change or unmount discards pending focus; listeners clean up on unmount.
No timeout, new React state manager, controller, API, GPS watcher or map remount.
Existing close/navigate/lease/visibility logic otherwise remains unchanged.

Keyboard use preserves a visible focus outline and continuation with Tab.
Pointer use returns a focusable control without forcing a keyboard-style ring;
the next Tab shows its outline normally. Native and app close mechanisms were
both verified on installed Chrome.

## 4. Files Changed

| File | RDR-01D reason |
|---|---|
| apps/web/src/components/journey/JourneyWorkspace.tsx | focus capture, post-layout return, guards and listener cleanup only |
| apps/web/e2e/trip-gps.fixture.spec.ts | strengthen3 keyboard cases; focus-only assertions on end/logout; add8 directly related cases |
| docs/web/RADAR_BASELINE_VERIFICATION.md | append this contract/report; preserve all B/C bytes |
| NovaWay_COMPLETE_MICRO_STEP_PLAN.md | append RDR-01D contract/outcome; preserve earlier steps |

No other repository file changed relative to the entry snapshot. No deletion or
dependency/lockfile changes. Rollback, if later requested, must remove only this
step's patch using the external before-images and preserve B/C work; no broad
Git reset. The source patch is limited to focus handling, not a PiP rewrite.

## 5. Keyboard Accessibility

| CSS viewport | Automated original case | Independent repeats | Native Computer Use |
|---|---|---|---|
| 320x800 | PASS |10/10 | Tab -> PiP, Enter, native Alt+F4, returned visible focus, Tab/Shift+Tab PASS |
| 390x800 | PASS |10/10 | Tab -> PiP, Enter, native mouse X, returned focus, Tab/Shift+Tab PASS |
| 1280x800 | PASS |10/10 | Enter/native Alt+F4, returned visible focus, subsequent Tab/Shift+Tab PASS |

No retries/skips. Tests inspect actual browser activeElement and :focus-visible,
not React state. Native observations and focusin/DOM snapshots corroborate the
visible rings and expected next controls. No keyboard trap was observed.
These are emulated CSS viewports on Windows Chrome, not physical mobile devices.

## 6. Lifecycle Safety

All original Full/Mini/PiP, same-canvas, single-publisher, end/logout and pending
request lifecycle cases pass. Focus-only assertions confirm an old opener is not
focused on end/logout. Eight new cases pass:

1. Mouse/app restore keeps the same canvas/publisher.
2. Mini opener returns focus; next Tab reaches Expand.
3. Removed Mini opener falls back to the visible Full PiP control.
4. Hidden opener falls back to trip information.
5. Disabled opener falls back to trip information.
6. A different control already chosen keeps focus.
7. Controlled background close waits for foreground; new input cancels return.
8. A repeated old close cannot affect a quickly reopened PiP.

The first targeted run was8/10: hidden-details handling needed checkVisibility;
a new test incorrectly expected summary although a visible Full PiP fallback
existed. DOM evidence confirmed the agreed fallback policy, so that expectation
was corrected. Another diagnostic showed headless Chrome keeps hasFocus=true
across bringToFront; the background case now explicitly models visibility/focus
properties and is labeled simulated. No production guard was weakened. Final
focused run11/11, repeated keyboard30/30 and full suite114/114 all passed.
Earlier failure logs/traces remain preserved. Scenario tests support the guards;
they do not prove absence of every possible OS/browser race.

## 7. Browser E2E

Command from apps/web:
`pnpm exec playwright test --config playwright.fixture.config.ts --workers 1 --retries 0`.
Executed114/114 PASS,0 skipped,0 flaky,0 retries,216.8 seconds.
Machine comparison by file/title with C results found **all original106 cases**,
all106 PASS, plus8 additional focus regressions. No old test was removed.

| Suite | Executed / PASS | FAIL |
|---|---:|---:|
| destination-navigation.fixture |19 |0 |
| device-motion.fixture |14 |0 |
| journey-guidance-hud.fixture |9 |0 |
| journey-sign-integration.fixture |15 |0 |
| road-safety-import |6 |0 |
| road-safety-preview |12 |0 |
| traffic-sign-voice |6 |0 |
| trip-gps.fixture |33 |0 |
| Total |114 |0 |

Additional command:
`pnpm exec playwright test --config playwright.fixture.config.ts trip-gps.fixture.spec.ts --grep 'keyboard reachable' --repeat-each 10 --workers 1 --retries 0`
ran30/30 PASS. All heavy gates ran sequentially.

## 8. Regression

| Gate / actual command | Result |
|---|---|
| npm run lint | exit0; same3 existing Fast Refresh warnings |
| pnpm -r --workspace-concurrency=1 --if-present test --maxWorkers=2 | Backend47 suites/357 tests PASS; Web27 files/438 tests PASS |
| pnpm -r --workspace-concurrency=1 --if-present build | all workspace builds exit0, includes application TS; existing large-chunk warning retained |
| pnpm exec tsc --ignoreConfig --noEmit --skipLibCheck --module ESNext --moduleResolution Bundler --target ES2023 --types node --lib ES2023,DOM playwright.fixture.config.ts e2e/trip-gps.fixture.spec.ts src/types/document-pip.d.ts | exit0 |
| git diff --check | exit0 |

Unit counts remain795, matching A/B/C. Only Browser E2E grew by8. No tests or
unrelated warnings were removed. Existing generated build outputs were copied
to the external pre-build-generated directory before building. Build is local;
no deployment occurred. Environment rechecked: Node24.17.0, pnpm11.14.0,
Playwright1.61.1, installed Chrome157.0.8103.79, Vite8.1.5. No installation/update.

## 9. Computer Use Evidence

Actual native inputs used the computer-use skill's @oai/sky API in NodeREPL.
Playwright only prepared the synthetic session/viewports, recorded traces and
read DOM metrics. It did not replace the native click/key verification.

First owned QA session covered320/390 and returned focus at1280. After the user's
continue request the ended QA session was recreated, preserving earlier evidence;
the second session repeated1280 and completed subsequent Tab, mouse open/app
restore, Dashboard Mini, Mini PiP close and Enter expansion to Full. One expired
AX cache was recovered with fresh observation/window selection before retrying.
Both sessions recorded errors=[],requests=[] (no POST), sameCanvas=true in every
snapshot. A pointer-close snapshot correctly had focus-visible=false; subsequent
Tab had a visible ring. No real account, location, camera or speech provider used.

Evidence: computer-use/ and computer-use-resume/ contain runtime.json,
events.json, summary.json, Chrome NetLog/network-audit.json and nonempty trace.zip.
computer-use-verification.md records actual actions and limitations. Sky screenshots
were observed directly. Narrow Chrome windows can show unused gray space because
of OS minimum physical width; measured browser CSS widths are320/390/1280.
The synthetic raster is intentionally blank. The long-lived navigation fixture
has no continuous mock server heartbeat and may show a reconnect notice; this
native run is not evidence of real server availability or live HERE imagery.

## 10. Network & Console

Full-run audit:114 traces,122 PNGs,0 page errors. Console resource errors remain13:
12 intended negative responses (route422 x1,429 x4,503 x2; trip-end500 x1;
imported snapshot/manifest503 x4) and one QA /favicon.ico404. Navigation/status
had78 responses, all200. Expected errors remain observable; nothing was masked.

Full NetLog:1,395,239 parsed events,12,727 HTTP sends, all to127.0.0.1:5197.
TCP attempts only QA5197 or closed proxy9;0 UDP_BYTES_SENT,0 malformed records.
Native sessions add134 and136 HTTP sends respectively, also only QA5197; both
network audits isolated=true. No production/real Backend/HERE paid request or
real database write. Closed proxy/network policy and QA guard/key are unchanged.
Owned QA browser/server were stopped after evidence collection.

## 11. Preservation Audit

integrity-after.json compares all936 tracked paths to entry hashes. Only the
approved plan/trip-E2E/Workspace tracked paths changed; the baseline report is
untracked and append-only. Earlier plan/report bytes remain exact prefixes.
Inherited road-safety fixture/config are byte-identical, as is default Playwright
config. Checkout D's protected modified registrant hash is still
79405973DBA356754B29CB7F6C25E49760A0D1D7C4BB2B98AAFEE55B176DA9A6.
Application source changed only in JourneyWorkspace focus handling. Backend,
shared types, schema/API, GPS, navigation, warnings, voice, mobile, Unity and
other protected tracked files are unchanged. No fixture/source flag was relaxed.

## 12. Remaining Issues

- LOW: one favicon404 from voice QA HTML. Fix needs an additional fixture/HTML
  file outside this allowlist. Left unchanged and explicitly non-blocking.
- Existing3 lint warnings and build chunk warning remain outside scope.
- OS background behavior is controlled in headless tests; native tests here cover
  visible Windows Chrome. Screen readers, Safari/iOS/Android, physical GPS/audio,
  live HERE and road validation are not verified by these fixtures.
- Radar/heading/FOV/TTC/new voice priority remain unimplemented/unapproved here.

## 13. Final Acceptance

**PASS WITH LIMITATIONS** for RDR-01D's Windows/Chrome fixture baseline.
AC-01 through AC-19 pass with the scoped evidence above. The8 extra E2E cases
extend coverage while satisfying the original106/106 gate. Favicon is the owner's
explicit LOW exception, not an omitted mandatory gate. No universal product,
mobile, accessibility certification or road-safety claim follows from this pass.

Evidence root (local, outside repository; nothing uploaded):
`C:/Users/LENOVO/.codex/visualizations/2026/08/24/01a031d9-b820-73c3-95d4-66206a4bf38a/rdr01d-20261118-011500/`.
Key files: snapshot-before.json, browser-summary.json, full-fixture/results.json,
full-fixture/trace-audit.json, full-fixture/network-audit.json, keyboard-repeat.log,
unit.log,lint.log,build.log,fixture-typecheck-exit.txt, integrity-after.json,
delivery-files.json and both native session summaries/traces.

## 14. RDR-02 Readiness

The Browser QA baseline now meets the approved acceptance needed to consider
RDR-02. **RDR-02 still requires separate owner approval.** No heading-quality,
Radar Core, FOV, TTC, new priority, Flutter/Unity integration, commit/merge/push or
further micro-step is started automatically. Stop after this delivery.

# RDR-02 — Heading & Motion Quality Integration

## Approved change plan (recorded before implementation, 2026-11-18)

- Requirement ID: RDR-02, owner-approved heading contract and backward compatibility.
- Base commit: `ebf5255bd7e61f63398a04edf8f95f372fd9d1c8`.
- Branch: `feat/rdr-02-heading-quality`; clean after the single authorized local
  B/C/D checkpoint. Previous HEAD was4d8283301fca387b60b2a6e9fdddab8aeb02e48f.
- Allowed edits: `apps/web/src/services/deviceMotion.ts` and its existing
  `deviceMotion.spec.ts`; append this report and the micro-step plan only.
- Protected: all other files, including deviceLocation, watcher lifecycle,
  speed/anchor/trail/jump rules, tripGps publishing, consumers, QA/E2E source and
  configuration, GPS/navigation/safety/voice/UI, Backend/API/schema/shared types,
  Flutter, Unity, dependencies and checkout D. No implementation commit/push/merge.
- Risk: MEDIUM additive MotionSample contract. Existing consumers retain all old
  fields and require no edits; check every consumer with TypeScript/build and
  original tests. Browser fixture cannot establish physical GPS/road fitness.
- Unit gates: cardinal/359/zero/null/undefined/nonfinite/out-of-range headings;
  stationary/very low/unknown speed; accuracy, stale/jump/invalid/out-of-order
  fixes; exact sample binding; no retained heading; one existing watcher and
  cleanup; unchanged legacy output and speed behavior.
- Regression gates: original DeviceMotion tests, Backend357, Web438+new cases,
  all114 existing fixture E2E without retries/skips, lint, TypeScript, build.
  Native Computer Use verifies synthetic UI actions; no real account or GPS.
- Acceptance: AC-01..23 of owner RDR-02 directive with actual evidence, no false
  PASS for unexecuted tests. Stop before RDR-03A.
- Rollback: review/reverse only this step's four-file delta to checkpoint; never
  reset, clean, stash or overwrite other work. No rollback is performed here.
- Evidence: outside Git in
  `C:/Users/LENOVO/.codex/visualizations/2026/08/24/01a031d9-b820-73c3-95d4-66206a4bf38a/rdr02-20261118-104922/`.
  Includes before-images,938-file SHA256 manifest and checkpoint staged diff.

## Heading data contract and existing architecture

DeviceMotion.read already receives the original GeolocationPosition; readDeviceFix
copies only latitude/longitude/accuracy/timestamp. The extension reads
`position.coords.heading` from that same accepted position. It does not derive
bearing from a marker, displacement, phone orientation or compass. No watcher,
request, polling loop, upload field, publisher or storage is added.

New required local-only `MotionSample.heading` object:

| Field | Meaning |
|---|---|
| degrees | finite number in[0,360), or null; clockwise from true north,0 is valid |
| source | geolocation: browser API provenance, not proof of a physical GPS sensor |
| timestamp | exact accepted fix.timestamp, never a separate fabricated sample time |
| quality | unknown when a numeric heading is retained; unavailable otherwise |
| reason | angular_accuracy_unknown, missing, invalid, stationary, motion_unavailable, position_uncertain, discontinuity or invalid_time |

No confidence number or reliable/verified label is invented. Numeric headings,
including very low positive speed samples, remain quality=unknown because there
is no angular accuracy in the browser input. No new low-speed/uncertainty cutoff
is silently approved. At native speed0 heading is unavailable; with missing or
invalid native speed (including estimated-only speed) it is unavailable. The
existing motion acceptance gate supplies position accuracy<=50m and no jump;
poor accuracy/jump cannot produce usable heading. Existing stale/invalid fix
throws and non-increasing timestamp null returns are unchanged. Invalid injected
clock yields unavailable heading without tightening legacy GPS validation.
Missing heading is not filled from a prior sample; negative/360+/NaN/Infinity
values are rejected, not normalized into valid directions.

The angular convention matches [W3C Geolocation heading](https://www.w3.org/TR/geolocation/#heading-attribute)
(inspected TR dated17 November2026 is a Candidate Recommendation Draft, not a
new production approval). RDR-02 quality gates above are NovaWay's conservative
local policy, not claimed browser accuracy guarantees.

Consumers inspected: DeviceMotionPanel, TripGpsPanel, LiveMapPage,
useJourneyNavigation, useJourneyVoice and tripGps. They consume legacy fields;
none constructs MotionSample literals. tripGps explicitly builds its original
seven-field upload payload and does not spread MotionSample. Existing simulated
SafetyPosition.heading is separate and remains unchanged. No new UI field or
Radar integration is included in this step.

## Execution results

PENDING: results will be appended only after commands and native checks run.

## RDR-02 final delivery report — 2026-11-18

### 1. Repository snapshot

Worktree C: `C:/Users/LENOVO/.codex/worktrees/here-web-map/NovaWay`.
Branch: `feat/rdr-02-heading-quality`; HEAD:
`ebf5255bd7e61f63398a04edf8f95f372fd9d1c8`.
Clean at implementation entry; final delta is exactly the four allowlisted
tracked files. No staged/untracked/deleted files.938 tracked before/after this
step; the checkpoint added the two previously untracked accepted B/C/D files to
936. This is not a lost-file discrepancy. No remote synchronization was attempted.

### 2. Baseline checkpoint

Created the single authorized local commit:
`test(web): stabilize journey QA baseline and PiP focus`.
Reviewed/staged exactly the six owner-listed B/C/D paths, checked secret patterns,
verified staged content and absence of deletions before commit. Saved staged diff
and before/after snapshots outside Git. Created RDR-02 branch only after clean
status. No push/merge, no commit of RDR-02 changes.

### 3. Existing motion architecture

The existing one-watcher pipeline still calls the same DeviceMotion.read and
passes samples through DeviceMotionPanel/TripGpsPanel to LiveMapPage, navigation
and voice. Heading previously disappeared because it was never copied into the
local MotionSample result. The raw browser position was already available, so
no change to DeviceFix, watcher, permissions or data acquisition was necessary.
Source=geolocation does not identify whether the browser used a physical GPS.

### 4. Heading contract

The contract recorded above is implemented as MotionHeading and required
MotionSample.heading. Degrees use[0,360),0 is valid; unavailable values are null.
Timestamp is the exact accepted position timestamp. Numeric readings remain
quality=unknown (including very low positive speeds), not certified reliable.
No angular confidence or compass/orientation fusion is introduced. Missing,
stationary, invalid speed, poor accuracy and discontinuity reasons are explicit.
Existing rejected/null sample behavior remains unchanged.

### 5. Implementation

Only an additive interface, a pure local readHeading helper and one new return
property were added to deviceMotion.ts. The helper reads the same raw sample;
existing fix/speed/trail/discontinuity fields are unchanged. The watcher function
and the entire previous geometry/motion calculation body (apart from the additive
return property) compare identical to checkpoint. No last-heading reuse.

### 6. Files changed

| File | Reason / delta |
|---|---|
| apps/web/src/services/deviceMotion.ts | Add local heading contract, validation/reason metadata and output |
| apps/web/src/services/deviceMotion.spec.ts | Append46 regression/contract cases; preserve all16 previous cases |
| docs/web/RADAR_BASELINE_VERIFICATION.md | Append pre-code contract/change control and actual report/evidence |
| NovaWay_COMPLETE_MICRO_STEP_PLAN.md | Append RDR-02 row and gate outcome only |

No files added/deleted during RDR-02. Documentation before-images remain exact
byte prefixes. Existing six B/C/D checkpoint paths remain preserved; only the two
append-only documentation paths acquire this step's authorized additions.

### 7. Unit results and evidence

Original DeviceMotion baseline:16/16 PASS (`motion-baseline.log`). After adding
46 cases and before implementing:37 FAIL/25 PASS (`motion-red.log`); failures
exposed the absent heading contract. Existing GPS rejection tests still passed.
After implementation:62/62 PASS (`motion-green.log`), including all16 old tests.
New cases cover5 valid headings, missing/nonfinite/range/type rejection,
stationary/very low/missing or invalid speed, estimated-only speed, accuracy50m
boundary, jump/recovery, stale/future boundaries, invalid coordinates/timestamps,
old/duplicate timestamps, exact sample binding, ignored compass extensions,
invalid injected clock, complete legacy output projection and single-watch cleanup.
No old assertion was relaxed. The intentional red run is not an unresolved failure.

### 8. Full regression results (actually executed)

Commands below ran in the same worktree using existing installed dependencies;
COREPACK_ENABLE_NETWORK=0. No database-backed E2E or dependency installation.

| Gate / command | Baseline | Actual result | Evidence |
|---|---|---|---|
| `npm.cmd run lint` | PASS,3 warnings | PASS, same3 warnings | lint.log |
| `pnpm.cmd -r --workspace-concurrency=1 --if-present test --maxWorkers=2` | Backend357/Web438 | Backend357/357, Web484/484 PASS | unit.log |
| `pnpm.cmd -r --workspace-concurrency=1 --if-present build` | PASS | PASS | build.log |
| TypeScript included by build: shared/backend tsc and Web `tsc -b` | PASS | PASS | build.log |
| Web `pnpm.cmd exec playwright test --config playwright.fixture.config.ts --workers 1 --retries 0` |114/114 |114/114 PASS, skips0, retries0, flaky0;231s | browser.log, full-fixture/results.json |
| `git diff --check` | clean | PASS | final snapshot |

Browser suite counts: navigation19, device motion14, HUD9, sign integration15,
import6, safety preview12, traffic-sign voice6, trip GPS/Full-Mini-PiP/focus33.
All114 original fixture cases ran unchanged. Build retains existing large-chunk
warning; lint retains only the same3 existing component-export warnings.
Generated/ignored outputs were identified and backed up outside Git before build.

### 9. Native Computer Use and source preservation

Used the computer-use skill's @oai/sky Windows Chrome controls, not Playwright
clicks, for the direct interaction campaign. Playwright prepared the existing
navigation fixture and recorded the session only. All scenario buttons, the
app's information panel, scroll, GPS start and stop were operated through native
Computer Use. The temporary observer/control panel and capture script live only
outside the repository; they do not add a new product UI or GPS watcher.
The observer wraps the actual DeviceMotion.read prototype, forwards the original
result/exception unchanged and records readings from the application's existing
watch. Synthetic input uses the existing fixture callback. API/WS/raster remain
mocked; the blank raster is intentional and is not a live HERE map check.

Native campaign:14 synthetic input clicks,13 read attempts,18/18 evidence checks,
25 saved browser screenshots plus trace. Verified0/90/270 degrees, low speed,
stationary0, missing/360 invalid heading, accuracy90m, discontinuity, stale16s,
repeated timestamp, missing speed, recovery and callback after explicit stop.
The late callback added no read or UI speed; one watcher was cleared exactly once.
Seven intercepted location updates retain exactly the original seven payload keys
and contain no heading; no real POST or database write occurred.
Evidence: computer-use/native-audit.json, motion-events.json, current-state.json,
mock-payloads.json, runtime.json, trace.zip and state-*.png.

Hash audit compares all938 tracked paths to checkpoint; only the four allowed
paths differ. No missing/added/unexpected files; original tests remain a prefix.
Watcher and previous geometry/speed/anchor/trail/jump logic compare unchanged.
Backend/API/schema/shared types, QA/E2E/default config, GPS upload, navigation,
safety/sign lookahead1km, voice, UI/Full-Mini-PiP, Flutter and Unity are unchanged.
Checkout D keeps its original modified registrant SHA256 and develop HEAD.
No new dependency, watcher, polling, realtime publisher, Radar/FOV/TTC/emergency
or new voice priority. Evidence: preservation.json and tracked-baseline.json.

### 10. Network/console audit and remaining limitations

Closed-proxy policy and fixture guards are unchanged. Full campaign:114 traces,
122 test PNGs,0 page errors;13 console resource errors =12 deliberately negative
HTTP responses (422x1,429x4,500x1,503x6) plus existing LOW voice-QA favicon404.
The3 existing lint warnings and favicon are not changed in this scope.
All78 captured navigation-status responses are200 from the intended fixture.

Native session:0 page errors,0 POSTs;3 initialization ERR_ABORTED events for
synthetic auth/trips/copyright each have an immediate successful replacement200
in trace. This is consistent with development lifecycle cleanup; not classified
as a new heading failure or hidden external traffic. No runtime error was ignored.

Network log audit: full campaign12,727 HTTP sends and native134 sends, all to
127.0.0.1:5197. TCP destinations only QA5197 or closed proxy9; UDP sent0 and
malformed logs0. HERE and fake API5319 are intercepted, not connected to real
servers. No real account, location, key or production database was used.
Evidence: full-fixture/{trace-audit,network-audit}.json and
computer-use/{runtime,network-audit}.json; raw traces/netlogs remain local.
Owned QA browser and Vite server were stopped; no user browser window was closed.

Physical heading/GPS/speed/road navigation, mobile browsers, screen readers and
real audio remain NOT VERIFIED. Numeric heading has no angular confidence and
must not be promoted to a reliable collision/radar input without separately
approved quality policy. Missing/estimated-only native movement intentionally
leaves heading unavailable. Heading uncertainty, low-speed reliability, emergency
model and live integration decisions remain PENDING APPROVAL.

### 11. Final acceptance

**PASS WITH LIMITATIONS** for the approved RDR-02 local heading contract and
Windows/Chrome controlled regression scope. AC-01..23 satisfied by source,
unit/static/build, unchanged114 browser fixtures, native interaction and integrity
proof above. This is not physical GPS/audio/road-safety certification.
No code was changed to conceal failures, no suite was skipped, no assertion relaxed.

Evidence root (outside Git, not uploaded):
`C:/Users/LENOVO/.codex/visualizations/2026/08/24/01a031d9-b820-73c3-95d4-66206a4bf38a/rdr02-20261118-104922/`.
Key summaries: checkpoint-after.json, gate-summary.json, preservation.json,
computer-use/native-audit.json, full-fixture/results.json and network-audit.json.

### 12. RDR-03A readiness

The additive heading representation and regression baseline are ready for review.
RDR-03A still requires owner approval and separate contract/gates for unknown
heading quality. No Radar Core/FOV/TTC/Emergency/new priority, Backend, Flutter or
Unity work is started. RDR-02 implementation remains uncommitted. **STOP after RDR-02.**
# RDR-03A — Forward Radar Core (approved 2026-11-18)

## Pre-implementation change control and contract

- Requirement ID: RDR-03A only. Base checkpoint
  `d44e7f05749be85883291e8e5ccca21df3ff5453`, branch
  `feat/rdr-03a-forward-radar-core`. RDR-02 four-file diff reviewed byte-for-byte
  against delivery evidence, secret scan clear, explicit staging reviewed before
  the one authorized local checkpoint. No push/merge.
- Allowlist: NEW services/forwardRadar.ts and forwardRadar.spec.ts under
  apps/web/src; append this document and NovaWay_COMPLETE_MICRO_STEP_PLAN.md only.
- Preserve every other path, including RDR-02 motion source/tests, geometry,
  roadSafety/Journey/voice/GPS, UI, QA/E2E/configs, Backend/API/schema/shared types,
  dependencies, Flutter/Unity and checkout D. No product integration or new simulator.
- Risk MEDIUM: numerical boundaries, false trust and accidental duplicate sign
  warnings. Mitigate through explicit simulation-only provenance, validation,
  precise boundary tests, no imports from live consumers and unchanged114 fixtures.
- Reuse routeGeometry.haversineMeters and roadSafety.safetyBearing. Their only
  UI import is erased `import type`; runtime dependencies are pure geometry.
  No duplicate Haversine/bearing implementation and no changes to those modules.
- Rollback: review/remove only this step's two new files and append-only docs;
  never reset, clean, stash or overwrite other work. Not performed automatically.
- Gates: new unit cases plus Backend357/Web484, lint/TS/build, original114 Browser
  fixtures without retry/skip, native Computer Use of existing QA, deterministic
  benchmark10/100/500/1000, protected hashes, closed-proxy/network audit.
- Evidence outside Git:
  `C:/Users/LENOVO/.codex/visualizations/2026/08/24/01a031d9-b820-73c3-95d4-66206a4bf38a/rdr03a-20261118-112325/`.

### Input and quality semantics

`evaluateForwardRadar` receives an immutable input with explicit simulation time
`nowMs`, scope=`simulation`, vehicle, entities and required policy. There is no
clock read, timer, random, network, React, browser call, TTS or hidden state.
Position uses latitude/longitude WGS84; speedKmh is explicitly km/h. Vehicle
position timestamp and heading timestamp must be equal. The heading structure
accepts RDR-02 MotionHeading structurally without importing its browser module:
degrees/source/timestamp/quality, optional reason. RDR-02 unknown/unavailable
quality never becomes trusted. Only source=simulation AND quality=simulation,
for vehicle position, heading and entity, allows simulated hazard eligibility.
Unknown quality is DEGRADED, invalid mathematical input UNAVAILABLE; neither
produces eligible warnings. No live-source promotion is configurable.

Required policy has fixed version `rdr-03a-simulation-v1` and caller-supplied
finite detectionRangeM>=0, maxSpeedKmh>0, maxPositionAccuracyM>=0,
maxSampleAgeMs>=0, maxEntityAgeMs>=0, maxFutureSkewMs>=0. There is no production
freshness/accuracy/speed default or slider-imposed120km/h ceiling. Tests use
range1000m, speed ceiling360km/h, accuracy50m, sample15s, entity60s, future1s;
these are explicitly test inputs, not approved live safety parameters.

Each entity has nonblank ID(max200), one of the four approved types, position,
source, observedAt and quality. Missing/invalid metadata, stale/poor-quality
entities and duplicate IDs are rejected individually; duplicate IDs reject both
instances. A good entity is not suppressed by another bad entity. Results sort
by ID then a deterministic codepoint JSON tie-breaker, never locale or input
mutation. No dynamic velocity, encounter, route/lane association or collision
geometry is invented in this step.

### Geometry and boundary rules

Reuse geographic Haversine distance in meters (sphere radius6371000m in the
existing helper); it is not route distance. Validate coordinates before helpers.
Return null for nonfinite geometry instead of NaN/Infinity. Coincident locations
(within numerical distance tolerance), antipodal bearings and an origin at an
exact pole have undefined bearing, so no cone/warning eligibility is invented.
Bearing otherwise comes from safetyBearing; smallest angular difference uses
wraparound, so359/1 yields2 degrees. Invalid input headings are rejected rather
than normalized to north. Only computed bearings are normalized.

Total FOV: speed<=60 gives30deg;60<speed<=80 gives20deg;>80 gives15deg.
Thresholds are separate: [0,40):100/50m;[40,60):150/80m;[60,80]:250/120m;
>80:450/200m. Thus60km/h is30deg,250m,120m. Visual/voice include their boundaries;
voice eligibility also implies visual. Detection range is independent and never
silently enlarged to a warning threshold. Pure numerical inclusion tolerance is
1e-9 degrees for angular comparisons and1e-6m for distance comparisons; values
beyond those tiny numerical cushions are outside. These tolerances are explicit
floating-point allowances, not road/FOV uncertainty or physical sensor range.

TRAFFIC_SIGN receives geometry only and always false hazard visual/voice with
an explicit geometry-only reason when otherwise in the cone/range. Existing1km
sign policy, current/upcoming limits and voice are untouched. Other three types
may return NONE/VISUAL/VOICE eligibility; this is calculation only, no voice event.

### Output and acceptance

Result: AVAILABLE/DEGRADED/UNAVAILABLE; policy version/evaluatedAt/configuration
or null; input validation issues/severity, quality status; sorted entity results
with ID/type or null, geographic meters/bearing/difference or null, nullable
insideFov/insideDetectionRange, boolean eligibility, NONE/VISUAL/VOICE and reason.
No TTC, emergency, global queue or encounter output. Invalid input must not throw.

Unit gates cover geometry/cardinals/dateline/coincident/antipodal; exact FOV and
speed/distance boundaries; range smaller than threshold; all invalid/missing/
stale/unsynchronized/unknown quality cases; metadata/type/ID validation and sign
isolation; frozen input/permutation/determinism and no side effects. Benchmarks
exclude fixture creation and module compilation, warm up, report per-call timing
and environment; no FPS certification. Native Computer Use checks existing
Journey/safety UI only: there is deliberately no Radar UI to claim tested here.
Stop after RDR-03A; no implementation commit/push/merge or RDR-03B.
## RDR-03A final implementation report — 2026-11-18

### 1. Repository snapshot

Worktree: C:/Users/LENOVO/.codex/worktrees/here-web-map/NovaWay.
Branch: feat/rdr-03a-forward-radar-core; HEAD:
`d44e7f05749be85883291e8e5ccca21df3ff5453`.
Entry after checkpoint was clean. Final scope is two new untracked service/test
files and two modified append-only documentation files. Staged files0, deleted
files0;938 tracked paths remain938. The two new files are not staged or committed.
Checkout D remains develop/a96356207715f570e86a0f287f6d4eaec8029508, with its
original modified macOS registrant preserved. No remote sync/push/merge.

### 2. RDR-02 checkpoint

Created the single authorized local RDR-02 checkpoint with message
`feat(web): add heading metadata and motion quality contract`.
Exactly four approved paths were reviewed, compared against the previously
saved final-diff.patch, scanned for secrets, explicitly staged and checked against
reviewed disk content; no deletions or unrelated changes. Evidence: entry.json,
rdr02-reviewed.diff, checkpoint-staged.diff and checkpoint-after.json.
Branch created only after clean status. No RDR-03A implementation commit.

### 3. Architecture

forwardRadar.ts is pure TypeScript, with only two runtime imports: the existing
haversineMeters from routeGeometry and safetyBearing from roadSafety. Their UI
imports are type-only and erased. No React/DOM/Canvas/MapLibre/HERE/browser/TTS/
API/socket dependency is invoked. Existing geometry files are unchanged.
Public entry evaluateForwardRadar is stateless, uses explicit caller time and
policy, never reads system time/random, never schedules timers or mutates inputs.
All Maps/Sets and sorting buffers are per evaluation. No global queue/encounter.

### 4. Input contract

Input requires scope=simulation, nowMs, policy, vehicle and entity list. Speed is
explicitly km/h, geographic coordinates WGS84 latitude/longitude, heading[0,360)
clockwise from north. Effective speed is validated raw speed: no unapproved
smoothing/hysteresis or speed-band memory. Policy supplies detection range,
Simulator speed ceiling, position accuracy/freshness, entity age and future skew;
there are no silent production defaults or120km/h limit.

RadarHeading structurally accepts RDR-02 MotionHeading. A number is not a trust
claim: unknown/unavailable quality, stale heading, timestamp mismatch, bad
position/speed or unknown provenance block all hazard eligibility. Only explicit
simulation source+quality for position/heading/entity allow test eligibility.
These tags are caller declarations, not authentication of real-world measurements.
All four entity types are represented; no missing velocity/radius is invented.

### 5. Output contract

AVAILABLE/DEGRADED/UNAVAILABLE; policy version and evaluatedAtMs; configuration or
null; global validation issues/severity and quality status; per-entity geometry,
nullable cone/range flags, visualEligible/voiceEligible, NONE/VISUAL/VOICE and
explicit rejection reason. Unknown values are null, never NaN/Infinity.
Entity-level rejection does not suppress another valid hazard; IDs are sorted
with deterministic codepoint comparison. Duplicate IDs reject both entries.
VOICE is eligibility only, not an audio event. No TTC/Emergency/encounter output.

### 6. Implementation decisions

Validate global vehicle/time/policy/quality before geometry. Validate each
entity's position/metadata/source/age/ID; compute geographic distance and bearing,
smallest wrapped angle, independent detection range, FOV and warning bands.
Coincident/antipodal bearings and exact polar origins remain undefined instead of
being fabricated. Nonfinite geometry returns an unavailable result. Geographic
distance is spherical Haversine, not road distance, route/lane or obstacle sensing.
Numerical comparison allowances:1e-9deg and1e-6m, exposed in configuration and
covered at/beyond their edges. They are not GPS uncertainty or expanded road FOV.

Traffic signs receive geometry only; all hazard warning flags stay false.
Existing1km sign policy, current/upcoming limits and voice pipeline are untouched.
No application consumer imports the new Core. Production bundle filenames remain
identical to RDR-02; the new module is not integrated into index.html/Journey.

### 7. Files changed

| Path | Change / reason |
|---|---|
| apps/web/src/services/forwardRadar.ts | NEW,216 lines: contracts, validation, geometry adapters, FOV/range/threshold evaluation |
| apps/web/src/services/forwardRadar.spec.ts | NEW,272 lines:156 unit cases including boundary, quality and determinism gates |
| docs/web/RADAR_BASELINE_VERIFICATION.md | Append pre-code change plan/contract and actual delivery results |
| NovaWay_COMPLETE_MICRO_STEP_PLAN.md | Append RDR-03A row and final gate only |

No helper module, UI component, simulator, dependency, API or schema added.
External evidence/benchmark/browser-capture scripts are outside the repository.

### 8. Unit test results

Before new files: existing motion/geometry/roadSafety107/107 passed. Initial Core
suite144/144 passed; after12 additional source/quality/timestamp cases, final
Radar156/156 passed. Full Web640/640 includes all484 baseline tests plus156 new.
No test removed/skipped and no old assertion modified.

Geometry coverage includes known quarter circumference, nearby/signed/dateline
coordinates, cardinals/near0/near360,359vs1=2deg, opposite direction, undefined
coincident/antipodal/polar bearings and invalid coordinates/angles. Tests cover
all required speed/distance boundaries, source-quality mixes, stale/future/exact
sample timestamps, malformed data/policy, empty entities, duplicate IDs and
traffic-sign isolation. Frozen input, repeated/permuted evaluations and clock/
network/timer traps verify determinism and absence of side effects.
Evidence: baseline-targeted.log, radar-first.log, radar-final.log and unit.log.

### 9. Boundary verification

| Speed km/h | Total FOV | Visual m | Voice m |
|---|---|---|---|
|0 /35 /39.99|30|100|50|
|40 /50 /59.99|30|150|80|
|60|30|250|120|
|60.01 /70 /79.99 /80|20|250|120|
|80.01 /100 /120.01 /360|15|450|200|

Each of the four warning bands tests just outside/exact/inside Visual and Voice.
Explicit examples101/100/51/50 at35km/h and451/450/201/200 at100km/h pass.
Both FOV edges for30/20/15deg pass inclusive boundary and reject points beyond
the declared numerical cushion. Detection range25m with100km/h policy remains25m:
25m is eligible,25.01m outside, despite450/200m warning thresholds. Zero range
and caller ceiling above120 are tested. Unknown heading never defaults to north.

### 10. Performance results

Actual Core and its two dependencies were transpiled with installed TypeScript
into external benchmark artifacts; source SHA256 recorded. Fixture/module creation
excluded; deterministic interleaved IDs(stride137),100 warm-up plus500 measured
evaluations per size. Monotonic process.hrtime.bigint. Environment: Windows x64,
AMD Ryzen7 7435HS,16 logical CPUs,23.69GiB RAM, Node24.17.0, TypeScript6.0.3.

| Entities | Fixture creation ms | Mean ms/call | P50 ms | P95 ms | Max ms |
|---|---|---|---|---|---|
|10|0.1552|0.01318|0.0084|0.0170|0.8277|
|100|0.1389|0.04596|0.0420|0.0549|0.3847|
|500|0.2602|0.26568|0.2374|0.4469|0.7679|
|1000|0.3396|0.51096|0.4850|0.7104|1.3210|

Earlier reverse-ID measurements are retained separately; the reported campaign
uses permuted IDs to avoid favorable reverse-sort order. No performance target
was fabricated and no60FPS/UI/mobile certification follows. No complex
optimization or spatial index was introduced. Evidence: benchmark.json,
benchmark.mjs and benchmark-code/; Core source hash matches final implementation.

### 11. Regression and actual Computer Use

| Gate / actual command | Result | Evidence |
|---|---|---|
| npm.cmd run lint | PASS, same3 existing warnings | lint.log, lint-exit.txt=0 |
| pnpm.cmd -r --workspace-concurrency=1 --if-present test --maxWorkers=2 | Backend357/357; Web640/640 PASS | unit.log, unit-exit.txt=0 |
| pnpm.cmd -r --workspace-concurrency=1 --if-present build | PASS; includes shared/backend tsc and Web tsc-b | build.log, build-exit.txt=0 |
| Web pnpm.cmd exec playwright test --config playwright.fixture.config.ts --workers 1 --retries 0 |114/114 PASS, no retry/skip/flaky,218s | browser.log, full-fixture/results.json |
| git diff --check | PASS | final snapshot / diff check |

All114 old browser cases ran unchanged: navigation19, device motion14, HUD9,
sign integration15, import6, safety preview12, sign voice6, trip GPS/PiP/focus33.
Build retains the existing chunk-size warning; lint retains3 prior export warnings.
No production request, database-backed E2E, dependency installation or paid HERE.
Generated outputs were identified/backed up before build. pnpm11.14.0,
Playwright1.61.1 and installed Chrome157.0.8103.79 were used.

Computer Use used @oai/sky native Windows clicks, scrolling, Arrow/Home/End/Tab/
Enter on the EXISTING road-safety-preview.html. No Radar UI/simulator was created;
these actions verify protected UI regression, not direct Radar visualization.
Verified1001m silence/1000m warning, separate780/840/900m signs, car-only sign
appears/disappears with car/scooter, opposite/stale/live-fixture withholding,
current40 only after passing while upcoming30 stays future, auto-drive progress,
pause, keyboard focus visibility and Enter reset to1200m/current60.

Native acceptance evidence is15/15 checks across two complete captured sessions:
computer-use-recheck(16 snapshots/PNGs) and computer-use-finish(62 snapshots/PNGs).
Both have runtime.json and trace.zip;0 page/console/request errors,0 external
requests and0 API/POST calls. Native inputs were not issued through Playwright;
Playwright only prepared/observed/captured the unchanged QA page. No physical
GPS/audio or new Radar UI test is claimed.

One first external capture helper failed during teardown because it called a
stored URL string as a function. Its images were retained but excluded from final
acceptance. The helper alone was fixed; application/test/config source unchanged.
The recheck session saved a complete trace at its30-minute idle timeout during
interruption; the final session completed remaining run/pause/reset actions and
closed cleanly. No continuous-single-native-session claim is made. On resume,
all source hashes were rechecked against tested/benchmarked content. No hidden
retry or alteration of the114 E2E suite was used to conceal this harness failure.

Full browser audit:114 traces,122 test PNGs,0 page errors,13 console resource
errors=12 intentional negative HTTP responses(422x1/429x4/500x1/503x6) plus the
known LOW voice-QA favicon404.78 navigation-status responses are200 from fixtures.
Native complete sessions have0 console/network failures. Network logs show all
12,727 full-suite HTTP sends and17+17 native sends to127.0.0.1:5197; TCP only
QA5197 or closed proxy9, UDP sent0, malformed events0. No fake API5319 or HERE
connection reached a real service. Guards/configs were unchanged. Owned QA browser
and server stopped after captures; user Chrome/profile was not modified.
Evidence: gate-summary.json, native-audit.json, full-fixture/{trace-audit,
network-audit}.json, both native runtime/trace/network-audit files.

### 12. Source preservation

SHA256 comparison of all938 existing tracked paths found only the two allowed
append-only docs changed. Their original bytes remain exact prefixes. No tracked
file added/deleted; the two new untracked paths are exactly forwardRadar.ts/spec.
All protected application code, RDR-02 motion source/test, geometry, QA/E2E/config,
Backend/API/schema/shared types, GPS uploads/realtime payload, navigation, safety,
1km sign/current/upcoming limits, voice, Flutter and Unity remain byte-identical.
No new GPS watcher/publisher/polling, React UI, endpoint, dependency or simulator.
Checkout D's original modified registrant SHA256 remains unchanged; no checkout D
write. Staged files0, implementation commits0, no push/merge. Evidence:
tracked-entry.json, preservation.json and final diff/snapshot.

### 13. Remaining risks

Simulation-only source/quality declarations are not verified physical tracks.
Spherical geographic cone/range does not establish same road/lane/layer or a
curving route; route association remains future work. Heading unknown stays
blocked. Source accuracy/freshness/speed ceilings here are explicit caller
Simulator policy, not production safety approval. Raw speed can cross bands
without hysteresis; stabilization/encounter/priority/voice need later approval.
No collision model, moving-object velocity, TTC, emergency, sensor fusion,
physical GPS/audio, mobile/device or road validation is implemented/verified.
Existing lint/chunk warnings and LOW favicon remain outside scope.

### 14. Final acceptance

**PASS WITH LIMITATIONS** for RDR-03A's controlled pure-core calculation and
regression scope. AC-01..28 satisfied by156 unit cases,997 Node regression tests,
114 unchanged Browser E2E, static/build gates,15 native evidence checks,
benchmarks and preservation/isolation audit. No live safety or Radar-UI acceptance
claim. Source is unchanged since tests and benchmark; implementation uncommitted.

Evidence root:
`C:/Users/LENOVO/.codex/visualizations/2026/08/24/01a031d9-b820-73c3-95d4-66206a4bf38a/rdr03a-20261118-112325/`.
Nothing uploaded; evidence is outside Git and not committed.

### 15. RDR-03B readiness

Geometry/quality contracts and deterministic tests are ready for owner review.
Collision Risk/TTC still require a separately approved relative-motion/track/
quality/collision-radius/horizon contract and shared vectors. No RDR-03B,
Emergency, anti-spam, voice/Journey integration, Backend or Flutter/Unity work
started. **STOP after RDR-03A. No implementation commit/push/merge.**
# RDR-03B — Collision Risk & TTC pre-implementation contract

Requirement RDR-03B only; base b63f55f9b2cf78b2b3e74c7bc1449abdc9069aff,
branch feat/rdr-03b-collision-risk. Allowlist: NEW apps/web/src/services/
radarCollisionRisk.ts and radarCollisionRisk.spec.ts; append this report and
NovaWay_COMPLETE_MICRO_STEP_PLAN.md. All other paths protected, including
forwardRadar.ts/spec, geometry, motion, UI/QA/E2E/config and live pipelines.
No dependencies or adapters changed. Risk MEDIUM: numerical boundaries, false
proximity emergencies, unsynchronized data. Explicit synthetic-only quality,
independent scenario/boundary tests and unchanged regressions mitigate.
Rollback: review/remove only these new files and this step's appended text;
never reset/clean/stash other work. No automatic rollback.
Evidence outside Git: C:/Users/LENOVO/.codex/visualizations/2026/08/24/01a031d9-b820-73c3-95d4-66206a4bf38a/rdr03b-20261118-145808/.
The earlier wrong-directory 881-byte plan file was preserved outside Git and
removed only after the owner's explicit authorization; clean status reverified.

## Input / model contract

Pure evaluateCollisionRisk receives scope=simulation, nowMs, policy, ego and
tracks. Units: WGS84 degrees, speedMps, milliseconds, meters and seconds. Reuse
RadarPosition/RadarHeading/RadarEntityType as types and radarDistanceMeters for
observed geographic distance. No RDR-03A contract changes. Each body supplies
sample timestamp, source/quality, positionAccuracyM, circle geometry radiusM and
quality, plus motion timestamp/validity and speed/heading. Missing data UNKNOWN,
malformed data INVALID_INPUT. Only explicitly confirmed-static motion on a
STATIC_OBSTACLE allows assumed zero velocity. Dynamic missing velocity stays
UNKNOWN. Heading is movement N0/E90 clockwise, never phone orientation; unknown
quality does not become trusted. All eligibility requires synthetic source and
quality plus synthetic-common-surface fixture association. This is a fixture
claim, not detection of the same real road/lane/bridge. Signs/ROAD_HAZARD excluded.

Policy has no physical defaults: predictionHorizonS, maxEgoAgeMs, maxEntityAgeMs,
allowedTimestampSkewMs, maxPositionAccuracyM, maxSpeedMps, maxModelRangeM,
maxAbsLatitudeDeg, maxPlanarityErrorM. Version rdr-03b-simulation-v1. Engineering
domain caps: local range<=1000m, latitude limit<=80deg; caller may tighten. All
aligned/predicted endpoints stay in that local domain. Horizon finite positive;
not a claim of long-term predictability. Tests use horizon10s, ages1000ms, skew
100ms, accuracy0.2m, speed100m/s, range1000m, latitude80deg and planarity0.2m.
These are synthetic test parameters, not approved live Emergency thresholds.
Future timestamps INVALID_INPUT. Stale or sample skew/motion-heading mismatch
UNKNOWN. No default heading, geometry, motion, GPS watcher or sensor measurements.

Local ENU (X East/Y North) from WGS84 ECEF, a6378137m/f1:298.257223563. Zero-height
is a common synthetic surface assumption, not measured elevation. Object velocity
is formed in its own local EN basis then rotated into ego ENU. Projected Up loss
at aligned/current and horizon endpoints must fit the explicit planarity budget.
Method reference: [PROJ topocentric conversion](https://proj.org/en/stable/operations/conversions/topocentric.html).
Positions are aligned to injected nowMs with supplied constant velocities; expose
alignment durations. Predicted state is never recorded as measured GPS. Keep
observedGeographicDistanceM separate from aligned center/effective distances.

## TTC / Emergency contract

r=object-ego; u=objectVelocity-egoVelocity; R=sum of supplied circle radii.
Solve |r+ut|^2=R^2 for first future contact within horizon using stable quadratic
roots. Closest-approach time is separate, not TTC. VALID: finite first contact
(or confirmed current contact TTC0). NO_PREDICTED_COLLISION: no intersection
inside horizon with valid inputs. UNKNOWN: insufficient quality/domain/numerical
resolution. INVALID_INPUT: malformed input. No NaN/Infinity placeholders.
Current overlap moving away or stationary has TTC0 as current geometry but
cannot qualify as an approaching Emergency. Same-speed/parallel/receding and
nonintersecting paths never trigger Emergency merely from proximity.

Eligible only after all fresh synthetic/common-surface/motion/geometry gates,
supported type, approaching current contact or future collision within horizon.
Then effectiveDistance<30m OR TTC<2.5s. Conservative numerical exclusion cushion
1e-6m/1e-6s around exact thresholds prevents roundoff causing boundary Emergency;
it never expands the danger region. Relative-speed resolution1e-9m/s. Near-tangent
negative discriminant within squared-length uncertainty returns UNKNOWN rather
than inventing contact; exact tangent allowed. Output geometry/relative vectors,
TTC union, risk, eligibility and reasons; null for unknown, no alert/event/voice.
No current clock, timers, random, hidden state, mutation, network or browser API.

## Verification / change gates

Original Radar156 baseline rerun PASS. New tests: ten motion scenarios, independent
30m/2.5s strict branches, contact/tangent/miss/horizon/zero velocity, projection/
dateline/poles, missing/invalid data, freshness/skew/surface and synthetic gate,
frozen input/determinism/side-effect traps. Then Radar156, Web640+new, Backend357,
lint/TS/build and original114 fixture Browser cases without retry/skip/config
changes. Audit traces/closed proxy NetLog; no real account/DB/paid HERE. Benchmark
10/100/500/1000 with prebuilt fixtures/warmup/mean/P95. Native Computer Use checks
existing safety QA only (no new collision UI). Stop after03B; no implementation
commit/push/merge, no03C/anti-spam/voice/Journey integration/live/Flutter/Unity.

# RDR-03B COLLISION RISK & TTC IMPLEMENTATION REPORT — 2026-11-18

## 1. Repository snapshot

Worktree C:/Users/LENOVO/.codex/worktrees/here-web-map/NovaWay. Branch
feat/rdr-03b-collision-risk, HEAD b63f55f9b2cf78b2b3e74c7bc1449abdc9069aff.
Entry after authorized cleanup/checkpoint clean. Final: two new untracked service
files and two append-only documents; staged0/deleted0.940 tracked paths remain940.
No remote synchronization, push or merge. Checkout D remains develop/a963562,
with its original modified macOS registrant hash unchanged.

## 2. RDR-03A checkpoint

One local commit b63f55f created from d44e7f0 with exactly four approved RDR-03A
paths after byte comparison against accepted delivery, full diff review, secret
pattern scan, explicit staging and disk/index equality check. Message:
feat(web): implement forward radar geometry and speed policies (owner requested).
No RDR-03B commit. Branch created only after a clean checkpoint.
Evidence: entry.json, checkpoint-staged.diff, checkpoint-after.json.

An initial document append ran from apps/web and created a wrong-directory
881-byte plan file. Work stopped and the owner explicitly authorized deletion of
only that file. Hash/content verified, copy retained in external evidence,
nonrecursive literal-path deletion, clean status confirmed before implementation.
No application source was involved. This scope incident is resolved, not hidden.

## 3. Architecture

radarCollisionRisk.ts is pure/stateless TypeScript, importing only the existing
pure radarDistanceMeters and type-only RadarPosition/RadarHeading/RadarEntityType.
No protected contract changed. It implements ECEF/ENU conversion locally because
existing geometry has no local-frame conversion. No React/browser/DOM/API/WS/TTS,
clock/random/timers/global mutable state or live consumer. evaluateCollisionRisk
is separate from RDR-03A geometry/FOV/threshold policy and future03C encounters.
No product UI, simulator or adapter was added.

## 4. Input contract

Explicit scope=simulation, evaluation nowMs, required versioned policy, ego and
tracks. WGS84 coordinates; speedMps; heading degrees clockwise N0/E90; ms timestamps;
meters and seconds. Explicit km/h->m/s helper, no old unit change. RDR-02 heading
shape accepted structurally; unknown/unavailable quality cannot qualify.
Source/quality/accuracy/synthetic-common-surface association and supplied circle
radii required. Motion sample must match position/heading epoch. Only explicit
confirmed-static on STATIC_OBSTACLE gets zero velocity; dynamic missing motion
UNKNOWN. TRAFFIC_SIGN and ROAD_HAZARD excluded from collision eligibility.
No physical freshness/accuracy/horizon/radius defaults: all policy supplied by
caller; test values and engineering domain limits documented before code.
These declarations are controlled fixture inputs, not authenticated measurements.

## 5. Collision model

WGS84 surface ECEF projected into ego East/North; object velocity first formed in
its own EN basis, then rotated to ego's basis. No longitude subtraction treated
as meters. Align both measured epochs to evaluation time using supplied constant
velocity; expose alignment durations and keep observed geographic distance
separate from modeled aligned center/effective distance. Inputs never overwritten.
Common synthetic surface h0 is a model assumption, not measured elevation. Reject
out-of-range (>caller limit, cap1km), near-polar (>caller latitude, cap80deg),
nonfinite or excessive Up projection loss at current/horizon endpoints. No claim
of lane/bridge sensing or reliable long-term trajectory prediction.

## 6. TTC implementation

r=object-ego, u=objectVelocity-egoVelocity, R=sum of supplied radii. First future
root of |r+ut|^2=R^2, not CPA time and not distance/egoSpeed. Stable roots use
c=(distance-R)*(distance+R), transverse closest-line separation and factored
speed*sqrt(gap), avoiding near-root cancellation and discriminant-product overflow.
Closest approach is independently reported within horizon. Current actual contact
returns VALID/TTC0; outside contact never receives a fabricated zero.
VALID / NO_PREDICTED_COLLISION / UNKNOWN / INVALID_INPUT are distinct, absent
values null. Tangency uncertainty and unresolved tiny velocity/contact time
return UNKNOWN, not guessed collision. No nonfinite result placeholders.

## 7. Emergency eligibility

Calculation only; no event/UI/audio/episode/live integration. Requires supported
type, complete fresh synthetic data, common surface, valid geometry/domain,
relative motion and real approaching current contact or future contact within
horizon. Same-speed/parallel/receding proximity cannot qualify. Overlap moving
away/stationary retains current-contact TTC0 but risk CURRENT_CONTACT_NOT_APPROACHING.
Only then effectiveDistance<30m OR TTC<2.5s, with conservative1e-6m/1e-6s numeric
exclusion cushions around exact thresholds (never widen the danger region).
Closing-rate resolution1e-9m/s prevents coordinate roundoff creating approach.
No safety/road certification or live Emergency quality threshold approved here.

## 8. Files changed

| Path | Change / reason |
|---|---|
| apps/web/src/services/radarCollisionRisk.ts | NEW277 lines, contracts, validation, local projection, first-contact solver and synthetic eligibility |
| apps/web/src/services/radarCollisionRisk.spec.ts | NEW339 lines,184 cases covering requested scenarios, quality/boundaries/numerics/determinism |
| docs/web/RADAR_BASELINE_VERIFICATION.md | Append pre-code contract/change control and actual report only |
| NovaWay_COMPLETE_MICRO_STEP_PLAN.md | Append03B row and gate only |

The authorized mistake-file deletion is separate and left no extra repository
path. External audit/benchmark/capture scripts and generated test artifacts are
outside Git. No dependencies, protected source or old tests modified.

## 9. Unit test results

Collision184/184 and original Radar156/156 (targeted340/340). Full Web824/824 =
640 existing +184 new; Backend357/357. No test deletion/skip/assertion relaxation.
Coverage includes static ahead, same speed, slower ahead, moving away, opposite
separated/intersecting, pedestrian crossing with arrival before/after/same time,
parallel lanes, sudden obstacle, stationary ego/static and incoming dynamic;
missing motion/heading/radii/time/quality, source/surface/accuracy gates, skew and
alignment, poles/dateline, duplicate IDs and isolated bad entities. Frozen input,
permutation, repeated results and clock/random/network/timer traps pass.

Initial run159:156 passed/3 failed. One real defect was tiny ECEF frame roundoff
classifying an overlapping same-speed pair as approaching; fixed by explicit
closing-rate resolution, preserving overlap/receding distinction. Two tests
incorrectly passed undefined through a fixture helper that supplied defaults;
fixed tests call the actual solver directly. Later review added a discriminant
product-overflow/underflow case and factored the numeric calculation; verified
no fake TTC0. All failed logs retained; final full gates rerun after last change.
Evidence: collision-first.log, collision-second.log, collision-unit.json,
unit-final.log, respective exit files0 for final runs.

## 10. Boundary verification

| Independent condition | Below | Exact | Above |
|---|---|---|---|
| Effective distance, slow approach TTC>2.5s |29.99m eligible|30m distance branch false|30.01m false|
| TTC, distance>30m |2.49s eligible|2.5s TTC branch false|2.51s false|

Tests also cover both sides of conservative numerical cushions, exact tangent
and near miss/ambiguous tangent, contact at horizon (included), beyond horizon,
zero relative velocity, overlap approaching/receding/stationary/coincident,
finite extreme numeric values and malformed input. Geographic boundary fixtures
use independently constructed equatorial displacement; exact vector solver tests
avoid hiding geo roundoff behind changed expected values. At tiny unresolved
closing speed, current contact does not become an impending Emergency.

## 11. Performance results

Actual final source transpiled with installed TypeScript, hashes recorded and
matched against preservation audit. Synthetic mixed static/dynamic entities,
permuted IDs(stride137),100 warmup +500 measured evaluations per size, monotonic
hrtime. Fixture construction/compilation/import excluded from per-call timings.
Windows x64; AMD Ryzen 7 7435HS                             ,16 logical CPUs,
Nodev24.17.0, TypeScript6.0.3; no other heavy
QA gate running during benchmark. All sizes AVAILABLE; risk counts retained.

| Entities | Fixture ms | Mean ms/call | P95 ms | Max ms |
|---|---|---|---|---|
|10|0.1337|0.03007|0.04020|0.37940|
|100|0.0850|0.14725|0.25910|0.63920|
|500|0.2123|0.72871|1.15500|1.80290|
|1000|0.3600|1.40986|2.04910|3.53200|

No FPS/UI/mobile/road performance certification. No complex optimization added.
Evidence: benchmark.mjs, benchmark.json, benchmark-code/ and source hashes.

## 12. Regression and actual Computer Use

| Actual command / gate | Actual result | Evidence |
|---|---|---|
| Web vitest run radarCollisionRisk.spec.ts forwardRadar.spec.ts --maxWorkers=2 --reporter=json --outputFile=external | Collision184/Radar156 PASS | collision-unit.json |
| pnpm.cmd -r --workspace-concurrency=1 --if-present test --maxWorkers=2 | Backend357/Web824 PASS (1181 distinct Node tests) | unit-final.log/exit0 |
| npm.cmd run lint | PASS, same3 old warnings | lint-final.log/exit0 |
| pnpm.cmd -r --workspace-concurrency=1 --if-present build | PASS, includes Web tsc-b/backend/shared tsc | build-final.log/exit0 |
| Web playwright test --config playwright.fixture.config.ts --workers1 --retries0 |114/114 PASS,0 skip/retry/flaky,218.35s | browser.log, full-fixture/results.json |
| git diff --check | PASS | final preservation snapshot |

No double-count of targeted tests as extra full regression tests. Original8
fixture suites unchanged: navigation19, motion14, HUD9, sign integration15,
import6, safety preview12, sign voice6, trip GPS/PiP/focus33. Browser regression
checks protected UI; new Core is not imported by production or QA UI. Final
numerical patch affected only the unintegrated new service/spec, after which
Node/static/build/benchmark gates were rerun. Existing lint3 export warnings and
bundle chunk-size warning retained, not silenced. Generated outputs identified
and backed up before build; no dependency installation or database-backed E2E.

Computer Use: actual @oai/sky Windows clicks and Arrow/Home/End/Tab/Enter, using
computer-use skill, on separate owned Chrome157.0.8103.79 window at QA5197.
Existing road-safety-preview only; no new Collision/Radar simulator. Manual input
covered1001m silent/1000m warning/current60;780/840/900 then450/510/570; car-only
630m sign shown/removed; opposite/parallel/layer/stale/accuracy/expired/live guard;
after sign current40/upcoming30 at119m; speed100 then0 with current40 unchanged;
run50 advances, pause retains930m, visible Tab focus and Enter reset1200/current60.
19/19 captured-state evidence conditions,74 saved screenshots, complete trace,
0 page errors/console errors/request failures/external requests. Native evidence
is UI regression, not direct Collision UI or actual GPS/audio/road acceptance.

AX sometimes lagged behind pixels or reported stale focus/address bar; reobserved
and used fresh screenshot/native control targeting, confirming actual outcomes
with read-only observer/trace. No guessed success on an ineffective input.
Owned fixture browser/server closed cleanly; user Chrome/profile untouched.
Evidence: native-audit.json, computer-use/{runtime.json,snapshots.json,trace.zip,
state-*.png,network-audit.json}. No external upload.

Network: full114 traces/122 screenshots,0 page errors.13 console resource errors
=12 intentional HTTP negative fixtures (422x1/429x4/500x1/503x6) +known LOW Voice
QA favicon404.78 navigation-status mock responses200. Closed proxy retained,
all12729 full-suite and17 native wire HTTP sends only QA127.0.0.1:5197; TCP only
QA5197/closed proxy9; UDP bytes sent0, malformed0. Browser background attempts
failed via closed proxy; not silently allowed external access. No production
API/HERE/real DB requests. No guard/config/interception changes.
Evidence: full-fixture/{trace-audit.json,network-audit.json}, native network audit.

## 13. Source preservation

940 tracked paths rehashed: only two allowed documents differ, old bytes exact
prefixes.940 unchanged path identities,0 deleted, two expected new untracked
files,0 staged. All protected application/Backend/API/shared/schema/dependencies/
Flutter/Unity, RDR-02 motion and RDR-03A source/tests, geometry, Navigation, Safety,
1km sign/current-upcoming limits, Voice, UI/QA/E2E/config byte-identical. No new
GPS watcher/publisher/upload, endpoint or live import. Checkout D modified file
hash preserved; branch/HEAD unchanged. Secret pattern scan clear on changed files.
Core source SHA256 778765b03b4fbb1cfdc59f27d3f599290de51421bc6f1c0444a9b18225d40401;
spec SHA256 315e498476b502e4dd89f1d5d2ce34a6426f9742900f7df1693428b4cfbb0714.
Evidence: checkpoint-tracked.json, preservation.json, static-isolation-audit.json,
final source copies and diff. No RDR-03B commit/push/merge.

## 14. Remaining risks

Synthetic quality/surface/motion/radii are declarations, not actual measured
tracks or verified sources. Constant linear velocity/circular 2D model does not
predict maneuvers, vertical separation or complex shapes. Local range/latitude/
projection gates, freshness/accuracy and numeric cushions are explicit simulation
contract, not certified live parameters. No sensor fusion, collision source
adapter, same-lane/route assurance, live warning, physical GPS/audio/mobile/field
validation. Known3 lint/chunk warnings and LOW favicon remain out of scope.
Emergency eligibility is data only; no listener, episode, anti-spam or TTS.

## 15. Final acceptance

**PASS WITH LIMITATIONS** for approved RDR-03B pure simulation algorithm and
regression scope. AC-01..34 supported by184 new Collision tests,156 old Radar,
1181 full Node tests,114 Browser,19 native evidence checks, static/build,
benchmarks and hash/network audits. This is not live safety acceptance or a
Collision UI test. Evidence stored outside Git (not Windows Temp), local only.
Root: C:/Users/LENOVO/.codex/visualizations/2026/08/24/01a031d9-b820-73c3-95d4-66206a4bf38a/rdr03b-20261118-145808/.

## 16. RDR-03C readiness

Deterministic geometry/TTC/quality contracts and test vectors ready for separate
owner review. Encounter IDs, lifecycle/hysteresis, Emergency episode and any new
voice priority/source/live behavior still require approved micro-step contract
and regression gates. No03C code started. **STOP after RDR-03B.** Implementation
uncommitted, no push/merge; no Backend/API/database/Flutter/Unity integration.

# RDR-03C pre-implementation contract — 2026-11-18

Requirement03C only. Base95df6a6b4d4d62a66449551ffa5cef2dd4d3a12b, branch
feat/rdr-03c-hazard-encounter. NEW apps/web/src/services/radarEncounter.ts and
radarEncounter.spec.ts; append this report/plan only. All other942 tracked paths
protected including03A/B source/tests, geometry/motion/GPS/Navigation/Journey/
Safety/1km signs/Voice/UI/QA/E2E/config, Backend/API/schema/shared/dependencies,
Flutter/Unity and checkout D. RISK MEDIUM: stale state, duplicate jobs, false
clear/passed and namespace collision; mitigate explicit clock/policy/quality,
bounded state and deterministic integration/replay tests. Rollback only this
step's new files/append text after review; no automatic reset/clean/stash.
Evidence outside Git: C:/Users/LENOVO/.codex/visualizations/2026/08/24/01a031d9-b820-73c3-95d4-66206a4bf38a/rdr03c-20261118-085842/. Local03B checkpoint matches delivered bytes and
valid184/156/824/357/114/native19 gate evidence. No push/merge.

## Composition / identity

transitionRadarEncounters(previous,input,policy) is pure; returns nextState,
activeAlerts, transitions, stable pending alertCandidates, candidateUpdates,
expired/removed encounter IDs, capacitySignals and diagnostic reasons. No timer,
wall clock/random, browser, network, TTS/UI/global state. No03A/B edits. Each input
batch declares a simulation source namespace and binds its unchanged Radar and
Collision results. This explicit boundary preserves source identity not present
on the old per-entity output; no implicit join across sources. IDs use JSON tuples
of run/source/entity/start time, avoiding delimiter collision. Input result clocks
must exactly equal injected nowMs, versions exact, input validity checked; per
entity metadata/type/geometry validity checked without recomputing FOV/thresholds,
distance, TTC or collision risk. Road hazards can use Radar alone; static/dynamic
require a known Collision assessment. Signs never get hazard encounters/candidates.
Missing/invalid/UNKNOWN cannot create alerts or prove SAFE. Other good namespaces
remain independent; duplicate batches or duplicate IDs rejected deterministically.

Motion evidence supplied explicitly by the synthetic controller: timestamp,
quality, moving/stopped/unknown, positionJump, cumulative travelledM, turnId and
pathModel=synthetic-straight/unknown. It is not a second GPS service or invented
measurement. Jump/unknown motion or odometer regression withholds new alerts and
lifecycle proof. Geometry behind a curve alone cannot certify a real pass; only
the declared controlled straight-path fixture permits pass/reentry inference.
No field/live assertion follows. New normal encounters use stable admission
proof (multiple distinct-time valid samples), permitting direct SAFE->VOICE
without VISUAL. Confirmed Emergency bypasses admission delay in the same tick.

## Policy, lifecycle and reentry

Version rdr-03c-simulation-v1. ALL parameters required, no production defaults:
exitMarginM, levelHoldMs, missingGraceMs, encounterTtlMs, closedRetentionMs,
candidateTtlMs, emergencyValidityMs, admissionAfterMs, resolveAfterMs,
passAfterMs, reentryAfterMs, evidenceGapMs, confirmationSamples(>=2),
reentryDistanceM, minReentryTravelM, minPassTravelM, minApproachDistanceM,
maxEncounters and maxEntitiesPerTick. Times finite positive (admission may0),
margin nonnegative; candidate/emergency TTL<=encounterTTL; resolve delay below
emergency validity. Counts positive safe integers. Test policy: margin10m,
hold1000ms, grace500ms, encounter5000ms, closed2000ms, candidate2000ms,
emergency1000ms, admission100ms, resolve/pass/reentry300ms, gap1000ms,
samples2, far500m, reentry travel20m, pass travel5m, approach2m, capacities2048.
These are declared synthetic test parameters, not live safety settings.

Lifecycle NEW/TRACKING/PASSED/EXPIRED separate from ordinary SAFE/VISUAL/VOICE and
CONFIRMED/UNKNOWN data quality. PASSED is terminal closure with retained identity.
Never erase encounter on SAFE. Held ordinary level requires valid cone/range,
previous entry threshold+exitMargin and bounded hold age; entry always uses03A
flags. Unknown/missing preserves identity, suppresses dispatch and marks any
short grace display unconfirmed; no current alert after grace. Same clock is
idempotent/ACK-only, expiry pauses. Backward/invalid clock rejects without mutation.
Reset requires explicit command and a new runId, cancels pending outbox and clears
state; no implicit reset. Mid-run policy change requires reset.

Pass needs multiple moving/behind/increasing-distance samples across delay and
minimum travelled distance, with no jump and controlled straight-path evidence.
One heading change or OUTSIDE_FOV alone cannot pass. Reentry requires retained
terminal encounter plus stable returning/front samples and net approach distance,
minimum travel, and either confirmed far departure or a changed turn token.
Stationary orientation/GPS jump/single distance cannot rearm. Confirmed Emergency
can reactivate a retained terminal encounter immediately without normal cooldown.
After complete absence/expiry/retention cleanup, a track is fresh admission,
still requiring multiple reliable samples for normal alerts (not a physical
reentry claim from one point). Dedupe is per retained encounter, not eternal.

## Candidate / episode contract

One normal candidate per encounter; deterministic ID, ELIGIBLE until accepted ACK
then PENDING; only explicit delivered ACK becomes DELIVERED (consumer report,
not proof of audible sound). CANCELLED/EXPIRED terminal. Unaccepted/pending ID
persists; returning it is not creating a new job. Dispatcher must key by event ID.
ACK IDs include run/encounter/kind/episode; unknown/conflicting/late ACK diagnosed,
terminal states never revived. Expiry before ACK at exact deadline. Normal
candidate cancelled on confirmed leaving voice/terminal passage; unknown input
holds it pending until its own TTL. An unresolved Emergency suppresses normal
dispatch without discarding that normal job. No audio retry policy introduced.

Emergency only from valid03B eligibility, never proximity/own TTC calculation.
Episode ID distinct from encounter; immediate ACTIVE and one candidate/start
transition per episode. Sustained eligible ticks reuse ID. False known result
starts RESOLVING and needs multiple fresh clear samples/time to RESOLVED.
UNKNOWN/missing resets clear proof, marks unconfirmed, never proves safety.
Hard validity timeout since last true resolves EXPIRED_UNCONFIRMED, not SAFE.
Reconfirmed risk before expiry resumes same episode; after resolution creates a
new ID and bypasses normal at-most-once. Store only current/latest episode, not
unbounded history. Local hazard output sorting: Emergency, dynamic, static,
road hazard; ties valid TTC then distance then stable identity. Existing Voice
priority and JourneyVoiceArbiter untouched; candidates are data only.

## Bounded state / gates

Cleanup only terminal, past retention since closure/last reliable sighting, with
no live pending candidate or unresolved episode. Candidate TTL<=encounter TTL
prevents cleanup silently losing jobs. Per-encounter history fixed-size; proof
sample counts saturate. Explicit capacity never evicts a valid active encounter/
Emergency or pending job. If all slots pinned, admission is DEGRADED with explicit
capacity diagnostic; a valid untracked Emergency is returned as capacitySignals,
not fabricated persistent episode/job. Caller must handle backpressure; capacity
is not a normal cooldown and independent emergencies fit independently when space
exists. Inputs bounded by maxEntitiesPerTick; oversized input rejected explicitly.

Tests: required groupsA-G plus actual03A->03B->03C composition in new spec only,
clocks/version/source mismatch, candidate ACK/expiry/cancel, hysteresis and speed
boundaries, missing/reentry/pass, emergency clear/unknown/expiry and capacity,
1000 objects/many cycles, frozen input/permutation/no effects. Baseline156+184;
full Web824+new/Backend357, lint/TS/build and unchanged114 Browser no retry/skip.
Native Computer Use on existing QA only, no new Radar UI, closed-proxy/trace audit.
Bench10/100/500/1000 and cleanup/state/events/long retention; no memory-leak/FPS
certification. STOP03C; no04/new UI/audio/live/Backend/Flutter/Unity or commit.

# RDR-03C HAZARD ENCOUNTER & EMERGENCY STATE MACHINE REPORT — 2026-11-18

## 1. Repository snapshot

C:/Users/LENOVO/.codex/worktrees/here-web-map/NovaWay, branch
feat/rdr-03c-hazard-encounter, HEAD95df6a6b4d4d62a66449551ffa5cef2dd4d3a12b.
Clean after03B checkpoint, then exactly two new untracked service/spec files and
two append-only docs.942 tracked paths remain942, staged0/deleted0. No03C commit,
remote sync, push or merge. Checkout D remains develop/a963562 with its original
modified macOS registrant SHA256 unchanged; no D writes.

## 2. RDR-03B checkpoint

One authorized local checkpoint95df6a6 from b63f55f, message
feat(web): implement radar collision risk and TTC evaluation. Exactly four approved
03B paths, delivered bytes/doc diff and gate evidence compared, secret scan clear,
explicit paths staged and index/disk equality checked. No add-all, deleted source,
unknown work or other-agent changes. New03C branch only after clean status.
Evidence: entry.json, rdr03b-reviewed.diff, checkpoint-staged.diff,
checkpoint-after.json, tracked-entry.json. Prior03B evidence retained unchanged.

## 3. State Machine architecture

Pure functional transitionRadarEncounters(previous,input,policy), with explicit
simulation clock/run and immutable caller snapshots. Returns nextState, active
alerts with confirmation/expiry, transitions, stable dispatch candidates,
candidate updates, expired/removed encounter IDs, capacity signals and diagnostics.
No React/DOM/browser/map/network/clock/random/timer/audio/API/global queue.
Runtime imports only existing policy-version constants from03A/B; types reused.
Source-batch namespace wrapper binds unchanged03A/B results; old outputs lack a
source namespace, so identity is made explicit at this new composition boundary.
No old contract modification or application/source-adapter integration required.
Search shows only the new spec imports this module. No live or QA UI consumer.

## 4. Encounter contract

Entity key=JSON tuple(source,entity); encounter ID=tuple(run,source,entity,start).
Namespaced IDs avoid delimiter collisions and do not reset per tick. NEW,
TRACKING, PASSED, EXPIRED lifecycle separate from SAFE/VISUAL/VOICE severity and
CONFIRMED/UNKNOWN quality. PASSED is retained terminal closure. SAFE never erases
identity/history. Normal admission requires multiple distinct valid samples;
test policy100ms/two samples. Direct SAFE->VOICE supported after stable admission;
Emergency bypasses this ordinary delay immediately.
Validated03A flags are authoritative, not re-derived distance/FOV/thresholds.
Only matching source/type/clock/version/quality can be joined. Good per-entity
results in degraded batches can remain usable when global input validation is
valid; malformed/unknown entries do not qualify. Static/dynamic need known03B
assessment; ROAD_HAZARD can use Radar-only when collision is explicitly null.
TRAFFIC_SIGN never enters this state machine. No sign1km/cooldown/limit changes.

Synthetic controller motion evidence is explicit: movement/quality/time/jump,
cumulative travelledM, turnId and controlled path model. No watcher, odometer
sensor, heading fusion or real measurement is created. Unknown/jump/regressing
odometer blocks new eligibility and lifecycle proof. Multiple behind/increasing-
distance/moving samples, time and travel minimum confirm pass; one heading flip
cannot. Stable approaching return needs net approach/travel and either confirmed
far departure or changed turn token. Stationary orientation/single distance/GPS
jump cannot rearm. Inference only on declared synthetic-straight paths; unknown
curve/route evidence cannot certify real-world passage. After full retention
cleanup, fresh normal admission still requires multiple valid samples; bounded
history does not promise eternal physical-entity deduplication.

## 5. Emergency Episode contract

Episode ID distinct from encounter ID, using encounter/current clock. Valid03B
emergencyEligible creates ACTIVE/candidate/start transition in the SAME tick,
without ordinary cooldown/admission/hysteresis. Sustained/reconfirmed risk reuses
one episode/job. Known false starts RESOLVING and needs multiple fresh clear
samples/time before CONFIRMED_CLEAR. UNKNOWN/missing resets clear proof, marks
unconfirmed and never proves SAFE. Hard timeout since last positive evidence
resolves EXPIRED_UNCONFIRMED, not confirmed safety. A fresh risk after resolution
starts a new episode/job; a long clock gap first expires the old episode.
Only current/latest episode retained. No episode history array or actual warning.

## 6. Anti-Spam policy

One normal candidate per encounter and one Emergency candidate per episode.
ELIGIBLE -> PENDING only on accepted ACK; DELIVERED only explicit consumer ACK,
with deliveryEvidence=consumer-ack. This is not proof audio was heard. CANCELLED/
EXPIRED terminal; unknown/conflicting/late/foreign ACK cannot revive or cross jobs.
Stable event ID persists while unaccepted/pending; returning it is not another
job. Future dispatcher must key by event ID. No audio retry policy or TTS lane.
Emergency suppresses normal dispatch while preserving the old pending normal job;
it can resume after resolution while still eligible/unexpired. Confirmed exit/
pass cancels normal job explicitly, unknown holds until TTL. Expiry evaluated
before ACK at exact deadline. Delivered/terminal history prevents repeated jobs.

Repeated clock is ACK-only/idempotent, expiry paused; backward time rejects
without mutation. Reset requires a NEW runId, cancels outstanding old-run jobs,
clears snapshot, then permits new clock origin. Reset cancellation timestamps
stay at max(old last clock,new clock), preserving chronology inside old jobs.
Policy change mid-run requires explicit reset. No automatic dedup reset.

## 7. Hysteresis

Required caller policy, no live defaults. Entry always03A visualEligible/
voiceEligible; exit may retain old entry threshold+exitMargin only inside valid
cone/range and bounded levelHoldMs. No recomputed FOV/speed smoothing/threshold
change. Current test parameters margin10m, hold1000ms. Raw escalation immediate
once admitted; Emergency always immediate. Tests include49/51m jitter and actual
eligibility changes around40/60/80km/h at70/110/170m, ensuring no new encounter/job.
Missing grace500ms marks display unconfirmed and suppresses dispatch, never
keeps stale current alerts indefinitely.

## 8. Expiry & cleanup

All TTL/capacity/proof parameters required and fingerprinted per run. Test policy:
encounter5000ms, closed retention2000ms, candidate2000ms, Emergency1000ms;
admission100ms, resolution/pass/reentry300ms, evidence gap1000ms, two samples;
reentry distance500m, reentry travel20m, pass travel5m, net approach2m;
maxEncounters/maxEntitiesPerTick2048. These are controlled synthetic values only.
Candidate/Emergency TTL cannot exceed encounter TTL; clear delay below emergency
validity. Deadline overflow checks use durations only, never meters/counts.

Cleanup only terminal, past retention since closure/last reliable sighting, no
live pending job or unresolved episode. No valid active encounter/Emergency is
evicted. Per-encounter history fixed-size; proof counts saturate. Capacity-full
admission is explicitly DEGRADED, capacitySignals includes any untracked Emergency,
without fabricating a persistent episode/job. Caller must handle backpressure;
this hard resource limit is not an ordinary cooldown. Independent emergencies
coexist while capacity exists. Oversized input rejected explicitly. No silent
memory growth or false claim of complete tracking when slots are pinned.

## 9. Files changed

| Path | Actual change / reason |
|---|---|
| apps/web/src/services/radarEncounter.ts | NEW439 lines, contracts/validation, lifecycle/outbox/episode/cleanup pure transition |
| apps/web/src/services/radarEncounter.spec.ts | NEW465 lines,125 unit/contract/scenario cases |
| docs/web/RADAR_BASELINE_VERIFICATION.md | Append pre-code contract and actual17-section report |
| NovaWay_COMPLETE_MICRO_STEP_PLAN.md | Append03C row and final gate only |

No helper module, dependency, UI, API/schema or protected test/config added/edited.
External evidence scripts/artifacts remain outside the repository.

## 10. Unit test results

Original03A156/156 +03B184/184 +new03C125/125 = targeted465/465 PASS.
No old assertion removed/weakened, no skips. Actual125 cases by suite:

| Group | Cases | Result |
|---|---|---|
|A: stable source/encounter identity and admission|8|PASS|
|B: raw Radar entry and bounded exit hysteresis|6|PASS|
|C: at-most-once outbox, acknowledgement and speed-boundary stability|14|PASS|
|D: immediate Emergency, episodes and honest uncertainty|14|PASS|
|E: pass/reentry, jump/noise, pause/resume/reset and clocks|14|PASS|
|F: bounded retention, capacity and finite cleanup|4|PASS|
|G: contract validation, integration, determinism and isolation|65|PASS|

Includes1000 objects,200 sequential cycles in unit coverage, duplicate sources/
IDs, normal/Emergency candidate ACKs/expiry, priority, exact clocks and metadata,
unknown/degraded/missing observations, pass/turn/far return/jump, repeated clock,
reset, frozen nonempty previous snapshots and frozen Radar/Collision, ordering,
side-effect traps and current TTC preservation after reentry.

Initial93 run:92 passed/1 failed, reset cancellation timestamp went backward when
new simulation clock reset0. Fixed old-run timestamp anchoring; regression kept.
Initial build found TypeScript narrowing errors after Array.every/unknown-record
validation; fixed explicit guards/assertions only after runtime validation in the
new module. No config/old code changed. Review additionally preserved current
upstream TTC after reentry and separated duration overflow from meter/count
policy values; dedicated tests added. Final full gates rerun on final source.
All earlier failure logs retained. Evidence: encounter-first.log, build.log,
core-unit-final.json, core-acceptance.log and exit0.

## 11. Integration contract tests

New spec constructs real evaluateForwardRadar and evaluateCollisionRisk results,
then passes exact synchronized outputs through the new source wrapper/transition.
Covers raw eligibility, actual speed-band crossings, matching IDs/types/source,
Emergency outside Radar cone when03B confirms real synthetic intersection,
UNKNOWN/malformed collision withholding, wrong clocks/versions, good entity in
degraded batch, no duplicate job, sign isolation and local hazard ordering.
Spies on old geometry/speed/Core/TTC functions during transition confirm no
recomputation. No03A/B edits. Integration cases included in125, not extra test count.
Local hazard ordering Emergency -> dynamic -> static -> road; ties valid TTC,
distance, stable identity. Existing Terrain/Sign urgent/Sign/Navigation/Test
JourneyVoiceArbiter ordering untouched; future Voice integration remains separate.

## 12. Performance & memory

Actual final source transpiled with installed TypeScript; hashes match tested
source. Nodev24.17.0, TypeScript6.0.3, Windows x64,
AMD Ryzen 7 7435HS,16 logical CPUs. Each size:
100 warmup+500 measured cold admissions and100 warmup+500 steady transitions.
Monotonic hrtime; upstream03A/B/fixture construction and state serialization
excluded from transition timer. Mixed synthetic types, deterministic permuted IDs,
constant relative scenes; no concurrent heavy QA gate. Cold event/job counts
explicit, so steady anti-spam returning few new events is not hidden.

| Entities | Cold mean/P95 ms | Steady mean/P95 ms | Serialized steady bytes | Cold transitions/jobs | Expire/cleanup ms |
|---|---|---|---|---|---|
|10|0.01914 / 0.03210|0.02616 / 0.04640|8151|10 / 0|0.2274 / 0.0623|
|100|0.12088 / 0.14290|0.16596 / 0.24780|79851|128 / 7|0.3488 / 0.2961|
|500|0.73516 / 1.01460|0.78380 / 1.07860|396262|628 / 32|1.0115 / 0.8628|
|1000|1.48755 / 1.86960|1.59979 / 2.36870|793491|1268 / 67|1.3859 / 1.1987|

Each size expires/removes all entities, final remaining0 (empty snapshot204 bytes).
Cleanup numbers are separate one-shot measurements per size, not a P95 claim.
2000 two-tick retention cycles: maximum8 encounters/8232 serialized bytes,
final7/7465 bytes,1993 removed,15985 transitions. This is observed bounded retention
under the fixture/policy, not a general memory-leak, heap-use or60FPS claim.
Evidence: benchmark.json, benchmark.mjs, benchmark-code/; raw fixture/setup costs
and source hashes retained. No premature geometry optimization/refactor.

## 13. Regression and actual Computer Use

| Actual gate/command | Result | Evidence |
|---|---|---|
| Web vitest run forwardRadar.spec.ts radarCollisionRisk.spec.ts radarEncounter.spec.ts --maxWorkers=2 --reporter=json --outputFile=external |465/465 PASS:156+184+125 | core-unit-final.json |
| pnpm.cmd -r --workspace-concurrency=1 --if-present test --maxWorkers=2 | Backend357/357; Web949/949 PASS,1306 distinct Node tests | unit-acceptance.log/exit0 |
| npm.cmd run lint | PASS,3 old export warnings retained | lint-acceptance.log/exit0 |
| pnpm.cmd -r --workspace-concurrency=1 --if-present build | PASS including Web tsc-b/backend/shared tsc | build-acceptance.log/exit0 |
| Web playwright test --config playwright.fixture.config.ts --workers 1 --retries 0 |114/114 PASS,0 skip/retry/flaky,217.52s | browser.log, full-fixture/results.json |
| git diff --check | PASS | final source/diff audit |

No targeted/full test double-counting. Original8 Browser suites byte-identical:
navigation19,motion14,HUD9,sign integration15,import6,safety preview12,sign voice6,
trip GPS/PiP/focus33. Three lint warnings and known bundle-size warning retained;
plugin timing information is not hidden as application failure. Generated build
outputs identified/backed up outside Git before build; no install or DB-backed E2E.

Actual Computer Use used @oai/sky native Windows clicks, Escape/Arrow/Home/End/
Tab/Enter in owned Chrome QA window at127.0.0.1:5197. Verified1001m silence,
1000m warning/current60,780/840/900 then450/510/570m separate signs, car-only630m
shown/removed, opposite/parallel/layer/stale/accuracy/expired/live guard;
after pass current40/upcoming30 at119m; sample100 then0 preserves limit40;
auto-drive50 advances, manual pause at374m remains stable8506ms across captures,
visible Tab focus and Enter resets1200m/current60.19/19 captured conditions,
172 saved page screenshots +complete trace,0 page/console/request-failure/external
request events. Native Windows screenshots/actions also visible in tool transcript.

This is protected UI regression on EXISTING road-safety-preview, not a new Radar
Simulator or manual State Machine UI test (none permitted in03C). New03C state
logic is exercised by the125 pure/integration cases. No actual audio/GPS/road
claim. AX sometimes lagged behind pixels/returned stale document text; fresh
observations, native control/keyboard and read-only DOM capture confirmed outcomes,
not guessed success. Owned browser/server closed; owner Chrome/profile untouched.
Evidence: native-audit.json, computer-use/{runtime.json,trace.zip,state-*.png,
pause-evidence.json,network-audit.json}; no upload.

Network/console audit:114 traces/122 suite screenshots,0 page errors.13 console
resource errors=12 deliberate negative HTTP fixtures(422x1/429x4/500x1/503x6) plus
known LOW Voice QA favicon404.78 navigation-status mocks200. Closed proxy unchanged:
all12727 full-suite/17 native wire HTTP sends only127.0.0.1:5197, TCP onlyQA5197/
closed proxy9, UDP sent0, malformed0. Failed browser background attempts blocked,
not opened external network. No production API, real DB, paid HERE request, real
credentials, guard weakening or source verification upgrade.
Evidence: both NetLog audits and full-fixture/trace-audit.json.

## 14. Source preservation

942 tracked paths hashed after checkpoint and again after work: only two allowed
append-only docs differ, original bytes exact prefixes; no missing/deleted tracked
path. Two new service/spec untracked, staged0. Protected03A156/03B184 source/tests,
motion/GPS/watch/upload/realtime, Navigation/Journey/Safety/sign1km/current-upcoming
limits/Voice, UI/QA/E2E/config, Backend/API/schema/shared/dependencies/Flutter/Unity
remain byte-identical. No live import, second watcher/publisher, endpoint or UI.
Checkout D's original modified file hash/branch/HEAD preserved. No03C commit,
push or merge. Secret-pattern scan clear on changed files. Core hash
52aa9dd2029644f9e88a55d736eea6d6737e485cdc1a21f992f8db16c746603d;
spec hash eba1340aa87fe249be4a5f92f1736cf3be557264c5945ec1dd66c164414bf75c.
Evidence: tracked-entry.json, preservation.json, static-isolation-audit.json,
final source copies and final-doc-diff.patch.

## 15. Remaining risks

Synthetic motion/turn/path/source labels are declarations, not measured odometry,
verified road association or source authentication. Pass/reentry proof valid only
for controlled model; real curves/layers/track ID reuse need adapter/field gates.
Dedupe is per encounter within bounded retention, not eternal. At hard capacity
pinned state is preserved and new admissions reported explicitly via capacity
signals; future caller must handle degradation/backpressure, not ignore it.
ACK is consumer report, not audible proof; retry/audio/priority integration absent.
Policy values remain simulation-only, live defaults PENDING APPROVAL. No live
Radar/Emergency, sensors, Mobile, field/GPS/audio or heap-leak certification.
Known lint/chunk warnings and LOW favicon remain outside scope.

## 16. Final acceptance

**PASS WITH LIMITATIONS** for approved03C pure simulation state/contract and
regression scope. AC-01..39 supported under explicit synthetic quality/capacity
policy by125 new cases, old156+184, full1306 Node tests,114 unchanged Browser,
19 native UI checks/172 page PNGs, performance/2000 cycles and source/network
audits. No new UI/live/audio acceptance claim. No unresolved newly introduced
unit/build/browser failure. Evidence local outside Git, not Windows Temp:
C:/Users/LENOVO/.codex/visualizations/2026/08/24/01a031d9-b820-73c3-95d4-66206a4bf38a/rdr03c-20261118-085842/.

## 17. RDR-04 readiness

Ready for separate owner review of Web Radar Simulator integration using these
immutable contracts, simulation clock/reset and vectors.04 must wire capacity
signals, clear confirmed/unconfirmed labels, ACK event IDs and explicit policy;
new UI/fixture allowlist and gates need approval. No04, Journey HUD, TTS/Voice
priority, live source, Backend/API/schema, Flutter/Unity implementation started.
**STOP after RDR-03C.** Source/docs remain uncommitted; no push/merge.

### RDR-03C Computer Use addendum — owner-requested monitor 2

Following the owner's two-monitor request, restarted the same isolated Vite QA
on127.0.0.1:5197 with the existing fake fixture environment. Read-only display
inventory and the owner's Display screenshot identify monitor2 as the screen
ABOVE primary: bounds(0,-1080,1920,1080). Windows device names do not equal the
Settings display numbers. Owned Chrome bounds(80,-1040,1600,1000) fit wholly in
that upper screen; actual browser geometry saved in monitor2/monitor-layout.json.
No OS display setting changed and no user profile/login used.

Actual native Computer Use mouse actions confirmed1001m silent,1000m warning
with current60/upcoming40, separate780/840/900m, and after passing40 the current
limit40 with upcoming30 at119m. Mouse Reset restored1200/current60. Native Tab
showed visible focus on1200, Shift+Tab returned to Reset, Enter kept the valid
reset state. AX focus text lagged; screenshots and independently observed DOM
activeElement confirmed keyboard focus. Eight captured page states, eight PNGs,
complete trace; zero page/console/request failure/external page request events.
These are a repeat of EXISTING sign QA, not new03C UI/state-machine acceptance.

Monitor2 NetLog:17 wire HTTP sends, all127.0.0.1:5197; TCP onlyQA5197/closed proxy9,
UDP bytes sent0, malformed0, isolated=true. Background attempts were blocked.
Evidence below the same external evidence root: monitor2/{runtime.json,
trace.zip,state-1.png..state-8.png,network-audit.json,verification.json}.

Capture window closed after testing to flush trace/NetLog. A fresh unrecorded
owned Chrome titled "NovaWay QA — màn hình 2 · sẵn sàng xem" was opened at the
same position and verified using Computer Use, with QA server left running for
owner review at http://127.0.0.1:5197/road-safety-preview.html. No continuous
recording after handoff; review-placement.json records geometry. This later
restart supersedes the earlier capture-session server-closed note. App source,
tests, protected configuration and03C source hashes unchanged; final preservation
audit rerun. No04 implementation or extra scope.

## RDR-04 pre-code contract / change plan — approved owner prompt 2026-11-18

Base05220ce4838dff5d6916398a5f7d403e533ad0bd is the reviewed four-file03C
checkpoint. Branch feat/rdr-04-radar-simulator; prior465 Core tests rerun PASS.
Source discovery: road-safety-preview.html mounts src/qa/roadSafetyPreview.tsx
(standalone existing sign/source QA, no auth/API/GPS/TTS). journey-safety.html
mounts journeySafetyPreview.tsx which installs synthetic geolocation and speech
instrumentation and renders App. Therefore choose the former existing entry and
add a third Radar tab; no new HTML/app and no change to the latter. This is the
verified QA-path selection under the owner's candidate allowlist, not a product
source expansion. New Radar panel additionally enforces the existing journey QA
loopback/fake API/fake key guard, with local-navigation flag true. Old tabs and
guard behavior remain intact. Radar not imported by main.tsx.

Final nine-path allowlist (all other files protected):

| Path | Minimal change / risk / protection |
|---|---|
| apps/web/src/qa/roadSafetyPreview.tsx | Add Radar tab/mount; preserve old sample/source controls and state; old12+6 browser tests |
| apps/web/src/qa/radarSimulator.ts | NEW pure orchestrator, fixtures/clock/actions/replay and real03A/B/C adapters; integration tests |
| apps/web/src/qa/RadarSimulatorPanel.tsx | NEW guarded React controls/SVG/text monitors; no GPS/audio/network; keyboard/responsive/browser/native tests |
| apps/web/src/qa/radarSimulator.css | NEW styles scoped under .radar-qa; no global rules; responsive tests |
| apps/web/src/qa/radarSimulator.spec.ts | NEW actual three-core integration, clocks/ACKs/scenarios/determinism/cleanup tests |
| apps/web/e2e/radar-simulator.fixture.spec.ts | NEW isolated UI suite, input-to-real-output assertions; all network audited |
| apps/web/playwright.fixture.config.ts | Add exactly one reviewed suite to existing explicit allowlist; keep all isolation/browser settings |
| docs/web/RADAR_BASELINE_VERIFICATION.md | Append04 contract/evidence/report only |
| NovaWay_COMPLETE_MICRO_STEP_PLAN.md | Append04 row/results only |

Clock epoch100000ms, explicit100ms manual tick (edits also perform one labelled
manual evaluation), browser auto timer requests fixed100ms actions, no wall-clock
delta in logic. Pause stops auto updates; manual action/Step remains intentional.
Start/Resume one interval with cleanup; tab exit unmounts panel and stops interval.
Reset cancels old-run jobs via03C reset, starts a new run, drops old ACK/log/actions.
Replay reconstructs isolated seed+ordered recorded actions and same run label;
no real dispatcher exists. Record cap2000 actions/event tail200, explicit halt
on capacity (no claim incomplete recording is replayable). Candidate ACK only
simulated accepted/delivered/cancelled, never audible evidence. No TTS integration.

Synthetic local East/North movement converted to WGS84 fixture coordinates; no
Radar/Collision math copied. Same timestamp/model revision supplies all three
cores per tick. Controlled straight-path/turn/jump metadata is declaration only.
Faults heading unavailable/stale/jitter/jump/missing dynamic velocity feed actual
quality gates; UNKNOWN never substituted by0. Type/source/timestamps/geometry
explicit synthetic. Scenario A..J covers urban/highway/static/dynamic/crossing/
noise/multiple/escalation/disappearance/reset via fixtures and recorded actions.

Simulation policies only: Radar range1000m/max500kmh/accuracy1m/age1000ms/skew0;
Collision horizon10s/ages1000ms/skew0/accuracy1m/max150mps/range5000m/latitude80/
projection loss5m; supplied synthetic radii1m each.03C policy copied as explicit
fixture values from its tests: margin10m, hold1000ms, grace500ms, encounter5000ms,
retention2000ms, candidate2000ms, Emergency1000ms, admission100ms, resolve/pass/
reentry300ms, gap1000ms, samples2, far500m/travel20m/pass5m/approach2m, caps2048.
No policy table or Core contract change. Hard capacity/diagnostics displayed.

Gates: new integrations + original465; Web949+new/Backend357, Browser114+new,
lint/TS/build; native @oai/sky on monitor2 on the NEW Radar UI; widths320/390/1280;
closed-proxy NetLog and console audit. Bench10/100/500/1000 with stage timings,
bounded logs/state and render measurement; no60FPS/road/audio/live claim. Artifacts
outside Git at visualization/rdr04-20261118, no credentials/paid requests/DB.
Rollback is exact reviewed04 file patches/new paths only, never reset/clean or
overwriting owner's changes. No automatic rollback, commit04/push/merge or05.

04 integration correction before acceptance: first new77-case run59PASS/18FAIL
revealed the adapter's proposed5000m collision range violates03B's explicit
1000m maximum. Set fixture policy1000m, preserving the Core restriction, rather
than changing protected validation. This supersedes the tentative range above.
Also keep odometer unchanged when model direction is missing; no invented travel.

Second integration run75/77: same-speed local headings at distinct longitudes
produce tiny projected relative velocity (~7.5e-11m/s), and unchanged03B returns
UNKNOWN/RELATIVE_VELOCITY_UNRESOLVED. Confirmed from actual output, not a Simulator
bug to override. Assert that exact reason, null TTC, tiny velocity and no Emergency;
do not label it confidently safe. Multiple-hazard confirmed fixture uses a clearly
moving-away50kmh object instead, retaining a separate same-speed uncertainty case.

# RDR-04 INTEGRATED WEB RADAR SIMULATOR REPORT — 2026-11-18

## 1. Repository snapshot

Worktree C:/Users/LENOVO/.codex/worktrees/here-web-map/NovaWay. Entry branch03C,
HEAD95df6a6, exact four approved03C changes unstaged/untracked; staged0. Reviewed
prior evidence/diff/hashes and reran465 Core tests before checkpoint. Current
branch feat/rdr-04-radar-simulator, HEAD05220ce4838dff5d6916398a5f7d403e533ad0bd.
Final: four tracked files modified, five new untracked, staged0/deleted0; no04
commit/push/merge.944 tracked paths remain present. Checkout D unchanged.

## 2. RDR-03C checkpoint

Authorized single local checkpoint05220ce, message
`feat(web): implement radar encounter and emergency state machine`, exactly
radarEncounter.ts/spec +two append docs.1391 insertions, no deletions. Explicit
four-path stage/index review, no add-all. New04 branch from clean checkpoint.
Evidence: checkpoint-review.json, checkpoint-staged.diff, baseline-core.json.

## 3. Existing QA integration

Existing road-safety-preview.html/roadSafetyPreview.tsx gets a third Radar tab.
Preserved sample/source controls/state; leaving Radar unmounts it and clears its
timer. No new app/HTML/router/map. journeySafetyPreview untouched because it
instruments GPS/speech and mounts account App. Radar panel requires loopback,
fake API5319, exact fixture key and local-navigation flag true; no guard relaxed.
Entry is QA-only, not imported by main.tsx or shipped in the main Vite entry.
Browser tests compile/run the real QA entry; production build separately passes.

## 4. Simulator architecture

radarSimulator.ts is pure orchestration of real evaluateForwardRadar,
evaluateCollisionRisk, transitionRadarEncounters. No copied distance/cone/TTC/
dedupe rules. Synthetic East/North kinematics -> WGS84 inputs -> same-clock three
Core outputs -> immutable state. Speed kmh converts explicitly to collision m/s.
Epoch100000ms; fixed100ms auto/manual steps, optional manual1000ms. Input edits
pause auto, evaluate100ms without claiming travel; ACK evaluates same clock.
React controls/render only; one interval with cleanup. No wall-clock delta in
algorithm, GPS watcher, TTS, API, telemetry or persistence.

Actions include step/start/pause/input/entity/ACK and load10/100/500/1000, recorded
up to2000; hard cap stops explicitly. Log tail200. Replay rebuilds the same seed,
run label and ordered actions, reproducing ALL logical outputs/events, not just
warning text. Reset calls03C cancellation with a new run, restores scenario,
clock/positions/results/ACK/log/actions; no old jobs retained. Fresh initial
Emergency in scenarioJ legitimately reappears under a new identity. Reset and
Replay are local snapshot operations, never real dispatch.

## 5. Simulation scenarios

| Scenario | Actual controlled data / verification |
|---|---|
|A Urban|35kmh,75m road hazard, outside-cone object, isolated sign;100/50m and30deg|
|B Highway|100kmh,400m hazard/outside object;450/200m and15deg|
|C Static|60m static, valid TTC; manual20m produces same-tick Emergency|
|D Dynamic|same35kmh conservative UNKNOWN;70 moving away;0 approaching|
|E Crossing|synthetic crossing18kmh track; contact/miss/missing velocity/radius|
|F Noise|heading unavailable, stale1500ms, jitter/accuracy8m, jump300m, recovery|
|G Multiple|road45m,static20m,dynamic60m moving away; independent identities|
|H Escalation|static90 ->45 ->20m: Visual/Voice/Emergency, no ordinary cooldown|
|I Disappearance|missing tick/recovery same ID; sustained absence expiry/cleanup|
|J Reset|active Emergency and normal candidate; cancel old jobs/new run/replay|

Synthetic radii1m, timestamps, velocities and quality are explicit fixture data.
Faults feed real gates; no missing velocity/radius/heading inferred. Scenario
controls and actual Core results are covered in78 integrations/37 browser tests.

## 6. Radar visualization

SVG vehicle heading and actual Core FOV; unknown heading shows question mark,
never a fabricated north arrow. Cone clipped to labelled300/1000m view while
independent detection1000m remains unchanged. Entity colors from raw Core Visual/
Voice/Emergency eligibility, no hardcoded warning. Text table gives same actual
results/bearing/cone/range/reasons, including objects outside view. Pagination25
rows; all entities remain evaluated. Controls min44px, visible3px focus, narrow
reflow at320/390/1280. No main map, Journey focus order or PiP source change.

## 7. Collision & encounter monitor

Center/effective distance, relative velocity, TTC status/value, risk/Emergency,
encounter ID/source/lifecycle/quality/lastSeen, episode and event/candidate status
are direct Core results. Null displays UNKNOWN, never0s. Unconfirmed retained
Emergency visibly says unconfirmed; no confirmed candidate dispatch. Collision
radius controls declared synthetic; velocity controls only dynamic objects.
SIMULATED ACK accepted/delivered/cancelled calls03C; DELIVERED is consumer ACK,
not proof of audible output. No Speech API/Voice Arbiter modification.

## 8. Files changed

| File | Reason / protection |
|---|---|
|apps/web/src/qa/roadSafetyPreview.tsx|Add import, third-tab state/button/mount; old controls unchanged|
|apps/web/src/qa/radarSimulator.ts|NEW pure orchestrator/fixtures/actions/replay/adapters|
|apps/web/src/qa/RadarSimulatorPanel.tsx|NEW guarded controls/SVG/text monitors/Profiler|
|apps/web/src/qa/radarSimulator.css|NEW .radar-qa scoped styles only|
|apps/web/src/qa/radarSimulator.spec.ts|NEW78 actual three-Core integrations|
|apps/web/e2e/radar-simulator.fixture.spec.ts|NEW37 Browser cases with per-test network/error/probe evidence|
|apps/web/playwright.fixture.config.ts|Exactly one added allowlisted suite; all isolation settings unchanged|
|docs/web/RADAR_BASELINE_VERIFICATION.md|Append04 pre-code contract/corrections/report|
|NovaWay_COMPLETE_MICRO_STEP_PLAN.md|Append04 row/final gate|

No extra helper in repository. Evidence/timing/audit/capture scripts outside Git.

## 9. Unit/integration results

Final targeted543/543 = old Radar156 +Collision184 +Encounter125 +new Simulator78.
Real synchronized pipeline, exact speed/heading boundaries, all10 seeds, dynamic/
static/crossing/quality, explicit clocks, ACK/expiry/Emergency resolution, reset,
frozen inputs/no Date.now, replay, load/retention and recording-cap cases. Web
1027/1027 = prior949+78; Backend357/357.1384 distinct Node tests; targeted subset
not added again. No old tests/assertions modified.

Failures kept: first integration59/77 exposed invalid adapter5000m range; fixed
to allowed1000. Second75/77 exposed an incorrect same-speed test expectation:
unchanged03B conservatively returns UNKNOWN for tiny projected relative velocity.
Assert exact reason/null TTC/no Emergency, not weaken Core. Removed unused helper
identified by first TS check; final tsc/build passes. First new Browser run9PASS/
1FAIL then deliberately stopped: strict label locator could not resolve nested
select label text. Added explicit aria-labels to new selects; unchanged assertions
then33/33 PASS. Final suite expanded with four load/replay cases, all37 PASS in
the complete151 run. No retry/skip/timeout inflation used for acceptance.

## 10. Browser E2E / static regression

| Gate actually run | Actual result | Evidence |
|---|---|---|
|pnpm --dir apps/web exec vitest run three service specs +radarSimulator.spec.ts --maxWorkers=2 --reporter=json --outputFile=external|543/543 PASS|core-final.json/log/exit0|
|npm.cmd run lint|PASS,3 existing Fast Refresh warnings|lint-final.log/exit0|
|pnpm.cmd -r --workspace-concurrency=1 --if-present test --maxWorkers=2|Backend357/Web1027 PASS|unit-final.log/exit0|
|pnpm.cmd -r --workspace-concurrency=1 --if-present build|PASS, Web tsc-b/backend/shared TS included|build-final.log/exit0|
|pnpm.cmd --dir apps/web exec playwright test --config playwright.fixture.config.ts --workers 1 --retries 0|151/151 PASS,0 skip/retry/flaky,268.141s (final UIv2)|browser-final.log/exit0,full-fixture-v2/results.json|
|git diff --check|PASS|preservation audit|

Full Browser nine suites: nav19,motion14,HUD9,sign integration15,Radar37,import6,
sign sample12,sign voice6,trip GPS/PiP33. Original114 unchanged and executed.
New37 assert input-to-Core output, not text-only: speed8/heading6, geometry/sign
isolation, static/dynamic/crossing, four quality faults, multiple/escalation/
disappearance, ACK, fixed clock/pause/replay/reset, entity edits, keyboard/reflow
320/390/1280, old-tab/unmount and load10/100/500/1000 with replay. Probe counters
confirm no GPS/speech calls from Radar; no account/DB-backed test added.

## 11. Actual Computer Use evidence

@oai/sky native Windows inputs on owned Chrome, physical monitor2 ABOVE primary,
bounds(80,-1050,1600,980), within(0,-1080,1920,1080). No OS setting change. Actual
mouse: open NEW Radar tab, Urban tick/speed60/60.01, heading0, Highway100 and view
1000m, Dynamic same/away70/stopped0, missing velocity, Static60/20m, repeated ticks,
Replay, auto/Pause/Resume, Reset and scenarioJ with two candidate cancellations.
Dynamic TTC2.37s/Static1.85s confirmed, missing velocity becomes UNKNOWN/unconfirmed.
Episode/candidate ID stable across three manual ticks with one start event.
Native Replay exact logical output equality saved before/after. Pause full state
unchanged at117200ms across47502ms real observation; Resume advances afterward.
Reset J cancels two prior jobs and replaces identities, clock100000/revision0.

Native Tab/Shift+Tab/Space/Enter at CSS1280/390/320 using controlled viewport setup
in the SAME upper-monitor window; visible focus and100ms increments observed.
No document horizontal overflow. These are browser viewport emulations, not phone
hardware tests. AX occasionally stale versus screenshots; fresh observations and
independent read-only DOM/Core sidecars confirmed results. All UI test inputs
were Computer Use, not Playwright calls. No CUA claim based on old sign page.

21/21 native evidence checks,130 saved page PNGs/complete trace/Core sidecars;
page errors0,console errors0,failed page requests0,external page requests0. Evidence:
native-audit.json, computer-use/{runtime.json,trace.zip,state-*.png,core-*.json,
replay-before/after.json,pause-before/after.json,reset-before/after.json}.
Capture finalized/closed. Fresh UNRECORDED review Chrome on monitor2 has Radar
tab/Urban sample open and paused; Vite5197 left running for owner review. No
continuous recording after handoff, real profile/account untouched.

## 12. Performance / bounded retention

Node24.17.0/TypeScript6.0.3/Windows x64/Ryzen7 7435HS,16 logical CPUs. Final source
hashes recorded. Timing-only wrappers around unchanged transpiled Core bodies
outside Git.50 warmup +200 measured moving100ms actions per size. Fixture creation
and serialization excluded. Remaining wrapper time includes movement, input
projection/adaptation, event/record/state work; standalone input projection measured
separately (do not add twice). No hidden steady no-op benchmark. Cleanup after
5s missing +2s retention leaves0 encounters for each size, log<=200/actions251.

| Entities | Total mean/P95 ms | Radar mean | Collision mean | Encounter mean | Update/adapter/log remainder mean | Serialized state bytes after250 frames |
|---|---|---|---|---|---|---|
|10|0.11124 /0.18130|0.01428|0.03365|0.04397|0.01934|57792|
|100|0.37523 /0.66130|0.04651|0.09238|0.19019|0.04616|323988|
|500|1.40363 /1.97820|0.19333|0.31200|0.72132|0.17698|1357727|
|1000|2.58777 /3.26960|0.37241|0.51079|1.38065|0.32394|2676178|

Browser load one observed Profiler SUBTREE commit per size:3.2/10.0/19.9/28.4ms.
Automation click+snapshot106.51/209.03/508.89/810.37ms includes Playwright IPC and
large JSON serialization, not pure render latency. Browser snapshots30k/276k/
1.33MB/2.64MB; differ from moving Node history.1000 entity interactions are heavier;
no60FPS/full-device/memory-leak certification. Optional future UI optimization:
lazy raw-snapshot serialization and indexing/windowing remaining view work,
separately scoped, no Core refactor. Evidence: benchmark.json/code, ui-load-metrics.json.

## 13. Network / console isolation

Config diff adds one suite ONLY. Closed proxy9, explicit5197 bypass, QUIC/service
worker restrictions unchanged. Full151 traces:0 page errors;13 console resource
errors =12 intentional negative HTTP fixtures plus known LOW Voice QA favicon404,
no unexpected error.78 navigation-status mock200s preserved. New37 cases each
attach request/error/socket audit, all0 errors/console/blocked; no Radar API/HERE/
GPS/speech call. No arbitrary200 handler, suppression or assertion deletion.

Wire NetLog: full13688 HTTP sends, native23, ALL127.0.0.1:5197; TCP only5197/
closed proxy9, UDP sent0, malformed0, isolated=true. Background external attempts
blocked, not evidence of successful external traffic. Intercepted synthetic API
responses in browser trace are not real5319 requests. No production API/WS,
paid HERE, database, real credentials or telemetry enabled. Evidence: trace-audit,
full-fixture-v2/network-audit.json and computer-use/network-audit.json.

## 14. Source preservation

944 tracked before/after; only four allowed tracked paths changed, five new paths,
no deleted/staged file. Two docs preserve exact old byte prefix. Config preserves
all other bytes after normalizing line endings/removing added suite. Every other
tracked file hash identical: all three Core/source/specs, motion/GPS/watch/upload/
realtime, Navigation/Journey/sign1km/current-upcoming/Voice, App/maps/PiP, existing
QA fixtures/E2E/default config, Backend/API/schema/shared/lockfiles/Flutter/Unity.
No live import of Radar, new watcher/publisher/endpoint/dependency or data upload.
Checkout D original modified Swift hash/head/status preserved. Source secret-pattern
scan clear. No04 commit, push or merge. Evidence: tracked-before.json,preservation.json,
gate-summary.json, final.diff. Build dist/version/tsbuildinfo caches are generated
ignored outputs, not edits to protected tracked source.

## 15. Remaining risks

Synthetic common-surface, quality, radii, velocities, turns and path declarations
are NOT measured observations, lane matching, physical sensing or field evidence.
Same-speed conservative UNKNOWN preserved. No actual GPS/audio/mobile/road test.
Real-source approval/accuracy/geometry/collision policy remain separate. A QA
in-process source label is not authentication. Replay local run labels may repeat
in an isolated reconstruction; no real dispatcher exists. Record/event/candidate
view caps explicit; hard encounter capacity must be handled by future integration.
Existing sample/source tab banners are unchanged; Radar now uses the simulation
banner plus its explicit synthetic label. Existing lint/chunk-size warning and LOW favicon remain.1000 entity
UI cost is measured, not dismissed; production performance gate not claimed.

## 16. Final acceptance

**PASS WITH LIMITATIONS** within approved RDR-04 isolated Web Simulator scope.
All mandatory implementation/static/regression/native gates actually ran:
543 targeted, Web1027/Backend357, Browser151(114old+37new),21 native checks/130PNG,
real three-Core pipeline, benchmark/cleanup and source/wire-network evidence.
No new unresolved test/runtime failure. No live safety, sensor, acoustic, field,
Mobile or60FPS acceptance claim. Artifacts local outside Git (not Windows Temp):
C:/Users/LENOVO/.codex/visualizations/2026/08/24/01a031d9-b820-73c3-95d4-66206a4bf38a/rdr04-20261118/.

## 17. RDR-05 readiness

Ready for OWNER REVIEW of a separately approved Journey HUD QA adapter/allowlist,
not ready to enable live Radar/Emergency. Must preserve1km sign/Voice policy,
motion/lifecycle/PiP; address capacity, unconfirmed labels, ACK delivery boundary
and render budget before integration. No05, Journey HUD, TTS/Voice priority,
live warning, Backend/API/schema, Flutter or Unity work started. **STOP RDR-04**.
04 remains uncommitted; no push/merge. QA review server/window left on monitor2.

### Final UIv2 verification addendum — 2026-11-19 Asia/Saigon

Final review found two display-clarity gaps: Collision had effective distance but
did not explicitly label its center distance; the shared QA banner classified the
new Radar tab as the source-inspection tab. Both fixes stay inside the approved
QA files. Collision now displays the actual Core center/effective distances and
TTC reason; Radar uses the simulation banner. Old sample/source behavior and all
three Core files remain byte-identical. A new-suite assertion checks center
distance against actual Core output. No assertion removed or weakened.

After these changes ALL gates reran sequentially: targeted543, Web1027,
Backend357, lint/TypeScript/build, Browser151/151 with zero retry/skip/flaky.
Final Browser duration268.141s; full-fixture-v2 is authoritative. Logs, benchmark,
gate-summary, trace-audit and preservation.json reflect this run. Initial accepted
UIv1 output is retained separately in acceptance-v1 and full-fixture; historical
micro-step rows are not rewritten. Above performance table uses final v2 values.

Main native verification21/21 and130 screenshots exercised the functional pipeline
before these final display clarifications. A short Nov18 follow-up ended with its
browser closed; its four screenshots/trace are preserved in computer-use-v2 and
are NOT counted as a completed final retest. On Nov19 the owned QA was restarted
with the same fake environment, Chrome157.0.8103.79, on upper physical monitor2.
Actual @oai/sky mouse inputs opened Radar, chose Static Obstacle, scrolled to the
table, edited East60->20m and clicked SIMULATED ACK delivered. Final capture:

| Native action / evidence check | Observed actual result |
|---|---|
| Radar tab | Both MÔ PHỎNG and exact synthetic label; no source-verification claim |
| Static60m | Core center60.07m/effective58.07m/TTC5.97s, Emergency false |
| Edit static20m | Core center20.02m/effective18.02m/TTC1.85s, Emergency true; all three Core clocks100100ms, episode starts same tick |
| Simulated delivered ACK | Candidate DELIVERED/CONSUMER_ACK, no dispatchable candidate, clock unchanged100100ms; no real audio claim |
| Placement | Every snapshot within upper monitor2; outer(80,-1050,1600,980) |

Final native5/5 evidence checks,10 PNGs, Core sidecars and trace.zip. No page,
console, request or external-page errors. Wire23 HTTP sends all QA5197, no UDP
bytes sent, closed proxy preserved. Evidence: native-final-audit.json and
computer-use-final-20261119/{runtime.json,snapshots.json,core-*.json,state-*.png,
trace.zip,network-audit.json}. Capture stopped and its browser closed. A fresh
unrecorded review window/server was then reopened on monitor2 for owner review.

During development, an older HMR-updated QA window emitted an existing entry
createRoot warning. No QA mount refactor was made; final cold-start151 traces
and both completed native captures have zero page errors. This does not claim
that arbitrary development HMR sessions are error-free. Known LOW Voice QA
favicon404 and twelve intentional negative HTTP responses remain classified.

Final acceptance remains **PASS WITH LIMITATIONS** for isolated synthetic QA.
No live Radar, actual GPS/audio/field or mobile validation;1000 entity render/
serialization cost remains measured and disclosed. No additional application
source changes, commit, merge, push or RDR-05 work. **STOP RDR-04**.

## RDR-05 pre-implementation contract / change plan — 2026-11-19

Base24930c390af57509aa566862de41034908ebfb3d, branch feat/rdr-05-journey-radar-hud.
Authorized04 local checkpoint exact9 files, hash-identical to accepted source
manifest, no secret-pattern finding, prior final regression/native evidence read.
Source discovery: JourneyWorkspace owns persistent portal host; LiveMapPage stays
mounted across Full/Mini/PiP and TripMap already has ResizeObserver. Journey QA
entry installs synthetic sign/GPS adapters and mounts actual App. Use this entry
for integration; no new HTML/App/map, no LiveMapPage change. Existing source/sign
behavior and tests protected; no changes to three Core implementations or policy.

Final allowlist (all other repository paths protected):

| File | Existing responsibility / proposed minimum | Risk / required tests |
|---|---|---|
| apps/web/src/components/journey/JourneyWorkspace.tsx | Portal/PiP owner: add stable sibling HUD slot only | Layout, canvas identity, Full/Mini/PiP, focus/lifecycle regression |
| apps/web/src/components/journey/JourneyRadarHud.tsx | NEW presentation, source context/guard and pure view projection in same file | Unknown/stale/missing/current data, default unavailable, no Core/API/audio execution |
| apps/web/src/components/journey/JourneyRadarHud.spec.tsx | NEW SSR presentation +real04 pipeline/gate tests with existing node Vitest/ReactDOMServer | No extra test dependency, no mocked Core assertions |
| apps/web/src/qa/journeySafetyPreview.tsx | Existing sign/GPS QA: explicit opt-in source provider and connect04 snapshot | Disable/end/logout/unmount/activation isolation; keep sign controls/publish/voice behavior |
| apps/web/src/qa/RadarSimulatorPanel.tsx | Existing04 state owner: optional snapshot callback; remove redundant createSimulation used only to choose entity | One actual state owner/clock/Core evaluation pipeline; old37 E2E +78 integrations |
| apps/web/e2e/radar-journey-hud.fixture.spec.ts | NEW reviewed local fixture UI suites | Same ticks/Core output, layout/a11y/Full/Mini/PiP/focus, lifecycle/sign1km/audio/network probes |
| apps/web/playwright.fixture.config.ts | Add exactly one suite, keep default config/isolation | Original151 +new suite, no retry/skip |
| docs/web/RADAR_BASELINE_VERIFICATION.md | Append05 contract/evidence/report | Preserve prior bytes/history |
| NovaWay_COMPLETE_MICRO_STEP_PLAN.md | Append05 row/evidence | Preserve prior bytes/history |

RDR05 source gate requires exact journey-safety.html QA entry, http loopback,
isolated API5319/fake HERE key/local-navigation true and explicit owner/test opt-in
via provider. Query parameters/localStorage alone cannot supply source. Normal
App has no provider and defaults RADAR_SOURCE_UNAVAILABLE with no active HUD.
This is QA isolation, not authentication or a production data-source approval.

RDR04 Simulator remains the ONLY simulation state owner. Optional callback sends
the same immutable state reference (no recomputation) to QA presentation context;
cursor/run/revision checks reject mixed/out-of-order data. Activation IDs reject
late callbacks from disabled runs. Reset/new run may legitimately lower clock;
pause holds current measured synthetic snapshot. No wall-clock substitution.
One existing timer, cleanup on disable/unmount; no second clock/engine/queue.
App element identity remains stable while source context updates. Trip-bound slot
invalidates source on end/session unmount; Full/Mini route changes keep same run.
No automatic reactivation. Candidate ACK stays labelled simulated, never audio.

HUD is text/presentation only. Source and all Core timestamps/run identity must
match. Stale/invalid snapshots show unavailable/degraded with no old confirmed
Emergency/distance/TTC. Use current Encounter activeAlerts and confirmation,
current Collision TTC status/value, no distance/FOV/TTC/threshold math in React.
UNKNOWN remains UNKNOWN. Priority is visual only; no new alert dispatch or voice.
No aria-live tick spam, auto-focus, notifications, API/network/GPS or persistence.

Full layout: gated HUD occupies a separate200px bottom dock; QA-only scoped CSS
shrinks existing immersive viewport, preserving canvas component/controls rather
than overlaying them. Mini:64px text summary dock, same snapshot, no debug tables.
PiP: HUD not rendered at existing360x280 footprint; existing canvas/control/PiP
focus lifecycle unchanged. Cone stays in04 QA panel; no map cone layer or extra
map instance. Short windows use bounded HUD scrolling; no hidden action overlay.

Tests before acceptance: SSR real04 model integration/quality/stale/reset/source
gates; Browser actual Journey+HUD and old151, Web1027+new/Backend357; lint/TS/build.
Native @oai/sky on monitor2 with new Journey HUD (not old Simulator-only), keyboard
and CSS320/390/1280, Full/Mini/PiP, sign1km, pause/reset/replay/source-off/live.
Closed-proxy NetLog/request/socket/audio/GPS/canvas probes. Measure Core/wrapper,
view projection, React and browser layout/paint where available separately for
10/100/500/1000 entities; no extra evaluation per HUD render or60FPS claim.
External evidence folder rdr05-20261119, no paid API/real database/profile.

Rollback only exact reviewed05 patches/new paths, never reset/clean/stash or
overwriting owner work. No05 commit/push/merge, no06/Voice/live work. If additional
file is needed, STOP/report/request expanded allowlist before editing it.

05 test discovery finding: existing vitest.config.ts includes only .test/.spec.ts,
not the owner-approved .spec.tsx HUD component test. Do not change configuration
or rename outside allowlist. Run this test and combined regression with installed
Vitest Node API using an external runner and explicit in-memory include override
for ts/tsx; retain normal root test gate separately. Report actual counts from
each execution, not duplicate totals or an undiscovered test as PASS.

05 native verification caught an embedding defect after initial174 Browser PASS:
the existing04 desktop .rq-grid has a fixed320px column, wider than the Journey
QA controller's inner width. Horizontal scrolling clipped its controls. Preserve
that first native capture as a failed layout check. A new Browser assertion
reproduced the overflow before correction (overflow-repro). Fix only embedded
layout via scoped CSS inside approved journeySafetyPreview.tsx; standalone04 CSS
and component controls unchanged. The explicit result table retains its labelled
horizontal scroll region. Intrinsic table width also required min-width:0 on
the new grid-item wrapper; first CSS-only attempt still failed894px/320px.
Corrected wrapper passes the strict existing assertion. New overflow regression
at320/390/1280 increases suite to26 / total177.
Rerun all gates and native verification after this fix; initial174 is historical,
not final acceptance. No assertion or Core policy relaxed.

05 preservation review found a selected-marker detail: removing the redundant
createSimulation call left the selected-ID sentinel empty after reset/scenario.
Fields correctly used the first current entity but the SVG selection ring still
checked the old sentinel. Use the already derived chosen entity for the ring;
no computation/state owner added. Add assertions for selection after scenario
and reset at all three widths. Stop the in-progress second full Browser run before
this source change (97 cases reached; interrupted, not acceptance). Preserve
its evidence, then rerun all gates on final sources in full-fixture-v3.

## RDR-06B pre-implementation contract — 2026-11-19

Owner BEGIN RDR06B directive authorizes this controlled implementation. Base
b390cc01356588f54eaf49d6d78905560d61eb2b (accepted05 checkpoint), branch
feat/rdr-06b-radar-voice-integration.06A read-only audit/14-case evidence retained
outside repo in rdr06a-20261119. No claim all06A gates passed. Correct baseline:
1064 Web already includes37 HUD; normal Vitest previously discovered only1027.

### Exact file allowlist before code

| File | Current responsibility | Exact proposed change | Risk | Required tests |
|---|---|---|---|---|
| apps/web/src/services/journeyVoice.ts | Single TTS arbiter/port | Add QA Radar kinds in approved order, reasoned/key-specific cancellation, optional event observer, guarded Radar start, exclusive welcome hold; preserve legacy API/replay/cooldown behavior | HIGH | old11+35, priority/hold/cancel/callback boundaries |
| apps/web/src/services/journeyVoice.spec.ts | Arbiter tests | Add regression without deleting/changing old expectations | MEDIUM | all old/new tests |
| apps/web/src/services/radarVoice.ts | NEW | Candidate transport adapter, explicit simulation/wall-clock mapping, identity/timer/ACK fences; use same Arbiter and existing QA guard | HIGH | real-Core candidate + controlled port integration |
| apps/web/src/services/radarVoice.spec.ts | NEW | Quality/expiry/priority/mute/late callbacks/reset/clock integration using real Core snapshots | MEDIUM | targeted+full Web |
| apps/web/src/services/useJourneyVoice.ts | Existing Journey Voice lifetime | Own adapter alongside same Arbiter; bind QA context, cancellation, event/welcome bridge; preserve old preferences and sign/nav logic | HIGH | existing Voice/browser +new lifecycle |
| apps/web/src/pages/LiveMapPage.tsx | Journey presentation/start greeting | Only acquire/release QA-only shared voice-lane hold around existing welcome promise; no WAV implementation/GPS/navigation/lifecycle change | HIGH | welcome overlap/callback release +old Journey |
| apps/web/src/components/journey/JourneyRadarHud.tsx | QA context/presentation/guard | Optional transport bridge/receipt metadata on context; presentation and guard unchanged | MEDIUM |37 HUD +old26 E2E |
| apps/web/src/qa/journeySafetyPreview.tsx | QA provider | Explicit default-off Voice opt-in, bounded event monitor, existing welcome QA trigger and callback controls only when controlled fixture exists, bridge ACK/hold to existing owner | HIGH | source gate/audio/keyboard/native |
| apps/web/src/qa/RadarSimulatorPanel.tsx | Sole simulation owner | Optional ACK dispatcher registration with run fence; no extra clock or Core evaluation | MEDIUM |old04/05 +ACK tests |
| apps/web/e2e/navigation-fixture.ts | Existing fake API/GPS/Speech | Optional held Speech/start/end/fail/late callback controls and correct end response; defaults unchanged | HIGH |old navigation/sign suites +new |
| apps/web/e2e/radar-voice.fixture.spec.ts | NEW | Safe real Journey/adapter/browser scenarios, callback/network audit | MEDIUM | no retry/skip, native same fixture |
| apps/web/playwright.fixture.config.ts | Isolated allowlist config | Add only Radar Voice suite | LOW | full177+new, no external wire sends |
| apps/web/vitest.config.ts | Node test discovery | Include ts/tsx tests under src only, keep node/alias/e2e exclusion | LOW | default discovery37 HUD/full actual totals |
| .github/workflows/ci.yml | CI | Add isolated fixture job with explicit config/artifact directory/browser verification; existing jobs unchanged | MEDIUM | local config/gates; remote CI NOT_VERIFIED until actual run |
| docs/web/RADAR_BASELINE_VERIFICATION.md | Evidence/history | Append contract/results only | LOW | diff review |
| NovaWay_COMPLETE_MICRO_STEP_PLAN.md | Micro-step history | Append06B row/results only | LOW | diff review |

No other file may change. Rollback: exact reviewed06B patches/new files only,
never reset/clean/stash, never overwrite owner edits. Evidence outside repository.

### Transport policy and clock boundaries

Approved QA order: Radar Emergency > Terrain > Sign urgent > Sign > Radar Hazard
> Navigation > Test. Legacy relative order and only-Navigation replay retained.
No Terrain/Sign auto-replay after interruption; Sign45s semantics unchanged.
Adapter does not recalculate geometry/risk/encounters or create a new anti-spam
FSM. It retains bounded dispatch tokens only for delivery lifecycle. Core remains
owner of encounters/candidates; select first current Core candidate per kind,
without inventing relative hazard scores. Emergency is separate kind/identity.

No automatic Core accepted/delivered ACK merely for enqueue. Adapter records
ACCEPTED/PENDING/STARTED separately. DELIVERED=COMPLETED only after observed
onStart, matching trip/activation/run/episode/candidate, current source/quality,
and both deadlines still valid. Cancellation/error/mute/old callback never
becomes delivered. ACKs serialized individually via existing simulator reducer.

Emergency phase must remain ACTIVE/confirmed with current alert evidence. Cancel
active and pending on loss/resolution/reset/mute/trip/session/unmount. Candidate
TTL2s and episode validity1s unchanged. Bind candidate's remaining simulation TTL
to a fixed wall deadline at first admission; episode wall deadline may follow
new confirmed snapshots. Receiving same simulation time/ACK/render never renews
freshness. Source records receipt time before opt-in; an old paused snapshot
cannot become fresh merely by enabling Voice. Manual snapshots are eligible only
within their bounded remaining wall validity; pause does not freeze speech TTL.
Callbacks and scheduled expiry use injected transport clock in controlled QA;
Core never reads wall time. Real speech longer than these TTLs may be interrupted,
not falsely delivered. No policy extension to accommodate a long phrase.

Welcome policy in QA Voice scope: existing WAV occupies an exclusive hold on the
same arbiter before playback begins; no TTS starts until release. Already active
TTS is cancelled (only Navigation eligible for existing valid replay). Pending
jobs retain existing expiry; Emergency never bypasses WAV hold or safety mute.
Normal/live behavior does not gain Radar or change welcome/Voice policy. LiveMap
only wraps the existing WAV promise with a QA-gated hold; journeyAudio.ts remains
protected. QA can exercise the same existing WAV helper with this same hold.

No Radar TTS unless exact loopback journey-safety entry/environment/provider plus
Radar synthetic source and separate Voice opt-in are enabled. Safety mute applies
to both Radar kinds. No normal-App provider, no query/localStorage fallback.

Controlled fixture separates TTS command/onStart/onEnd/error/late callbacks; native
recordings label any paused test clock. No simulated ACK is speaker evidence.
Audio output stays AUDIO_OUTPUT_NOT_VERIFIED unless independently measured.

06B pre-code refinement: prepareJourneyAudio.play() resolves after source.start(),
not source.onended. Therefore QA Voice uses the existing playJourneyWelcome
HTMLAudio fallback (already waits ended/error/abort) while holding the shared
lane. Normal/live retains its original prepared AudioContext path. No change to
journeyAudio.ts, WAV asset, permissions or engine implementation. Same helper is
used by the explicit QA welcome control. This avoids assuming promise resolution
is playback completion and stays inside LiveMapPage/QA integration allowlist.

06B integration refinements before final gates: automatic Voice ACK dispatch uses
the existing reducer but preserves the current running flag (manual ACK behavior
unchanged). QA welcome hold can be acquired before a trip/arbiter or Radar opt-in,
then transferred to the same arbiter when it mounts; late opt-in cannot overlap
an already-playing welcome. No normal/live audio change. Replay explicitly disables
QA Voice and cancels transport, including delayed callbacks; Reset/new opt-in is
required for a new audio trial. Core replay state/clock remain unchanged.

06B pre-acceptance repro: replay-before isolated E2E failed (revision4 recorded,
revision3 replayed) because restoring running via object spread was not an action.
Fixed only the new bridge: reducer ACK followed by existing recorded start action
when auto-drive was active. The same strict assertion passes in replay-after;
three Core services and radarSimulator.ts unchanged. Native/automated final gates
must use this corrected source. Default-off HUD/standalone wording is retained;
Voice-connected presentation now distinguishes consumer ACK/Speech completion from
unverified speaker output, without doing audio work in render.

## RDR-06B-F1 — approved QA overlay correction (2026-11-19)

Requirement F1-INFO: collapsed QA must not intercept Trip Info or mute controls.
Base b390cc01356588f54eaf49d6d78905560d61eb2b; isolated branch
`fix/rdr-06b-f1-qa-overlay`. All sixteen existing RDR-06B changes are preserved;
no checkpoint, staging, commit, push, merge, dependency or production change.

| Exact file | Existing responsibility | F1 change | Risk / protecting tests |
|---|---|---|---|
| apps/web/src/qa/journeySafetyPreview.tsx | Guarded QA controls overlay | Local closed-details positioning and compact, labelled toggle only | Other controls intercepted / bounding rectangles and center hit-tests, keyboard, Full/Mini/PiP |
| apps/web/e2e/radar-voice.fixture.spec.ts | Isolated Voice fixture regression | Append Info/mute/QA accessibility and mode checks | Preserve all old assertions and network isolation |
| docs/web/RADAR_BASELINE_VERIFICATION.md | Evidence and scope | Append F1 contract/results | Historical sections retained |
| NovaWay_COMPLETE_MICRO_STEP_PLAN.md | Micro-step gates | Append F1 row/results | No earlier plan changes |

Before correction, measured browser viewport317x792 and320x800 (DPR1, scale1)
both have Info `(64,12,44,44)` and QA summary y9..41; overlap44x29px.
`elementFromPoint(86,34)` returns QA summary, not Info. Actual raw center click
opens QA while Info stays closed. At390x844 and1280x800 Info center is clear.
Cause: long QA summary inside fixed right8/top8 z100 details, above Info z20.
Evidence: external `rdr06b-f1-20261119/before/measurements.json` and per-width PNGs/
traces. Proposed local correction keeps expanded panel unchanged and uses a
compact closed toggle at the right edge, vertically centered. No Journey layout,
Voice or business logic change. A visible focus outline and full accessible name
must remain. Validate navigation/map/control hit areas, not only Info.

Acceptance: targeted tests first demonstrate the old defect, then pass after fix;
actual317x792,320x800,390x844,1280x800 measured; Info center clicks, mute round trips,
QA open/close, Tab/Shift+Tab/Enter/Space, focus visibility and Full/Mini/PiP tested.
Run all existing201 browser + new cases,1132 Web,357 Backend, lint, TS, build;
Computer Use is a separate mandatory gate. No fabricated PASS. Rollback only the
F1-added hunks in these four files, preserving the recorded RDR-06B source hashes.
Expected evidence: source-before/after hashes, test JSON/logs, traces/screenshots,
DOM geometry/hit tests, native interaction logs and network classification outside
the repository. F1 does not close the remaining RDR-06B acceptance gates.


# RDR-06B-F1 QA OVERLAY FIX REPORT

Ngày chốt: 2026-11-20 (Asia/Saigon). Phạm vi nghiệm thu: Chrome QA synthetic.

## 1. Repository Snapshot

Worktree: C:/Users/LENOVO/.codex/worktrees/here-web-map/NovaWay.
Branch trước: feat/rdr-06b-radar-voice-integration; branch F1:
fix/rdr-06b-f1-qa-overlay, tạo an toàn tại cùng HEAD
b390cc01356588f54eaf49d6d78905560d61eb2b. Không checkout D, commit, push hoặc merge.
Trước/sau đều 16 file có thay đổi so với HEAD: 13 modified, 3 untracked; không
staged. Tổng952 tracked +3untracked=955 file được hash. F1 chỉ đổi tiếp4file
trong16file này; không thêm/xóa file tracked/untracked. Build có thể tạo artifacts ignored theo cấu hình hiện có (dist, version.json, TypeScript/Vite cache). [Snapshot trước](C:/Users/LENOVO/.codex/visualizations/2026/08/24/01a031d9-b820-73c3-95d4-66206a4bf38a/rdr06b-f1-20261119/source-before.json);
[Snapshot đúng phiên đã kiểm thử](C:/Users/LENOVO/.codex/visualizations/2026/08/24/01a031d9-b820-73c3-95d4-66206a4bf38a/rdr06b-f1-20261119/source-ui.json);
[Kiểm tra bảo toàn cuối](C:/Users/LENOVO/.codex/visualizations/2026/08/24/01a031d9-b820-73c3-95d4-66206a4bf38a/rdr06b-f1-20261119/preservation-after.json).

## 2. Original Defect

QA thu gọn che Info tại317x792 và320x800. Click tâm Info mở QA thay vì Trip Info,
không truy cập được mute theo thao tác dự kiến. Tái hiện trước sửa bằng raw pointer
click + DOM hit-test ở cả hai viewport thực; kết quả mới:2FAIL/2PASS ở regression4case.
Không gọi một screenshot tĩnh là Computer Use. Bằng chứng Native cũ trong closure
và trước-sửa mới được phân biệt. [Đo trước sửa](C:/Users/LENOVO/.codex/visualizations/2026/08/24/01a031d9-b820-73c3-95d4-66206a4bf38a/rdr06b-f1-20261119/before/measurements.json);
[Kết quả regression trước sửa](C:/Users/LENOVO/.codex/visualizations/2026/08/24/01a031d9-b820-73c3-95d4-66206a4bf38a/rdr06b-f1-20261119/target-before/results.json).

## 3. Root Cause

journeySafetyPreview.tsx: QA details fixed right8/top8/z100, summary dài271.75px.
Info trong LiveMapPage córect(64,12,44,44), stacking z20; pointer-events đều auto.
Ở317/320, summary chồng Info44x29px; elementFromPoint(86,34) trả QA summary.
Không phải lỗi Voice, Navigation hoặc Info business logic. Không sửa LiveMapPage.
Đã xem position, z-index, transform, hit target, stacking và DPR/zoom; phép đo
trước sửa DPR1/scale1. [Before/after geometry](C:/Users/LENOVO/.codex/visualizations/2026/08/24/01a031d9-b820-73c3-95d4-66206a4bf38a/rdr06b-f1-20261119/layout-before-after.json).

## 4. Exact Files Changed

| File | Chỉ thay đổi thuộc F1 |
|---|---|
| apps/web/src/qa/journeySafetyPreview.tsx | CSS cục bộ cho closed details, nhãn QA ngắn, giữ tên truy cập đầy đủ và focus outline |
| apps/web/e2e/radar-voice.fixture.spec.ts | Thêm4case Info/mute/hit-test/keyboard/modes; giữ nguyên toàn bộ test cũ |
| docs/web/RADAR_BASELINE_VERIFICATION.md | Bổ sung contract, kế hoạch và báo cáo F1 |
| NovaWay_COMPLETE_MICRO_STEP_PLAN.md | Bổ sung micro-step và kết quả F1 |

## 5. Implementation Details

Chỉ closed QA chuyển sang cạnh phải, top50%, translateY(-50%), width32px.
Summary thực30x44px trong khung32x46px, hiện QA và giữ aria-label đầy đủ.
Panel khi mở giữ nguyên layout, scroll, nội dung và hành vi. Pointer-events và
z-index không bị vô hiệu hóa. Có outline cyan khi focus-visible. Không thêm
state, effect, timer, dependency hoặc thay đổi Journey. Không di chuyển nút Info.

## 6. Before/After Layout Evidence

| Viewport thực | QA closed sau sửa (x,y,w,h) | Giao với Info sau sửa | Hit tại tâm Info |
|---|---|---|---|
| 317x792 | 285,373,32,46 | 0px² | Info |
| 320x800 | 288,377,32,46 | 0px² | Info |
| 390x844 | 358,399,32,46 | 0px² | Info |
| 1280x800 | 1248,377,32,46 | 0px² | Info |

Info giữ nguyên(64,12,44,44). Trước sửa317/320 có vùng giao44x29px; sau sửa0.
Raw center click mở Info và QA vẫn đóng. Không có center hit của các điều khiển
Journey/map đang hiển thị bị QA chặn trong4case. [Ảnh trước317](C:/Users/LENOVO/.codex/visualizations/2026/08/24/01a031d9-b820-73c3-95d4-66206a4bf38a/rdr06b-f1-20261119/before/317-collapsed.png);
[Ảnh sau317](C:/Users/LENOVO/.codex/visualizations/2026/08/24/01a031d9-b820-73c3-95d4-66206a4bf38a/rdr06b-f1-20261119/native/317-collapsed.png);
[Ảnh sau320](C:/Users/LENOVO/.codex/visualizations/2026/08/24/01a031d9-b820-73c3-95d4-66206a4bf38a/rdr06b-f1-20261119/native/320-collapsed.png);
[Ảnh sau390](C:/Users/LENOVO/.codex/visualizations/2026/08/24/01a031d9-b820-73c3-95d4-66206a4bf38a/rdr06b-f1-20261119/native/390-collapsed.png);
[Ảnh sau1280](C:/Users/LENOVO/.codex/visualizations/2026/08/24/01a031d9-b820-73c3-95d4-66206a4bf38a/rdr06b-f1-20261119/native-resume/1280-collapsed.png).

## 7. Viewport Verification

| Thiết lập | Automated actual | Computer Use actual | Kết quả |
|---|---|---|---|
|317x792|317x792|317x792|PASS|
|320x800|320x800|320x800|PASS|
|390x844|390x844|390x844|PASS|
|1280x800|1280x800|1280x800|PASS|

Không gộp các frame chuyển tiếp317x798/320x792/390x800/1280x844 vào bảng đạt.
Native Device Toolbar dùng DPR2/visualViewport scale1; lần xác nhận317 cuối dùng
context317x792/DPR1 ngay từ setup. Cả hai đều đo innerWidth/innerHeight thực.
Ảnh Chrome Fit-to-window có thể bị thu nhỏ về kích thước vật lý; không nhầm với
CSS viewport. [Native index chỉ chọn đúng kích thước](C:/Users/LENOVO/.codex/visualizations/2026/08/24/01a031d9-b820-73c3-95d4-66206a4bf38a/rdr06b-f1-20261119/native-evidence-index.json).

## 8. Info/Mute Regression Results

F1-INFO-317,320,390,1280: PASS automated và COMPUTER_USE_VERIFIED.
Mỗi viewport đã click tâm Info, thấy Trip Info mở trong khi QA đóng; Navigation
và Safety aria-pressed được quan sát cả true/false. Có bật/tắt bằng chuột và bàn
phím. Ở317, một lượt bấm nhanh không lưu đủ trạng thái trung gian nên kiểm lại
riêng, giữ từng trạng thái và lưu ảnh/DOM; không dùng lượt thiếu bằng chứng để
kết luận. [317 Navigation bật](C:/Users/LENOVO/.codex/visualizations/2026/08/24/01a031d9-b820-73c3-95d4-66206a4bf38a/rdr06b-f1-20261119/native-final/317-navigation-on.png);
[317 Navigation tắt](C:/Users/LENOVO/.codex/visualizations/2026/08/24/01a031d9-b820-73c3-95d4-66206a4bf38a/rdr06b-f1-20261119/native-final/317-navigation-off.png);
[320 Safety tắt](C:/Users/LENOVO/.codex/visualizations/2026/08/24/01a031d9-b820-73c3-95d4-66206a4bf38a/rdr06b-f1-20261119/native/320-info-safety-muted.png);
[390 Safety tắt](C:/Users/LENOVO/.codex/visualizations/2026/08/24/01a031d9-b820-73c3-95d4-66206a4bf38a/rdr06b-f1-20261119/native/390-info-safety-muted.png);
[1280 Safety tắt đã xác nhận](C:/Users/LENOVO/.codex/visualizations/2026/08/24/01a031d9-b820-73c3-95d4-66206a4bf38a/rdr06b-f1-20261119/native-resume/1280-safety-off-confirmed.png).

## 9. QA Toolbar Regression

PASS: mở/thu gọn bằng chính QA trigger, Space/Enter và tiếp tục Tab. Đã kiểm ở
Full và Mini. QA vẫn hoạt động, không dùng pointer-events:none để che lỗi.
Regression kiểm cả vùng hit của Menu/Info/map controls/end-trip/HUD hiện có.
Các điều khiển Journey không bị QA collapsed chặn trong các trạng thái đã kiểm.
Panel debug khi mở vẫn là overlay có chủ đích; F1 không viết lại panel mở.

## 10. Keyboard Accessibility

PASS trong4viewport: Tab, Shift+Tab, Enter, Space, focus-visible/outline solid,
Info mở/đóng và mute nhận bàn phím. Tab thoát QA, Shift+Tab quay lại đúng nút;
không thấy keyboard trap trong các luồng này. Không chuyển focus do sửa CSS.
[Focus Safety317](C:/Users/LENOVO/.codex/visualizations/2026/08/24/01a031d9-b820-73c3-95d4-66206a4bf38a/rdr06b-f1-20261119/native/317-info-safety-muted.png);
[Focus QA390](C:/Users/LENOVO/.codex/visualizations/2026/08/24/01a031d9-b820-73c3-95d4-66206a4bf38a/rdr06b-f1-20261119/native-resume/390-qa-keyboard-focus.png);
[Focus Safety1280](C:/Users/LENOVO/.codex/visualizations/2026/08/24/01a031d9-b820-73c3-95d4-66206a4bf38a/rdr06b-f1-20261119/native-resume/1280-safety-on-keyboard.png).
Đây không phải chứng nhận toàn bộ WCAG hoặc kiểm thử screen reader.

## 11. Full/Mini/PiP Verification

Automated: cả4case mới kiểm Full→Mini→PiP→Mini→Full, focus PiP→Tab tới Expand,
canvas giữ cùng identity. Các test RDR01D cũ cũng chạy trong205suite.
Computer Use tại parent viewport1280x800: Tab từ QA tới PiP, Enter mở native;
đóng bằng nút Chrome Close rồi mở lại bằng Enter, đóng bằng Alt+F4. Hai lần đều
trả focus về PiP, focus-visible true/outline solid; Tab tiếp tới Expand; Enter
trở lại Full, canvas cũ trở lại cùng identity và HUD vẫn t100000.
Native PiP đo thực1228x657, không gọi là360x280 chỉ vì requestWindow yêu cầu thế.
Khi host được chuyển sang document PiP, parent query không tìm thấy canvas là
bình thường; so identity sau khi trả về. Run native đầu lấy baseline canvas quá
sớm nên không dùng field sameCanvas của run đó để kết luận; run resume đã chờ
canvas trước khi ghi baseline. [Native PiP](C:/Users/LENOVO/.codex/visualizations/2026/08/24/01a031d9-b820-73c3-95d4-66206a4bf38a/rdr06b-f1-20261119/native-resume/pip-native.png);
[Nút native close trả focus](C:/Users/LENOVO/.codex/visualizations/2026/08/24/01a031d9-b820-73c3-95d4-66206a4bf38a/rdr06b-f1-20261119/native-resume/native-pip-close-focus.json);
[Alt+F4 trả focus](C:/Users/LENOVO/.codex/visualizations/2026/08/24/01a031d9-b820-73c3-95d4-66206a4bf38a/rdr06b-f1-20261119/native-resume/pip-keyboard-close-focus.json);
[Tab tới Expand](C:/Users/LENOVO/.codex/visualizations/2026/08/24/01a031d9-b820-73c3-95d4-66206a4bf38a/rdr06b-f1-20261119/native-resume/pip-close-tab-expand.json);
[Full sau PiP](C:/Users/LENOVO/.codex/visualizations/2026/08/24/01a031d9-b820-73c3-95d4-66206a4bf38a/rdr06b-f1-20261119/native-resume/full-after-pip.json).

## 12. Automated Test Results

Môi trường thực: Node24.17.0, pnpm11.14.0, Playwright1.61.1,
Chrome157.0.8103.79; Vite8.1.5, Vitest4.1.10. Không cài hoặc cập nhật dependency.

| Gate / command thực chạy | Actual | Status | Evidence |
|---|---|---|---|
| pnpm exec playwright test --config=playwright.fixture.config.ts radar-voice.fixture.spec.ts --grep 'F1 Info' (trước sửa) |2FAIL/2PASS,317/320 đúng lỗi|FAIL expected repro|[JSON](C:/Users/LENOVO/.codex/visualizations/2026/08/24/01a031d9-b820-73c3-95d4-66206a4bf38a/rdr06b-f1-20261119/target-before/results.json)|
| cùng lệnh targeted sau sửa, thêm modes |4/4|PASS|[JSON](C:/Users/LENOVO/.codex/visualizations/2026/08/24/01a031d9-b820-73c3-95d4-66206a4bf38a/rdr06b-f1-20261119/target-final/results.json)|
| pnpm exec playwright test --config=playwright.fixture.config.ts |205/205,0retry/skip/flaky;392.08s|PASS|[JSON](C:/Users/LENOVO/.codex/visualizations/2026/08/24/01a031d9-b820-73c3-95d4-66206a4bf38a/rdr06b-f1-20261119/full-fixture/results.json)|
| pnpm -r --workspace-concurrency=1 --if-present test --maxWorkers=2 |Backend357/357,Web1132/1132|PASS|[Log](C:/Users/LENOVO/.codex/visualizations/2026/08/24/01a031d9-b820-73c3-95d4-66206a4bf38a/rdr06b-f1-20261119/unit.log)|
| npm run lint |0error,6warning cũ|PASS|[Log](C:/Users/LENOVO/.codex/visualizations/2026/08/24/01a031d9-b820-73c3-95d4-66206a4bf38a/rdr06b-f1-20261119/lint.log)|
| pnpm exec tsc -b --pretty false (apps/web) |exit0|PASS|[Log](C:/Users/LENOVO/.codex/visualizations/2026/08/24/01a031d9-b820-73c3-95d4-66206a4bf38a/rdr06b-f1-20261119/typescript.log)|
| npm run build (root) |shared-types/backend/web thành công|PASS|[Log](C:/Users/LENOVO/.codex/visualizations/2026/08/24/01a031d9-b820-73c3-95d4-66206a4bf38a/rdr06b-f1-20261119/build.log)|

Browser breakdown, tất cả PASS:

| Suite | Đã chạy |
|---|---|
|destination-navigation.fixture.spec.ts|19|
|device-motion.fixture.spec.ts|14|
|journey-guidance-hud.fixture.spec.ts|9|
|journey-sign-integration.fixture.spec.ts|15|
|radar-journey-hud.fixture.spec.ts|26|
|radar-simulator.fixture.spec.ts|37|
|radar-voice.fixture.spec.ts|28|
|road-safety-import.spec.ts|6|
|road-safety-preview.spec.ts|12|
|traffic-sign-voice.spec.ts|6|
|trip-gps.fixture.spec.ts|33|

Số Browser tăng201→205 do4case F1. Web/Backend không đổi. Không xóa/skip test,
không retry, không nới assertion cũ, không sửa config mặc định hoặc fixture.

## 13. Computer Use Results

Thao tác thực tế bằng cua_repl ở lượt19/11 và official node_repl+@oai/sky ở lượt
20/11 sau khi tool được cập nhật. Mỗi lượt chọn cửa sổ/QA origin mới; không dùng
cửa sổ Chrome cá nhân. Window QA khởi tạo ở screenX80/screenY-1050 (monitor2 trên).
Source hash không đổi giữa các lượt. Native gồm44+50+8frame
DOM/event observations, ảnh screenshot native và2trace hoàn tất ở resume/final.
Các frame không tương đương số test, không công bố102test PASS.

| Test ID | Thao tác / Expected | Actual | Status |
|---|---|---|---|
|CU-F1-INFO-317/320/390/1280|click tâm Info, QA không mở nhầm|Info mở/QA đóng, hitInfo true|PASS|
|CU-F1-MUTE-317/320/390/1280|mute/unmute riêng Navigation/Safety|true/false quan sát được, không đổi policy|PASS UI/state|
|CU-F1-KEYBOARD|Tab/ShiftTab/Enter/Space, focus rõ, không trap|focus đúng trong log/ảnh; thoát QA được|PASS|
|CU-F1-QA|mở/thu gọn bằng QA trigger tại Full/Mini|QA vẫn sử dụng được|PASS|
|CU-F1-PIP-CLOSE|native Close trả về opener|PiP opener focused, sau đó Tab tới Expand|PASS|
|CU-F1-PIP-KEY|Alt+F4 đóng riêng PiP, tiếp tục bàn phím|focus trả về, Enter mở Full, cùng canvas|PASS|

Một số accessibility-index clicks bị lệch ở Chrome Fit-to-window; đã quan sát
misfire (mở Test/combobox), đóng combobox và kiểm lại bằng tọa độ screenshot mới.
Ảnh1280-info-safety-muted.png là attempt chưa đúng, KHÔNG là bằng chứng Safety
mute PASS; dùng1280-safety-off-confirmed.png và DOM record thay thế. Speech fixture
được giữ, không có bằng chứng âm thanh loa. [Index Expected/Actual + snapshots](C:/Users/LENOVO/.codex/visualizations/2026/08/24/01a031d9-b820-73c3-95d4-66206a4bf38a/rdr06b-f1-20261119/native-evidence-index.json);
[Trace resume](C:/Users/LENOVO/.codex/visualizations/2026/08/24/01a031d9-b820-73c3-95d4-66206a4bf38a/rdr06b-f1-20261119/native-resume/trace.zip); [Trace xác nhận317](C:/Users/LENOVO/.codex/visualizations/2026/08/24/01a031d9-b820-73c3-95d4-66206a4bf38a/rdr06b-f1-20261119/native-final/trace.zip).

## 14. Network Audit

Fixture isolation giữ nguyên: fakeAPI5319/api, fixture HERE key, local-navigation
true; loopback QA5197; HERE/API được mock; closed proxy127.0.0.1:9 chỉ bypass5197.
Không mở production account, backend, WebSocket hoặc database. Không nới QA guard.
Finalized automated NetLog: 21790HTTP gửi, tất cả Host127.0.0.1:5197;
TCP chỉ5197 hoặc proxy9;0UDP_BYTES_SENT. Có101failed background UDP connect records,
không tuyên bố browser không thử kết nối. [Wire audit](C:/Users/LENOVO/.codex/visualizations/2026/08/24/01a031d9-b820-73c3-95d4-66206a4bf38a/rdr06b-f1-20261119/full-fixture-wire-audit.json).
205traces:24875resource records,0page errors; HERE2319/2319 fulfilled; API757records,
728fulfilled, các pending/cancelled requests không bị diễn giải thành200 thành công.
12HTTP negatives cố ý từ tests routes422/429/503, nguồn unavailable503,end-trip500.
13console resource errors=12negative+1local favicon404. NetLog xác nhận
GET /favicon.ico, HostQA5197, Referer traffic-sign-voice.html; ngoài scope F1, không sửa.
[Trace audit](C:/Users/LENOVO/.codex/visualizations/2026/08/24/01a031d9-b820-73c3-95d4-66206a4bf38a/rdr06b-f1-20261119/full-fixture-trace-audit.json);[Favicon evidence](C:/Users/LENOVO/.codex/visualizations/2026/08/24/01a031d9-b820-73c3-95d4-66206a4bf38a/rdr06b-f1-20261119/favicon-wire-evidence.json).

Native resume+final:288resources, HERE2/2 và API6/6 fulfilled,0unexpected origins,
0HTTP errors; cả3native runs0page errors/0request failures, chỉ warning MapLibre style
loading. Không gọi HERE trả phí hoặc database qua các request này. Native browser-wide
wire/telemetry vẫn NOT_VERIFIED: Chrome review còn mở, NetLog resume rỗng; không
thay nó bằng NetLog automated. F1 xác nhận network ở tầng app/fixture và regression
wire độc lập; không tuyên bố nghiệm thu native wire toàn bộ RDR06B.

## 15. Source Preservation

F1 diff chỉ4file allowlist. 951file còn lại giữ nguyên SHA256. Gỡ riêng hunk F1
trong bộ nhớ tái dựng chính xác hash nội dung trước F1 ở4file; mọi thay đổi16file
RDR06B được giữ. Không staged, file mất, dependency/lockfile mới. Docs append-only.
D Swift hash vẫn79405973dba356754b29cb7f6c25e49760a0d1d7c4bb2b98aafee55b176da9a6.
Không sửa ba Radar Cores, Voice Adapter/Arbiter/hook, GPS, Navigation, Sign1km/45s,
Trip Lifecycle, Backend/API/database/shared types/Flutter/Unity. Các file Voice
vẫn modified so với HEAD do06B cũ, không phải thay đổi F1. [Audit hash cuối](C:/Users/LENOVO/.codex/visualizations/2026/08/24/01a031d9-b820-73c3-95d4-66206a4bf38a/rdr06b-f1-20261119/preservation-after.json).

## 16. Remaining Issues

Không còn failure F1 trong phạm vi đã kiểm.6lint warnings cũ: HUD15/17/34,
AuthContext19,ui/button64,QA Preview58 (only-export-components/Fast Refresh);
không phát sinh warning F1 mới. Build giữ warning chunk>500kB/plugin timing.
Favicon404 LOW được phân loại, không sửa ngoài allowlist. Basemap synthetic trắng/
trống là fixture, không nghiệm thu độ rõ bản đồ thực. Audible output:
AUDIO_OUTPUT_NOT_VERIFIED; mute PASS chỉ UI/state. Native wire toàn browser và CI
remote NOT_VERIFIED; old native trace chưa hoàn tất không dùng thay2trace mới.

## 17. F1 Acceptance Status

**PASS WITH LIMITATIONS — Chrome QA F1 scope.** Đã sửa đúng obstruction và chạy
targeted/full regression + Computer Use ở4viewport thực, Info/mute/QA/keyboard và
native PiP. Các hạn chế trên không thay thế test F1 bắt buộc; không dùng kết quả
này làm chứng nhận an toàn ngoài đường hoặc Audible/Live Radar PASS.

## 18. RDR-06B Remaining Acceptance Gates

**F1 PASS không đồng nghĩa RDR06B PASS.** Giữ trạng thái tổng RDR06B BLOCKED tới khi
chốt riêng các gate closure còn thiếu: native logout/old-session callback cleanup,
normal/source isolation, hai lượt replay đầy đủ theo matrix, native wire/telemetry
theo phạm vi nghiệm thu, và phân loạiCI remote chưa chạy. Các automated tests tương
ứng đã PASS trong205case nhưng không chuyển thành Computer Use PASS.
Physical audio chỉ được gọi VERIFIED nếu có bằng chứng riêng; hiện chưa có.
Không thực hiện các gate khác trong F1 chỉ để tăng tỷ lệ PASS. **STOP F1.**
Không RDR07, không thay đổi Voice/TTL/Core, không commit/push/merge.

Bằng chứng lưu ngoài repository ở thư mục local visualizations, không Windows Temp;
không upload. Các link phải còn trên máy này; không có cam kết lưu trữ vĩnh viễn.

## RDR-07B — Source Trust Contract & Offline Validation (owner approved 2026-11-20)

### Baseline and exact pre-implementation allowlist

RDR-07A checkpoint f3b1444f43d4d0b65605f168f79fdc607b1e675d is the clean baseline.
955 file hashes match the accepted snapshot. Branch: feat/rdr-07b-offline-source-trust.
Read the external 21-section RDR-07A audit, including all 18 failure modes. This
section records the approved offline design before implementation. Previous
micro-step entries remain historical; owner accepted 06B Chrome QA/Voice logic/UI
with AUDIO_OUTPUT_NOT_VERIFIED and REMOTE_CI_NOT_VERIFIED.

Only these four repository paths may change. The two new TypeScript files share
the contract, validation, unit and offline integration responsibilities; no helper,
provider, fixture or additional document is needed. The newer owner instruction
limits documentation to these two existing documents, so the proposed separate
RADAR_DATA_SOURCE_TRUST_CONTRACT.md is not created.

| File | Existing responsibility | Exact proposed change | Risk | Required tests |
|---|---|---|---|---|
| apps/web/src/services/radarDataSource.ts | New, no runtime consumers | Pure types and stateless offline diagnostics, explicit policy/time/history | Trust promotion, mixed clocks, ambiguous identity | Negative validation, clock boundaries, conflicts, no side effects |
| apps/web/src/services/radarDataSource.spec.ts | New, existing Vitest discovery | Unit and independent offline integration fixtures in this one suite | Perfect fixtures hiding missing data | Incomplete/malformed samples, A-H scenarios, determinism and safety negatives |
| docs/web/RADAR_BASELINE_VERIFICATION.md | Append-only evidence history | This design, coverage/results/evidence | Historical evidence confused with new runs | Exact source snapshot and actual runner results |
| NovaWay_COMPLETE_MICRO_STEP_PLAN.md | Step/branch/gate history | Append only RDR-07B scope and actual final gates | Accidental scope growth | Diff and preservation audit |

Root for all paths: C:/Users/LENOVO/.codex/worktrees/here-web-map/NovaWay.

### Architecture impact assessment

| Component | Existing contract | Proposed addition | Risk | Required tests |
|---|---|---|---|---|
| Forward Radar | scope simulation; simulation quality/source; same-sample heading/position; speedKmh | None; type-only reuse of position/entity classification | Relabeling real input | Unchanged hashes and old Radar regression |
| Collision | scope simulation, synthetic common surface, explicit motion/radius/time; speedMps | None; no import of its evaluator | Inventing velocity/geometry | Offline missing-data tests and old Collision regression |
| Encounter | simulation, synchronized evidence, run identity, finite TTL and explicit ACK | None; validator has no encounters/candidates/ACK | Second state machine or unknown becoming safe | No runtime imports/dispatch, old Encounter/Voice regression |
| Simulator / HUD / Voice | Single synthetic state owner, exact QA gate, trip/run/callback fences | None; validator result never enters their context | QA/live leak | Unchanged source/gates and full isolated Browser regression |
| DeviceMotion / Location / geometry | Existing ego-only flow; heading quality unknown/unavailable | None; no watcher, conversion or polling changes | False obstacle source or speed/unit change | Hash preservation and old GPS regression |
| Offline validator | No existing implementation | One pure validateRadarSources(input, context) function | Conflating schema, quality and approval | Explicit result dimensions and always-false safety eligibility |

### Offline contract and validation semantics

Version: rdr-07b-offline-v1. Five source types: EGO_MOTION, MAP_ATTRIBUTE,
REPORTED_INCIDENT, OBJECT_OBSERVATION, SYNTHETIC_QA. Provenance retains provider,
reference/version and origin MEASURED/MAP/REPORTED/RECORDED/SYNTHETIC. Scope is
OFFLINE/QA/LIVE, not the existing Core scope. Caller-supplied source registrations
constrain identity, origin, scope, provenance and capabilities for offline
comparison; registration is not sensor authentication or live approval.

Timestamp is an explicit {ms, clock:{domain,id}}. Domain is UNIX_MS, SIMULATION or
RECORDING; id distinguishes runs/recordings. Measurement/source and receive clocks
have separate explicit evaluation points. Never substitute receipt for measurement
or compare different clock IDs. sourceTimeKind distinguishes publication from
measurement. Per-observation time is mandatory. Freshness policy is mandatory for
quality verification, injected and labeled OFFLINE_TEST_ONLY; no live thresholds
or operational defaults. History is caller supplied (previous time/generation/
entity observations/removals), never internally maintained. Missing history cannot
prove absence of out-of-order data; diagnostic scope is limited to evidence supplied.

Named WGS84 latitude/longitude only; finite bounded coordinates and nonnegative
accuracy. Heading is nullable travel direction [0,360), with its own sample time,
quality and angular accuracy. Velocity is explicit ground ENU east/north m/s, not
radial/relative speed; unsupported frames are rejected, not transformed. Geometry
is nullable radius with provenance; no fake radius/default static motion. Confidence
has a declared value/meaning/calibration reference, or remains unknown. Fields
missing for collision analysis remain missing even for a schema-valid map feed.

Results separate structuralValidity, measurementQuality, sourceApproval and
overall status VERIFIED/DEGRADED/UNKNOWN/INVALID/STALE/UNAVAILABLE. VERIFIED means
only that supplied offline evidence meets the explicit offline test policy. It
never means field certification. sourceApproval is always NOT_APPROVED;
liveSafetyEligible, voiceEligible and emergencyEligible are literal false, and
coreAdmission is NOT_CONNECTED. No Core input is returned. Extra input metadata
cannot grant approval and is not echoed as an authority.

Missing required information yields UNKNOWN; malformed or contradictory values
INVALID; expired evidence STALE; declared unavailable/outside coverage UNAVAILABLE;
partial coverage/context can be DEGRADED. Failure precedence is INVALID >
UNAVAILABLE > STALE > UNKNOWN > DEGRADED > VERIFIED. Reasons carry category, field
path and status, with missing/invalid paths derived separately. Unknown is never
SAFE. Capabilities are constrained by source type and registration: ego sources
cannot observe objects; maps/incidents cannot supply collision motion/geometry.

Entity identity is source/generation/id, not proximity. Duplicate local IDs reject
all duplicates, not just the later item. Registrations can explicitly declare a
shared entity namespace: simultaneous observations in that namespace are checked
for conflicting position, velocity and classification without choosing or merging
a winner. Independent namespaces do not imply common physical identity. Snapshot
absence, explicit removal/reappearance and generation/clock changes are diagnostics
against supplied history only. No tracking, fusion, encounter or anti-spam logic.

### Required gates and failure scope

Tests must cover malformed/missing data, all clock/time/freshness boundaries,
coordinates/accuracy/heading/motion/geometry/confidence, source/capability/provenance
claims, duplicates/conflicts, all A-H offline scenarios and safety negatives.
All 18 RDR-07A modes need a case mapping; physical detection of GPS loss, heading
errors, misclassification, lane/tunnel mismatch or license authenticity is
NOT_IMPLEMENTED_BY_DESIGN. Tests validate declared evidence and contradictions;
they do not prove a sensor detects those physical conditions.

Benchmark 10/100/500/1000 valid and malformed observations with deterministic data,
warm-up, fixture creation excluded, mean/P95/environment and memory observation.
No 60-FPS claim. Run targeted tests, full Web (baseline 1132 including 37 HUD),
Backend357, Browser205 without retry/skip, lint/TypeScript/build. Preserve all 955
baseline file bytes except these two append-only docs. No source commit/push/merge.
Computer Use: COMPUTER_USE_NOT_APPLICABLE_TO_OFFLINE_VALIDATOR if no UI/runtime
changes; automated browser regression is reported separately, never as native CU.
STOP after RDR-07B; RDR-07C is not authorized by this step.

### RDR-07B verified offline closure — 2026-11-20

**PASS WITH LIMITATIONS — OFFLINE CONTRACT / DIAGNOSTICS ONLY.** All required
offline gates executed; no live source is approved. No runtime path was added.
No source commit, push or merge. Head remains f3b1444 on the approved 07B branch.
Only the four pre-approved paths changed (two appended docs, two new TS files).

| Gate | Observed actual | Evidence outside repository |
|---|---|---|
| New offline suite | 165/165 passed, no pending/todo; independent A-H scenarios and 18 declared-evidence cases | web-results.json, radarDataSource.spec.ts |
| Full Web | 1297/1297 = baseline1132 +165 new; 34 files, no old tests removed/skipped | web-results.json / web-json.log |
| Protected unit groups | Radar156, Collision184, Encounter125, RadarVoice49, JourneyVoice30, SignVoice35, HUD37 passed within Web total | web-results.json, not additional totals |
| Backend | 357/357, 47 suites, rerun through npm run test | unit-regression.log |
| Browser | 205/205, 11 suites, 1 worker, 0 retry/skip/flaky/unexpected; every attachment exists | browser/results.json, browser-test-index.json, browser-audit.json |
| Lint | Exit0, exactly6 existing Fast Refresh warnings, zero new warnings | lint.log; lint-initial.log preserves initial test-helper hook-name error, fixed by rename only |
| TypeScript / production build | Standalone tsc exit0; final npm run build includes Web tsc -b, Backend/shared tsc and Vite, exit0 | typescript.log, build.log |
| Pure boundary | No runtime imports, forbidden browser/network/clock/timer identifiers or runtime consumers; executable side-effect spies unchanged | static-audit.json, ISO04/ISO08 tests |
| Preservation | 953/953 protected tracked files unchanged; two allowed docs append only; 955 tracked +2 new untracked, no staged/deleted files | source-before.json, preservation-final.json |
| Computer Use | COMPUTER_USE_NOT_APPLICABLE_TO_OFFLINE_VALIDATOR; no new native test or UI change | This scope declaration; Browser tests remain AUTOMATED_VERIFIED |

Evidence root:
C:/Users/LENOVO/.codex/visualizations/2026/08/24/01a031d9-b820-73c3-95d4-66206a4bf38a/rdr07b-20261120/.
Full 25-section report: RDR-07B_SOURCE_TRUST_OFFLINE_VALIDATION_REPORT.md.
Final full Web JSON includes two final unit-only cases (nullable missing position
and a schema-valid LIVE-scope self-approval claim) added after Browser completion.
Runtime/fixture/config bytes were unchanged during and after Browser execution;
final lint/build/typecheck ran after those test additions. Validator source hash
also matches its benchmark/static audit. No Browser assertion was changed.

Directional consistency is checked only for simultaneous ground-ENU velocity
and travel heading, against supplied angular uncertainty; 1e-9 degree is numerical
tolerance, not an operational quality allowance. No bearing/FOV/TTC/risk evaluation
is duplicated. Zero velocity does not imply north. Missing position/velocity/time/
geometry/confidence stays missing, never defaults to 0/now/1m or high confidence.

#### RDR-07A failure coverage: declared evidence versus physical detection

The following 18 named Vitest cases passed. Physical observation, identity
authentication, external license verification, tracking/fusion and sensor fault
detection are NOT_IMPLEMENTED_BY_DESIGN. This is not a claim of 18/18 real-world
hazard detection. All cases assert denial of live/Voice/Emergency admission.

| Failure mode | Input evidence / detection | Expected status / reason | Test ID |
|---|---|---|---|
| GPS loss | Source availability unavailable | UNAVAILABLE / SOURCE_UNAVAILABLE | FM01 |
| Wrong heading | Declared unknown heading quality | UNKNOWN / HEADING_QUALITY_UNKNOWN | FM02, GEO20 tests contradictory heading/velocity |
| Stale timestamp | Explicit measurement age exceeds policy | STALE / STALE_MEASUREMENT | FM03 |
| Entity disappears | Full snapshot compared with explicit history | UNKNOWN / ENTITY_MISSING, not clear scene | FM04, ID06 |
| Entity ID changes | Previous ID missing, new ID stays separate | UNKNOWN / ENTITY_MISSING, no association | FM05 |
| Duplicate source/entity | Count identities before validating; reject all duplicates | INVALID / DUPLICATE_ENTITY_ID | FM06, ID05 |
| Misclassification | Unsupported declared class | INVALID / UNSUPPORTED_CLASSIFICATION | FM07; semantically wrong but supported class cannot be detected without evidence |
| Poor accuracy | Supplied accuracy outside explicit test policy | DEGRADED / ACCURACY_INSUFFICIENT | FM08 |
| Missing velocity | Dynamic velocity absent | UNKNOWN / MISSING_VELOCITY | FM09 |
| Missing confidence | Observation confidence absent | UNKNOWN / MISSING_CONFIDENCE | FM10 |
| Slow update | Receipt age outside explicit policy | STALE / STALE_RECEIPT | FM11, TM10 tests old observation with fresh publication |
| No coverage | Source declares outside coverage | UNAVAILABLE / OUTSIDE_COVERAGE | FM12 |
| Disconnected source | Declared connected=false | UNAVAILABLE / SOURCE_UNAVAILABLE | FM13 |
| Conflicting sources | Explicit shared namespace + simultaneous contradictory positions | INVALID / CONFLICTING_POSITION; no winner/fusion | FM14, ID02 covers velocity/classification too |
| Road/surface mismatch | Supplied surfaceId differs from evaluation domain | UNKNOWN / SURFACE_UNCONFIRMED | FM15; no map matcher |
| Tunnel/discontinuity | Explicit discontinuity flag | UNKNOWN / POSITION_DISCONTINUITY | FM16; no tunnel detector |
| Synthetic in live | Origin/scope/type/registry comparison | INVALID / SCOPE_MISMATCH; safety always false | FM17, ISO01/ISO02 |
| Unapproved usage | Provenance reference differs from registry | INVALID / PROVENANCE_MISMATCH | FM18; does not authenticate a license |

#### Performance and network evidence

Node24.17.0, TS6.0.3, Windows10.0.26200 x64, Ryzen7 7435HS/16 logical CPUs.
Independent deterministic fixtures created outside timed work; 100 warm-up and
200 measured evaluations per size/class, nearest-rank P95, includes output reasons.

| Entities | Valid mean / P95 ms | Malformed mean / P95 ms |
|---|---|---|
|10|0.040 / 0.071|0.088 / 0.136|
|100|0.164 / 0.280|0.586 / 0.915|
|500|0.718 / 1.101|2.804 / 3.588|
|1000|1.300 / 1.683|5.954 / 7.465|

Heap deltas were observed but include transient allocation/GC and are not retained
memory measurements. No React/layout/60FPS claim. No optimization removed checks.

Browser audit: 205 traces, 24809 resources; all origins allowlisted. HERE2253:
2250 fixture-fulfilled and3 incomplete status-1 records; API757:716 fulfilled and41
incomplete. Incomplete records are retained, not called successful fulfillment.
Complete NetLog:21790 actual HTTP header sends, all Host127.0.0.1:5197; all TCP
attempts target QA5197 or closed proxy9; zero UDP_BYTES_SENT. External Chrome
background URL attempts are recorded separately and blocked at proxy, not hidden.
No production API/WS/HERE paid transmission or real database write evidenced.
No runtime network/HTTP/WS client was added by the offline module.

12 expected negative HTTP responses match the baseline categories. Page errors0;
console resource errors13 =12 intentional HTTP negatives +one favicon404 local
(confirmed in NetLog), unchanged count from F1. 49 browser warnings include existing
style/reduced-motion notices. Initial audit assumed every resource must carry a
fulfilled flag; original output retained, then incomplete records examined against
the complete wire log. This changed evidence classification only, not E2E assertions.

Limitations: plain offline data, not executable getters/proxies; registry labels,
confidence/calibration and health metadata are declarations, not physical proof;
no authenticated sensor/license or live thresholds; exact simultaneous namespace
conflicts only, no fusion/association; no physical audio/remote CI or road trial.
Those remain outside this offline acceptance. Existing map/voice policies and QA
gate unchanged. RDR-07C is only a future separately approved research/validation
step; Live Radar still unavailable. **STOP RDR-07B.**

## RDR-07C — Deterministic Offline Source Adapter (approved 2026-11-20)

### Pre-implementation boundary and exact allowlist

Owner-approved checkpoint aaf37a05db476474faafc9ade663e4890c5c01b9 contains only the
four accepted RDR-07B files, 1038 insertions and no deletion. Staged diff/canonical
blobs reviewed, source957 hashes and evidence matched, no secrets/artifacts/unknown
edits observed. Parent f3b1444f43d4d0b65605f168f79fdc607b1e675d. Clean tree before
creating feat/rdr-07c-offline-source-adapter; no push or merge. The old no-commit
entries remain historical; this owner directive authorized only that checkpoint.

| Exact path | Change | Risk | Required tests |
|---|---|---|---|
| apps/web/src/services/radarOfflineAdapter.ts | NEW pure normalization/consistency/batch adapter | Provenance loss, forged validator verdict, trust promotion | Consistency tampering, preservation, malformed data, limits, determinism |
| apps/web/src/services/radarOfflineAdapter.spec.ts | NEW unit tests | Superficial flag-only isolation | Actual values/reasons/identity/time, mutation/side effects and type boundaries |
| apps/web/src/services/radarOfflineAdapter.integration.spec.ts | NEW independent real-validator A-L scenarios | Mocking away integration or mixing sources | Actual RDR-07B validation, mixed/replay/duplicates/conflicts/unavailable |
| docs/web/RADAR_BASELINE_VERIFICATION.md | Append this design and actual closure | Confusing history/evidence versions | Snapshot/test results and scope audit |
| NovaWay_COMPLETE_MICRO_STEP_PLAN.md | Append07C branch/scope/gates/results | Accidental later-step scope | No commit or07D implementation |

Paths relative to C:/Users/LENOVO/.codex/worktrees/here-web-map/NovaWay. No helper,
fixture/config/dependency change. Existing Vitest glob discovers both spec files.

| Component | Existing contract | Proposed adapter responsibility | Risk | Test |
|---|---|---|---|---|
| RDR-07B Validator | Pure input/context -> sorted source/entity diagnostics, no payload digest; approval NOT_APPROVED and all safety false | Call existing validator to check supplied result against current input/context; no Validator edits | Reusing stale/forged verdict | Wrong input/context/time/result, actual revalidation and fixed safety invariants |
| Source/entity contract | Source id/type/scope/provenance, explicit time/clock, WGS84/ENU and nullable fields | Copy recognized declarations without changing value, units, scope or presence | Filling missing metadata or promoting map/GPS | Exact preservation, null/undefined/nonfinite/0, GPS/map isolation |
| Validation diagnostics | Aggregate source reasons; entity assessments include parent gates; duplicates have no input index binding | Retain full validation once; records reference every matching assessment; ambiguous groups reject conservatively | Wrong duplicate-to-assessment association or O(n²) reason copies | Duplicate/source collision/mixed batch and reason/reference integrity |
| Forward/Collision/Encounter | Simulation-only scopes, synthetic quality/common surface, explicit clock/TTL/ACK | None; no runtime imports or calls | Relabeling offline input into Core | Type incompatibility and AST/transitive dependency audit; protected hashes/regressions |
| Simulator/HUD/Voice/Journey | Single QA state owner, exact loopback fixture gate and lifecycle fences | None; no consumer/subscription/dispatch | Live leak, second engine or audio | Runtime-consumer scan, no side effects, full Browser205 regression |

### Normalization contract

Entry: adaptOfflineRadarSources(input, suppliedValidation, context). The adapter
uses validateRadarSources from RDR-07B unchanged. It snapshots bounded plain data,
revalidates current input/context, and compares the entire supplied/fresh diagnostic
values with deterministic type-aware comparison (object key order ignored, arrays
and undefined/nonfinite/-0 distinctions preserved). This verifies semantic
consistency now, not cryptographic proof that a supplied verdict originally came
from those exact bytes. Current data is always actually revalidated. Mismatch
rejects normalization and reports a specific adapter issue; it does not trust the
supplied approval or silently repair its diagnostics.

Output is an OFFLINE_ANALYSIS_ONLY wrapper, not RadarInput/RadarEntity/CollisionTrack.
It retains one complete fresh validation result and explicit assessment references,
plus sorted source records containing recognized batch declarations and separate
EGO/ENTITY/REMOVAL records. No coordinate-derived record IDs, deduplication, fusion,
tracking or inferred disappearance/reappearance. A reference index only locates
diagnostics within this output; it is not a new physical/entity identity.

Actual source/entity strings and all contract measurement values remain unchanged;
missing fields stay absent, explicit undefined/null stay distinct in memory, numeric
0 is kept. Rejected declarations can retain NaN/Infinity as forensic in-memory data,
never as usable measurements; no JSON/wire serializer or persistence is implemented.
Do not use ordinary JSON.stringify to claim a lossless numeric export of quarantined
data. Unknown fields outside the accepted contract are not promoted or exported as
authority. No timestamp, heading, velocity, geometry or confidence is manufactured.

Disposition is ACCEPTED_OFFLINE only for VERIFIED diagnostics, DEGRADED_OFFLINE for
DEGRADED, REJECTED_OFFLINE for UNKNOWN/INVALID/STALE/UNAVAILABLE or ambiguous identity
mapping. Source aggregate failure may coexist with independently valid child records
as RDR-07B represents them; the child assessment already includes source/global gates.
One invalid sibling is never used to improve another record's trust. Duplicate
identity groups retain all declarations and all matching references, never first-wins.

Every result/source/record retains sourceApproval NOT_APPROVED, liveSafetyEligible,
voiceEligible and emergencyEligible false, coreAdmission NOT_CONNECTED. Scope is
copied only inside declared source metadata; no Core scope simulation is introduced.
No new offline-VERIFIED-to-runtime route. Results and nested copied data are frozen,
inputs/results/context are never mutated, and there is no retained state.

Computational bounds: at most64source batches/10000declared entities (existing
policy may require less); plain-data snapshot/comparison guards depth32, 2000000
visited values, 32000000 total string code units and200000 elements per array.
Total emitted assessment links are also capped at200000 to bound duplicate groups.
These are offline resource limits, not sensor/safety thresholds. Sparse arrays,
cycles, accessors, functions/symbols/bigints and custom object prototypes are
unrepresentable and rejected with adapter reasons, not coerced into measurements.
Executable Proxy traps are not a sandbox guarantee. No getter is invoked by design.

### Verification plan

Unit: all required fail-closed classes; provenance/time/identity/reason preservation;
forged/stale/mismatched validation; flags and actual dependency paths; no mutations,
clock/network/GPS/audio/timers or Core calls; deterministic records and summary;
record type not assignable to Core contracts. Integration A-L uses the real existing
Validator and independent synthetic fixtures, not mocks of its verdicts. Mixed
batches retain rejection/degradation summaries and all diagnostic reasons.

Benchmark10/100/500/1000 valid/invalid/mixed; warm-up and independent fixtures excluded
from measured work. Report Validator-only, adapter entry (includes required fresh
revalidation) and full caller-validation+adapter pipeline separately; do not present
the adapter measurement as pure projection-only cost or claim FPS. No Validator
optimization/edit allowed. Full Web1297+n/Backend357/Browser205 without retry/skip,
lint/TS/build, final957baseline hash audit (955 protected outside the two docs).
COMPUTER_USE_NOT_APPLICABLE_TO_OFFLINE_ADAPTER; no UI/runtime integration permitted.
Stop07C; no implementation commit/push/merge or07D.

### RDR-07C verified closure — 2026-11-20

**PASS WITH LIMITATIONS — OFFLINE IN-MEMORY ONLY.** Checkpoint/HEAD
aaf37a05db476474faafc9ade663e4890c5c01b9; branch
feat/rdr-07c-offline-source-adapter. Exactly the five paths above changed;
no RDR-07C implementation commit, push or merge.

| Gate | Observed final result | Evidence |
|---|---|---|
| Adapter unit | 55/55 PASS | web-results.json, radarOfflineAdapter.spec.ts |
| Adapter integration | 26/26 PASS, real Validator, independent fixtures | web-results.json, radarOfflineAdapter.integration.spec.ts |
| Existing Validator | 165/165 PASS, source/spec unchanged | web-results.json, preservation-final.json |
| Full Web default discovery | 1378/1378 PASS = 1297 baseline +81 new; 36 files,0failed/pending/todo | web-results.json, web-json.log |
| Protected Core/Collision/Encounter | 156/184/125 PASS | web-results.json |
| Existing Radar Voice / HUD / Simulator | 49/37/78 PASS | web-results.json |
| Backend | 357/357 PASS,47suites | unit-regression.log |
| Browser | 205/205 PASS,11suites,0retry/skip/flaky | browser/results.json, browser-audit.json |
| Root lint | exit0,0errors/6unchanged fast-refresh warnings | lint.log |
| Final TypeScript | exit0, also included in production build | typescript-final.log, build.log |
| Root production build | exit0, shared-types/Web/Backend; existing chunk-size/plugin-timing notices retained | build.log |
| Preservation | 955/955 protected existing files byte-identical; two docs append-only; three new TS files; no staged/deleted/unmerged paths | preservation-final.json |
| Computer Use | COMPUTER_USE_NOT_APPLICABLE_TO_OFFLINE_ADAPTER; no new UI/runtime path or new native CU claim | static-audit.json, integration L |

Evidence root (outside repository):
C:/Users/LENOVO/.codex/visualizations/2026/08/24/01a031d9-b820-73c3-95d4-66206a4bf38a/rdr07c-20261120.
The earlier root test run contained1375 Web tests and357 Backend tests; three
subsequent adapter-only guard tests bring the final complete Web rerun to1378.
Backend/protected source/configuration remained identical; no old test was removed.
Initial new-file syntax/test-fixture failures were retained in initial logs and
corrected only in the three approved new files; final results above supersede them.

Integration A-L covers synthetic/GPS/reported incident/missing time/stale/conflict/
scope mismatch/replay/mixed/cross-source identity/unavailable/dependency isolation.
Additional ID01-03 and NEG cases preserve duplicate/history/removal diagnostics.
Negative safety coverage includes actual transitive dependency and application-
consumer inspection, not just false flags: the only runtime dependency is adapter
to unchanged pure Validator, and no application imports the adapter. ISO03 executes
with forbidden network/GPS/audio/clock/random/timer calls instrumented; no call occurs.
ISO04 plus final TypeScript verifies wrappers are not Core input/entity contracts.

Benchmark: Node24.17.0, TS6.0.3, Windows kernel10.0.26200 x64, AMD Ryzen7 7435HS,
16logicalCPUs,23.69GiB RAM. Pre-generated deterministic fixtures excluded;
30warmup+100timed runs per size/category/stage; nearest-rank P95. Each cell is
mean/P95 milliseconds. Adapter entry includes one mandatory Validator call;
full pipeline includes caller validation plus adapter entry (two Validator calls).

| Entities | Batch | Validator | Adapter entry | Full offline pipeline |
|---|---|---|---|---|
| 10 | valid | 0.040/0.079 | 0.802/1.058 | 0.790/0.971 |
| 10 | invalid | 0.099/0.134 | 1.443/1.803 | 1.493/1.824 |
| 10 | mixed | 0.060/0.104 | 1.005/1.221 | 1.058/1.250 |
| 100 | valid | 0.232/0.316 | 6.158/7.389 | 6.134/7.526 |
| 100 | invalid | 0.625/0.789 | 13.155/15.453 | 12.962/14.048 |
| 100 | mixed | 0.388/0.479 | 8.707/10.315 | 8.832/10.203 |
| 500 | valid | 0.810/1.164 | 30.353/32.045 | 31.169/32.984 |
| 500 | invalid | 2.905/3.987 | 61.915/64.949 | 66.064/70.763 |
| 500 | mixed | 1.508/2.063 | 44.590/47.490 | 46.967/52.410 |
| 1000 | valid | 1.388/1.799 | 60.996/65.318 | 62.304/64.505 |
| 1000 | invalid | 5.985/7.672 | 123.138/132.660 | 132.885/141.891 |
| 1000 | mixed | 3.233/3.847 | 88.849/93.696 | 94.299/100.982 |

benchmark.json is authoritative for unrounded samples. Independent series contain
JIT/scheduling/GC noise; do not subtract P95 values as phase costs. Heap deltas
include transient allocation/GC, not retained-memory/leak measurements. No UI/FPS
claim. Entry P95 up to132.66ms at1000entities is a synchronous offline cost, not
qualification for frequent runtime evaluation. Validator was not optimized/edited.

Browser trace audit:24871resource snapshots,2315HERE fulfilled,757API resources
(721fulfilled,36incomplete status-1). Complete341173618-byte NetLog has2382843events,
21790HTTP header sends exclusively Host127.0.0.1:5197; TCP attempts only5197/closed
proxy9;0UDP send events. Background external URL attempts are retained and blocked,
not successful external transmission. Twelve expected fixture negative responses,
13classified resource console errors (including local favicon404 in wire log),
58warnings,0pageErrors/unexpected response classes. Loopback Vite WebSockets are
development traffic, not a new publisher. This is automated Browser evidence,
not a new native Computer Use/network claim. NetLog stays outside repository.

Remaining limits: diagnostic equivalence is current semantic revalidation, not a
cryptographic payload-origin binding; malformed executable Proxy input is not
sandboxed; rejected nonfinite values are in-memory diagnostics, not a lossless
JSON export. No source authenticity/camera/sensor/license verification or live
safety approval; physical audio and remote CI remain outside this offline scope.
No approved source, Core admission, Voice event, Emergency event or Journey consumer.
All eligibility false and sourceApproval NOT_APPROVED. STOP07C;07D not implemented.

## RDR-07D-B1 — Offline adapter diagnostic performance

The RDR-07D-A audit measured the following operations on the same 1,000-entity
invalid fixture. CPU sampling of the uninstrumented adapter attributed 35.2%
to snapshots, 33.5% to matching, and 5.0% to Validator execution.

| Operation | Current behavior | Measured mean | Proposed optimization | Safety impact |
|---|---|---:|---|---|
| Supplied diagnostic snapshot | Capture own descriptors, validate plain data and resource limits, copy before revalidation | 35.73 ms | Build the snapshot with fewer intermediate descriptor and entry collections | Preserve descriptor checks, traversal order, field paths and shared input budget |
| Verdict comparison | Build full canonical strings for supplied and freshly revalidated verdicts, then compare | 39.07 ms combined | Exact structural comparison with the existing canonical limits | Compare every significant field, preserve array order and distinguish null, undefined, NaN and signed zero |
| Revalidation | Run the RDR-07B Validator on copied input and context | 6.16 ms | Retain the existing call | A stale or modified verdict cannot replace current validation. Equal diagnostics remain semantic consistency only |
| Record and source ordering | Compute canonical sort keys from projected output | 24.32 ms | Preserve the existing ordering code | Preserve identities, duplicates, conflicts and assessment references |

Production scope is the adapter module. Equivalence and mutation cases belong in
the existing adapter unit and integration suites. Benchmark tooling and the
audit report are stored outside the repository. The engineering target is at
least 25% lower adapter-entry P95 for the matched 1,000-invalid workload.

The same-session A/B benchmark on the audit fixtures measured the following
adapter-entry P95 on Node 24.17.0, in milliseconds. Each side used 20 warm-ups
and 60 timed calls per workload and size.

| 1,000 entities | RDR-07C checkpoint | B1 |
|---|---:|---:|
| Valid | 81.90 | 75.50 |
| Invalid | 187.68 | 112.52 |
| Malformed metadata | 347.60 | 176.36 |

The invalid workload met the engineering target with a 40.05% reduction.
Sixty differential cases matched the executable checkpoint, including complete
diagnostics, duplicate/conflict output, order and the existing reference cap.
The project owner requires a direct Chrome QA regression under the B1 addendum.
The final report records this gate independently of the browser fixture suite
and the offline measurements.

## RDR-07D-B2B — Offline duplicate sort keys

Approved scope is the intersection of the B2A report, section 18, and the
owner's exact list. It includes the existing adapter, its unit and integration
tests, this verification document and the micro-step plan.

| Operation | Current behavior | Planned change | Risk | Evidence gate |
|---|---|---|---|---|
| Record sort key | Canonicalize a record and every ordered assessment reference | Reuse the serialized reference array for entity records with the same identity in one source projection | A distinct source or identity could get the wrong key | Execute B1 and compare full ordered output and the reference identity graph |
| Source sort key | Re-encode projected records, including the same references | Reuse the same immutable reference-key fragments within this call | Cached fragments could skip logical resource limits | Apply equivalent node/depth costs on reuse and test limit rejection |
| Comparator | Compare complete canonical keys in code-unit order | Keep both sorts and the same comparator and stable ties | Different key encoding could reorder records | Test Unicode, equal keys, absent metadata, conflicting measurements and replay |

B2A measured 139.93 ms mean across both ordering phases at 1,000 observations
and k=100. Reference construction was 2.21 ms mean. The CPU profile attributed
55.65% of samples to ordering on this workload. This step retains allocation of
every public reference, the cap and failure path, and mandatory revalidation.

### Measured sort-key result

The same-session B1/B2B comparison used the executable d3c67f7 adapter and
the unchanged Validator on identical deterministic fixtures.

| Duplicate workload | References | B1 entry P95 (ms) | B2B entry P95 (ms) |
|---|---:|---:|---:|
| 1,000 observations, k=1 | 1,000 | 70.51 | 53.72 |
| 1,000 observations, k=10 | 10,000 | 76.92 | 65.78 |
| 1,000 observations, k=100 | 100,000 | 191.24 | 87.96 |
| 447 observations, k=447 | 199,809 | 305.44 | 76.60 |
| 448 observations, k=448, rejected | 0 | 32.48 | 36.56 |

The k=100 P95 reduction is 54.01%, with 40 samples per version and 16 for
k=447. The k=448 rejection runs before key generation. The A/B comparison
passed 104 cases with exact ordered output, reference graphs, and trust flags.
An additional source-key budget case kept the original comparison rejection.
See the external report for phase measurements, heap samples and QA evidence.

### B2B verification result

The final run passed 271 targeted tests (106 Adapter and 165 Source Trust),
1,403 Web tests, 357 Backend tests and 205 Browser fixture tests. Lint reported
the six existing warnings. TypeScript and the production build passed.
Strict executable B1 output equivalence passed all 104 cases.

Twelve direct Chrome QA smoke checks passed within their recorded scope on
monitor 2. Actual viewports were 317×792, 320×800, 390×844 and 1280×800.
Start returned 201 and opened Journey. Navigation status during Start still
returned 500 UNEXPECTED_FIXTURE, and the loopback Socket.IO handshake remained
blocked by the QA proxy. These limitations leave Start Navigation/realtime
unverified. Chrome NetLog recorded loopback-only egress. Physical audio and
production map imagery were unverified. The five allowed edits are uncommitted.
