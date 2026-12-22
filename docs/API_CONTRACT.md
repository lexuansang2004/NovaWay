# NovaWay — API Contract v0.1

SAF-HERE01: POST `/api/navigation/routes` có thể trả `here_speed_limits` trong từng route. Mỗi mục gồm `from_offset` và `to_offset` là chỉ số điểm trên polyline, cùng `kmh` nguyên từ 1 đến 200. Khoảng bao gồm cạnh bắt đầu tại `from_offset` và kết thúc trước cạnh bắt đầu tại `to_offset`. Các khoảng theo thứ tự, không chồng lấp và có thể có đoạn khuyết. Khi HERE không có dữ liệu hợp lệ, trường này được lược bỏ. [Đặc tả tốc độ theo tuyến](web/HERE_ROUTE_SIGNS.md).

QA-LANG01: POST `/api/navigation/routes` giữ request/success shape; nếu không còn route dùng được vì thiếu chỉ dẫn Việt thì 503 `NAV_INSTRUCTIONS_UNAVAILABLE`, message cố định tại [spec](web/HERE_VIETNAMESE_INSTRUCTIONS.md). Không trả raw response upstream, không tự retry hoặc đổi mode.

NAV-POI01 (15/11/2026): POST `/navigation/destinations` thêm optional `at:{lat,lng}` nested finite/range, omit dùng geocode, có context dùng Discover; null/extra bị chặn. Request/response khác không đổi, không lưu dữ liệu; [spec](web/HERE_DESTINATION_SEARCH_REFINEMENT.md).

NAV-W02/NAV-W03 (15/11/2026), theo yêu cầu chủ dự án: [đặc tả activation, đúng loại xe và voice ưu tiên](web/GUIDANCE_ACTIVATION_AND_VOICE_SPEC.md) bổ sung trước code. Hai branch/gate riêng; không đổi schema, HTTP/WS hoặc nâng mức phí. Chỉ tiến bước với GPS tốt; preference voice chỉ boolean theo tài khoản, không lưu vị trí/lời đọc.

