# TRIP-LIFE00 — end an existing trip and recover uncertain outcomes

2026-11-02. Owner authorized completing missing journey functions. Local parent `edffade`; branch `feat/web-trip-end-recovery`, commit `feat: add web trip end recovery`. Specification precedes code. Independent of the pending face-reference policy; it never starts or verifies a trip.

Current contract: `docs/API_CONTRACT.md` §5, `apps/backend/src/trips/trips.controller.ts:29`, `trips.service.ts:99`, `trip.response.ts`. End POST has no body; success 200 reports ended/ended_at and trip_log. Already ended returns 400 TRIP_NOT_ACTIVE; 401/403/404/network/500 remain possible. No contract, schema or backend change here.

| ID | Acceptance |
|---|---|
| AC-END-01 | Every known active trip exposes “Kết thúc chuyến đi”, including when no GPS has arrived. Show an inline confirmation with “Giữ chuyến đi” and “Xác nhận kết thúc”; no POST before confirmation. |
| AC-END-02 | A confirmed action sends exactly one POST `/trips/:id/end` with the current Bearer token and no body. Synchronous duplicate-click guard and visible busy state prevent duplicate requests. No mock verification/start or GPS write. |
| AC-END-03 | Only an ended response for the requested id with valid ended_at confirms success. On POST error/timeout/unknown outcome, GET that exact trip before deciding. If ended, report reconciled success; if active, retain active UI and allow explicit retry; if unknown, say not confirmed. Never invent ended on timeout. |
| AC-END-04 | End POST and reconciliation GET each have a local 15-second wait bound. No auto POST retry and no global API timeout. 429/401/403 must not clear unrelated/new tokens or fabricate success. Old-token/unmounted/old-trip responses cannot update a new session/trip UI. |
| AC-END-05 | Confirmed end immediately invalidates older trip polls, disconnects this page's realtime room, removes vehicle/speed, retains an already shown map and exposes history. Late poll/broadcast cannot resurrect the ended trip. Known ended ids are bounded in memory. |
| AC-END-06 | Loading, failed trip lookup, no active trip and active trip without location are distinct. Failure preserves the latest known trip/location and has an explicit retry. Polls do not overlap indefinitely; unmount/token change invalidates requests and socket callbacks. |
| AC-END-07 | Opening/closing/hiding app does not send end. No claim that a web request turns off a car or force-stops a disconnected phone's OS location service. Mobile sender shutdown/reconciliation remains a separate implementation dependency. |
| AC-END-08 | Confirmation/error/busy/success controls are reachable at 320/390/1280 CSS px and text stress. Preserve map/realtime/session regressions. Run root lint/build/test and affected/full Playwright, including real API end through the UI on synthetic QA data. That QA may use the existing mock provider for setup only; it is not identity evidence. |

Supersedes the old web observer-only statement for ending an existing trip. Also supersedes WEB-G07's conflation of active-without-location and lookup failure with an absent trip. Starts remain gated by TRIP-W01/ID00. No biometric reference, ignition automation, background tracking, queue or new paid call is introduced.
