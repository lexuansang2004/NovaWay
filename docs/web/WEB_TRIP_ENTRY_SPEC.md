# TRIP-W01 — journey entry, automatic positioning and map schedule

Owner request 2026-11-01. Implementation direction authorized by the request; independent review/release pending. Local prerequisite: MAP-H01 snapshot `8ea9352` (not merged). Branch `feat/web-trip-entry`; commit `feat: add guided journey entry`. This specification precedes source changes.

## Current source and actual gap

- `apps/web/src/pages/LiveMapPage.tsx` is a trip observer; `services/useLiveTrip.ts` polls and receives broadcasts. It does not start/end/upload trip GPS.
- `apps/web/src/services/vehiclesService.ts` lists and activates owned vehicles through existing contracts.
- `docs/API_CONTRACT.md` §4–§5 defines verify/session, verify, start and end. Contracts remain unchanged in this step.
- `apps/backend/src/biometric/providers/mock-biometric.provider.ts` accepts arbitrary non-fail session IDs. This is test transport, not driver recognition.
- `apps/backend/src/biometric/providers/aws-rekognition-biometric.provider.ts` reads liveness Status/Confidence only; it does not compare an enrolled driver's face. `docs/DATA_MODEL.md` §2.1 has no enrolled face reference. Liveness alone cannot meet the newly explicit registered-driver identity requirement. No raw face capture/storage or paid provider call is authorized here.

## Approved UI behaviour for this step

| ID | Acceptance |
|---|---|
| AC-ENTRY-01 | Dashboard CTA says “Bắt đầu chuyến đi”; hero/menu use “Chuyến đi”. CTA opens `/start-trip?start=1`; the menu opens `/start-trip` without claiming a trip started. Empty-state primary action says “Bắt đầu”. Existing active trips remain observable. |
| AC-ENTRY-02 | Starting preparation fetches vehicles. No vehicles: show registration action linking to `/vehicles`, no geolocation/biometric/start write. Vehicle-list errors are retryable. Existing active vehicle is preferred; otherwise show an explicit vehicle choice. Selection never silently changes vehicle activation. |
| AC-ENTRY-03 | After vehicle availability is established, automatically request a fresh device fix without requiring “Vị trí của tôi”. This is one-shot map positioning, not trip tracking. Preserve reported accuracy and existing denied/timeout/stale handling. No default QA location may represent the user. On an existing active trip, device lookup may center the map but cannot replace/upload its vehicle GPS. No repeated lookup on every poll/render. |
| AC-ENTRY-04 | A visible preflight lists vehicle → position/consent → registered-driver verification → trip start. Consent is unchecked by default. Current production identity capability is unavailable; explain that enrollment and matching are needed and block start. Never call the mock verify endpoint to simulate a successful driver check. No camera capture, bypass, invented verification ID or GPS upload in this step. |
| AC-ENTRY-05 | Road map automatically uses explore.day from 06:00 inclusive to 17:30 exclusive, explore.night from 17:30 through before 06:00, using Asia/Ho_Chi_Minh. This is the owner's fixed schedule, not astronomical sunrise/sunset. Resync on visibility/focus and at clock ticks. Two content choices: “Đường phố” (automatic day/night) and “Vệ tinh”. Show the automatic current scheme. Switching keeps camera/markers and retains previous raster until the candidate loads, max two sources. Respect reduced motion. |
| AC-ENTRY-06 | Exact greeting: VI “Chào bạn, chúc bạn có chuyến đi vui vẻ và an toàn.” then EN “Hello! Have a pleasant and safe journey.” The production greeting must run only after a confirmed successful trip start, not on opening a page or a mock/liveness-only result. This step supplies an explicit “Nghe lời chào” preview; preview never claims a trip started. Following the 2026-11-02 real-browser finding (missing bilingual system voices), prefer a bundled fixed VI→EN WAV synthesized offline from the exact approved public text, with source/model attribution and checksums. No paid TTS, user audio, remote synthesis request, or runtime voice dependency. The browser speech adapter remains optional; missing voices there must not be misreported as success. Playback errors, autoplay rejection, timeout and navigation cancellation must be explicit. An ended event proves playback completion, not physical speaker audibility. |
| AC-ENTRY-07 | Opening the app is not evidence of real ignition; app close, hidden page, network loss or zero speed is not engine-off evidence. No automatic end POST is sent from unload/background in this step. Trip-control automation is a design proposal below, not implemented vehicle telemetry. |

AC-ENTRY-03/05 supersede MAP-H01's initial manual-only location and three manual style toggles. The manual device lookup remains as retry. Historical tests/notes remain evidence for their prior version. No backend/schema/Flutter/Unity/OS setting change. Existing no-raw-face rule remains absolute.

## Next implementation dependency — TRIP-W02, not a false PASS

