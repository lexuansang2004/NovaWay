# TRIP-ID00 — registered-driver verification contract candidate

2026-11-02; parent `623d87f`. Docs only. Owner requested completing the missing real functions without paid activation. This is a concrete design candidate, not approval to collect/store biometric references. Raw face image/video persistence remains prohibited.

## Existing source and conflict to resolve

- `docs/SRS.md` FR-BIOMETRIC-04 and `docs/ACCEPTANCE_CRITERIA.md` AC-BIOMETRIC-04 allow saved verification results only. `docs/DATA_MODEL.md` §2.4 explicitly has no face/binary column in any table.
- `apps/backend/src/biometric/providers/aws-rekognition-biometric.provider.ts:45` reads liveness Status/Confidence, not an enrolled reference. `apps/backend/src/biometric/biometric-provider.interface.ts` exposes createSession/verify. Mock acceptance is not identity evidence.
- `apps/backend/src/trips/trips.service.ts:53` requires consent, eligible vehicle and successful user/vehicle verification; `:99` already ends an owned active trip. End-trip UI can be implemented independently of a new face-reference policy.
- Apple Face ID authenticates the enrolled device user, not the identity of a separately registered NovaWay driver. Liveness, face similarity and actual vehicle ignition are three separate claims.

## Proposed free local implementation

Use a provider adapter backed by a loopback CPU inference worker with pretrained YuNet detection/alignment and SFace comparison, not training a model. No AWS session or paid service. Models are downloaded from the official OpenCV publisher with a pinned revision/checksum and license notices; no account data is sent to model hosting. Heavy CV stays outside the mobile core. This local presentation capability must be distinguished from a production anti-spoof attestation.

The OpenCV tutorial describes cosine 0.363 as a dataset example; it is not a measured NovaWay acceptance threshold. A calibration/replay/pose/lighting test gate must choose the actual threshold before claiming recognition quality. Similarity alone does not prove liveness. A random head-turn/pose challenge is a useful presentation control, not proof against every photo/video/deepfake attack. No automatic real production unlock on a weak/missing anti-spoof result.

## Owner decision ID-D01 — reference lifecycle (pending)

| Option | Concrete behaviour | Trade-off |
|---|---|---|
| A — temporary RAM reference (recommended for this presentation) | Explicit enrollment consent. Keep only a derived feature vector in the local worker memory, bound to authenticated user. Max 30 minutes, delete on expiry or explicit removal; worker restart loses every reference. Never write vector/frame to DB/file/log/storage/backup. Capture frames are processed transiently then released. | No persistent profile across restart; requires re-enrollment. RAM is still sensitive data and is not a promise about OS swap/core dumps. |
| B — persistent encrypted reference | Requires a separate approved DATA_MODEL/API/retention/key-management design, explicit retention/deletion period, backup policy and owner consent before implementation. No raw frames. | Convenient across restarts, but changes current result-only storage policy and adds biometric data lifecycle obligations. Not selected by default. |

Both choices preserve the raw-image prohibition. No enrollment reference, matching profile or migration is implemented by this document. General permission to operate the machine is not treated as proof that an unreviewed persistent biometric schema exists.

## Proposed workflow after ID-D01 is answered

1. Authenticate account and re-check eligible/active vehicle before any capture/provider request. Confirm enrollment consent separately from trip GPS consent. No gallery uploads/history of frames.
2. Create a short-lived challenge bound to account, vehicle and current session. Camera starts only from the enrollment/verification action; stop all tracks on cancel/unmount/logout/error. No canvas screenshots, saved thumbnails, body logs or external face uploads.
3. Require exactly one usable face; reject none/multiple/low-quality/expired/out-of-order frames and mismatched challenge/session. Capture buffers exist only while processing.
4. Enrollment writes the selected reference store only after its policy is approved. Verification compares fresh observations to that reference and checks the challenge. Output has status/reason/expiry, never images or vectors.
5. Backend alone creates the existing `biometric_verifications` success result when the selected capability's gates pass. Client boolean/score/user ID cannot authorize the trip. Bind proof to user+vehicle and preserve retry limits and verification expiry.
6. Trip starts only after consent, a valid fix and a valid server verification. On server ACK, start location sender and play the fixed greeting once. Unknown request outcome is reconciled before retry, never invented success.
7. Ending stops this device's sender immediately; server end acknowledgement/reconciliation determines trip status. App close, page hidden, zero speed and disconnection remain uncertain presence, not physical engine-off.

## Acceptance and evidence plan (product actual NOT_RUN)

| ID | Gate |
|---|---|
| AC-ID-01 | No face capture/provider call before account/vehicle checks and separate enrollment consent |
| AC-ID-02 | No raw frame/video file, DB column, request-body log, thumbnail, screenshot, upload to external inference or browser persistence |
| AC-ID-03 | Temporary reference expires/removes correctly, is isolated by account and disappears after worker restart; B cannot use A's profile |
| AC-ID-04 | Missing face/reference, different person, poor lighting/pose, multiple faces and replay fail closed; positive/negative datasets, thresholds and provenance reported separately |
| AC-ID-05 | Client spoofed score/result or old/wrong user/vehicle/session proof cannot mint a valid verification |
| AC-ID-06 | Camera tracks and temporary buffers are released on cancel/navigation/logout/error/timeout; no paid fallback |
| AC-ID-07 | Real matching success and liveness/anti-spoof evidence reported separately; demo success cannot certify production protection |
| AC-ID-08 | Start/end network failure, duplicate clicks, verification expiry, active-trip conflict and resume are reconciled without GPS before valid start or greeting before ACK |

Reference: [OpenCV face recognition tutorial](https://docs.opencv.org/4.x/d0/dd4/tutorial_dnn_face.html), [official SFace example](https://github.com/opencv/opencv_zoo/blob/main/models/face_recognition_sface/demo.cpp), [OpenCV Zoo model licenses](https://github.com/opencv/opencv_zoo). These sources describe mechanisms; they do not establish NovaWay accuracy, legal conclusions or production anti-spoof acceptance.

## Owner decision recorded 2026-11-02

ID-D01 resolved: **B, encrypted persistent derived reference;30 days from enrollment, early deletion any time**. The original options above remain design history. Implementation contract: [DRIVER_FACE_PROFILE_SPEC.md](DRIVER_FACE_PROFILE_SPEC.md). This authorizes that local lifecycle implementation; independent review and production gates remain pending. AC-ID-03 temporary RAM expectation is superseded by AC-PROFILE-02/03 for this selected option.
