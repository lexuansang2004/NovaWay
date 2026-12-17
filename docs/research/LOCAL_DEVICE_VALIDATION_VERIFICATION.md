# QA-DEVICE01 — actual laptop evidence, 2026-11-05

Author local QA; parent5df43c4; independent review pending. Actual and synthetic evidence below are separate. No travel/speed/terrain/depth certification.

| Evidence | Actual result |
|---|---|
| Windows inventory (read-only) | lfsvc running, Integrated Camera OK, no Sensor-class device listed. This inventory does not establish absence of all GNSS hardware. No setting changed. |
| Native Windows one-shot | Real Geolocator returned PositionSource=WiFi, reported accuracy69m, native speednull, age82ms. PositionStatus readout remained NotInitialized; do not interpret that status as a fresh continuous tracking proof. No latitude/longitude output or persistence. |
| Native Windows stationary series |5 actual queries in14.083s; all WiFi/69m,0 samples meeting product50m gate,0 usable speed values. Only1 unique measurement timestamp; relative change0m is repeated provider data, not five independent fixes or proof of0km/h. No OS access/settings change. |
| IAB, diagnostic origin5196 |60s actual watch:0 samples, error3 timeout, permission queryprompt. Camera permission request remained unresolved and was cancelled;0 browser camera images saved. This is INCONCLUSIVE, not device movement PASS. |
| IAB, existing app origin5173 | Corrected standalone GPS-only snapshot, same browser geolocation API,30s:0 samples, timeout3, permission queryprompt. No coordinates, credentials, HERE or trip request. Separates browser acquisition from backend/map code; exact host-permission/provider root cause remains NOT_VERIFIED. |
| Native camera first attempt |0 images. Installed OpenCV has no HighGUI; original cleanup also threw at destroyAllWindows, leaving initial RUNNING manifest. Process exited1; not counted as capture PASS. Preserved. Switched to existing Tkinter for the screened preview and guarded cleanup. |
| Native camera second attempt | Actual DirectShow640x480,3 environment JPEGs. Pinned YuNet plus Haar screens clear; CUA visually checked every still before pressing S. Scene had no people. Camera released=true and preview window disappeared after third save. No face enrollment or cloud upload. |
| Actual image measurements | Luminance115.43–115.64, Laplacian variance149.04–156.83,746–780 SIFT keypoints. Pair matches576/493/484, median image displacements0.116/0.387/0.381px. These are2D stationary-frame measurements, not camera baseline, meters, depth or mesh. |
| Target tests |10/10 Node/server/synthetic browser tests;5/5 Python guard/native-path tests. Browser tests use synthetic coordinates/deferred media, never actual sensors. Python tests inject fake detectors/model for failure routing; actual environment screen is separately measured above. |
| Root gates | lint/build/test exit0, web274/backend262; existing Fast Refresh/chunk-size warnings. No product app source, dependency/CI/API/schema/Flutter changed. |

Failures/corrections retained: a combined launch+public-face-sanity command was rejected by automatic review as "blocked by policy" (no more specific reason supplied). It did not run. The safer separate lab launch succeeded; public-face sanity NOT_RUN. Initial synthetic browser target9/10 had a test read request metadata before the asynchronous save completed; waiting for the actual saved UI state corrected the test, final10/10. Initial app-origin diagnostic did not load its module because the static gateway served.mjs as application/octet-stream; preserved and corrected in a fresh.js snapshot before measuring GPS. No browser privacy/security barrier was bypassed.

Tooling actual artifacts are outside Git under `novaway-device-validation-20261105`: run-1/gps-report-1.json, native-location-1.json, native-location-series-1.json, native-camera-1, native-camera-2/MANIFEST.json and image-motion-1.json. Same-app-origin diagnostic snapshots are separately frozen with hashes. No coordinate file, real face image/descriptor or private token is in the evidence. The private driver reference, account/vehicle, HERE key/cap and main checkout are unchanged.