NAV-W01 local-only (15/11/2026): [contract đầy đủ](web/DESTINATION_NAVIGATION_SPEC.md#http-contract-bổ-sung) thêm GET `/api/navigation/status`, POST `/destinations` và `/routes` trong cùng prefix, JWT/no-store/validation/throttler. Shape, mode do server quyết và mã lỗi được ghi trước code ở spec; `/routes/preview` và WS không đổi.

> VEH-ACCESS, 14/11: [contract bổ sung](web/VEHICLE_ACCESS_IMPLEMENTATION_SPEC.md) quy định API JWT thật theo từng step; status/error/field ở đó ưu tiên cho route mới. /auth/me giữ nguyên; không public vehicle search, không actor/time/verified do client tự đặt. Endpoint stage chưa triển khai không được coi là available.

> **ACCOUNT-VEH00 (12/11/2026) — DESIGN CANDIDATE, NOT IMPLEMENTED.** [Ứng viên ACCOUNT-VEH00](web/ACCOUNT_VEHICLE_RELATIONSHIP_DESIGN.md) §7 chỉ đề xuất boundary API hồ sơ/yêu cầu sử dụng/tài liệu. Chưa có endpoint này hoạt động, chưa thay contract hiện hành và không cho client tự gửi kết quả verified. DTO/status/error/ACL/transaction phải chốt theo từng micro-step trước code.

> **ACCOUNT-P01:** contract GET/PUT/DELETE /api/account/profile, revision, consent, errors và no-store tại [ACCOUNT_PERSONAL_PROFILE_SPEC](web/ACCOUNT_PERSONAL_PROFILE_SPEC.md) §2–§3 được định nghĩa trước code theo lệnh triển khai của chủ dự án. Không thay /auth/me hoặc mở API người dùng khác.

> Step D0.4. Cụ thể hoá `API_REQUIREMENTS.md` (D0.2) thành contract đủ chi tiết để backend/web/mobile code theo mà không phải đoán field. Không phải OpenAPI YAML chính thức (có thể sinh ra sau từ đây ở step `1.1`), nhưng đủ rõ để dùng làm nguồn tham chiếu duy nhất (single source of truth) cho request/response.

## 0. Conventions

- Base URL: `/api` (versioning: chưa cần `/v1` ở MVP — 1 backend, chưa có breaking change cần quản lý song song; thêm version prefix nếu cần ở Post-MVP).
- Auth: `Authorization: Bearer <JWT>` cho mọi endpoint trừ `POST /api/auth/register`, `POST /api/auth/login`, `GET /health`.
- Content-Type: `application/json` cho mọi request/response có body.
- Timestamp: ISO 8601 UTC (`2026-07-18T13:00:00.000Z`).
- ID: UUID v4 dạng chuỗi.
- Lỗi: xem §8 (Error Format) — áp dụng thống nhất cho mọi endpoint.

## 1. Auth

### `POST /api/auth/register`

Request:
```json
{ "email": "driver@example.com", "password": "min-8-chars" }
```

Response `201`:
```json
{ "id": "uuid", "email": "driver@example.com", "created_at": "2026-07-18T13:00:00.000Z" }
```

Response lỗi: `409 EMAIL_ALREADY_EXISTS`.

### `POST /api/auth/login`

Request:
```json
{ "email": "driver@example.com", "password": "..." }
```

Response `200`:
```json
{ "access_token": "jwt...", "user": { "id": "uuid", "email": "driver@example.com" } }
```

Response lỗi: `401 INVALID_CREDENTIALS`.

### `GET /api/auth/me`

Response `200`:
```json
{ "id": "uuid", "email": "driver@example.com" }
```

## 2. Vehicles

### `GET /api/vehicles`

Response `200`:
```json
{ "vehicles": [ { "id": "uuid", "type": "motorbike", "license_plate": "59A-12345", "brand_model": "Honda SH", "is_active": true } ] }
```

### `POST /api/vehicles`

Request:
```json
{ "type": "motorbike", "license_plate": "59A-12345", "brand_model": "Honda SH" }
```

Response `201`: object xe vừa tạo (cùng shape ở trên).

### `PATCH /api/vehicles/:id`

Request: bất kỳ tập con field nào của vehicle (trừ `id`, `user_id`).

Response `200`: object xe đã cập nhật. Lỗi `403 NOT_VEHICLE_OWNER` nếu không thuộc user.

### `DELETE /api/vehicles/:id`

Response `204`. Lỗi `403 NOT_VEHICLE_OWNER`.

### `POST /api/vehicles/:id/activate`

Response `200`: `{ "id": "uuid", "is_active": true }`. Tự động set `is_active = false` cho xe active trước đó của cùng user (unique index ở `DATA_MODEL.md` §2.2 enforce ở DB, API chỉ cần đảm bảo transaction đúng).

## 3. Vehicle Authorization

### `POST /api/vehicles/:id/authorizations`

> Chỉ owner của `:id` gọi được.

Request:
```json
{ "borrower_email": "borrower@example.com", "expires_at": "2026-07-19T00:00:00.000Z" }
```

Response `201`:
```json
{ "id": "uuid", "vehicle_id": "uuid", "owner_id": "uuid", "borrower_id": "uuid", "granted_at": "...", "expires_at": "...", "status": "active" }
```

Lỗi:
- `403 NOT_VEHICLE_OWNER`
- `404 BORROWER_NOT_FOUND`
- `409 OVERLAPPING_AUTHORIZATION` — trùng thời gian hiệu lực với uỷ quyền khác đang active cho cùng xe
- `400 BORROWER_IS_OWNER` — không cho tự cấp cho chính mình (Edge Case §2.1)

### `GET /api/vehicles/:id/authorizations`

Response `200`: `{ "authorizations": [ {...}, ... ] }` (chỉ owner xem được).

### `DELETE /api/vehicles/:id/authorizations/:authId`

Response `200`: object uỷ quyền với `status: "revoked"`, `revoked_at` set. Không xoá cứng (giữ lịch sử — `DATA_REQUIREMENTS.md` §4).

### `GET /api/authorizations/me`

Response `200`: `{ "authorizations": [ { "vehicle": {...}, "owner_email": "...", "expires_at": "...", "status": "active" } ] }` — dùng cho UI "Chủ xe X phê duyệt, còn Y giờ" (FR-AUTHZ-04).

## 4. Biometric Verification

### `POST /api/vehicles/:id/verify/session`

R2-6 (`docs/architecture/TDR-biometric-provider-spike.md`) — must be called first. AWS Rekognition Face Liveness is session-based: the client obtains a `session_id` here, then uses AWS's own Face Liveness client SDK (Amplify UI component / RN SDK) to stream the actual liveness capture **directly to AWS**, never through this backend. Only once that capture finishes does the client call `POST /verify` below with the same `session_id`.

Request: no body.

Response `201`:
```json
{ "session_id": "..." }
```

Same permission errors as `POST /verify` below (gated identically — creating a session is a billed AWS operation for the real provider).

### `POST /api/vehicles/:id/verify`

Request:
```json
{ "session_id": "..." }
```

Response `200`:
```json
{ "verification_id": "uuid", "result": "success" }
```

hoặc

```json
{ "verification_id": "uuid", "result": "failed", "error_code": "FACE_NOT_MATCHED" }
```

`error_code` khác có thể gặp: `LIVENESS_SESSION_NOT_SUCCEEDED` (provider AWS thật — session chưa hoàn tất capture, hoặc capture thất bại/hết hạn phía AWS).

Lỗi trước khi verify (không tốn chi phí gọi provider — FR-BIOMETRIC-02):
- `403 NOT_AUTHORIZED_FOR_VEHICLE` — không phải owner, không có `vehicle_authorizations` active

**Cam kết dữ liệu:** response và toàn bộ log liên quan **không bao giờ** chứa ảnh/video khuôn mặt thô — chỉ `verification_id` và `result` (NFR-PRIVACY-03). Provider AWS thật (`AwsRekognitionBiometricProvider`) chỉ đọc `Status`/`Confidence` từ response của AWS, không bao giờ đọc/log/lưu trường `ReferenceImage`/`AuditImages` mà AWS trả kèm.

## 5. Trips

### `POST /api/trips/start`

Request:
```json
{ "vehicle_id": "uuid", "consent": true, "verification_id": "uuid" }
```

Response `201`:
```json
{ "id": "uuid", "vehicle_id": "uuid", "status": "active", "started_at": "..." }
```

Lỗi:
- `400 CONSENT_REQUIRED`
- `400 NO_ACTIVE_VEHICLE`
- `400 VERIFICATION_INVALID` — `verification_id` không tồn tại, `result != success`, hoặc đã quá ngưỡng thời gian (giá trị ngưỡng: Open Item, `API_REQUIREMENTS.md` §9 gốc)
- `409 TRIP_ALREADY_ACTIVE` — user đã có trip active khác (unique index `DATA_MODEL.md` §2.5)

### `POST /api/trips/:id/end`

Response `200`: object trip với `status: "ended"`, `ended_at` set, kèm `trip_log` tóm tắt vừa tạo.

### `GET /api/trips`

Query param tuỳ chọn: `?vehicle_id=uuid`.

Response `200`: `{ "trips": [ { "id", "vehicle_id", "status", "started_at", "ended_at", "distance_km", "duration_minutes", "mismatch_warning_count" }, ... ] }`.

`duration_minutes`/`mismatch_warning_count` bổ sung 07/2026 (trước step `7.2`) — cần cho biểu đồ analytics của web dashboard, lấy thẳng từ `trip_logs` giống `distance_km` (đều `0` cho trip đang active, chưa có `trip_log`). Không phải thay đổi breaking — chỉ thêm field vào response đã có.

### `GET /api/trips/:id`

Response `200`: chi tiết trip + `trip_log` (nếu đã kết thúc) + danh sách `vehicle_mismatch_warnings` liên quan.

## 6. Realtime (WebSocket, namespace `/realtime`)

### Client → Server: `join:trip`

```json
{ "trip_id": "uuid" }
```

Cho một client (vd. web dashboard, R2-1 07/2026) tham gia phòng broadcast của một trip để nhận `location:broadcast`/`mismatch:warning` của trip đó, mà không tự gửi `location:update`. Server kiểm tra `trip_id` thuộc user đã auth qua handshake — nếu không, request bị bỏ qua lặng lẽ (không có ack lỗi). Người gửi `location:update` cũng tự động join phòng này (không cần gọi `join:trip` riêng).

### Client → Server: `location:update`

```json
{
  "trip_id": "uuid",
  "client_event_id": "uuid",
  "latitude": 10.762622,
  "longitude": 106.660172,
  "speed_kmh": 35.5,
  "accuracy_m": 12.0,
  "timestamp": "2026-07-18T13:00:00.000Z"
}
```

Server validate: `trip_id` thuộc user đã auth qua handshake, toạ độ hợp lệ (`-90..90`, `-180..180`), `speed_kmh >= 0`. Payload sai bị drop kèm event `location:rejected` trả về client (không broadcast, không lưu).

### Server → Client: `location:broadcast`

```json
{ "trip_id": "uuid", "vehicle_id": "uuid", "latitude": 10.762622, "longitude": 106.660172, "speed_kmh": 35.5, "timestamp": "..." }
```

### Server → Client: `mismatch:warning`

```json
{ "trip_id": "uuid", "warning_id": "uuid", "declared_vehicle_type": "motorbike", "observed_behavior_summary": "Tốc độ trung bình 85 km/h trong 3 phút" }
```

### Client → Server: `location:rejected` (ack lỗi, không phải event nghiệp vụ)

```json
{ "client_event_id": "uuid", "error_code": "INVALID_COORDINATE" }
```

`error_code` không phải enum đóng — các giá trị hiện có: `VALIDATION_ERROR`, `TRIP_NOT_FOUND`, `TRIP_NOT_ACTIVE`, `RATE_LIMITED` (rate limit GPS event, R1-4 07/2026 — `apps/backend/src/realtime/gps-rate-limiter.service.ts`, tối đa 10 event/giây/user, xem `docs/roadmap/OPEN_ITEMS_AFTER_MVP.md` §5).

> **PROPOSED — chưa phải contract (RET-0, 2026-10-21):** thiết kế retention (`docs/retention/RAW_GPS_RETENTION_SPEC.md` §3–§4) cần thêm cho `location:update` hai lớp kết quả: "ngoài cửa sổ nhận" và "lỗi tạm thời, có thể gửi lại". **Tên `error_code`, field và hành vi ack chưa duyệt (D-23b)**; contract hiện hành ở trên không đổi cho tới khi một PR riêng chốt D-23b.

## 7. Offline Batch Sync

### `POST /api/trips/sync`

Request:
```json
{
  "trip_id": "uuid",
  "events": [
    {
      "client_event_id": "uuid",
      "vehicle_id": "uuid",
      "timestamp": "2026-07-18T13:00:00.000Z",
      "latitude": 10.762622,
      "longitude": 106.660172,
      "speed_kmh": 35.5,
      "accuracy_m": 12.0,
      "source": "gps"
    }
  ]
}
```

Ràng buộc: tối đa 500 events/mảng `events`. Vượt → `400 BATCH_TOO_LARGE`. `trip_id` phải thuộc user đã auth (`403` nếu không, `404` nếu không tồn tại) — **không** yêu cầu trip đang `active`: event offline được thu thập *trong lúc* chuyến đi active nhưng thường được đồng bộ *sau khi* rider đã kết thúc chuyến và có mạng trở lại, nên yêu cầu active sẽ chặn đúng use-case endpoint này tồn tại để giải quyết.

Response `200`:
```json
{
  "status": "partial_success",
  "accepted": 490,
  "duplicate_count": 5,
  "failed_count": 5,
  "failed_events": [
    { "client_event_id": "evt_001", "error_code": "VALIDATION_ERROR", "message": "Sự kiện GPS không hợp lệ." }
  ]
}
```

`status` có thể là `success` (100% accepted, không lỗi/trùng), `partial_success`, hoặc `all_failed`. `error_code` của từng `failed_events` hiện chỉ có `VALIDATION_ERROR` (không phân biệt lý do cụ thể — toạ độ sai, thiếu field, v.v. — cùng quy ước với `location:rejected` ở §6) — không phải enum đóng.

**Implemented (R2-2, 07/2026):** `apps/backend/src/sync/`. Rate limit: 20 request/60s/IP (`ThrottlerGuard`, giá trị ban đầu thận trọng chưa qua benchmark tải thật, cùng phong cách R1-4). `vehicle_id` trong mỗi event luôn bị bỏ qua khi ghi — server luôn dùng `vehicle_id` của chính trip (cùng nguyên tắc với `location:update` ở §6, vốn không nhận `vehicle_id` từ client). Body parser JSON limit nâng lên 1MB (mặc định Express là 100KB, quá nhỏ cho batch 500 events thực tế) — xem `apps/backend/src/main.ts`.

> **PROPOSED — chưa phải contract (RET-0, 2026-10-21):** request/response hiện hành (status `200`, format FR-SYNC-07, nhận chuyến đã kết thúc) **giữ nguyên**. Thiết kế retention cần:
> - lỗi DB của **một** event chỉ thành một mục `failed_events` của event đó, không làm hỏng cả request;
> - hai lớp kết quả mới: "ngoài cửa sổ nhận" và "lỗi tạm thời, có thể gửi lại";
> - lớp "COMMIT không xác định" xử lý bằng gửi lại cùng `client_event_id`.
>
> **Tên `error_code`, field và status chưa duyệt (D-23b)** — xem `docs/retention/RAW_GPS_RETENTION_SPEC.md` §4.

## 8. Error Format (áp dụng toàn hệ thống)

```json
{ "error_code": "STRING_CONSTANT", "message": "Human-readable, không dùng thuật ngữ bị cấm" }
```

| HTTP Status | Khi nào dùng |
|---|---|
| `400` | Payload sai/thiếu field, vượt giới hạn (batch size, v.v.) |
| `401` | Thiếu/sai token |
| `403` | Có token hợp lệ, resource tồn tại nhưng không thuộc sở hữu của user (vd. `NOT_VEHICLE_OWNER`) — quy ước thống nhất toàn backend, xem §11 |
| `404` | Resource không tồn tại thật sự (không tồn tại ID đó ở bất kỳ user nào) |
| `409` | Xung đột trạng thái (trip đã active, uỷ quyền chồng thời gian, email đã tồn tại) |
| `429` | Vượt rate limit (GPS event, login, batch sync hoặc endpoint ghi dữ liệu Vehicles/Trips/VehicleAuthorization) |
| `500` | Lỗi hệ thống không lường trước |

## 9. Terrain Warnings (read-only ở MVP)

### `GET /api/terrain-warnings?bbox=lat1,lng1,lat2,lng2`

Response `200`: `{ "warnings": [ { "id", "location": {"lat", "lng"}, "severity", "description" }, ... ] }`.

> **Không nhầm với AR Terrain Thesis Prototype (cập nhật 09/2026):** prototype Unity/ARKit ở `docs/research/AR_TERRAIN_THESIS_BASELINE.md` hiện không gọi endpoint này hay bất kỳ endpoint nào khác của NovaWay — không có backend/API dependency, mesh và dữ liệu RTK ở lại local. Addendum Survey/Drive chỉ định nghĩa terrain catalog local/offline cho pilot; tích hợp catalog thật với endpoint này là Post-MVP và cần contract/micro-step riêng, không được suy diễn là đã có.

## 10. Routing (mock, step `5.1`)

> Bổ sung 07/2026 — tự rà trước khi code step `5.1`: `ARCHITECTURE.md` §3.2/§7 mô tả `RoutingProvider` từ D0.4 nhưng chưa từng có contract HTTP tương ứng ở đây. Xem `SRS.md` §1.14 (FR-ROUTING), `REVIEW_NOTES.md` §14.

### `POST /api/routes/preview`

Request:
```json
{ "vehicle_id": "uuid", "origin": { "lat": 10.762622, "lng": 106.660172 }, "destination": { "lat": 10.780000, "lng": 106.700000 } }
```

Response `200`:
```json
{ "vehicle_type": "motorbike", "distance_km": 5.2, "duration_min": 9, "polyline": [ [10.762622, 106.660172], [10.771311, 106.680086], [10.780000, 106.700000] ] }
```

Lỗi:
- `400 VALIDATION_ERROR` — thiếu/sai `vehicle_id`, `origin`, hoặc `destination`
- `403 NOT_AUTHORIZED_FOR_VEHICLE` — không phải owner, không có `vehicle_authorizations` active cho `vehicle_id` (cùng quy ước §4)

Ghi chú: MVP sinh route mock bằng nội suy tuyến tính giữa `origin`/`destination` kèm vài điểm trung gian; `duration_min` tính theo tốc độ trung bình giả lập khác nhau theo `vehicle_type` (`motorbike` nhanh hơn `car` trong đô thị) để lộ trình quan sát được là khác nhau theo loại xe (FR-ROUTING-02). Thay bằng OSRM/GraphHopper thật ở step `5.2`, giữ nguyên contract này.

## 11. Open Items for D0.7

- ~~`403` vs `404` cho resource không thuộc sở hữu~~ — **Đã chốt (07/2026, trước step `1.4`)**: dùng `403` kèm error_code cụ thể theo resource (vd. `NOT_VEHICLE_OWNER`), áp dụng cho toàn backend — khớp đúng ví dụ đã có sẵn ở §2. Lý do: vehicle ID (và các resource tương tự sau này) không phải thông tin nhạy cảm cần giấu tồn tại; 403 + error_code rõ ràng giúp FE hiển thị thông báo chính xác hơn "not found" chung chung, và tránh phải query 2 lần (exists-but-not-mine vs not-exists) ở mọi endpoint. `404` chỉ dùng khi resource thật sự không tồn tại (ID sai/đã xoá) — xem §8.
- ~~Payload cụ thể cho `POST /api/vehicles/:id/verify` phụ thuộc nhà cung cấp biometric đã chọn~~ — **Đã chốt (R2-6, 07/2026)**: `provider_payload` (opaque string) → `session_id` thật theo flow session của AWS Rekognition Face Liveness (`POST /verify/session` tạo session trước) — xem §4.
- ~~Ngưỡng thời gian hợp lệ của `verification_id` trước khi bị coi là hết hạn để dùng cho `trips/start`~~ — **Đã chốt (07/2026, step `7.1`)**: 5 phút (`VERIFICATION_VALIDITY_MINUTES`, xem `apps/backend/.env.example`).
- ~~Rate limit cụ thể theo endpoint~~ — **Đã triển khai (R1-4 + R2-2, 07/2026; R8-1, 09/2026)**: login (`POST /api/auth/login`, `@nestjs/throttler`, 5 lần/60s/IP), GPS event (`location:update` qua WebSocket, in-memory counter, 10 event/giây/user), batch sync (`POST /api/trips/sync`, §7, `@nestjs/throttler`, 20 request/60s/IP), và các `POST/PATCH/DELETE` của Vehicles, Trips, VehicleAuthorization (`ThrottlerGuard`, mặc định 5 lần/60s/IP cho từng route). Các ngưỡng là giá trị ban đầu, chưa qua benchmark tải thật; các `GET` trong ba controller sau không bị guard này giới hạn. Xem `docs/roadmap/OPEN_ITEMS_AFTER_MVP.md` §5 và `docs/roadmap/SPRINT_R8_ABUSE_AND_RELIABILITY_GAPS.md` §4.


**ID-B01 — owner policy, 2026-11-02:** persistent encrypted derived driver reference, fixed30-day expiry and early deletion are explicitly selected by the owner. `docs/web/DRIVER_FACE_PROFILE_SPEC.md` is the authoritative schema/API/lifecycle and AC-PROFILE-01…07. This narrowly supersedes result-only/all-binary wording for encrypted derived references only; raw face image/video persistence remains prohibited. Enrollment is account-bound self-enrollment, not trusted initial identity vetting; matching/start is a separate dependency. Local presentation only, no paid fallback; backup/WAL erasure and production anti-spoof certification remain OPEN.


GPS-W01 (owner request2026-11-02, hardware deferred): foreground continuous device position/speed/trail with explicit local-only start/stop is specified before code in `docs/web/LIVE_DEVICE_GPS_SPEC.md`, AC-GPSW-01…06. Separate from server trip GPS and verification; no GPS upload/schema/API change or ignition/terrain certification.

ID-B02 (2026-11-02, owner-requested local software completion): docs/web/LOCAL_DRIVER_TRIP_START_SPEC.md AC-LOCALSTART-01…06 specifies atomic local matching/start before code, not production anti-spoof approval. Existing encrypted profile lock/expiry, no raw storage or paid fallback; owners only pending separate borrower track. No reusable matching proof. Partial unique index uniq_trips_active_per_vehicle, request UUID equals trip id; API/errors and idempotence are defined there. Hardware, physical GPS, terrain and independent/device gates remain separate.

TRIP-W02 (2026-11-02): docs/web/WEB_DRIVER_TRIP_START_SPEC.md AC-WSTART-01…06 defines real-profile/active-vehicle/fresh-fix/consent gates, explicit RAM-only camera, atomic local start and exact uncertain-result reconciliation before code. Active ACK alone triggers greeting. No mock/AWS fallback, GPS upload, new schema or production anti-spoof claim.

AUTH-W01 (owner request2026-11-03): docs/web/ACCOUNT_PASSWORD_SPEC.md AC-ACCOUNT-01…07 defines registration UI and authenticated POST /auth/password (current_password/new_password,204/no-store), atomic hash/version replacement, users.auth_version INTEGER default0/check>=0, versioned HTTP/WS authentication and single-process realtime revocation before code. Existing JWT missing ver is accepted only at account version0. No private face/account in shared QA; owner enters/confirms passwords; private local environment is a separate next step. Password change does not end trips or delete face references.

ENV-OWNER01 (2026-11-03): docs/web/PRIVATE_LOCAL_OWNER_SPEC.md AC-OWNERENV-01…07 specifies a separate free loopback Docker/DB/API workspace with DPAPI-protected random secrets and no account/face seed. Operational marker schema is novaway_local_control.workspace_marker(id UUID primary key,purpose TEXT,created_at TIMESTAMPTZ default now()), admin-only. BIND_HOST defaults0.0.0.0; private runtime uses127.0.0.1. REQUIRE_LOCAL_DRIVER_MATCH defaultsfalse; private=true disables legacy provider/start paths with DRIVER_MATCH_REQUIRED before paid/mock calls or writes. Existing500-attempt HERE ledger unchanged, no public/LAN exposure or cloud/billing change. Owner enters their password; no real identity/terrain/device certification.

GPS-W02 (2026-11-03): docs/web/TRIP_GPS_PUBLISHING_SPEC.md AC-GPSPUB-01…06 specifies foreground real device GPS to existing location:update after exact active-trip confirmation and sharing consent. Fresh known-speed samples only, volatile/no offline replay, stop on hidden/end/session/lifetime boundaries. Local presentation scope; raw retention/privacy/physical device/terrain gates remain OPEN. No schema/API change.

ID-B01Q (2026-11-03): docs/web/DRIVER_CAPTURE_GUIDANCE_SPEC.md specifies fixed actionable quality messages under existing400 DRIVER_CAPTURE_INVALID. No field/status/schema or threshold change; worker reason tokens are allowlisted and contain no biometric measurements/raw data. Actual owner rejection is not identity/anti-spoof evidence.
SAF-AHEAD01 mẫu17/11/2026: [contract](web/ROAD_SAFETY_SAMPLE_CONTRACT.md) không thêm endpoint/field HTTP hoặc WS; không dùng terrain bbox hiện có như nguồn biển1km. Chưa có real source/provider mới được kích hoạt.

SAF-DATA03: [candidate import contract](web/ROAD_SAFETY_IMPORT_CONTRACT.md) defines normalization/QA bounds and tests before code; no DB/HTTP/WS schema, raw owner data or live-source promotion.

SAF-VOICE01 user-approved17/11: [traffic sign voice contract](web/TRAFFIC_SIGN_VOICE_CONTRACT.md) specifies input/filter precedence, QCVN dictionary, shared local audio, RAM cooldown and five-case native acceptance before code; no DB/HTTP/WS changes.

SAF-VOICE02 user-approved17/11: [journey sign integration](web/JOURNEY_SIGN_INTEGRATION.md) defines source/context gate, LiveMap HUD, independent safety voice preference and shared arbiter before implementation; RAM only, no DB/HTTP/WS or fee changes.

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

NANO-G · Cổng Railway chỉ cho tải công khai GET /api/nano/voice-v13 đúng đường dẫn của bộ âm thanh cố định. Mọi API tương tác, bộ nhớ Nano vẫn cần đăng nhập. Xác nhận bằng kiểm thử cổng và so khớp nội dung sau triển khai.

NANO-C · [Hội thoại tiếng Việt giới hạn trong chuyến đi](web/NANO_HANDS_FREE.md#nano-c).

NANO-R · [Nhận câu hỏi đã thu và phục hồi lượt thoại](web/NANO_HANDS_FREE.md#nano-r).
