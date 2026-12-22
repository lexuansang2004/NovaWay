# NovaWay — Review Notes v0.1

> Review vòng 1 của bộ tài liệu D0.2 (PRD, SRS, User Stories, Acceptance Criteria, Edge Cases, Risk Register, Data Requirements, API Requirements, Test Strategy). Đối chiếu thêm với `docs/future/TRUSTED_MOBILITY_VERIFICATION_LAYER.md` và `docs/future/OFFLINE_SYNC_ARCHITECTURE.md` (nằm ở nhánh `feature/quick-demo`, chưa có ở `docs/project-requirements`) và với chính kịch bản demo đã thuyết trình. Mục tiêu: bắt lỗi logic, edge case thiếu, rủi ro, và scope creep — theo đúng vai trò D0.5 trong `NovaWay_COMPLETE_MICRO_STEP_PLAN.md`.
>
> Không sửa code. Một số phát hiện nhỏ đã được vá trực tiếp vào `RISK_REGISTER.md`/`EDGE_CASES.md`/`SRS.md` (đánh dấu ✅ Đã sửa). Phát hiện lớn ảnh hưởng tới scope MVP được để nguyên, chờ quyết định ở D0.6 (đánh dấu 🔴 Cần quyết định).

## 1. 🔴 Phát hiện quan trọng nhất: tính năng "đầu tàu" của demo không có trong MVP requirements

Kịch bản demo đã thuyết trình và được duyệt đề tài xoay quanh **một câu chuyện cụ thể**: gắn định danh sinh trắc học (khuôn mặt) với đúng phương tiện, bao gồm cả trường hợp xe mượn (chủ xe phê duyệt người mượn, có thời hạn — "Chủ xe Trần Văn B phê duyệt Nguyễn Văn A, còn 24h"). Đây chính là điểm khác biệt được nhấn mạnh nhiều nhất khi trình bày.

Nhưng rà lại toàn bộ `docs/00_SOURCE_SUMMARY.md` → `docs/06_NEXT_STEP_D0_2_INPUT.md` (D0.1) và `PRD.md`/`SRS.md` (D0.2) vừa viết: **không có bất kỳ `FR-*` nào cho xác thực sinh trắc học (Face ID) hoặc mô hình uỷ quyền phương tiện (owner duyệt borrower, có thời hạn)**. `FR-AUTH` hiện chỉ là email/password + JWT thuần tuý; `FR-VEHICLE` chỉ có CRUD + chọn xe active, không có khái niệm "người mượn".

Đây không phải lỗi của bước D0.1/D0.2 — nguồn D0.1 (NotebookLM feedback, tech decisions) đơn giản là chưa từng đề cập tới nhánh tính năng này, nên nó bị rơi ra ngoài khi tổng hợp MVP scope.

**Rủi ro nếu không xử lý:** sản phẩm chính có thể "quên" mất đúng thứ đã thuyết phục giáo viên duyệt đề tài — MVP chỉ còn là một hệ thống theo dõi GPS + cảnh báo tốc độ chung chung, không còn điểm khác biệt "trusted mobility verification" đã pitch.

**Cần quyết định ở D0.6 (người dùng duyệt):**
- (a) Đưa "Biometric Vehicle Binding" + "Vehicle Authorization/Borrowing" vào MVP chính thức (thêm `FR-BIOMETRIC-*`, `FR-AUTHZ-*`, bảng `vehicle_authorizations` vào Data Requirements) — đúng tinh thần demo nhưng tăng scope so với bản D0.2 hiện tại.
- (b) Giữ nguyên MVP hiện tại (không biometric, không borrowing) cho giai đoạn kỹ thuật đầu, đưa 2 tính năng này vào Post-MVP ngay-sau-MVP (không phải Post-MVP xa như gamification) — cần ghi rõ lý do trong PRD để không bị hiểu nhầm là bỏ quên.

Không tự chọn thay ở review này vì đây là quyết định phạm vi sản phẩm, không phải lỗi kỹ thuật.

## 2. 🔴 Vehicle Owner / borrowing model chưa có entity nào trong Data Requirements

Hệ quả trực tiếp của mục 1: nếu (a) được chọn, `DATA_REQUIREMENTS.md` cần thêm tối thiểu:
- `vehicle_authorizations` (owner_id, vehicle_id, borrower_id, granted_at, expires_at, status).
- `biometric_verifications` (trip_id hoặc vehicle_id, verified_at, result) — lưu ý: **không lưu ảnh khuôn mặt thô** nếu không thực sự cần, chỉ lưu kết quả xác thực, để giảm rủi ro privacy/compliance.

Đây là điều D0.4 (Architecture) cần biết trước khi thiết kế schema thật ở step `1.2`.

## 3. ✅ Đã sửa — Idempotency chỉ được mô tả cho REST batch sync, chưa rõ cho realtime WebSocket

`FR-SYNC-02`/`NFR-SEC-02` mô tả idempotency theo `client_event_id` cho `/api/trips/sync`, nhưng `FR-REALTIME-01` (gửi qua WebSocket) không nói rõ cùng ràng buộc có áp dụng không. Nếu client mất ack rồi gửi lại cùng một event qua WebSocket, có thể tạo bản ghi trùng nếu constraint chỉ được enforce ở tầng application của endpoint REST, không phải ở tầng database.

**Sửa:** unique constraint `(user_id, client_event_id)` trên `raw_gps_events` phải là ràng buộc **database-level**, áp dụng cho mọi đường ghi dữ liệu (cả realtime lẫn batch sync), không phải logic riêng lẻ ở từng endpoint. Đã cập nhật `DATA_REQUIREMENTS.md` §2.5 và thêm `NFR-SEC-03` vào `SRS.md`.

## 4. ✅ Đã sửa — Rủi ro bị App Store/Play Store từ chối vì xin quyền "Always" location quá sớm

`FR-BGLOC-03` yêu cầu luồng xin quyền background/always trên iOS, nhưng chưa cảnh báo rằng Apple App Review thường từ chối app xin thẳng "Always Allow" ngay từ đầu mà không xin "While Using" trước và giải thích rõ lý do cần nâng cấp quyền. Đây là rủi ro launch thật, không chỉ là chi tiết UX.

**Sửa:** thêm risk `R-16` vào `RISK_REGISTER.md`; ghi chú thêm vào Edge Cases rằng luồng xin quyền phải theo 2 bước (When-In-Use trước, nâng cấp Always sau khi có lý do rõ ràng khi bắt đầu chuyến đi).

## 5. ✅ Đã sửa — SRS lẫn lộn giữa "trip" và "trip log"

`SRS.md` mục FR-TRIP-05 (bản gốc) viết "Mỗi chuyến đi được lưu thành một bản ghi trip log", nhưng `DATA_REQUIREMENTS.md` tách rõ `trips` (vòng đời, tạo lúc bắt đầu) và `trip_logs` (tổng hợp, tạo lúc kết thúc) — hai entity khác nhau. Cách viết cũ trong SRS gây hiểu nhầm là chỉ có một bảng.

**Sửa:** đã chỉnh lại câu chữ FR-TRIP-05 trong `SRS.md` cho khớp với `DATA_REQUIREMENTS.md`.

## 6. ✅ Đã sửa — Thiếu yêu cầu observability dù có hẳn 1 step riêng trong plan (9.1)

`NovaWay_COMPLETE_MICRO_STEP_PLAN.md` có step `9.1 chore/observability-baseline` (logging, metrics, health, debug checklist), nhưng `SRS.md` không có NFR nào về việc này — nếu không ghi từ D0.2, dễ bị quên tới tận khi code step 9.1 mới nhớ ra cần gì.

**Sửa:** thêm `NFR-OBS-01` vào `SRS.md` §2.

## 7. 🟡 Ghi nhận, chưa cần sửa ngay — Data Aggregation là một hướng tối ưu Post-MVP đáng cân nhắc

`docs/future/OFFLINE_SYNC_ARCHITECTURE.md` (nhánh demo) đề xuất gộp nhiều GPS event liên tiếp thành "khối" (block/session) thay vì lưu từng điểm rời rạc, để giảm dung lượng lưu trữ và băng thông sync. Quyết định D0.1 hiện tại (`raw_gps_events` từng dòng + TTL 30 ngày) là đủ cho MVP và không mâu thuẫn với ý tưởng này — data aggregation chỉ là một bước tối ưu **sau** khi có dữ liệu tải thật để biết có cần không.

**Không sửa ở D0.2** — ghi chú lại ở đây để D0.4 (Architecture) hoặc giai đoạn Post-MVP không phải phát hiện lại từ đầu.

## 8. 🟡 Ghi nhận — PRD nên nói rõ hơn nguồn dữ liệu cảnh báo địa hình ở MVP là mock/seed

`PRD.md` mục MVP Scope #7 ("Cảnh báo địa hình / AR Lite") không nói rõ rằng ở MVP, cảnh báo địa hình đến từ dữ liệu cấu hình/seed, không phải phát hiện thời gian thực bằng Computer Vision (điều này ĐÃ được nói rõ ở `DATA_REQUIREMENTS.md` §2.7, nhưng người chỉ đọc PRD có thể hiểu nhầm). Không phải lỗi sai, chỉ là thiếu nhất quán mức độ chi tiết giữa 2 tài liệu.

**Đề xuất:** khi có bản PRD v0.2, thêm một dòng làm rõ ngay trong MVP Scope #7. Chưa sửa ở review này để tránh chỉnh PRD nhiều lần trong cùng một vòng — gộp vào lần cập nhật PRD tiếp theo (sau khi mục 1 được quyết định, vì quyết định đó cũng ảnh hưởng cách viết lại mục này).

## 9. Kiểm tra không phát hiện vấn đề (để ghi nhận đã rà, không phải bỏ sót)

- Scope creep: rà lại toàn bộ `FR-*`/`AC-*` — không có mục nào lẽ ra thuộc Post-MVP/R&D bị lọt vào MVP (Kafka, Redis, App Attestation, gamification, crowdsourced trust, AR Mesh đều đã đúng ở Post-MVP/R&D).
- Terminology: không còn "gian lận"/"phạt nguội"/"NovaPay" ngoài các câu ví dụ "không được dùng từ này" (đã grep toàn bộ `docs/*.md` mới).
- Traceability: mỗi `FR-*` trong `SRS.md` đều có ít nhất một `AC-*` tương ứng trong `ACCEPTANCE_CRITERIA.md` và ít nhất một mục test trong `TEST_STRATEGY.md`.

## 10. Việc cần làm trước khi sang D0.4 (Architecture)

1. **Quyết định mục 1/2** (biometric + vehicle authorization) — việc quan trọng nhất, ảnh hưởng trực tiếp Data Model và API Contract ở D0.4.
2. Xác nhận các Open Questions còn treo ở `SRS.md` §6 (đặc biệt OQ-001 Flutter, OQ-005 tile provider) — D0.4 cần chốt trước khi thiết kế kiến trúc chi tiết.
3. Nếu chọn phương án (a) ở mục 1, cần một vòng D0.2 bổ sung (hoặc D0.3 riêng) để viết `FR-BIOMETRIC-*`/`FR-AUTHZ-*` đầy đủ trước khi coi Requirement Baseline sẵn sàng chốt ở D0.7.

## 11. ✅ Đã sửa — Tự rà D0.4: unique index cho idempotency trên bảng partitioned không thực sự chặn được trùng lặp

Bản đầu của `DATA_MODEL.md` §2.7 (`raw_gps_events`) dùng `CREATE UNIQUE INDEX ... ON raw_gps_events(user_id, client_event_id, received_at)` để enforce idempotency (NFR-SEC-03). Đây là lỗi thiết kế thật: PostgreSQL bắt buộc partition key (`received_at`) phải nằm trong mọi unique index của bảng partitioned theo range — nên nếu cùng một `client_event_id` được gửi lại với `received_at` khác (rất bình thường khi mobile retry sau vài giây/phút), index này coi đó là 2 dòng hợp lệ khác nhau, **không hề chặn trùng lặp** như tài liệu tuyên bố.

**Sửa:** tách idempotency ra một bảng riêng, không partition — `gps_event_dedup (user_id, client_event_id) PRIMARY KEY` — insert dùng `ON CONFLICT DO NOTHING` để phát hiện trùng trước khi ghi vào `raw_gps_events`. Cách này giữ đúng ràng buộc "không thêm Redis ở MVP" (TDR-004) vì chỉ dùng thêm 1 bảng Postgres nhỏ, không phải cache layer mới. Đã cập nhật `DATA_MODEL.md` §2.7 và §4 (cleanup job phải dọn cả bảng dedup).

Đây là ví dụ cụ thể cho lý do D0.5 (review) cần làm cả ở mức Architecture/Data Model, không chỉ ở mức PRD/SRS — lỗi kiểu này chỉ lộ ra khi viết DDL thật, không thấy được ở mức "yêu cầu" (`DATA_REQUIREMENTS.md` D0.2 chỉ nói "unique theo (user_id, client_event_id)" — đúng về mặt yêu cầu, nhưng cách hiện thực hoá ban đầu ở D0.4 lại sai).

## 12. ✅ Đã sửa — Tự rà trước khi code step 1.2: FK sequencing sai giữa `trip_logs` và `trips`

`NovaWay_COMPLETE_MICRO_STEP_PLAN.md` dòng `1.2` (trước khi sửa) ghi Target là "Migration users, vehicles, trip_logs draft". Nhưng `trip_logs.trip_id` là `NOT NULL UNIQUE REFERENCES trips(id)` (`DATA_MODEL.md` §2.6), và bảng `trips` lại `NOT NULL REFERENCES biometric_verifications(id)` (`DATA_MODEL.md` §2.5) — bảng `biometric_verifications` chỉ được migrate ở step `1.6`. Nghĩa là nếu làm đúng Target gốc của `1.2`, việc migrate `trip_logs` sẽ tạo FK trỏ tới bảng `trips` chưa hề tồn tại tại thời điểm đó → migration lỗi ngay khi chạy.

Cột **Commit** của chính dòng `1.2` đã ghi sẵn `"feat: add database schema for users and vehicles"` — không nhắc `trip_logs` — cho thấy đây là lỗi soạn thảo ở cột Target, không phải chủ đích ban đầu.

**Sửa:** `1.2` chỉ còn migrate `users` + `vehicles` (khớp đúng commit message có sẵn). `trips` + `trip_logs` dời sang migrate chung ở step `7.1 feat/trip-logs-api` — đúng lúc `trips` lần đầu được tạo (sau khi `vehicle_authorizations` ở `1.5` và `biometric_verifications` ở `1.6` đã tồn tại). Đã cập nhật `NovaWay_COMPLETE_MICRO_STEP_PLAN.md` (dòng `1.2`, `7.1`, và callout đầu file) và `DATA_MODEL.md` §3 (bảng ánh xạ step cho từng bảng, thay vì gộp cả 9 bảng vào step `1.2`). Ba bảng còn lại chưa có FK bị treo (`raw_gps_events`, `vehicle_mismatch_warnings`, `terrain_warnings`) vẫn để "step chưa chốt" — sẽ xác nhận khi tới gần các step tương ứng, không chặn baseline.

Người dùng đã xác nhận hướng sửa này trước khi code step `1.2`.

## 13. ✅ Đã sửa — Tự rà trước khi code step 3.1: cùng loại lỗi FK sequencing, lần này giữa `raw_gps_events` và `trips`

Khi §12 để lại `raw_gps_events` ở trạng thái "step chưa chốt, ứng viên: `3.1` hoặc `4.3`", chưa kiểm tra kỹ FK của chính nó. `raw_gps_events.trip_id` là `NOT NULL REFERENCES trips(id)` (`DATA_MODEL.md` §2.7), nhưng theo quyết định ở §12, `trips` chỉ được migrate ở step `7.1` — sau cả `3.1`. Nếu triển khai `raw_gps_events` ở `3.1` như dự kiến ban đầu, sẽ tạo FK trỏ tới bảng `trips` chưa tồn tại — hệt lỗi đã sửa ở §12, chỉ khác cặp bảng.

**Sửa:** vì `trips` chỉ phụ thuộc `biometric_verifications` (đã có từ `1.6`), không phụ thuộc `trip_logs`, nên tách `trips` ra khỏi `trip_logs` thay vì di chuyển cả cặp: migrate `trips` ngay ở step `3.1 feat/realtime-location-gateway` (chỉ tạo schema, phục vụ `raw_gps_events` — chưa có `TripsModule`/API thật, trip test cho việc verify step `3.1` sẽ tạo trực tiếp qua SQL cho tới khi `7.1` xây API); giữ `trip_logs` ở `7.1` như cũ vì không có bảng nào trước `7.1` cần nó. Đã cập nhật `NovaWay_COMPLETE_MICRO_STEP_PLAN.md` (dòng `3.1`, `7.1`, và callout đầu file) và `DATA_MODEL.md` §3.

Người dùng đã xác nhận hướng sửa này trước khi code step `3.1`.

## 14. ✅ Đã sửa — Tự rà trước khi code step 5.1: routing chưa từng có contract HTTP, dù đã được nhắc tới từ D0.4

`ARCHITECTURE.md` §3.2/§7 mô tả `RoutingProvider` (`getRoute(vehicleType, origin, destination)`, mock theo loại xe ở step `5.1`, thay bằng OSRM/GraphHopper thật ở `5.2`) từ D0.4, và `OQ-009` (`01_OPEN_QUESTIONS.md`) đã chốt "MVP dùng routing mock theo vehicle trước". Nhưng khác với mọi tính năng khác trong plan, routing chưa từng có: FR tương ứng trong `SRS.md`, endpoint trong `API_CONTRACT.md`, hay bất kỳ dòng nào trong `ACCEPTANCE_CRITERIA.md`/`EDGE_CASES.md`. Nếu code thẳng theo dòng plan `5.1` ("POST /routes/preview mock route motorcycle/car") mà không có contract chốt trước, request/response shape và quy ước lỗi sẽ do code tự quyết định — vi phạm nguyên tắc "docs là nguồn sự thật, code theo docs" đã áp dụng xuyên suốt dự án.

**Sửa:** thêm `SRS.md` §1.14 (FR-ROUTING-01/02/03 — endpoint preview, khác nhau theo vehicle type, chỉ owner/borrower hợp lệ mới xem được) và `API_CONTRACT.md` §10 `POST /api/routes/preview` (đẩy "Open Items for D0.7" cũ từ §10 xuống §11, cập nhật 1 tham chiếu nội bộ `xem §10` → `xem §11`). Không sửa `ACCEPTANCE_CRITERIA.md`/`EDGE_CASES.md` — phạm vi tối thiểu để unblock code, các tiêu chí "vehicle_id missing/forbidden, mock route pass" đã đủ chi tiết trong chính dòng `5.1` của `NovaWay_COMPLETE_MICRO_STEP_PLAN.md`.

Người dùng đã xác nhận hướng sửa này trước khi code step `5.1`.

## 15. ⏸️ Hoãn step 8.1 (`feat/ar-terrain-prototype`) — thiếu Unity + thiết bị AR thật

Step `8.1` yêu cầu dựng Unity AR Foundation prototype với test gate bắt buộc đo FPS, nhiệt độ, pin, và điều kiện ánh sáng yếu (`03_REQUIREMENT_DELTA_V0_2.md` §5.1, `04_TECH_DECISION_RECORD.md` TDR-003). Môi trường dev hiện tại không cài Unity/Unity Hub, và bản chất test gate này đòi hỏi đo trên thiết bị AR thật — không thể giả lập hay verify bằng CLI/browser automation như mọi step khác trong plan đã làm được.

**Quyết định:** hoãn step `8.1` cho tới khi có Unity + thiết bị AR thật để triển khai và verify đúng test gate; không scaffold code Unity chưa từng biên dịch/kiểm chứng để tránh nợ kỹ thuật giả. Đúng tinh thần tài liệu đã ghi: đây là nhánh R&D tách biệt hoàn toàn khỏi `apps/mobile`, không chặn phần còn lại của MVP. Tiếp tục với step `9.1` (Observability baseline).

Người dùng đã xác nhận hướng hoãn này.

## 16. ✅ Baseline AR Terrain Thesis Prototype tài liệu hoá — step `8.0` APPROVED (2026-08-24)

Sau khi trao đổi kế hoạch và chia sẻ thiết bị hiện có, người dùng xác nhận đã hội đủ điều kiện phần cứng từng ghi ở §15 để mở lại track `8.x`: MacBook Air M4 (Apple Silicon), iPhone 15 Pro Max (có LiDAR), và iPhone 11 Pro (dùng cho compatibility/failure-path fallback — thiết bị này **không có** LiDAR Scene Reconstruction). Unity Student **dự kiến đăng ký**, chưa xác nhận SheerID duyệt tại thời điểm ghi note này.

Đây được xác nhận rõ là một **prototype nghiên cứu độc lập phục vụ báo cáo hội đồng**, không phải mở rộng phạm vi sản phẩm NovaWay MVP. Phạm vi, thiết bị, hệ toạ độ/kiểm chứng độ chính xác, timeline (code freeze `2026-11-15`), evidence, rủi ro/fallback, chi phí, và Definition of Done đang được tài liệu hoá trong `docs/research/AR_TERRAIN_THESIS_BASELINE.md` (tài liệu mới, tạo ở step `8.0`) — **quyết định phạm vi của người dùng là dữ kiện thật, nhưng bản thân tài liệu này chỉ coi là đạt test gate sau khi Review Manager duyệt riêng.**

**Thay đổi cụ thể:**
- Step `8.1` gộp cũ (`feat/ar-terrain-prototype`) chia lại thành `8.0` (baseline tài liệu, APPROVED) → `8.1` (Unity/iOS toolchain smoke test) → `8.2` (LiDAR mesh capture) → `8.3` (`mesh_ar_local.ply`, AR-local, chưa georeference) → `8.4` (georeference logic — **hai giai đoạn:** (a) 05–18/10 triển khai + test bằng fixture/synthetic data, chưa tuyên bố hoàn thành georeference thực địa; (b) 19–25/10 dùng RTK field test lần 1 để tạo `mesh_enu.ply` thật đầu tiên + sidecar `transform_ar_to_enu.json` — đây mới là test gate thực địa thật của `8.4`, đồng thời là pilot của `8.5`) → `8.5` (independent accuracy validation chính thức, 09–15/11, RTK đợt 2 — Measurement Gate tách biệt Accuracy KPI) → `8.6` (performance & compatibility validation, **mandatory**, 26/10–08/11) → `8.7` (GLB export/demo hardening, stretch goal) — xem `NovaWay_COMPLETE_MICRO_STEP_PLAN.md`.
- Vị trí code đã chốt: `research/ar-terrain-unity/` (ngoài `apps/`), không dependency vào `apps/backend`/`apps/web`/`apps/mobile`/`packages/shared-types`, không backend/API riêng.
- Georeference: RTK đo 5 control point (dùng tính transform AR-local → ENU, rigid 6-DoF: rotation+translation, scale=1 cố định là primary — similarity/scale tự do chỉ là diagnostic phụ) + 3 checkpoint độc lập (chỉ dùng đánh giá sai số, không dùng khi tính transform) — tổng 8 mốc vật lý, cùng một phương pháp xác định tâm marker cho cả hai nhóm (decision gate riêng trước `8.4`). Accuracy KPI có 3 trạng thái loại trừ nhau (STRETCH PASS ≤5cm, PASS 5–10cm, FAIL >10cm), tách biệt khỏi Measurement Gate — không cam kết survey-grade.
- Export mesh hai giai đoạn: `mesh_ar_local.ply` (8.3, AR-local) → `mesh_enu.ply` georeferenced (8.4, bắt buộc cho Definition of Done). `mesh_enu.glb` là stretch goal (8.7), không được ảnh hưởng deadline PLY.
- Unity Student dự kiến đăng ký. Nếu SheerID duyệt → dùng Unity Student. Nếu không duyệt → kiểm tra Unity Personal eligibility/license terms **tại đúng thời điểm đăng ký** (không giả định trước là đủ điều kiện), chỉ dùng Unity Personal nếu đáp ứng; nếu không đáp ứng → dừng lại và báo Review Manager, **không** tự ý đổi stack (native ARKit/RealityKit) hoặc tự ý mua license (TDR-012).
- Không mua Apple Developer Program, không dùng cloud/VPS, không truyền RTK realtime vào ARKit, không phát hành App Store.
- Sprint R8 (`Abuse Protection Gaps & Mobile Error-Path Coverage`) giữ nguyên, không bị đổi tên hay dùng để chứa track này.

Cập nhật cross-reference ở `docs/03_REQUIREMENT_DELTA_V0_2.md` §5.1, `docs/04_TECH_DECISION_RECORD.md` (TDR-012 mới), `docs/ARCHITECTURE.md` §7, `docs/ACCEPTANCE_CRITERIA.md`, `docs/EDGE_CASES.md`, `docs/TEST_STRATEGY.md` §4, `docs/RISK_REGISTER.md` (R-20 mới), `docs/roadmap/OPEN_ITEMS_AFTER_MVP.md` §1 — không có mục nào trong số này thêm `FR-*`/bảng/endpoint mới vào scope MVP.

**Rework (Review Manager, 08/2026):** commit đầu tiên tài liệu hoá baseline này bị Review Manager yêu cầu REWORK — các lỗi đã sửa (amend cùng commit, không tạo commit mới): (1) baseline gốc viết như thể Unity Student đã có, trong khi người dùng mới chỉ dự kiến đăng ký — sửa toàn bộ thành "dự kiến", bỏ quyết định tự động chuyển native ARKit/RealityKit; (2) pipeline PLY/georeference mâu thuẫn (§9 cũ nói PLY đã áp transform ENU dù ghi georeference mới làm ở `8.4`) — tách rõ `mesh_ar_local.ply` (8.3) và `mesh_enu.ply` + `transform_ar_to_enu.json` (8.4); (3) khoá primary transform là rigid 6-DoF (scale=1), similarity/scale-tự-do chỉ là diagnostic; thêm decision gate bắt buộc trước `8.4` về phương pháp chọn tâm marker; (4) tách Measurement Gate (PASS/FAIL không phụ thuộc RMSE) khỏi Accuracy KPI (PASS/STRETCH PASS/FAIL theo RMSE); (5) tách step `8.6` cũ (gộp FPS/pin/nhiệt + iPhone 11 Pro + GLB) thành `8.6` mandatory (performance/compatibility) và `8.7` stretch (GLB riêng); (6) sửa `Packages/manifest.lock` → `Packages/manifest.json`+`Packages/packages-lock.json`, `MeshLast` → `MeshLab`, bỏ `scan_raw.usdz` chưa xác nhận triển khai, đổi tên file evidence sang `mesh_ar_local.ply`/`mesh_enu.ply`/`transform_ar_to_enu.json`/`scan_manifest.json`; (7) làm rõ TEST_STRATEGY.md: iPhone 15 Pro Max cho mesh/performance, iPhone 11 Pro chỉ compatibility; (8) xác nhận rõ trạng thái step `8.0` là **IN REVIEW**, không phải đã hoàn tất/đã pass, ở mọi nơi có nhắc tới.

**Rework vòng hai (Review Manager, 08/2026):** vẫn REWORK REQUIRED sau vòng một do 3 contradiction còn lại — đã sửa (amend cùng commit): (1) **timeline RTK/georeference không khả thi** — bản trước ghi `8.4` tạo `mesh_enu.ply` (05–18/10) rồi mới thuê RTK lần 1 (19–25/10), nhưng `mesh_enu.ply` cần control point RTK thật; sửa thành `8.4` có hai giai đoạn con: (a) 05–18/10 chỉ triển khai + test bằng fixture/synthetic data, chưa tuyên bố hoàn thành georeference; (b) 19–25/10 = RTK field test lần 1, tạo `mesh_enu.ply` thật đầu tiên, đồng thời là pilot của `8.5`; `8.6` mandatory dời vào đúng khung 26/10–08/11; `8.5` chính thức ở 09–15/11 cùng RTK đợt 2. (2) **Coordinate contract mơ hồ** — đổi "WGS84 → ENU → AR-local transform" thành hai luồng tách biệt (RTK WGS84→ENU; Unity AR-local→ENU), thêm công thức `p_ENU = R_AR_TO_ENU × p_AR + t_AR_TO_ENU`, quy định target axes x=E/y=N/z=U, bắt buộc ghi source axis convention + handedness của cả hai hệ (đổi handedness phải là bước riêng, không giấu trong rotation), và mở rộng `transform_ar_to_enu.json` thành schema đầy đủ (schema_version, source/target_frame, axis convention, handedness, matrix layout, transform direction, rotation, translation_m, scale_policy, wgs84_origin, height_type, units, created_at, source_commit; quaternion phải ghi rõ thứ tự component). (3) **Unity source-control quá hẹp** — "chỉ lưu C# script" sửa thành danh sách đầy đủ để tái tạo Unity project (scenes, prefabs, ScriptableObject, materials/shaders, reference images nhỏ, toàn bộ `.meta` tương ứng — nhấn mạnh không được xoá `.meta` của asset đang track — cộng `ProjectSettings/`, `Packages/manifest.json`+`packages-lock.json`, test code, `.gitignore`). Ngoài 3 mục chính, còn sửa thêm: (4) phát biểu toán học sai về similarity transform ("tự động kéo RMSE checkpoint xuống thấp" → sửa thành "fit trên control points để giảm residual control points, có thể làm checkpoint error tăng hoặc giảm, không đảm bảo RMSE thấp hơn"); (5) Unity license wording ở mọi nơi đổi thành "SheerID duyệt → Student; không duyệt → kiểm tra Unity Personal eligibility tại thời điểm đăng ký → chỉ dùng nếu đủ điều kiện → nếu không đủ điều kiện, dừng và báo Review Manager" (không còn khẳng định chắc "Personal nếu không duyệt" thiếu điều kiện); TDR-012 đổi "mất công sức đã đầu tư vào Unity project hiện tại" (sai vì chưa có Unity project) → "phát sinh chi phí chuyển stack nếu thay đổi sau khi triển khai Unity đã bắt đầu"; (6) Accuracy KPI đổi thành 3 trạng thái loại trừ nhau đúng ngưỡng (STRETCH PASS ≤5cm, PASS 5–10cm, FAIL >10cm) thay vì PASS ≤10cm chồng lấn STRETCH PASS ≤5cm; (7) đổi tiêu đề tài liệu baseline thành "Baseline Candidate v1.0", bỏ mọi chỗ gọi là "baseline chính thức" trong lúc chờ duyệt.

**Rework vòng ba (Review Manager, 08/2026) — PASS WITH REQUIRED FINALIZATION:** Review Manager xác nhận nội dung đã đạt yêu cầu về phạm vi/timeline/RTK/PLY-ENU/Accuracy KPI/license/source-control, chỉ còn 2 chỉnh sửa kỹ thuật bắt buộc trước khi APPROVED — đã sửa (amend cùng commit): (1) **bổ sung axis/handedness conversion tường minh vào coordinate contract** — công thức `p_ENU = R_AR_TO_ENU × p_AR + t_AR_TO_ENU` chưa đủ tái lập nếu khác handedness; sửa thành pipeline hai bước `p_AR_CANONICAL = C_AXIS × p_UNITY_AR` rồi `p_ENU = R_AR_TO_ENU × p_AR_CANONICAL + t_AR_TO_ENU` (§6), `R_AR_TO_ENU` bắt buộc determinant +1 (proper rotation, không chứa reflection), `C_AXIS` luôn phải lưu trong sidecar kể cả khi identity (kèm lý do); sửa thuật ngữ "trục Unity theo `ARWorldTrackingConfiguration`" (sai — đó là cấu hình ARKit native, không phải convention Unity thực tế sau lớp AR Foundation) thành ghi rõ convention thực tế sau AR Foundation; mở rộng `transform_ar_to_enu.json` (§9.2) thêm object `axis_conversion` (from/to_convention, matrix_3x3, matrix_layout, determinant, applied_before_rotation); cập nhật đồng bộ micro-step `8.4` và TDR-012. (2) **tách bug-fix ra khỏi branch `test/ar-terrain-performance-validation` (`8.6`)** — `8.6` giờ chỉ chứa FPS/pin/nhiệt/low-light/mất tracking/iPhone 11 Pro compatibility-only/regression/evidence; bug phát hiện từ RTK lần 1 phải sửa trên branch `fix/ar-terrain-<slug>` riêng, có micro-step/docs bổ sung nếu cần, tự pass test riêng rồi mới merge và chạy `8.6` — thêm quy tắc branch-scope này vào baseline §11 và micro-step plan.

Sau khi áp dụng đúng 2 finalization trên, đổi tiêu đề tài liệu từ "Baseline Candidate v1.0" → **"Baseline v1.0"**, và trạng thái step `8.0` từ IN REVIEW → **APPROVED / COMPLETED**, cập nhật đồng bộ ở `NovaWay_COMPLETE_MICRO_STEP_PLAN.md`, baseline header/status, `docs/roadmap/OPEN_ITEMS_AFTER_MVP.md`, và các cross-reference candidate/IN REVIEW khác. Lịch sử hai vòng rework trước (đoạn "Rework" và "Rework vòng hai" ở trên) được giữ nguyên, không xoá.

**Quyết định:** Review Manager approved step 8.0 on 2026-08-24 after two rework rounds and finalization of the axis-conversion contract and branch-scope rule.

**Trạng thái cuối: step `8.0` — APPROVED / COMPLETED.** Baseline `docs/research/AR_TERRAIN_THESIS_BASELINE.md` nay là baseline chính thức, là căn cứ để bắt đầu triển khai từ step `8.1`. Track này vẫn chưa có Unity project/C# nào được tạo, chưa merge vào `develop`/`main`.

## 17. 🔴 Xác nhận: `raw_gps_events` thiếu partition cho tháng hiện tại/kế tiếp — mọi insert GPS từ 08/2026 fail (step `9.3`, `fix/raw-gps-partition-availability`, 08/2026)

> Số thứ tự **§17** (không phải §16) — cố ý dành riêng: PR #73 (baseline AR Terrain, chưa merge) đã chiếm §16 trên branch của nó. §18 dành riêng cho việc renumber `docs/REVIEW_NOTES.md` §17 cũ (tạm) của nhánh `fix/e2e-golden-path-stability` sau khi rebase. Khi rebase các nhánh, giữ nguyên cả ba: §16 (AR Terrain), §17 (partition — mục này), §18 (E2E stabilization) — không đánh số lại, không gộp.

**Bối cảnh phát hiện:** khi triển khai `fix/e2e-golden-path-stability` (micro-step tạm gọi `9.3`, nay renumber thành `9.4` sau khi step này chiếm `9.3`), test đã sửa (chờ `location:broadcast` thay vì fixed-sleep — xem nhánh đó) timeout thay vì pass. Backend log tại chỗ (chạy thật, Postgres/PostGIS local qua Docker, mirror đúng cấu hình CI) cho thấy:

```
[WsExceptionsHandler] QueryFailedError: no partition of relation "raw_gps_events" found for row
```

Đối chiếu với log CI thật của PR #73 (job `E2E (Playwright, golden path)`, run `32703245501`, job `97358919768`, 2026-08-24) — **lỗi giống hệt, cùng khung thời gian với các lần gửi GPS trong test**:

```
2026-08-24 07:59:07 UTC ERROR:  no partition of relation "raw_gps_events" found for row
2026-08-24 07:59:07 UTC DETAIL:  Partition key of the failing row contains (received_at) = (2026-08-24 07:59:07.228578+00).
2026-08-24 07:59:07 UTC ERROR:  no partition of relation "raw_gps_events" found for row
2026-08-24 07:59:07 UTC DETAIL:  Partition key of the failing row contains (received_at) = (2026-08-24 07:59:07.529207+00).
```

**Root cause xác nhận (đọc code, không suy đoán):** migration `apps/backend/src/database/migrations/1721260000006-CreateRawGpsEventsTable.ts` (step `3.1`) tạo **đúng một** partition tĩnh:

```sql
CREATE TABLE raw_gps_events_2026_07 PARTITION OF raw_gps_events
  FOR VALUES FROM ('2026-07-01') TO ('2026-08-01');
```

`docs/DATA_MODEL.md` §4 mô tả một job `"raw_gps_cleanup"` (chạy daily, tạo partition tháng tiếp theo + DROP partition cũ) — nhưng grep toàn bộ `apps/backend/src` (loại trừ migrations/spec) cho `PARTITION OF|raw_gps_cleanup|createPartition|CronExpression|@Cron(` **không ra kết quả nào**: job này **chưa từng được implement**, chỉ tồn tại như mô tả thiết kế trong tài liệu. Hệ quả: bất kỳ insert nào vào `raw_gps_events` với `received_at` từ `2026-08-01` trở đi đều lỗi ở tầng database — đã âm thầm đúng như vậy từ đầu tháng 8, ảnh hưởng **mọi** trip có GPS (không riêng gì E2E), cả CI lẫn production/staging nếu đã deploy migration này mà chưa từng chạy job tạo partition thủ công.

**Diễn giải lại chẩn đoán trước đó (đính chính theo yêu cầu Review Manager):** đây là **nguyên nhân chính đã xác nhận** cho các lần fail `distance_km = 0` quan sát được ở PR #73. Race condition fixed-sleep trong `golden-path.spec.ts` (ghi ở nhánh `fix/e2e-golden-path-stability`, tạm §17 cũ trên branch đó, nay renumber `§18`) **vẫn là một điểm yếu đồng bộ hoá/observability có thật** — test cũ dùng `setTimeout` cố định thay vì chờ ack, nên dù partition có tồn tại, test cũ vẫn có thể flake nếu insert chậm hơn 300ms — nhưng **bằng chứng hiện tại chưa chứng minh nó tự nó gây ra các lần fail CI đã quan sát**, vì partition-missing đã đủ để giải thích 100% các lần fail đó (insert luôn thất bại ngay lập tức, không phải "chậm"). Việc fixed-sleep có còn là nguyên nhân độc lập hay không **sẽ chỉ được biết sau khi `9.3` (partition fix) merge và `9.4` (E2E fix, renumber từ `fix/e2e-golden-path-stability`) chạy lại để validate riêng phần đồng bộ hoá còn lại** — không tiếp tục khẳng định fixed-sleep là nguyên nhân chính cho tới khi có bằng chứng đó.

**Quyết định (Review Manager):** mở micro-step `9.3` (`fix/raw-gps-partition-availability`, ưu tiên trước `9.4`/E2E fix vì là prerequisite) — thêm migration mới (không sửa migration gốc `1721260000006`, vì có thể đã áp dụng ở môi trường thật) chứa một routine idempotent, concurrency-safe (advisory lock), dùng giờ database (không phải giờ máy chạy code), tạo partition tháng UTC hiện tại + kế tiếp nếu chưa có, nhận tham số reference date tuỳ chọn để test được biên giới tháng một cách xác định; gọi routine đó ngay trong migration (để môi trường đã deploy cũng được vá ngay) và từ một `PartitionMaintenanceService` (Nest lifecycle: gọi lúc bootstrap + định kỳ ~daily, clear timer lúc shutdown, `unref()` phù hợp, log rõ ràng không lộ secret). **Không** làm ở `9.3`: không thêm DEFAULT partition (có thể kẹt dữ liệu, chặn attach partition đúng sau này), không implement DROP partition cũ/dọn `gps_event_dedup` (giữ nguyên theo dõi riêng, không được coi là đã xong), không đổi `TripsService`/`RealtimeGateway`/GPS payload/API contract.

PR #73 (baseline AR Terrain, §16) và nhánh `fix/e2e-golden-path-stability` (§18, giữ nguyên chưa commit) đều giữ nguyên trạng thái hiện tại, không bị đụng vào bởi thay đổi này. Merge order bắt buộc: `9.3` (partition, branch này) → rebase + renumber + re-validate `9.4` (E2E, branch kia) → rồi mới quay lại PR #73.

**Rework (Review Manager, PR #74, 08/2026) — CHANGES REQUESTED, 3 lỗi chặn đã sửa (amend cùng commit `17c7a011`, không tạo commit mới):**

1. **Bootstrap phải fail-fast:** `PartitionMaintenanceService.ensurePartitions()` (bản đầu) bắt và nuốt mọi lỗi, nên `onApplicationBootstrap()` luôn "thành công" kể cả khi migration chưa chạy, hàm `ensure_raw_gps_partitions()` không tồn tại, hoặc DB role thiếu quyền — vi phạm đúng mục tiêu của `9.3` ("partition phải tồn tại trước khi backend nhận GPS traffic"). Sửa: đổi tên hàm nội bộ thành `ensurePartitionsOrThrow()` — log lỗi rồi **rethrow**; lệnh gọi lúc bootstrap để nguyên rethrow lan ra ngoài (bootstrap fail thật sự, Nest sẽ không khởi động thành công); **chỉ lên lịch `setInterval` định kỳ nếu bootstrap không throw**; lệnh gọi định kỳ (trong `setInterval` callback) tự `.catch()` để không tạo unhandled rejection và không crash app đang chạy — lỗi vẫn được log (đã log sẵn bên trong `ensurePartitionsOrThrow`), lần chạy định kỳ tiếp theo tự retry. Thêm 5 test: (a) bootstrap thành công → lên lịch interval; (b) bootstrap thất bại → reject, **không** lên lịch interval (advance timer nhiều ngày, không có lệnh gọi thêm); (c) lỗi ở lần gọi định kỳ chỉ log, không throw, interval vẫn sống cho lần retry kế; (d) shutdown clear timer; (e) `unref()` được gọi trên timer (spy trực tiếp `global.setInterval`, mock timer trả về có `unref: jest.fn()`).
2. **Partition bound phải tường minh UTC:** bản đầu cast `date` (`month_start`/`month_end`) thẳng sang literal trong `EXECUTE format(..., %L, %L)` — với cột partition key là `TIMESTAMPTZ`, Postgres diễn giải midnight của literal đó theo **`TimeZone` GUC của session gọi hàm**, không mặc định UTC; nếu session không phải UTC (không có gì trong app này ghim `TimeZone` của connection), bound bị lệch đúng bằng offset của session đó. Sửa: tính `lower_bound`/`upper_bound` tường minh dạng `(month_start::text || ' 00:00:00+00')::timestamptz` trước khi đưa vào `EXECUTE format`, neo cứng UTC bất kể session `TimeZone` là gì. Thêm assertion thật (không phải suy luận): dưới `SET LOCAL TIME ZONE 'Asia/Ho_Chi_Minh'`, insert `raw_gps_events` đúng `2026-08-01T00:00:00.000Z` và `2026-09-01T00:00:00.000Z` — cả hai đúng `tableoid` mong đợi (`raw_gps_events_2026_08`/`_09`) — xem script §3 ngay dưới.
3. **Test tích hợp thật phải được commit + chạy trong CI, không chỉ SQL thủ công:** thêm `apps/backend/scripts/verify-raw-gps-partitions.js` (script Node độc lập dùng `pg` trực tiếp — không phải `*.spec.ts`, vì Jest mặc định của `apps/backend` chạy trong job `node` của CI vốn không có Postgres thật, xem comment đầu file) + lệnh `pnpm test:partition-integration` (`apps/backend/package.json`) + một step mới trong `.github/workflows/ci.yml`'s job `e2e`, ngay sau "Run backend migrations" và trước "Start backend". Script xác nhận đủ (a) idempotency hai lần gọi liên tiếp; (b) partition tháng UTC hiện tại + kế tiếp tồn tại; (c) `reference_date` tương lai cố định (`2027-01-15`) tạo đúng partition; (d) 8 kết nối gọi đồng thời không lỗi/không trùng; (e)+(f) dưới session `TIME ZONE` khác UTC, insert đúng biên dưới + biên tháng kế tiếp route đúng `tableoid`, seed FK tối thiểu trong transaction rồi `ROLLBACK` — không để lại dữ liệu. Đã verify thật: script pass 2 lần liên tiếp trên DB mới migrate, và transaction rollback xác nhận không còn row nào sau khi chạy (`SELECT count(*) FROM raw_gps_events` = 0 sau script).

**Đính chính báo cáo (theo yêu cầu Review Manager):**
- PR trước rework này thực có **9 file thay đổi** (không phải "8" như một câu narration giữa chừng lỡ đếm nhầm trong báo cáo trước) — khớp đúng con số `git commit` đã báo (`9 files changed`).
- "5/5 local run pass" trước đây gộp nhầm một lần fail vào cùng câu với các lần pass. Số liệu chính xác, tách riêng: **5 lần chạy `golden-path.spec.ts` (không sửa) thành công** (2 lần trước khi tự đụng rate limit + 3 lần sau khi restart backend để reset rate limiter) và **1 lần chạy bị loại khỏi thống kê pass/fail** vì fail do `RATE_LIMITED` tự gây ra (test tự đăng ký user nhiều lần liên tiếp từ cùng IP trong lúc tôi lặp lại test thủ công nhiều lần nhanh) — không phải lỗi partition/`distance_km`, không được tính là một lần pass hay một lần fail có ý nghĩa với thay đổi code.
- Giữ nguyên đặt chỗ §16 (AR Terrain)/§17 (mục này)/§18 (E2E) — không đánh số lại.
- Không đụng vào worktree `fix/e2e-golden-path-stability` (step `9.4`) trong lần rework này.

## 18. 🔧 `golden-path.spec.ts` — khắc phục điểm yếu đồng bộ hoá fixed-sleep (step `9.4`, `fix/e2e-golden-path-stability`, 08/2026)

> Số thứ tự **§18** (không phải §17) — đúng như đã dành chỗ ở ghi chú §17 phía trên: §16 = AR Terrain (PR #73), §17 = partition fix (mục phía trên, đã merge `develop` qua PR #74), §18 = mục này. Step trước đây tạm gọi `9.3` trên nhánh này nay chính thức là **`9.4`** vì `9.3` đã bị chiếm bởi prerequisite hotfix partition ở trên.

**Bối cảnh phát hiện:** PR #73 (baseline tài liệu AR Terrain, `docs/ar-terrain-thesis-baseline` → `develop`, documentation-only, không đụng `apps/*`) bị chặn merge vì check CI `E2E (Playwright, golden path)` fail. Đã chạy lại 3 lần (1 lần gốc + 2 lần rerun). `distance_km = 0` xuất hiện lặp lại trên cả 3 lần chạy CI; locator trùng lặp (`getByText('Đang hoạt động')`, strict-mode violation) chỉ xuất hiện ở một lần thử (attempt) Playwright. Đối chiếu với 5 lần chạy liên tiếp của workflow `E2E on staging` (scheduled, nhắm `develop`'s tip `a963562` — cùng commit PR #73 dựa vào) trong cùng ngày: cả 5 lần đều fail vì **staging backend-health timeout** — đây là một sự cố khác, không tái hiện đúng lỗi `distance_km`/locator ở trên, nên **không được viện dẫn là cùng nguyên nhân hay bằng chứng bổ sung** (đã tự sửa nhận định này sau khi Review Manager chỉ ra ở vòng review trước).

**Đính chính chẩn đoán (theo quyết định Review Manager, sau khi §17 xác nhận nguyên nhân chính là thiếu partition):** nguyên nhân chính **đã xác nhận** cho các lần fail `distance_km = 0` quan sát được ở PR #73 là partition `raw_gps_events` bị thiếu (§17) — insert luôn thất bại ngay lập tức ở tầng database, không phải "chậm". Race condition fixed-sleep mô tả dưới đây **là một điểm yếu đồng bộ hoá/observability có thật** trong test (dùng `setTimeout` cố định thay vì chờ ack là sai về nguyên tắc, bất kể partition có tồn tại hay không), nhưng **không phải là nguyên nhân độc lập đã được xác nhận** của các lần fail CI lịch sử đã quan sát — vì thiếu partition một mình đã đủ giải thích 100% các lần fail đó. Mục §18 này khắc phục điểm yếu đồng bộ hoá đó như một cải thiện độc lập, đúng đắn về nguyên tắc test, không phải như một "fix" cho nguyên nhân đã xác nhận ở §17.

1. **`distance_km = 0` — điểm yếu đồng bộ hoá trong test:** `apps/web/e2e/golden-path.spec.ts` (dòng ~120–143) gửi 2 sự kiện `location:update` qua WebSocket, sau mỗi lần emit chỉ `await new Promise(r => setTimeout(r, 300))` rồi coi như đã ghi xong — không đăng ký listener cho `location:broadcast`/`location:rejected` trước khi emit, không có bất kỳ cơ chế chờ ack nào. Trong khi đó `RealtimeGateway.handleLocationUpdate` (`apps/backend/src/realtime/realtime.gateway.ts` dòng ~100–166) chỉ gọi `this.server.to(tripRoom(...)).emit('location:broadcast', ...)` **sau khi** `await this.gpsEventsService.recordEvent(...)` (ghi `raw_gps_events`) đã resolve — tức `location:broadcast` là tín hiệu đáng tin cậy duy nhất xác nhận đã persist, còn `setTimeout` cố định 300ms thì không (tải CI runner biến thiên). `TripsService.buildTripLog` (`apps/backend/src/trips/trips.service.ts` dòng ~204–227) tính `distance_km` bằng `COALESCE(ST_Length(ST_MakeLine(location::geometry ORDER BY event_timestamp)::geography) / 1000.0, 0) ... FROM raw_gps_events WHERE trip_id = $1` — tính từ các dòng **đã commit tại đúng thời điểm** `POST /trips/:id/end` được gọi, không chờ event nào đang inflight — nếu event thứ hai chưa kịp ghi, `ST_MakeLine` chỉ có 0–1 điểm, ra `distance_km = 0`. Đây là một race condition thật trong test, độc lập với sự cố partition — chỉ là chưa từng là nguyên nhân **duy nhất/đã chứng minh** của các lần fail lịch sử cụ thể đã quan sát.
2. **Locator `"Đang hoạt động"` strict-mode violation:** `apps/web/src/pages/VehiclesPage.tsx` có 2 nơi chứa cụm từ này — dòng 79 (đoạn mô tả tĩnh của trang: *"Thêm, sửa, xoá và chọn phương tiện đang hoạt động."*, luôn hiển thị) và dòng 137 (badge xe đang active, chỉ hiển thị sau khi bấm "Đặt đang dùng"). `getByText('Đang hoạt động')` mặc định substring + case-insensitive nên khớp cả hai. Vì đoạn mô tả tĩnh khớp ngay từ đầu (trước khi badge kịp render), hành vi thực tế phụ thuộc thời điểm poll của `expect().toBeVisible()`: có thể pass "may mắn" trên phần tử sai (đoạn mô tả) nếu poll trước khi badge mount, hoặc bắt strict-mode violation nếu cả hai cùng tồn tại ở một thời điểm poll — giải thích tại sao chỉ 1 trong nhiều lần thử lộ ra lỗi này rõ ràng.

**Điều kiện hoàn tất §18:** test đã sửa (chờ `location:broadcast`/`location:rejected` cho cả 2 GPS event, không dùng fixed-sleep, có timeout giới hạn + cleanup listener) phải nhận được cả hai broadcast, `distance_km > 0` trong response `end` (giữ nguyên assertion), và pass ổn định qua tối thiểu 3 lần chạy liên tiếp cùng môi trường local (rate-limit-safe, mỗi lần isolate test user) — chạy sau khi rebase lên `develop` đã có fix partition (§17/PR #74) để loại trừ nhiễu từ sự cố đã fix riêng.

**Quyết định (APPROVED bởi Review Manager):** micro-step `9.4` (`fix/e2e-golden-path-stability`, trước đây tạm gọi `9.3` trên nhánh này, nay renumber vì `9.3` đã bị chiếm bởi prerequisite hotfix partition §17) — chỉ sửa đồng bộ hoá trong chính test (`golden-path.spec.ts`): chờ `location:broadcast` xác nhận (hoặc fail sớm kèm `error_code` nếu nhận `location:rejected`) cho từng GPS event trước khi đóng socket, dùng timeout có giới hạn kèm thông báo chẩn đoán hữu ích thay vì `setTimeout` cố định; và đổi locator sang `page.getByText('Đang hoạt động', { exact: true })` (đã khoá — không còn để ngỏ 2 phương án). **Không đổi hành vi `TripsService`/`RealtimeGateway`** trừ khi chính test đã đồng bộ hoá vẫn phát hiện bằng chứng cụ thể về lỗi backend thật — nếu phát sinh, dừng lại và báo cáo trước khi sửa backend, không tự ý mở rộng phạm vi. Sự cố `E2E on staging` (staging backend-health timeout) được theo dõi tách biệt, ngoài phạm vi nhánh này — không chẩn đoán hay sửa hạ tầng staging ở đây.

**Xác thực Railway staging (cập nhật, 2026-08-25):** verify trên Railway staging thật cho step `9.4` được ghi nhận **DEFERRED — COST CONTROL / BILLING AVAILABILITY** (không phải PASS, không phải FAIL) — workspace Railway hết trial (từ ~2026-08-22), cả hai service `production` (`@novaway/backend`, `pretty-insight` Postgres) offline; xác nhận qua kiểm tra read-only: tồn tại lựa chọn "Downgrade to Free" ($0, không cần thẻ thanh toán), volume Postgres hiện tại 500 MB (đúng bằng giới hạn Free 0.5 GB, không vượt), nhưng compute hiện cấu hình 8 vCPU/8GB (vượt giới hạn Free 1 vCPU/0.5GB, cần scale xuống nếu downgrade).

Hai deadline tách biệt, không được gộp hay ngụ ý cái này xảy ra "trước" cái kia theo cách sai trình tự thời gian:
- **Data-retention decision gate: trước 20/09/2026** — deadline xoá dữ liệu volume theo chính sách retention hiển thị rõ trên dashboard Railway. Phải quyết định (nâng cấp plan trả phí, hoặc "Downgrade to Free" để giữ volume, hoặc chấp nhận mất dữ liệu) trước hạn này. **Checkpoint nội bộ đề xuất: không muộn hơn 10/09/2026**, để còn thời gian dự phòng nếu quyết định phải leo thang.
- **Demo deployment/validation gate: 25/10/2026 đến 15/11/2026** — đây là mốc thời gian dự thi/demo, xảy ra **sau** hạn xoá dữ liệu 20/09/2026, không phải điều kiện tiên quyết cho hạn đó. Hai mốc độc lập: quyết định retention phải xong trước 20/09; mốc demo là một ràng buộc lịch trình riêng, không liên quan tới việc dữ liệu volume còn hay mất.

Về dữ liệu hiện có trên staging: tài liệu dự án (`OPEN_ITEMS_AFTER_MVP.md` §R3) ghi nhận staging chưa từng nhận traffic thật, chỉ có seed data (~4 dòng `terrain_warnings`) và các trip test thủ công (vd. R3-1) — nhưng **số dòng thực tế trong database không thể xác minh** vì cả hai service đang offline lúc kiểm tra (không khởi động lại để xem, đúng theo giới hạn read-only). Do đó: **chấp nhận rủi ro mất dữ liệu chỉ hợp lệ nếu chủ sở hữu (owner) xác nhận dữ liệu hiện có là có thể tái tạo được/có thể bỏ** — không tự ý coi là "rủi ro thấp" chỉ dựa trên tài liệu thiết kế, vì tài liệu không thay thế được việc xác minh trực tiếp. Không click bất kỳ nút plan/billing/deploy/restart nào trong quá trình kiểm tra.

PR #73 (baseline AR Terrain) giữ nguyên trạng thái **content-approved nhưng chưa merge** — chỉ merge sau khi `9.4` merge vào `develop`, toàn bộ required check trên PR #73 (sau khi rebase) pass xanh, và Railway staging verification không còn ở trạng thái DEFERRED (hoặc Review Manager chấp nhận merge dù đang DEFERRED).

## 19. 🔧 Đính chính kiểm kê thiết bị AR: iPhone 16 Pro thay iPhone 15 Pro Max là thiết bị chính LiDAR (trước khi triển khai step `8.1`, `chore/ar-terrain-toolchain`, 08/2026)

**Bối cảnh:** baseline `8.0` (APPROVED 2026-08-24, §16 phía trên) và các cross-reference liên quan ghi nhận **iPhone 15 Pro Max** là thiết bị chính có LiDAR — cụ thể: `docs/research/AR_TERRAIN_THESIS_BASELINE.md`, `docs/03_REQUIREMENT_DELTA_V0_2.md`, `docs/04_TECH_DECISION_RECORD.md` TDR-012, `docs/TEST_STRATEGY.md` §4, `docs/RISK_REGISTER.md` R-20, `docs/roadmap/OPEN_ITEMS_AFTER_MVP.md`, `NovaWay_COMPLETE_MICRO_STEP_PLAN.md` (`docs/ARCHITECTURE.md` §7 chỉ mô tả track này ở mức tổng quát, không nêu tên thiết bị cụ thể, nên không cần đính chính). Trước khi bắt đầu triển khai step `8.1` (`chore/ar-terrain-toolchain`), chủ dự án đính chính kiểm kê thiết bị thật:

- **iPhone 16 Pro** là thiết bị chính LiDAR thật (không phải iPhone 15 Pro Max như baseline gốc ghi) — **hiện tạm thời không có sẵn**, đang do bạn của người dùng giữ, **chưa được kiểm chứng vật lý**. Không có test LiDAR/ARKit Scene Reconstruction nào từng chạy trên thiết bị này tính đến thời điểm ghi chú này.
- **iPhone 11 Pro** có sẵn vật lý ngay bây giờ. Được duyệt làm thiết bị vật lý riêng cho step `8.1` (Unity/iOS/Xcode/provisioning toolchain smoke test) — pass `8.1` trên thiết bị này **chỉ chứng minh toolchain hoạt động, không chứng minh và không thay thế yêu cầu LiDAR/ARKit Scene Reconstruction** của `8.2` trở đi. Thiết bị này **không bao giờ** được dùng để giả vờ tạo mesh LiDAR thật; vai trò compatibility/failure-path bắt buộc ở `8.6` giữ nguyên không đổi.
- **Galaxy Z Fold5** không thuộc baseline đã duyệt, không được dùng để kích hoạt bất kỳ triển khai Android/ARCore nào.

**Quyết định (Review Manager):**
1. Step `8.1` gate đổi thành: build qua Xcode, cài đặt và chạy trên **iPhone 11 Pro vật lý** trong ít nhất 60 giây — chỉ chứng minh toolchain Unity/iOS/Xcode/provisioning.
2. Thêm tiền đề bắt buộc trước step `8.2`: (a) lấy lại iPhone 16 Pro vật lý; (b) chạy lại một smoke test cài đặt/khởi chạy ngắn trên chính thiết bị đó; (c) thực hiện runtime Scene Reconstruction capability check. Không bắt đầu triển khai/kiểm chứng LiDAR nếu chưa có thiết bị.
3. Giữ nguyên không đổi: iPhone 11 Pro không bao giờ giả vờ tạo mesh LiDAR; test gate compatibility/failure-path bắt buộc vẫn ở `8.6`; toàn bộ coordinate contract, RTK (5 control + 3 checkpoint), công thức RMSE, PLY bắt buộc/GLB stretch, diện tích quét 10×10 m, và timeline tới code freeze 2026-11-15 không đổi.
4. Cảnh báo timeline mới: nếu iPhone 16 Pro chưa có mặt vật lý trước **2026-09-06/07**, đánh dấu track AR **AT RISK** và báo cáo Review Manager ngay — không dùng iPhone 11 Pro thay thế cho phần LiDAR dưới bất kỳ hình thức nào.
5. Quy ước đặt tên evidence prospective: các phiên đo LiDAR chính thức dùng `device_iphone-16-pro`/`iphone-16-pro`; evidence smoke test `8.1` dùng `device_iphone-11-pro`; **không bao giờ** gắn nhãn evidence của iPhone 11 Pro như thể là LiDAR evidence.

Đã cập nhật đồng bộ tại: `docs/research/AR_TERRAIN_THESIS_BASELINE.md` (§2, §4, §10, §11, §12, §13, §14, §15), `NovaWay_COMPLETE_MICRO_STEP_PLAN.md` (dòng tổng quan + step `8.1`/`8.2`/`8.6`), `docs/04_TECH_DECISION_RECORD.md` (TDR-012), `docs/TEST_STRATEGY.md` §4, `docs/RISK_REGISTER.md` R-20, `docs/roadmap/OPEN_ITEMS_AFTER_MVP.md`, `docs/03_REQUIREMENT_DELTA_V0_2.md`. Các mục lịch sử trước đó (§15, §16 và các "Rework" con của nó, §17, §18) **giữ nguyên, không sửa, không xoá** — chúng phản ánh đúng thông tin tại thời điểm được ghi; mục §19 này là bản đính chính bổ sung, không viết đè lịch sử.

Không có code nào được viết cho mục này — đây thuần tuý là sửa tài liệu trước khi triển khai `8.1` (đúng nguyên tắc `AGENTS.md`: không code trước khi tài liệu cập nhật). Không có thay đổi nào trong `apps/backend`, `apps/web`, `apps/mobile`. Chưa tạo Unity project. Chưa bắt đầu step `8.2`.

## 20. Windows-first được chủ dự án đồng ý; giữ gate Mac/iOS/LiDAR riêng (2026-09-04)

**Nguồn quyết định:** chủ dự án xác nhận hiện chưa có Mac và đồng ý làm trên Lenovo + chuẩn bị iPhone 11 Pro trước; khi có Mac sẽ báo để chuyển sang Mac/iPhone 16 Pro. Đây là thay đổi cách triển khai, không thay đổi mục tiêu nghiên cứu. Email do người dùng cung cấp ngày 2026-09-03 xác nhận Unity Student subscription ACTIVE; activation trên máy chưa được chứng minh từ email này.

**Đính chính kỹ thuật:** Unity Editor có thể tạo/compile/chạy project trên Windows. Mac/Xcode cần cho build/ký/cài iOS locally, không phải điều kiện bắt buộc để tạo mọi project Unity. Giới hạn Windows docs-only trước đây trong baseline §4 được thay thế bằng quyết định này. Các ghi nhận lịch sử §15–19 được giữ nguyên; §20 là căn cứ hiện tại cho availability, license và dependency của toolchain.

**Quyết định triển khai:**

1. `8.1a` trên branch hiện có `chore/ar-terrain-toolchain`: Unity 6.3 LTS Windows bootstrap, một scene không-AR tối thiểu, exact Editor patch/package lock và source-control đầy đủ. Commit dự kiến đổi thành `chore: add ar terrain unity windows toolchain smoke test`; chưa commit trong lần cập nhật tài liệu này.
2. `8.1b` là micro-step riêng, branch dự kiến `chore/ar-terrain-ios-toolchain`, commit `chore: add ar terrain unity ios toolchain smoke test`. Chỉ mở sau khi `8.1a` được review/merge và người dùng xác nhận có Mac; cùng project được mở lại trên Mac, không tạo project thay thế.
3. `8.1a` gate: license tại máy hợp lệ, Editor import/compile không lỗi, scene camera/light/cube/nhãn smoke chạy Play Mode ≥60 giây, đóng/mở lại thành công, evidence Windows đúng nguồn. `8.1b` gate: build/ký/cài/chạy iPhone 11 Pro thật ≥60 giây qua Xcode; lặp install/launch trên iPhone 16 Pro trước `8.2`. Hai kết quả độc lập; cả hai phải đạt mới đóng nhóm `8.1`.
4. Chưa có Mac: iPhone 11 Pro chỉ chuẩn bị model/iOS/dung lượng/cáp phù hợp. Không tuyên bố build/cài iOS từ Windows, không dùng iPhone 11 Pro thay LiDAR. `8.2` vẫn cần `8.1b` PASS, iPhone 16 Pro vật lý và runtime Scene Reconstruction capability check.
5. Không có PLY/georeference/AR Foundation/ARKit/LiDAR implementation trong `8.1a`. Phần PLY/transform/RMSE thuần dữ liệu có thể tách thành micro-step Windows độc lập và duyệt trước khi code; không bỏ decision gate marker-center picking, không khoá convention AR runtime từ fixture.
6. Giữ nguyên 10×10 m, 5 control + 3 checkpoint độc lập, WGS84→ENU và `C_AXIS`→rigid 6-DoF/scale=1, Measurement Gate/Accuracy KPI, PLY bắt buộc/GLB stretch, không App Store/RTK realtime/cloud dependency. Không lấy dữ liệu tổng hợp hoặc FPS PC làm kết quả LiDAR/RTK/iPhone.
7. Lịch gần nhất **AT RISK**, không còn giả định Mac đã sẵn có. Checkpoint thiết bị gốc được làm rõ: chậm nhất 06/09, mục tiêu mesh nhỏ thật đầu tiên 07/09. Đây không phải cam kết giao máy của người dùng. Khi có thiết bị phải đánh giá lại lịch; không lùi ngầm code freeze 15/11, RTK cuối tháng 10 hoặc thay buổi đo bằng mô phỏng.
8. Chi phí phần mềm hiện tại: dùng Student đã ACTIVE, không mua Pro/trial/Apple Developer/Mac cloud. Mọi đề xuất thuê/mua thiết bị phát sinh cần chủ dự án quyết định riêng. Railway DEFERRED và các mốc retention đã ghi ở §18 không thay đổi.

**Trạng thái lúc cập nhật:** chỉ tài liệu và cài Hub trên máy, chưa tạo Unity project/C#, chưa chạy Editor/iPhone/LiDAR. Unity Hub 3.21.1 (Windows package 3.21.1.65535) đã cài thành công qua WinGet `Unity.UnityHub`, nguồn installer Unity được kiểm tra SHA-256; chưa xác nhận Student activation trong Hub. `8.1a` đang chuẩn bị, `8.1b` chờ thiết bị, không bước nào được đánh dấu PASS từ việc cài Hub.

**Bảo toàn:** mở rộng 8 file đính chính thiết bị đang uncommitted trong cùng worktree, không discard/stash/rebase nội dung của agent trước; thêm checklist `docs/research/AR_TERRAIN_WINDOWS_FIRST_HANDOFF.md`. Không sửa `apps/*`, không kéo/đổi dirty local `develop`, không commit/push/merge hoặc thay PR #71.

**Cập nhật chuẩn bị tạo project (2026-09-04):** người dùng đã đăng nhập Hub, ảnh Licenses hiển thị Unity Student (ngày hết hạn chưa xác minh). Ảnh Installs báo Unity 6.3 LTS `6000.3.23f1` Install complete; kiểm tra read-only xác nhận Editor executable tồn tại. Người dùng đã chọn template **Core → Universal 3D (URP)** cho scene không-AR, chưa bấm Create project tại thời điểm ghi nhận. Chuẩn bị Location `D:/CaNhan/myProject/NovaWay/.claude/worktrees/chore-ar-terrain-toolchain/research`, Project name `ar-terrain-unity`; không tạo repository/cloud service mới qua Hub, không bật AI Assistant/Unity CLI. Package versions sẽ được kiểm tra/ghim sau import; không coi cài Editor hoặc chọn template là `8.1a` PASS. Hướng dẫn thao tác và trạng thái mới nhất ở `docs/research/AR_TERRAIN_WINDOWS_FIRST_HANDOFF.md`.

## 21. Windows Editor smoke đã chạy; `8.1a` chờ source review/PR gate, `8.1b` vẫn chờ Mac (2026-09-05)

**Kết quả thực tế sau §20:** người dùng đã tạo project `research/ar-terrain-unity/` bằng Unity `6000.3.23f1` (revision `09d2ecc7fb28`), template Universal 3D/URP `17.3.0`. Hub hiển thị Unity Student và Editor đã mở project thành công. Scene `ToolchainSmoke` có camera, directional light, cube và nhãn `NovaWay - Toolchain Smoke / Non-AR test`. Người dùng xác nhận đã chạy Play Mode ít nhất 60 giây, stop/save, đóng/mở lại và chạy lại; ảnh lần chạy sau cho thấy cube/nhãn hiển thị và Console 0 error/0 warning. Thời lượng này là xác nhận của người dùng, không phải video/timer tự động. Kiểm tra bổ sung bằng Editor batch mode ngày 05/09 import/compile và thoát thành công với return code 0.

**Source-control audit:** đã thêm `.gitignore` riêng cho Unity để bỏ `Library/`, `Temp/`, `Obj/`, `Logs/`, `Build/`, `Builds/`, `UserSettings/` và file IDE sinh tự động; `.gitattributes` giữ Unity text ở LF khi chuyển Windows/macOS và bảo toàn asset nhị phân. `Assets/` không thiếu `.meta`, không có `.meta` mồ côi; `Visible Meta Files`, `Force Text`, `Packages/manifest.json`, `Packages/packages-lock.json` và exact Editor patch đều có. Manifest/source không chứa AR Foundation, ARKit hoặc LiDAR implementation; `UnityConnectSettings` đang disabled. Audit phát hiện build scene còn trỏ tới `SampleScene`; sau khi Unity đã đóng, đã sửa `EditorBuildSettings.asset` sang đúng path/GUID của `ToolchainSmoke`.

**Sự cố phải giữ trong evidence:** lần import đầu có out-of-memory/VirtualArtifacts khi RAM trống rất thấp; sau khi người dùng đóng ứng dụng khác và mở lại thì import/chạy được. Một lần mở lại có cảnh báo VS/Unity messaging không bind được UDP `56202`; read-only diagnostics cho thấy port thuộc excluded UDP range của Windows. Ảnh cuối có Console sạch nhưng không đủ chứng minh điều kiện port đã tự hết vĩnh viễn. Không sửa firewall/port reservation, không xoá Library và không nâng Editor để che sự cố.

**Giới hạn kết luận:** evidence Windows được giữ ngoài Git và gắn đúng nhãn không-AR. Kết quả trên chưa chứng minh build/cài iOS, iPhone, ARKit Scene Reconstruction, LiDAR, RTK, FPS/pin/nhiệt mobile. Chưa commit/push/merge; `8.1a` chỉ được đóng sau source review và required PR checks, còn `8.1b` vẫn chờ Mac. Không sửa `apps/*`, không chạm PR #71 và không phát sinh phí.

## 22. PR #76 (`8.1a`) — CHANGES REQUESTED bởi Review Manager, rework đã áp dụng (2026-09-05)

**Bối cảnh:** PR #76 (commit `3d8cfb4`) được mở cho `8.1a` sau §20/§21, tất cả required GitHub check đã xanh. Review Manager tự kiểm tra độc lập commit, PR, evidence bên ngoài, và chính Unity project cục bộ, xác nhận PR tồn tại/target đúng `develop`, check xanh, evidence screenshot khớp SHA-256 với `RUN_RECORD.md`, một lần batch-mode import/compile độc lập thoát mã 0, `apps/*` nằm ngoài PR, và không có tuyên bố sai về iOS/LiDAR/RTK — nhưng ra verdict **CHANGES REQUESTED**, chưa merge, với 5 nhóm phát hiện phải sửa trước khi review lại.

**Phát hiện 1 — bất ổn khi mở lại project:** mở project đã commit bằng Unity `6000.3.23f1` (batch mode, `-quit`, chờ đúng process thoát, log riêng biệt) ghi đè `ProjectSettings/ShaderGraphSettings.asset`, thêm một khoảng trắng cuối dòng vào `m_Name:` và `m_EditorClassIdentifier:` (giá trị chuỗi rỗng) — làm worktree dirty ngay sau một lần reopen thành công, dù không có lỗi import/compile nào. Đã tái hiện độc lập từ trạng thái sạch thật (xoá `Library/Temp/Logs/UserSettings` trước khi mở) và từ trạng thái đã có `Library` (mở lần hai) — cả hai cho cùng một diff, ổn định, xác định (không phải race condition ngẫu nhiên). Đây là hành vi serializer YAML canonical của chính Unity cho field chuỗi rỗng trên asset dạng MonoBehaviour/ScriptableObject, không phải lỗi ngẫu nhiên hay do máy.

**Quyết định kỹ thuật:** thay vì liên tục xoá khoảng trắng mà Unity sẽ tự thêm lại ở lần mở kế tiếp (vòng lặp vô ích), chấp nhận chính bản serialize canonical của Unity (có khoảng trắng cuối dòng) làm nội dung commit chuẩn cho `ShaderGraphSettings.asset` — đã verify hai lần mở liên tiếp sau đó (một từ `Library` sạch, một từ `Library` đã có) đều không tạo thêm sai khác nào so với bản đã commit. Vì `git diff --check` mặc định coi khoảng trắng cuối dòng là lỗi, thêm attribute `-whitespace` (unset hoàn toàn kiểm tra whitespace của git, không chỉ tắt riêng `trailing-space`) trong `research/ar-terrain-unity/.gitattributes`, giới hạn đúng phạm vi các phần mở rộng YAML MonoBehaviour/ScriptableObject của Unity (`*.unity`, `*.prefab`, `*.asset`, `*.mat`, `*.controller`, `*.anim`, `*.overrideController`, `*.physicMaterial`, `*.physicsMaterial2D`, `*.renderTexture`, `*.spriteatlas`, `*.terrainlayer`, `*.guiskin`, `*.preset`, `*.playable`, `*.mask`, `*.brush`, `*.flare`, `*.fontsettings`) — không đổi whitespace behavior toàn repo, không đụng tới các đuôi mã nguồn/shader/JSON khác đã có rule `text eol=lf` riêng. Đã verify `git diff --check` (cả staged lẫn unstaged) pass sau thay đổi này, đồng thời hai lần mở lại liên tiếp vẫn giữ `git status` sạch — hai điều kiện được thoả đồng thời, không đánh đổi cái này lấy cái kia.

**Phát hiện 2 — dọn template onboarding không liên quan tới smoke scene:** xác nhận qua kiểm tra tham chiếu GUID rằng `Assets/Readme.asset`, `Assets/TutorialInfo/` và `Assets/Scenes/SampleScene.unity` không được bất kỳ asset nào khác (kể cả `ToolchainSmoke.unity`, `ProjectSettings/*`) tham chiếu tới — xoá theo đúng cặp asset + `.meta`. TextMesh Pro và Input System **giữ nguyên**, vì kiểm tra dependency xác nhận `ToolchainSmoke.unity` dùng TextMeshPro cho label và `ProjectSettings/EditorBuildSettings.asset` (`com.unity.input.settings.actions`) tham chiếu đúng GUID của `InputSystem_Actions.inputactions` — cả hai thật sự cần thiết, không xoá thêm.

**Phát hiện 3 — evidence phải tái tạo được:** manifest nguồn (danh sách file đã review + SHA-256 + thuật toán/định dạng dòng + checksum của chính manifest + commit head cuối cùng) sẽ được thêm vào evidence bên ngoài Git sau khi rework này có commit/PR head cuối cùng — không commit screenshot/log/license/machine ID vào Git; xem cập nhật ở `docs/research/AR_TERRAIN_WINDOWS_FIRST_HANDOFF.md` cho đường dẫn/checksum cụ thể.

**Phát hiện 4 — tách rõ các lớp trạng thái, không gộp:** Windows Play Mode thủ công = **user-reported/manual-observed** (không tự động, không phải agent chạy); batch-mode import/compile = **agent-executed automated local check** (agent tự chạy Unity `6000.3.23f1` batch mode, có log/exit code làm bằng chứng); required GitHub checks = **PASS**; Review Manager = **CHANGES REQUESTED** cho tới khi rework này được review lại; merged = **NO**; `8.1b`/iOS/LiDAR/RTK = **NOT RUN**. Không gọi `8.1a` là DONE/PASS cho tới khi Review Manager duyệt lại rework này.

**Bảo toàn:** không force-push, không rewrite history, không sửa `apps/*`, không đụng dirty local `develop` (bao gồm `apps/mobile/macos/Flutter/GeneratedPluginRegistrant.swift`), không chạm PR #71. Rework thêm bằng commit mới trên cùng branch `chore/ar-terrain-toolchain`, giữ nguyên commit `3d8cfb4` đã publish.

## 23. Sửa phạm vi manifest (tránh vòng lặp tự tham chiếu) và đánh số lại §3 trùng lặp trong handoff doc (2026-09-05)

**Bối cảnh:** sau khi §22 áp dụng rework (commit `3e77992`) và một commit tài liệu tiếp theo `802c992` ghi lại đường dẫn/checksum của `SOURCE_MANIFEST.md`, Review Manager phát hiện `SOURCE_MANIFEST.md` tự gọi mình là đại diện cho "Final PR head commit" trong khi nó chỉ thực sự hash nội dung tại `3e77992` — validate thủ công đúng đắn cho thấy có sai lệch đúng một file so với `802c992` (`docs/research/AR_TERRAIN_WINDOWS_FIRST_HANDOFF.md`, vì file này bị sửa thêm ở `802c992` sau khi manifest đã được tạo). Đây là hệ quả trực tiếp của một vòng lặp tự tham chiếu: manifest phải hash một tài liệu Git đang chứa chính checksum của manifest đó.

**Sửa phạm vi:** đổi `SOURCE_MANIFEST.md` để tuyên bố rõ nó chỉ đại diện cho **đúng một commit `3e77992`** ("code-bearing rework commit covered by this manifest"), không phải PR head cuối cùng; nêu rõ `802c992` và mọi commit tài liệu sau đó nằm ngoài phạm vi, có chủ đích, để tránh vòng lặp tự tham chiếu nói trên.

**Phát hiện thêm trong lúc sửa (không phải yêu cầu ban đầu, nhưng phải sửa vì ảnh hưởng tính đúng đắn của manifest):** khi validate lại 141 dòng của manifest so với nội dung blob Git thật (`git show 3e77992:<path>`), phát hiện **9/141 dòng sai** — không liên quan gì tới việc đổi phạm vi ở trên, mà vì bản thảo đầu tiên của manifest hash trực tiếp file trên đĩa (working tree) thay vì nội dung blob Git; trên máy Windows này, `core.autocrlf` và rule `eol=lf` riêng của `research/ar-terrain-unity/.gitattributes` khiến bytes trên đĩa của một file vừa `git add` có thể khác bytes đã chuẩn hoá mà Git thực sự lưu trong object database — sai lệch này **không** hiện ra qua `git status` (so sánh index/blob, không so sánh bytes trên đĩa). Đã sửa bằng cách hash lại toàn bộ 141 file từ `git show 3e77992:<path>` (không phụ thuộc cấu hình máy đang checkout), rồi verify độc lập hai lần (một lần khi tạo, một lần so khớp lại riêng biệt) — cả 141 dòng khớp, 0 sai lệch. Đã ghi rõ phương pháp này (và lý do) ngay trong manifest để không lặp lại nhầm lẫn ở các evidence sau này.

**Checksum manifest cuối cùng (sau cả hai sửa đổi trên):** `3a7d31fa56b4a4c110133cf8d8d7307f207c2312b8620d2defd5f53e125bd18e` (thay cho `c27303d682bd91f1ad1810d218cf5eb6553c09cb4c97971649aa93302f43cddc` cũ). Đã cập nhật `docs/research/AR_TERRAIN_WINDOWS_FIRST_HANDOFF.md`, `RUN_RECORD.md` bên ngoài Git, và mô tả PR #76 cho khớp — tất cả đều nói rõ manifest chỉ đại diện cho `3e77992`, không phải PR head cuối cùng.

**Đánh số lại §3 trùng lặp:** `docs/research/AR_TERRAIN_WINDOWS_FIRST_HANDOFF.md` khi thêm mục "Rework" ở §22 đã vô tình đặt trùng số `## 3` với mục "iPhone 11 Pro trong lúc chưa có Mac" đã có sẵn. Đã chuyển mục Rework xuống cuối tài liệu thành `## 8`, giữ nguyên `## 1`–`## 7` không đổi, và cập nhật hai tham chiếu nội bộ `(xem §3 dưới)` → `(xem §8 dưới)`/`(§8)`. Xác nhận numbering hiện tại 1–8 liên tục, không trùng.

**Không lặp lại phần điều tra kỹ thuật Unity đã pass ở §22** (hai lần mở lại liên tiếp, asset/`.meta`, build scene, `apps/*`, GitHub CI) — các phát hiện này chỉ là sai sót tài liệu/evidence, không phải phát hiện kỹ thuật mới về Unity.

## 24. Review Manager APPROVED, PR #76 squash-merge vào `develop` — step `8.1a` COMPLETED (2026-09-05)

**Xác nhận độc lập cuối cùng của Review Manager** trước khi cho phép merge, dựa trên chính commit `ad260c4` (rework thứ hai, §23):

- PR #76: state OPEN → **MERGED**, target `develop`, mergeable/CLEAN trước khi merge.
- Required GitHub checks (`Backend + Web + shared-types`, `E2E (Playwright, golden path)`, `Mobile (analyze, test)`, `Vercel`): tất cả **PASS**.
- `SOURCE_MANIFEST.md` (evidence ngoài Git, phạm vi giới hạn đúng commit `3e77992` theo §23): 141/141 hash blob Git khớp, 0 file thiếu/thừa so với path list, self-checksum khớp, checksum file ngoài `3a7d31fa56b4a4c110133cf8d8d7307f207c2312b8620d2defd5f53e125bd18e` xác nhận đúng.
- Xác minh Unity độc lập, **sau merge**, từ một worktree cô lập tạo mới từ `origin/develop` (không phải branch cũ của PR): hai lần chạy liên tiếp `Unity.exe -batchmode -nographics -quit` (một từ `Library` sạch, một từ `Library` đã có từ lần trước) — cả hai thoát mã 0, log kết thúc bằng `Exiting batchmode successfully now!`, không còn tiến trình `Unity.exe` treo lại (xác nhận qua `tasklist`), `git status` sạch sau mỗi lần (0 sai lệch), 0 lỗi compile.
- Asset/`.meta` dưới `Assets/`: 0 thiếu, 0 mồ côi. `EditorBuildSettings.asset`: build scene duy nhất vẫn là `Assets/Scenes/ToolchainSmoke.unity`.
- `apps/backend`, `apps/web`, `apps/mobile`: không có thay đổi nào trong toàn bộ PR #76 (so với `6c17812`).
- File sửa đổi có sẵn ở local `develop` (`apps/mobile/macos/Flutter/GeneratedPluginRegistrant.swift`): không bị đụng tới trong suốt PR #76 và các bước xác minh.

**Quyết định (Review Manager): APPROVED.** PR #76 được **squash-merge** vào `develop` bằng đúng commit message đã ghi trong `NovaWay_COMPLETE_MICRO_STEP_PLAN.md` cho step `8.1a`:

```
chore: add ar terrain unity windows toolchain smoke test
```

**Merge commit: `9b8a692fb7284c9e84382319f527c344ca57dfd9`** (2026-09-05T04:21:35Z). Các commit riêng lẻ trên branch (`3d8cfb4`, `3e77992`, `802c992`, `ad260c4`) không xuất hiện trong lịch sử `develop` do squash — nội dung đầy đủ của chúng nằm trong commit squash này.

**Trạng thái cuối:** step `8.1a` (Windows Unity Editor toolchain smoke test) — **COMPLETED**. `8.1b` (Mac/Xcode/iPhone), và mọi phần iOS/LiDAR/RTK — **NOT RUN**, không được coi là đã đạt chỉ vì `8.1a` đã merge. `8.2` vẫn chờ đúng tiền đề đã ghi ở baseline §4/§11 và micro-step plan (`8.1b` PASS + iPhone 16 Pro vật lý + runtime Scene Reconstruction capability check).

**Bảo toàn:** không sửa lại lịch sử đã ghi ở §22/§23 (giữ nguyên, không viết đè); không force-push, không rewrite history trên `chore/ar-terrain-toolchain` trước khi merge; không sửa `apps/*`; không đụng dirty local `develop` (bao gồm `apps/mobile/macos/Flutter/GeneratedPluginRegistrant.swift`); không chạm PR #71. Bản ghi này (§24) là micro-step tài liệu riêng, độc lập, trên branch mới `docs/ar-terrain-8-1a-post-merge-status` (không tái sử dụng branch `chore/ar-terrain-toolchain` đã merge), commit message kế hoạch: `docs: record ar terrain toolchain merge verification`.

## 25. Survey Mode / Drive Mode và cập nhật thiết bị Mac thực tế (2026-09-22)

**Evidence từ chủ dự án:** MacBook Air mượn được thực tế là chip **Apple M3** (không phải M4 như baseline cũ), macOS Sequoia 15.3.1, hơn 50 GB trống. iPhone 11 Pro chạy iOS 18.3.1. Xcode 16.4 đang tải từ Apple Developer Downloads. Đây mới là evidence kiểm kê/user-reported; chưa có `xcodebuild -version`, Unity Mac import, Xcode build, signing, install hoặc launch, nên `8.1b` vẫn **NOT RUN**. iPhone 16 Pro vẫn chưa có; `8.2` và bằng chứng LiDAR thật còn BLOCKED.

**Yêu cầu sản phẩm được làm rõ:** người dùng không muốn xe chỉ phát hiện địa hình khi đã tới rất gần; nếu địa hình đã được quét trước thì app phải dùng bản đồ đó để cảnh báo đủ sớm. Review kết luận phải tách:

- **Survey Mode:** LiDAR thu thập mesh cục bộ, PLY/georeference/RTK; 10×10 m vẫn là gate đo khoa học.
- **Drive Mode:** thiết bị phổ thông dùng GPS/heading/speed/route/corridor để tra terrain catalog đã quét trước; warning horizon không phải LiDAR sensing range.

**Hiển thị được chủ dự án bổ sung:** FPP (First-Person Perspective) dùng cho camera/AR trực quan, đặc biệt ở Survey Mode; TPP (Third-Person Perspective) dạng map overview/góc xiên là mặc định của Drive Mode để thấy xe, tuyến và cảnh báo phía trước; Second-Person Perspective không đưa vào runtime lái xe vì cần camera/chủ thể ngoài và không phù hợp điều khiển an toàn, chỉ có thể là replay/nghiên cứu tương lai. Khi AR/camera/tracking không khả dụng, FPP phải fallback về TPP; cảnh báo không phụ thuộc duy nhất vào đồ hoạ mà còn có chữ ngắn/âm thanh/rung.

**Quyết định phạm vi:** không biến yêu cầu này thành cam kết dense-mesh toàn thành phố hoặc một phiên LiDAR quét liên tục toàn tuyến. Trước bảo vệ, track `8.x` vẫn local/offline và không đổi `apps/*`/backend/API. Implementation cảnh báo sớm cần micro-step riêng sau docs review; fixture phải gắn nhãn fixture, không thay bằng chứng LiDAR thật. Chi tiết: `docs/research/AR_TERRAIN_SURVEY_DRIVE_MODE_ADDENDUM.md`, TDR-013 và plan step `8.0b`.

**Duyệt và bước song song:** sau khi được trình bày kết quả `8.0b`, người dùng xác nhận “OK, tiếp tục công việc” ngày 2026-09-22 và yêu cầu tận dụng thời gian Mac đang tải Xcode. `8.0b` được ghi APPROVED. Plan bổ sung `8.1c` để dựng Drive Mode trực quan bằng fixture trên Lenovo ở branch riêng sau khi docs merge: TPP mặc định, FPP map-simulation bổ sung, không Second-Person runtime, không ARKit/LiDAR và không sửa `apps/*`. Việc này không đổi ưu tiên hoàn thành `8.1b` ngay khi Xcode sẵn sàng.

## 26. Drive Visual Mock merge và Xcode 16.4 đã mở — chuyển sang `8.1b` (2026-09-22)

**Kết quả `8.1c`:** branch `feat/ar-terrain-drive-visual-mock` bổ sung scene fixture có xe/tuyến/ba vùng cảnh báo, parser catalog có version, warning horizon theo tốc độ/thời gian báo trước, cooldown, TPP mặc định và FPP map-simulation. Toàn bộ runtime/evidence ghi `SYNTHETIC/FIXTURE`; không có AR Foundation/ARKit/LiDAR package, không sửa `apps/*`. EditMode 9/9, PlayMode 1/1 và Unity batch compile đều PASS. Người dùng chạy Play Mode Windows ít nhất 60 giây, xác nhận các nút hoạt động và Console không lỗi đỏ; ảnh review phát hiện UI cố định chồng chữ khi Game View hẹp, agent đã sửa layout responsive, chạy lại test và người dùng replay trước khi đóng Unity. Required PR checks xanh; PR #79 được squash-merge vào `develop` bằng commit `29db6b8f3b27a7194f8c65e10846db70e780abce`, subject đúng `feat: add ar terrain drive visual mock`.

**Chuyển sang `8.1b`:** người dùng cung cấp ảnh Xcode Welcome xác nhận Xcode 16.4 stable đã cài và mở trên MacBook Air M3. Đây chỉ là install evidence; chưa có `xcodebuild -version`, `xcode-select -p`, Unity `6000.3.23f1` + iOS Build Support trên Mac, Xcode build/signing, app install/launch hoặc 60-second run trên iPhone 11 Pro. Vì vậy `8.1b` vẫn NOT RUN/PENDING và `8.2` vẫn BLOCKED do chưa có iPhone 16 Pro. Branch mới `chore/ar-terrain-ios-toolchain` chỉ chuẩn bị cấu hình/build automation/runbook; tuyệt đối không commit Apple ID, Team ID, UDID, signing certificate hoặc provisioning profile.

## 27. Xcode command-line gate PASS; dung lượng Mac cần xác minh lại (2026-09-23)

Người dùng đã chuyển Xcode từ Downloads vào `/Applications/Xcode.app`. Terminal trả về active developer directory `/Applications/Xcode.app/Contents/Developer`, Xcode `16.4`, build `16F6`, và macOS `15.3.1`; phần Xcode command-line gate của `8.1b` vì vậy được xác nhận PASS. Không lưu username hoặc ảnh chứa thông tin cá nhân vào Git.

`df -h /` đồng thời chỉ báo `16Gi` khả dụng, không khớp kiểm kê ban đầu hơn 50 GB. Trước khi cài Unity `6000.3.23f1` + iOS Build Support phải kiểm tra `df -h /System/Volumes/Data`; chưa đánh dấu dung lượng PASS. Unity Mac import, Xcode project generation, signing, install/launch và chạy iPhone 11 Pro ≥60 giây vẫn PENDING. PR #80 tiếp tục ở trạng thái DRAFT và không được merge tại checkpoint này.

## 28. Mac Data volume thiếu dung lượng cho Unity toolchain (2026-09-23)

Kết quả `df -h /System/Volumes/Data`: tổng `228Gi`, đã dùng `171Gi`, khả dụng `15Gi`, capacity 92%. Đây là evidence trực tiếp thay thế kiểm kê ban đầu hơn 50 GB trống. Không bắt đầu tải Unity Editor/iOS Build Support hoặc import project với mức dung lượng này để tránh tải/build dở dang.

Vì MacBook là thiết bị mượn, agent không yêu cầu hoặc thực hiện xoá dữ liệu của chủ máy. Human action cần thiết: chủ máy/người dùng xác định dữ liệu có thể xoá hoặc chuyển sang ổ ngoài, dọn Thùng rác, rồi chạy lại `df -h /System/Volumes/Data`. Xcode command-line gate vẫn PASS; PR #80 vẫn DRAFT; các gate Unity/iPhone/LiDAR giữ nguyên PENDING/NOT RUN.

## 29. Lenovo/Windows chuẩn bị `8.1b`: builder sửa lỗi guard macOS-only, Xcode project sinh được trên Windows (2026-09-24)

**Dung lượng Mac — timeline (giữ nguyên lịch sử, không thay số cũ):**

- 2026-09-23 — **USER-REPORTED** (kết quả `df` do người dùng cung cấp, xem §28): Data volume còn `15Gi`.
- 2026-09-24 — **USER-REPORTED / NOT AGENT-EXECUTED**: sau khi dọn thêm dữ liệu, người dùng báo Data volume còn `23 GiB`.
- **Storage readiness: PENDING.** Số tăng từ 15 lên 23 GiB không được coi là gate PASS; người dùng tiếp tục giải phóng dung lượng trước phiên Mac. Agent không đo lại trên Mac vì hôm nay không có Mac.

**Mục tiêu hôm nay:** làm hết phần `8.1b` có thể làm trên Lenovo để phiên Mac chỉ còn các thao tác bắt buộc dùng macOS/Xcode/iPhone (ký, build cuối, cài, chạy, evidence runtime). Không thay đổi phạm vi: không AR Foundation/ARKit/LiDAR/GPS/PLY/RTK, không sửa `apps/*`.

**AGENT-EXECUTED trên Lenovo (Windows 11, Unity `6000.3.23f1`):**

- iOS Build Support xác minh bằng filesystem: `Editor/Data/PlaybackEngines/iOSSupport` có `il2cpp`, `Trampoline`, `Tools`, `iOSPlayerBuildProgram.exe`, `UnityEditor.iOS.Extensions*.dll`, `modules.asset` (3.435 file, khớp số đã báo) và Unity `BuildPipeline.IsBuildTargetSupported(iOS)` không bị builder từ chối.
- **Symptom:** chạy nguyên bản `IosToolchainSmokeBuilder.Build` bằng batch mode trên Windows → `PlatformNotSupportedException: ...must run from Unity Editor on macOS`, exit code 1, không tạo output. **Root cause:** guard cứng `Application.platform != RuntimePlatform.OSXEditor` trong builder (đọc source; tái hiện bằng log). **Fix:** tách `IsSupportedEditorPlatform(RuntimePlatform)` cho phép Windows/macOS Editor, dùng ở cả entry point lẫn menu validator; thêm 7 test case EditMode (predicate, scene smoke tồn tại, bundle identifier khớp). Commit `3c12a31`.
- Trên cây sạch tại `3c12a31`: batch compile exit 0 và 0 `error CS`; EditMode **16/16** (baseline cũ 9/9 + 7 mới); PlayMode **1/1**; sau mỗi lần chạy không còn tiến trình `Unity.exe`.
- Sinh Xcode project mới bằng builder trên Windows: exit 0, marker `[iOS TOOLCHAIN SMOKE] Xcode project created`, chỉ scene `ToolchainSmoke` (`level0`; DriveVisualMock không có trong player). Kết quả xác định: hai lần build cho cùng kích thước output `1.242.828.555` byte.
- Kiểm tra output thật: 4 native target (Unity-iPhone, UnityFramework, GameAssembly, Unity-iPhone Tests); bundle id `com.novaway.arterrainprototype`; `DEVELOPMENT_TEAM` rỗng, automatic signing, không provisioning profile; deployment target 15.0; không có khoá ARKit/LiDAR/camera/location; 0 byte CR trong pbxproj/plist/.sh (không có rủi ro CRLF); toolchain IL2CPP macOS `deploy_arm64` (khớp `HOST_ARCH=arm64` của Mac M3) có Mach-O arm64 kèm load command chữ ký (chỉ là **sự hiện diện**, hiệu lực chữ ký chỉ kiểm được trên Mac).
- Quét portability: không có đường dẫn Windows trong file text; duy nhất `Libraries/lib_burst_generated.a` chứa chuỗi thư mục tạm của Burst (không ảnh hưởng link/chạy, chỉ là thông tin tên thư mục cục bộ). Thư mục `*_BurstDebugInformation_DoNotShip` (không được pbxproj tham chiếu, có đường dẫn cục bộ) bị loại khỏi ZIP.
- Artifact chuyển Mac (ngoài Git): ZIP 296.940.050 byte, 3.046 file, SHA-256 `be66e489b96d8aa95982ec626740c98ba92e4063ed7762cbc9ee2c58ec53c3e8`, `source_commit` `3c12a31049b3986b6bd319b846aaa72fbfd41ff2`; đã kiểm tra entry không có dấu `\`, giải nén thử 0 sai lệch path/size, SHA-256 khớp trên mẫu ngẫu nhiên 80 file cùng các file then chốt. Record đầy đủ nằm trong evidence ngoài Git (`novaway-ar-terrain-evidence/2026-09-24_ios_toolchain_smoke_8.1b/device_lenovo-windows/`). Artifact không đại diện cho các commit tài liệu sau `3c12a31` (Unity source không đổi; kiểm bằng `git diff 3c12a31 HEAD -- research/`).

**Quan sát cần biết (không sửa):** build iOS làm Unity tự sửa 4 file tracked (`Assets/Settings/*` nâng `k_AssetVersion` URP, thêm entry iPhone ở `m_BuildTargetBatching`, cộng khoảng trắng) — xác định, không phải thay đổi có chủ đích nên không commit; sau build dùng `git checkout -- <file>` từng file. Trang system requirements Unity 6.3 chỉ nêu Xcode 16+ và iOS 15+; **không nêu** việc xuất Xcode project từ Windows Editor — nên đây là kết quả thực nghiệm, không phải tính năng được tài liệu Unity xác nhận.

**Trạng thái (không được suy diễn thêm):**

```text
WINDOWS XCODE PROJECT GENERATION: PASS
MAC XCODE BUILD: NOT RUN
PERSONAL TEAM SIGNING: NOT RUN
IPHONE INSTALL: NOT RUN
IPHONE RUNTIME: NOT RUN
ARKIT / LIDAR / GPS / RTK: NOT RUN
```

`8.1b` **chưa** hoàn tất: chỉ hoàn tất sau khi ngày 2026-09-25 (hoặc phiên Mac kế tiếp) Xcode build PASS trên Mac, ký bằng Personal Team PASS, app cài lên iPhone 11 Pro thật, chạy ≥60 giây không crash, đóng/mở lại PASS, evidence đã che thông tin nhạy cảm, Review Manager duyệt và CI xanh. Workflow Unity-trên-Mac trong runbook được giữ làm fallback cho tới khi pipeline chuyển giao chạy end-to-end. PR #80 giữ DRAFT, chưa merge.

## 30. Review Manager CHANGES REQUESTED trên PR #80 (head `4931492`): sửa hướng dẫn Mac, không đổi code (2026-09-24)

Review Manager kiểm tra độc lập PR head `4931492` và ZIP chuyển Mac: Windows export, checksum và CI khớp báo cáo §29. Ba điểm hướng dẫn được sửa trước phiên Mac ngày 2026-09-25; §29 giữ nguyên làm lịch sử, mục này thay thế các hướng dẫn tương ứng.

1. **Bỏ bước mặc định `xattr -dr com.apple.quarantine` và `chmod -R u+x` cho cả cây.** Evidence: ZIP lưu file ở mode đọc/ghi, nhưng build phase shell của `Unity-iPhone.xcodeproj/project.pbxproj` đã chứa `chmod +x` cho `il2cpp`, `il2cpp-compile` và `bee_backend` (agent kiểm lại trên output thật: 3 lệnh `chmod +x`). Chưa có lỗi thật trên Mac chứng minh cần can thiệp thêm. Quy trình đúng: kiểm SHA-256 → giải nén → mở Xcode → Build/Run. Chỉ khi gặp lỗi quyền chạy hoặc quarantine cụ thể mới xác định chính xác file bị chặn và xử lý giới hạn cho đúng file đó; lỗi quyền trên ba tool đã có `chmod +x` là bất thường và phải báo nguyên văn trước khi can thiệp. Chỉ dẫn `xattr`/`chmod` toàn cây từng xuất hiện trong runbook §7.2, record chuyển giao ngoài Git và báo cáo bàn giao ngày 2026-09-24 nay bị rút lại.
2. **Dung lượng:** kiểm bằng `df -h /System/Volumes/Data` (phân vùng thực sự chứa project, Xcode và DerivedData) thay cho `df -h /`, và kiểm lại sau giải nén cùng sau lần build đầu. Mốc `23 GiB` (2026-09-24) vẫn chỉ là số người dùng báo (USER-REPORTED), không phải kết quả đo của agent hay build PASS. Có thể thử đường Xcode-only mà không bắt buộc cài Unity trên Mac trước.
3. **Unity drift sau build:** bỏ chỉ dẫn chung "`git checkout -- <file>` từng file" ở §29. Thay bằng: với từng file tracked bị đổi, xem `git diff` của riêng file đó trong đúng worktree, chứng minh thay đổi chỉ do lần build vừa chạy tạo ra, rồi mới xử lý đúng file đó và ghi lý do; không đụng thay đổi của người dùng. (Việc đã làm hôm nay — bốn file drift trong worktree `ar-terrain-ios-toolchain` mới sạch trước build, diff chỉ gồm migration URP/batching/whitespace do chính lần build tạo ra — không thay đổi kết luận; chỉ hướng dẫn tổng quát được sửa.)

**Phạm vi:** chỉ sửa tài liệu (`AR_TERRAIN_IOS_TOOLCHAIN_RUNBOOK.md`, mục này) và record ngoài Git; không phát hiện lỗi code mới, không sinh lại artifact (ZIP và SHA-256 `be66e489…c3e8` không đổi, agent tính lại và khớp). Trong lúc rà soát agent tự phát hiện file sidecar `.sha256` ngoài Git đã bị ghi với CRLF (sẽ làm `shasum -c` trên Mac báo sai tên file) và đã ghi lại thành LF-only; `sha256sum -c` trên sidecar mới cho `OK`. Trạng thái các gate không đổi: `WINDOWS XCODE PROJECT GENERATION: PASS`; Mac Xcode build, ký Personal Team, cài/chạy iPhone, ARKit/LiDAR/GPS/RTK: **NOT RUN**. `8.1b` chưa hoàn tất; PR #80 giữ DRAFT, chưa merge.

## 31. Kết quả Mac + iPhone 11 Pro cho `8.1b` — smoke không-AR đạt theo USER-REPORTED (ghi nhận 2026-09-26)

**Provenance — không diễn đạt như agent chạy trên Mac:** các bước Windows (sinh Xcode project, ZIP, checksum, test) là **AGENT-EXECUTED** (§29, §30). Mọi bước trên MacBook Air M3 và iPhone 11 Pro dưới đây là **USER-EXECUTED / USER-REPORTED**; agent chỉ nhận báo cáo của người dùng và hai ảnh, không chạy lệnh nào trên Mac hay iPhone. Ngày chạy thực tế không được người dùng nêu (kế hoạch là 2026-09-25); ghi nhận vào 2026-09-26.

**Người dùng báo:**

- ZIP Xcode project được xác minh SHA-256 `be66e489b96d8aa95982ec626740c98ba92e4063ed7762cbc9ee2c58ec53c3e8` (trùng artifact Lenovo build từ source `3c12a31`).
- Xcode 16.4 mở project sinh từ Windows và báo **Build Succeeded** cho iPhone thật.
- Ký bằng Apple Account miễn phí / Personal Team; đã bật Developer Mode và tin cậy chứng chỉ ứng dụng trên iPhone.
- Ứng dụng chạy trên iPhone 11 Pro (iOS 18.3.1), hiện cảnh "NovaWay - Toolchain Smoke / Non-AR test" và khối lập phương.
- Ứng dụng mở liên tục hơn 60 giây, không tự thoát.
- Sau khi bấm Stop trong Xcode và thoát app trên iPhone, người dùng mở lại **trực tiếp từ biểu tượng trên iPhone** (không bấm Run lần nữa); cảnh hiện lại, app không tự thoát.
- `df -h /System/Volumes/Data` sau build/chạy: Avail `14Gi`, Capacity `93%`.

**Ảnh chỉ chứng minh những gì nhìn thấy:** ảnh iPhone cho thấy cảnh có nhãn, khối lập phương và watermark "Development Build"; ảnh Xcode cho thấy Automatically manage signing, bundle id `com.novaway.arterrainprototype`, profile do Xcode quản lý, trạng thái "Running", 105 cảnh báo và log runtime. Thời lượng >60 giây, việc mở lại độc lập, model/iOS version và chữ "Build Succeeded" là xác nhận trực tiếp của người dùng, **không** suy ra từ ảnh.

**Vấn đề bằng chứng:** ảnh Xcode người dùng gửi **chưa được che**: còn hiện tên Team cá nhân, Apple ID email (một phần) ở ô Signing Certificate và tên thiết bị iPhone. Agent tạo bản đã che (hộp đen pixel, PNG mới) và chỉ lưu bản đó cùng ảnh iPhone (không chứa thông tin cá nhân) ở evidence **ngoài Git** (`novaway-ar-terrain-evidence/2026-09-26_ios_toolchain_smoke_8.1b_mac_iphone/device_iphone-11-pro/`, kèm `MAC_IPHONE_RESULT_RECORD.md`). Ảnh gốc chưa che không được lưu vào evidence hay Git. Không có ảnh, Apple ID, Team ID, UDID, chứng chỉ, provisioning profile hay đường dẫn cá nhân nào trong Git.

**Đối chiếu test gate `8.1b` (runbook §6):**

| Gate | Kết quả |
|---|---|
| Xcode build thành công | PASS (USER-REPORTED) |
| App cài và mở trên iPhone 11 Pro thật, ký bằng Personal Team | PASS (USER-REPORTED; ảnh cảnh) |
| Cảnh hiện camera/light/cube và nhãn không-AR | PASS (ảnh: nhãn + cube) |
| Chạy ≥60 giây không crash | PASS (USER-REPORTED) |
| Đóng và mở lại ≥1 lần | PASS (USER-REPORTED, mở lại độc lập từ icon) |
| Evidence ghi exact Unity/Xcode/macOS/iOS version + source commit | PARTIAL: Xcode 16.4 và macOS 15.3.1 (lệnh đã báo trước đó), iOS 18.3.1 (user-reported), Unity `6000.3.23f1` + `3c12a31` qua khớp SHA artifact; chưa thấy hết trong ảnh |
| Ảnh/log đã che thông tin cá nhân | CHƯA ĐẠT với ảnh Xcode gốc; bản đã che đã lưu ngoài Git |
| Install/launch trên thiết bị LiDAR thật (iPhone 16 Pro) "trước `8.2`" (dòng plan) | NOT RUN — thiết bị chưa có/chưa kiểm chứng vật lý |
| Review Manager review, CI xanh, PR được phép merge | CI xanh tại `2b093b3`; review/merge CHƯA |

**Cảnh báo cần theo dõi (không sửa, không khẳng định vô hại):** Xcode báo khoảng 105 cảnh báo vàng, gồm cảnh báo linker về `lib_burst_generated.a` ("no platform load command found"). Agent phân tích tĩnh artifact Windows: `lib_burst_generated.a` có 90 object Mach-O arm64, **0** có platform load command; `baselib.a` 3/3 và `libiPhone-lib.a` 1.809/1.809 object có (`LC_BUILD_VERSION`/`LC_VERSION_MIN_IPHONEOS`). Điều này khớp với cảnh báo và chỉ vào thư viện Burst sinh trên Windows, nhưng **chưa** xác lập nguyên nhân trong Burst, chưa biết project sinh trên Mac có tránh được không, và chưa chứng minh ~104 cảnh báo còn lại vô hại. Build vẫn thành công và app vẫn chạy.

**Timeline dung lượng Mac (giữ nguyên lịch sử, đều USER-REPORTED):** `15Gi` (2026-09-23) → `23 GiB` (2026-09-24) → `14Gi`, capacity 93% (sau build/chạy). Đường Xcode-only đã được dùng (project sinh trên Windows); người dùng không báo cài Unity trên Mac. Số đo này **không** biến storage gate cho việc cài Unity trên Mac thành PASS. Agent không xoá dữ liệu nào trên Mac của người cho mượn.

**Phạm vi/không được suy diễn:** đây là **Non-AR toolchain smoke**. ARKit Scene Reconstruction, LiDAR, quét địa hình thật, GPS và RTK **chưa** kiểm thử; iPhone 11 Pro không có LiDAR Scene Reconstruction và không phải thiết bị kiểm thử LiDAR.

**Trạng thái `8.1b` (chính xác):**

```text
XCODE BUILD (Mac):                      PASS  (USER-REPORTED)
PERSONAL TEAM SIGNING + INSTALL:        PASS  (USER-REPORTED)
RUN >60 s WITHOUT EXIT:                 PASS  (USER-REPORTED)
INDEPENDENT RELAUNCH FROM ICON:         PASS  (USER-REPORTED)
REDACTED EVIDENCE:                      stored outside Git (agent-redacted copy)
LIDAR-DEVICE (iPhone 16 Pro) LAUNCH:    NOT RUN
ARKIT / LIDAR / TERRAIN SCAN / GPS / RTK: NOT RUN
STEP 8.1b COMPLETED:                    NO — chờ Review Manager review, merge, và quyết định về dòng "install/launch trên thiết bị LiDAR thật trước 8.2"
```

Plan ghi điều kiện LiDAR-device là "trước `8.2`"; agent không tự đóng `8.1b` mà để Review Manager quyết định điều kiện này thuộc gate `8.1b` hay là tiền đề riêng của `8.2`. PR #80 giữ DRAFT, chưa merge.

## 32. Hai điểm chờ Review Manager quyết định để đóng `8.1b`: phạm vi iPhone 16 Pro và độ đủ của evidence (2026-09-26)

Chủ dự án đề nghị rà lại cách đóng `8.1b`. Mục này ghi lại hai điểm và cách hiểu được đề xuất; **chưa có quyết định nào của Review Manager**, agent không tự đóng bước và không tự merge PR #80 (giữ DRAFT).

**Điểm 1 — iPhone 16 Pro có chặn merge PR #80 không.** Tài liệu hiện không nhất quán:

- Runbook §6 định nghĩa gate `8.1b` chỉ trên iPhone 11 Pro (bảy gạch đầu dòng); iPhone 16 Pro chỉ xuất hiện ở câu kết như thiết bị bắt buộc riêng cho `8.2`.
- Dòng kế hoạch `8.1b` (cột Output) và §20 điểm 3 ghi "lặp install/launch trên iPhone 16 Pro **trước `8.2`**" ngay trong câu mô tả gate `8.1b`.

Cách hiểu chủ dự án đề xuất: gate chặn merge PR #80 là smoke trên iPhone 11 Pro (runbook §6); install/launch trên iPhone 16 Pro là tiền đề của `8.2` (cùng runtime Scene Reconstruction capability check), **không** chặn merge PR #80. Agent ghi nhận đây là đề xuất; nếu Review Manager xác nhận, plan §20 và dòng `8.1b` cần được sửa cho khớp trong một commit tài liệu riêng (sửa cột gate của step đã duyệt cần quyết định của Review Manager). Cho tới lúc đó, tài liệu giữ nguyên trạng thái "chờ quyết định" và **không** coi iPhone 16 Pro là điều kiện chặn hay là điều kiện đã được miễn.

**Điểm 2 — evidence đã đủ chưa.** Gate §6 yêu cầu "evidence ghi exact Unity/Xcode/macOS/iOS version và source commit", không yêu cầu mọi thông tin nằm trong cùng một ảnh. Record ngoài Git (`MAC_IPHONE_RESULT_RECORD.md`) ghi từng thông tin kèm provenance: Unity `6000.3.23f1` và source `3c12a31` qua khớp SHA-256 artifact Lenovo (AGENT-EXECUTED build, SHA khớp do người dùng báo), Xcode `16.4`/macOS `15.3.1` từ lệnh người dùng đã chạy ở §27, iOS `18.3.1` và model iPhone 11 Pro do người dùng báo. Nhãn "PARTIAL" ở §31 chỉ có nghĩa "không phải mọi thông tin tự kiểm chứng được từ ảnh", không phải kết luận evidence thiếu. Việc evidence đã đủ hay chưa do Review Manager quyết định sau khi xem record và bản ảnh đã che.

**Ảnh có chữ "Build Succeeded":** chủ dự án nhắc từng gửi một ảnh Xcode có chữ này. Trong phiên hiện tại agent chỉ nhận hai ảnh (ảnh cảnh iPhone và ảnh Xcode màn Signing đang Running) — không có ảnh "Build Succeeded" nên không thể dùng hay lưu. Nếu gửi lại để tăng độ chắc: chỉ lưu bản cắt/che kỹ (che tên thiết bị, Team, Apple ID và mọi đường dẫn cá nhân), kiểm tra bằng mắt trước khi lưu, ghi SHA-256; ảnh gốc không lưu vào evidence hay Git.

**Không đổi:** trạng thái các gate ở §31; `8.1b` chưa COMPLETED; ~105 cảnh báo Xcode (gồm `lib_burst_generated.a`) vẫn là mục theo dõi, chưa sửa; đây là smoke không-AR, không chứng minh ARKit/LiDAR/GPS/RTK. PR #80 giữ DRAFT cho tới khi Review Manager review xong.

## 33. Đính chính: iPhone 16 Pro là tiền đề của `8.2`, không chặn PR #80; cách xét evidence `8.1b` (2026-09-26)

**Bản chất quyết định:** chủ dự án chốt cách hiểu dưới đây **để Review Manager kiểm tra**. Đây là quyết định về cách hiểu gate và độ đủ của evidence, **chưa phải phê duyệt merge**. PR #80 giữ DRAFT cho tới khi Review Manager review xong toàn bộ diff. Đây là đính chính tài liệu riêng; không viết lại §20, §31, §32.

**Mâu thuẫn được đính chính (đã nêu ở §32):**

- Runbook §6: gate `8.1b` chỉ trên iPhone 11 Pro; iPhone 16 Pro là thiết bị riêng cho `8.2`.
- Dòng kế hoạch `8.1b` (cột Output: "thêm install/launch trên thiết bị LiDAR thật trước `8.2`") và §20 điểm 3 ("lặp install/launch trên iPhone 16 Pro trước `8.2`") đặt việc đó trong câu gate `8.1b`.
- Dòng `8.2` (cột Target) đã liệt kê "install/launch trên iPhone 16 Pro" và runtime Scene Reconstruction capability check như **tiền đề của `8.2`**, và yêu cầu `8.1b` PASS trước — tức `8.1b` phải đóng được mà không cần iPhone 16 Pro, nếu không tiền đề này thành vòng tròn.

**Cách hiểu chốt:** gate liên quan tới merge PR #80 = smoke trên iPhone 11 Pro theo runbook §6. Install/launch trên iPhone 16 Pro (cùng capability check) là tiền đề trước `8.2`. Trạng thái iPhone 16 Pro vẫn **NOT RUN** (thiết bị chưa có/chưa kiểm chứng vật lý); không được coi là đã đạt và không được coi là đã bị miễn — nó phải xảy ra trước khi bắt đầu `8.2`. Đã đồng bộ: dòng kế hoạch `8.1b` (đính chính có ngày trong cột Output, cột Test gate), runbook §6 và §8.2. §20 giữ nguyên làm lịch sử; §33 này thay thế cách đọc điểm 3 của §20.

**Cách xét evidence (không yêu cầu mọi thông tin trong một ảnh):** exact Unity/Xcode/macOS/iOS version và source commit được xét từ (a) `MAC_IPHONE_RESULT_RECORD.md` ngoài Git, ghi từng mục kèm provenance; (b) checksum ZIP khớp artifact Lenovo build từ `3c12a31` (`be66e489…c3e8`); (c) lệnh người dùng đã chạy (§27: Xcode `16.4`, build `16F6`, macOS `15.3.1`); (d) các ảnh đã che. Nhãn "PARTIAL" ở §31 chỉ nghĩa "không phải mọi thứ tự kiểm chứng được từ ảnh"; độ đủ do Review Manager quyết định.

**Ảnh "Build Succeeded":** chủ dự án chỉ ra ảnh gốc trên Lenovo. Agent xem, thấy ảnh chứa tên thiết bị nhiều chỗ, tên tài khoản người dùng Mac lặp trên nhiều dòng log và đường dẫn Windows của Lenovo trong chuỗi Burst, nên **chỉ giữ hai dải cắt** (thanh công cụ với tên thiết bị bị che, và dòng "Link UnityFramework"), che thêm phần thanh bên, kiểm tra bằng mắt rồi lưu ngoài Git (`xcode-build-succeeded-CROPPED-REDACTED.png`, SHA-256 `7b81f8c1611dfe54d945aa1cc0f48b25cbfa17433a0854d6ccdef2e2589f784d`). Bản cắt cho thấy "Build Succeeded | Today at 15:21", 105 cảnh báo và Link UnityFramework 90 cảnh báo; ngày của "Today" không hiện. Ảnh gốc không được lưu vào evidence, Git hay PR.

**Điều agent đọc được trên ảnh gốc (không lưu):** configuration `ReleaseForRunning`, Xcode SDK `iOS 18.5` (SDK của Xcode, khác iOS 18.3.1 của máy, vốn vẫn là user-reported); thư mục build tên `iOS-ToolchainSmoke-20260924-044748` (trùng tên output Lenovo — hỗ trợ, không tự nó chứng minh ZIP đã SHA-verify là bản được build); linker ghi "no platform load command found … assuming: iOS" cho các object của `lib_burst_generated.a`, bước Link báo 90 cảnh báo — trùng số 90 object của phân tích tĩnh §31 (khớp, chưa chứng minh là cùng các mục). Cảnh báo vẫn là mục theo dõi, chưa chẩn đoán/chưa sửa.

**Không đổi:** `8.1b` chưa COMPLETED; ~105 cảnh báo Xcode chưa được đánh giá là vô hại; đây là smoke không-AR, không chứng minh ARKit/LiDAR/GPS/RTK; PR #80 DRAFT, chưa merge.


## 34. Review Manager xác nhận cách hiểu gate `8.1b` và độ đủ evidence; đồng bộ câu hiện trạng (2026-09-26)

**Xác nhận (chủ dự án chuyển lại kết quả kiểm tra của Review Manager, agent không tự kiểm chứng):** (1) iPhone 16 Pro không chặn PR #80; đúng như §33, đó là tiền đề trước `8.2`. (2) Evidence nhiều nguồn có provenance (record ngoài Git, checksum, lệnh đã báo, ảnh đã che) là đủ cho smoke test `8.1b`.

**Đồng bộ tài liệu:** runbook §8.2 còn một câu hiện trạng nói vẫn chờ "quyết định về điều kiện thiết bị LiDAR thật"; câu đó mâu thuẫn với §6 và §33 nên đã sửa, cùng các cụm "chờ Review Manager kiểm tra" ở runbook §6/§8.2 và dòng kế hoạch `8.1b`. §20, §31, §32, §33 giữ nguyên làm lịch sử; §34 này bổ sung, không thay đổi nội dung các mục trước.

**Không đổi:** iPhone 16 Pro install/launch vẫn **NOT RUN** và phải xảy ra trước `8.2`; `8.1b` **chưa COMPLETED** (chờ Review Manager review cuối + merge PR #80); PR #80 giữ DRAFT, không tự merge; ~105 cảnh báo Xcode (gồm `lib_burst_generated.a`) vẫn là mục theo dõi, chưa sửa, chưa coi là vô hại; đây là smoke không-AR; storage gate cài Unity trên Mac vẫn chưa PASS.

## 35. `WEB-00` — đặc tả tài khoản web và responsive: bản nháp chờ review độc lập (2026-10-09)

**Bản chất mục này:** ghi nhận một thay đổi đặc tả **sau** Baseline v1.0, theo đúng quy tắc "cập nhật tài liệu trước khi code" (`AGENTS.md`, `docs/REQUIREMENT_BASELINE_V1.md` §7). Đây **không** phải phê duyệt: bản đặc tả do agent soạn (vai trò R17 Technical Documentation Writer, phối hợp góc nhìn R22 BA / R02 PM / R20 UX), **chưa** có reviewer độc lập hay Review Manager duyệt, chưa commit/PR/merge. Không mục nào trước §35 bị sửa.

**Lý do thay đổi:** bốn route tài khoản web (`/account/profile`, `/account/privacy`, `/settings`, `/help`) đã có trong menu nhưng chỉ render placeholder (`apps/web/src/App.tsx:26–29` @`430e325`); PRD/SRS chưa có requirement cho chúng; app shell chưa có chế độ thu gọn theo viewport (`apps/web/src/components/layout/Sidebar.tsx:50`); kiểm tra phiên web không xử lý lỗi khác `401` ở tầng UI (`apps/web/src/layouts/AppLayout.tsx:17–27` — suy luận tĩnh, chưa tái hiện runtime). Cần requirement có truy vết trước khi bất kỳ step code nào bắt đầu.

**Nguồn đồng ý đi theo đề xuất:** handoff `WEB-00` của chủ dự án (nằm ngoài Git) nêu hướng triển khai đã được chủ dự án đồng ý: hồ sơ chỉ đọc email từ `/me`; privacy là trang thông tin có gate nội dung riêng; cài đặt chỉ "Theo hệ thống"/"Giảm chuyển động" lưu cục bộ theo `user.id`; trợ giúp theo flow thật; timeout 15 giây chỉ cho kiểm tra phiên; drawer dưới 1024 CSS px. Agent không có biên bản đồng ý nào khác ngoài handoff đó. **Đồng ý hướng ≠ đặc tả cuối đã duyệt ≠ phần mềm đã triển khai/test pass ≠ cam kết quyền riêng tư đã xác minh.**

**Đầu vào và mốc:** gói khảo sát tài khoản web/responsive (09/10/2026, ngoài Git, không là dependency của tài liệu). `origin/develop` = `430e325417f7b73d2e6946b813bb0168bbbf8026`, khớp `git ls-remote` trong phiên. Checkout chính `D:` vẫn ở `develop` cũ `a963562` (behind 16) với thay đổi chưa commit có sẵn ở `apps/mobile/macos/Flutter/GeneratedPluginRegistrant.swift` — **không chạm**. Bản thay đổi được soạn trong worktree riêng, branch `docs/web-account-rwd-baseline` tạo mới từ `430e325`. `apps/web/src`, `apps/backend/src/users`, `apps/backend/src/auth` không khác giữa `a963562` và `430e325` theo gói khảo sát; mọi trích dẫn hiện trạng dùng `430e325`.

**Đính chính đầu vào:** gói khảo sát ghi "`AGENTS.md:7` còn ghi ở D0.4". Điều đó chỉ đúng với checkout cũ `a963562`; tại `430e325`, `AGENTS.md:7` đã ghi Baseline v1.0 ĐẠT. Kết luận của gói không đổi (baseline đạt không mặc nhiên duyệt tính năng tài khoản mới), nhưng câu trích dẫn đó không phản ánh mốc nguồn chính. Các trích dẫn source khác được agent kiểm lại tại `430e325` và khớp.

**Đã thay đổi (docs-only):**

- Mới: `docs/web/WEB_ACCOUNT_RWD_SPEC.md` — hiện trạng có nguồn (WEB-G01…G09, WEB-U01…U10), quyết định WEB-D01…D08, hành vi chi tiết, Privacy Content Gate, ma trận viewport (`WEB-V*`) và route × trạng thái (`WEB-T*`), phương pháp đo, mẫu evidence, traceability requirement → AC → test → micro-step → nguồn, bảng ánh xạ `P-*` → ID chính thức, backlog ngoài phạm vi.
- `docs/PRD.md` §5.2; `docs/SRS.md` §1.15 (19 `FR-WEB*`) + §2.1 (7 `NFR-RWD-*`); `docs/USER_STORIES.md` §5 (US-W-01…06); `docs/ACCEPTANCE_CRITERIA.md` §12 (39 AC); `docs/EDGE_CASES.md` §9; `docs/TEST_STRATEGY.md` §2.12; `docs/ARCHITECTURE.md` (đính chính chữ "CRUD user cơ bản" của `UsersModule` — giữ nguyên câu gốc, thêm ghi chú; thêm ranh giới tài khoản web ở §4); `NovaWay_COMPLETE_MICRO_STEP_PLAN.md` (ghi chú + dòng `WEB-00`…`WEB-13`).
- **Không đổi:** `docs/API_CONTRACT.md`, `docs/DATA_MODEL.md` — đã đọc và xác nhận: `/me` trả `{id, email}` (`API_CONTRACT.md:44–48`), `users` có 4 cột (`DATA_MODEL.md:14–22`); không có mâu thuẫn cần sửa câu chữ, và chuỗi `WEB-*` không thêm API/bảng/cột. FR-RETENTION-02 và AC-RETENTION-01 giữ nguyên, không bị hạ thấp.

**Trạng thái:** `WEB-00` DRAFT chờ review độc lập; `WEB-01`…`WEB-13` NOT STARTED. Mọi actual test trong spec/AC là NOT_RUN; chưa chạy ứng dụng, test suite, trình duyệt hay thiết bị thật cho đặc tả này.

**Privacy dependency (không chặn hồ sơ/trợ giúp/RWD, chỉ chặn `WEB-11`):** nội dung retention GPS và chính sách nhà cung cấp sinh trắc phải qua Privacy Content Gate (BA + kỹ thuật + chủ dự án; reviewer không phải người viết). Cleanup TTL raw GPS chưa từng được implement (`docs/DATA_MODEL.md:266`), nên không được công bố "tự xoá sau 30 ngày". Thiếu sót implementation đó là backlog backend riêng của requirement đã có, không phải phạm vi `WEB-*`. Gate này không được đóng bằng suy luận của tài liệu, và không thay đổi nghĩa vụ/luật áp dụng.

**Quyết định còn mở / chưa xác minh:**

| # | Mục | Trạng thái | Ai quyết |
|---|---|---|---|
| 1 | Review độc lập toàn bộ bản đặc tả `WEB-00` (D01–D08, semantics preference, ngưỡng 15 giây) | Chưa có | Reviewer độc lập / Review Manager + chủ dự án |
| 2 | Ngưỡng timeout 15 giây — quyết định UX mới, chưa đo trên mạng thật | Chờ review; đo lại khi làm `WEB-01` | Chủ dự án + reviewer |
| 3 | Nội dung retention GPS công bố trên trang privacy | OPEN — chờ Privacy Content Gate hoặc dependency retention | BA + kỹ thuật + chủ dự án |
| 4 | Chính sách lưu dữ liệu của nhà cung cấp sinh trắc (MVP vẫn `MockBiometricProvider`, AWS Rekognition là candidate) | OPEN | Kỹ thuật + chủ dự án |
| 5 | Đầu mối xử lý yêu cầu dữ liệu / kênh liên hệ hỗ trợ | OPEN — chưa có kênh được xác nhận; trợ giúp không có contact | Chủ dự án |
| 6 | Key preference chứa `user.id` dạng thô hay dạng băm (định danh còn lại trên trình duyệt dùng chung sau logout) | OPEN — spec chỉ yêu cầu namespace theo `user.id`, không lưu email/token | Reviewer + Security khi duyệt `WEB-12` |
| 7 | Có xoá token khi người dùng chủ động chọn "Về đăng nhập" từ trạng thái lỗi phiên | OPEN — `WEB-01` phải ghi rõ trong PR; không được xoá tự động với lỗi khác `401` | Reviewer `WEB-01` |
| 8 | Cột Skills và người thực hiện của các dòng `WEB-*` | Chưa gán (khảo sát không chỉ định) | Chủ dự án |
| 9 | Breakpoint thật (`sm`/`md`/`lg`) trong bản build trước khi chạy ma trận | Chưa xác nhận | Người làm `WEB-02` |
| 10 | Mục tiêu vùng chạm 44×44 CSS px (lựa chọn UX, không phải yêu cầu WCAG 2.5.8) | Chờ review UX | R20 UX + reviewer |
| 11 | Thu hồi quyền vị trí giữa chuyến (`EDGE_CASES.md` §1) | Vẫn [OPEN]; spec web không quyết định thay | Chủ dự án (vòng đặc tả consent riêng) |
| 12 | Gate thiết bị thật Safari iPhone (`WEB-VH2`) và Android Chrome (`WEB-VH1`) | NOT_RUN — cần thiết bị; không chặn PR không phụ thuộc | QA khi có thiết bị |

**Không thay đổi:** track AR Terrain (`8.x`), Sprint R8 và các dòng plan cũ; không sửa `apps/*`, cấu hình runtime, Flutter hay Unity; không bắt đầu `WEB-01`.

## 36. `WEB-00` — review độc lập vòng 1 CHANGES_REQUESTED; sửa R01–R05, làm rõ N01 (2026-10-09)

**Bản chất mục này:** ghi nhận kết quả review độc lập vòng 1 của bản nháp `WEB-00` (§35) và các sửa đổi tài liệu theo đó. Reviewer là agent điều phối, độc lập với agent viết tài liệu. Báo cáo review nằm ngoài Git. Kết luận vòng 1: **CHANGES_REQUESTED** — 5 finding P2 (R01–R05) và 1 ghi chú làm rõ (N01); không có Critical trong phạm vi review. Đây **không** phải phê duyệt: `WEB-00` vẫn DRAFT, **chờ re-review**, chưa commit/PR/merge; `WEB-01`…`WEB-13` vẫn NOT STARTED. §35 giữ nguyên làm lịch sử; các điểm của §35 bị thay đổi được đính chính ngay dưới đây.

**Người viết đồng ý với cả 5 finding và N01; không phản biện finding nào.** Agent đã kiểm lại bằng chứng của reviewer trên source tại `430e325`. Xử lý từng mục:

- **R01 — thao tác chủ động về đăng nhập.** Chốt quyết định WEB-D09: hệ thống không tự xoá token khi lỗi khác `401` hay khi retry. Nút **"Đăng nhập lại"** là thao tác chủ động: xoá token và user cục bộ, vô hiệu hoá kiểm tra đang chờ, về `/login` với form dùng được; không revoke server, không kết thúc chuyến mobile, không xoá preference. Đã ghi ba phương án và trade-off ở spec §4.1. Phương án "chỉ điều hướng, giữ token" bị loại vì `LoginPage.tsx:17–24` sẽ tự đưa người dùng về dashboard khi token hợp lệ. Thêm AC-WEBSESSION-07 (token hợp lệ/không hợp lệ, mạng phục hồi, Browser Back). Mục 7 trong bảng quyết định mở của §35 được **đóng ở mức đặc tả** bằng WEB-D09, chờ re-review; không còn giao semantics này cho PR `WEB-01`.
- **R02 — kết quả của phiên cũ.** Chốt WEB-D10 (khái niệm "thế hệ phiên"): chỉ kết quả của lần kiểm tra còn hiệu lực — đúng thế hệ và đúng token hiện hành — mới được đổi token, AuthContext, route hay UI, ở mọi tầng. Lý do cần ở mọi tầng: xử lý `401` hiện nằm trong service (`authService.ts:28–33`), còn guard `cancelled` (`AppLayout.tsx:18–25`) chỉ chặn callback component. Thêm AC-WEBSESSION-08 (A chờ → đăng nhập B → A trả `401`/`200`) và AC-WEBSESSION-09 (logout/unmount/timeout/retry). Assertion bắt buộc ở service/storage/context, không chỉ DOM. Đây vẫn là kịch bản cần đặc tả và test, chưa phải lỗi runtime đã tái hiện.
- **R03 — fallback storage.** Tách ba ca thống nhất ở spec §4.4, SRS FR-WEBSETTINGS-04, AC, EDGE_CASES và TEST_STRATEGY:
  - (a) đọc lỗi khi khởi tạo → "Theo hệ thống" (AC-WEBSETTINGS-04, thu hẹp);
  - (b) ghi lỗi/quota sau khi người dùng đã chọn → giữ và áp dụng lựa chọn trong phiên trang (AC-WEBSETTINGS-07, mới);
  - (c) giá trị hỏng/`version` lạ → "Theo hệ thống" (AC-WEBSETTINGS-08, mới).

  Cả ba ca đều tôn trọng OS; không thêm đồng bộ đa tab hay server.
- **R04 — provider sinh trắc.** Thêm WEB-G10 vào hiện trạng của spec. Tách ba lớp ở Privacy Content Gate:
  1. adapter AWS **có trong source** từ R2-6 (`apps/backend/src/biometric/providers/aws-rekognition-biometric.provider.ts:33–46`);
  2. mặc định/fallback theo cấu hình là **mock** (`biometric.module.ts:27–40`);
  3. provider thật của bản phát hành **cần xác nhận**.

  Thêm đính chính có ghi ngày vào `docs/SRS.md` FR-BIOMETRIC-05 và `docs/ARCHITECTURE.md` §9 (bullet biometric provider). Cả hai giữ nguyên câu gốc, **không đổi requirement**. Không đọc cấu hình/secret môi trường, không gọi AWS. **Đính chính §35:** dòng 4 của bảng quyết định mở trong §35 ghi "MVP vẫn `MockBiometricProvider`, AWS Rekognition là candidate". Câu đó lặp lại nhận định lỗi thời của SRS. Cách đọc đúng là ba lớp nêu trên; mục 4 vẫn OPEN cho cấu hình và chính sách thực tế.
- **R05 — hai phạm vi nghiệm thu.** Thêm spec §4.7 và quyết định WEB-D11:
  - **Gate merge Windows** gồm test mục tiêu, regression, lint/test/build và required checks. Không cần Mac/iPhone/Android; chưa đạt thì không merge.
  - **Gate công bố hỗ trợ thiết bị** gồm AC-RWD-11, phần bàn phím ảo thật của AC-RWD-06 và nhóm H (`WEB-VH1`/`WEB-VH2`). Chưa chạy thì ghi NOT_RUN theo từng thiết bị: không tính PASS, không chặn merge, chặn công bố hỗ trợ.

  Đã sửa dòng `WEB-02`, `WEB-03`, `WEB-06`, `WEB-07` và `WEB-13` trong plan. `WEB-13` ghi theo từng phạm vi, không dùng một COMPLETED chung.
- **N01 — mức cô lập preference.** Đã sửa spec §4.4, SRS FR-WEBSETTINGS-03/04, EDGE_CASES và TEST_STRATEGY. Cam kết chỉ là **app không chọn/áp dụng** preference của A cho B. Namespace theo `user.id`, dù raw hay băm, không phải ranh giới quyền truy cập trên cùng browser profile. Chỉ lưu giá trị không nhạy cảm; trên máy dùng chung, lựa chọn và định danh dùng làm key còn lại sau logout. **Làm rõ §35, quyết định mở mục 6:** chọn raw hay băm là quyết định về việc **lưu định danh** trên trình duyệt, không phải biện pháp bảo mật hay kiểm soát truy cập. Mục này vẫn OPEN cho `WEB-12`. Không thêm API hay mã hoá mới.

**Thay đổi số lượng:** AC tăng từ 39 lên 44: thêm AC-WEBSESSION-07/08/09, AC-WEBSETTINGS-07/08; AC-WEBSETTINGS-04 thu hẹp phạm vi. Số FR/NFR giữ nguyên 26. Bảng ánh xạ `P-*` và bảng traceability của spec đã cập nhật tương ứng.

**File sửa ở vòng này:** `docs/web/WEB_ACCOUNT_RWD_SPEC.md`, `docs/SRS.md`, `docs/ACCEPTANCE_CRITERIA.md`, `docs/EDGE_CASES.md`, `docs/TEST_STRATEGY.md`, `docs/ARCHITECTURE.md` (chỉ đính chính R04), `NovaWay_COMPLETE_MICRO_STEP_PLAN.md` và mục §36 này. `API_CONTRACT.md` và `DATA_MODEL.md` vẫn không đổi. Không sửa `apps/*`.

**Vẫn OPEN / NOT_RUN:** re-review độc lập toàn bộ `WEB-00`; ngưỡng 15 giây; Privacy Content Gate (retention, provider thực tế, đầu mối dữ liệu/kênh hỗ trợ); key preference raw hay băm; cột Skills của các dòng WEB; breakpoint thật; mục tiêu 44 px; thu hồi quyền vị trí giữa chuyến; gate thiết bị thật `WEB-VH1`/`WEB-VH2`. Mọi actual test vẫn NOT_RUN.

## 37. `WEB-00` — review độc lập vòng 2 PASS; chờ phê duyệt và merge tài liệu (2026-10-09)

**Kết quả vòng 2:** reviewer độc lập (agent điều phối, không phải agent viết tài liệu) kết luận **PASS phần review kỹ thuật tài liệu**. R01–R05 và N01 của vòng 1 (§36) đã được xử lý; không còn finding chặn `WEB-00` trong phạm vi review. Reviewer đọc trực tiếp file và diff trong worktree, base/HEAD `430e325417f7b73d2e6946b813bb0168bbbf8026`, `git ls-remote` cùng SHA. Báo cáo review nằm ngoài Git.

**Reviewer đã kiểm độc lập:**
- `git diff --check` exit 0;
- 26 FR/NFR và 44 AC, không trùng định nghĩa;
- traceability đủ 44/44 AC và 26/26 requirement;
- 14 dòng `WEB-00`…`WEB-13`;
- chỉ sửa tài liệu, không đụng `apps/*`, `API_CONTRACT.md`, `DATA_MODEL.md`;
- REVIEW_NOTES chỉ bổ sung §35–§36.

**Phạm vi của PASS:** đây là kết quả review bản đặc tả, **không** phải phê duyệt merge, không phải kết quả kiểm thử, và không phải phê duyệt release cho `WEB-01`…`WEB-13`. Mọi actual test vẫn NOT_RUN.

**Cập nhật ở vòng này (chỉ metadata trạng thái):** các nhãn trạng thái hiện tại trong plan, spec, PRD, SRS, USER_STORIES, ACCEPTANCE_CRITERIA, EDGE_CASES, TEST_STRATEGY và ARCHITECTURE đổi từ "DRAFT/chờ (re-)review" sang **"review độc lập PASS; chờ phê duyệt và merge tài liệu"**. Không đổi nội dung requirement, AC, ma trận hay traceability. §35 và §36 giữ nguyên.

**Bước tiếp theo theo quy trình:**
- Review Manager/chủ dự án quyết định phê duyệt và merge nhánh `docs/web-account-rwd-baseline`.
- Khi commit theo quy trình, giữ đúng commit message `docs: define web account and responsive requirements`.
- Không bắt đầu `WEB-01` trước khi gate tài liệu này đóng.

**Vẫn mở — không chặn `WEB-00` theo phạm vi đã chốt:**

| Mục | Thời hạn chốt/đo |
|---|---|
| Ngưỡng timeout 15 giây | Đo khi làm `WEB-01` |
| Privacy Content Gate: retention, provider thực tế, đầu mối dữ liệu/kênh hỗ trợ | Trước `WEB-11` |
| Key preference raw hay băm | Chọn trước `WEB-12` |
| Gate thiết bị thật Safari iPhone/Android Chrome | Trước khi công bố hỗ trợ hai môi trường đó |
| Cột Skills của các dòng WEB | Chưa chốt |
| Breakpoint thật | Chưa xác nhận |
| Mục tiêu vùng chạm 44 px | Chưa chốt |
| Thu hồi quyền vị trí giữa chuyến (`EDGE_CASES.md` §1) | Vẫn [OPEN] |

## 38. `WEB-00` — Review Manager phê duyệt tài liệu; chờ PR checks và merge (2026-10-10)

**Quyết định:** **APPROVED** cho bản đặc tả `WEB-00` (tài khoản web và responsive), trên cơ sở review độc lập vòng 2 PASS (§37). Đây là phê duyệt **tài liệu**. Nó không phải kết quả kiểm thử, không phải phê duyệt release, và không cho phép bắt đầu `WEB-01` trước khi PR tài liệu qua checks và được merge.

**Provenance — ghi rõ để không bị hiểu là review độc lập thêm một lần:** chủ dự án giao vai Review Manager cho chính agent đã viết tài liệu `WEB-00` và yêu cầu "nếu đạt thì phê duyệt". Vì vậy bước này **không độc lập** với người viết. Review độc lập duy nhất của `WEB-00` là hai vòng của agent điều phối (§36 vòng 1, §37 vòng 2). Phê duyệt này dựa trên kết quả của các vòng đó cộng với phép kiểm tra lại bên dưới. Nếu quy trình yêu cầu người phê duyệt khác người viết, chủ dự án cần xác nhận lại trên PR trước khi merge.

**Đã kiểm tra lại trực tiếp trong worktree trước khi phê duyệt:**

- Branch `docs/web-account-rwd-baseline` tại `430e325`; `origin/develop` vẫn là `430e325417f7b73d2e6946b813bb0168bbbf8026` (khớp `git ls-remote`).
- Chỉ tài liệu thay đổi. Không có file `apps/*`, cấu hình runtime, `docs/API_CONTRACT.md` hay `docs/DATA_MODEL.md` nào bị sửa.
- `docs/REVIEW_NOTES.md` không xoá dòng nào so với bản đã commit (502 dòng). §35–§36 trùng khớp bản đã review; §37 và mục này chỉ được nối thêm.
- 26 FR/NFR, 44 AC, 6 US, không trùng ID; traceability đủ 44/44 AC và 26/26 requirement; link, đường dẫn và bảng Markdown hợp lệ; `git diff --check` exit 0.
- `WEB-01`…`WEB-13` đều NOT STARTED (`WEB-11` kèm "chờ Privacy Content Gate").
- 30/30 ô Actual của ma trận `WEB-V*`/`WEB-T*` là NOT_RUN; evidence record chưa có dòng nào. Không có kết quả test phần mềm hay thiết bị nào được ghi PASS.
- Các vị trí mà báo cáo review vòng 2 trích dẫn vẫn đúng nội dung.

**Cập nhật kèm theo (chỉ metadata trạng thái):** nhãn hiện tại trong plan, spec, PRD, SRS, USER_STORIES, ACCEPTANCE_CRITERIA, EDGE_CASES, TEST_STRATEGY và ARCHITECTURE đổi thành "review độc lập PASS; Review Manager phê duyệt 2026-10-10; chờ PR checks và merge tài liệu". Ô Step của dòng `WEB-00` trong plan đổi thành "✅ APPROVED — chờ PR checks và merge tài liệu".

**Bước tiếp theo:**

- Commit với đúng message `docs: define web account and responsive requirements`.
- Push nhánh, tạo PR tài liệu vào `develop`, chạy required checks.
- **Chưa merge** cho tới khi PR và checks được kiểm tra.
- Không bắt đầu `WEB-01` trước khi merge.

**Vẫn mở (không đổi so với §37):** ngưỡng timeout 15 giây (đo ở `WEB-01`); Privacy Content Gate (trước `WEB-11`); key preference raw hay băm (trước `WEB-12`); gate thiết bị thật Safari iPhone/Android Chrome; cột Skills; breakpoint thật; mục tiêu 44 px; thu hồi quyền vị trí giữa chuyến.

## 39. Đóng trạng thái `8.1b` sau merge PR #80; `8.2` còn chặn bởi thiết bị (2026-09-27)

**Bằng chứng mới sau §34:** GitHub xác nhận PR #80 đã merge vào `develop` ngày 2026-09-26 (merge commit `3f6e5e6860682d44a6bd5d384037f3237df05956`). §34 đã ghi Review Manager xác nhận gate iPhone 11 Pro và evidence nhiều nguồn đủ cho smoke. Vì điều kiện review/merge cuối đã đạt, `8.1b` nay **COMPLETED**; `8.1a` trước đó đã COMPLETED, nên nhóm `8.1` toolchain smoke hoàn tất. Các câu “chưa merge/chưa completed” ở §20/§31–§34 giữ nguyên làm lịch sử tại thời điểm viết, không còn là trạng thái hiện hành.

**Giới hạn không đổi:** Mac/iPhone test là USER-EXECUTED/USER-REPORTED, không phải agent tự chạy; bản ảnh Xcode đã che và ảnh iPhone không chứa thông tin cá nhân được lưu ngoài Git, không chép ảnh Xcode gốc vào evidence/Git. Xcode có khoảng 105 cảnh báo, gồm `lib_burst_generated.a` “no platform load command”; chưa chẩn đoán hết, chưa tuyên bố vô hại. Dung lượng Data volume `14Gi`/93% sau build (USER-REPORTED) không chứng minh sẵn sàng cài Unity Editor/iOS Build Support trên Mac. Smoke không-AR không chứng minh ARKit, LiDAR, GPS hoặc RTK.

**Tiền đề `8.2` vẫn NOT RUN/BLOCKED:** cần iPhone 16 Pro vật lý, cài và khởi chạy smoke trên chính máy đó, sau đó runtime Scene Reconstruction capability check; triển khai/kiểm chứng mesh LiDAR thật chỉ bắt đầu khi các tiền đề này đạt. Không thay thế bằng iPhone 11 Pro, Unity Editor hoặc fixture Drive Visual Mock. Tài liệu hiện trạng được đồng bộ ở micro-step plan, iOS runbook, thesis baseline và open-items; không sửa source Unity hoặc `apps/*`.

## 40. `WEB-01` — xử lý lỗi/timeout kiểm tra phiên web: đã triển khai, chờ review độc lập (2026-10-11)

**Trạng thái: READY FOR INDEPENDENT REVIEW.** Đây là ghi chép của người triển khai (vai trò R06 Frontend Engineer), **không** phải phê duyệt. Code Review/QA và Security độc lập chưa chạy; chưa merge; `WEB-02`…`WEB-13` vẫn NOT STARTED. Không mục nào trước §40 bị sửa.

**Mốc:** base `origin/develop` = `3cf62b2d184a8783d604e58385573cbd354aeedd` (khớp `git ls-remote` lúc bắt đầu; `WEB-00` đã merge qua PR #87). Branch `fix/web-session-check-recovery`, worktree riêng. Checkout chính và thay đổi Flutter có sẵn ở đó không bị chạm.

### 40.1. Nguyên nhân — đã tái hiện, không còn là suy luận tĩnh

Dòng nguồn dưới đây là tại base `3cf62b2`.

- `apps/web/src/layouts/AppLayout.tsx:17–27` và `apps/web/src/pages/LoginPage.tsx:17–24` gọi `fetchCurrentUser().then(...)` không có nhánh lỗi. `apps/web/src/services/authService.ts:24–37` ném tiếp mọi lỗi khác `401`. `apps/web/src/lib/apiClient.ts:21–41` không có timeout.
- `authService.ts:31–33` xoá token vô điều kiện khi `401`, bất kể token trong storage lúc đó còn là token mà request đã gửi đi hay không.

**Tái hiện trước khi sửa** (Chromium 149.0.7827.55, Playwright 1.61.1, 1280×720, fixture UI cho `/auth/me`, code production chưa đổi):

| Kịch bản | Kết quả quan sát trước sửa |
|---|---|
| Có token, `/auth/me` lỗi mạng, mở `/dashboard` | Sau 4 giây vẫn ở "Đang kiểm tra phiên đăng nhập...", 0 nút, token còn; `pageerror`: `TypeError: Failed to fetch` |
| Có token, `/auth/me` trả `500`, mở `/dashboard` | Như trên; `pageerror`: `ApiError` |
| Cùng hai lỗi, mở `/login` | Form vẫn gõ được, nhưng có unhandled rejection (`pageerror`) |
| Token A, `/auth/me` của A đang chờ → đăng nhập B → A trả `401` | Token B bị xoá (`sessionStorage` = `null`) |

Dự đoán WEB-G05 đúng. Thêm một lỗi thật mà gói khảo sát chỉ nêu ở mức rủi ro (R02 của review `WEB-00`): `401` muộn của phiên cũ xoá token của phiên mới.

### 40.2. Thiết kế

- **Một nơi giữ trạng thái phiên:** `apps/web/src/services/authSession.ts`, không phụ thuộc React. Bốn trạng thái `checking`/`authenticated`/`unauthenticated`/`error`, kèm lý do lỗi (`network`/`timeout`/`server`/`forbidden`/`rate_limited`). `AuthProvider` đọc `user` từ đây qua `useSyncExternalStore`; `setUser` bị bỏ, nên một trang không còn tự đặt user thay cho một lần kiểm tra đã mất hiệu lực.
- **Thế hệ phiên (WEB-D10):** biến `generation` (`authSession.ts:53`). `supersede()` (`:61`) tăng thế hệ, huỷ timer và `abort()` request. Nó được gọi khi: bắt đầu kiểm tra mới, đăng nhập thành công, logout/"Đăng nhập lại", timeout, và khi trang đã khởi động kiểm tra bị unmount. Kết quả chỉ được áp dụng khi thế hệ lúc bắt đầu vẫn là thế hệ hiện tại.
- **Bảo vệ ở tầng service:** `fetchCurrentUser` (`authService.ts:51–72`) so token trong storage với token đã gửi, cộng điều kiện của người gọi (`:55`). Kết quả mất hiệu lực không trả user, không xoá token; nó ném `StaleSessionCheckError` (`:20`) và store bỏ qua. Lớp này độc lập với lớp thế hệ ở store.
- **Timeout 15 giây chỉ cho kiểm tra phiên:** `SESSION_CHECK_TIMEOUT_MS = 15_000` (`authSession.ts:24`), timer ở `:107`. `apiClient.get` chỉ nhận thêm `signal` tuỳ chọn (`apiClient.ts:57`); không có timeout chung, các API khác không đổi.
- **Retry:** `retrySessionCheck()` (`:150`) bị bỏ qua khi đang có kiểm tra chạy. Trạng thái bận là màn "Đang kiểm tra phiên đăng nhập..."; nút biến mất nên không bấm lặp được. Sau `429` không có retry tự động.
- **"Đăng nhập lại" và logout:** `endLocalSession()` (`:168`) — supersede, xoá token, đặt `unauthenticated`. Không gọi server, không đụng `localStorage`.
- **Guard:** `useSessionCheck` (`apps/web/src/services/useSessionCheck.ts`) kiểm tra mỗi lần trang mount và coi trạng thái do trang trước để lại là `checking` cho tới khi lần kiểm tra của chính nó bắt đầu. `AppLayout` giữ nguyên URL khi lỗi, nên retry thành công vào đúng route đã yêu cầu.

### 40.3. AC → test → kết quả

Lệnh: **U** = `pnpm --filter @novaway/web test` (Vitest 4.1.10, Node 24.17.0). **F** = `npx playwright test e2e/session-check.fixture.spec.ts` (fixture UI). **R** = `npx playwright test e2e/session-auth-regression.spec.ts` (backend thật). Tất cả chạy local ngày 2026-10-11.

| AC | Tầng service/storage/state (`src/services/authSession.spec.ts`, `authService.spec.ts`) | Trình duyệt | Kết quả local |
|---|---|---|---|
| AC-WEBSESSION-01 | "AC-WEBSESSION-01 — no token, 200, 401" (3 ca) | F: 3 ca cùng tên; R: token bị backend thật từ chối | PASS |
| AC-WEBSESSION-02 | "failures other than 401 keep the token" (500/403/429/mạng, không tự retry sau 429); `authService.spec` giữ token với 500 và lỗi mạng (có từ trước, không đổi) | F: regression mạng/500; 403 và 429 có thông báo riêng, không nhắc mật khẩu | PASS |
| AC-WEBSESSION-03 | "15 second timeout": ngưỡng 15 000; còn `checking` ở 14 999 ms, timeout ở 15 000 ms; request bị abort; 4 loại response muộn bị bỏ qua; không còn timer; API khác không có timeout/signal | F: request treo, 14 giây vẫn chờ, 15 giây ra lỗi, `401` muộn không đổi gì | PASS |
| AC-WEBSESSION-04 | "retry": thành công, thất bại lại, bấm lặp chỉ một request, bị bỏ qua khi đang chạy | F: retry vào đúng route; retry thất bại; double-click chỉ một request | PASS |
| AC-WEBSESSION-05 | — (hành vi của trang) | F: `/login` không có `pageerror`, form dùng được; đăng nhập qua form thay token cũ; retry; "Đăng nhập lại" tại chỗ; sai mật khẩu báo ở form, không phải lỗi phiên | PASS |
| AC-WEBSESSION-06 | "sign in, sign out, sign in as someone else" | R: đăng nhập A → điều hướng → reload → logout → Back → đăng nhập B → Back | PASS |
| AC-WEBSESSION-07 | "the explicit Đăng nhập lại action": xoá token và user, không request nào khác, `localStorage` nguyên; không kiểm tra lại phiên cũ; retry đang chờ bị vô hiệu với 200/401/500 muộn | F: token cũ còn hợp lệ + Back; token cũ không hợp lệ + đăng nhập người khác; mạng phục hồi ngay sau khi bấm | PASS |
| AC-WEBSESSION-08 | "session A is still being checked when B signs in": 401/200/500/lỗi mạng muộn của A; hai thứ tự đến cùng tick; đăng nhập sai không làm hỏng kiểm tra đang chờ. `authService.spec`: 401 muộn của A không xoá token B, 200 muộn không trả user A | F: A trả 401/200/500 sau khi B đăng nhập — token, email hiển thị, URL của B giữ nguyên | PASS |
| AC-WEBSESSION-09 | "an old answer after logout, unmount, timeout or a newer check": 4 loại response × 4 tình huống; handle cũ không huỷ kiểm tra mới | F: kiểm tra đã timeout trả 401/200/500 sau khi retry bắt đầu | PASS |

Tổng: Vitest 92/92 (trước là 31; thêm 61). Playwright 31/31: 26 fixture UI, 5 backend thật (2 mới, golden path, 2 ca 404).

**Độ nhạy của test** — đã kiểm bằng cách tạm phá từng lớp rồi khôi phục:

| Lớp bị phá | Test Vitest fail |
|---|---|
| So sánh token ở service | 12+ |
| Kiểm thế hệ ở store | 12+ |
| `supersede` khi timeout | 8 |
| Chặn retry trùng | 2 |
| `supersede` khi đăng nhập | 1 (lớp service vẫn che) |

### 40.4. Lệnh và kết quả

| Lệnh | Kết quả |
|---|---|
| `pnpm install --frozen-lockfile` | Xong; lockfile không đổi |
| `pnpm --filter @novaway/shared-types build` | Prerequisite trước test, exit 0 |
| `npm run lint` | exit 0; 2 warning `only-export-components` có từ trước |
| `npm run build` | exit 0 |
| `npm run test` | exit 0; web 92/92, backend 174/174 |
| `npx playwright test` (toàn bộ, backend thật đang chạy) | 31/31 pass |

Backend thật dựng local từ chính nhánh này: Postgres/PostGIS trong container của dự án, một database tạm riêng (đã xoá sau khi chạy), biến môi trường kiểu CI, `BIOMETRIC_PROVIDER=mock`. Không đọc `.env` của checkout chính, không đụng database dev, không gọi dịch vụ trả phí.

### 40.5. NOT_RUN và giới hạn

- **CI của PR:** chưa có kết quả tại thời điểm viết; không ghi local PASS thay cho CI.
- **Ma trận viewport `WEB-V*`/`WEB-T*`:** vẫn NOT_RUN. Các test trên chỉ chạy Desktop Chrome 1280×720. Firefox, WebKit, zoom và thiết bị thật không thuộc `WEB-01`.
- **Ngưỡng 15 giây:** đã kiểm đúng biên bằng fake timer và đồng hồ giả trên trình duyệt. Chưa đo trên mạng chậm thật, nên chưa có số liệu để nói ngưỡng này hợp lý với người dùng.
- **Test trình duyệt AC-08 không tự chứng minh lớp bảo vệ ở service:** trong trình duyệt thật, request của A bị `abort` ngay khi B đăng nhập, nên response muộn không tới được service. Test đó fail trên code trước sửa nhưng vẫn pass khi chỉ phá lớp service. Lớp service được chứng minh bằng Vitest với `fetch` cố ý bỏ qua abort.
- **Logout hoặc unmount khi còn kiểm tra đang chờ:** không tới được qua UI (guard chỉ kiểm tra lúc mount; mục logout chỉ có sau khi kiểm tra xong). Hai ca này chỉ được test ở tầng store.
- **Component test bằng DOM giả:** không có. `apps/web` không có jsdom/testing-library và `WEB-01` không thêm dependency; phần UI được test bằng Playwright.

### 40.6. Rủi ro và điểm cần reviewer quyết

1. **Rate limit khi chạy E2E:** backend giới hạn đăng ký/đăng nhập 5 lần/phút/IP. Một lượt E2E đầy đủ giờ dùng 4 lần đăng ký (trước là 2). Chạy hai lượt trong cùng một phút thì 3 test backend thật fail vì `429` (đã quan sát local); chạy lại sau một phút thì pass. Trong CI còn biên 1 lần cho retry. Nếu reviewer muốn rộng hơn, cần bàn riêng — không nới rate limit trong `WEB-01`.
2. **Kết quả đăng nhập luôn được áp dụng:** `signIn` không có kiểm tra thế hệ riêng. Spec không yêu cầu, và UI khoá nút khi đang gửi nên không có hai lần đăng nhập song song.
3. **"Đăng nhập lại" trên `/login`:** spec §4.1 ghi cả hai nút cho trạng thái lỗi nên thông báo ở `/login` cũng có nút này; ở đó nó bỏ phiên cũ tại chỗ và giữ nguyên form.
4. **Trạng thái bận của retry** là màn chờ toàn trang, không phải nút "đang thử" trên thẻ lỗi. Đáp ứng AC-WEBSESSION-04 nhưng là lựa chọn UI.
5. **Một assertion có sẵn đã đổi:** `authService.spec.ts` kiểm chữ ký lời gọi `apiClient.get`, nay có thêm tham số `{ signal }`. Các test giữ token với `500`/lỗi mạng không đổi.
6. **Security cần xem:** thứ tự xử lý khi response của A và đăng nhập của B tới cùng tick (`authSession.spec` "arrive in the same tick"), và việc `endLocalSession` không thu hồi token trên server (đúng spec — không có endpoint revoke).

**Không đổi:** backend, API, schema, Flutter, Unity, nơi lưu token, dependency, lockfile, CI. Actual của `WEB-02`…`WEB-13` vẫn NOT_RUN.

## 41. `WEB-01` — review độc lập vòng 1 CHANGES_REQUESTED; sửa R01, R02; đính chính §40 (2026-10-11)

**Trạng thái: READY FOR INDEPENDENT RE-REVIEW.** Ghi chép của người triển khai (R06 Frontend Engineer), **không** phải phê duyệt. `WEB-01` chưa PASS, chưa merge; PR #88 vẫn Draft. §40 giữ nguyên làm lịch sử; các điểm sai của §40 được đính chính ở §41.3 thay vì sửa hồi tố.

**Review vòng 1:** do agent điều phối thực hiện (không phải agent viết `WEB-01`), tại head `34daf0ddd93b11fbfddd1eebcce640f7d8542643`, base `3cf62b2d184a8783d604e58385573cbd354aeedd`. Kết luận **CHANGES_REQUESTED**: hai finding P2 (R01, R02) và hai ghi chú (N01, N02). Báo cáo review nằm ngoài Git. Người triển khai đồng ý cả hai finding.

### 41.1. Finding → nguyên nhân → cách sửa

Dòng nguồn là tại commit sửa của vòng này.

**R01 — cleanup của hook không huỷ retry.**

- *Nguyên nhân:* hook giữ handle của lần kiểm tra đầu (`useSessionCheck.ts` tại `34daf0d`, dòng 21–24). Retry tạo thế hệ mới, nên `cancelSessionCheck(handle)` không còn khớp và không huỷ gì.
- *Cách sửa:* tách **quyền sở hữu của mount** khỏi **thế hệ của request**.
  - `apps/web/src/services/authSession.ts:67` thêm `owner`.
  - `startSessionCheck(owner)` (`:156`) gán owner.
  - `retrySessionCheck()` (`:174`) chạy cho owner hiện tại.
  - `releaseSessionCheck(owner)` (`:165–169`) huỷ lần kiểm tra đang chạy, kể cả retry, cùng timer — nhưng chỉ khi người gọi vẫn là owner (`:166`).
  - Hook tạo owner bằng `Symbol` ngay trong effect (`apps/web/src/services/useSessionCheck.ts:28–31`), nên mỗi lần effect chạy (StrictMode chạy hai lần) là một owner riêng.
  - API cũ `cancelSessionCheck`/`SessionCheckHandle` đã bỏ.
- *Không đổi:* kiểm tra thế hệ ở store và so sánh token ở service vẫn nguyên. Bản sửa không dựa vào `abort()` để bỏ qua kết quả cũ.

**R02 — `/login` không có trạng thái đang retry.**

- *Nguyên nhân:* thông báo chỉ render khi `error`; khi retry chuyển sang `checking` thì không còn gì thay thế.
- *Cách sửa:*
  - Snapshot thêm `retrying` (`authSession.ts:38`), chỉ đúng trong lúc lần kiểm tra do "Thử lại" khởi động đang chạy.
  - `SessionCheckProgress` (`apps/web/src/components/auth/SessionCheckError.tsx:84–96`) có `role="status"`, `aria-busy="true"`, chữ "Đang kiểm tra lại phiên đăng nhập trước đó...".
  - `apps/web/src/pages/LoginPage.tsx:59` hiển thị nó cạnh form.
  - Form vẫn dùng được; không dùng loader toàn trang trên `/login`. Trong lúc bận không có nút "Thử lại", nên không bấm lặp được.

### 41.2. Regression: fail trước sửa, pass sau sửa

Regression được viết trước khi sửa và chạy trên production code của `34daf0d`.

| Test | Loại | Trước sửa (`34daf0d`) | Sau sửa |
|---|---|---|---|
| `apps/web/e2e/session-check.hook.spec.ts` — 12 ca | Hook thật + store + service + apiClient thật, mount/unmount thật qua `e2e/harness/sessionCheckHarness.tsx`. Chỉ transport là fixture deferred, cố ý bỏ qua abort | 8 fail, 4 pass | 12/12 pass |
| `apps/web/e2e/session-check.fixture.spec.ts` — "retry on /login shows a busy state" (2 ca) | Trang `/login` thật, fixture UI cho API | 2 fail (không có `role="status"`) | 2/2 pass |
| `apps/web/src/services/authSession.spec.ts` — 8 ca ownership mới | Store + service thật, `fetch` stub | Không áp dụng (API owner chưa tồn tại) | 8/8 pass |

Chi tiết các ca hook:

- **8 ca fail trước sửa:** thất bại → retry → unmount với 4 loại response muộn; timeout → retry → unmount; nhiều lần retry → unmount; 2 ca StrictMode. Triệu chứng: request retry không bị abort; `401` muộn xoá token; `200` muộn đặt user; store phát thêm notification (3 → 4). Khớp với kết quả probe của reviewer.
- **4 ca pass cả trước và sau:** unmount khi chưa retry, và 3 ca mount mới tiếp quản. Các ca này vốn đúng; chúng tồn tại để chặn cách sửa sai kiểu "huỷ mọi request đang chạy".

Kiểm độ nhạy: tạm bỏ điều kiện owner ở `releaseSessionCheck` → 2 ca Vitest và 2 ca hook trên trình duyệt fail (mount cũ huỷ nhầm request của mount mới). Đã khôi phục.

### 41.3. Đính chính §40

| §40 đã ghi | Đính chính |
|---|---|
| §40.5: unmount khi còn kiểm tra đang chờ "chỉ được test ở tầng store" | Test store của §40 huỷ bằng handle store vừa trả, nên không mô hình hoá handle mà hook giữ sau retry — vì vậy không bắt được R01. Nay có test mount hook thật (`session-check.hook.spec.ts`). Logout khi còn kiểm tra đang chờ vẫn chỉ test ở store. |
| §40.6 mục 4: trạng thái bận của retry là màn chờ toàn trang | Chỉ đúng với `AppLayout`. Trên `/login` lúc đó không có trạng thái bận nào (R02); nay là dòng trạng thái cạnh form. |
| §40.6 mục 1: trong CI "còn biên 1 lần cho retry" | Sai với test đăng ký hai tài khoản — xem N01 ở §41.4. |
| §40.6 mục 2: UI khoá nút khi đang gửi nên không có đăng nhập song song | Chưa đủ: nút "Đăng nhập lại" trên notice không bị khoá cùng nút submit — xem N02 ở §41.4. |
| §40.3: Vitest 92/92, Playwright 31/31 | Là số của head `34daf0d`. Số của vòng này ở §41.5. |

### 41.4. Ghi chú N01, N02 — không đổi hành vi

**N01 — biên rate limit.** Backend giới hạn đăng ký và đăng nhập 5 lần/phút/IP.

- Một lượt E2E đầy đủ dùng 4 lần đăng ký và 4 lần đăng nhập qua UI: `not-found.spec.ts` 1, `golden-path.spec.ts` 1, `session-auth-regression.spec.ts` 2.
- "Còn biên 1" chỉ đủ cho một **request** thêm, tức đủ để retry một test đăng ký một tài khoản.
- Retry cả **test** `session-auth-regression` cần thêm 2 lần đăng ký và 2 lần đăng nhập, thành 6 trong cùng cửa sổ. Lần retry đó sẽ tự gặp `429`, nên retry của CI không cứu được test này nếu nó fail lần đầu.
- Người triển khai chưa thấy CI fail vì lý do này. Không nới rate limit backend, không sửa CI, không thêm retry/sleep để che `429` trong `WEB-01`. Đây là điểm OPEN cho reviewer/chủ dự án.

**N02 — POST login đang chờ rồi "Đăng nhập lại".** Phép thử tạm (không commit) ở tầng store cho kết quả:

- Sau `endLocalSession()`: token `null`, trạng thái `unauthenticated`.
- Request POST login không có abort signal.
- Khi POST trả `200`: token mới được ghi, trạng thái `authenticated` với tài khoản vừa gửi.

Tức "Đăng nhập lại" bỏ phiên cũ nhưng không huỷ lần đăng nhập đang gửi. Spec §4.1 chỉ quy định vô hiệu hoá `GET /api/auth/me`, chưa chốt chính sách cho POST login, nên `WEB-01` **không** đổi hành vi này. Ba lựa chọn để chủ dự án quyết:

| Lựa chọn | Hệ quả |
|---|---|
| (a) Giữ nguyên | Người dùng vừa gửi form thì kết quả là đăng nhập bằng tài khoản đó. Đơn giản, nhưng nút "Đăng nhập lại" không có nghĩa "dừng mọi thứ". |
| (b) Khoá "Thử lại"/"Đăng nhập lại" trong lúc đang gửi form | Chỉ đổi UI. Loại hẳn tình huống này, nhưng người dùng phải chờ POST xong. |
| (c) "Đăng nhập lại" huỷ cả POST login | Cần truyền signal cho POST và thêm quy tắc thế hệ cho đăng nhập. Phải cập nhật và duyệt spec trước. |

### 41.5. Evidence của vòng này — theo nguồn

Chạy local ngày 2026-10-11 trên cây làm việc của commit sửa vòng này.

| Kiểm tra | Người chạy | Loại | Kết quả |
|---|---|---|---|
| `npm run lint` | Người triển khai | — | exit 0; 2 warning có từ trước (không tăng) |
| `npm run build` | Người triển khai | — | exit 0 |
| `npm run test` | Người triển khai | Vitest + Jest | exit 0; web 100/100 (trước 92; +8), backend 174/174 |
| `session-check.hook.spec.ts` | Người triển khai | Hook thật, transport fixture | 12/12 |
| `session-check.fixture.spec.ts` | Người triển khai | Fixture UI | 28/28 (trước 26; +2) |
| `session-auth-regression.spec.ts`, golden path, 404 | Người triển khai | **Backend thật** (local, database test cô lập, đã xoá) | 5/5 |
| Toàn bộ `npx playwright test` | Người triển khai | Gộp ba nhóm trên | 45/45, một lượt |
| Xem `/login` khi retry đang chờ, lỗi mạng thật | Người triển khai | Thủ công trên trình duyệt | Có `role="status"`, `aria-busy="true"`; form dùng được; token còn |
| Probe R01/R02 tại `34daf0d` | **Reviewer** | Hook thật / `/login` thật, fixture | Tái hiện defect (theo báo cáo review) |
| 26 fixture tại `34daf0d`, Chrome 154 | **Reviewer** | Fixture UI | 26/26 (theo báo cáo review) |
| Required checks tại `34daf0d` | **Reviewer đọc từ GitHub** | CI | PASS (theo báo cáo review) |

**NOT_RUN:**

- CI tại head mới — chưa có kết quả khi viết mục này.
- Ma trận viewport `WEB-V*`/`WEB-T*`, Firefox/WebKit, thiết bị thật.
- Mạng chậm thật cho ngưỡng 15 giây.
- Hook harness trên site đã deploy — spec tự bỏ qua khi `E2E_WEB_BASE_URL` được đặt, vì harness cần Vite dev server.
- Re-review độc lập ở head mới.

**Không đổi:** backend, API, schema, Flutter, Unity, dependency, lockfile, CI, nơi lưu token. `WEB-02`…`WEB-13` vẫn NOT STARTED.

## 42. `WEB-01` — re-review vòng 2 CHANGES_REQUESTED; sửa R03 (test không chờ unmount/cleanup); đính chính §41 (2026-10-11)

**Trạng thái: READY FOR INDEPENDENT RE-REVIEW.** Ghi chép của người triển khai (R06 Frontend Engineer), **không** phải phê duyệt. `WEB-01` chưa PASS, chưa merge; PR #88 vẫn Draft. §40–§41 giữ nguyên; điểm sai của §41 được đính chính ở §42.5.

**Re-review vòng 2:** do agent điều phối thực hiện tại head `43f10f0e8bf22cf1e17b9d2145be3058cfd9908b`. Kết luận:

- R01 và R02 ở code sản phẩm **đã sửa đúng**.
- Còn **R03 (P2)** về regression test, nên quyết định là **CHANGES_REQUESTED**.

Người triển khai đồng ý với R03. Vòng này **không đổi code sản phẩm**; owner/generation giữ nguyên.

### 42.1. R03 — nguyên nhân

`mount()` của harness chỉ gọi `root.render(...)` rồi trả về. `root.render` chỉ lên lịch công việc. Khi nó trả về:

- React chưa gỡ trang cũ khỏi DOM;
- React chưa chạy cleanup của effect.

Cleanup của `useEffect` lại chạy ở một lượt sau lượt gỡ DOM, nên "phần tử đã biến mất" cũng chưa có nghĩa "cleanup đã chạy". Test vì thế có thể đọc trạng thái hoặc trả response trong lúc trang vẫn đang mount. Đó không phải tình huống "sau unmount" mà tên test nêu.

Bằng chứng trực tiếp của người triển khai (phép thử tạm, không commit): ngay trong cùng lời gọi, sau khi `mount([])` trả về, probe **vẫn còn trong DOM** và request **chưa abort** — 2/2 lần.

Hệ quả có hai chiều:

- **Fail giả:** các ca "unmount → response muộn" đọc `aborted=false` trước khi cleanup chạy.
- **Pass giả:** các ca "mount cũ dọn dẹp không huỷ request của mount mới" đọc `aborted=false` có thể đúng chỉ vì cleanup *chưa chạy*, không phải vì cleanup làm đúng.

### 42.2. Cách sửa — chỉ test và harness

| Vị trí | Thay đổi |
|---|---|
| `apps/web/e2e/harness/sessionCheckHarness.tsx:66–86` | Hàng rào vòng đời. Mỗi probe đăng ký qua effect riêng (`:92–99`), được React dựng và gỡ cùng lượt với effect của `useSessionCheck`. `whenSettled()` resolve khi tập probe đang sống đúng bằng tập được yêu cầu. Phép so sánh chạy trong microtask, tức sau khi React xong cả lượt đồng bộ (kể cả StrictMode mount → cleanup → mount), nên không phụ thuộc thứ tự hai effect. Không dùng timer vì test chạy với đồng hồ giả. |
| `sessionCheckHarness.tsx:120–125` | `mount()` trả về chính hàng rào đó. |
| `sessionCheckHarness.tsx:137` | `state()` thêm `live`: các probe có effect đang dựng, không chỉ là có mặt trong DOM. |
| `apps/web/e2e/session-check.hook.spec.ts:67–70` | `mountProbes()` chờ hàng rào rồi kiểm số probe trong DOM. Cả 10 lần mount/unmount trong file đều đi qua helper này; không còn lời gọi `mount` trần. |
| `session-check.hook.spec.ts:91–100` | `expectNothingChangesAfterUnmount` tự chờ hàng rào và assert `live` rỗng **trước** khi đọc trạng thái và **trước** khi trả response muộn. Caller không thể bỏ qua. |
| `session-check.hook.spec.ts:215–218, 240–243, 265–268` | Các ca mount mới tiếp quản assert `live` trước khi đọc `aborted`, để "không bị abort" nói về việc cleanup đã làm gì. |

Không tăng sleep, không tăng retry, không skip, không bỏ assertion nào. Assertion abort/token/user/snapshot/notification/timer giữ nguyên; transport vẫn bỏ qua abort; test vẫn mount hook thật.

### 42.3. Kết quả lặp, không retry

Hai trình duyệt, 12 ca × 5 lượt, `retries=0`, một worker. "Trước" = spec và harness đúng như commit tại `43f10f0`. "Sau" = bản sửa vòng này. Code sản phẩm giống nhau ở cả hai.

| Trình duyệt | Trước (test tại `43f10f0`) | Sau (test đã sửa) |
|---|---|---|
| Chrome 154.0.8037.98 (bản cài sẵn, cấu hình ngoài Git) | **49 pass / 11 fail** | **60/60** |
| Chromium 149.0.7827.55 (Playwright mặc định) | 60/60 | 60/60 |

Phân bố 11 lượt fail trên Chrome 154 trước sửa:

- "several retries → unmount → late 200": 5/5 lượt. Đây đúng là ca flaky trên CI.
- "StrictMode … late 401": 4/5.
- "StrictMode … late 200": 2/5.

Trên Chromium 149, lỗi không lộ ra ở máy người triển khai. Vì vậy con số "12/12" và "45/45" của §41 không phát hiện được R03 (xem §42.5).

Các lượt khác với test đã sửa, `retries=0`:

- 28 fixture + 12 hook trên Chromium 149: 40/40.
- 28 fixture + 12 hook trên Chrome 154: 40/40.

### 42.4. Độ nhạy của test đã sửa

Thực hiện cô lập: sao lưu hai file production, đổi, chạy, khôi phục, rồi xác nhận trùng khớp bản sao lưu. Cây làm việc cuối chỉ khác ở hai file e2e.

| Thay đổi tạm ở production | Kết quả 12 ca hook (test đã sửa) |
|---|---|
| Hook + store như tại `34daf0d` (lỗi R01 gốc) | 8 fail / 4 pass — đúng 8 ca "retry → unmount" |
| Bỏ điều kiện owner trong `releaseSessionCheck` | 2 fail / 10 pass — 2 ca mount mới tiếp quản |
| `releaseSessionCheck` không huỷ gì | 9 fail / 3 pass |

Hàng rào không làm test dễ dãi hơn: nếu cleanup không huỷ request, assertion vẫn fail. Cleanup của probe vẫn chạy nên hàng rào vẫn mở; chỉ có request là không bị abort.

### 42.5. Đính chính §41

| §41 đã ghi | Đính chính |
|---|---|
| §41.2: hook spec "12/12 pass" sau sửa | Là một lượt trên Chromium 149 ở máy người triển khai. Test có race (R03) nên kết quả không ổn định: Chrome 154 fail 11/60 lượt; CI flaky 1 ca. |
| §41.5: toàn bộ Playwright "45/45, một lượt" | Đúng cho lượt local đó, nhưng **CI tại `43f10f0` là 44 passed + 1 flaky**, không phải 45 pass sạch. Ca "several retries → unmount → late 200" fail ở `session-check.hook.spec.ts:79` rồi pass khi retry. Required checks SUCCESS nhờ retry. Người triển khai đã tự đọc log job E2E để xác nhận. |
| §41.2: 4 ca "pass cả trước và sau" chặn cách sửa sai | Trước R03, các ca mount mới tiếp quản có thể pass giả (§42.1). Từ vòng này chúng mới đọc trạng thái sau khi cleanup của mount cũ đã chạy. |
| §41.4 N01: lần retry của test regression "sẽ tự gặp 429" | Nói quá. Retry trong cùng cửa sổ **có thể** vượt ngưỡng; còn tuỳ thời điểm và số request đã gửi trước khi fail. |

### 42.6. N01, N02 — không đổi

- **N01** (biên rate limit) là rủi ro riêng của cách dựng test. Nó **không** phải nguyên nhân hook flaky: ca flaky trên CI là fixture hook, không gọi backend. Không nới throttling, không sửa CI.
- **N02** (POST login đang chờ rồi "Đăng nhập lại") vẫn OPEN. Chưa có quyết định (a)/(b)/(c) nên `WEB-01` không đổi hành vi POST login. Reviewer khuyến nghị hướng (c) cho một micro-step riêng, sau khi spec được cập nhật và duyệt; đó chưa phải quyết định của chủ dự án.

### 42.7. Evidence của vòng này — theo nguồn

Chạy local ngày 2026-10-11.

| Kiểm tra | Người chạy | Loại | Kết quả |
|---|---|---|---|
| `npm run lint` | Người triển khai | — | exit 0; 2 warning có từ trước |
| `npm run build` | Người triển khai | — | exit 0 |
| `npm run test` | Người triển khai | Vitest + Jest | exit 0; web 100/100, backend 174/174 (không đổi so với `43f10f0`) |
| 12 hook × 5, Chrome 154, test tại `43f10f0` | Người triển khai | Hook thật, transport fixture | 49/11 — tái hiện R03 |
| 12 hook × 5, Chrome 154, test đã sửa | Người triển khai | Hook thật, transport fixture | 60/60, `retries=0` |
| 12 hook × 5, Chromium 149, test đã sửa | Người triển khai | Hook thật, transport fixture | 60/60, `retries=0` |
| 28 fixture + 12 hook, mỗi trình duyệt một lượt | Người triển khai | Fixture UI + hook | 40/40 trên cả hai, `retries=0` |
| Toàn bộ `npx playwright test --retries=0` | Người triển khai | Gồm 5 ca **backend thật** (database test cô lập, đã xoá) | 45/45 |
| Ba phép kiểm độ nhạy (§42.4) | Người triển khai | Mutation tạm, đã khôi phục | Fail đúng ca mong đợi |
| Nguyên test tại `43f10f0`: 37 pass / 3 fail; diagnostic có đồng bộ: 60/60 | **Reviewer** | Chrome 154, `retries=0` | Theo báo cáo re-review |
| CI E2E tại `43f10f0`: 44 passed + 1 flaky | **GitHub Actions** (reviewer và người triển khai cùng đọc log) | CI | Required checks SUCCESS nhờ retry |

Bản diagnostic của reviewer chờ DOM rồi poll `aborted`; nó chỉ là bằng chứng về thứ tự thực thi, không phải requirement. Bản sửa trong PR dùng hàng rào do harness cung cấp, để assertion `aborted` vẫn là assertion chứ không thành điều kiện chờ.

**NOT_RUN:**

- CI tại head mới — chưa có kết quả khi viết mục này.
- Re-review độc lập ở head mới.
- Ma trận viewport, Firefox/WebKit, thiết bị thật.
- Mạng chậm thật cho ngưỡng 15 giây.
- Hook harness trên site đã deploy.

**Không đổi:** code sản phẩm của `apps/web/src`, backend, API, schema, Flutter, Unity, dependency, lockfile, CI, cấu hình Playwright/Vitest. `WEB-02`…`WEB-13` vẫn NOT STARTED.

## 43. Đóng dependency WEB-00 và WEB-01 bằng review độc lập, merge; bắt đầu WEB-02 (2026-10-11)

Ghi bởi agent điều phối, không phải Claude — tác giả WEB-00/WEB-01. Giữ nguyên §35–§42 như lịch sử. §39 đã dành cho AR 8.1b, vì vậy provenance WEB-00 được bổ sung ở đây.

### 43.1. WEB-00

- Review độc lập cuối tại `1827ea84c4b59523424ca0a9f3f1f979dcd8ff29`: [quyết định trên PR #87](https://github.com/lexuansang2004/NovaWay/pull/87#issuecomment-6096992054). §38 là tự phê duyệt của tác giả và **không được tính là phê duyệt độc lập**.
- Quyết định đăng qua tài khoản GitHub chủ dự án, cũng là tài khoản tác giả PR; độc lập giữa các agent, không giả định đó là GitHub APPROVED của người dùng thứ hai.
- PR #87 đã MERGED vào develop, commit `f563a0d1eda919ffb5339eeb5f30979e23967df3`. Ba required checks đã PASS theo quyết định review. Gate tài liệu đóng; các AC triển khai không tự thành PASS vì tài liệu merge.

### 43.2. WEB-01

- Review độc lập cuối PASS tại `cdd6967ce8ad0a6d3dbe587f9a784795f0a1a6ec`: [quyết định trên PR #88](https://github.com/lexuansang2004/NovaWay/pull/88#issuecomment-6105540126). R01 (cleanup retry), R02 (busy state) và R03 (hàng rào vòng đời của test) đều được đóng bằng source, test độc lập và CI, không chỉ dựa log tác giả.
- Reviewer tự chạy: lint/build PASS (warning cũ giữ nguyên); web 100/100, backend 174/174; nguyên 12 hook test lặp 5 lượt = 60/60, zero retry/flaky/skip; fixture UI 28/28, không retry. Trình duyệt Chrome 154.0.8037.98, Windows, 1280×720. Không gọi 60 lượt là 60 kịch bản riêng.
- [CI đúng SHA, run 38111580481](https://github.com/lexuansang2004/NovaWay/actions/runs/38111580481): Backend + Web + shared-types, E2E, Mobile đều SUCCESS; E2E log **45 passed, không flaky/retry**, khác head cũ 44 pass + 1 flaky. Vercel checks SUCCESS. Reviewer không chạy lại năm backend-real E2E local; chúng được xác nhận từ CI.
- Chủ dự án yêu cầu merge nếu đạt. Head/checks được kiểm lại trước khi chuyển Ready và squash merge; PR #88 đã MERGED vào develop tại `4be69b84cc57229ed21da6e792e25e577ee728b1`. Không force-push, không sửa checkout chính hoặc thay đổi Flutter có sẵn.
- N01 (biên rate limit E2E) và N02 (POST login pending sau relogin) vẫn OPEN, không được coi đã sửa. N02 cần đặc tả được duyệt ở micro-step riêng. Chưa có evidence thiết bị thật, ma trận RWD hay mạng chậm thật cho WEB-01.

### 43.3. WEB-02 bắt đầu sau merge

Baseline `4be69b8`, branch `feat/web-responsive-navigation`; chỉ shell/navigation trong apps/web, không đổi auth/API/schema hoặc nội dung bốn trang tài khoản. Frontend agent triển khai; UX/QA agent review độc lập; Lead tích hợp. **IN PROGRESS, chưa có quyết định PASS gate merge Windows.** Thiết bị WEB-VH1/VH2 vẫn NOT_RUN; không cần Mac/iPhone cho gate Windows. Các bước WEB-03…WEB-13 chưa bắt đầu.

## 44. WEB-02 — responsive shell/navigation, review độc lập và evidence local (2026-10-12)

**Trạng thái tại commit chứa record này:** review kỹ thuật độc lập PASS; kiểm tra local bên dưới đã chạy; chờ required PR checks và quyết định đóng gate merge Windows. Chưa merge, WEB-03 chưa bắt đầu. Baseline `4be69b8`; branch `feat/web-responsive-navigation`; commit message theo plan: `feat: add responsive web navigation`. §35–§43 được giữ nguyên.

### 44.1. Hành vi và phạm vi

- Bề rộng CSS <1024: header với nút mở drawer có tên; ≥1024: sidebar. Chỉ một cây navigation được mount; Outlet/form giữ nguyên identity khi đổi breakpoint.
- Drawer quản lý focus, Escape/nút đóng/bấm ngoài, chọn route kể cả route hiện tại, nested account menu, Browser Back/Forward; resize dọn portal/scroll lock và đưa focus sang control còn hiển thị nếu focus thuộc navigation.
- Navigation cuộn trong chiều cao thực, nhãn và email đầy đủ wrap; control chính tối thiểu 44×44 CSS px. Email tách khỏi nút tài khoản để anchor không vượt viewport. Account popup được fit theo viewport khi mount, resize và khi animation của chính nó kết thúc; mở sau khi thả pointer để tránh chọn nhầm mục nằm đè lên trigger.
- Chỉ AppLayout/ResponsiveNavigation/Sidebar, một fixture spec và hồ sơ tài liệu. Không đổi API/schema/auth service, nội dung trang tài khoản, Flutter/Unity, dependency/lockfile hoặc cấu hình CI.

### 44.2. Review độc lập

Reviewer `web02_final_review` không viết source hoặc tài liệu trong PR; Lead tích hợp khác các Frontend agent viết source. Review source trước/sau, chạy diagnostic độc lập, không chỉ đọc log tác giả.

- R04 [P2]: email dài làm trigger cao hơn viewport, popup/logout nằm ngoài màn hình ở 320×180 và 320×568 khi tăng root CSS font 32px. Đã tái hiện độc lập; cách sửa đầu còn đo rectangle trong animation. Bản cuối refit sau animation thật, có callback ref/RAF hợp lệ và cleanup. Thuộc tính `onPlaced` không được public type của thư viện hỗ trợ đã loại; build xác nhận lại PASS.
- Reviewer đóng R04: bốn cấu hình keyboard Enter/Space/ArrowDown, Home/End, Escape/focus PASS; cùng diagnostic với animation/transition tắt cũng PASS; menu 99% trong viewport trước resize. Bốn cấu hình viewport với nested account portal và sáu vòng chuyển breakpoint mỗi cấu hình PASS; không pageerror hay lock còn sót. Một regression đổi chiều cao chạy lại độc lập PASS, retries=0.
- Source identity đã review: Sidebar SHA-256 `FAF618A0F073648423D35CE6CA25790ED9DA616B00CA4F20386EC8B836B58238`; ResponsiveNavigation `1EFDBEE8905865F30F0BA9D26067F3C666FCA2F5C6CE55E8534BD49E772346E7`; AppLayout `4F94D8E09E6E1E94FE9343D7A2E45B68D00081558706B7C14C04A2BC2E2EAEB1`; fixture spec `AD8FB646D4D1CE5BE891F679A133E254587B7BD7810FB58FAC27D7862C53D1F5`.
- Reviewer không tự chạy các phép native zoom, Narrator hoặc backend-real; các nguồn bên dưới ghi riêng. Đây không phải chứng nhận accessibility hay release toàn dự án.

### 44.3. Evidence local theo nguồn

| Kiểm tra | Nguồn | Môi trường / phạm vi | Actual |
| --- | --- | --- | --- |
| lint / build | Lead, chạy từng lệnh kiểm exit riêng sau sửa type | Root workspace, Node 24.17.0 | PASS; hai warning Fast Refresh và warning chunk-size cũ còn giữ |
| unit tests | Lead | Web Vitest / backend Jest | 100/100 và 174/174 PASS; không đổi service/backend trong lượt sửa CSS/lifecycle menu |
| Fixture navigation | Frontend agent | Chrome 154.0.8037.98, one worker, retries=0; `apps/web/e2e/responsive-navigation.fixture.spec.ts` | 15/15 PASS; viewport/mouse/keyboard; ca riêng touch/DPR2 thực hiện tap |
| Viewport + resize | Fixture spec / reviewer diagnostic độc lập | 320×568, 844×390, 1024×768, 1280×720; 1023↔1024↔1025; thêm 1024×180 | PASS trong phạm vi shell, focus, form giữ dữ liệu, logout/deep link/404 |
| CSS stress / R04 | Frontend / reviewer | Root font 32px; 320×180/568; popup resize 568→180→390→568→180→568 | PASS sau sửa; không gọi đây là native text zoom |
| True browser zoom | Lead | Chrome 154, content size 1280×720 tại 100%; browser setting thật | 200%: CSS 640×360/DPR2; 400%: CSS 320×180/DPR4; root font vẫn16px; menu/action/focus PASS sau animation thật |
| Native text-only 200% | Lead | Firefox 144.0, profile tạm; viewport BiDi 390×844 và1280×720, DPR1 | Width/DPR không đổi; CSS text14→28px, glyph height19→37px; action/menu PASS |
| Screen-reader tên control (AC-RWD-10) | Lead, Computer Use / Narrator Speech recap thực tế | Narrator10.0.26100.8972, Chrome154,390×844, fixture tài khoản tổng hợp | PASS spot-check: dialog/close button, navigation/link, account button+popup role, Hồ sơ cá nhân1/5, Quyền riêng tư2/5, Cài đặt ứng dụng3/5 |
| Required PR checks / regression backend thật | GitHub Actions | Head PR chứa record này | PENDING tại lúc viết — không thay bằng local PASS |

Phép browser zoom dùng setting Chrome trong profile tạm, không CSS zoom hoặc thu nhỏ viewport. Chờ completion của animation trước đo bounding box; capture surface trực tiếp tránh screenshot bị crop do context DPR không đổi theo browser zoom. Firefox bundled151 tải được nhưng không launch do assembly `mozglue`; dùng Firefox144 đã cài và Selenium trong môi trường QA ngoài Git. Không thay dependency dự án hoặc profile trình duyệt cá nhân.

Narrator spot-check là output thật đọc trong Speech recap, không suy từ aria-label. Lượt kiểm rộng hơn bị ngắt bởi timeout của browser-read wait/kernel reset; **không** gán PASS cho toàn bộ Escape/resize khi Narrator bật hoặc mọi menu item. Các luồng keyboard/focus được xác nhận riêng bởi fixture/reviewer. Windows từ chối tắt Narrator tự động; chủ dự án đã được báo phím Win+Ctrl+Enter để tắt. Không nâng quyền hoặc đổi security/privacy setting. Không thêm ảnh hoặc thông tin cá nhân vào Git.

### 44.4. Còn mở

- Required checks phải SUCCESS ở đúng head; đọc log E2E để phân biệt sạch với flaky/retry. Regression backend-real auth/vehicle/trip-observation/analytics nằm trong golden path của CI, chưa được Lead chạy lại local ở bước này.
- WEB-VH1 Android Chrome thật và WEB-VH2 Safari iPhone thật: NOT_RUN, gate công bố hỗ trợ thiết bị tách riêng theo spec §4.7. Không tuyên bố hỗ trợ thiết bị từ emulation.
- Các nội dung dashboard/login/form/map/analytics/bốn trang tài khoản thuộc WEB-03…WEB-12; các hàng ma trận toàn route còn NOT_RUN. WEB-02 chỉ xác nhận shell/navigation subset theo evidence, không đánh PASS RWD toàn sản phẩm.
- N01/N02 của WEB-01, Privacy Content Gate trước WEB-11 và quyết định preference trước WEB-12 vẫn giữ nguyên. Không gộp code thêm vào PR này.

## 45. WEB-02 đóng gate Windows và merge PR #89; WEB-03 bắt đầu (2026-10-12)

Ghi bởi Lead điều phối. §44 giữ như snapshot local trước CI; mục này bổ sung kết quả cuối, không sửa lịch sử. [Quyết định gate trên PR #89](https://github.com/lexuansang2004/NovaWay/pull/89#issuecomment-6117950112) nêu reviewer QA/UX độc lập với các Frontend agent, Lead tích hợp và thực hiện native zoom/Narrator; đăng qua tài khoản GitHub chủ dự án, không giả native GitHub approval của người thứ hai.

- Head đã duyệt và merge: `2906d75a6ab30fab57f5155c847efca2752f6844`. Source hashes khớp review độc lập; các finding đều đóng; selected-name Narrator record được reviewer đối chiếu với AC-RWD-10, không coi đó là lượt chạy Narrator thứ hai.
- [CI run38204986222](https://github.com/lexuansang2004/NovaWay/actions/runs/38204986222) headSha đúng: Node, E2E, Mobile và Vercel SUCCESS. Lead đọc log E2E: **60 passed (1.5m), không flaky/retry**, gồm regression backend thật auth/vehicle/trip-observation/analytics.
- Chủ dự án cho phép merge khi đạt và tiếp tục bước kế tiếp. Đã kiểm lại head/checks, chuyển Ready và squash merge PR #89 vào develop tại `1c02617ab604b1eace11011e50874d690a3c157f`. **WEB-02 gate merge Windows PASS, đã MERGED.** WEB-VH1/VH2 vẫn NOT_RUN; không dùng một COMPLETED chung hoặc tuyên bố hỗ trợ thiết bị.
- Tree Git của develop `1c02617` bằng tree của head PR `2906d75` (`d7643395932169dbbeb36b5ff0779daede15c53c`); không có code mới ngoài tree đã kiểm. Checkout chính có thay đổi Flutter được giữ nguyên; không pull/reset/stash checkout đó, không tạo PR lên main.
- WEB-03 bắt đầu từ develop `1c02617`, branch `style/web-login-responsive`. Chỉ layout trang/form/notice đăng nhập; không sửa auth contract/semantics hoặc N02. Gate Windows theo plan và spec; bàn phím/thiết bị thật vẫn ghi riêng. **IN PROGRESS, chưa có kết quả gate WEB-03.** WEB-04…WEB-13 chưa bắt đầu.
- Narrator test cleanup vẫn chưa được Windows cho phép tự động; chủ dự án đã được hướng dẫn Win+Ctrl+Enter. Không nâng quyền hoặc đổi setting bảo mật/quyền riêng tư. Điều này không được ghi nhầm thành đã dọn xong.

## 46. WEB-03 — diễn giải phạm vi kiểm tra layout đăng nhập (2026-10-12)

Ghi bởi Lead trước khi đóng gate. Baseline `1c02617`, branch `style/web-login-responsive`; **IN PROGRESS, không phải kết quả kiểm thử hoặc phê duyệt merge**. §35–§45 được giữ nguyên.

- Plan WEB-03 tham chiếu AC-RWD-06, nhưng nguyên văn AC này mô tả form phương tiện, nút Lưu/Huỷ và lỗi gắn trường. Với `/login`, áp dụng phần nguyên tắc layout/form/scroll/giữ dữ liệu khi đổi kích thước của NFR-RWD-05 cùng AC-RWD-01/04; không thêm Lưu/Huỷ, validation hoặc nghiệp vụ phương tiện vào đăng nhập. Form xe và toàn bộ AC-RWD-06 riêng cho xe được kiểm tại WEB-06.
- Phạm vi WEB-03: bố cục trang, form, nhãn, thông báo lỗi phiên và trạng thái retry/submitting trên màn hình hẹp/thấp; giữ nguyên auth contract, trạng thái phiên, nút chủ động đăng nhập lại và N02. Không thêm ghi nhớ đăng nhập hoặc thay hành vi POST login.
- Frontend agent tạo regression trước sửa. Reviewer QA/UX độc lập kiểm source và diagnostic riêng; Lead kiểm native browser zoom và native text-only zoom trong profile tạm. CSS tăng font, viewport emulation và giảm chiều cao cửa sổ phải ghi đúng loại, không gọi là zoom hoặc bàn phím thiết bị thật.
- Gate Windows chỉ đóng sau test mục tiêu, regression, lint/test/build, independent review và required checks ở đúng head đều đạt. WEB-VH1/VH2 và bàn phím ảo thật vẫn NOT_RUN; không dùng kết quả Windows để công bố hỗ trợ thiết bị.

## 47. WEB-03 — layout đăng nhập, review độc lập và evidence local (2026-10-12)

**Trạng thái khi ghi record:** review kỹ thuật độc lập PASS; các phép local bên dưới đã chạy; required checks và merge Windows còn chờ. WEB-04 chưa bắt đầu. Baseline `1c02617`, branch `style/web-login-responsive`, commit message theo plan `style: improve responsive login layout`. §35–§46 giữ nguyên.

### 47.1. Trước/sau và phạm vi

- Frontend agent tái hiện trên source baseline: lỗi credential dài ở viewport320×568 với root CSS font32px làm paragraph rộng670px/scrollWidth3437px; `overflow-hidden` ngoài trang giấu phần tràn. Regression FAIL trước sửa, PASS sau sửa. Đây là CSS stress, không phải native zoom.
- Form/notice/progress dùng chung wrapper có width rõ và min-width0; cột brand/form co theo không gian thực; trang cuộn dọc tự nhiên thay vì che nội dung. Nhãn/error wrap, input/action có chiều cao tự động và tối thiểu44px. Không thay label/input ID/autocomplete, form payload, validation, auth callback hoặc service.
- Lượt keyboard phát hiện lớp motion trang trí tạo Tab stop rỗng trước submit. `tabIndex=-1` chỉ bỏ lớp trang trí khỏi thứ tự Tab; button thật vẫn submit bằng Enter. Không thêm nghiệp vụ hoặc thay animation preference.
- Source chỉ LoginPage/LoginForm và styling Notice/Progress; protected SessionCheckErrorScreen không đổi. Không backend/API/schema, Flutter/Unity, generic primitives, dependency/lockfile hoặc cấu hình CI. N01/N02 của WEB-01 giữ OPEN.

### 47.2. Review độc lập và identity

Reviewer QA/UX `web02_final_review` không viết source/test/docs trong PR, không commit/merge. Đọc diff source, fixture18 ca và docs §45–§46; chạy probe riêng, error text khác fixture tác giả. **PASS, không có finding chặn** trên snapshot freeze:

- LoginPage SHA-256 `8A90BCA953A98787889C8589374907DE00E2E1DDA462130305729E83CCC3A609`.
- LoginForm `2B330F442BABC37E61BF4819988D1D12E3E83179BAAFF3E9A164B42CB95E66E6`.
- SessionCheckError `E1A838DDDF64CCB6E9EA80C6C3C86797C7CF1F4E60CF4D87C95A90F50B60D034`.
- Login fixture `32ED6071EC3453256377F457E455629A7967D48A0B5D57C103DCAD13D3BCE037`.

Probe riêng: tám cấu hình empty/credential-error/resize (320×568,390×844,844×390,1280×720, biên1023/1024/1025×800,320×180 root32) và ba cấu hình notice→retry-busy/reduced-height. Toàn bộ PASS: text/document không tràn ngang, control cuộn tới được với full bbox, email/password/focus giữ nguyên, token còn giữ và form dùng được. Đây là11 lượt cấu hình, không cộng thành test của suite18 hoặc73. Reviewer không chạy native zoom, Firefox hoặc backend-real; nguồn đó ghi riêng.

### 47.3. Gate local theo nguồn

| Kiểm tra | Nguồn / môi trường | Actual |
| --- | --- | --- |
| Lint / production build | Lead, từng lệnh exit riêng trên source freeze | PASS; hai warning Fast Refresh và chunk-size warning cũ giữ nguyên |
| Unit tests | Lead, Vitest/Jest | Web100/100, backend174/174 PASS |
| Login fixture | Frontend agent, Chrome154.0.8037.98, one worker/retries0 | 18/18 PASS; C320/360/390/430, V05, VB3, text stress, submitting/error/session failures/timeout/retry, keyboard; touch390×844/DPR2 có input và submit tap thật |
| Regression fixture / hook | Lead, Chrome154, one worker/retries0 | 73/73 PASS (18login+15navigation+28sessionUI+12hook); không backend thật trong lượt local này |
| Browser zoom thật | Lead, Chrome154 profile tạm, content1280×720 ở100% | 200% CSS640×360/DPR2 và400% CSS320×180/DPR4; credential-error, session-notice, submitting, retry-busy =8 lượt PASS; bbox/scroll/value/token và capture surface |
| Native text-only200% | Lead, Firefox144 profile tạm, viewport BiDi390×844 và1280×720/DPR1 | Credential-error, session-notice, submitting =6 lượt PASS; heading20→40px, width/DPR không đổi, text/control/value/token dùng được |
| Required checks / backend-real regression | CI của PR chứa record này | PENDING khi viết; phải kiểm đúng head và đọc E2E log, không gán local PASS thay CI |

Native zoom dùng setting thật trong profile browser tạm; không đổi profile cá nhân hoặc dependency dự án. Helper Firefox đã sửa locator đo heading để chọn heading login đang hiển thị, không heading brand bị ẩn; phép đo đầu sai không dùng làm evidence cuối. Native single-line input được cuộn text bên trong, không đòi email dài wrap như paragraph. Visual QA xem capture Chrome400% và Firefox text200%; nội dung dưới fold tiếp cận bằng cuộn dọc, không yêu cầu toàn bộ form vừa một màn hình.

### 47.4. Giới hạn còn giữ

- WEB-VH1/VH2, bàn phím ảo thật/safe area: NOT_RUN, gate thiết bị riêng, không chặn merge Windows nhưng chặn công bố hỗ trợ. Giảm chiều cao viewport không thay thiết bị thật.
- Không đánh PASS toàn ma trận route/thiết bị; chỉ login subset được ghi ở W03. Không claim WCAG audit, Narrator run mới hoặc Firefox toàn regression từ sáu lượt text-zoom.
- Lead kiểm read-only sau lượt Narrator trước: process Narrator không còn chạy; không ghi thành agent đã tự tắt bằng quyền cao. §44–§45 là lịch sử tại lúc trước, không bị sửa.
- WEB-04 chỉ bắt đầu sau required checks/review cuối và merge WEB-03; Privacy Content Gate và các quyết định preference trước WEB-11/12 giữ nguyên.

## 48. WEB-03 đóng gate Windows và merge PR #90; WEB-04 bắt đầu (2026-10-12)

Ghi bởi Lead điều phối sau merge. §47 là snapshot local trước CI và được giữ nguyên. [Quyết định phê duyệt cuối trên PR #90](https://github.com/lexuansang2004/NovaWay/pull/90#issuecomment-6122549124) có provenance QA/UX độc lập với Frontend author và Lead tích hợp; đăng qua tài khoản chủ dự án, không giả phê duyệt GitHub của người dùng thứ hai.

- Head đã duyệt `c845e74aceae7b7d4e2c2b9bacd9bbd88136fdfd`; bốn source/test hashes giữ nguyên từ review. QA audit thêm docs/evidence JSON cuối: PASS, không finding chặn; phân biệt18 fixture tác giả,73 regression Lead và11 lượt probe reviewer, không cộng số liệu sai.
- [CI run38236742395](https://github.com/lexuansang2004/NovaWay/actions/runs/38236742395) đúng headSha: Node, Mobile, E2E và Vercel SUCCESS. Lead đọc E2E log: **78 passed (1.8m), không flaky/retry/fail/skip**, gồm regression backend thật.
- Đã kiểm lại checks/head, chuyển Ready và squash merge PR #90 theo yêu cầu của chủ dự án. Merge commit `20b9bc579191454ed8e5c3b2f3ecd14fec5c844a`; merge/head tree cùng `2cc6c362ab428ff4f8b942a2f98526acf5f98147`. **WEB-03 gate merge Windows PASS, MERGED; WEB-VH1/VH2 và bàn phím thật vẫn NOT_RUN.** Không merge main hoặc suy thành production release.
- WEB-04 bắt đầu sau merge từ develop `20b9bc5`, branch `style/web-dashboard-responsive`. Chỉ Dashboard layout và sizing tối thiểu của StatCard nếu cần; StatCard còn dùng trong Analytics nên phải kiểm regression label/tổng số hiện hành, không triển khai WEB-08. Card `—` và badge Online tĩnh được giữ, không gọi đó là số liệu hoặc health API thật.
- Frontend author và reviewer QA/UX tiếp tục riêng biệt; Lead owns docs, native zoom, gate và CI. WEB-04 **IN PROGRESS, chưa PASS**. WEB-05…WEB-13 chưa bắt đầu. N01/N02, Privacy Content Gate, quyết định preference và gate thiết bị giữ nguyên; checkout chính và thay đổi Flutter có sẵn không bị chạm.

## 49. WEB-04 — Dashboard reflow, review độc lập và evidence local (2026-10-12)

**Trạng thái khi ghi record:** review kỹ thuật độc lập PASS; gate local đã chạy; required PR checks/merge Windows còn chờ. WEB-05 chưa bắt đầu. Baseline `20b9bc5`, branch `style/web-dashboard-responsive`, commit message `style: improve responsive dashboard layout`. §35–§48 được giữ nguyên.

### 49.1. Tái hiện và phạm vi

- Frontend agent tái hiện trước sửa tại320×568/root CSS font32px: badge Online x332.47→481.91 và CTA x113→441.64 vượt main0→320; caption client94/scroll98, bốn giá trị `—` client14/scroll48. Parent overflow có thể giấu lỗi. Test baseline FAIL, sau sửa PASS; đây là CSS stress, không native zoom.
- Dashboard có gutter đáp ứng không gian, header/action wrap, nút cao tự động/tối thiểu44px. Grid theo chiều rộng container: một cột khi hẹp, hai từ28rem, bốn từ56rem; không giả định sidebar ở1024 còn đủ chỗ cho bốn cột.
- StatCard dùng chung với Analytics chỉ đổi min-width/wrap/gap/icon-shrink; props, value/label/accent, Analytics source/formula/filter/chart và API không đổi. Regression analytics kiểm tổng/bộ lọc hiện hành; không triển khai WEB-08.
- Giữ nguyên bốn giá trị `—`, badge Online **tĩnh**, route `/start-trip` chỉ để quan sát. Dashboard không thêm metric API; action không tạo POST start/end trip. Không biến placeholder thành số liệu thật hoặc health check thật.
- Source chỉ DashboardPage/StatCard và một fixture mới. Không auth/navigation/service, backend/API/schema, Flutter/Unity, generic primitives, dependency/lockfile hoặc CI configuration.

### 49.2. Review độc lập và source identity

Reviewer QA/UX `web02_final_review` không viết source/test/docs trong PR. Đọc source/consumer/fixture và chạy probe riêng:13 cấu hình PASS, gồm C, biên767/768/769 và1023/1024/1025, chiều cao thấp, root32 CSS stress riêng. Kiểm main/text/control bbox, label/icon không đè, một cột khi320px, bốn `—`/Online tĩnh, no metric API, focus/route qua resize và Enter sang `/start-trip` không POST. Reviewer tự chạy lại một test StatCard/analytics: **1/1 PASS, retries0**. Không coi13 lượt probe là13 test của tác giả; không gán native zoom/unit/CI của Lead thành reviewer tự chạy.

Source/test frozen SHA-256:

- DashboardPage `3A9E2D3514E418D5A84A5D4EEF6AF86005BBA4CE5BB5241E0C8D6D1C1CED7C7A`.
- StatCard `BC4DA4A0369CD267A8600F2610BFC612125C98B3F0CE95CD645317D4D2A4DE97`.
- Dashboard fixture `B8AC2F386767A6F7412C7B776FBC6D1FA75DD7570EEFE6F60046FBB95C6EE474`.

**Technical review PASS, không finding chặn**, chưa thay required checks hoặc gate thiết bị.

### 49.3. Evidence local theo nguồn

| Kiểm tra | Nguồn / môi trường | Actual |
| --- | --- | --- |
| Lint/build | Lead, từng lệnh exit riêng trên source freeze | PASS; hai Fast Refresh warning và chunk-size warning cũ giữ nguyên |
| Unit tests | Lead, Web Vitest / backend Jest | 100/100 và174/174 PASS |
| Dashboard fixture | Frontend agent, Chrome154.0.8037.98, one worker/retries0 | 13/13 PASS:6 viewport,3 CSS-stress, biên md/lg/focus, keyboard CTA, touch390×844/DPR2 có tap, shared analytics regression |
| Full fixture/hook regression | Lead, Chrome154, one worker/retries0 | 86/86 PASS (13dashboard+18login+15navigation+28sessionUI+12hook); không backend thật trong lượt này |
| Native browser zoom | Lead, Chrome154 profile tạm, content1280×720 ở100% | 200% CSS640×360/DPR2 và400% CSS320×180/DPR4:2 lượt PASS; text/card/CTA cuộn tới được, static values giữ, action route đúng |
| Native text-only200% | Lead, Firefox144 profile tạm, viewport BiDi390×844 và1280×720/DPR1 | 2 lượt PASS; heading24→48px, glyph32→64px, width/DPR không đổi; static values/action route giữ nguyên |
| Required checks / backend-real regression | CI của PR chứa record này | PENDING khi viết; không thay bằng local PASS; phải đọc đúng head/E2E log |

Visual QA xem actual Chrome400% action và Firefox text200% cards capture. Nội dung dưới fold tiếp cận qua cuộn dọc; không đòi tất cả card vừa một màn hình. Browser profile/fixture data tổng hợp/diagnostics ngoài Git; không đổi profile cá nhân, đọc secret hoặc đưa screenshot vào Git. `git diff --check` sạch; main checkout và thay đổi Flutter có sẵn giữ nguyên.

### 49.4. Giới hạn

WEB-VH1/VH2 và safe area/thiết bị thật NOT_RUN; không công bố hỗ trợ từ emulation. Không claim dashboard metric/API mới, đầy đủ Analytics RWD, full Firefox regression, Narrator mới hoặc WCAG audit. N01/N02, Privacy Content Gate và quyết định preference giữ OPEN. WEB-05 chỉ bắt đầu sau exact-head required checks và merge WEB-04.

## 50. WEB-04 đóng gate Windows và merge PR #91; WEB-05 bắt đầu (2026-10-12)

Ghi bởi Lead sau merge; §49 giữ nguyên như snapshot trước CI. [Phê duyệt cuối trên PR #91](https://github.com/lexuansang2004/NovaWay/pull/91#issuecomment-6123077026) có provenance Frontend author, QA/UX reviewer độc lập và Lead tích hợp riêng; đăng qua tài khoản chủ dự án, không giả GitHub approval của người dùng thứ hai.

- Head đã duyệt `ae83093562fbf0e1ab2b62fe1af40badb49f8832`; source/test hashes khớp review. QA audit cuối scope6 file, docs/evidence/JSON PASS, không finding chặn; REVIEW_NOTES của PR chỉ nối thêm52 dòng.
- [CI run38239359669](https://github.com/lexuansang2004/NovaWay/actions/runs/38239359669) đúng headSha: Node/Mobile/E2E/Vercel SUCCESS. Lead đọc E2E log: **91 passed (2.3m), không flaky/retry/fail/skip**, gồm backend-real regression. Job chờ lâu ở bước cài trình duyệt trước suite; không dùng retry để che lỗi test.
- Đã kiểm lại head/checks, chuyển Ready và squash merge theo yêu cầu chủ dự án. Merge commit `d5c6d460c56bb2dafb46976aca912d4accd36ce0`; merge/head tree cùng `eb94d6427ec93ae664da6d34d59ece847e995fd0`. **WEB-04 gate merge Windows PASS, MERGED; gate thiết bị vẫn NOT_RUN.** Không merge main hoặc tự công bố release.
- WEB-05 bắt đầu từ develop `d5c6d46`, branch `fix/web-vehicle-list-responsive`. Tái sử dụng worktree sạch, branch WEB-04 được giữ nguyên; không thay checkout chính có Flutter dirty. Chỉ list/action/inline-confirm của VehiclesPage, không triển khai VehicleForm WEB-06 hoặc thêm API/schema/permission/state semantics.
- Giới hạn fixture hợp lệ đã đối chiếu DTO và schema: plate≤20, brand_model≤100. Tên nút phải gồm hành động và xe; control chính44px. Focus khi open/cancel/delete phải kiểm runtime, không suy mất focus chỉ từ việc JSX đổi nhánh vì React có thể reuse Button; chỉ sửa hành vi UI cần cho lỗi thật và không giật focus từ control còn tồn tại khi async hoàn tất.
- AC-RWD-10 yêu cầu selected-name spot-check bằng trình đọc màn hình cho nút xe; evidence navbar cũ không thay phần này. Narrator hiện tắt, NVDA không có tại các đường dẫn cài chuẩn; Lead đã hỏi chủ dự án trước khi bật Narrator tạm vì lượt trước Windows chặn cleanup tự động. **Chưa có reader output mới; không tính accessibility tree thành reader PASS.**
- WEB-05 IN PROGRESS, chưa PASS gate; WEB-06…WEB-13 chưa bắt đầu. N01/N02, Privacy Content Gate, preference và gate thiết bị giữ nguyên.

## 51. WEB-05 source/test freeze, review kỹ thuật và evidence local (2026-10-15)

### 51.1. Phạm vi và provenance

Lead tiếp tục công việc bị gián đoạn từ §50 trên branch `fix/web-vehicle-list-responsive`, base/develop `d5c6d460c56bb2dafb46976aca912d4accd36ce0` (fetch/ls-remote kiểm lại). Giữ nguyên phần đang làm dở và checkout chính có thay đổi Flutter; không tự tạo requirement từ hình tài liệu tốt nghiệp.

- Frontend author: agent `/root/web05_implementation`; chỉ sửa `VehiclesPage.tsx` và fixture mục tiêu. QA/UX reviewer `/root/web05_independent_review` không viết/sửa hai file này; Lead `/root` tích hợp, chạy gates/native zoom/reader và quản lý PR. Đây là ba vai trò/phiên agent riêng, không giả tài khoản GitHub reviewer thứ hai hoặc model bên ngoài chưa gọi được.
- List/action/inline-confirm reflow theo container; plate20/brand100 hợp lệ không bị che; nút có tên hành động + xe và mục tiêu44px. Không sửa VehicleForm (WEB-06), services, auth/API/schema, Flutter/Unity, dependency, lockfile hoặc CI.
- Probe baseline trước sửa cho thấy Add/plate/brand/badge vượt main ở320px/CSS root32; icon32px chưa có tên. Open/cancel đã giữ focus nhờ React reuse Button trên cả xe active và inactive; không coi đổi nhánh JSX là bằng chứng mất focus.
- Chỉ sửa lỗi focus thực tế khi DELETE thành công gỡ dòng đang giữ focus: intent thuộc thao tác, theo dõi focus đã chuyển, yêu cầu dòng đã gỡ/BODY/document đang có focus/page còn mount, target Add ref riêng. Lỗi API/unmount xoá intent; không autofocus nút destructive hoặc giành focus của form/control/dialog/route khác. Không đổi semantics nghiệp vụ CRUD.

### 51.2. Snapshot đã review

- VehiclesPage SHA-256 `D3789A02B36BFD9BCCD25025DD7EC959AFF8D445C764EA2AD1917F63ADB4F9D0`.
- Fixture `vehicle-list-responsive.fixture.spec.ts` SHA-256 `1E952E2D69970453EAA96562AA7D323771A1601EA14652F3FBF0D659398B012C`.
- QA/UX review source/test PASS, không finding chặn trên snapshot; báo cáo `WEB_05_INDEPENDENT_REVIEW.md` và diagnostics lưu ngoài Git cùng gói audit của Lead. Không thay thế final integration/CI approval.

### 51.3. Actual theo nguồn; chưa đóng gate hồi quy

| Kiểm tra | Người chạy / môi trường | Actual |
| --- | --- | --- |
| Fixture mục tiêu | Frontend author, Chrome, one worker/retries0 | 19/19 PASS; keyboard/async subset lặp3:18/18 PASS; tsc-b exit0 |
| Probe độc lập | QA/UX reviewer, Chrome155.0.8059.79, fixture riêng | 25 tình huống:24 PASS,1 NOT_VERIFIED (headless không tạo blur tab thật); guard hasFocus=false instrumented PASS, không gọi đó là background-tab thật |
| Native browser zoom | Lead, Chrome155.0.8059.79, profile tạm | 200% CSS640×360/DPR2 và400% CSS320×180/DPR4 từ content1280×720:2 lượt PASS;3 xe active/inactive, tên dài/inline-confirm/cancel/action44px, không request ghi |
| Native text-only200% | Lead, Firefox144 profile tạm, BiDi390×844 và1280×720/DPR1 | 2 lượt PASS; heading24→48px; glyph32→128px ở390 do wrap,32→64px ở1280; width/DPR giữ nguyên; không CSS-root giả native zoom |
| Reader selected-name spot-check | Lead, Narrator10.0.26100.8972 + Chrome155, fixture headed riêng | Actual Speech recap đọc tên + role của nút Đặt đang dùng và Sửa cho xe DEMO-0001: PASS selected2; không claim mọi nút/full reader audit |
| Lint / build / unit | Lead, từng exit code riêng | lint/build exit0; hai Fast Refresh warning và chunk-size warning cũ; web100/100,backend174/174 PASS |
| Full fixture/hook regression đầu | Lead, Chrome155, one worker/retries0; đồng thời có native reader inspection | 103 PASS,2 FAIL: loginEmail và formBiển số mất focus khi resize; không báo105/105 PASS |
| Hai ca resize chạy lại | Lead, Chrome155, repeat3/retries0; native browser đã đóng, có diagnostics headless chạy đồng thời | 5 PASS,1 FAIL (Biển số); chưa xác định nguồn lỗi, không kết luận đơn giản là OS blur hay Narrator |
| Required checks / backend-real regression | CI đúng head PR | PENDING khi ghi; không thay bằng local PASS |

Selected reader spot-check dựa trên lời đọc trong Speech recap, không lấy aria-label/accessibility tree làm kết quả reader. UIA của recap báo higher-integrity: không elevation, bypass, đổi cài đặt bảo mật hoặc input vào cửa sổ đó. Chỉ đọc ảnh thụ động; đã nhắc chủ dự án tắt Narrator bằng shortcut đã đồng ý. Browser fixture riêng đã đóng; không claim Lead tự tắt Narrator. Delete/Confirm/Cancel chưa reader-verified trong lượt này; tên và keyboard behavior được test riêng.

Visual QA xem actual Chrome400% inline-confirm và Firefox text200%390 capture: nội dung/action cuộn dọc tiếp cận, không đòi toàn bộ xe vừa một màn. Screenshot/profile/fixture/diagnostics ngoài Git; không dùng dữ liệu cá nhân thật hoặc đọc secret.

### 51.4. Gate còn mở

**WEB-05 chưa PASS gate Windows, chưa phê duyệt merge:** phải xác định hai regression focus resize và có bằng chứng nghiệm thu phù hợp; required checks đúng head và E2E không flaky còn phải kiểm. Không tăng retry/sleep, skip assertion hoặc đổi test để che lỗi. Reviewer instrumented đã thấy activeElement BODY/hasFocus=true ở một số ca, nên không đủ căn cứ gọi đó chỉ là mất focus cửa sổ. Tiếp tục so sánh có kiểm soát, không gán nguyên nhân khi chưa chứng minh.

WEB-06…WEB-13 chưa bắt đầu. WEB-VH1/VH2, keyboard/safe-area thiết bị thật NOT_RUN riêng. N01/N02, Privacy Content Gate và preference giữ OPEN; không công bố release hoặc hỗ trợ mọi thiết bị.

## 52. WEB-05 tích hợp golden-path, đối chứng focus và cập nhật provenance (2026-10-15)

§50–§51 giữ nguyên snapshot. Lead ghi phần này; không biến review của tác giả thành phê duyệt độc lập hoặc xoá các failure trước.

### 52.1. CI đầu và sửa locator tích hợp

[PR #92](https://github.com/lexuansang2004/NovaWay/pull/92) được mở Draft tại `7a299898f0e9169b71edd84538764344b7b33818`. [CI38626502750](https://github.com/lexuansang2004/NovaWay/actions/runs/38626502750) đúng head: Node/Mobile/Vercel SUCCESS; E2E **109 PASS,1 FAIL**, golden-path fail cả retry cấu hình sẵn. Không phải xanh/không phải lỗi rate limit hay thiếu partition trong lượt này.

Log chỉ rõ `golden-path.spec.ts:182` tìm accessible name cũ `Đặt đang dùng`; WEB-05 đã thêm định danh xe vào tên. Tác giả chỉ đổi locator thành tên mới gồm hành động + `licensePlate` động, `exact:true`. Không bỏ assertion, sửa backend, tăng timeout/retry hoặc thay tên production. Reviewer độc lập đã đọc một dòng sửa và xác nhận cùng thao tác/đúng chiếc xe, runtime còn do Lead kiểm.

- Golden-path SHA-256 sau sửa: `9CC30CCC22B756AEAE290757E586BA822594AEC0B593D18341447BB32234311B`.
- Source và fixture mục tiêu giữ hai hash ở §51.2; thực tế scope có thêm một file test tích hợp cũ, không chỉ fixture mới. Local backend-real5/5 PASS, retries0 (golden-path +404/auth regression), database test riêng/provider mock; không dùng DB dev hoặc AWS thật.
- Đính chính version: tác giả đã dùng Chrome channel nhưng không ghi `browser.version()` trong19/19 và18/18, nên version **NOT_CAPTURED**, không phải Chrome154. Baseline W05-R1 cũng không có version capture đủ căn cứ; spec sửa nhãn thành NOT_CAPTURED. Chrome155.0.8059.79 là quan sát runtime riêng của Lead/reviewer, không hồi tố cho các lượt khác.

### 52.2. Đối chứng focus — không suy nguyên nhân từ một lượt xanh

| Điều kiện / nguồn | Actual | Diễn giải |
| --- | --- | --- |
| Full fixture/hook chạy tuần tự, Lead, Chrome155 | 105/105 PASS, retries0 | Có một lượt sạch; không tự xoá failure §51 |
| Hai ca resize lặp10, Lead, chỉ một browser runner, native UI dừng, Narrator còn process | 14 PASS,6 FAIL, cả6 là formBiển số | Không đủ căn cứ quy lỗi chỉ cho browser chạy đồng thời |
| Probe reviewer với pre-focus/assert trước resize | 5/10 PASS; input cùng DOM/còn connected/visible, focus về BODY | Không sửa test chỉ bằng thêm focus ban đầu; chưa xác định nguồn blur. Việc không thấy main-world focus call không loại trừ isolated-world/native/AX |
| User báo đã tắt reader, lượt đầu chạy lại | 18 PASS,2 FAIL; trước lượt vẫn quan sát process Narrator | Không gọi đây là đối chứng reader-OFF sạch |
| Lượt kế tiếp sau xác nhận process Narrator không còn, cùng hai test×10, Lead | Runner record `status:passed`, `failedTests:[]`,20 ca cấu hình; process vẫn không có khi tiếp tục | PASS của cấu hình reader-OFF được quan sát; không chứng minh nguyên nhân gốc hoặc claim đã sửa full reader-ON workflow |

Các lần raw probe khác và failure trace được giữ ngoài Git cùng gói audit; không ghi tổng hợp chúng thành test suite mới. Không thay source hoặc hai test resize để lấy xanh. Actual reader selected-name ở §51.3 vẫn chỉ là hai utterance thật, không bao phủ workflow resize khi reader bật.

### 52.3. Gate cuối trên cây đã tích hợp

Lead kiểm lại reader process count0, backend health/DB test và chạy lại full suite trên Chrome channel, một worker/retries0, không native UI/diagnostic browser đồng thời. **Full suite110/110 PASS (3.6m), exit0, không retry/flaky/skip**, gồm105 fixture/hook và5 backend thật; runner JSON được giữ ngoài Git, không chỉ dựa một ảnh console. Các lệnh lint/build/test đều exit0 riêng; unit web100/100 vàbackend174/174 PASS. Hai Fast Refresh warning/chunk warning cũ giữ nguyên. Sau lượt chạy reader process count vẫn0; đây là kết quả của cấu hình đã quan sát, không claim đã sửa reader-ON workflow.

Reviewer backup `/root/web05_final_review_backup` không phải tác giả hoặc Lead, đọc source/test/contract/hashes/CI và hồ sơ tích hợp riêng; reviewer trước đã dừng vì giới hạn phiên, không giả rằng họ duyệt phần chưa xem. Review kỹ thuật nguồn PASS không thay required checks đúng head mới. PR vẫn Draft; WEB-06 không bắt đầu trước merge.

Gate merge Windows chỉ được đóng bằng actual đã chạy, review tích hợp và CI head mới sạch. Không sửa AC hoặc tự miễn gate. Quan sát mất focus khi reader còn chạy vẫn là **OPEN / nguyên nhân NOT_VERIFIED**, không gọi FIXED; không tuyên bố toàn bộ hỗ trợ Narrator/WCAG. WEB-VH1/VH2 và keyboard/safe-area thiết bị thật giữ NOT_RUN; các OPEN items khác không đổi.

## 53. WEB-05 phê duyệt cuối/merge PR #92; WEB-06 bắt đầu (2026-10-15)

Lead ghi sau merge, giữ nguyên §51–§52 như snapshot và đối chứng lịch sử. [Phê duyệt cuối độc lập](https://github.com/lexuansang2004/NovaWay/pull/92#issuecomment-6194917999) ghi rõ tác giả, reviewer backup `/root/web05_final_review_backup` và Lead là các agent/phiên riêng. Comment đăng qua tài khoản chủ dự án, không giả formal approval của người dùng GitHub thứ hai.

- Head cuối `72e0aa51f921bfe911baf5eebf8501d95cfa7879`; hai hash source/fixture §51.2 và golden-path §52.1 khớp snapshot review. Reviewer backup tự đọc source, contract, tài liệu, runner JSON và CI đúng head; không finding chặn gate Windows theo phạm vi đã định.
- [CI run 38753813722](https://github.com/lexuansang2004/NovaWay/actions/runs/38753813722) đúng head SUCCESS: Node, Mobile, E2E và Vercel. Lead và reviewer đọc log E2E job `116486831738`: **110 passed (2.6m), không flaky/retry/fail/skip**, gồm regression backend thật. Không lấy kết quả head cũ thay head mới.
- Đã chuyển Ready sau checks, squash merge với head guard; không admin bypass hoặc merge `main`. Merge commit `1041e37d0e9694690fdd0584228a3a5abd9ac100`; tree merge/head cùng `d50f6ca597231abe8a8d4bf9a8f9e514cf553ff4`. **WEB-05 MERGED, gate Windows PASS; gate thiết bị NOT_RUN.**
- Reader selected-name chỉ hai utterance đã ghi §51.3. Các ca mất focus khi reader còn chạy vẫn **OPEN, nguyên nhân NOT_VERIFIED**, không gọi FIXED hoặc toàn bộ Narrator/WCAG PASS. Reader process count 0 được xác nhận trước/sau lượt local cuối; không xoá hoặc gán lại nguyên nhân failure cũ.
- Backend test riêng đã dừng; chỉ database tạm do lượt review tạo được xoá và xác nhận không còn. Không chạm DB dev, dữ liệu người dùng hoặc thay đổi Flutter có sẵn ở checkout chính.
- WEB-06 bắt đầu sau merge từ `1041e37`, branch `style/web-vehicle-form-responsive`, tái sử dụng worktree sạch. Frontend author `/root/web06_implementation` chỉ sửa VehicleForm và fixture mới; reviewer `/root/web05_final_review_backup` chỉ đọc/probe độc lập; Lead sở hữu docs, native zoom, integration gates và PR.
- Phạm vi WEB-06 là container/reflow, label/input/error summary/Lưu/Huỷ tiếp cận được, giữ route/dữ liệu/focus qua resize. Không đổi payload, validation, API hoặc nghiệp vụ: brand rỗng vẫn được bỏ khỏi payload; Huỷ không có nghĩa abort POST/PATCH đã gửi. Không thêm maxlength hoặc chính sách huỷ request chưa được duyệt.
- WEB-06 IN PROGRESS, chưa phê duyệt/gate PASS. WEB-07…WEB-13 chưa bắt đầu. Bàn phím ảo, safe area và WEB-VH1/VH2 thật giữ NOT_RUN; N01/N02, Privacy Content Gate và preference giữ OPEN. Chưa cần Mac/iPhone cho gate Windows này.

## 54. WEB-06 form responsive — source freeze, review độc lập và evidence local (2026-10-15)

### 54.1. Phạm vi, baseline và source identity

Base `1041e37d0e9694690fdd0584228a3a5abd9ac100`, branch `style/web-vehicle-form-responsive`. Tác giả `/root/web06_implementation` chỉ sửa `VehicleForm.tsx` và thêm `vehicle-form-responsive.fixture.spec.ts`; reviewer `/root/web05_final_review_backup` không sửa source/test/docs, chạy probe riêng; Lead `/root` đọc lại, chạy native zoom/gates và tích hợp tài liệu. Không giả model bên ngoài hoặc tài khoản reviewer GitHub khác.

- Tác giả chạy hai baseline test trên source trước sửa: **2 FAIL**, control chọn loại xe chỉ 36px ở 320×568; viewport 1440×900 nhưng form thực bị giới hạn 280px vẫn dùng ba cột theo `sm`. Có failure artifacts; không chỉ suy từ source. Browser channel Chrome, baseline version **NOT_CAPTURED**; không hồi tố version của lượt sau.
- Form dùng container riêng; một cột cho tới khi content thực đạt 38rem rồi ba cột. Min-width/wrap/auto-height và kích thước tối thiểu 44px giữ label/control/error/Lưu/Huỷ tiếp cận được. Single-line input vẫn được cuộn giá trị bên trong; không coi đó là paragraph bị cắt.
- `useId` liên kết error summary `role=alert` với form qua `aria-describedby`; `aria-busy` phản ánh submitting hiện có. Không gán lỗi API chung thành lỗi riêng từng field, không autofocus hoặc thay logic nghiệp vụ.
- Submit handler không đổi: `required` của biển số giữ nguyên, không thêm trim/maxlength/validation; brand rỗng vẫn `undefined`/bỏ khỏi JSON, kể cả PATCH. Save bị disable khi gửi; field và Huỷ giữ hành vi cũ. Huỷ không abort POST/PATCH đã gửi; không giới thiệu chính sách huỷ request mới.
- Không sửa VehiclesPage, service/auth/shared UI primitives, backend/API/schema, Flutter/Unity, dependency/lockfile hoặc CI. Scope tổng cộng năm file: component, fixture mới, plan, spec và REVIEW_NOTES.

Snapshot SHA-256 đã đối chiếu bởi tác giả, reviewer và Lead:

- VehicleForm `37D1E9EED33BEC3BED9C26ABE302303A007CE756F59F70CF95CB15095DB07972`.
- Fixture `92332560F87740B8F89D62E5E4E6D601E853EFD26494CCAE88CED78B5FF7E0AD`.

### 54.2. Review độc lập

Reviewer đọc toàn bộ source/fixture/contract và chạy probe riêng **26/26 PASS**, Chrome **155.0.8059.79**, synthetic transport/real UI, không native zoom hoặc thiết bị thật. Gồm 16 create/edit layout + lỗi dài tại tám viewport (320/390/639/640/641/844/1024/1280), hai CSS-root32 short-height, hai resize focus/dữ liệu, hai required/optional payload, hai pending/Cancel, keyboard order/focus-visible và null brand. Không có finding chặn review kỹ thuật.

Reviewer không tự nhận đã chạy 21 test của tác giả, native zoom hoặc full gates của Lead. Báo cáo `WEB_06_INDEPENDENT_REVIEW.md` và raw diagnostics nằm ngoài Git. Browser ownership được chuyển tuần tự tác giả → reviewer → Lead; tất cả context đóng trước lượt tiếp theo. Không bật lại Narrator; review này không đóng quan sát reader-ON focus ở §51–§53.

### 54.3. Actual local theo nguồn

| Kiểm tra | Người chạy / môi trường | Actual |
| --- | --- | --- |
| Fixture mục tiêu | Tác giả, Chrome155.0.8059.79, one worker/retries0 | 21/21 PASS (35.3s); tsc-b exit0; create/edit active/inactive, container280, biên sm/lg, lỗi dài, submitting/cancel, payload/required, keyboard/touch390×844/DPR2 |
| Probe độc lập | Reviewer, Chrome155, fixture riêng | 26/26 PASS; không finding chặn, giữ hash source/test |
| Native browser zoom | Lead, Chrome155.0.8059.79, profile tạm; content1280×720 ở100% | 4/4 PASS: create/edit ở200% CSS640×360/DPR2 và400% CSS320×180/DPR4; pending → lỗi dài, summary/data/control/cancel tiếp cận được |
| Native text-only200% | Lead, Firefox144 profile tạm; BiDi390×844 và1280×720/DPR1 | 4/4 PASS create/edit; label14→28px, glyph19→37px, width/DPR giữ; pending/lỗi dài/giá trị/payload/cancel đúng |
| Lint / build / unit | Lead, từng lệnh exit riêng | Lint/build/test exit0; web100/100, backend174/174; hai Fast Refresh warning và chunk-size warning cũ |
| DB/partition regression | Lead, database test riêng, mock providers | 11 migration từ DB mới và partition integration script PASS; không dùng DB dev hoặc gọi AWS |
| Full regression cuối | Lead, Chrome155, one worker/retries0, reader process0 trước/sau | **131/131 PASS (4.1m), exit0**, gồm126 fixture/hook +5 backend thật; runner JSON không flaky/skip/fail |
| Required checks / phê duyệt tích hợp cuối | CI đúng head PR | PENDING khi ghi; local PASS không thay CI, chưa merge hoặc bắt đầu WEB-07 |

Lead trực tiếp xem ảnh Chrome400% và Firefox text200%390: error dài wrap, action cuộn tới được, không đòi toàn bộ form/lỗi vừa một màn. Native browser zoom và text-only zoom là hai phép đo thật riêng với CSS-root32 stress; profile tạm, screenshots/JSON/scripts/trace ngoài Git, chỉ dữ liệu tổng hợp. Checkout chính và Flutter dirty không bị chạm; không đọc secret hoặc đưa ảnh vào Git.

### 54.4. Giới hạn và gate còn mở

WEB-06 chưa được công bố hoàn thành gate Windows cho tới khi final independent integration review và required checks đúng head sạch. WEB-07 chưa bắt đầu. Bàn phím ảo/safe area thật và WEB-VH1/VH2 **NOT_RUN**, không suy PASS từ resize/touch emulation; không full Firefox regression hoặc Narrator/WCAG audit. Reader-ON focus cause vẫn OPEN/NOT_VERIFIED. N01/N02, Privacy Content Gate, preference và các giới hạn sản phẩm khác không đổi.

## 55. WEB-06 final approval/merge PR #93; tiếp tục WEB-07 (ghi 2026-10-16)

Lead ghi bổ sung sau merge ngày 2026-10-15; §54 giữ nguyên snapshot trước CI. [Quyết định phê duyệt cuối](https://github.com/lexuansang2004/NovaWay/pull/93#issuecomment-6195459756) có provenance: author `/root/web06_implementation`, reviewer độc lập `/root/web05_final_review_backup`, Lead `/root` tích hợp. Reviewer không viết source/test/docs của WEB-06; comment đăng qua tài khoản chủ dự án, không giả formal approval của người dùng GitHub thứ hai.

- Exact head đã duyệt `7ac0bb56cb4e5ecf83d489895097483a1d723733`, base `1041e37`. Scope năm file, submit handler không đổi, hash source/test và hồ sơ append-only khớp; reviewer đọc source/contracts/docs, tự chạy 26 probe và kiểm final JSON131/131 của Lead với attribution riêng.
- [CI run 38757361623](https://github.com/lexuansang2004/NovaWay/actions/runs/38757361623) đúng head SUCCESS. Reviewer và Lead tự kiểm all checks: Node, Mobile, E2E, Vercel và Preview Comments SUCCESS; E2E job `116499205487` ghi **131 passed (3.1m), hai worker, Chromium149.0.7827.55, không flaky/retry/fail/skip**. Không suy version CI từ Chrome155 local, không lấy local PASS thay CI.
- Đã đọc lại PR body, kiểm head/checks/CLEAN, chuyển Ready và squash merge với head guard; không admin bypass hoặc merge main. Merge commit `d70bb83408f39f6ccc2b775741f9344095de5d07`; tree merge/head cùng `67d3b25632668a85c13de2f9031e060ef1a2e647`. **WEB-06 MERGED, gate Windows PASS; gate thiết bị NOT_RUN.**
- Backend test riêng đã dừng sau xác minh PID/listener; chỉ database tạm WEB-06 được xoá, xác nhận không còn. Không đổi DB dev, checkout chính hoặc Flutter dirty. Reader-ON focus ở WEB-05 vẫn OPEN/NOT_VERIFIED, không bị đóng bởi kết quả WEB-06.
- WEB-07 branch `fix/web-live-map-responsive` được tạo sau merge từ `d70bb83`. Lượt author đầu bị giới hạn sử dụng trước khi sửa file; audit tiếp tục 2026-10-16 xác nhận worktree sạch/remote develop vẫn cùng SHA rồi phân công lại: author `/root/web07_author_resumed`, reviewer `/root/web07_independent_review`, Lead sở hữu docs/native zoom/full gates/PR. Không coi lần bị ngắt là implementation hoặc review PASS.
- WEB-07 chỉ xử lý layout/canvas/overlay/attribution/empty-state reflow theo WEB-T06 và AC-RWD-07. Giữ nguyên `useLiveTrip`, dữ liệu geometry/position/trail, poll/socket/API và provider; không thêm start/end trip trên web. WEB-G07 (gộp không trip/chưa có GPS, lỗi poll) là backlog riêng, không tự sửa state machine hoặc biến nội dung giao diện tốt nghiệp thành requirement.
- WEB-07 IN PROGRESS, chưa PASS gate; WEB-08…WEB-13 chưa bắt đầu. Fixture layout/transport/style phải được ghi rõ, không thay GPS/provider hoặc thiết bị thật. Native zoom/full regression/required CI chỉ tính actual đã chạy. WEB-VH1/VH2, keyboard/safe area thật NOT_RUN; N01/N02, privacy/preference và giới hạn reader vẫn OPEN.

## 56. WEB-07 live map responsive — source freeze và kiểm chứng theo nguồn (2026-10-16)

### 56.1. Phạm vi và lỗi được tái hiện

Base `d70bb83408f39f6ccc2b775741f9344095de5d07`, branch `fix/web-live-map-responsive`. Author `/root/web07_author_resumed` chỉ sửa `LiveMapPage.tsx` và thêm `live-map-responsive.fixture.spec.ts`; reviewer `/root/web07_independent_review` chỉ đọc/probe riêng; Lead `/root` tích hợp docs, native zoom, backend regression và PR. Không tự phê duyệt code do mình viết hoặc giả model/vendor/GitHub reviewer khác.

- Baseline tác giả **1 FAIL / 1 PASS**, Chrome155.0.8059.79: ở320×568 nhãn disconnected đè tốc độ; canvas đã resize đúng cả khi đổi window lẫn chỉ đổi container. Nhận định đầu rằng cần sửa resize là giả thuyết, không phải defect đã xác nhận. Không sửa TripMap hoặc thêm ResizeObserver thừa.
- Hai lỗi ban đầu của fixture (attribution có suffix MapLibre và PNG chưa decode được) được sửa trước khi xác nhận baseline; không ghi chúng thành lỗi sản phẩm.
- Speed/status chuyển vào flex layout có wrap phía trên map, không còn hai overlay absolute đè nhau. Bỏ minimum600px; viewport map giữ tối thiểu12rem và cuộn dọc khi màn hình quá thấp. Empty state dùng natural reflow. Nhãn chữ, điều kiện trip/position, làm tròn tốc độ, dữ liệu route/position/trail giữ nguyên; icon trang trí aria-hidden.
- TripMap/provider/geometry, useLiveTrip/poll5s/socket lifecycle/trail cap500, services/auth/backend/API/schema, Flutter/Unity, dependency/lockfile/CI không đổi. Không thêm start/end trip trên web. WEB-G07 vẫn là backlog riêng, không biến no-trip/waiting-GPS/poll-error thành state machine mới.

Hash SHA-256 snapshot:

- LiveMapPage `9F16D0116334893BFD1EB28A10EB8C485D7F09F7E1C3667277F2087F8EFB0F23`.
- Fixture `C7F3584ACD300AC69A644399DDFB8FB71FA486798FEC223E081AC9921B82E373`.

### 56.2. Fixture và review độc lập

Tác giả chạy **15 ca riêng ×2 =30/30 PASS**, Chrome155.0.8059.79, một worker/retries0. UI, useLiveTrip, Socket.IO client và MapLibre/canvas chạy thật; chỉ REST, Engine.IO/Socket.IO wire, style/raster tile là fixture. Kiểm GET/Bearer/join đúng trip, không location:update hoặc start/end từ web; có actual marker motion, trail path, tile failure, touch/DPR2/orientation, container-only resize, empty/poll error và drawer đóng rồi dùng canvas. Không gọi đó là backend thật, GPS thực địa hoặc provider availability.

Reviewer source/test/contracts PASS, tự viết/chạy **22/22 probe** và **5/5 lượt resize bổ sung** trên Chrome155. Lượt probe đầu21/22 được giữ riêng: phép đo chỉ chờ bitmap bằng CSS canvas rồi đọc container quá sớm. Bản diagnostic sửa bằng chờ navigation breakpoint commit và canvas/container/bitmap cùng khớp, không sleep/retry hoặc sửa production. Các lượt resize giữ actual observer samples: có giá trị chuyển tiếp lệch tới410px rồi settled≤2px; mỗi lượt sáu transition. Đây là sửa đồng bộ phép đo, không phải sửa defect production hoặc xoá failure lịch sử.

Reviewer không nhận kết quả tác giả/Lead thành tự chạy. Browser slot được chuyển tuần tự; không bật lại Narrator. Báo cáo `WEB_07_INDEPENDENT_REVIEW.md`, JSON/raw/ảnh/scripts ở ngoài Git; ảnh QA tổng hợp không phải ảnh minh chứng GPS/provider/sản phẩm cho báo cáo tốt nghiệp.

### 56.3. Actual tích hợp theo nguồn

| Kiểm tra | Nguồn / môi trường | Actual |
| --- | --- | --- |
| Fixture mục tiêu | Author, Chrome155, one worker/retries0 | 30/30 PASS;15 ca riêng; tsc-b/oxlint exit0, hai warning cũ |
| Probe độc lập | Reviewer, Chrome155, fixture riêng | 22/22 và resize5/5 PASS; R1 measurement21/22 giữ riêng |
| Native browser zoom | Lead, Chrome155; content1280×720 ở100% | Completed6 ca connected/disconnected/error tại200% CSS640×360/DPR2 và400% CSS320×180/DPR4 PASS về reflow/canvas/attribution; diagnostic caveat ở §56.4 |
| Native text-only200% | Lead, Firefox144, BiDi390×844 và1280×720/DPR1 | 6/6 PASS cùng ba trạng thái; speed font18→36px/glyph24→48, width/DPR giữ |
| Native navigation diagnostic | Lead, Chrome155, thêm6 ca200/400 | Trigger x12/y8,44×44/hit-test true, windowScrollY0; Enter mở/Escape đóng/khôi phục focus/backdrop được gỡ; không chứng minh capture cause |
| Lint/build/unit | Lead, từng exit code riêng | Lint/build/test exit0; web100/100, backend174/174; hai Fast Refresh/chunk warning cũ và thông báo build timing |
| DB/partition setup | Lead, DB test riêng, không DB dev | 11 migration từ DB mới và partition integration script PASS |
| Full suite | Lead, Chrome155, một worker/retries0, reader process0 | **146/146 PASS (4.3m), exit0**; JSON146 expected/0 unexpected/flaky/skipped, gồm141 fixture/hook +5 backend thật |
| Map UI với backend thật, diagnostic riêng | Lead, Chrome155,390×844; NestJS/Postgres/PostGIS trên DB test riêng, biometric mock | **1/1 PASS, exit0**: browser join trip thật,2 GPS broadcast đã persist/ack, tốc độ24→31 và marker di chuyển, end trip thật; không REST/WS stub, chỉ style local; web không gửi request ghi |
| Required checks / final approval | CI đúng head PR | PENDING; chưa merge hoặc bắt đầu WEB-08 |

Native zoom dùng transport server REST/Socket.IO tổng hợp riêng và style GeoJSON local, nhưng UI/hook/MapLibre thật; không phải backend NovaWay. Native Firefox/Chrome không gọi tile provider có phí hoặc đọc secret. Captures/JSON/temp profile ngoài Git. Chỉ fixture/hosted style được thay trong các bài test, không đổi provider production. Golden-path có backend thật nhưng không mở LiveMapPage; vì vậy diagnostic map UI riêng nêu trên là bằng chứng bổ sung, không gán kết quả đó cho golden-path hoặc CI chưa chạy diagnostic này.

### 56.4. Diagnostic chưa được xác minh và ranh giới nghiệm thu

Một lượt diagnostic native Chrome trung gian timeout5s khi chờ canvas/container/DPR alignment ngay bước200%; thiếu snapshot chi tiết lúc fail. Các lượt sáu ca hoàn tất sau đó PASS, nhưng không gộp lượt bị ngắt thành PASS hoặc tuyên bố mọi native run không lỗi timing. Nguyên nhân lượt timeout **NOT_VERIFIED**, không có speculative production patch.

Một số ảnh CDP surface ở400% bị trống glyph/header hoặc frame trong khi ảnh khác hiển thị được; fromSurface=false cũng có frame trống. Chưa xác định capture/compositor hay nguyên nhân khác. DOM rect/hit-test, windowScrollY0 và keyboard drawer thực tế đã kiểm riêng, nên chưa có bằng chứng header bị đẩy khỏi màn hình hoặc control bị chặn. Giữ ảnh gốc/diagnostic, không nói mọi ảnh mới đều sạch hoặc vấn đề đã FIXED. Reviewer đã xem và không tìm thấy production finding từ ảnh đơn lẻ; final approval vẫn phải xét full regression/backend smoke/CI.

Gate Windows chưa đóng tại snapshot này. WEB-VH1/VH2, keyboard/safe area và hỗ trợ thiết bị thật **NOT_RUN**; không full Firefox/Narrator/WCAG audit. Reader-ON focus cũ, N01/N02, Privacy Content Gate, preference và WEB-G07 vẫn OPEN. Không công bố GPS accuracy, provider uptime, release hoặc hỗ trợ mọi thiết bị.

Lead đã dừng transport fixture tổng hợp trước khi chạy backend NovaWay thật, rồi dừng backend test sau smoke bằng xác minh PID/listener. Chỉ database tạm WEB-07 do lượt review tạo được xoá, xác nhận không còn; DB dev/checkout chính/Flutter dirty giữ nguyên. Source/test hash không đổi sau integration; docs QA kiểm scope năm file, append-only so với base, bảng/PII và `git diff --check` PASS.

## 57. WEB-07 final approval/merge PR #94; tiếp tục WEB-08 (2026-10-16)

§55–§56 giữ nguyên snapshot/hạn chế lúc viết. [Phê duyệt độc lập cuối](https://github.com/lexuansang2004/NovaWay/pull/94#issuecomment-6207757111) do Lead `/root` đăng sau review của `/root/web07_independent_review`, tác giả source/test là `/root/web07_author_resumed`. Reviewer không viết source/test/docs WEB-07; quyết định đăng qua tài khoản chủ dự án, không giả formal approval của người GitHub thứ hai hoặc model/vendor bên ngoài.

- Head được duyệt `6a529858a9c96c117ca53250a110ed3c969c7119`, base `d70bb83`. Reviewer đọc lại scope năm file, frozen hash, append-only, PR body và JSON/raw; tự chạy22 probe +resize5/5, kiểm nguồn/bằng chứng của Lead riêng. Không finding chặn gate Windows; native diagnostic ở §56.4 vẫn NOT_VERIFIED.
- [CI run38847607287](https://github.com/lexuansang2004/NovaWay/actions/runs/38847607287) đúng head SUCCESS. Lead và reviewer tự đọc required checks + Vercel/Preview Comments: cả5 SUCCESS. E2E job `116801576504` ghi **146 passed (3.5m), hai worker, Chromium149.0.7827.55**, không retry/flaky/fail/skip. Không lấy local Chrome155/backend-real map smoke thay kết quả CI hoặc gán smoke ngoài CI cho job này.
- Lead đọc lại PR body, xác nhận exact head/base/CLEAN/checks rồi chuyển Ready, squash merge bằng head guard; không bypass hoặc merge `main`. Merge commit `f3052d4813e5d587cd4ae2d52e48ca7824785553`; tree head/merge cùng `a404486acb09207dc25d2de762dc37587dbbcf29`. **WEB-07 MERGED — gate Windows PASS, thiết bị NOT_RUN.**
- Branch `fix/web-analytics-responsive` tạo sau merge từ `f3052d4` cho WEB-08. Author `/root/web07_author_resumed` sở hữu AnalyticsPage và fixture mới; reviewer `/root/web07_independent_review` audit/probe độc lập, không sửa sản phẩm; Lead sở hữu docs/native zoom/full gates/tích hợp. Chỉ xử lý WEB-T07/AC-RWD-08/12: filter wrap, tổng/biểu đồ/legend đọc được và truy cập số liệu không phụ thuộc hover. Giữ nguyên nguồn API, lọc/sort/làm tròn/công thức/tổng; không thêm metric, API/schema hoặc thay backend/Flutter/Unity/dependency/CI.
- WEB-08 IN PROGRESS, chưa PASS; WEB-09…WEB-13 chưa bắt đầu. WEB-VH1/VH2, keyboard/safe area thật NOT_RUN. Reader-ON focus cũ, native diagnostic WEB-07, N01/N02, privacy/preference và WEB-G07 vẫn OPEN. Checkout chính/Flutter dirty và DB dev giữ nguyên; không bật lại Narrator.

## 58. WEB-08 analytics responsive — source freeze và evidence theo nguồn (2026-10-17)

### 58.1. Khôi phục phiên, phạm vi và baseline

Tiếp tục từ base `f3052d4813e5d587cd4ae2d52e48ca7824785553`, branch `fix/web-analytics-responsive`. Phân công đầu ở §57 bị giới hạn sử dụng trước khi sửa source. Audit ngày2026-10-17 xác nhận remote develop vẫn cùng SHA, chỉ ba file docs của Lead đang thay đổi; không có source/test chưa biết tác giả. Phân công lại author `/root/web08_author`, reviewer độc lập `/root/web08_review`, Lead `/root` sở hữu tài liệu, native zoom và tích hợp. Reviewer không viết source/test/docs chính; không giả model/vendor hoặc approval của người GitHub khác.

- Baseline tác giả đo trên source gốc: nút lọc cao34px, chưa có control đọc số liệu ngoài hover, và nhãn trục số lớn ở320px vượt SVG (trái20px so với SVG49px; phải282.75px so với SVG271px). Hai diagnostic ban đầu chọn nhầm legend SVG hoặc selector tick rỗng được giữ ngoài Git, không ghi thành lỗi sản phẩm.
- Chỉ sửa phần render của AnalyticsPage và bỏ import Legend. Giữ nguyên toàn bộ đoạn fetch/data trước `return`: chỉ trip ended, sort started_at tăng, mỗi trip là một dòng kể cả trùng ngày; xe không còn trong list chỉ thuộc All, không thuộc filter car/motorbike. Chart distance làm tròn2 chữ số như cũ; tổng cộng raw rồi toFixed1; thời gian/số cảnh báo không đổi. Services/API/schema/backend/shared component, Flutter/Unity, dependency/lockfile và CI không đổi.
- Filter wrap, mục tiêu44px, aria-pressed/focus; padding và grid theo container thật; HTML legend wrap và chỉ rõ km/trục trái, phút/trục phải. Hai Y axis tự đo width; tick số lớn dùng ký hiệu khoa học chỉ cho nhãn trục, không đổi data/tổng/tooltip. Tooltip wrap. Native details/ordered list đọc cùng chartData bằng bàn phím/cảm ứng, giữ chính xác giá trị chart distance và thời gian/số cảnh báo; không thêm metric hoặc request.
- Visual QA phát hiện nhãn ngày chồng khi CSS-root32 dù phép kiểm glyph trong SVG đạt. Freeze đầu bị thu hồi, tăng minTickGap40 và thêm assertion nhãn trục không chồng thật, bắt buộc có label group portaled thay vì selector rỗng. Các lượt36 PASS trước assertion mạnh hơn vẫn lưu riêng, không dùng làm kết quả cuối. Không tăng retry/sleep/skip hoặc sửa cách tính để làm test xanh.

Hash SHA-256 snapshot v2 (đã thu hồi freeze sau native check, không phải bản cuối):

- AnalyticsPage `C83734BB6847D2E205514954E54DEDBE592A566A547BC8B54400F5B6C9555A4C`.
- Fixture `2DC813E3144E20AE16DA8B45C2DE8729E6CA12DFB92896BBDA668923CF513127`.

### 58.2. Fixture và kiểm tra độc lập

Author chạy **18 ca ×2 =36/36 PASS**, Chrome155.0.8059.82, một worker/retries0; JSON expected36, unexpected/flaky/skipped0. Actual React/Recharts/auth session UI, chỉ REST transport fixture; kiểm GET/Bearer/no-write, ended/filter/sort/raw totals, same-day và unknown vehicle, ít/nhiều trip/số lớn, loading/error/empty, actual-container và biên sm/lg, CSS text stress, tooltip và non-hover keyboard/touch/DPR2. Một số duration có phần thập phân là stress cho cách trình bày số hiện có, không phải khẳng định DB INTEGER/API thường trả giá trị đó. Source không chứa fixture.

Type-check, targeted oxlint và whitespace của tác giả exit0. Test sửa selector dot portal và đo mark/plot settled trước khi chụp; không gọi các lỗi selector là production defect. Native zoom, full suite, backend thật và CI là các nguồn riêng, không nhận kết quả author thành reviewer/Lead tự chạy.

Reviewer tự chạy24/24 probe trên v2, Chrome155.0.8059.82; dataset riêng có duration/warnings nguyên theo contract, raw distance tổng0.056→0.1 khác tổng chart đã làm tròn, active poison, trùng ngày và unknown vehicle. Có geometry clip/overlap thực ở portaled X/two Y, actual-parent320, CSS-root32 và strict GET/search rỗng/Bearer/no-write. Lượt setup đầu trỏ nhầm5173 bị connection refused, không phải app assertion. Diagnostic tiếp theo chờ first bar visible sai: bar0.01km cạnh outlier123456789.99km có height0, path `v0`; outlier có height215.1675px và41 group đã attached. Đổi helper sang attached và positive-size marks, giữ số dòng/data/geometry assertions; preserve raw, không sửa production hoặc nhận lỗi helper là defect. Những probe này là scoped technical review, chưa phải final approval/CI.

### 58.3. Tích hợp và giới hạn

Lead chạy lint/build/test trên v2: từng exit0, web100/backend174 PASS, hai warning Fast Refresh cũ và chunk-size/build-timing warning. Chrome native browser200/400 có6 ca geometry/control PASS; ảnh page.screenshot ra640×360/320×180, không đủ làm full physical-frame1280×720 evidence, giữ ảnh gốc và sửa capture probe ngoài Git, không patch sản phẩm vì capture.

Firefox144 native text-only200 tại390×844/DPR1, dataset ít trip: first case chưa đạt. Diagnostic lặp đo hai Y tick `16`/`60` có glyph y319.25 trong khi SVGtop322, vượt2.75px, computedfont24px; x vẫn trong SVG57…333. Ảnh và rect chi tiết được giữ; không khẳng định toàn bộ glyph mất hoặc quy nguyên nhân browser khi chưa có bằng chứng. Freeze v2 bị thu hồi, yêu cầu author sửa headroom của biểu đồ; không thay failure này bằng CSS-root32 PASS. Sau sửa phải chạy lại native và các gate cho đúng snapshot.

Một lỗi setup native Chrome ban đầu dùng Response.ok() thay vì property của fetch, xảy ra trước khi mở app; sửa probe ngoài Git, không tính PASS hoặc production defect. Full suite/backend-real analytics/required CI và final approval chưa chạy trên bản mới. Gate Windows chưa đóng, chưa merge hoặc bắt đầu WEB-09. WEB-VH1/VH2, keyboard/safe area thật NOT_RUN. Không bật lại Narrator; reader-ON focus cũ, diagnostic native WEB-07, N01/N02, Privacy Content Gate, preference và WEB-G07 vẫn OPEN/NOT_VERIFIED theo từng mục. Không claim full Firefox/Narrator/WCAG, GPS accuracy, provider uptime hoặc hỗ trợ mọi thiết bị. Screenshots/JSON/probe tổng hợp nằm ngoài Git, không phải ảnh thực địa hay evidence sản phẩm cuối cho tài liệu tốt nghiệp.

### 58.4. Headroom rework v3 và kiểm chứng tiếp tục 2026-10-18

Tác giả chỉ tăng margin.top20→32 trong ComposedChart; toàn bộ nghiệp vụ trước render tiếp tục khớp nguyên văn với base sau chuẩn hoá CRLF/LF (chỉ bỏ import Legend). Fixture tăng cường ca390 sẵn có bằng Y tick font34px, glyph thực46px: trước sửa vượt4.93px, sau sửa target PASS. Đây là synthetic regression, không thay native Firefox.

Hash SHA-256 v3 hiện hành:

- AnalyticsPage `BE969325D8A9DCACECBDEC0A1E974FD906DF525F1CCF953C4BBD17F894E851D6`.
- Fixture `A4B51230B296C2AB6A8AEBA499A2FC540A049F542CC4B8790BDB5A60786D4DF0`.

Author v3 **18×2=36/36 PASS**, Chrome155.0.8059.82, một worker/retries0; type-check/targeted lint/whitespace exit0. Reviewer ban đầu chạy lại riêng **24/24 PASS** trên v3, không gán kết quả v2 thành chạy lại. Native Firefox sau sửa6/6 và lượt layout-settled lặp6/6 PASS trên cùng hash; top glyph cách SVGtop9.25px thay vì vượt2.75px, đúng chênh12px. Không suy kết quả này thành native Safari/thiết bị hoặc chứng nhận Firefox toàn app.

Một attempt v3 trước đó quan sát main.scrollWidth825/client768 ở desktop; thiếu snapshot offender tại điểm fail. Lượt standalone và hai full native sau đó PASS mà không sửa source. Nguyên nhân **OPEN/NOT_VERIFIED**, không quy chắc cho tooltip/observer hoặc công bố FIXED. Collector mới chờ actual main/host/SVG cùng khớp và giữ samples; các samples hoàn tất main390/host276 hoặc main768/host606 đều khớp. Không xoá attempt cũ, không tăng retry hoặc patch overflow-hidden để giấu.

Phiên 18/10 audit remote/base/hash vẫn khớp; source không đổi. Reviewer cuối `/root/web08_final_review` thay reviewer đã hết lượt sử dụng, tự đối chiếu source/contracts/hash và evidence; không nhận36/24 ca trước thành tự chạy. Source/test không do reviewer cuối hoặc Lead viết.

| Kiểm tra | Nguồn / môi trường | Actual trên v3 |
| --- | --- | --- |
| Native browser200/400 | Lead, Chrome155.0.8059.82; physical1280×720, CSS640×360/DPR2 và320×180/DPR4 | 6/6 PASS, dữ liệu ít/nhiều/số lớn, keyboard disclosure/filter/menu; glyph và post-filter mark centers đúng, geometry ổn định4rAF |
| Native text-only200 | Lead, Firefox144;390×844 và1280×720/DPR1, font heading24→48 | 6/6 PASS mới ngày18/10, đủ ba dataset; width/DPR giữ, final main/scroll và host/SVG khớp, ba axis groups không rỗng, glyph/overlap đúng, mark centers ổn định4rAF |
| Node gates | Lead, ba lệnh exit riêng ngày18/10 | lint/build/test exit0; web100/100, backend174/174; hai Fast Refresh warning cũ, chunk/build-timing warning và npm update notice không phải lỗi |
| DB setup | Lead, database test mới riêng ngày18/10 | 11 migration và partition integration script PASS; không DB dev, routing/biometric mock |
| Full/backend regression và required CI | Lead / CI đúng head | PENDING; không dùng scoped/native PASS thay full/CI |

Native finish mới đo lại sau car→All trước chụp và lưu JSON finalGeometry/finalMarks. Capture probe ban đầu yêu cầu một bar rectangle cho mỗi trip nhưng dataset có một trip distance làm tròn0 nên chỉ hai rectangle/ba line point; sửa helper sang đủ line point + centers trong plot + geometry không đổi4rAF, không sửa product. Ảnh Chrome mới có đủ physical1280×720 và các phần legend/plot-top/plot-bottom theo internal scroller; ở400% không đòi cả biểu đồ vừa một viewport CSS320×180. Reviewer/Lead trực tiếp xem các ảnh mẫu mới, không tuyên bố mọi ảnh lịch sử đều settled. Collector Firefox kiểm/assert post-All snapshot, nhưng lời gọi kiểm ổn định trước từng PNG không assert error return; không dùng ảnh đơn lẻ làm chứng nhận mọi frame ổn định. Không khẳng định toàn bộ rectangle của endpoint dot nằm trong plot — actual check là center; toàn bộ glyph vẫn trong SVG.

Gate Windows và phê duyệt cuối vẫn PENDING full/CI đúng head; WEB-09 chưa triển khai. Sau merge WEB-08, Lead sẽ bàn giao WEB-09 cho agent Claude phía người dùng thay vì viết trùng; không giả Claude đã được kết nối hay đã chạy trong phiên này. Các gate/diagnostic OPEN và thiết bị NOT_RUN ở §58.3 giữ nguyên.

### 58.5. Full regression và backend-real analytics (2026-10-18)

Trạng thái này tiếp nối snapshot PENDING ở §58.4, không hồi tố các attempt cũ. Source/fixture v3 vẫn nguyên hash. Lead chạy toàn bộ Playwright trên Chrome155.0.8059.82, một worker, retries0: **164/164 PASS, exit0 (5.2m)**; JSON expected164, unexpected/flaky/skipped0. Gồm159 fixture/hook và5 ca backend thật, không lấy fixture thay backend hoặc gán native Firefox cho suite Chrome.

Diagnostic Analytics riêng dùng REST/Socket.IO thật với NestJS/Postgres/PostGIS trên DB test cô lập, routing/biometric mock. Lead tạo hai xe car/motorbike, hai chuyến ended, mỗi chuyến nhận hai GPS point có persistence ACK trước khi end. UI thật tại390×844 dùng token đăng nhập thật, không route stub: **3/3 filter All/car/motorbike PASS**; kiểm thứ tự/dòng disclosure, chart distance làm tròn2, tổng raw toFixed1, duration/warnings và không pageerror. Toàn bộ request phát từ màn quan sát là GET `/auth/me`, `/trips`, `/vehicles`; bước chuẩn bị dữ liệu có POST/WS thật riêng. Duration/warnings bằng0 do chuyến kiểm thử ngắn, không claim coverage nonzero thực nghiệm của diagnostic này; fixture/probe riêng phủ nonzero.

Attempt smoke đầu bị backend từ chối VALIDATION_ERROR vì script ngoài Git thiếu `accuracy_m` bắt buộc trong LocationUpdateDto/API contract. Sửa payload test thêm5m, không sửa sản phẩm hoặc nới validation; tài khoản test dang dở không dùng làm evidence PASS. Lượt sau hoàn tất3filter như trên. Đây là dữ liệu GPS tổng hợp gửi qua backend thật, không phải chuyến đi thực địa/độ chính xác định vị hoặc provider sinh trắc thật.

Lead đã xác minh PID/listener và dừng đúng backend test; xoá hai database tạm WEB-08 do lượt review tạo ngày17/18, xác nhận count0. Không xoá container/volume hoặc DB dev; checkout chính và Flutter dirty giữ nguyên. Reviewer cuối yêu cầu sửa provenance W08-R1: baseline không lưu browser version, đã ghi NOT_CAPTURED thay vì lấy version final điền ngược. Full/backend local đã PASS; **final independent approval và required CI đúng head vẫn PENDING**, chưa merge, WEB-09 chưa bắt đầu.

## 59. WEB-08 merged qua PR #95; bắt đầu WEB-09 (ghi 2026-10-18)

§58 giữ nguyên làm snapshot lúc viết (khi đó final approval/CI còn PENDING). Mục này ghi closure. Người viết mục này là agent Claude triển khai WEB-09, **không** phải reviewer của WEB-08; mọi điểm dưới đây tự kiểm lại từ GitHub và git, không chép từ handoff.

- [Phê duyệt độc lập cuối](https://github.com/lexuansang2004/NovaWay/pull/95#issuecomment-6247221481) đăng 2026-10-18T07:38:26Z, duyệt head `1313a0196982002b4b1ac44713b2571c9b0d0e6a`, base `f3052d4`.
- Check runs tại `1313a01`: Backend + Web + shared-types, E2E, Mobile và Vercel Preview Comments đều success. Log job E2E `117617468975` (run [39107849719](https://github.com/lexuansang2004/NovaWay/actions/runs/39107849719)): "Running 164 tests using 2 workers" → **164 passed (4.2m)**, không có dòng retry/flaky/failed.
- PR #95 MERGED 2026-10-18T07:39:06Z, merge commit `1fc55172659956b34728c011c87dea6b9524058b`. Tree của head và merge commit cùng là `6544beb65b4cdff6545f924ecbb9378f494261e9`.
- **WEB-08 MERGED — gate Windows PASS, thiết bị NOT_RUN.** Các mục OPEN/NOT_VERIFIED của §58.3–§58.5 giữ nguyên.

**WEB-09 bắt đầu:** `origin/develop` = `1fc5517` (khớp `git ls-remote`). Branch `feat/web-account-profile-readonly` tạo mới từ đó, trong worktree riêng. Không có `.codegraph/`. Checkout chính (`develop` cũ `a963562`, thay đổi Flutter có sẵn) không bị chạm.

## 60. WEB-09 — hồ sơ cá nhân chỉ đọc: đã triển khai, chờ review độc lập (2026-10-18)

**Trạng thái: READY FOR INDEPENDENT REVIEW.** Ghi chép của tác giả (agent Claude, Frontend Engineer phía chủ dự án); **không** phải phê duyệt. Lead Codex giữ review và tích hợp. Chưa merge; WEB-10…WEB-13 NOT STARTED.

### 60.1. Phạm vi và thiết kế

Nguồn: FR-WEBPROFILE-01…03, AC-WEBPROFILE-01…04, spec §4.2 / WEB-D01 / WEB-D02 / WEB-T08.

- `apps/web/src/pages/AccountProfilePage.tsx` (mới, 31 dòng):
  - heading "Hồ sơ cá nhân" (`:16`);
  - một `dl` với "Email đăng nhập" và giá trị email (`:18–21`);
  - link "Về Dashboard" tới `/dashboard` (`:23–28`).
- Email lấy từ `useAuth().user` (`:12`), tức user mà AppLayout đã xác thực qua `GET /api/auth/me`. Trang không gửi request nào, không có form, input hay nút Lưu.
- Email dùng `[overflow-wrap:anywhere]`, không `truncate`, không `title`, nên địa chỉ dài xuống dòng và đọc được hết.
- Link có vùng chạm `min-h-11` (44px) và vòng focus `focus-visible:outline`.
- `apps/web/src/App.tsx:8,28`: chỉ thay element của route `/account/profile`. Route và ranh giới AppLayout giữ nguyên.
- Không đổi store, context hay service của WEB-01; không đổi shell/shared component của WEB-02…08.
- Không đổi backend, API, schema, Flutter, Unity, dependency/lockfile, CI hay cấu hình test chung.

SHA-256 (nội dung chuẩn hoá LF) lúc freeze:

| File | SHA-256 |
|---|---|
| AccountProfilePage.tsx | `1BD661E6117873EC4283FCCF3116CD2C5D56EABE442B5D94DCD21CDCBD970E11` |
| App.tsx | `D4961DC1838A59D9379D359DB9F0E2CA77E524873AC36D64E7C8BB6C52C98492` |
| `e2e/account-profile.fixture.spec.ts` | `293F6473CBDBCE50198FEC191D668CBDA65634CD109261B2410949017FA9E5CA` |

### 60.2. Test và điều chỉnh test cũ

- **Mới — `apps/web/e2e/account-profile.fixture.spec.ts`, 19 ca, fixture UI.** App thật chạy nguyên; chỉ transport REST là fixture. Mọi request được ghi method, path, Bearer và body. Tài khoản tổng hợp `example.com`. Init script ghi lại nếu trang dùng geolocation hay camera.
- **Sửa assertion cũ — 8 ca strict mode.** `responsive-navigation.fixture.spec.ts` (1 dòng) và `session-check.fixture.spec.ts` (2 dòng) đo email trên shell bằng `page.getByText(email)`. Sau WEB-09, `main` cũng hiển thị email nên locator khớp 2 phần tử. Các assertion này được giới hạn vào `<aside>` (`getByRole('complementary')`), đúng ý định gốc là đo email trên shell; không dùng `.first()`, không bỏ assertion.
- **Backend thật — bổ sung vào `session-auth-regression.spec.ts`, không tạo tài khoản mới.**
  - A mở hồ sơ từ menu; kiểm request chỉ là GET.
  - B mở bằng deep link và reload.
  - Bước của B đặt **sau** lời gọi `request.get` cũ (`:94`), để không đổi khoảng thời gian trước lời gọi đó (xem F1).
  - Số lần đăng ký mỗi lượt E2E vẫn là 4 (N01 không nặng thêm).

### 60.3. Requirement → AC → test → kết quả

Chạy local ngày 2026-10-18 bởi tác giả; Chromium 149.0.7827.55 (Playwright 1.61.1) trừ khi ghi khác.

| Requirement | AC | Test (`account-profile.fixture.spec.ts` trừ khi ghi khác) | Kết quả |
|---|---|---|---|
| FR-WEBPROFILE-01 | AC-WEBPROFILE-01 | Deep link (heading, nhãn, email đúng của A, link `/dashboard`, chỉ GET `/auth/me`); từ menu tài khoản ở 1280×720 và 390×844 (drawer); reload. Backend thật: A từ menu; B deep link + reload | PASS |
| FR-WEBPROFILE-01 | AC-WEBPROFILE-02 | 320×568, 390×844, 768×1024, 844×390, 1280×720; CSS stress (`html` 32px) ở 320×568 và 1280×720; resize qua 1025/1024/1023 và đổi chiều. Mỗi ca đo: email không tràn hộp của nó, mọi tổ tiên tới `main` chứa trọn nó, `text-overflow: clip`, `white-space: normal`, không `title`, document và `main` không cuộn ngang, không phần tử nào trong `main` tràn ra ngoài | PASS |
| FR-WEBPROFILE-02 | AC-WEBPROFILE-03 | Fixture `/me` cố ý gửi thêm `password_hash`, tên, SĐT, avatar, `created_at`: trang không render; không form/input/button/img trong `main`; không `user.id`, token hay chữ "Lưu"; HTML không chứa hash; chỉ GET `/auth/me`; không gọi geolocation/camera | PASS |
| FR-WEBPROFILE-03 | AC-WEBPROFILE-04 | A từ menu → logout → Back (về mục `/dashboard` được bảo vệ) → `/login`, token null → B đăng nhập → hồ sơ qua menu (điều hướng SPA) rồi deep link → chỉ email B; Back không lộ A. Login POST được tách riêng khỏi request của trang. Các ca không token / 401 / lỗi mạng giữ đúng hành vi WEB-01. Backend thật: A → logout → Back → B | PASS |
| — | Bàn phím, cảm ứng | Tab tới link (focus ring hiển thị), Shift+Tab rời, Enter điều hướng; touch/DPR 2 ở 390×844, vùng chạm ≥ 44×44, tap | PASS |

### 60.4. Bằng chứng trước/sau, lặp và độ nhạy

| Lượt | Code | Kết quả |
|---|---|---|
| Toàn bộ Playwright, `retries=0` | Base `1fc5517` chưa sửa, backend thật | **164/164** (JSON: expected 164, unexpected/flaky/skipped 0) |
| Spec mới | Base chưa sửa | 16 fail / 3 pass. Cả 16 fail cùng vì thiếu "Email đăng nhập" trong `main` (placeholder). 3 ca pass là các ca auth đã đúng từ WEB-01 |
| Spec mới | Sau sửa | 19/19 |
| Spec mới × 5, `retries=0`, 2 worker | Sau sửa | **95/95**, unexpected/flaky 0 |
| Toàn bộ Playwright, `retries=0`, 2 worker, backend thật | Sau sửa (cuối) | **183/183** (164 cũ + 19 mới); unexpected/flaky/skipped 0 |

Độ nhạy: tạm cấy lỗi vào trang, chạy spec, khôi phục, rồi xác nhận file trùng khớp bản sao lưu.

| Lỗi cấy vào | Ca fail |
|---|---|
| Email `truncate` + `title` | 8 (toàn bộ AC-02) |
| Thêm ô nhập + nút Lưu | AC-03 (+1 ca stress) |
| Hiển thị `user.id` | AC-03 |
| Trang nhớ email đầu tiên trong module | AC-04 |
| Trang gửi PATCH `/users/me` | 16 ca |

Hai lỗi phía test trong lúc viết, đã sửa:

- Helper `scrollIntoViewIfNeeded` không cuộn phần tử đang hiện một phần (tỉ lệ 0,716 dưới CSS stress). Thay bằng cuộn thật và kiểm phần tử cao hơn viewport theo cạnh trên/cạnh dưới.
- Ca A→B mở thẳng `/account/profile` làm mục lịch sử đầu, nên Back sau logout ra `about:blank`. Thêm mục `/dashboard` phía trước.

Không ghi hai lỗi này là defect sản phẩm.

### 60.5. Zoom native, CSS stress và gate

**Phân biệt bắt buộc:**

- **CSS stress** = `html { font-size: 32px }` trong test, **không** phải zoom.
- **Zoom native** = mức zoom mặc định thật của Chrome, đặt trong Preferences của một profile tạm ngoài Git (`partition.default_zoom_level`).
- **Cỡ chữ native** = `webkit.webprefs.default_font_size` của Chrome — **không** phải text-only zoom của Firefox.

| Kiểm tra | Môi trường (tác giả, probe ngoài Git) | Actual |
|---|---|---|
| Zoom native 200% | Chrome 155.0.8059.82, cửa sổ 1280×720; đo được CSS 631×312, DPR 2 | PASS: email đầy đủ, không tổ tiên nào cắt, không cuộn ngang document/`main`; link trong viewport và Tab tới được; chỉ GET `/auth/me` |
| Zoom native 400% | Như trên; CSS 315×156, DPR 4 (hẹp hơn 320) | PASS cùng tiêu chí |
| Cỡ chữ mặc định Chrome 32px | Chrome 155; CSS 1262×624, root 32px | PASS cùng tiêu chí; link cao 88px |
| Text-only 200% native (Firefox) | — | **NOT_RUN**: máy không có Firefox cho Playwright, và không tải thêm trình duyệt khi chưa được phép |

Ảnh `page.screenshot` dưới zoom native chỉ lấy một góc khung (đúng hiện tượng §58.3). Ảnh kiểm bằng mắt được chụp lại toàn khung vật lý 1262×624 qua CDP `Page.captureScreenshot`. Tác giả đã xem các ảnh 200% và 400%: email xuống dòng trong thẻ, link có vòng focus. Ảnh và JSON nằm ngoài Git.

| Gate | Kết quả |
|---|---|
| `npm run lint` | exit 0; 2 warning Fast Refresh có từ trước (không tăng) |
| `npm run build` | exit 0 |
| `npm run test` | exit 0; web 100/100, backend 174/174 |
| Shared-types | Build trước test |
| Dependency | `pnpm install --frozen-lockfile`, lockfile không đổi |
| Backend thật | Database test `novaway_web09_e2e` tạo mới (kiểm tra chưa tồn tại trước khi tạo), 11 migration, `BIOMETRIC_PROVIDER=mock`, `ROUTING_PROVIDER=mock`. Sau khi chạy: dừng đúng tiến trình đang nghe cổng 3000, xoá đúng database đó (đếm lại = 0). Không xoá container/volume, không đụng DB dev |

### 60.6. Finding ngoài phạm vi, NOT_RUN và giới hạn

- **F1 — `ECONNRESET` ở test backend thật có sẵn (OPEN, nguyên nhân NOT_VERIFIED).** Trong 1 lượt full local (trước khi bổ sung bước hồ sơ vào spec này), `request.get('/auth/me')` tại `session-auth-regression.spec.ts:94` (dòng `:80` ở base) lỗi `read ECONNRESET`. Log backend không ghi nhận request đó; backend vẫn khoẻ. Request xảy ra khoảng 5 giây sau lần dùng `APIRequestContext` trước — giả thuyết là race keep-alive phía client, chưa chứng minh. Baseline và các lượt sau (gồm full cuối 183/183) pass. Không sửa trong WEB-09; đề xuất một micro-step test-infra riêng nếu tái diễn.
- **Quan sát:** ở zoom native 400% (CSS 315×156), header di động của shell WEB-02 chiếm khoảng 60/156 CSS px chiều cao, vùng đọc còn hẹp nhưng cuộn được. Không phải phạm vi WEB-09; ghi lại để Lead cân nhắc.
- **NOT_RUN:**
  - text-only 200% native (Firefox);
  - Safari iPhone và Android Chrome thật (WEB-VH1/VH2), bàn phím ảo và safe area thật;
  - trình đọc màn hình (không bật Narrator, theo yêu cầu);
  - ma trận đầy đủ của WEB-T08 ngoài các tổ hợp liệt kê;
  - CI và review độc lập ở head mới.
- Không tuyên bố hỗ trợ thiết bị hay đạt WCAG. N01, N02, Privacy Content Gate, preference, WEB-G07 và các mục OPEN của §58 giữ nguyên.

## 61. WEB-09 — review độc lập và kiểm chứng bổ sung của Lead (2026-10-18)

Tiếp nối §60, không sửa lịch sử tác giả. Reviewer `/root/web09_independent_review` không viết source/test/docs trong repo, tự đọc diff chín file, spec/contracts, hash LF, raw JSON và ảnh. Lead `/root` sở hữu diagnostic bổ sung, đính chính chú thích và hồ sơ tích hợp. Không nhận lượt tác giả thành reviewer/Lead tự chạy; không giả approval của người GitHub thứ hai hoặc model/vendor chưa kết nối.

### 61.1. Kết quả source/test review và đính chính evidence

- Không tìm thấy blocking product finding: trang31dòng đọc user hiện hành từ AuthContext trong AppLayout guard; chỉ render email/link có thật, không request hoặc field mới. Ba locator cũ chuyển vào complementary giữ đúng assertion trên shell, không `.first()` hoặc bỏ assertion. Backend regression vẫn dùng số tài khoản cũ, không thêm registration.
- **W09-N01 (Low), đã sửa chú thích:** fixture có local-part65/tổng155, không phải địa chỉ hợp lệ local64/tổng175 như chú thích ban đầu. Chỉ đổi hai dòng comment để gọi đúng là presentation stress vượt giới hạn local-part; không đổi data/assertion/hành vi hoặc gán kết quả cũ thành valid-boundary. Các claim dựa trên địa chỉ đó ở §60 được hiểu theo đính chính này. Lượt native và backend-real mới bên dưới dùng biên hợp lệ64/254, được validator backend hiện có chấp nhận.
- Reviewer tự parse raw tác giả: baseline164 sạch; spec trên base3pass/16fail thiếu nhãn Email; targeted19 và repeat95 sạch; full trung gian174pass/9fail gồm8strict locator và1ECONNRESET; full cuối183 sạch. Độ nhạy cấy lỗi vẫn là tác giả báo, không gán là reviewer tự tái hiện. F1 giữ OPEN/NOT_VERIFIED: không thấy request trong log không chứng minh request không tới server, càng không xác nhận keep-alive là nguyên nhân; không sửa HTTP/backend hoặc chữa bằng retry.
- Product/App giữ hash LF §60.1. Fixture sau **comment-only** có SHA-256 LF `4C6E354F391D37CB930E6F83DCDF9F9F03B90631B47FABC48706E6FFD8B82046`; so với tác giả chỉ khác chú thích, không sửa executable test.

### 61.2. Actual do Lead chạy, không thay cho CI

| Gate | Môi trường / nguồn | Actual |
|---|---|---|
| Native text-only200 bổ sung | Firefox144 headless đã có trên máy, profile test riêng; không tải browser; Selenium/BiDi + native preference | **6/6 PASS**:320×568,390×844,1280×720 × email thường/biên254; CSS viewport/DPR1 giữ, heading24→48px |
| Đọc email/focus native | Synthetic HTTP transport, React/AuthContext/router thật | Glyph/own/ancestor bounds và main/document không cuộn ngang; đầu/cuối email cuộn tới được; Tab tới link có focus/hit-test, Enter về Dashboard. Email dài có thể cao hơn viewport, không đòi cả địa chỉ nằm trong một ảnh. Không dùng CSS stress thay native |
| Node gates | Lead chạy riêng ba lệnh | lint/build/test exit0; web100/100, backend174/174; hai Fast Refresh warning và chunk-size warning có từ trước |
| Full regression | Chrome155.0.8059.82, hai worker/retries0; DB review mới, mock provider | **183/183 PASS (2.5m), exit0**, unexpected/flaky/skipped0;178 fixture/hook +5 backend thật; không gán lượt này thành Chromium149 của tác giả/CI |
| Valid-boundary backend-real | Chrome155 tại320×568, REST/NestJS/Postgres/PostGIS thật, không route stub | **1/1 PASS**: đăng ký/đăng nhập email64/254, UI profile đúng đầy đủ email, không overflow/form; màn chỉ GET `/auth/me`, pageerror0. Request POST đăng ký/login là setup riêng |
| DB/môi trường | Database tạm riêng do Lead tạo sau kiểm tra chưa tồn tại | 11 migration + partition integration PASS; sau chạy xác minh PID/listener, dừng đúng backend/Vite test và xoá đúng DB tạm (count0); container/volume, DB dev, checkout chính và Flutter dirty không đổi |

Reviewer độc lập đã kiểm code probe, JSON6ca và bốn ảnh mẫu Firefox; không tự chạy browser trong review này. Lead đã xem ảnh email/focus mới. Screenshots/probes/raw JSON ngoài Git, chỉ dữ liệu tổng hợp `example.com`; không ảnh/email cá nhân hoặc token vào repo. Native này kiểm đúng trang/điều kiện đã nêu, không chứng nhận toàn Firefox/Narrator/WCAG hoặc thiết bị thật.

Local review/gates đã PASS; **final independent approval và required CI của head chứa đính chính mới vẫn PENDING**. Không dùng CI xanh `6d2ddef` để duyệt commit sau đó. PR #96 vẫn Draft, chưa merge; WEB-10…WEB-13 chưa bắt đầu. Text-only Firefox của tác giả vẫn NOT_RUN như lịch sử, nay được bổ sung bằng lượt Lead riêng. WEB-VH1/VH2, keyboard/safe area, screen reader và F1/các mục OPEN ở §60.6 giữ nguyên, không bật Narrator.

## 62. WEB-09 — đóng bước theo bằng chứng merge/CI thật (ghi khi bắt đầu WEB-10, 2026-10-19)

Mục này chỉ ghi nhận trạng thái WEB-09 đã kiểm lại từ GitHub và Git; không sửa §59–§61. Nhãn "chờ final CI/approval/merge" ở §60/§61 và trong plan là ảnh chụp trạng thái tại thời điểm viết, nay được đóng bằng bằng chứng dưới đây.

| Mục | Bằng chứng (kiểm lại 2026-10-19) |
|---|---|
| PR | PR #96 `feat/web-account-profile-readonly` → `develop`: `MERGED` lúc 2026-10-18T13:43:38Z |
| Head được duyệt | `96306b9821c4b732348270b7b17038779f8d47c9` (commit 2026-10-18T15:38:50+07:00) |
| Phê duyệt | Comment "Independent final approval — WEB-09 Windows gate PASS" lúc 2026-10-18T08:47:55Z, duyệt đúng head `96306b9`, base `1fc5517`; nêu rõ không áp dụng cho head khác. PR không có review GitHub dạng "Approve" (`reviews` rỗng) — phê duyệt nằm ở comment này |
| CI đúng head | Check runs của `96306b9`: Backend + Web + shared-types, Mobile, E2E (Playwright, golden path), Vercel Preview Comments đều `success`. Log job E2E `117630686090`: "Running 183 tests using 2 workers" → "183 passed (4.3m)", không có dòng retry |
| Merge | Squash merge `fbed87272d4f32b29adcb35ef12a587925e11603`; tree của merge commit và của head `96306b9` cùng là `c4a8042857f36e01563617f2900a273cea24d484` (nội dung merge đúng bằng head đã duyệt) |
| `develop` | `origin/develop` = `git ls-remote` = `fbed872` khi bắt đầu WEB-10 |
| Gate trên `develop` (lượt WEB-10, tác giả) | Trên `fbed872` chưa sửa: `pnpm install --frozen-lockfile` OK; web unit 100/100; lint 0 lỗi (2 cảnh báo Fast Refresh có từ trước); full Playwright **183/183**, retries 0, 2 worker, Chromium 149.0.7827.55, backend thật trên DB test riêng `novaway_web10_e2e` |

**Kết luận:** WEB-09 ✅ MERGED (PR #96, `fbed872`). Giữ nguyên các mục mở của §60.6/§61: F1 `ECONNRESET` OPEN/NOT_VERIFIED; thiết bị thật Android/iPhone, bàn phím ảo/safe area và screen reader NOT_RUN.

## 63. WEB-10 — trang Trợ giúp theo flow sản phẩm thật: đã triển khai, chờ review độc lập (2026-10-19)

Tác giả: agent Claude phía chủ dự án (Frontend Engineer, góc nhìn Technical Writer). Review/tích hợp: Lead Codex. Branch `feat/web-help-center`, base `origin/develop` = `fbed87272d4f32b29adcb35ef12a587925e11603` (kiểm bằng `git ls-remote`, §62). Chưa approved, chưa merge; WEB-11…WEB-13 chưa bắt đầu.

### 63.1. Phạm vi và thiết kế

- **`apps/web/src/pages/helpContent.ts` (mới, 154 dòng):** toàn bộ chữ trên trang, mỗi câu một id `H-01`…`H-26`, chia 6 mục theo đúng thứ tự spec §4.5. Mỗi mục có tối đa một link route (§4.5 "Route đích") hoặc một link trong trang.
- **`apps/web/src/pages/HelpPage.tsx` (mới, 107 dòng):** `h1` "Trợ giúp", đoạn mở đầu, `nav` "Mục lục trợ giúp" (danh sách đánh số 6 link `#id`), 6 `section` có `h2`.
  - Link mục lục và link trong trang đưa hash vào URL qua router; một effect theo `location.hash` cuộn heading lên đầu `main` và focus heading (`tabIndex=-1`). Vì vậy deep link, reload, Back/Forward và bấm lại đúng hash hiện tại đều tới đúng heading, và Tab tiếp theo vào link của mục đó.
  - `main` là vùng cuộn và header mobile nằm ngoài `main` (`AppLayout.tsx:44`), nên heading đã cuộn tới không nằm dưới header.
  - Link route dùng `Link` của router, đi qua `AppLayout` và guard hiện có. Link `/login` giữ hành vi sẵn có: phiên hợp lệ thì về Dashboard (`LoginPage.tsx:21–22`), không đăng xuất.
  - Không gửi request riêng, không form/nút/ảnh, không kênh liên hệ. Link và đích 44px, có viền focus; chữ xuống dòng `overflow-wrap:anywhere`.
- **`apps/web/src/App.tsx`:** chỉ đổi phần tử của route `/help` (placeholder → `HelpPage`) và thêm import. Route và ranh giới auth không đổi.
- **Content map:** `docs/web/WEB_HELP_CONTENT_MAP.md` truy vết từng heading/đoạn/câu → FR/AC → `path:dòng` tại `fbed872`, kèm danh sách "cố ý không có" và GAP-H1.

Không đổi: session store/context/service WEB-01, shell và component chung WEB-02…08, backend, API, schema, Flutter, Unity, dependency/lockfile, CI, cấu hình test. Không làm trang privacy/settings/offline.

### 63.2. Test và điều chỉnh test cũ

| Thay đổi | Nội dung và lý do |
|---|---|
| Mới `e2e/help-center.fixture.spec.ts` | 37 ca, **fixture UI** (app thật, chỉ REST transport là fixture; mọi request ghi method/path/Bearer/body; geolocation/getUserMedia bị chặn và ghi lại). Các câu mà AC dựa vào được ghi cứng trong test, không đọc từ `helpContent.ts`, nên xoá/sửa câu là fail. Danh sách từ cấm gồm cả hai thuật ngữ cấm của AGENTS.md dưới dạng assertion phủ định, cùng cách với `apps/backend/src/mismatch-detection/mismatch-detection.service.spec.ts:90`. |
| `responsive-navigation.fixture.spec.ts` | 3 assertion đếm `getByRole('navigation')` trên `/help` thu hẹp về nav shell `{ name: 'Điều hướng chính' }` (cách đã dùng ở dòng 67 của chính file). Spec này dùng `/help` làm trang được bảo vệ đơn giản; mục lục mới là một landmark navigation thứ hai, làm 3 ca fail trong lượt full đầu (W10-R8). Ý định đếm nav của shell giữ nguyên; không bỏ assertion, không `.first()`. |

Fixture email dài (chỉ để thử shell ở CSS stress): local-part 58, domain 48, tổng 107 ký tự — độ dài được assert ngay trong test, nằm trong giới hạn 64/255.

Tự sửa trong lúc làm (trước khi chốt):

- Nhãn AC trong bản spec đầu không khớp `ACCEPTANCE_CRITERIA.md:382–407`; đã gắn lại theo đúng AC-WEBHELP-01…05 và thêm ca riêng cho AC-01…04.
- Điểm hit-test ban đầu ở góc trái-trên rơi ra ngoài bo góc 16px của link khi root 32px (đo sai, không phải bị che); đã đổi sang hai điểm trong dòng đầu. Bài touch đã chờ focus như các bài khác.
- Hai câu được chỉnh cho đúng mã nguồn: H-15 thêm trường hợp "trang chưa tải được dữ liệu chuyến đi" (`useLiveTrip.ts:62–66` bỏ qua lỗi tải); H-24 chỉ nói "nếu trang có nút Thử lại" vì nút này chỉ có ở màn kiểm tra phiên (`SessionCheckError.tsx:38`), các trang khác chỉ báo lỗi.

### 63.3. Requirement → AC → test → kết quả

| Requirement | AC | Test (`help-center.fixture.spec.ts` trừ khi ghi khác) | Kết quả (tác giả) |
|---|---|---|---|
| FR-WEBHELP-01 | AC-WEBHELP-02, -05 | Deep link: mục lục và `h2` đúng thứ tự/nhãn, đủ H-01…H-26 đúng thứ tự, đúng 12 link (6 `#id`, `/login`, `/vehicles`, `/start-trip`, `/trip-history`, `/account/privacy`, `#vi-tri`); menu → Trợ giúp (1280 sidebar, 390 drawer); reload `#lich-su`; 10 ca link route (5 đích × 1280/390) tách request trang help khỏi request riêng của trang đích | PASS |
| FR-WEBHELP-02 | AC-WEBHELP-01 | H-12 và câu WEB-G07 có mặt; không nút trong `main`; không "bắt đầu chuyến đi"/"bấm bắt đầu"…; không "offline"/"đồng bộ" | PASS |
| FR-WEBHELP-02 | AC-WEBHELP-02 | 5 câu thêm/sửa/xoá/đặt đang dùng/nhãn không phải chuyến có mặt trong mục xe; mục có đúng một link `/vehicles`; bấm tới `/vehicles`, trang đích chỉ GET `/vehicles` | PASS |
| FR-WEBHELP-03 | AC-WEBHELP-03 | 4 câu mất mạng/phiên hết hạn/bản đồ chưa có vị trí/không gửi mật khẩu có mặt; không "token", "jwt", "khuôn mặt", "khôi phục", "cấp quyền", "camera"…; link `#vi-tri`; không gọi geolocation/camera | PASS |
| FR-WEBHELP-03 | AC-WEBHELP-04 | Không form/input/nút/ảnh/iframe; không href `mailto:`/`tel:`/`http`; không "liên hệ", "hotline", "ticket", "chat", "@", "đã gửi thành công"… | PASS |
| FR-WEBHELP-01 | AC-WEBHELP-05 | Tab/Shift+Tab qua 6 link mục lục đúng thứ tự (1280, 390); Enter → `h2` được focus, hit-test không bị che, Tab tiếp vào link của mục, Enter tới route; mọi mục ở 320×568/844×390/1280×720; Back/Forward; link trong trang kể cả khi hash đã là hiện tại; hash lạ không đổi focus | PASS |
| NFR-RWD / WEB-T11 | AC-WEBHELP-05 | 5 viewport: không cuộn ngang document/main, box và glyph của mọi `h1/h2/p/li/a` trong `main`, không truncate, mọi link tới được và ≥44px; CSS-root32 ở 320/1280; resize 1025/1024/1023/844×390/390×844/320 giữ route/hash/focus; touch DPR2 | PASS |
| WEB-01 (không đổi) | — | Không token → `/login`, 0 request; 401 → xoá phiên, `/login`; lỗi mạng → màn lỗi WEB-01, giữ token và route | PASS |

### 63.4. Bằng chứng trước/sau, lặp và độ nhạy

Tất cả Chromium 149.0.7827.55 (Playwright 1.61.1), `retries=0`, 2 worker, trừ khi ghi khác.

| Lượt | Kết quả |
|---|---|
| Full Playwright trên `fbed872` chưa sửa, backend thật | 183/183; unexpected/flaky/skipped 0 |
| Spec mới trên routing base (`App.tsx` đúng như `HEAD`, `/help` là placeholder) | **34 fail / 3 pass**: 32 fail vì thiếu nav "Mục lục trợ giúp", 2 vì thiếu `h2#loi-thuong-gap`; 3 pass là ca auth WEB-01. (Bản spec sơ bộ 33 ca: 30 fail / 3 pass cùng lý do.) |
| Spec mới sau thay đổi | 37/37; ×5 = **185/185** |
| Độ nhạy (8 lỗi cấy, mỗi lỗi một lượt, khôi phục và kiểm hash sau cùng) | Xoá H-11 → 2 fail; thêm dòng liên hệ có email → 2; đảo thứ tự mục → 3; heading không nhận focus → 11; truncate câu → 8; trang tự gửi request → 32; link xe trỏ `/offline-sync` → 4; trang gọi geolocation → 15. Hash `HelpPage.tsx`/`helpContent.ts`/`App.tsx` sau khôi phục khớp trước khi cấy |
| `responsive-navigation` sau khi thu hẹp | 15 ca ×3 = 45/45 |
| Full Playwright sau thay đổi, lượt 1, backend thật | 217/220: 3 fail ở `responsive-navigation` (đếm landmark, xem 63.2). Đã sửa, không retry |
| Full Playwright sau thay đổi, lượt cuối, backend thật | **220/220 (3.6m)**, unexpected/flaky/skipped 0; 215 fixture/hook + 5 backend thật |

Backend thật chạy trên DB test mới `novaway_web10_e2e` (kiểm chưa tồn tại trước khi tạo, 11 migration). Số lần đăng ký mỗi lượt full giữ nguyên 4; các lượt full cách nhau hơn 60 giây; không nới throttling, không skip/retry.

### 63.5. Zoom native, CSS stress và gate

Probe ngoài Git (`scratchpad/web10-native/`): transport HTTP tổng hợp (Python, chỉ trả `GET /api/auth/me`), UI thật do Vite phục vụ ở cổng 5189 riêng. CSS-root32 trong spec là stress, **không** phải zoom native.

| Chế độ | Trình duyệt | Môi trường đo được | Kết quả |
|---|---|---|---|
| Native zoom 200 (Preferences `default_zoom_level`) | Chrome 155.0.8059.82 | cửa sổ 1280×720 → CSS 631×312, DPR 2 | PASS: không cuộn ngang, không box/glyph ngoài `main`; Tab tới mục lục (5 lần Tab), Enter → `h2#lich-su` focus, hit-test 2/2, top 77 dưới `main` top 61; Tab tiếp vào link mục; 12/12 link hit-test |
| Native zoom 400 | Chrome 155.0.8059.82 | CSS 315×156, DPR 4 | PASS, cùng tiêu chí |
| Cỡ chữ mặc định 32px (không phải text-only zoom) | Chrome 155.0.8059.82 | CSS 1262×624, DPR 1, `h1` 48px | PASS, cùng tiêu chí |
| Native text-only 200 (`ui.textScaleFactor=200`, `browser.display.os-zoom-behavior=2`; profile tạm) | Firefox 144.0 headless qua geckodriver 0.37.1 có sẵn, WebDriver HTTP thuần (không dùng/cài Selenium) | 1280×720 → CSS 1280×635, DPR 1, `h1` 24→48px, `li` 32px | PASS, cùng tiêu chí |
| Như trên, cửa sổ yêu cầu 390×844 và 320×568 | Firefox 144.0 | Firefox headless không cho hẹp hơn: đo được CSS **500**×759 và **500**×483 | PASS ở 500 CSS px. Text-only ở 390/320 CSS px: **NOT_RUN** |

Request trong mọi probe: chỉ `GET /api/auth/me` có Bearer, không body. Ảnh toàn khung (CDP với Chrome, WebDriver screenshot với Firefox) đã xem. Fake server ghi một `ConnectionAbortedError` khi trình duyệt huỷ một request giữa chừng lúc đóng; không ảnh hưởng kết quả đo.

Gate root, chạy riêng từng lệnh: `npm run lint` exit 0 (2 cảnh báo Fast Refresh có từ trước), `npm run build` exit 0 (cảnh báo chunk-size có từ trước), `npm run test` exit 0 (web 100/100, backend 174/174).

Sau khi chạy: dừng đúng tiến trình backend của lượt này (PID trên cổng 3000, đã đối chiếu command line và DB) và xoá đúng `novaway_web10_e2e` (count 0). DB dev `novaway`, container/volume, checkout chính và thay đổi Flutter có sẵn ở checkout chính không bị đụng.

### 63.6. Finding, NOT_RUN và giới hạn

- **GAP-H1 (cần chủ dự án/Lead quyết):** spec nói bắt đầu/kết thúc chuyến làm trên mobile, backend có `POST /trips/start` và `/trips/:id/end`, nhưng app mobile tại base chưa gọi chúng (chi tiết `WEB_HELP_CONTENT_MAP.md` §4). H-12 chỉ nêu phân vai, không mô tả các bước trên điện thoại và không nói luồng đó đã hoàn chỉnh.
- **Quan sát ngoài phạm vi:** empty state hiện có của `LiveMapPage.tsx:21–23` nhắc xác thực khuôn mặt trên điện thoại, trong khi mobile còn hoãn bước này. Không sửa ở WEB-10.
- **NOT_RUN:** Firefox text-only ở 320/390 CSS px (giới hạn cửa sổ); thiết bị thật Safari iPhone/Android Chrome (WEB-VH1/VH2), bàn phím ảo/safe area; screen reader (không bật Narrator); review độc lập và CI đúng head.
- **F1 `ECONNRESET`:** không tái hiện trong các lượt full của WEB-10; vẫn **OPEN, nguyên nhân NOT_VERIFIED**. Không sửa HTTP/backend/test-infra.
- Hash LF-normalized (12 ký tự đầu SHA-256): `App.tsx` `4905ec3da877`, `HelpPage.tsx` `4938e1298f38`, `helpContent.ts` `50b3fce718b3`, `help-center.fixture.spec.ts` `38c3a7a7b5ed`, `responsive-navigation.fixture.spec.ts` `9cb13b02288c`.

## 64. WEB-10 — sửa theo review vòng 1 (CHANGES REQUIRED), chờ re-review độc lập (2026-10-19)

Tác giả: agent Claude phía chủ dự án (implementation owner WEB-10). Quyết định vòng 1 của Review Manager tại head `f0f32b525b612fd29a5bdb9d92a7380a4e030a82`: **CHANGES REQUIRED** (R01–R04, N01). Sửa trên cùng branch `feat/web-help-center`, cùng Draft PR #97, base vẫn `fbed87272d4f32b29adcb35ef12a587925e11603`. Commit mới, không amend/force-push. Chưa approved, chưa merge; không bắt đầu WEB-11.

### 64.1. Audit trước khi sửa

- Worktree sạch, `HEAD` = `origin/feat/web-help-center` = PR #97 head = `f0f32b5`; `origin/develop` = `fbed872`; PR Draft/OPEN. Không có `.codegraph`.
- Đã đọc: quyết định Review Manager, review độc lập, `lead-diagnostic-followup-results.json` + `lead-diagnostic.cjs`, `lead-native-firefox-final-results.json` + `help-native-firefox.py` và ghi chú về probe ban đầu (trong thư mục review của Lead). AGENTS.md đọc tại worktree: Baseline v1.0 đã đạt; quy tắc thuật ngữ ở `AGENTS.md:65` không có ngoại lệ.

### 64.2. Phản hồi từng finding

| ID | Vị trí mới | Cách sửa | Test trước (mã sản phẩm của `f0f32b5`) → sau |
|---|---|---|---|
| R01 | `apps/web/src/pages/HelpPage.tsx:20–35, 48–51` | `sectionFromHash`: fragment chỉ là đích khi giải mã được **và** là id của một trong 6 mục Help (`SECTION_IDS`). `try/catch` chỉ bọc `decodeURIComponent`; fragment hỏng, rỗng hoặc id khác trả về "không có đích" nên không focus, không throw. Không đổi auth/router/API. | Ca mới `malformed fragment #%` và `#%E0%A4%A`: **FAIL** — snapshot cho thấy heading toàn app "Đã có lỗi xảy ra" thay cho Help. Ca mới "valid fragments": **FAIL** — `#main-content` (id ngoài Help) làm code cũ focus phần tử `MAIN`. Sau sửa: PASS. Help còn hiển thị, không fallback, không console/page error, focus không đổi, token giữ nguyên; mục lục/Enter/Back/Forward/reload vẫn đúng; `#%76i-tri` (dạng mã hoá của `vi-tri`) vẫn focus đúng mục. |
| R02 | `apps/web/src/pages/helpContent.ts:40–41`; content map dòng H-02 | H-02 nói rõ việc kiểm phiên xảy ra khi mở hoặc tải lại trang web ở một trang cần đăng nhập, hoặc ngay sau khi đăng nhập, và chuyển trang trong ứng dụng không kiểm tra lại mỗi lần. Không sửa WEB-01. | Câu kỳ vọng ghi cứng trong `REQUIRED.session`: FAIL trên copy cũ → PASS. Ca runtime mới "H-02": Dashboard → Help → Vehicles bằng điều hướng trong app không tăng số `GET /auth/me`; reload thì tăng. |
| R03 | `helpContent.ts:44–45`; content map dòng H-03 | H-03 nói: các lỗi mạng/máy chủ/quá thời gian tự chúng không đăng xuất; "Thử lại" mà máy chủ báo phiên không còn hợp lệ thì về trang Đăng nhập; "Đăng nhập lại" là chủ động bỏ phiên hiện tại. Không đổi auth/store/service. | Câu kỳ vọng ghi cứng: FAIL → PASS. Ca runtime mới "H-03": lỗi mạng giữ token; đổi fixture sang 401 hiện hành rồi bấm "Thử lại" → `/login`, token bị xoá, không bấm "Đăng nhập lại", chỉ có `GET /auth/me`. Ca cũ "network failure" (giữ token) và "401" vẫn giữ. Nguồn cho từng vế câu ghi trong content map. |
| R04 | `apps/web/e2e/help-center.fixture.spec.ts:39–56` (chú thích và danh sách cụm cấm), `:58–66` (`INTRO`, `SECTION_LINKS`), deep-link test | Bỏ dòng literal thuật ngữ bị cấm khỏi test WEB-10 (xoá theo vị trí, không ghép chuỗi/encode). Kiểm tra thay thế: toàn bộ chữ hiển thị trong `<main>` phải **đúng bằng** copy đã duyệt — khung heading/intro/nhãn link ghi cứng trong test cộng với các câu H-01…H-26 theo thứ tự id. | Xem 64.3 về phạm vi coverage. |
| N01 | `helpContent.ts:135`; content map dòng H-23 | H-23 = "Mở trang Quyền riêng tư từ liên kết bên dưới." Không thêm nội dung chính sách. | Câu kỳ vọng `REQUIRED.privacy` ghi cứng: FAIL → PASS. |

### 64.3. Đính chính §63.2 (R04)

§63.2 ghi rằng danh sách từ cấm "gồm cả hai thuật ngữ cấm của AGENTS.md dưới dạng assertion phủ định", viện dẫn một test backend cũ làm tiền lệ. **Lý do đó không đúng và được rút lại:** AGENTS.md không có ngoại lệ cho assertion phủ định, tiền lệ cũ không cấp quyền ngoại lệ, và Review Manager không duyệt ngoại lệ. §63 giữ nguyên làm lịch sử; mục này là đính chính.

Phạm vi coverage sau sửa, nói đúng mức:

- **Có:** chữ hiển thị trong `<main>` chỉ được là copy đã duyệt (khung ghi cứng + H-xx). Bất kỳ chữ nào thêm vào trang ngoài các câu đó đều làm test fail. Các câu mà AC dựa vào vẫn ghi cứng độc lập (`REQUIRED.*`). Danh sách cụm cấm theo spec §4.5 (liên hệ, ticket, start-trip, offline, chính sách, debug…) vẫn giữ.
- **Không còn:** quét tự động hai thuật ngữ cụ thể của AGENTS.md trong test. Nếu một câu H-xx được sửa thành có thuật ngữ đó, test không tự bắt; việc đó thuộc review nội dung (content map) và quét dòng thêm mới trước khi commit.
- Không sửa AGENTS.md, không dọn file cũ (test backend cũ giữ nguyên).

### 64.4. Bằng chứng (tác giả, lượt này)

Chromium 149.0.7827.55 (Playwright 1.61.1), `retries=0`, 2 worker, trừ khi ghi khác. Artifact thô ngoài Git: `scratchpad/web10r-evidence/`, `scratchpad/web10r-native/`.

| Lượt | Kết quả |
|---|---|
| Spec mới trên mã sản phẩm của `f0f32b5` (chỉ test đổi) | 37 pass / **5 fail**: 2 fragment hỏng (fallback toàn app), 1 id ngoài Help được focus (`MAIN`), 2 copy (H-02/H-03 trong AC-03; H-23 trong deep-link) |
| Spec mới sau sửa | 42/42; ×5 = **210/210**, unexpected/flaky/skipped 0 |
| Độ nhạy: 13 lỗi cấy (5 mới + 8 của vòng 1, điểm neo điều chỉnh theo mã mới), khôi phục và kiểm hash | Bỏ guard decode → 2 fail; mọi id là đích → 1; H-02 cũ → 1; H-03 cũ → 1; H-23 cũ → 1; xoá H-11 → 2; thêm liên hệ → 2; đảo mục → 3; heading không focus → 14; truncate → 8; tự gửi request → 35; link sai route → 5; geolocation → 15. Hash `HelpPage.tsx`/`helpContent.ts` sau khôi phục khớp |
| Full Playwright, backend thật | **225/225 (3.9m)**, unexpected/flaky/skipped 0; 220 fixture/hook + 5 backend thật |
| `npm run lint` / `npm run build` / `npm run test` (root, chạy riêng, thứ tự như CI) | Exit 0 cả ba. Lint 2 cảnh báo Fast Refresh có từ trước; build có cảnh báo chunk-size có từ trước; web 100/100, backend 174/174 |

Backend thật chạy trên DB test mới `novaway_web10r_e2e` (kiểm count 0 trước khi tạo, 11 migration). Sau khi chạy: dừng đúng PID của lượt này (đối chiếu command line chứa tên DB) và xoá đúng DB (count 0). DB dev `novaway`, container/volume, checkout chính và thay đổi Flutter sẵn có không bị đụng. Số đăng ký mỗi lượt full vẫn 4; không nới throttling, không retry.

### 64.5. Native (sau sửa)

Transport HTTP tổng hợp (chỉ `GET /api/auth/me`), UI thật do Vite phục vụ từ cây đã sửa. CSS-root32 trong spec vẫn chỉ là stress.

| Chế độ | Môi trường đo được | Kết quả (tác giả) |
|---|---|---|
| Chrome 155.0.8059.82, native zoom 200 / 400 (Preferences) | CSS 631×312/DPR2; 315×156/DPR4 | PASS: không tràn box/glyph, Tab → mục lục → Enter → heading focus và không bị che → Tab → link mục, 12/12 link hit-test; `#%` và `#%E0%A4%A` giữ Help, không fallback, focus ở `BODY` |
| Chrome 155, cỡ chữ mặc định 32px | CSS 1262×624/DPR1, h1 48px | PASS, cùng tiêu chí |
| Firefox 144.0 headless, native **text-only 200%** (`browser.zoom.full=false` + default zoom 200%, cùng cách Lead), viewport CSS chính xác qua WebDriver BiDi `browsingContext.setViewport`; geckodriver 0.37.1 có sẵn, BiDi qua WebSocket có sẵn của Node 24, không Selenium, không cài gì | 320×568, 390×844, 1280×720; DPR 1; h1 24→48px, mục 16→32px | **3/3 PASS**: không tràn, 12 link; 6 heading focus và hit-test; lượt chỉ bàn phím từ trang mới tải: Enter vào heading, Tab tới "Mở trang Đăng nhập" có `:focus-visible`, outline solid 2px, nằm trong `main`; `#%`/`#%E0%A4%A` giữ Help, `#%76i-tri` focus `vi-tri` |

Lần chạy native đầu của lượt này fail vì lỗi của chính probe, không phải sản phẩm: key element WebDriver bị gõ sai, và ở Chrome, `goto` chỉ đổi hash là điều hướng trong cùng tài liệu nên focus còn ở link trước (đúng hành vi "fragment không phải đích thì không đổi focus"). Đã sửa probe (tải `/dashboard` trước mỗi fragment) và chạy lại; kết quả trên là lượt sau.

**Provenance:**
- Các lượt Firefox ở 320/390 CSS px trong bảng trên là **lượt của tác giả trên cây đã sửa**.
- Kết quả 500 CSS px ở §63.5 vẫn là lịch sử của head cũ.
- Các lượt Selenium/BiDi ở 320/390/1280 tại head `f0f32b5` là **lượt bổ sung của Lead** (`lead-native-firefox-final-results.json`), không phải của tác giả, và không được tính thay cho lượt này.

### 64.6. Còn mở

- **GAP-H1 OPEN:** H-12 giữ ở mức phân vai kiến trúc (web xem, mobile quản lý vòng đời chuyến), không suy ra mobile đã có luồng hoạt động; không thêm bước thao tác trên điện thoại, debug flag hay code Flutter. Thiếu luồng mobile theo dõi ở hồ sơ gap.
- **F1 `ECONNRESET`:** không tái hiện trong lượt full 225/225; vẫn OPEN, nguyên nhân NOT_VERIFIED.
- **Privacy Content Gate OPEN:** H-23 chỉ là câu điều hướng; WEB-11 chưa bắt đầu.
- Giữ ba assertion landmark đã thu hẹp về nav "Điều hướng chính".
- **NOT_RUN:** thiết bị thật iPhone Safari/Android Chrome, bàn phím ảo/safe area, screen reader (không bật Narrator); re-review độc lập và CI tại head mới.
- Hash LF-normalized (12 ký tự đầu SHA-256) của cây commit này: `HelpPage.tsx` `c30293dac9ef`, `helpContent.ts` `2ea235a193e6`, `help-center.fixture.spec.ts` `14f17735bd44`. `App.tsx` và `responsive-navigation.fixture.spec.ts` không đổi so với §63.6.

## 65. WEB-10 — đóng bước theo bằng chứng merge/CI thật (ghi khi bắt đầu WEB-12, 2026-10-21)

Mục này chỉ ghi trạng thái WEB-10 đã kiểm lại; không sửa §63–§64. Nhãn "chờ re-review" ở §64 và trong plan là ảnh chụp lúc viết, được đóng bằng bằng chứng dưới đây. Mỗi dòng ghi rõ ai thực hiện.

| Mục | Bằng chứng | Provenance |
|---|---|---|
| PR | PR #97 `feat/web-help-center` → `develop`: `MERGED` lúc 2026-10-19T16:09:03Z; merge commit `aaaa3987552f40345fb655eed5969696f720733a` | Tác giả WEB-12 tự kiểm bằng `gh pr view` và `git ls-remote` (2026-10-21) |
| Head được duyệt | `2b600864f61fa843a575881a169c59bdcaf7e7cc`. Tree của head và của merge commit đều là `5334e6f0efda315f51e167aa29f427f216f0f4fa`, nên nội dung merge đúng bằng head đã duyệt | Tác giả tự kiểm bằng `git rev-parse` |
| Phê duyệt | Comment "Independent final review — WEB-10 Windows gate APPROVED", 2026-10-19T16:08:56Z, https://github.com/lexuansang2004/NovaWay/pull/97#issuecomment-6271652043. Đăng qua tài khoản chủ repo; đây là review của agent độc lập, không phải GitHub review dạng "Approve" | Comment của Lead/Review Manager. Tác giả chỉ kiểm sự tồn tại và dòng tiêu đề |
| CI đúng head | Run `39277158894`, `head_sha` = `2b60086`, completed/success. Backend + Web + shared-types, Mobile, E2E, Vercel Preview Comments đều success. Raw E2E "225 passed", không retry/flaky | Trạng thái run và check do tác giả đọc qua API. Con số 225 và việc không có retry/flaky là **theo hồ sơ Lead**; tác giả không tự đọc lại log |
| Gate Lead chạy | `lint`/`build`/`test` (web 100, backend 174); Help Chrome 42×3 = 126; diagnostic 12 | **Lượt của Lead**, không phải của tác giả, và không phải lượt runtime đầy đủ sau merge |
| Còn mở | GAP-H1 (vòng đời chuyến trên mobile); F1 `ECONNRESET`, nguyên nhân NOT_VERIFIED; Privacy Content Gate (WEB-11); thiết bị thật, bàn phím ảo, safe area, screen reader NOT_RUN | — |

**Kết luận:** WEB-10 ✅ MERGED (PR #97, `aaaa398`), gate Windows theo phê duyệt độc lập ở trên. Không suy ra hỗ trợ thiết bị.

## 66. WEB-12 — quyết định thiết kế đã duyệt (APPROVED DESIGN ONLY), bắt đầu implementation docs-first (2026-10-21)

Implementation owner: agent Claude phía chủ dự án (Frontend Engineer, phối hợp UI/UX và QA). Lead/Review Manager: Root Codex. Branch `feat/web-reduced-motion-preference` tạo từ `develop` `aaaa398` (tree `5334e6f`), worktree riêng. Commit theo plan: `feat: add local reduced motion preference`.

### 66.1. Nguồn phê duyệt (ngoài Git, hồ sơ Lead)

- **Quyết định:** `WEB_12_DESIGN_APPROVAL.md`, "APPROVED DESIGN ONLY — DOCS-FIRST WEB-12 IMPLEMENTATION AUTHORIZED", 2026-10-21. Đây chỉ là phê duyệt thiết kế, chưa phải implementation/test/merge.
- **Baseline được duyệt:** `WEB_12_LEAD_DESIGN_BASELINE.md` revision 1, SHA-256 `d2097f1675421e3f23a683561911a1da73cbee266727536223decc6fde9652ae`. Bản ứng viên đã được review độc lập: `4ef3fa860d2cd44841279859bd6dbae5a15e58f03e68c2ffe3faaf5828a76802`. Hai bản chỉ khác dòng 3 (metadata trạng thái); tác giả đã tự kiểm cả hai hash và kết quả `diff`.
- **Review độc lập:**
  - `WEB_12_INDEPENDENT_DESIGN_REVIEW.md`: bản đề xuất gốc của tác giả bị CHANGES NEEDED với ba lỗi thiết kế (R12-01…03 bên dưới). Đây là lỗi ở pseudocode/thiết kế, không phải lỗi của mã đã viết.
  - `WEB_12_FINAL_DESIGN_REVIEW.md`: baseline hiệu chỉnh được PASS_DESIGN_SCOPE.
- Bốn đề xuất gốc của tác giả **không** được duyệt nguyên trạng; baseline thay thế mọi câu trái ngược.

### 66.2. Quyết định (áp vào spec trước khi sửa mã sản phẩm)

| Quyết định | Nội dung | Nơi ghi trong repo |
|---|---|---|
| WEB-D12 — key và schema (đóng §35 mục 6) | `user.id` dạng thô: `novaway:web:motion-preference:<user.id>`; id phải là chuỗi khác rỗng, tối đa 128 ký tự, nếu không thì không đọc/ghi. Value v1 có **đúng hai own key** `version` (số 1) và `motion` (`system`/`reduced`), không phụ thuộc thứ tự. **U12:** trường thừa → không hợp lệ (ca c), không lặng lẽ chấp nhận hay cắt bỏ. Đọc không sửa/xoá. Chọn "Theo hệ thống" ghi `system`; logout không xoá. Id thô còn nhìn thấy/liên kết được trên profile dùng chung; namespace không phải kiểm soát truy cập. | Spec §3, §4.4 |
| WEB-D13 — vòng đời và hiển thị | Nguồn OS phản ứng theo thay đổi thật, dùng cả trước và sau đăng nhập; trước đăng nhập không đọc preference tài khoản. Provider chỉ trong nhánh authenticated của `AppLayout`, với user mà chính mount đó đã xác thực; `AppLayout` chỉ thêm wrapper và một vùng trạng thái, không đổi logic WEB-01. Effective reduce = OS reduce OR lựa chọn `reduced`. Override theo `user.id` tồn tại tới khi tải lại document/đóng tab; khi có override thì **toàn bộ** override quyết định, kể cả `problem: null`. Một vùng trạng thái nonmodal/polite trong `main` của khu đã xác thực, hiện trên route đang mở. Đổi OS giữa phiên: không có chuyển động mới, animation JS đang chạy dừng hoặc nhảy tới trạng thái cuối, không remount, không mất nhập liệu/focus; entrance đã xong không chạy lại. | Spec §3, §4.4 |
| R12-01 | Thay câu chấp nhận snapshot Framer lúc mount (G5 cũ) | WEB-D13; AC-02 ghi chú; TEST_STRATEGY |
| R12-02 | Thay `override?.problem ?? stored.problem` bằng "override là toàn bộ trạng thái" | WEB-D13; AC-07 ghi chú |
| R12-03 | Thay "thông báo chỉ trên `/settings`" bằng vùng trạng thái dùng chung trong `main` của khu đã xác thực | WEB-D13; AC-04 ghi chú |
| D4 | Danh sách hiệu ứng mục tiêu: radar; chấm Online; entrance login/dashboard (kể cả fade); scale hover/tap nút đăng nhập; mở/đóng menu tài khoản; animation Bar/Line/Tooltip của Analytics. Không reset CSS toàn cục. Giữ transition màu/focus, dữ liệu biểu đồ, realtime/marker và cảnh báo. | Spec §4.4 |
| D5 | Radio native trong `fieldset`/`legend`, hai lựa chọn, áp dụng và lưu khi `change`, không có nút Lưu. Có câu phạm vi và dòng thông tin OS thắng. Ba thông báo theo đúng văn bản baseline. | Spec §4.4 |

Các bước tiếp theo (tài liệu/scratchpad đã cập nhật, implementation, test) ghi ở §67 khi thực chạy. Tại thời điểm ghi mục này, **chưa** có mã sản phẩm WEB-12 và **chưa** có kết quả test tính năng: mọi Actual là NOT_RUN.

GAP-H1, F1, Privacy Content Gate và các giới hạn thiết bị/screen reader vẫn OPEN/NOT_RUN. WEB-11 và WEB-13 chưa bắt đầu.

## 67. WEB-12 — preference giảm chuyển động: đã triển khai, chờ review độc lập (2026-10-21)

Tác giả: agent Claude phía chủ dự án (implementation owner). Branch `feat/web-reduced-motion-preference`, base `develop` `aaaa398`. Tài liệu được commit trước mã sản phẩm (commit docs-first `6f34cc9`, §65–§66); mã và test nằm ở commit tiếp theo, cùng message theo plan. Chưa approved, chưa merge; WEB-11/WEB-13 chưa bắt đầu.

### 67.1. Phạm vi và thiết kế (theo WEB-D12/WEB-D13)

| File | Nội dung |
|---|---|
| `apps/web/src/services/motionPreference.ts` (mới) | Adapter đồng bộ, không React. Key `novaway:web:motion-preference:<user.id>`, id được kiểm (≤128). Value v1 chỉ hợp lệ khi có đúng hai own key `version`=1 và `motion`∈{`system`,`reduced`}. Ba ca tách riêng: getter/`getItem` lỗi → `read-failed`; hỏng → `invalid`; `setItem` lỗi → `false`. Đọc không sửa/xoá. `resolveMotionPreference`: có override thì dùng toàn bộ override. |
| `apps/web/src/contexts/motionPreferenceContext.ts` (mới) | Nguồn OS phản ứng (`matchMedia` change qua `useSyncExternalStore`), context, `useMotionPreference`, `useReducedMotionNow` (ngoài provider: chỉ OS). |
| `apps/web/src/contexts/MotionPreferenceProvider.tsx` (mới) | Đọc đồng bộ trong render đầu của user. Override theo `user.id` ở mức module, sống tới khi document tải lại. Effective = OS OR `reduced`. `data-motion="reduced"` trên `<html>` đặt trước paint và gỡ khi unmount. `MotionConfig` theo effective. |
| `apps/web/src/components/common/Entrance.tsx` (mới) | Entrance một lần theo reduced trực tiếp: reduced lúc mount thì không có entrance; reduced khi đang chạy thì `stop()` + `set()` trạng thái cuối, không remount; không chạy lại khi OS tắt. |
| `apps/web/src/components/settings/MotionPreferenceStatus.tsx` (mới) | Một vùng `role="status"`/polite ở đầu `main` của khu đã xác thực; ba câu đúng văn bản baseline; luôn có trong DOM, không chiếm chỗ khi rỗng. |
| `apps/web/src/pages/SettingsPage.tsx` (mới) | `fieldset`/`legend`, hai radio native, áp dụng và lưu khi `change`, câu phạm vi, dòng thông tin khi OS reduce. |
| `App.tsx` | Chỉ đổi phần tử route `/settings`. |
| `AppLayout.tsx` | Chỉ bọc nhánh authenticated bằng provider và chèn vùng trạng thái vào `main`; không đổi logic WEB-01. |
| `main.tsx` | `MotionConfig reducedMotion="user"` ở gốc, chỉ làm lớp an toàn. |
| `LoginForm.tsx`, `LoginPage.tsx`, `DashboardPage.tsx` | Entrance dùng `Entrance`. Hover/tap của nút đăng nhập bị chặn theo OS trực tiếp. `AnimatePresence` ở LoginPage bị bỏ vì form không bao giờ rời trang khi trang còn mount (không có exit nào). |
| `AnalyticsPage.tsx` | `isAnimationActive` của `Tooltip`/`Bar`/`Line` = `false` khi reduce, còn lại `'auto'`. |
| `index.css` | Rule có mục tiêu: radar, chấm Online, menu tài khoản → `animation: none` dưới `@media (prefers-reduced-motion: reduce)` và dưới `:root[data-motion='reduced']`. Không reset toàn cục. |

Không đổi: store/service/guard WEB-01, shell navigation, `useLiveTrip`/socket/marker, API, schema, backend, Flutter, Unity, dependency/lockfile, CI, cấu hình test.

### 67.2. Test

- **Unit** `apps/web/src/services/motionPreference.spec.ts` (Vitest `node`, Storage giả): 37 ca. Key, id không hợp lệ, schema v1 (15 biến thể hỏng, kể cả trường thừa U12 và `__proto__`), getter/`getItem`/`setItem`/quota, A/B, sentinel không bị đụng, writer chỉ ghi đúng hai trường, override là toàn bộ trạng thái.
- **Fixture UI** `apps/web/e2e/settings-motion.fixture.spec.ts`: 50 ca.
  - Bao phủ: ma trận OS × lựa chọn × trạng thái đăng nhập; khung hình đầu; OS đổi trên `/login` đã mount (giá trị nhập, focus, vùng chọn, hover/tap) và trong lúc entrance đang chạy; trang đã xác thực; lưu/reload/logout/A→B→A; trình duyệt khác; không đồng bộ đa tab; ba ca storage tách riêng; vùng trạng thái trên deep link Dashboard/Help/Profile; marker realtime nhiều lần; payload; reflow 5 viewport; CSS-root32; menu ở viewport thấp; resize; touch DPR2.
  - Oracle: `document.getAnimations()`, sự kiện `animationstart`, computed style lấy mẫu theo khung từ đầu trang, hình học SVG biểu đồ, nội dung `localStorage` (có sentinel), request ghi method/path/Bearer/body. Kỳ vọng ghi tay, không import từ mã sản phẩm.

Tự sửa test trong lúc làm (đều là lỗi của test, không phải sản phẩm):
1. Locator `has` của nhãn radio gắn với `main` thay vì tương đối.
2. So sánh request chặt tới số lần gọi `/auth/me`. Ở bản dev, StrictMode khởi động kiểm phiên hai lần, và request bị huỷ có khi tới fixture có khi không (hành vi WEB-01 sẵn có). Giờ chỉ so chính xác request nghiệp vụ; session check được kiểm theo dạng.
3. Bổ sung hai ca để mutation M06/M01 bị bắt chắc hơn (entrance của login theo OS khi storage có `reduced`; khung hình đầu dashboard khi OS reduce + `system`).

### 67.3. Bằng chứng (tác giả)

Chromium 149.0.7827.55 (Playwright 1.61.1), `retries=0`, 2 worker, trừ khi ghi khác. Artifact thô ngoài Git: `scratchpad/web12-evidence/`, `scratchpad/web12-native/`.

| Lượt | Kết quả |
|---|---|
| Trước khi sửa mã (cây docs-first `6f34cc9`, test mới) | Unit: file fail vì chưa có module. E2E (49 ca lúc đó): **43 fail / 6 pass**. Fail đúng lý do: chưa có nhóm radio/vùng trạng thái, hoặc chuyển động không giảm (radar/ping/menu vẫn chạy, entrance không dừng, cột biểu đồ vẫn đổi hình). 6 ca pass là đối chứng full-motion và bất biến nghiệp vụ (marker, request), đúng là phải pass ở cả hai phía. |
| Sau khi sửa | Unit 37/37. E2E cuối 50/50; ×5 = **250/250**, unexpected/flaky 0 |
| Độ nhạy: 15 lỗi cấy, mỗi lỗi một lượt, khôi phục và kiểm hash | Mọi lỗi bị bắt (số ca E2E fail; unit nếu là adapter): M01 effective bỏ OS 1 (chạy lại sau khi bổ sung test: 2); M02 key không theo user 20 + unit 25; M03 ghi lỗi về system 7; M04 hỏng đọc thành reduced 5 + unit 16; M05 đọc không `try` 4 + unit 2; M06 login đọc preference 1; M07 không gỡ `data-motion` 1; M08 fallback `??` (R12-02) 5 + unit 2; M09 entrance đang chạy không dừng (R12-01) 2; M10 hover/tap không chặn (R12-01) 1; M11 biểu đồ không nối 1; M12 CSS bỏ lựa chọn tài khoản 11; M13 thông báo chỉ ở `/settings` (R12-03) 6; M14 chấp nhận trường thừa (U12) 2 + unit 4; M15 marker ngừng cập nhật 1 |
| Full Playwright, backend thật (DB `novaway_web12_e2e`) | **275/275**, unexpected/flaky/skipped 0 (270 fixture/hook + 5 backend thật). Lượt đầu trước khi bổ sung 1 ca: 274/274 |
| Golden path backend thật với `reducedMotion: 'reduce'` (config ngoài Git, không sửa spec, một lần đăng ký như spec) | **1/1 PASS** (start → vị trí → end giống lượt thường), retries 0, chạy cách lượt full hơn 70 giây |
| Root `npm run lint` / `npm run build` / `npm run test` (thứ tự CI) | Exit 0 cả ba, trên cây cuối. Web 137/137 (100 cũ + 37 unit mới), backend 174/174. Cảnh báo chỉ là cảnh báo cũ: lint 2 Fast Refresh (`button.tsx`, `AuthContext.tsx`), build chunk-size |

### 67.4. Native (tác giả, transport HTTP tổng hợp, UI thật)

| Chế độ | Môi trường đo được | Kết quả |
|---|---|---|
| Chrome 155.0.8059.85, native zoom 200 / 400 (Preferences) | CSS 631×312/DPR2; 315×156/DPR4 | PASS: `/settings` không tràn box/glyph, không cuộn ngang. Tab tới nhóm, ArrowDown chọn "Giảm chuyển động", `:focus-visible` với outline 2px. Lưu đúng `{"version":1,"motion":"reduced"}`. Dashboard sau đó không còn radar/ping. |
| Chrome 155, cỡ chữ mặc định 32px (không phải text-only zoom) | CSS 1262×624/DPR1, h1 48px | PASS, cùng tiêu chí |
| Firefox 144.0 headless, native text-only 200% (`browser.zoom.full=false` + default zoom 200%), viewport chính xác qua WebDriver BiDi `setViewport` (geckodriver 0.37.1 có sẵn, WebSocket có sẵn của Node; không cài gì) | CSS 320×568, 390×844, 1280×720; DPR1; h1 24→48px, nhãn 16→32px | **3/3 PASS**: không tràn; nhãn ≥44px; bàn phím chọn được; `:focus-visible` outline 2px; lưu đúng; dashboard không còn radar/ping |
| Firefox 144.0, pref `ui.prefersReducedMotion` = 1 / 0 (thiết lập native của trình duyệt, **không phải OS**) | — | PASS cả hai. Với 1: `matchMedia` true, login không còn radar, `/settings` hiện dòng thông tin OS dù đang chọn "Theo hệ thống", dashboard không còn radar/ping. Với 0: login có 2 radar, dashboard có 3 animation trang trí. |

Request trong mọi probe: chỉ `GET /api/auth/me` có Bearer, không body.

### 67.5. Còn mở, NOT_RUN, quan sát

- **NOT_RUN:** OS reduce **thật của Windows** (chỉ có emulation Playwright và pref của Firefox); thiết bị thật Safari iPhone/Android Chrome, bàn phím ảo/safe area; screen reader (không bật Narrator): cách thông báo trạng thái được đọc chưa được xác minh bằng reader thật; review độc lập và CI tại head mới.
- **Quan sát ngoài phạm vi:** với cỡ chữ mặc định 32px trong Chrome, chữ viết tắt trong avatar của shell tràn sang chữ "Tài khoản" ở sidebar (shell WEB-02, WEB-12 không đổi).
- GAP-H1; F1 `ECONNRESET` (không tái hiện ở các lượt full của WEB-12, vẫn OPEN/NOT_VERIFIED); Privacy Content Gate — giữ nguyên.
- Cảnh báo build/lint: chỉ có cảnh báo cũ (2 Fast Refresh, chunk-size). Context/hook tách sang `.ts` để không thêm cảnh báo Fast Refresh.
- Hash LF-normalized (12 ký tự đầu SHA-256): `motionPreference.ts` `4749416259aa`, `motionPreferenceContext.ts` `988f185fce56`, `MotionPreferenceProvider.tsx` `8a341bf6f608`, `Entrance.tsx` `906e382334e3`, `MotionPreferenceStatus.tsx` `6d348cd4ad4f`, `SettingsPage.tsx` `70376ec9b207`, `motionPreference.spec.ts` `01b669c70028`, `settings-motion.fixture.spec.ts` `447f41f932d8` (sau khi bỏ một dòng trống thừa ở cuối file, không đổi nội dung test), `AppLayout.tsx` `be056a9cc49b`, `LoginForm.tsx` `d9188d5b4c5c`, `AnalyticsPage.tsx` `0f30bc0a27cb`, `index.css` `c2289f399b1e`.

## 68. RET-0 — đặc tả retention raw GPS: tích hợp tài liệu (2026-10-21)

Mục mới, append-only; không sửa §1–§67.

**Trạng thái:**
- Thiết kế đã qua review độc lập cho **phạm vi tài liệu**.
- Tích hợp tài liệu đang **IN PROGRESS** trong PR nhánh `docs/raw-gps-retention-spec`, chờ review PR độc lập và merge.
- **Không** phải implementation baseline, không chứng nhận retention đang chạy, không cho phép bắt đầu RET-1/2/3.
- Privacy Content Gate (WEB-11), WEB-13 và device gate không đổi. Không đụng closure WEB-12.

| Mục | Nội dung | Provenance |
|---|---|---|
| Tác giả | Claude (R22 BA/Technical Writer phối hợp Backend/Data Architect và Database QA) | — |
| Reviewer độc lập | Lead Codex, không phải tác giả. Quyết định cuối: `PASS_FOR_RET0_DOCS_PR_SCOPE`, RET0-R01…R03 CLOSED trong phạm vi re-review | File review ngoài repo `RET_0_CANDIDATE_2_RE_REVIEW.md`, SHA-256 `e8d717f20cf45eb55b74629de0c49335f24ff551c8ddeabc3e9a7397ecae9cb4`; validation `RET_0_CANDIDATE_2_VALIDATION.json` `171e08ef734e633c7177dd772ead1008e5052814492ac009bba02da33a1ea2fc` |
| Chuỗi review trước | Revision-3 → spike (`PASS_DIRECTION_CONDITIONAL_SPIKE`); RET-SPIKE-01 (`SCOPED_PASS_FOR_RET0_DRAFT`); candidate-1 (`CHANGES_REQUIRED_TARGETED`) | Hash trong `docs/retention/RETENTION_EVIDENCE_SUMMARY.md` §2 |
| Base | `origin/develop` `5fc9c91f443945fb4d2c519381a68e843c993eca`, tree `ffe5c441554704d25760c7ec8f6f051e21fd4038` | Tác giả tự kiểm `git ls-remote` |
| Bằng chứng DB | RET-SPIKE-01 run-1 do Claude chạy (PostgreSQL 16.4 local, schema thử nghiệm, DB riêng): **20 PASS / 1 FAIL** (B4a giữ FAIL; D0–D3 là 4 quan sát, không tính PASS). Lead review artifact/hash/static/model, **không** chạy lại DB | Evidence summary §3 |
| Mô hình | Chỉ [M]; không phải compliance hay benchmark | Evidence summary §4 |
| [I]/[O] | NOT_RUN | — |

**Nội dung trong repo** (nguồn sự thật):
- `docs/retention/RAW_GPS_RETENTION_SPEC.md`;
- `docs/retention/RETENTION_DECISIONS.md`;
- `docs/retention/RETENTION_ACCEPTANCE_TEST_MATRIX.md`;
- `docs/retention/RETENTION_EVIDENCE_SUMMARY.md`.

Đồng bộ ghi chú vào SRS (làm rõ FR-RETENTION-02 — câu requirement không đổi; đính chính NFR-SEC-03; ghi chú FR-SYNC, FR-WEBPRIVACY-03), DATA_MODEL (thứ tự raw → dedup; thay thế thiết kế job §4, giữ lịch sử), ARCHITECTURE, API_CONTRACT (mục PROPOSED, contract hiện hành không đổi), ACCEPTANCE_CRITERIA (AC-RETENTION-02…06), EDGE_CASES, TEST_STRATEGY và plan (dòng RET-0…RET-3).

**Ghi chú tích hợp N1–N3 của review:**
- N1: bảng thứ tự commit chỉ minh hoạ synchronous commit (spec §8.2).
- N2: X1/G5/G6 nằm ở phụ lục nghiên cứu, không dùng để chứng nhận PASS.
- N3: mô hình công bố không phải validator sản phẩm (spec §7.6).

**Còn mở và khoá step:**
- X_max (D-20) OPEN — mặc định không chứng nhận PASS; breach đã xác nhận hợp lệ vẫn FAIL.
- W/F (D-11b), T1/T2 (D-12), tên mã/field/status (D-23b), timeout kết nối ghi, index (D-26), ngân sách (D-14a), cửa sổ quan sát lại (D-14b).
- Policy chủ dự án: D-04, D-05, D-10b, D-16, D-17.
- Vận hành: D-01/02/03/09/19, D-22.

Kể cả khi PR này merge, **RET-1 chưa được bắt đầu** cho tới khi D-11b, D-12, D-23b và timeout tương ứng được chốt.

## 69. MAP-H01 — HERE web basemap direction and implementation (2026-10-30)

Append-only. The project owner explicitly requested HERE APIs and a more usable/attractive map on 30/10/2026. This authorizes the provider/UI implementation direction; it is not independent approval of this change or a release. The owner reported no HERE account or API key.

Base `origin/develop` is `50f22cb732e0bfb75255a9c7d2670015223df9c2`. An isolated `feat/here-web-map` worktree was created. No changes to the main D: checkout, backend business logic/schema, Flutter, Apple account, Railway or existing databases.

Specification was written before source: `docs/maps/HERE_MAP_INTEGRATION.md`, AC-MAPH-01…08. Keep MapLibre; replace Protomaps with HERE Raster Tile API v3 through an adapter. Add street/night/satellite modes, high-contrast marker/guidance, zoom/recenter, reduced-motion support, unavailable/error/retry states and dynamic supplier attribution. Missing key calls no HERE endpoint; no shared public demo key or hidden provider fallback. HERE copyright metadata is validated before tiles; supplier labels are escaped and selected by style, zoom and viewport.

Current implementation and local evidence are under verification. Independent review, required PR checks and live HERE service acceptance remain pending. Unit/fixture results must be recorded separately from actual HERE imagery. Account creation, persistent credentials, payment and service activation are for the owner. Local setup: `docs/maps/HERE_LOCAL_SETUP.md`.

The laptop RGB camera experiment requested in the same turn stays outside Git. Windows Camera's photo directory resolves to OneDrive, so its shutter was not used. A separate local capture path was prepared; no camera image is used to claim HERE map quality or a completed terrain mesh.

## 70. MAP-H01 — local verification and free-only account gate (2026-10-30)

Append-only update to §69. The owner subsequently registered a HERE account and required free usage only, without billing changes or usage charges. Read-only browser inspection found no apps and inconsistent subscription summary/table. The app-registration dialog offered only unlinked/default pricing with a usage-charges warning. The dialog was cancelled before app/key creation. Paid support offers were viewed but not selected. No HERE service request or account/billing mutation was made. This does not establish the account's free entitlement or spending cap.

Final local root gates: lint/build/test exit 0; web 153/153 and backend 174/174. Final full Playwright: 277 passed, retries 0, using a local backend for the existing integration cases and intercepted synthetic HERE transport for map fixtures. The evidence and preserved failures are described in `docs/maps/HERE_VERIFICATION.md`. There is no live HERE PASS, no independent approval and no native-installation claim. The ignored local HERE key remains blank. Existing main-checkout Flutter changes remain untouched.

Independent review/required checks, account-specific no-cost access and live map acceptance remain pending. MAP-H01 is not marked complete, and MAP-H02 has not started. Three additional owner-provided room photos were processed locally in a separate external R&D spike; matches and an uncalibrated exploratory sparse cloud do not establish a terrain mesh or product acceptance.

## 71. MAP-H01 — real HERE connection and explicit device lookup (2026-11-01)

Append-only continuation; §69–§70 retain their historical claims. The owner explicitly authorized project/app/key creation, suitable naming, local configuration and real execution within free usage. Project NovaWay, app NovaWay Web and one Enabled key were created. No subscription, paid add-on, billing/payment change or advanced-service activation. The real key is in ignored server-side configuration; the managed frontend contains a public placeholder only. Direct official-origin mode remains available for a separately approved deployment.

The official pricing widget data shows Raster Tile 0–30,000 monthly transactions free (public schedule, not a real-time account quota guarantee). The external local gateway initially allowed 100 outbound attempts; exact exhaustion and local 429 were recorded. The agent then selected a fixed total of 500 for continued local use, preserving 100 already used. There is no automatic reset. Failures count; unknown paths/styles/options and malformed ledger fail closed; provider directives govern bounded memory caching. Gateway checks: 7/7 with fake transport, no provider calls. Other account activity is outside this cap.

Actual HERE copyright and standard explore day/night/satellite tiles returned 200, with correct PNG/PNG/JPEG signatures. The real UI displayed all three. Live testing exposed an attribution lifecycle defect: async metadata/style changes did not update the control. The delayed-metadata test reproduced it before the fix; remounting on attribution change corrected it, including the real Maxar satellite label.

The owner additionally asked to correct inaccurate personal position. The earlier QA marker was synthetic, not device location. Specification AC-MAPH-10/11 was written before implementation: explicit one-shot browser lookup with accuracy/freshness/error handling, distinct device marker/uncertainty area and vehicle recenter label; no GPS upload/position overwrite/storage. No-trip map browsing requires explicit opening and shows no invented vehicle/speed. Native Chrome returned a fix with reported accuracy about 68 m; ground truth NOT_VERIFIED. The in-app browser timed out. No personal coordinates were persisted in evidence. No Windows privacy setting was changed. Explicit map jumps use duration 0 to avoid intermediate-region tile requests. The synthetic QA trip was ended; its history remains.

Implementation-author results: targeted map fixture 24/24; full Playwright 284/284, retries 0, two workers, installed Chrome, five existing backend integration cases. Root gates and final bundle evidence are recorded in `docs/maps/HERE_VERIFICATION.md`. Setup failure (missing managed browser) and the initial exact-text locator failure are retained separately. No independent approval, merge, native acceptance or terrain-mesh claim. MAP-H02, Privacy Content Gate, retention implementation and device gates remain separate. Main-checkout Flutter change remains untouched.

## 72. MAP-H01 — retain the map across trip end and failed retry (2026-11-01)

Append-only follow-up to the owner report. The observed UI had returned to the initial empty state after the agent ended the synthetic QA trip. `LiveMapPage` now remembers that browsing was shown during the route visit and retains the map when the trip ends; vehicle/speed are removed. No trip lifecycle/API change.

Retry previously removed/replaced the raster source and used metadata loading state to blank the source. A diagnostic using public MapLibre refreshTiles on failed raster tiles caused unhandled undefined-texture render errors in installed 5.24.0. Functional-only checks initially showed 2/2 but were insufficient; the added page-error oracle failed. That approach was rejected. Final retry retains the prior raster below one candidate, promotes it only after error-free loading, and bounds sources to two. Copyright freshness is checked; expired data does not authorize new tiles. No private library internals, package changes or removed assertions.

The two new visual/lifecycle regressions passed three repeats (6/6). Removing the retained source as a temporary mutant was caught by the canvas pixel comparison; original bytes restored. Final full Playwright: 286/286, retries 0, Chrome 156.0.8078.76, two workers. The final run used secondary QA API 3018 / web 5174 against the existing synthetic QA DB so the visible localhost:5173 preview could remain running; no new DB. Final root lint/build/test exit 0: web 166/166, backend 174/174; existing warnings only. The managed build was refreshed and its actual map observed through computer use. Key scan found zero real-key occurrences in changed source/bundle.

Evidence and provenance: `docs/maps/HERE_VERIFICATION.md`; external retry/staging/mutation/root/full logs and restored-map screenshot. §69–§71 remain unchanged. No independent approval, PR checks, merge or device/terrain certification. QA trip remains ended; no demo coordinate is claimed as personal location.


## 73. TRIP-W01 — journey entry, automatic map positioning/schedule and fixed greeting (2026-11-02)

Owner requested hands-on implementation/testing and continued work toward the full product. Specification `docs/web/WEB_TRIP_ENTRY_SPEC.md` was written before source changes, with the subsequent real-browser speech refinement documented before integrating the bundled asset. This local branch is based on MAP-H01 snapshot `8ea9352`; neither branch is implicitly independently approved or merged.

Dashboard/menu now enter Chuyến đi preparation. Registered vehicles are checked before an automatic one-shot device lookup; no vehicles lead to registration. Selection does not activate a vehicle. Device position remains separate from trip GPS, with accuracy/freshness/denied/timeout handling and manual retry. Fixed Vietnam time selects road day from 06:00 inclusive to 17:30 exclusive, night otherwise; satellite is a separate content choice. Previous raster is retained beneath the replacement so a failed change/retry does not remove the map. No real-key exposure or budget increase.

Static backend review confirms the AWS adapter reads liveness Status/Confidence but has no enrolled-driver comparison. Preflight therefore keeps consent unchecked initially and blocks identity/start even after consent, rather than calling mock verification to fabricate driver identity. No raw-face capture/storage, backend/schema or API-contract change. App open/close is not treated as real ignition. Proposed next dependencies (TRIP-ID00/ID01/LIFE01/SIM-IGN01) are recorded without claiming implementation or policy approval.

Actual computer use: QA login and start preparation worked; HERE rendered. IAB automatic location timed out, so no claim of a correct personal fix. A runtime copy defect was corrected: preparation now shows unavailable after map lookup failure. Native voice availability was insufficient; a fixed Vietnamese-then-English greeting was synthesized offline from public stock models and the exact requested text. Only WAV/provenance are shipped, no runtime TTS engine or paid call. The final real IAB media reached ended and displayed completion; physical loudspeaker audibility/subjective pronunciation remain unverified.

Final author-run gates: root lint/build/test exit 0, web 189/189 and backend 174/174; full Playwright 302/302, two workers, retries 0. Five existing real-backend integration cases still use the QA mock provider and do not prove real biometric identity. Preserved failures, changed test oracles, audio provenance, acceptance trace and NOT_RUN limits are in `docs/web/WEB_TRIP_ENTRY_VERIFICATION.md`. Independent review/required remote checks/merge pending. Main-checkout Flutter change remains untouched. Existing QA trip remains ended; no new database or paid service. HERE local counter checked at 217/500, no automatic reset/increase.


## 74. TRIP-LIFE00 — end existing trips and reconcile uncertainty (2026-11-02)

Owner requested continued end-to-end development. `docs/web/WEB_TRIP_END_SPEC.md` preceded code. The web can now confirm end of an existing trip even before GPS arrives. It posts once without a body, reconciles the exact trip after an uncertain response, preserves active/unknown on failure, and invalidates older polls/realtime callbacks after confirmed end. Loading/lookup failure/no trip/active without GPS are distinct. No new start/verification, GPS sender, physical ignition or schema change.

Final author gates: root lint/build/test exit 0, web202/backend174; target80/80 before adding the real deadline case; full315/315 retries0, two workers. First full314/315 failed an existing Dashboard-at-390px setup; diagnostic5/5 and full rerun315/315 passed without modifying that test. Root cause NOT_VERIFIED, preserved in `WEB_TRIP_END_VERIFICATION.md`. Actual Chrome auto lookup returned reported accuracy65m, not ground-truth certification. Actual end UI completed a synthetic QA trip, and API afterward confirmed ended plus summary. Mock setup is not driver-identity evidence. QA trip ended; no private coordinate screenshot, face capture, paid activation, new database or main-checkout mutation.

Owner separately chose persistent encrypted derived references (not RAM-only) and then a fixed 30-day expiry with early deletion. This is recorded as input for the next identity design; no biometric profile store is implemented in TRIP-LIFE00. Independent review/remote checks/merge remain pending.


## 75. ID-B01 — owner-selected encrypted derived reference lifecycle (2026-11-02)

Owner async answers explicitly selected persistent encryption and then30-day fixed expiry with early deletion. DRIVER_FACE_PROFILE_SPEC was written before source/schema. It narrowly supersedes prior result-only/all-binary wording; raw frames/video remain prohibited. Self-enrollment reauthenticates the account; it is not proof of independently vetted driver identity. Local free CPU adapter only; matching/start/proof revocation are next step dependencies. No independent approval, production/privacy closure or recognition quality claim. Implementation/test evidence will be appended after actual checks.

Implementation-author evidence: root lint/build/test exit0 web202/backend193; full329/329 retries0. New19backend unit,14browser fixture,9guarded QA DB,7actual HTTP,5real worker checks. DRIVER_FACE_PROFILE_VERIFICATION.md records provenance, initial selector failures, current synthetic QA reference and interrupted native UI verification. No actual owner face, production/liveness approval, paid call or main-checkout mutation. New borrower eligibility/request/cooldown changes are separate dependencies; this step does not claim them implemented.


## 76. GPS-W01 — foreground real device movement/speed (2026-11-02)

Owner deferred hardware and asked for real GPS/speed/map movement and terrain work. LIVE_DEVICE_GPS_SPEC precedes implementation. This step enables local foreground measurements without fabricating a trip or sending GPS before start consent/identity; it does not certify physical accuracy, background tracking, ignition or terrain mesh. Actual evidence will follow. Main checkout unchanged.

Author evidence: root lint/build/test exit0 web217/backend193; full341/341 before the final timer-generation refinement, then final target26/26 retries0.15 calculation/transport unit cases;13 final UI cases. Initial fixture-contract and cleanup-timing failures preserved in LIVE_DEVICE_GPS_VERIFICATION.md. Actual IAB timed out; no physical fix/speed PASS. iPhone11Pro USB pairing confirmed separately, no signing certificate revoked. No GPS upload, paid activation, budget reset, new DB or main-checkout change. Review/remote checks/merge and actual motion remain pending.

## 77. ID-B01F — real vehicle wrapper correction (2026-11-02)

DRIVER_FACE_PROFILE_SPEC AC-PROFILE-F01/02 preceded code. Enrollment UI and fixture previously assumed a bare array, conflicting with the actual `{vehicles:[...]}` contract. Both mount/refresh now unwrap and validate through the existing token/abort/deadline guard. Root lint/build/test exit0 web228/backend193,11 service contract tests and16 fixture cases pass. Actual IAB with API3017 confirmed enrollment prerequisites/load/refresh, then explicitly deleted the disposable public-image synthetic QA reference. No owner's face or camera was used. Screenshot/evidence outside Git; DRIVER_FACE_PROFILE_VERIFICATION.md distinguishes this from prior interrupted Chrome observation. No API/schema/backend change, new DB, paid activation, independent approval or full device test.

## 78. ID-B02 — atomic local matching/start specification (2026-11-02)

Owner requested continued software completion, hardware deferred. LOCAL_DRIVER_TRIP_START_SPEC preceded implementation; uses the selected30-day encrypted reference, local free CPU adapter, atomic consumed proof and exact-request reconciliation. Production cannot enable it; uncalibrated similarity is not liveness. Actual evidence follows after checks. No paid service or raw-face persistence. Borrower/terrain/native device gates remain separate.

Author evidence: root exit0 web228/backend219, target53/53, full344/344 retries0,12 real isolated QA DB and10 actual HTTP/local-worker sanity checks. Historical duplicate active mock QA trips made the migration precheck fail; separate exact-id authenticated end reconciliation preserved both histories before migration. No automatic data rewrite. New synthetic test trips ended and profile absent after checks. LOCAL_DRIVER_TRIP_START_VERIFICATION.md separates synthetic vector transactions, same-public-image sanity and missing physical/anti-spoof evidence. No new DB, paid provider, signing revocation, personal face or main-checkout mutation. Independent review/remote checks/merge pending.

## 79. WEB-RMF01 — baseline reduced-motion corrective dependency (2026-11-02)

TRIP-W02 implementation is stashed and unfinished, not marked passed. Its full run362/363 exposed a pre-existing mid-flight Dashboard frame failure;3/5 diagnostic, then unchanged parentc004bbe reproduced1/5 after stashing every TRIP-W02 change. MOTION_ENTRANCE_FIX_SPEC preceded source. Targeted native CSS plus layout-effect finalization is proposed to meet existing WEB-D13 without weakening test assertions or resetting global motion. Actual evidence follows.

Author actual after correction: unchanged mid-flight Login/Dashboard20/20 across10 repeats, settings-motion50/50, retries0/two workers; root exit0 web228/backend219. Only Entrance plus targeted CSS changed; no test/assertion/dependency/lockfile modification. Native OS and independent review remain pending. TRIP-W02 remains unfinished until restored and its own complete regression passes. No external merge/push/PR or main-checkout mutation.

## 80. TRIP-W02 — camera to confirmed local journey (2026-11-02)

WEB_DRIVER_TRIP_START_SPEC preceded code under the owner's software-completion request. Existing profile/ID-B02 contracts, RAM-only frames, no shared-QA personal enrollment. Exact request-id reconciliation and parent-owned greeting; actual evidence follows. No GPS publishing or production/device/terrain completion implied.

Author final gates completed November2 and verified November3: root exit0 web242/backend219; full363/363 retries0 after corrective dependency ae85d53.14 service tests,19 final fixture cases and one actual built UI/API/DB/worker/media-ended/end-summary check using a public same-image reference plus synthetic GPS/camera, traces/video/screenshots OFF. QA trip ended and public reference removed. This is not live-driver/physical-speed/anti-spoof evidence. WEB_DRIVER_TRIP_START_VERIFICATION preserves the initial362/363 failure, baseline reproduction and dedicated fix provenance. Owner now requests a private account, password change and real face enrollment; no real face enters shared QA, and private-account setup is a separate next step. No independent approval, external push/merge or main-checkout mutation.

## 81. AUTH-W01 — owner private account/password request (2026-11-03)

Owner asks for a separate account, real face enrollment and password change. ACCOUNT_PASSWORD_SPEC precedes code. Passwords are entered by the owner; real face stays outside shared QA. Add registration/change UI, expected-hash/version atomic update, HTTP/WS revocation for this local single-process backend. No automatic physical-trip end or face-reference deletion. Private environment and actual owner interaction remain separate. Evidence follows after checks.

Author final gates: root lint/build/test exit0 web252/backend245; full379/379 retries0/two workers, account/profile/login target53/53.26 added backend cases/10 client tests;9 actual guarded QA HTTP/socket/DB checks and1 actual registration/password UI→API check. New accounts/passwords are synthetic only, with no owner face/trip. Actual old sockets disconnect and old JWT/password reject; concurrent expected-version updates yield one winner. ACCOUNT_PASSWORD_VERIFICATION records initial47/53 failures and fixes, legitimate profile-link test adjustment, single-process/in-flight limits and pending private owner setup. Only auth_version migration applied to the existing QA DB; no new DB/container, paid service, private credential/face, main-checkout change or independent approval/remote merge.

## 82. ENV-OWNER01 — private local owner prerequisite (2026-11-03)

PRIVATE_LOCAL_OWNER_SPEC preceded provisioning/code. Owner requests private account/password and later real face; QA public secrets cannot be used for that. Dedicated loopback container/volume/database, non-superuser app, external CurrentUser DPAPI secrets, marker/manifest guards, local-only matching mode and unchanged HERE cap. No owner credential/account/face or vehicle is seeded, no cloud/payment or existing-data mutation. Actual evidence follows.

Author final gates: root exit0 web252/backend248, including3 private guards/config cases. Actual dedicated setup and read-only verification PASS: loopback bindings, exact marker/labels, non-superuser app, DPAPI reload, health200/anonymous401, users/faces/vehicles0 before owner interaction. Actual browser registration form prepared; no owner credential/account/face/vehicle created by agent. HERE221/500 unchanged. Initial target TypeScript stub-cast failure retained, then corrected and full suite passed. PRIVATE_LOCAL_OWNER_VERIFICATION records provenance and limits; independent review, owner input, physical motion/native/terrain/privacy gates remain pending. Main checkout unchanged; no cloud/payment/push/merge.

## 83. GPS-W02 — foreground publishing specification (2026-11-03)

TRIP_GPS_PUBLISHING_SPEC precedes code. Owner requests real GPS/speed/map movement, hardware deferred. Extends consent/confirmed local start to foreground existing realtime transport; no queue/replay or speed invention. Owner private workspace remains untouched by synthetic tests. Raw-retention, physical device, signing, terrain and privacy gates remain OPEN. Actual evidence follows after checks.

Author final gates: root lint/build/test exit0 web274/backend248; full393/393 retries0/two workers/Chrome156.22 service and14 new browser GPS cases, existing start fixture now checks watch-after-ACK, map movement assertion retained. One actual UI/socket/Postgres/broadcast/end run PASS with6 checkpoints, synthetic GPS and mock-only QA setup; trip ended, history preserved, owner workspace untouched. Initial duplicate React sibling keys and first-fix world-scale framing defects were corrected; prior failed logs retained. Actual harness session-field/origin setup errors corrected without weakening backend CORS. Final source/limits/failure provenance in TRIP_GPS_PUBLISHING_VERIFICATION. No private owner credential/face/location, physical motion, native signing, terrain or privacy certification; HERE cap unchanged, no paid/cloud/public/LAN action, push/merge or main-checkout mutation.

## 84. ID-B01Q — observed capture rejection feedback (2026-11-03)

Actual private account/vehicle registered by owner; agent selected the requested vehicle. Owner entered consent/current password, agent collected3RAM frames without screenshots/video, owner personally submitted final enrollment. Existing quality gate rejected; no profile success is asserted. DRIVER_CAPTURE_GUIDANCE_SPEC precedes a fixed reason/message allowlist with unchanged thresholds. RND-PH01 draft is stashed separately, official tools remain outside Git. Evidence follows; no private raw capture saved or QA enrollment.

Author gates: Python10 quality/release tests,14 fixed-message backend cases,2 actual pinned-worker RAM/public-image sanity checks PASS; root lint/build/test exit0 web274/backend262; affected profile/start35/35 retries0. Synthetic cleanup assertions exposed an unnecessary float32 copy; copy=False preserves numerical behavior and allows existing finally cleanup to clear that output buffer. Actual first owner enrollment stays rejected; reason UNKNOWN from old generic protocol, no template success asserted. Private API restarted with same DPAPI key/volume/account, health200; no owner data overwrite. DRIVER_CAPTURE_GUIDANCE_VERIFICATION records evidence limits. Independent review and actual owner retry remain pending.

## 85. ID-CAM01 — camera preview orientation (2026-11-05)

Owner requests correcting the reversed preview while retaining their enrolled reference. DRIVER_CAMERA_PREVIEW_SPEC precedes code. Horizontal selfie mirror with an accessible toggle affects preview CSS only; no capture transform or persistence/schema/model change. The RND-PH01 draft is preserved separately, not marked complete. Prior owner-submitted enrollment succeeded; today a read-only marker-guarded metadata check confirms one encrypted profile, expected envelope lengths and fixed30-day expiry without decryption or identifier output. Service restart preserves keys/DB. Browser/physical movement tests remain separate.

Author evidence: root lint/build/test exit0 web274/backend262;40/40 profile/start browser tests retries0, including5 new asymmetric-pixel/orientation/keyboard tests. No weakened lifecycle assertions. Backend root test emitted force-exit warning, tracked in verification rather than concealed. Private auto GPS and explicit watch timed out12s in IAB; no owner trip or private GPS write. Camera visual confirmation remains separate. No raw face recording, key/DB change or expiry extension.

Follow-up diagnostic: backend262/262 --runInBand --detectOpenHandles exited0 without open-handle report; initial parallel force-exit cause NOT_VERIFIED. Current private web deployed source5fe0684, IAB profile still registered/same expiry/camera off. No owner reenrollment or real GPS success implied.

## 86. RND-PH01 — resume RGB mesh experiment (2026-11-05)

Original preimplementation draft preserved across owner camera fixes; resumed on parentd1bf1b1. Separate official COLMAP4.2.1 experiment outside apps. Public input sparse11/11,4376 points,0.728196px; initial mesh zero vertices/faces is failed, not success despite process exit0. Separate explicit trim5 diagnostic now requires full validation. Owner3-photo input remains to run under the same sparse gate. No change to original8.x LiDAR/RTK requirement, source images or private enrollment.

Author evidence:15/15 synthetic parser/gate/cleanup/export tests; root lint/build/test exit0 web274/backend262. Frozen-source public pipeline TOOLCHAIN_PASS:11/11 views,4388 sparse points,0.728815px,74470 dense points;177349 vertices/353137 cleaned triangles after explicitly removing288 exactly degenerate faces. Initial empty output and early degenerate failures preserved, including the early non-frozen CLI provenance limitation. Final owner3-photo run INCONCLUSIVE/no sparse model;1 verified pair with69 inliers, other pairs0; dense/mesh NOT_RUN. No lowered thresholds or fabricated room. Local WebGL2 viewer inspected with CUA, final source/mesh hashes recorded in PHOTO_MESH_PIPELINE_VERIFICATION. This is offline RGB feasibility, not real-time/metric/road/device completion. No new apps/backend/mobile change in this RND commit, independent review pending.

## 87. QA-DEVICE01 — local real-device checks (2026-11-05)

Owner explicitly authorizes actual laptop location/camera checks with no people; laptop stationary. LOCAL_DEVICE_VALIDATION_SPEC precedes tooling. No coordinate persistence, paid/HERE request, OS setting change, product auth bypass or claim that stationary jitter is travel. Actual permission/provider failures remain inconclusive. Environment capture requires RAM face screens before any file write; no face enrollment. Native browser confidence barrier must not be bypassed.

Author evidence:10/10 Node/synthetic UI +5/5 Python guard/path tests; root lint/build/test exit0 web274/backend262. Actual Windows provider WiFi69m/speednull;5 queries14.083s but only1 unique timestamp, no travel or0km/h proof. IAB60s/30s comparison0 fixes/timeout3/permissionprompt; exact host provider cause unverified. Actual native DirectShow/Tkinter3 screened/visually inspected environment JPEGs640x480, camera released and window closed. Static2D displacement<0.4px is not mesh/depth. Early headless-GUI/cleanup failure and diagnostic MIME/test-await corrections preserved; combined launch/public sanity command rejected by automatic review, safer standalone launch used, public-face sanity NOT_RUN. Source/metadata provenance and remaining gates in LOCAL_DEVICE_VALIDATION_VERIFICATION. Final lab frozen run-2, no owner credential/profile/trip/GPS history, paid/HERE/OS settings or main-checkout mutation. Chrome operator setup and real physical movement remain pending, no independent approval.

## 88. QA-DEVICE01 — actual Chrome comparison after owner setup (2026-11-05)

Owner confirmed the exact lab page opened in Chrome. CUA selected its unique returned window and verified both address bar/document URL before acting; no workaround of the prior URL-confidence block. Actual 60.0062s watch returned4 valid-at-observation fixes, reported accuracy65–73m,0 meeting50m gate,0 usable native speeds,4.3203m relative jitter; permissiongranted, errors0/0/0, final age1861ms. UI completion and saved aggregate observed; watch ended and camera off. Export SHA-256724deba858171ae7a7aa2cc451007e774dc27b26ecfd99fada978fdd1fcf69ea. No coordinate/credential/face export, trip/HERE request, Windows/browser privacy setting change or physical movement. Aggregate speed filtering does not prove all raw speeds null; distinct timestamps and browser version unmeasured. Earlier pending statement is historical, IAB exact cause still unverified. Tooling source unchanged, earlier test gates apply; this commit adds evidence/plan only. Accuracy/real travel/owner mesh and independent review remain pending.

## 89. Flutter tiếp tục chuyến đã xác nhận (2026-11-11)

Đặc tả MOBILE_CONFIRMED_TRIP_SPEC có trước code. Màn hình chọn xe mở đúng chuyến đang hoạt động qua API hiện có. Mỗi lượt chia sẻ cần người dùng đồng ý, quyền định vị, trạng thái active được kiểm tra lại và socket đã xác thực. GPS dừng khi tạm dừng, mất kết nối, đổi phiên, chuyển nền hoặc xác nhận kết thúc. Lỗi khi kết thúc được đối chiếu bằng GET đúng chuyến.

Kết quả kiểm thử gồm 57/57 Flutter, analyze sạch, root lint/build/test đạt với web 274 và backend 262. Computer Use kiểm luồng Flutter chạy trên trình duyệt qua API mẫu trong RAM. Một lần tra chuyến và một lần kết thúc đã được ghi nhận. Kiểm socket loopback với server thử nghiệm ghi 0 mẫu trước xác thực và 1 mẫu đúng timestamp sau xác thực. Lệnh dựng backend QA bị xét duyệt tự động chặn theo chính sách. Kiểm thử socket với backend thật, GPS di chuyển, Android/iOS và review độc lập còn mở. Web và API riêng được khởi động lại trên loopback, bộ đếm HERE ở 225/500.

## 90. TRIP-W03 — thiết lập thiết bị và bắt đầu chuyến từng bước (2026-11-11)

Đặc tả [luồng bắt đầu chuyến trên web](web/WEB_GUIDED_JOURNEY_SPEC.md) có trước mã. Từng thẻ ưu tiên một thao tác, chỉ báo bước dùng lại được. Thiết lập vị trí, camera và lựa chọn chia sẻ được đặt trước Dashboard khi đăng nhập lần đầu. Khi trình duyệt biết quyền bị chặn hoặc chưa cấp, luồng chuyến chỉ hướng về thiết lập. Không tự đồng ý quyền hay chuyển dữ liệu ở bước kiểm thiết bị.

Sau khi chọn xe, nút xác thực mở camera trước và tự thu ba khung tạm cho API đối chiếu hiện hành; bỏ điều kiện chờ GPS khỏi thao tác xác thực. Kết quả hợp lệ cho đúng yêu cầu và xe mới mở bản đồ và phát lời chào tiếng Việt rồi tiếng Anh một lần. Sai số vị trí thực được hiển thị, thử nguồn định vị thường khi cần và không gửi dữ liệu thiếu tiêu chí. Menu di động đóng/mở có chuyển động và tôn trọng cài đặt giảm chuyển động.

Local QA: lint/build/test đạt; web 275 và backend 262. Chrome cài sẵn với API, bản đồ, camera, âm thanh và GPS giả lập: 380/380 fixture, không retry. Màn thực ở localhost kiểm bằng Computer Use: thấy thẻ chuẩn bị, menu đóng/mở và trả focus, mở được bước cấp quyền vị trí. Bản web cục bộ phục vụ HTML và bundle mới; health API riêng và tài nguyên lời chào trả HTTP 200. Không dùng mẫu khuôn mặt thật, dữ liệu vị trí thật hoặc phát loa thật trong lượt này. Thử GPS di chuyển, đối chiếu người dùng thật, thiết bị iOS/Android, E2E với backend thật và review độc lập còn mở. Kiểm thử không phát sinh request HERE.

## 91. WEB-PERM01 — Chrome thực và giữ kết quả kiểm quyền (2026-11-12)

Chrome trên máy người dùng nhận được vị trí, sai số khoảng ±72 m. Chủ dự án tự đăng nhập và cấp quyền camera; NovaWay báo mở/đóng thành công, lần kiểm lại không hiện hộp thoại quyền. Chọn camera vật lý là xác nhận của chủ dự án, không phải phép kiểm kê thiết bị độc lập. Không lưu tọa độ hay ảnh khuôn mặt. Chia sẻ vẫn là lựa chọn riêng; không tự bật.

Phát hiện và sửa thông báo hoàn tất bị ghi đè khi trang bị ẩn. Trước sửa 4/7 fixture lỗi đúng lý do, sau sửa 60/60 fixture liên quan đạt, không retry. Lint/build/test đạt, web 275/backend 262. Bản sửa đã được đưa lên gateway cục bộ. Kiểm giao diện sau cập nhật bị công cụ dừng vì không xác định chắc URL Chrome; không coi đó là kiểm chứng giao diện cuối. Sai số GPS chưa đạt ngưỡng gửi 50 m; tốc độ di chuyển và nhận diện thật trong chuyến còn chưa kiểm. Không push/merge, không đổi API/schema hoặc Flutter.

## 92. MAP-W02 — HERE gateway và bản đồ chuyến toàn vùng (2026-11-12)

Đặc tả WEB_IMMERSIVE_TRIP_MAP có trước mã, dựa trên ảnh và phác thảo của chủ dự án. Tái hiện gateway trả 400 cho mã giữ chỗ cũ; đúng mã công khai nhận metadata và tile 200. Parser sản phẩm đọc được metadata thật. Chọn mã gateway trong hàm tạo URL, không đổi key/account/allowlist hoặc trần 500.

Canvas phủ viewport, sidebar chuyển drawer trên route Chuyến đi, tốc độ bên trái dưới và nút kết thúc ở giữa dưới. Chi tiết chuyển sang thẻ mở theo yêu cầu; component GPS vẫn được mount. Không đổi API kết thúc, xác nhận hoặc đối chiếu yêu cầu không rõ. Fixture đo cả vùng chạm, không chồng hai HUD, giữ canvas, focus/Escape và không tự ghi chuyến.

Gate cuối: lint/build/test đạt (web 278/backend 262), 391/391 fixture với Chrome, bốn worker, không retry. Đã chạy kiểm resize container và chữ gấp đôi, sửa giới hạn chiều cao main và kích thước HUD. Các lượt phát triển hoặc bị ngắt không được dùng làm gate. Bản web cục bộ đã được nạp, có bản dist cũ để hoàn nguyên. Bằng chứng và giới hạn ở WEB_IMMERSIVE_TRIP_MAP_VERIFICATION. Giao diện Chrome trực tiếp kiểm riêng sau đóng gói; không tuyên bố GPS di chuyển, nhận diện thật hoặc device gate đạt. Không push/PR/merge, không sửa backend, schema hoặc Flutter.

## 93. ACCOUNT-VEH00 — ứng viên hồ sơ và quan hệ sử dụng xe (2026-11-12)

Chủ dự án yêu cầu bổ sung hồ sơ như thông tin căn cước, xe chính chủ/mượn/thuê và chụp hợp đồng thuê. ACCOUNT_VEHICLE_RELATIONSHIP_DESIGN là ứng viên, chưa phê duyệt và chưa triển khai. Khảo sát tại d7dfaa5 chỉ đọc mã/tài liệu: users chưa có trường hồ sơ; tài khoản tạo xe chưa được kiểm tra sở hữu pháp lý; grant hiện tại có hiệu lực ngay; chưa request/cooldown/rental. Luồng local match/start và enrollment vẫn yêu cầu xe riêng, nên badge borrower không đủ để mở chuyến.

Không đồng nhất tự khai, đối chiếu mẫu mặt tự đăng ký, duyệt nội bộ và xác minh qua nguồn chính thức. Không lưu ảnh căn cước có chân dung, không tự tạo quyền API nhà nước hoặc dịch vụ có phí. Tách quan hệ xe khỏi active; hai chiều đề nghị cần bên còn lại đồng ý; thuê cần tài liệu đúng phiên bản, ACL và policy giữ/xóa. Cooldown 24h là yêu cầu đã được chủ dự án nêu trước, chưa có trong implementation. Các lựa chọn mới vẫn PROPOSED.

Đã hỏi chủ dự án hai quyết định: AV-D04 (duyệt nội bộ có nhãn riêng hay chờ nguồn chính thức), AV-D08 (thời hạn và xóa hợp đồng). Chưa có câu trả lời trong lúc soạn; người duyệt nội bộ và policy hồ sơ cũng còn OPEN. Các ghi chú tích hợp ở tám tài liệu không thay contract/schema hoặc AC hiện hành. Mọi actual AC-AV-01…14 là NOT_RUN. Kiểm source/đường dẫn/tài liệu không phải kiểm chứng căn cước, hợp đồng hoặc production privacy. Không thao tác DB, camera, giấy tờ thật, cloud, HERE, commit/push/PR/merge trong bước này.

Cập nhật cùng lượt sau câu trả lời của chủ dự án: AV-D04 đã chọn duyệt trong NovaWay với nhãn “Đã duyệt nội bộ”, xác minh Bộ Công an để sau. Thời hạn thuê/điều kiện chấm dứt do hai bên thỏa thuận; không dùng thu hồi mượn để chấm dứt thuê. Chủ dự án bác 90 ngày lưu ảnh, yêu cầu bổ sung biên bản, ảnh tình trạng, số km/nhiên liệu, video và chứng từ thanh toán. AV-D08 vẫn chưa có thời hạn lưu trên app; không suy thành 3 năm hay vĩnh viễn. Spec cập nhật AC-AV-01…17, mọi test mới NOT_RUN. Tra nguồn chính thức xác nhận Điều 474 là thời hạn thuê, Điều 428 về đơn phương chấm dứt và Điều 429 có mốc biết/phải biết bị xâm phạm; quy định vận tải hành khách theo hợp đồng không được tự áp cho mọi thuê xe. Video/PDF/cloud và cơ chế portrait vẫn là dependency, chưa mở thu dữ liệu.

Docs QA cuối đạt; bản xem trước độc lập ngoài Git kiểm ba màn/bốn chiều rộng, không tràn ngang, không request HTTP(S) hoặc page error. ACCOUNT_VEHICLE_RELATIONSHIP_DESIGN_VERIFICATION ghi rõ đây là kiểm bản thiết kế, không phải nghiệm thu app/API/DB. Lint/test/build sản phẩm mới không chạy trong bước tài liệu; không mượn PASS của bước cũ. Bản xem trước chỉ dùng dữ liệu tổng hợp và không có chức năng lưu/upload thật. Lịch sử §1–§92 giữ nguyên nội dung, branch tài liệu chưa commit hoặc push.

## 94. ACCOUNT-P01 — triển khai hồ sơ tự khai có mã hóa (2026-11-12)

Sau bản xem trước và lời đề nghị làm hồ sơ trước, chủ dự án trả lời “hãy triển khai”, sau đó yêu cầu tiếp tục. ACCOUNT_PERSONAL_PROFILE_SPEC có trước mã trong commit6be0952; đây là phê duyệt phạm vi hồ sơ, không chốt thay policy hợp đồng hoặc tự cấp reviewer role. API riêng và schema account_profiles, AES-GCM với HKDF domain riêng, no-store, advisory lock và revision tombstone; UI ba bước với consent riêng, che số giấy tờ, giữ bản nháp trong RAM và đối chiếu kết quả ghi chưa rõ. Chỉ self_declared; không upload ảnh hoặc tự xác minh căn cước/chủ xe.

Root lint/build/test đạt, web278/backend297;35 unit mới.38 fixture mục tiêu và410 full fixture cuối đạt, không retry. PostgreSQL16.4/Nest HTTP15/15; lượt browser nối API/DB thật16/16 gồm15 ca và flow UI cuối, dữ liệu tổng hợp; hai DB QA có manifest/marker được dọn đúng phạm vi. Các lượt lỗi công cụ/selector/env đã được ghi riêng trong ACCOUNT_PERSONAL_PROFILE_VERIFICATION, không tính PASS hoặc thay oracle để che lỗi.

Đã áp đúng migration additive vào runtime owner có marker và cấp quyền bảng mới cho app. Trước/sau giữ số lượng một tài khoản, một xe, một mẫu face và ba trip; hash secret DPAPI không đổi; không tạo hồ sơ thay chủ dự án. Bundle mới có backup, API health200, profile anonymous401/no-store, trang web200. Khôi phục lock gateway chỉ khi PID cũ đã chết; sửa launcher local ngoài Git cho hai loopback và public document navigation, vẫn chặn HERE/budget khác nguồn;321/500 giữ nguyên khi kiểm. Không phí/cloud/gói dịch vụ mới.

Chrome trực tiếp chưa xác nhận UI cuối: người dùng nhấn Escape vật lý dừng Computer Use; không thao tác Chrome thêm. Flow UI/API thật đã PASS ở headless QA là nguồn riêng, không dùng thay kiểm tài khoản thật. Chưa review độc lập/CI/push/PR/merge; không bắt đầu VEH-OWN/SHARE/RENT, không đóng privacy/device gate.

## 95. ACCOUNT-PUI01 — calendar và các lối tắt tài khoản (2026-11-12)

Chủ dự án yêu cầu bảo vệ thông tin vừa nhập, dùng lịch chọn ngày và bỏ các link gạch chân trông như nút chưa hoàn thiện; sau đó chỉ ra Về hồ sơ cá nhân còn sót. Spec §7 có trước mã. Calendar Dialog tiếng Việt dùng date-only helpers và primitive đã có; không đổi API date hoặc validation. Card Nhận diện/Đổi mật khẩu và AccountNavigationLink đồng bộ các lối tắt trong flow tài khoản; giữ href, onClick/auth và camera. Không dependency/backend/schema/policy mới.

Author QA: root lint/build/test exit0 web283/backend297. Calendar helpers5 ca; target45/45, full429/429 retries0 trước bổ sung links phụ; target98/98 sau bổ sung, gồm login/credentials/driver/profile; built-app Chrome tổng hợp xác nhận back link không gạch chân, border1px, cao46px, có icon và về đúng route. Các lỗi popover, enlarged text, oracle regex/copy, navigation landmark và cấu hình build HERE được giữ/đính chính trong ACCOUNT_PROFILE_UI_VERIFICATION; không đổi test menu cũ hoặc nới guard HERE để che lỗi.

Chủ dự án tự lưu hồ sơ. Kiểm native trước reload chỉ xuất boolean saved-state; kiểm DB read-only chỉ envelope/schema, không giải mã hay xuất giá trị cá nhân. Final Computer Use bị URL-confidence guard dừng, input đã dừng ngay; built-headless QA không được gọi thay kiểm native đó. Bundle local sau follow-up đã nạp, backup bundle trước còn nguyên; API/DB/khóa/mẫu mặt không đổi, HERE321/500 không tăng. Không tự lưu hoặc đổi mật khẩu trong tài khoản thật. REVIEW_NOTES §1–§94 giữ nguyên; review độc lập/remote CI/device vẫn pending, không push/merge hoặc mở phạm vi xe mượn/thuê.

## 96. VEH-UX01 — kiểm lại hồ sơ và thiết kế Phương tiện/Thuê xe (2026-11-13)

Chủ dự án chấp nhận UI hồ sơ, yêu cầu kiểm lại đầy đủ rồi tiếp tục thiết kế phương tiện và thuê xe. Sản phẩm tại 2c48829 không đổi source trong branch docs/vehicle-rental-ux. Root lint/build/test mới exit 0, web 283/backend 297; full Chrome fixture/hook 429/429, retries 0/bốn worker. PostgreSQL/Nest HTTP + Chrome nối API thật 16/16 trên DB QA tổng hợp mới, có manifest/marker; flow dùng cả bốn lịch và đối chiếu ISO date sau reload. DB QA được dọn sau kiểm marker, không ghi hoặc giải mã hồ sơ chủ tài khoản. ACCOUNT_PROFILE_UI_VERIFICATION ghi nguồn riêng của lần kiểm lại, không gọi author QA là review độc lập hoặc CI.

Quyết định chủ dự án ngày 13/11: giữ bộ hợp đồng/chứng từ thêm 3 năm sau kết thúc thuê và hoàn tất trả xe; cả chủ xe và người thuê Read & Export chỉ đọc. Hai bên không sửa/xóa/thay bytes của phiên bản được duyệt/đã đóng. Duyệt nội bộ bởi Admin/Compliance độc lập với người gửi/các bên; UI chung chỉ ghi Đã duyệt nội bộ, audit được kiểm soát có actor/thời điểm/IP. AV-D08/09 và AC-AV-18…21 cập nhật theo quyết định; không tự cấp role thật. Căn cứ và phần dữ liệu được giữ sau đóng tài khoản, cách tiếp cận bản lưu, audit/IP retention và mốc kỹ thuật expiry vẫn cần baseline. Không kéo dài mẫu khuôn mặt 30 ngày hoặc policy GPS theo hợp đồng.

VEHICLE_RENTAL_UX_SPEC là ứng viên, không phải contract/schema đã duyệt. Bản tương tác ngoài Git có ba góc nhìn mẫu: chủ xe, người sử dụng, reviewer; card/bubble, đề nghị hai chiều, phiên bản, chấm dứt khác bàn giao, bản lưu đã che và readonly. 18/18 kiểm prototype PASS, bốn chiều rộng và chữ gấp đôi, không request ngoài/page error/storage/capture thật. Lỗi bất đồng một bên có thể xóa của bên kia và ghi đè quyền đang hiệu lực đã sửa trong bản mẫu; kiểm hồi quy đạt. Timer cooldown, export và expiry chỉ minh họa, không chứng minh server ACL hoặc cleanup. Artifact/hashes và các lượt lỗi được phân biệt trong VEHICLE_RENTAL_UX_VERIFICATION.

Khởi động lại đúng dịch vụ local có sẵn sau khi Docker chưa chạy; gateway chỉ phục hồi lock đã xác minh PID cũ chết, không reset ledger. HERE vẫn 321/500 trong kiểm cuối trước thao tác Chrome; không tăng trần, không cloud/phí hoặc tài liệu thật mới. Nghiệp vụ sở hữu/mượn/thuê mới, integration chuyến, file storage và device/privacy gate chưa đạt; API/DB/storage mới NOT_RUN. Chưa push/PR/merge; REVIEW_NOTES đến hết §95 giữ nguyên bytes.

## 97. VEH-UX01 — Computer Use và lựa chọn phương tiện trong bản mẫu (2026-11-13)

Chủ dự án yêu cầu tiếp tục Computer Use. Chrome có URL NovaWay xác định mở được bản xem trước local, zoom 100%. Đã thao tác wizard bốn bước, gate tài liệu/consent, người gửi không tự chấp thuận và bên còn lại đồng ý đúng phiên bản; kiểm ba góc nhìn mẫu, reviewer bị khóa tự duyệt. Escape đóng bubble và focus hiển thị lại ở nút mở. Đây là prototype RAM, không tạo hợp đồng/role hay lưu tài liệu thật.

Native tìm thấy badge Đang chọn kế thừa sai giữa chủ xe và người thuê chưa đủ quyền. Test bổ sung fail trên HTML trước sửa. Bản mẫu đã tách lựa chọn theo actor, kiểm đủ quyền khi chọn/hiển thị và bỏ lựa chọn mất hiệu lực; role khác không ghi đè lựa chọn cũ. Harness cuối 19/19 PASS, không request ngoài/page error; native xác nhận lại lựa chọn và quay về chủ xe vẫn giữ lựa chọn riêng. Báo cáo trước/sau và hash mới ở VEHICLE_RENTAL_UX_VERIFICATION §6; lịch sử 18 ca và hash cũ giữ làm provenance.

Source sản phẩm, API/schema, DB tài khoản riêng và HERE không đổi trong lượt này; không gọi root gate cũ là mới chạy lại. Chưa triển khai nghiệp vụ xe mượn/thuê thật, chưa đóng privacy/device gate hoặc push/merge. REVIEW_NOTES đến hết §96 giữ nguyên bytes.

## 98. VEH-UX02 — danh bạ, QR, lịch và ký xác nhận hai bên (2026-11-13)

Chủ dự án phản hồi bốn màn prototype: cần chọn bạn đã kết nối hoặc QR riêng tài khoản; lịch chọn ngày; thông báo chuẩn bị hợp đồng trước cả mượn/thuê, Hủy; ký xác nhận riêng. Sau câu hỏi làm rõ, chủ dự án chọn bắt đầu không trong quá khứ, cho bắt đầu/trả tương lai. Sau đó làm rõ danh bạ NovaWay tìm nhau bằng email hoặc số điện thoại đăng ký rồi kết bạn hai chiều, không tích hợp danh bạ thiết bị. VEHICLE_PARTNER_CONSENT_UX_SPEC ghi trước bản mẫu; AC-AV-22…27 và precedence được bổ sung, không tự đổi API/schema.

Bản mẫu ngoài Git có exact lookup email/số mẫu, lời mời/chấp nhận/từ chối/chặn, QR tạo/đọc local, đối tác chưa kết bạn qua QR, lịch tiếng Việt/date-only, preflight cả bốn entry point, rút pending khác kết thúc active. Tên Chưa chốt ngày trả cần điều khoản báo trước/trả xe rõ. Mỗi bên vẽ nét ký hoặc nhập tên và xác nhận riêng; version/đối tác/ngày/tài liệu thay đổi cần ký lại. QR và chữ ký client không là auth, chứng thực chữ ký số hoặc quyền dùng xe. Đã ký lịch tương lai khác đã đến ngày đủ quyền chọn xe.

Author browser QA cuối 35/35, không external HTTP(S) request/page error/browser persistence. Hai lượt 34/34 trước guard camera generation giữ riêng. Camera dùng MediaStream chứa QR tổng hợp: phát hiện stream của lần mở cũ có thể sống lại; targeted trước sửa FAIL, sau sửa 1/1 PASS và full 35/35. Không camera vật lý hoặc chữ ký/hợp đồng thật. Các lỗi locator phát triển, reflow chữ gấp đôi và rút gọn phần kiểm tra trước ký ghi trong VEHICLE_PARTNER_CONSENT_UX_VERIFICATION. QR assets pin version, kiểm integrity và giữ license ngoài Git; không dependency/lockfile sản phẩm mới.

Root/app/backend/DB integration/device/review độc lập chưa chạy cho nghiệp vụ mới. Policy lưu chữ ký/biên bản mượn, nguồn phone xác minh/discoverability, registry/rate limit/rotation, server authority/concurrency và kho/redaction vẫn cần baseline riêng. Giữ 3 năm cho hồ sơ thuê theo quyết định cũ; không kéo dài face/GPS hoặc coi chữ ký client là nghĩa vụ pháp lý đã đáp ứng. Repo chỉ docs, không sửa runtime riêng/HERE/gói phí/Flutter, không push/merge. REVIEW_NOTES đến hết §97 giữ nguyên bytes.

## 99. VEH-UX02 — Computer Use và sửa lỗi bản nháp/hồ sơ (2026-11-14)

Chủ dự án yêu cầu tiếp tục Computer Use, sau đó mở sẵn Chrome. Kiểm trong trình duyệt ứng dụng: kết bạn hai chiều, QR chọn đúng đối tác, lịch/tài liệu và từng bên ký độc lập; hồ sơ đạt 2/2. Native Chrome kiểm exact email và QR mẫu, chưa kiểm đầy đủ lịch/ký do input bị ngắt khi cửa sổ nhận thao tác khác. Không thay kiểm native bằng kết quả headless; bằng chứng ở VEHICLE_PARTNER_CONSENT_UX_VERIFICATION §7.

Spec bổ sung trước sửa prototype: bản nháp qua ngày mới phải được báo rõ, về Thời gian, giữ tài liệu và ký nháp lại; cả trước/sau hash cần kiểm ngày. Targeted trước sửa FAIL, sau sửa PASS. Computer Use còn phát hiện đối tác hiện Tài khoản không khả dụng ở hồ sơ đã ký; sửa theo bên đang xem, có targeted FAIL trước/PASS sau. Thu gọn hồ sơ/nhãn che, tách dòng tên và trạng thái danh bạ.

Chrome headless bản mẫu tổng hợp trên bytes cuối 38/38 PASS, không retry, 0 external HTTP(S)/page error/browser persistence. Đây là author UI QA, không phải API/DB hoặc review độc lập. Không dữ liệu/tài liệu/nét ký thật, không camera vật lý, không phát sinh HERE/gói phí. Repo chỉ ba tài liệu follow-up; source sản phẩm tại 2c48829 không đổi. Các gate server, privacy, storage và thiết bị vẫn mở. REVIEW_NOTES tới hết §98 giữ nguyên bytes; chỉ nối §99. Không push/PR/merge.

## 100. VEH-UX03 — giới thiệu xe trước đề nghị mượn/thuê (2026-11-14)

Chủ dự án chỉ ra người mượn không thể tự biết xe của người khác và chấp thuận ba đường: chủ gửi lời mời, QR phương tiện, liên kết/mã giới thiệu. VEHICLE_DISCOVERY_UX_SPEC được viết trước prototype; AC-AV-28…35. Bỏ xe gắn sẵn và seed quyền mượn mặc định; friendship/history không tự mở xe. QR tài khoản khác QR xe; chủ được khóa theo xe. Đề nghị/Đang mượn-thuê/Lịch sử phân nhóm; chỉ xe đủ quyền trong kỳ hạn vào Phương tiện.

Chủ bật giới thiệu mặc định tắt, mã tổng hợp 24 giờ có đổi/thu hồi; giá trị minh họa chưa thành TTL production. Chỉ metadata mã xe tổng hợp lưu key fixture riêng cho link đa tab cùng browser/profile/origin; chữ ký/tài liệu/thỏa thuận RAM, không dữ liệu thật. Kiểm nguồn preview/start/send và sau hash; thu hồi mã không tự xóa proposal/hợp đồng cũ; pending trùng bị chặn. Server registry/auth/ACL/concurrency vẫn NOT_RUN.

Base targeted FAIL đúng vì người mượn mới thấy 2 xe. Author QA cuối Chrome headless: 28/28 discovery và 38/38 regression, không retry, external HTTP(S)/page error 0. Giữ riêng các lỗi harness Close/hidden locator/context.newPage; không bỏ assertion. Regression đổi các giả định visibility/tab/seed/storage đã bị requirement mới thay, giữ ký/lịch/trả xe/cooldown/camera lifecycle. Root lint/build/test exit0, web283/backend297; chỉ warning Fast Refresh/chunk-size cũ. Không dùng root gate chứng minh API mới chưa triển khai.

Computer Use trong trình duyệt ứng dụng xác minh màn trống, bật chia sẻ, link mở tab mới, QR mẫu decode, chủ cố định, 1/2 ký chưa hiện xe và 2/2 ký chuyển tab hiệu lực. Có ảnh tổng hợp; không gọi native Chrome/camera vật lý. Gộp màn trống tránh lặp panel/CTA thấp. Bằng chứng và hash trong VEHICLE_DISCOVERY_UX_VERIFICATION. Iteration-2 giữ nguyên; iteration-3 ngoài Git ở loopback5200. Repo chỉ docs; không HERE/gói phí, DB tài khoản thật, mẫu mặt, Flutter, push/PR/merge. REVIEW_NOTES tới hết §99 giữ nguyên bytes, chỉ nối §100.

## 101. VEH-CON01 — kết nối tài khoản ở backend (2026-11-14)

Chủ dự án yêu cầu triển khai prototype vào dự án; VEHICLE_ACCESS_IMPLEMENTATION_SPEC viết trước code và chia bốn bước. Xác nhận mới: biên bản/chữ ký mượn miễn phí giữ cùng policy thuê 3 năm sau kết thúc và trả xe; đây là policy sản phẩm. QR tài khoản ngẫu nhiên, tên công khai riêng, exact email lookup có discoverability, lời mời recipient-only và block ở PostgreSQL. Không dùng private profile phone làm số đã xác minh; phone lookup chưa hỗ trợ. Default feature tắt, production không cho bật.

Author QA dùng database QA mới trên loopback5433, có manifest/marker trước ghi; 8/8 nhóm integration PostgreSQL + Nest HTTP thật PASS. JWT, no-store, tìm exact/ẩn email/QR, lời mời đảo chiều không tự accept, người gửi/người ngoài không được reply, DTO cấm actor giả và block/unblock đều kiểm. Database tổng hợp giữ để review, không đụng dữ liệu riêng5434 hoặc dev. Root lint/test/build exit0: web283, backend300; hai cảnh báo Fast Refresh và chunk-size có sẵn. Không xem các kiểm này là review độc lập hoặc acceptance của ba bước sau. Chưa UI thật mới, chưa push/merge; REVIEW_NOTES §1–100 giữ nguyên.

## 102. VEH-DISC01 — registry giới thiệu xe và receipt server (2026-11-14)

QR xe có namespace riêng và entropy 192 bit, token chỉ trả lúc tạo/đổi, database giữ SHA256. Owner-only tạo/list/đổi/thu hồi; preview chỉ thông tin tối thiểu đã che và card công khai. Receipt gắn JWT subject, mã, owner/xe và thời hạn; kiểm lại sau khóa row xe. Hết hạn đúng biên, block, owner/self, mã khác namespace/đã thu hồi đều bị từ chối. Thu hồi không tự xóa proposal hay trip.

Author SQL/API QA trên DB mới có marker: 18/18 nhóm PASS gồm 8 nhóm connections và 10 nhóm discovery; hai request rotate đồng thời tuần tự hóa chỉ còn mã cuối hiệu lực. Root lint/test/build exit0, web283/backend303, warning cũ. Mỗi lượt test giữ DB tổng hợp riêng để review, không đụng DB riêng5434/main checkout. Token không vào route path/query log. Chưa gọi kết quả này là kiểm thỏa thuận/signature/UI; các bước đó còn phía trước. Chưa push/merge; REVIEW_NOTES §1–101 giữ nguyên.

## 103. VEH-AGR01 — thỏa thuận, ký riêng và duyệt độc lập (2026-11-14)

Contract §4.1 bổ sung trước code. Snapshot/evidence/signature/review/audit AES256-GCM với AAD theo case/version/item; không key trong DB. Signed version không sửa bytes; đổi nội dung tạo revision mới và cần cả hai ký lại. JWT actor, reauth, server time/hash, independent reviewer allowlist + case assignment. Hai chữ ký chỉ sang review; duyệt độc lập mới tạo grant, có khóa xe và overlap DB. Không cho old grant/revoke bypass khi feature bật. Hết hạn đọc theo DB clock, cleanup theo batch có log số lượng/lỗi không PII. Hai loại quan hệ giữ 3 năm lịch sau đóng/trả xe; logical expiry không hứa physical backup/WAL. Thông báo kết thúc thuê không đơn phương revoke; trả xe đủ2 mới đóng. Mượn revoke cần lý do, cooldown24h ổn định cả request/invite, không end active trip.

Author integration cuối 33/33 nhóm PostgreSQL + compiled Nest HTTP PASS: gồm18 nhóm trước và15 nhóm mới. Dữ liệu tổng hợp, processor Python/OpenCV thật cho PNG tổng hợp không người và file hỏng; không cloud/phí. Kiểm crypto cross-case/revision, recipient ACL, stale hash, hai chữ ký, self-review, assignment, review đồng thời chỉ một grant, revoke/cooldown/mã mới, thuê chưa chốt ngày trả, dispute, readonly/TTL/purge. Portrait detector không chứng nhận phát hiện mọi ảnh; nhận diện portrait thực tế trên tập dữ liệu và giấy tờ người thật NOT_RUN; UI phải chỉ nhận bản đã che, không raw original/portrait. Full UI/start integration ở APP01 chưa chạy.

Các lượt agreements-1…3 fail do đọc sai UPDATE RETURNING ở TypeORM ([rows,count]); claim đã UPDATE nhưng detail nhận nhầm array nên404 và transaction rollback. Sửa cả reply connection và revoke introduction, bổ sung assertion response id/state/timestamp bắt buộc. Vì thế các dòng PASS cũ của hai response đó không đủ chứng minh contract response: chúng từng so undefined bằng nhau; các assertion mạnh mới đã đạt trong33 nhóm cuối. Không sửa lịch sử §101/102. Lỗi regex lint mới đã sửa bằng kiểm codepoint.

Root lint/test/build exit0 trên cây cuối: web283/backend306; warning Fast Refresh/chunk-size cũ. DB QA mới có marker/manifest, giữ để review; không dữ liệu tài khoản riêng, face thật hoặc checkout chính. Chưa independent review/push/merge/production; REVIEW_NOTES §1–102 giữ nguyên.

## 104. VEH-APP01 — UI thật, quyền xe và runtime owner (2026-11-14)

Nối vào React các trang Danh bạ & QR, Mượn & Thuê, QR/link/mã xe đúng namespace, owner invite và driver request, wizard bốn bước/preflight/lịch/tài liệu đã che, ký riêng và reviewer server. Bỏ dữ liệu mẫu/role switch/registry localStorage trong ứng dụng. Chọn xe theo account, enrollment chỉ có xe được mượn và local start ghi authorization; kiểm lại quyền sau capture trong transaction. Chặn old biometric/trip-start khi feature mới bật. Thông báo kết thúc thuê không đơn phương revoke, bản lưu readonly và các gate cũ giữ riêng.

Author QA cuối: root lint/test/build exit0 (web286/backend306, hai warning Fast Refresh và chunk-size có sẵn); SQL/API41/41 nhóm thật, chỉ FaceExtractor trong ca start dùng descriptor tổng hợp (không chứng minh nhận diện người thật), document worker pinned chạy thật với ảnh tổng hợp không người. Browser API thật10/10, supplemental5/5 (kết bạn/chọn friend/preflight cả mượn/thuê/camera late-stream/focus); không external request/page error trong10 nhóm. Hồi quy Chrome119/119, retries0, hai worker, feature cũ tắt rõ ở config riêng. Không cộng các layer thành một số test sản phẩm hoặc dùng prototype66 thay API.

Lỗi mới phát hiện/sửa: cùng document đổi hash link chưa mở preview -> effect theo router location; AccessDialog không có Trigger làm Escape mất focus -> lưu opener/restore khi đóng. Giữ các lượt fail và lỗi harness riêng: initScript about:blank SecurityError, status locator mơ hồ và fixture đã kết bạn khi retry. Chi tiết trong VEHICLE_ACCESS_IMPLEMENTATION_VERIFICATION. Computer Use native trên cửa sổ QA riêng xác nhận bubble, sai namespace bị chặn, tab hiệu lực, danh bạ/QR; bootstrap QA qua API được ghi rõ, không thao tác login/camera hay ký giấy tờ thật. Một lượt input báo window bounds changed được quan sát lại trước tiếp tục.

Runtime owner: migrate allowlist đúng3migration mới và grant app-role, fingerprint dữ liệu cũ users/vehicles/face/profile/trips giống trước/sau; key access DPAPI riêng, không thay khóa/JWT/face/profile cũ. API3019 và web5173 đã mở lại; HERE giữ gateway cap500/used321, không reset ledger, không external HERE call từ QA. Gateway startup gặp stale lock của PID đã chết; chỉ move đúng lock cũ sau xác minh, giữ ledger/counter. Không bật reviewer cho owner; case thực cần tài khoản độc lập được quản trị cấu hình. Phone lookup, portrait thật, thiết bị, cross-device/HTTPS, vận hành3năm/backup và review độc lập vẫn chưa nghiệm thu; production flag không mở. Checkout D: ở a963562 với đúng Swift thay đổi sẵn có, không bị chạm. Chưa push/PR/merge; REVIEW_NOTES §1–103 giữ nguyên.

## 105. VEH-APP02 — điều hướng wizard trong viewport thấp (2026-11-14)

Computer Use trên Chrome của chủ dự án, zoom110%, xác nhận wizard chọn đối tác làm khuất hàng nút dưới. Spec §8 viết trước sửa; footer của wizard được tách khỏi vùng cuộn, lỗi validation đi cùng hàng nút. Regression trước sửa FAIL, sau16/16 Chrome fixture PASS cho bốn hướng invite/request × borrow/rent và bốn viewport. Không đổi actor/quyền/API/storage, không tự ký hoặc gửi fixture vào tài khoản riêng.

Root lint/test/build exit0 web286/backend306; build local mới đã nạp, HERE giữ321/500. Native sau sửa vẫn pending do Reload bị công cụ chặn URL confidence; không dùng ảnh trước sửa hoặc fixture làm chứng minh đã kiểm native sau sửa. Lượt tiếp chủ dự án cho kiểm giữa hai tài khoản thật, phát hiện lỗi phản hồi đóng hồ sơ còn thiếu timestamps dù DB đã ghi; tách thành lỗi backend riêng, không sửa trong APP02. Các lỗi harness/giới hạn ghi ở verification §5; REVIEW_NOTES §1–104 giữ nguyên. Không push/merge hoặc công bố toàn bộ dự án hoàn tất.

## 106. Hai tài khoản, VEH-API02 và tiếp tục runtime (2026-11-14)

Chủ dự án chỉ định hai tài khoản và cho kiểm tương tác; mật khẩu/token không ghi file hoặc repo. Chủ xe thao tác trên Chrome, phụ dùng phiên JWT/API local riêng. Tài liệu QA tổng hợp không người, không giấy tờ thật; terms ghi rõ không giao/cấp quyền thực tế. Kết bạn, receipt, request mượn/thuê, version/evidence/reauth, stale command và readonly/ACL đã kiểm. Run đầu37 đạt,2 assertion chỉ ra response withdraw thiếu timestamps dù DB đúng; giữ lỗi gốc, tách5 giả định harness sai khỏi finding. Không lấy số lớp này cộng vào các suite cũ.

Spec §9 trước code, branch fix/vehicle-agreement-response-state. Dismiss và reviewer reject trả row UPDATE RETURNING để không dùng timestamps cũ. Regression HTTP/DB trước sửa FAIL, sau44/44 nhóm PASS, gồm3 nhóm mới đối chiếu response đầu/GET/DB/retry. Root lint/test/build exit0 web286/backend306. Không migration/quyền/key mới. Trong lúc chủ dự án yêu cầu pause, bộ chạy đang dừng đã trả44 PASS; dừng mọi thao tác tiếp cho tới khi được nhắn tiếp tục.

Resume: API3019/web5173 được mở lại với marker và khóa cũ, chỉ move lock gateway của PID đã xác minh chết, không đổi ledger.6 smoke trên tài khoản phụ sau fix PASS; receipt metadata được đọc bằng helper SQL read-only, không giả quyền hoặc sửa source/DB để qua gate. Chrome đã đăng nhập chủ xe, native110% xác nhận footer cả mượn/thuê, chọn đúng friend bằng bàn phím sau popup Chrome Legacy; Lịch sử3, pending0/active0. Không ký chủ xe hoặc duyệt hồ sơ thật. Ba record QA được giữ lại, không xóa.

Fingerprint9 bảng cũ và2 file khóa khớp trước/sau, không export dữ liệu riêng. HERE resume343/500 trước/sau giữ nguyên; mức321 ở §104/105 thuộc lượt trước. Main checkout không chạm, không cloud/phí/push/merge. Giới hạn và provenance đầy đủ ở VEHICLE_ACCESS_IMPLEMENTATION_VERIFICATION §5–6; review độc lập, quyền reviewer thật, thiết bị/GPS/camera/terrain vẫn chưa nghiệm thu. REVIEW_NOTES §1–105 giữ nguyên.

## 107. DRIVER-W03 — hướng dẫn chờ xác thực (2026-11-15)

Chủ dự án báo thông báo framework khi nhiều lần đối chiếu. Spec DRIVER_RETRY_FEEDBACK viết trước code, 429 được diễn giải tiếng Việt trong adapter nhận diện; giữ mã HTTP/rate guard, không xem 429 là khuôn mặt sai. Retry-After có giới hạn và fallback60giây; camera không mở trong thời gian chờ, không tự gửi lại. Khung RAM được giải phóng và thông báo hoàn tất không bị ghi đè khi đổi cửa sổ. Kết quả mơ hồ vẫn giữ đúng mã lệnh/GET, không tạo chuyến mới.

Root lint/test/build exit0 web294/backend306; Chrome fixture22/22 retries0 với camera/cảnh/GPS tổng hợp, không khóa tài khoản thật. Lượt trước đã dừng theo yêu cầu người dùng, root gate bị ngắt nên không được tính PASS; resume15/11 chạy lại đầy đủ. Chưa nạp runtime ở bước này, chưa push/merge. REVIEW_NOTES §1–106 giữ nguyên.

## 108. GPS-W03 — endpoint đúng và kiểm Chrome thực (2026-11-15)

Chủ dự án báo thiết bị đã cấp quyền nhưng chuyến báo lỗi máy chủ. Spec TRIP_REALTIME_RECOVERY viết trước code: HTTP local3019 nhưng cả hai client Socket.IO mặc định3000. Dùng chung cấu hình endpoint, rỗng WS override suy ra origin API; giữ HTTPS/relative/explicit override. Viewer chờ ready authenticated=true mới join/báo connected, phân biệt session rejected và ngừng retry. Chú thích nút tâm ngắm theo phương tiện, mũi tên tìm thiết bị; không đổi gate GPS50m/15s/tốc độ biết hoặc quyền thiết bị.

Root gates exit0 web303/backend306, Chrome fixture109/109 retries0; nhãn kết nối cuối được kiểm lại GPS16/16 và đủ root gates. Probe thật3000 unavailable,3019 nhận transport và chặn JWT sai. Bundle nạp qua gateway cũ, key thật không vào client; backend không restart/migrate. Lượt Reload bị URL-confidence block được ghi đúng là chưa xác nhận. User yêu cầu thử tiếp Computer Use: snapshot Chrome đã có bundle mới, mở thông tin xác nhận kết nối authenticated thật. Bật chia sẻ nhận vị trí69–70m, thiếu tốc độ nên không phát mẫu; dừng đúng, tìm vị trí mới cập nhật timestamp. Mở xác nhận kết thúc rồi Giữ chuyến đi; menu mở/Escape đóng, canvas còn toàn vùng. Không ép429 bằng khuôn mặt thật.

Fingerprint9 bảng và2 key files khớp baseline mới, giữ chuyến thứ4 đã có; HERE416/500 trước/sau. Không export tọa độ/hồ sơ/credential, không thay checkout D: hoặc ngân sách/gói phí. Đây là khắc phục kết nối và UI, không nghiệm thu tốc độ/GNSS thực địa, nhận diện người thật, terrain hay toàn dự án. Chi tiết provenance/giới hạn tại TRIP_REALTIME_RECOVERY; REVIEW_NOTES §1–107 giữ nguyên. Chưa push/PR/merge.

## 109. JRN-MINI01 — persistent surface, code gate (2026-11-15)

Spec PERSISTENT_JOURNEY_MAP trước code; một JourneyWorkspace theo phiên giữ viewer/canvas/GPS RAM qua điều hướng, responsive mini và bubble. PiP mở từ thao tác người dùng, cùng host qua document, trở về/cleanup khi đóng/ended/logout. Foreground mở rộng tới PiP do app mở còn hiển thị, ẩn cả hai vẫn pause, không tự resume; camera nhận diện không đổi. Tốc độ mini có timestamp/freshness clock theo visible surface, không gán0 hoặc giữ giá trị cũ như realtime.

Root gates exit0 web308/backend306, Chrome140/140 retries0, hai ca end/logout sau chỉnh cleanup2/2 cùng root gates. Trước có3 assertion thứ tự bàn phím và1 assertion Settings về GET cũ; sửa expectation theo requirement. ResizeObserver loop được xử lý bằng RAF resize có cleanup, không suppress lỗi; sau không tái hiện và pageerror assertions đạt. Chi tiết/provenance trong spec; không cộng chồng số suite. Chưa gọi HERE/nạp runtime và native acceptance chờ lượt chung sau NAV-W01 theo yêu cầu chủ dự án. Không push/merge hoặc tuyên bố cả hai tính năng PASS. REVIEW_NOTES §1–108 giữ nguyên.

## 110. NAV-W01 và nghiệm thu desktop JRN-MINI01 (2026-11-15)

Spec NAV trước code và link trong tài liệu nền; adapter HERE riêng, không mock fallback/đổi endpoint preview cũ. Backend JWT kiểm trip active/quyền xe trước và sau provider, mode theo motorbike/car, scooter tránh cao tốc và loại tuyến critical. Chọn địa chỉ hoặc điểm trên map, tối đa3 tuyến, geometry/hướng rẽ thật; tiến độ chiếu bảo thủ chỉ dùng mẫu tốt, off-route nhiều mẫu và tính lại bằng tay, đến đích không kết thúc trip. Route/đích ở RAM theo phiên, giữ qua menu/PiP và xóa theo vòng đời chuyến.

Giữ ledger500, thêm NAV/search20 cùng tổng, reserve trước outbound và không hoàn timeout; internal HKDF token không vào browser, server key chỉ ở gateway, strict allowlist/no redirect, không traffic/time-aware/toll/speed-limit, không autosuggest/auto retry. Đọc Base Plan thật và geocode bậc miễn phí; không thay gói hoặc thanh toán. Probe hai điểm công cộng thật xác nhận scooter3 tuyến/car2 tuyến, không lưu private origin/response.

Root gate cuối exit0 web312/backend321; Chrome151/151 retries0 sau cập nhật fixture read-only cho GET status mới và sửa lỗi clock mẫu GPS đến trước UI tick. Native ban đầu bị URL-confidence stop, không vượt chặn; người dùng resume, kiểm đúng URL và tài khoản Chrome thật. Tìm địa chỉ công cộng, HERE trả tuyến xe máy4,1km/10phút/43 bước; map toàn vùng. GPS69m nên chặn chỉ dẫn thật đúng yêu cầu. Giữ tuyến khi đổi menu, bubble mở/thu, PiP trên Paint, trả về tab đúng canvas/tuyến. Không kết thúc hoặc tạo chuyến, không đụng bản vẽ hoặc dữ liệu định danh.

API/gateway restart có marker, giữ DPAPI/DB/ledger; bundle kiểm không có key thật, backup assets/index theo thứ tự.21 bảng và2 key files trước/sau khớp; ledger451→453 probe→468 sau native, NAV4/20, không reset/tăng. Phạm vi PASS là code/desktop chọn-xem tuyến và mini/PiP; chưa nghiệm thu GPS/tốc độ/chỉ dẫn di chuyển, mobile/khóa màn hình hoặc toàn hệ thống. Chi tiết và provenance tại DESTINATION_NAVIGATION_VERIFICATION.md. REVIEW_NOTES §1–109 giữ nguyên; chưa push/merge, checkout D: không chạm.

## 111. NAV-W02 — bắt đầu định vị và kiểm loại xe (15/11/2026)

Spec GUIDANCE_ACTIVATION_AND_VOICE_SPEC trước code. Nút start trước chỉ nhìn sample có sẵn, không mở watch: nay chuyển chờ/định vị local với socket null, tái dùng watch publisher nếu đã chia sẻ, không tự bật chia sẻ. Giữ GPS50m/15s, thiếu tốc độ không thành0; pause/permission/lifecycle không bị vượt. Backend buộc transport.mode đúng từng section và loại notice vi phạm vehicle/access cả severity info. Không hứa kiểm giờ cấm/chiều rộng xe: miễn phí planning bỏ phần time-aware, có nhãn giới hạn trên UI, không bật API tính phí. Root313/325 và Chrome37/37 đạt; native chờ tích hợp voice. Không thay dữ liệu cá nhân, DB/schema/ledger, không push/merge.

## 112. NAV-W03 và xác minh tích hợp NAV-W02 (15/11/2026)

Theo spec trước code: voice Việt cục bộ qua SpeechPort, arbiter một luồng ưu tiên terrain/ngắt lời chỉ đường, chỉ tiếp tục cue mới còn đúng sau cảnh báo. Setting chỉ đường riêng, mặc định tắt, lưu boolean theo tài khoản; mute không tắt cảnh báo. GPS thiếu/cũ/ngoài tuyến, ẩn cả main/PiP, đổi route/phiên/end dừng âm đúng vòng đời. Chưa có bộ instruction tiếng Anh nên chỉ dùng local voice Việt; thiếu giọng thì giữ chữ và thông báo, không cloud TTS. Web chưa có terrain producer thật: priority được kiểm qua adapter, không nhận tích hợp cảm biến PASS.

Root gate cuối lint/test/build exit0 web323/backend325; Chrome154/154 không retry, voice unit10 nằm trong323. Native Chrome QA tách biệt với banner GPS/API tổng hợp, local TTS thực: một click start tự watch, chờ→110m→20m rẽ→90m bước kế, mute giữ chữ. Computer Use phát hiện footer start dưới vùng cuộn, đã sửa và kiểm320/390/1280. Tab owner nạp bundle mới và thử voice được nhận, preference để tắt; không giả GPS/mặt hoặc sửa hồ sơ để vượt gate. Đây không phải nghiệm thu loa hay lái xe thật.

API3019 đã restart, web5173 nạp asset mới; gateway/DB/keys giữ nguyên. Fingerprint21 bảng và2 keys khớp baseline. Ledger tổng487→500 do raster, NAV4 không đổi; không gọi geocode/routing mới, không nâng/reset500/20 hoặc thay billing/gói. Đây là trần local, không gọi là HERE tháng đã hết miễn phí. GPS laptop69m, HERE mới/chạy đường/real terrain giữ NOT_RUN. Báo cáo GUIDANCE_ACTIVATION_AND_VOICE_VERIFICATION ghi cả nguồn, lỗi trước sửa và giới hạn giờ cấm/kích thước xe. REVIEW_NOTES §1–111 giữ nguyên; checkout D: không chạm, chưa push/PR/merge.

## 113. NAV-W04 — phát âm tên và giới hạn local rõ ràng (15/11/2026)

Theo phản hồi người dùng, bổ sung spec trước code. Giọng Việt trước nhận nguyên tên tiếng Anh; nay gợi âm riêng trong SpeechPort, không đổi NovaWay trên UI/dữ liệu. Không nhận đã kiểm âm bằng tai từ onend/status. Theo mã NAV_BUDGET_EXHAUSTED, UI bỏ lời hứa chờ, giữ trạng thái/khóa request qua dialog/đổi đích; rate-limit khác không gán cap. Cho thử giọng khi chưa có tuyến hoặc hết cap, không gọi HERE.

Root324/325,lint/test/build exit0; Chrome156/156 không retry. Computer Use owner đã nạp asset mới/thử local voice, lấy mẫu69m/chọn điểm/tính tuyến nhận cap thật và khóa button, thử voice sau cap vẫn được nhận. QA riêng có banner GPS tổng hợp kiểm110m→20m→90m và mute, đã đóng. Ledger500/500,NAV4/20 trước/sau; cap giữ từ01/11 và tính cả raster/metadata, không phải500 lần chỉ đường hoặc quota tháng HERE. Không nâng/reset, không cloud TTS, không sửa billing/DB/server/gateway. Fingerprint21 bảng và2 key files khớp baseline. Chỉ web deploy; nghe thính giác/HERE mới/chạy đường giữ NOT_RUN. Báo cáo GUIDANCE_ACTIVATION_AND_VOICE_VERIFICATION §NAV-W04; REVIEW_NOTES §1–112 giữ nguyên. Không push/PR/merge, checkout D: không chạm.

## 114. MAP-LOC02 — loading định vị (15/11/2026)

Spec DEVICE_LOCATION_LOADING trước code; TripMap giữ một trạng thái lookup, báo parent cho dialog. Mũi tên đổi vòng loading và nền nhận thao tác; dialog có spinner/chữ, busy/disabled đồng bộ. Giảm chuyển động không quay; thành công/denied/fallback/deadline/external fix/cleanup hết busy. Không sửa GPS/quyền/API/schema hoặc upload.

Root lint/test/build exit0 web324/backend325, Chrome160/160 không retry; sửa3 selector strict trùng sr-only bằng scope đúng vùng hiển thị rồi chạy lại đủ160. Native sau khi user mở Usage: reload NovaWay, nhìn spinner và khóa nút khi chờ thật, nhận vị trí/nút thường trở lại; không fake owner GPS. Chi tiết/provenance trong DEVICE_LOCATION_LOADING. API/web đã bật lại với DB/keys/ledger cũ;21 bảng và2 key files khớp, HERE500/NAV4 giữ nguyên bước này. Chưa nghiệm thu chạy đường, không push/merge, checkout D: không chạm; §1–113 giữ nguyên.

## 115. NAV-BUD02 — giữ phần chỉ đường trong trần local (15/11/2026)

Sau yêu cầu sửa giới hạn, spec trước code và kiểm lại Usage/subscription qua Computer Use. Usage tháng0USD với500 giao dịch khớp ledger; bậc miễn phí scooter5.000 và car/geocode/raster30.000 được đọc lại trong gói hiện có. Policy v2 chỉ nhận fixed1000/map950/nav50, legacy500/20 không tự nâng. Migration có khóa/backup/expected counters giữ500/nav4/createdAt/keyHash; không reset theo tháng, không đổi billing hoặc service. Marker cap local tách429 upstream, UI không khóa budget vì rate limit của provider.

Root lint/test/build exit0 web324/backend331,6 ca mới v2/migration/invalid/restart/2lane/marker; frontend Chrome160 đạt ở MAP-LOC02 vẫn giữ. Native sau restart chọn địa chỉ cụ thể, GPS68m, HERE trả scooter4,1km/10phút/43 bước. Start mở toàn map và tự watch local, giữ chờ GPS tốt; không fake owner GPS/hạ gate/upload/end. NAV4→7,còn43, tổng525/1000 tại mẫu cuối, không tăng cap lần nữa.21 bảng và2 key files khớp, không push/merge, checkout D: không chạm. Geocode theo tên trường trả locality sai, đã không chọn và không xem là PASS; sửa riêng sau bước budget. Chạy đường/terrain vẫn chưa nghiệm thu. Chi tiết HERE_RESERVED_NAVIGATION_BUDGET; §1–114 giữ nguyên.

## 116. NAV-POI01 — tìm tên địa điểm và nghiệm thu UI thật (15/11/2026)

Từ lỗi tên trường ở native, spec/contract optionalat trước code; Discover context qua adapter/gateway, một click một call, cùng cap50, không auto fallback/retry. No-context nói rõ tìm địa chỉ, geocode bỏ score thấp/sai kiểu. Giữ country/position/id bounds, entrance và label tên+địa chỉ, không lưuquery/context/route. Đọc subscription Discover0–5.000USD0 trước kích hoạt; không đổi billing hoặc nâng budget thêm.

Root cuối lint/test/build exit0 web325/backend335;52Chrome liên quan đạt. Sau user tự reload vì guard URL chặn thao tác Reload, Computer Use bản thật trả4POI, thấy nhãn trùng đã sửa giữ address đầy đủ và thêm unit rồi chạy đủ root. Chọn cơ sở Gò Vấp đúng địa chỉ, HERE2 tuyến scooter4,1km/10phút và4,3km/11phút; đổi tuyến cập nhật summary không thêm request, danh sách38 bước. Start full map/watch local chờ GPS68–69m đúng gate, thử voice local được nhận/hoàn tất; không giả tiến bước hoặc âm đã nghe được bằng tai. Fingerprint21 bảng/2 key files khớp; NAV7→10/50,còn40,total535/1000 tại mẫu cuối. Không end trip/ghi hồ sơ/đụng checkout D:, không push/merge. Chạy đường/terrain/thính giác vẫn NOT_RUN. Báo cáo HERE_DESTINATION_SEARCH_VERIFICATION ghi provenance/giới hạn; §1–115 giữ nguyên.


## 117. NAV-LOC01 — dùng lại GPS chuyến đi khi tính tuyến (15/11/2026)

Chủ dự án phản ánh đã định vị lúc bắt đầu nhưng planner khóa nút sau khi mẫu cũ và bắt lấy GPS thủ công. Spec REUSE_JOURNEY_LOCATION trước code; hook chờ dùng chung map lookup/watch, dùng mẫu hợp lệ ngay, nếu cũ thì một click tự cập nhật rồi route đúng một lần. Spinner/disabled, bounded timeout, hủy close/change/hide/trip/unmount; giữ điểm trên map trong lúc cập nhật. Không đổi API/DB/gate150m30s và50m15s/chia sẻ/ledger.

Root lint/test/build exit0 web325/backend335; Chrome62/62 cuối không retry. Lượt đầu60/62 và trung gian9/10 do thao tác test clock/overlay, đính chính trong REUSE_JOURNEY_LOCATION_VERIFICATION, không bỏ gate. Native Computer Use sau owner tự reload: một bấm tính tuyến từ mẫu cũ → spinner tự định vị → HERE scooter4,1km/10phút, GPS73m; không bấm lấy GPS riêng. Asset index-DbOc6kd3 đã nạp, API/web200; native2NAV, ledger786→788/1000,NAV12→14/50; không reset cap/billing. Fingerprint21bảng/2key khớp, rawGPS0 giữ nguyên. Chạy đường vẫn NOT_RUN; không push/merge, checkout D: không chạm. §1–116 giữ nguyên.


## 118. SAF-00 — đề xuất cảnh báo1km và chỉ dẫn trực quan (16/11/2026)

Chủ dự án đưa ảnh tham khảo và yêu cầu chốt lại tính năng trước khi đưa vào danh sách triển khai. ROAD_SAFETY_GUIDANCE_PROPOSAL ghi F1–F6, thiết kế header/full-map/speed pod, sự kiện phía trước<=1km theo tuyến/chiều/xe/hiệu lực, các biển sát nhau, dữ liệu unknown, lane recommendation khác lane xe hiện tại, và tách RGB perception khỏi terrain mesh. Tham chiếu tài liệu HERE/Google chính thức16/11; chưa xác nhận entitlement/giá/coverage mới, không bật API/SDK hoặc tăng/reset cap. Backlog7bước có branch/commit/gate, scope mới chờ chủ dự án chốt; không gọi là baseline mới đã duyệt hoặc implementation PASS.

Đây chỉ là bước tài liệu theo đúng yêu cầu: không sửa apps/API/DB/runtime/key/consent, không chụp camera hoặc vận hành Chrome. Chỉ kiểm docs diff/link/table/thuật ngữ; không chạy lại root app tests cho thay đổi tài liệu và không mượn kết quả NAV-LOC01 để nghiệm thu tính năng mới. Nguyên trạng checkout D: được giữ. §1–117 không thay đổi.


## 119. SAF-01 — đối chiếu bài nghiên cứu cộng đồng/camera/định vị (16/11/2026)

Chủ dự án gửi tổng hợp Internet/AI về geofence1,2km, HMM, cộng đồng3–5 người, FCD, dead reckoning và hai pipeline nhận diện. ROAD_SAFETY_EVIDENCE_REFINEMENT ghi phần giữ/đính chính: confidence và uncertainty, không ép mọi GPS vào route, báo cáo cộng đồng cần kiểm chứng/TTL/thu hồi, không suy giới hạn từ FCD, camera không tự thay dữ liệu hiệu lực, pose/timestamp khi định vị biển, measured khác estimated, latency end-to-end theo thiết bị. Kiểm nguồn chính W3C/TomTom/Waze và nghiên cứu đa tác vụ; không nhận blanket tiêu chuẩn bắt buộc<30ms/hai mạng/30–60FPS từ bài chưa dẫn chuẩn.

Bổ sung backlog có điều kiện LOC-MM01/SAF-COM01/LOC-DR01/SAF-FCD01, giữ NAV-HUD/data pilot ưu tiên và CV riêng. Chưa coi scope mới đã duyệt, không thêm phần điều khiển xe/FCW đã nghiệm thu, không đổi HERE/fee/cap hoặc collect GPS/camera. Lượt này chỉdocs: link/table/ID/thuật ngữ/diff checks, không root/code/Chrome/road gate; các gate sản phẩm mới NOT_RUN. §1–118 giữ nguyên; checkout D: không đổi.


## 120. QA-CUR01 — checklist và audit rộng bằng Chrome (16/11/2026)

Chủ dự án yêu cầu lập list việc cần làm, khởi động lại và Computer Use kiểm từng chức năng đã làm; owner tự đăng nhập. Runtime API3019/web5173 đã lên, archive lock của PID9560 đã chết sau xác nhận không process/listener, không reset ledger. Chỉ docs/runtime restart/QA, không sửa apps hay nghiệp vụ. CURRENT_FEATURE_VERIFICATION_20261116 có C01–C18 và10mục phát triển mới NOT_IMPLEMENTED, giữ SAF-00/01 chưa tự thành baseline được duyệt.

Root lint/test/build exit0 web325/backend335. Chrome fixture rộng381/461,80lỗi,0skip/0retry; access-enabled riêng16/16. Triage73kỳ vọng/giả lập API cũ,2locator message trùng,2main/portal cần rà,2analytics bị mini cản và1hidden-camera không tái hiện khi chạy đơn1/1; không cộng rerun hoặc xóa lỗi lượt rộng. Không gọi toàn bộ regression PASS. Native sky32ghi nhận: owner login, full map/autoGPS68–76m/realtime connected, HERE2tuyến scooter/search/one-click origin refresh, PiP/return/menu/collapse, draft rental/calendar, hồ sơ đã lưu/driver mẫu còn, password form/settings/help/history. Native thấy English maneuver sentences và mini che form; profileNext cần cuộn ở110%; các điểm được đưa vào queue sửa, chưa sửa trong audit này. Final write/password/camera/face/end trip owner không thực hiện; physical movement/terrain NOT_RUN.

Fingerprint21bảng và2keys khớp trước/sau; rawGPS0,trips5,agreements3 giữ nguyên. Ledger801→854/1000,NAV14→16/50,không nâng/reset gói/cap hoặc gọi dịch vụ mới; không coi ledger local là hóa đơn. Native-result không chứa rawprofile/GPS/token/ảnh mặt. API/web200 giữ ở Dashboard với pill chuyến đang hoạt động; không push/merge, checkout D: không chạm. Các bằng chứng JSON và phạm vi tại tài liệu audit; §1–119 giữ nguyên.


## 121. SAF-PLAN01 — checklist triển khai bổ sung (16/11/2026)

Chủ dự án yêu cầu tiếp tục lập list cho hướng bản đồ/cộng đồng/camera đã thảo luận. ROAD_SAFETY_IMPLEMENTATION_CHECKLIST liên kết SAF-00/01, giữ ID cha, tách sửa lỗi QA hiện có khỏi tính năng mới. Thứ tự đề xuất: QA-LANG01 và thanh NAV-HUD01; data/cost/contract/pilot gate; matcher có mức chắc chắn, cảnh báo theo tuyến 1 km, biển/tốc độ/voice chung; làn/nhánh/cầu khi có nguồn. Giai đoạn sau là báo cáo cộng đồng có duyệt/TTL/thu hồi; CV/matching nâng cao/DR/FCD thuộc nghiên cứu riêng, phần cứng vẫn hoãn.

Checklist có đầu ra/phụ thuộc, ma trận T01–T10 và lớp bằng chứng unit, Chrome Computer Use, pilot di chuyển thật, integrity/cost. Định nghĩa measured/estimated, unknown/conflict, hiệu lực/loại xe/tầng đường được giữ; không tự đặt schema/endpoint hoặc dùng số báo cáo để xác nhận quy định. Các feature mới chưa triển khai; T01–T10 NOT_RUN. Lượt tài liệu không phải yêu cầu chạy Chrome hoặc thu camera/GPS; không thay apps/runtime/key/DB/gói/cap HERE. Branch docs/road-safety-implementation-checklist, commit docs: plan road safety implementation steps; kiểm diff, liên kết, bảng và thuật ngữ trước commit. Không mượn root/Chrome PASS từng phần ở §120 để nghiệm thu phần mới; không merge/push, checkout D: không chạm. §1–120 giữ nguyên.


## 122. QA-LANG01 — triển khai instruction Việt, gate native còn mở

Chủ dự án yêu cầu bắt đầu checklist; đặc tả HERE_VIETNAMESE_INSTRUCTIONS trước code. Routing adapter/gateway dùng exact lang=vi, kiểm section language và instruction, trả lỗi503 có kiểm soát nếu thiếu chỉ dẫn Việt; không tạo câu đi thẳng khi nguồn thiếu thao tác rẽ. Không đổi mode/GPS/budget/DB hoặc dùng cloud dịch/TTS. Root cuối lint/build đạt, web326/backend357; Chrome29/29; probe HERE công cộng một route/bốn bước vi, đúng một NAV, tổng886→887 và NAV18→19, giữ cap1000/950/50. Các lỗi test harness Response/path và lint finally đã sửa trước gate cuối; không tính các lượt fail thành PASS.

Native chưa đạt: helper replay có thể dựng tuyến nhưng thao tác bị tải lại/input và sau restart công cụ dừng vì URL-confidence; không dùng helper1/1 để nói người dùng đã kiểm hết. User báo black screen, probe bundle local thấy Unsupported HERE endpoint configuration do cấu hình build sai; fix bootstrap là prerequisite, chưa chuyển sang HUD. Giữ trạng thái QA-LANG01 implementing, lưu code theo commit đã định; không merge/push hoặc tuyên bố toàn suite regression đã xanh. Data21bảng/2keys khớp qua restart, rawGPS0; không lưu/mô tả lại mật khẩu user. §1–121 giữ nguyên.


## 123. ENV-WEB02 — sửa bootstrap và hoàn tất gate native ngôn ngữ

User báo đen /login và cho kiểm tài khoản thật. Đối chứng Chrome bắt Unsupported HERE endpoint configuration khi import trước React; agent build sai VITE_HERE_BASE_URL, không phải mật khẩu/HERE quota. Tool build-web.cjs cố định /here + API/WS loopback/placeholder, Chrome smoke trên chính dist trước nạp, không nới provider allowlist. Root lint/test/build đạt326/357, syntax/helper smoke đạt. Asset DHwLbD0z/hash tại MANAGED_LOCAL_WEB_BUILD. Login form native đã thấy sau activate đúng window; một ảnh ban đầu bị occlusion không dùng làm bằng chứng, đã reobserve ở foreground. Native owner reload/login thật, black screen hết. Test real login và11route chỉ đọc đạt13ghi nhận; block rasters riêng trong test đó, không claim mọi nút hoặc map đã đạt chỉ từ route-open.

Native owner sau đó Dashboard→map HERE→Discover một lần→route một lần,2scooter routes4,1/4,2km,38chặng Việt; voice test local speaking→ready, start full map chờ GPS70m. Không ép gate hoặc thêm mẫu giả vào account. QA-LANG01 đạt có phạm vi ngôn ngữ desktop; chạy đường/loa/terrain vẫn NOT_RUN. HERE887→924/1000,NAV19→21/50,map868→903/950; giữ cap, không bật API mới hoặc trả phí. Fingerprint21bảng/2keys khớp, rawGPS0, dữ liệu owner không reset; giữ server chạy, không merge/push. §1–122 là lịch sử trước fix, không sửa lại thành đã đạt ở thời điểm đó.

## 124. NAV-HUD01 — thanh chỉ dẫn và kiểm GPS/zoom local

Spec JOURNEY_GUIDANCE_HUD trước code; presenter dùng cùng bước/tiến độ với summary, arrow từ action/direction có cấu trúc, bước kế tiếp khi gap0–150m, không tạo dữ liệu lane/biển. Header full phía trên, voice cạnh riêng; waiting/off-route không giữ mũi tên/met cũ, arrival không tự kết thúc trip, mini/PiP dùng summary gọn. Kiểm phát hiện landscape câu dài đụng nút kết thúc do block/clamp, native110% chữ phụ khó đọc; đã sửa và kiểm lại sau chỉnh cuối.

Root lint/test/build exit0,web339/backend357; Chrome38/38 cuối,0retry; native fixture có banner kiểm110m→20m→90m, stale/voice/details/menu/mini/return và zoom110%. Không cộng helper đóng cửa sổ thành test sản phẩm hoặc xóa lịch sử35/36. Native owner một route HERE scooter với2alternatives, start header chờ76m đúng gate; finalfont kiểm QA/artifact, giữ tuyến RAM owner. GPS laptop không được ép thành5m hoặc coi đủ quyền là đủ độ chính xác; Windows chưa liệt kê thiết bị GPS/GNSS. Physical movement/biển1km/lane/terrain giữ NOT_RUN, audit rộng80lỗi chưa được sửa hết.

Web final asset UkyE-E8H/hash trong báo cáo, managed artifact smoke0errors/0external requests; API/gateway không restart. Fingerprint21bảng/2keys khớp, ledger931/1000,NAV22/50,map909/950; không nâng/reset hoặc thêm dịch vụ/billing, fixture cuối không thêm request. Không ghi ảnh mặt/raw GPS owner/credentials vào evidence, không thay checkout D:, không merge/push. §1–123 giữ nguyên.

## 125. QA-SAF02 — kiểm lại9mục và ghi phương án GPS làm sau

User yêu cầu chạy mẫu lại checklist và kiểm cả biển/giới hạn khu vực. MOBILE_GPS_TEST_LATER ghi quyết định laptop UI/điện thoại ngoài trời qua HTTPS, chưa mở mạng hoặc thu camera mới. ROAD_SAFETY_RECHECK_20261116 ghi root339/357,lint/build0; Chrome112/120,8lỗi analytics gồm6allowlist request cũ và2mini chặn thao tác. Không sửa app/test để đổi kết quả trong audit.

Native17/11 có nhãn tổng hợp kiểm timeout→resume→110m→20m→90m, voice/menu/profile/password/collapse/bubble/full giữ route; mini che card và field/button là FAIL thực. Không nhập mật khẩu. Runtime khởi động lại với ledger931/NAV22/map909 và fingerprint21bảng/2keys khớp; không thêm dịch vụ HERE. Biển1km/giới hạn hiện tại-sắp tới/khu vực/lane/cộng đồng còn chưa có trong app; Unity25–120m và mesh/devicelab không thay các feature đó. Source capability/license được ghi có giới hạn; pilot công cộng mới là ứng viên chưa khảo sát. Chủ dự án hỏi rõ feature chưa làm nên đã đính chính, không nhận số112/120 là kiểm biển báo thành công. Không merge/push, không đổi checkout D:; §1–124 giữ nguyên.

## 126. SAF-AHEAD01 — engine và preview tiếp cận biển mẫu

Contract trước code cho engine thuần/source interface/catalog gắn đúng route/điều kiện áp dụng/giới hạn current-upcoming; mode live không nhận fixture. Preview QA tách entry mặc định, không dùng HERE/camera/GPS/account thật. Root lint/test/build exit0,web370/backend357,31unit mới và12Chrome cuối; cùng12ca trên artifact5198 đạt. Native quan sát1001→1000, ba biển780/840/900, qua40 thành current40 và upcoming30, lọc chiều/tầng/xe. Sửa kéo giãn layout và caption unknown sau quan sát, kiểm lại sau chỉnh cuối; hai warning Fast Refresh QA mới được ghi rõ. ROAD_SAFETY_SAMPLE_VERIFICATION lưu giới hạn và evidence; kết quả không thay8lỗi audit hoặc nghiệm thu LiveMap/camera/voice/pilot. Ledger931/NAV22/map909 và fingerprint21bảng/2keys giữ nguyên; không merge/push hoặc đổi checkout D:. §1–125 là lịch sử trước bước này.

## 127. SAF-DATA02 — đối chiếu nguồn biển báo

User gửi ba phương án Mapillary/Overpass/Vietmap và yêu cầu tìm hiểu thêm. ROAD_SAFETY_SOURCE_EVALUATION đối chiếu nguồn chính thức17/11: Mapillary FAQ ghi miễn phí nhưng ToU/API FAQ yêu cầu đăng nhập qua web tool, quyền cache/phân phối/kết hợp và coverage pilot chưa chốt; OSM ODbL và public Overpass có giới hạn, cần cả geometry/semantics way/area và chuẩn hóa hướng mặt biển; Vietmap Route sign là maneuver, Driving Alert Off mặc định Trial, không bật vì ràng buộc free. Đề xuất giữ HERE, chỉ nhập ứng viên rồi đối chứng/duyệt qua source interface, không nhận bearing30° là đủ nhận làn hay hứa port TS nguyên bản sang Flutter. Checklist ghi gate quyền/hiệu lực/pilot/tích hợp và replay/thực địa; chưa tự đặt schema/endpoint, không gọi data API/tạo token/nâng gói hoặc đổi runtime. Docs-only kiểm diff/liên kết/thuật ngữ; không mượn test SAF-AHEAD01 để công nhận real source. §1–126 giữ nguyên.

## 128. SAF-DATA03 — nhập ứng viên, replay và source failure

User đồng ý đề xuất và yêu cầu thử/đổi cách nếu không đạt. Contract trước code cho OSM/Mapillary candidate riêng, không promote catalog, normalize units/geometry/hướng và bounds. OSM metadata edit không phải survey, observedAt=null; browser snapshot same-origin/SHA256/deadline10s, không polling. Preview thêm replay50km/h/pause/reset/hidden. Ba đường POST tới hai public hosts/transport đều timeout35s, web GET inaccessible; không có snapshot/coverage thật, đổi sang đầu vào snapshot local để tách dependency, không sang paid/token demo. Root cuối396/357,lint/build0,26unit mới/18Chrome; native user-resumed kiểm replay1001→888/pause806/reset1200/current40-30/cụm780-840-900/source-error-retry. Lượt15/17 lỗi test interception/assertion được giữ lịch sử, không coi là PASS; metadata/deadline bổ sung đã kiểm root/Chrome cuối, không nhận native đã kiểm response treo. ROAD_SAFETY_IMPORT_VERIFICATION ghi limits; ledger931/NAV22/map909 và21bảng/2keys giữ nguyên, owner5173/D: không thay, không merge/push. §1–127 giữ nguyên.

## 129. SAF-VOICE01 — lọc biển, TTS cục bộ và năm ca Computer Use

User cung cấp input/policy/câu đọc và yêu cầu native5/5 trong cùng lượt; TRAFFIC_SIGN_VOICE_CONTRACT được viết trước code. Đối chiếu phụ lục QCVN chính thức403trang/ba trang render;68mapping tường minh +P127 động,không wildcard sai biến thể. Đã ghi rõ ngoại lệ dưới15km/h chỉ giữ no-entry/matching-turn,câu user ngắn ưu tiên hơn target8–15từ,W225 không tự chứng minh trường học. Filter/cache45giây/RAM/ack tại onstart; shared arbiter thêm sign urgent/normal và callbacks,hủy/expiry/replacement;localService Vietnamese,không cloud.

Root lint/test/build exit0,web430/backend357,34unit mới;Chrome simulator6/6 cuối và3/3voice chỉ đường hồi quy,0skip/retry. Lỗi fixture/locator các lượt trước giữ trong verification. Native lượtA thao tácTC5 sau186giây nênFAIL đúng;không nới45giây. Sau pause/resume,lượtB từTC1 đếnTC5 không reset/sửa code,Microsoft An thật:TC1silent,TC2beginner,TC3xi-nhan,TC4hai câu,TC5cooldown sau một giây. Chrome báo3start/3end/0error và5/5PASS;không nhận đã đo âm học loa/micro. TRAFFIC_SIGN_VOICE_VERIFICATION ghi timestamp,câu đọc,evidence và giới hạn.

Simulator riêng5199,không thêm QA menu vào account,không HERE/data/camera/GPS. Ledger931/NAV22/map909 giữ nguyên;integrity21bảng/protectedKeys khớp,checkoutD: không thay. Chưa nối real source/LiveMap,hành trình thật/camera/coverage và các ô checklist tích hợp vẫn mở;không nâng fixture thành catalog verified. Không merge/push. §1–128 giữ nguyên.

## 130. SAF-VOICE02 — tích hợp LiveMap, nguồn và công tắc an toàn

User yêu cầu tích hợp vào dự án và kiểm hoạt động. JOURNEY_SIGN_INTEGRATION trước code;context/source interface mặc định unavailable,kiểm route/shape/xe/chiều/tầng/progress/hiệu lực trước HUD/voice,không bịa link/layer từ HERE. LiveMap thêm current/upcoming/card/danh sách;một arbiter dùng chung,công tắc an toàn độc lập nav,mode/preference user-scoped,không mã/GPS/log vào storage. Module thêm valid-context/prefix cho biển phía trước;đổi tuyến/hidden/end/hết điều kiện hủy lời,cache45giây theo chuyến giữ qua mini.

Sửa active-limit tại0m bị đọc thành phía trước và layout ngang che HUD;thêm gate QA trước giả GPS,không đưa preview vào main build. Root438/357,lint/build0 sau xử lý lượt song song thiếu tài nguyên;Chrome59/59,15integration sau guard và1artifact5173. Native tìm/chọn/tính/start,1001→1000m,current60/upcoming50,real TTS start/end/cooldown,mute/terrain/sai tầng đạt có phạm vi;không đo âm học hoặc chạy đường. Hết thời gian helper/geometry popup là vấn đề harness được ghi riêng,không tính PASS sản phẩm.

Managed build/bootstrap và nạp local asset DGLe6a6P/hash tại JOURNEY_SIGN_VERIFICATION,backup trước nạp;không QA data/private key trong bundle. Owner API/HERE được chặn hoặc fixture trong artifact smoke;fingerprint21bảng/protectedKeys vàledger931/NAV22/map909 giữ nguyên. Chưa có catalog thật/matcher được duyệt hoặc camera,main hiển thị unknown đúng;không nhận đã nghiệm thu biển ngoài đường. Không merge/push,checkoutD: giữ nguyên. §1–129 giữ lịch sử.

SIGN-01…13 — [Kho mốc và ảnh đường bộ, phạm vi pilot và điều kiện phát hành](web/SIGN_PILOT.md).

SIGN-N — [Quyền, hợp đồng và kiểm thử chia sẻ mốc thực địa](web/SIGN_PILOT.md#sign-n--chia-sẻ-quan-sát-đã-xác-minh-trên-đoạn-thí-điểm).

GPS-R — [Xác nhận tiến độ sau gián đoạn GPS, chỉ ở máy khách](web/GPS_RECOVERY.md).

SIGN-C — [Đo độ phủ biển tại trang thử nghiệm cục bộ](web/SIGN_PILOT.md#sign-c--đo-độ-phủ-tại-trang-thử-nghiệm).

NANO-Q — [Lượt thoại và trạng thái chờ Nano](web/NANO_HANDS_FREE.md#nano-q--hiển-thị-theo-lượt-nói).

NI-A, NI-W — [Nano Intelligence, lượt hỏi có đồng ý và bộ nhớ theo tài khoản](web/NANO_INTELLIGENCE.md).

SIGN-M · [Kho mốc camera theo tài khoản trên thiết bị](web/SIGN_PILOT.md#sign-m)

NANO-P · [Mèo Nano khi trò chuyện](web/NANO_INTELLIGENCE.md#nano-p)

SIGN-CL · [Đóng góp mốc camera và đối chiếu trực tuyến](web/SIGN_PILOT.md#sign-cl)

GPS-G · Xem [quy trình đánh giá khoảng trống GPS](web/GPS_RECOVERY.md). Ngắt vệt hiển thị khi dữ liệu mất tin cậy. Giữ nguyên API và dữ liệu đo, tách mô hình thử nghiệm khỏi đồng bộ.

N8 · [Phiên thoại cục bộ](web/NANO_HANDS_FREE.md). Micro tùy chọn, không lưu hoặc gửi âm thanh. Giữ API máy chủ và cơ sở dữ liệu.

SIGN-N · [Đồng thuận mốc camera và điểm uy tín, thay duyệt tay cho mốc mới](web/SIGN_PILOT.md#sign-n)

[CAM-R và SIGN-T · Theo dõi TTC và mốc giao chữ T](web/SIGN_PILOT.md#cam-r-và-sign-t)

NANO-V · [Giọng Việt, API gói âm thanh, kiểm thử và dự phòng](web/NANO_HANDS_FREE.md#nano-v).

NANO-C · [Hội thoại tiếng Việt giới hạn trong chuyến đi](web/NANO_HANDS_FREE.md#nano-c).

NANO-R · [Nhận câu hỏi đã thu và phục hồi lượt thoại](web/NANO_HANDS_FREE.md#nano-r).