Full start/end/voice-after-start needs a real enrolled-driver verification capability, enrollment/consent/template retention/deletion policy, evidence of matching and anti-spoof performance, and an authenticated provider result bound to user+vehicle+session. Apple Face ID authenticates an enrolled device user; it does not by itself establish this project's registered driver. The existing mock and AWS liveness-only success cannot close this gate. Update API/data model in a separately approved step before any new schema/provider code. W01 can be accepted for UI/position/schedule without claiming the complete journey feature passes.

## Proposed convenient ignition/end policy (not implemented)

1. Presentation simulator: a separate explicit simulator adapter emits ignition-on/off, independent from process open/close. Once vehicle/consent/identity prerequisites are valid, on may initiate the trip; off proposes ending with a visible cancellation window. Simulator events must be labelled as simulator evidence in QA/reports.
2. Real car: trusted ignition/ACC/CAN/OBD adapter or dedicated tracker provides the signal. RPM alone does not cover electric vehicles or automatic stop/start. Do not purchase/connect hardware here.
3. Motorcycle: phone app plus a paired ignition/tracker accessory is possible; no screen is required. Bluetooth absence or immobility alone are uncertain signals and must not be treated as confirmed engine-off.
4. No hardware: motion/vehicle Bluetooth/disconnection may suggest a stop, but retain a manual emergency end and a confirmation/countdown rather than automatically cutting an ongoing trip at a traffic light. Durations/thresholds and consent for background operation remain PROPOSED.
5. Process death/network gap: server marks tracking unavailable/uncertain, retains the active trip for reconciliation on resume. Heartbeat/timeouts require separate contract/status decisions; do not invent an ended trip or rewrite the existing active/ended schema.

## Tests and gates

Unit: exact schedule boundaries/timezone; staged cross-style sources; speech language/order/missing voices. Fixture UI: start without vehicle, vehicle fetch failure/retry, automatic fix once, location denied, identity gate/no writes, labels/navigation, schedule boundary/satellite return and marker/camera continuity. Real local browser: actual device lookup and voice capability, reported separately from emulation. Root lint/build/test plus affected/full E2E; no actual biometric/vehicle-engine/voice-audibility PASS from mocks.

Sources: [AWS liveness](https://docs.aws.amazon.com/rekognition/latest/dg/face-liveness.html), [Apple LocalAuthentication](https://developer.apple.com/documentation/LocalAuthentication/logging-a-user-into-your-app-with-face-id-or-touch-id), [Chrome lifecycle](https://developer.chrome.com/docs/web-platform/page-lifecycle-api).


## 2026-11-02 local implementation refinement

The owner requested continued hands-on testing and development. Real IAB lookup timed out; preparation must stop saying it is still locating once the map reports failure. Automatic lookup remains one-shot with an explicit retry, and no fabricated coordinate fallback. The same browser lacks sufficient system voices; AC-ENTRY-06 therefore uses the bundled fixed greeting described above. Offline generation is an external authoring tool, not an app runtime dependency. Only WAV and provenance are shipped; no model weights or Piper engine are bundled. Voice model cards: [Vietnamese vais1000](https://huggingface.co/rhasspy/piper-voices/blob/main/vi/vi_VN/vais1000/medium/MODEL_CARD), [English ljspeech](https://huggingface.co/rhasspy/piper-voices/blob/main/en/en_US/ljspeech/medium/MODEL_CARD).

## Proposed next micro-steps toward the full product

These are dependencies/backlog, not an authorization to bypass identity or a claim that the full journey feature passes.

| Step | Deliverable and gate | Role |
|---|---|---|
| TRIP-ID00 | Approve the enrollment/registered-driver contract, consent and template lifecycle, matching capability and trust boundary. Existing source `apps/backend/src/biometric/providers/aws-rekognition-biometric.provider.ts:45` is liveness only; `apps/backend/src/trips/trips.service.ts:53` consumes a verification bound to user/vehicle. Define changes before any new schema. | BA + Backend + Security/Privacy, independent review |
| TRIP-ID01 | Isolated free local matching/anti-spoof feasibility with permitted public test material; report positive/negative, replay, photo/video and failure cases separately. No personal face capture or raw-image persistence. This spike cannot itself authorize production identity acceptance. | CV implementation + QA |
| TRIP-LIFE01 | After identity contract approval: connect selection/consent/verification to existing Trip start/end APIs; honor server ACK, conflict/expired verification/retry and resume reconciliation. Speak the bundled greeting only after successful start. | Backend + Web/Flutter + QA |
| SIM-IGN01 | Explicit ignition simulation adapter for presentation, independently labelled in evidence; app open/close remains presence only. Physical car/motorcycle signals, stop confirmation and disconnected/offline reconciliation need their own approved adapter contract. | Product + Device/Integration + QA |
| TRIP-E2E01 | Real phone foreground GPS → backend persistence → live map, start/end/history/voice, then offline and terrain integration against their own gates. HERE free budget, retention/privacy and terrain mesh readiness remain separate. | QA + integration |

The next active engineering task is TRIP-ID00, not a fake successful face check. Hardware purchases, paid AWS activation, background tracking and new retention policy are not implicitly approved by this backlog.