The physical source currently supplies a coarse WiFi estimate, and the IAB browser path failed to acquire any fix. This does not establish a HERE rendering defect. Product accuracy remains50m and no fake/QA/IP coordinate or speed0 fallback is introduced. Browser Chrome comparison still requires a confidently identified NovaWay page; previous native-control URL-confidence rejection is not bypassed. Real travel requires physically moving a device; laptop remained stationary as the owner stated. Terrain mesh requires suitable overlapping translated views and scale/ground-truth checks, unchanged from RND-PH01 and8.x.

Primary references: [Windows Geolocator](https://learn.microsoft.com/en-us/uwp/api/windows.devices.geolocation.geolocator.getgeopositionasync), [PositionSource](https://learn.microsoft.com/en-us/uwp/api/windows.devices.geolocation.geocoordinate.positionsource), [W3C Geolocation](https://www.w3.org/TR/geolocation/), [Chrome Windows permissions](https://developer.chrome.com/blog/changes-location-permissions-windows). These explain API semantics, not NovaWay device accuracy or compliance.

Final lab restarted as run-2 with immutable source/asset snapshots; run-1 and its measurement report preserved. Source hashes, three JPEG hashes and camera-release record verified. Native PowerShell source manifest was assembled after its runs (current source unchanged), not represented as a pre-execution snapshot. Source/metadata evidence is not independent review. No Chrome NovaWay window was returned in the filtered inventory; Chrome comparison remains pending operator setup, not PASS.

## Chrome follow-up after owner setup, 2026-11-05

The preceding Chrome-pending statements describe the earlier attempt. The owner subsequently opened the exact lab URL in Chrome and confirmed readiness. CUA inventory returned one matching NovaWay lab window; its address bar and document both identified `http://127.0.0.1:5196/` before input. This resolves the previous target-identification blocker without bypassing it. Only the lab tab was operated; no browser/Windows privacy setting was edited and no location permission dialog was observed being accepted by the agent. The page reported permission `granted` during the measurement.

| Evidence | Actual Chrome result |
|---|---|
| Bounded native browser watch | 60006.2 ms, 4 valid-at-observation samples, 0 rejected; DATA_RECEIVED. Real `navigator.geolocation`, no sensor override or fixture. |
| Reported accuracy | 65–73 m; 0/4 samples met the unchanged product 50 m gate. Accuracy is provider-reported, not independently surveyed error. |
| Usable native speed | 0 samples; displayed unknown, no invented 0 km/h. The aggregate filters speed by accuracy and does not establish that every underlying raw speed was null. |
| Relative jitter | Maximum 4.3203 m from the first sample; stationary laptop, not physical travel or speed calibration. |
| Errors / freshness | Permission/unavailable/timeout counts 0/0/0; latest reported sample age 1861 ms at completion. Distinct measurement timestamps are not retained in this aggregate. |
| Export and shutdown | UI showed completed watch with Stop disabled, then confirmed aggregate saved. Camera remained off, 0 images in this browser run. No account, trip, HERE request or coordinate export. |

Evidence: external `run-2/gps-report-1.json`, SHA-256 `724deba858171ae7a7aa2cc451007e774dc27b26ecfd99fada978fdd1fcf69ea`; source identity is the pre-run frozen run-2 manifest. CUA inspected the real completion/saved UI. This is author QA evidence; browser version and an independent ground-truth position were not measured. No new software tests were run because only this evidence/plan documentation changed; the earlier 10/10 Node/UI, 5/5 Python and root gates apply to unchanged tooling source.

Chrome acquisition now succeeds while the earlier IAB path timed out. This comparison narrows the failure to differences in browser permission/provider paths; it does not prove the exact IAB cause, nor establish which location provider Chrome used. Native Windows separately reported WiFi. Real moving-speed validation and owner-scene 3D reconstruction remain pending physical translated views and suitable sensor evidence. The laptop can display an approximate current position; it has not demonstrated the accuracy/speed required to publish a real journey.
